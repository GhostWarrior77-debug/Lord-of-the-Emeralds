import { AudioEngine } from './audio';
import { ARENA_HEIGHT, ARENA_WIDTH, LEVELS, POWERUP_INFO } from './levels';
import {
  drawArenaEnvironment,
  drawBoneHazard,
  drawEnemy,
  drawGasterBlaster,
  drawPickup,
  drawPlayer,
  drawProjectile,
  drawWorldInteractable,
  renderStaticArenaLayer,
} from './pixelSprites';
import {
  canActivateSuperForm,
  computeAdaptiveDifficulty,
  computeBossDamage,
  computeHealthSiphon,
  evaluateRhythmTiming,
  getPlayerStatsFromUpgrades,
  resolveCampaignEnding,
  trySpendEnergy,
  trySpendStamina,
} from './rules';
import type {
  BoneWallHazard,
  CampaignEnding,
  ChoiceRecord,
  EnemyEntity,
  EnemyPolicy,
  FloatingText,
  GameScreenState,
  GasterBlaster,
  HudStateSnapshot,
  MoralChoiceOption,
  Particle,
  PerformanceStats,
  PlayerSnapshot,
  PowerUpType,
  ProjectileEntity,
  SaveSlotData,
  UpgradeLevels,
  WorldPickup,
} from './types';

const MAX_PARTICLES = 256;
const MAX_FLOATS = 32;

export interface EngineCallbacks {
  onHudUpdate: (hud: HudStateSnapshot) => void;
  onGameEnd: (ending: CampaignEnding, snapshot: PerformanceStats, choices: ChoiceRecord[]) => void;
  onSaveRequested: () => void;
  onOpenArmory: () => void;
}

export class GameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private arenaCacheCanvas: HTMLCanvasElement;
  public audio: AudioEngine;
  private callbacks: EngineCallbacks;

  private rafId: number | null = null;
  private lastFrameMs = 0;
  private worldTime = 0;
  private hudSyncTimer = 0;
  private hitstopTimer = 0;
  private cameraTrauma = 0;

  private screen: GameScreenState = 'title';
  private levelIndex = 0;
  private waveIndex = 1;
  private waveClearDelay = 0;
  private shrineCompleted = false;
  private shrineSpawned = false;
  private shrineAutoOpenTimer = 0;
  private teleportTimer = 0;
  private portalOpen = false;
  private shrinePos = { x: ARENA_WIDTH * 0.5, y: 170 };
  private forgePos = { x: ARENA_WIDTH * 0.2, y: 165 };
  private portalPos = { x: ARENA_WIDTH * 0.8, y: 165 };

  private emeralds: string[] = [];
  private choices: ChoiceRecord[] = [];
  private shards = 0;
  private upgrades: UpgradeLevels = { blade: 0, armor: 0, boots: 0, core: 0 };
  private stats: PerformanceStats = {
    damageTaken: 0,
    enemiesDefeated: 0,
    rhythmHits: 0,
    totalAttacks: 0,
    elapsedSeconds: 0,
  };

  private player: PlayerSnapshot;
  private delayedHp = 100;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private attackCooldown = 0;
  private lastRhythmLabel = '';
  private rhythmLabelTimer = 0;
  private statusBanner: string | null = null;
  private statusBannerTimer = 0;

  private enemies: EnemyEntity[] = [];
  private projectiles: ProjectileEntity[] = [];
  private blasters: GasterBlaster[] = [];
  private boneHazards: BoneWallHazard[] = [];
  private pickups: WorldPickup[] = [];
  private nextEntityId = 1;
  private bossPatternTimer = 1.6;
  private bossPatternStep = 0;

  // Pre-allocated ring buffers (Zero-GC)
  private particles: Particle[] = Array.from({ length: MAX_PARTICLES }, () => ({
    active: false,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    size: 4,
    color: '#fff',
    life: 0,
    maxLife: 1,
    gravity: 0,
  }));
  private particleCursor = 0;

  private floatingTexts: FloatingText[] = Array.from({ length: MAX_FLOATS }, () => ({
    active: false,
    x: 0,
    y: 0,
    z: 0,
    vy: 0,
    text: '',
    color: '#fff',
    life: 0,
    maxLife: 1,
    scale: 1,
  }));
  private floatCursor = 0;

  // Input state
  private heldKeys = new Set<string>();
  private justPressed = new Set<string>();
  private pointerWorld = { x: ARENA_WIDTH * 0.6, y: ARENA_HEIGHT * 0.5 };
  private leftClickQueued = false;
  private rightClickQueued = false;
  private pendingDefeatTimer = 0;

  constructor(canvas: HTMLCanvasElement, callbacks: EngineCallbacks) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('2D context unavailable');
    }
    this.ctx = context;
    this.ctx.imageSmoothingEnabled = false;
    this.arenaCacheCanvas = document.createElement('canvas');
    this.audio = new AudioEngine();
    this.callbacks = callbacks;
    this.player = this.createFreshPlayer();

    this.attachListeners();
    this.lastFrameMs = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  private createFreshPlayer(): PlayerSnapshot {
    const derived = getPlayerStatsFromUpgrades(this.upgrades);
    return {
      x: ARENA_WIDTH * 0.5,
      y: ARENA_HEIGHT * 0.72,
      z: 0,
      vz: 0,
      vx: 0,
      vy: 0,
      facingAngle: -Math.PI / 2,
      hp: 100,
      maxHp: 100,
      stamina: 100,
      maxStamina: 100,
      energy: derived.maxEnergy,
      maxEnergy: derived.maxEnergy,
      heavyCooldown: 0,
      heavyMaxCooldown: 2.4,
      powerUpType: 'heal_flask',
      powerUpCharges: 2,
      isSuper: false,
      superTimer: 0,
      superUsedThisBoss: false,
      shieldTimer: 0,
      hasteTimer: 0,
      dodgeTimer: 0,
      invulnTimer: 0,
      attackAnimTimer: 0,
      attackIsHeavy: false,
      walkDistance: 0,
      squashX: 1,
      squashY: 1,
    };
  }

  public destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
    }
    this.audio.stopMusic();
    this.detachListeners();
  }

  public startNewCampaign(initialUpgrades: UpgradeLevels, initialShards: number): void {
    this.upgrades = { ...initialUpgrades };
    this.shards = initialShards;
    this.emeralds = [];
    this.choices = [];
    this.stats = {
      damageTaken: 0,
      enemiesDefeated: 0,
      rhythmHits: 0,
      totalAttacks: 0,
      elapsedSeconds: 0,
    };
    this.player = this.createFreshPlayer();
    this.delayedHp = this.player.hp;
    this.loadLevel(0);
    this.setScreen('playing');
    this.audio.startMusic(LEVELS[0].baseBpm);
  }

  public loadFromSave(save: SaveSlotData): void {
    this.upgrades = { ...save.upgrades };
    this.shards = save.shards;
    this.emeralds = [...save.emeralds];
    this.choices = [...save.choices];
    this.stats = { ...save.stats };
    this.player = this.createFreshPlayer();
    this.player.hp = Math.max(1, Math.min(save.maxHp, save.hp));
    this.player.energy = save.energy;
    this.player.stamina = save.stamina;
    this.player.powerUpType = save.powerUpType;
    this.player.powerUpCharges = save.powerUpCharges;
    this.delayedHp = this.player.hp;
    this.loadLevel(Math.max(0, Math.min(LEVELS.length - 1, save.levelIndex)));
    this.setScreen('playing');
    this.audio.startMusic(LEVELS[this.levelIndex].baseBpm);
  }

  public exportSaveSlot(slotId: number): SaveSlotData {
    const level = LEVELS[this.levelIndex];
    return {
      slotId,
      savedAt: new Date().toLocaleString(),
      levelIndex: this.levelIndex,
      levelName: level.name,
      hp: Math.round(this.player.hp),
      maxHp: this.player.maxHp,
      energy: Math.round(this.player.energy),
      stamina: Math.round(this.player.stamina),
      emeralds: [...this.emeralds],
      choices: [...this.choices],
      shards: this.shards,
      upgrades: { ...this.upgrades },
      powerUpType: this.player.powerUpType,
      powerUpCharges: this.player.powerUpCharges,
      stats: { ...this.stats },
    };
  }

  public applyUpgradeChange(newUpgrades: UpgradeLevels, remainingShards: number): void {
    this.upgrades = { ...newUpgrades };
    this.shards = remainingShards;
    const derived = getPlayerStatsFromUpgrades(this.upgrades);
    this.player.maxEnergy = derived.maxEnergy;
    this.player.energy = Math.min(this.player.maxEnergy, this.player.energy + 25);
    this.pushHud();
  }

  public getShards(): number {
    return this.shards;
  }

  public getUpgrades(): UpgradeLevels {
    return { ...this.upgrades };
  }

  public setScreen(next: GameScreenState): void {
    this.screen = next;
    const bodyState =
      next === 'title'
        ? 'title'
        : next === 'gameover'
          ? 'gameover'
          : next === 'paused' || next === 'dialogue' || next === 'armory'
            ? 'paused'
            : 'playing';
    document.body.dataset.state = bodyState;
    if (next === 'playing') {
      this.heldKeys.clear();
      this.justPressed.clear();
      this.leftClickQueued = false;
      this.rightClickQueued = false;
    }
    const level = LEVELS[this.levelIndex];
    if (level) {
      this.audio.updateMusicState({
        baseBpm: level.baseBpm,
        intensity: 0.35,
        isBoss: level.environment === 'void',
        isSuper: this.player.isSuper,
        paused: next !== 'playing',
      });
    }
    this.pushHud();
  }

  public restartCurrentLevel(): void {
    this.player.hp = Math.max(60, this.player.hp);
    this.player.isSuper = false;
    this.player.superTimer = 0;
    this.player.superUsedThisBoss = false;
    this.delayedHp = this.player.hp;
    this.loadLevel(this.levelIndex);
    this.setScreen('playing');
  }

  public jumpToLevelForPractice(levelIdx: number, grantAllEmeralds: boolean): void {
    if (grantAllEmeralds) {
      this.emeralds = [
        'Emerald of Candor',
        'Emerald of Honor',
        'Emerald of Vigilance',
        'Emerald of Atonement',
        'Emerald of Guardianship',
        'Emerald of Sacrifice',
        'Emerald of Truth',
      ];
    }
    this.player = this.createFreshPlayer();
    this.delayedHp = this.player.hp;
    this.loadLevel(levelIdx);
    this.setScreen('playing');
    this.audio.startMusic(LEVELS[levelIdx].baseBpm);
  }

  public resolveMoralChoice(option: MoralChoiceOption): void {
    const level = LEVELS[this.levelIndex];
    if (!level.dilemma || this.shrineCompleted) return;
    this.shrineCompleted = true;
    this.portalOpen = true;

    this.choices.push({
      levelId: level.id,
      principle: level.dilemma.principle,
      choseGood: option.grantsEmerald,
      emeraldName: level.dilemma.emeraldName,
    });

    if (option.grantsEmerald && !this.emeralds.includes(level.dilemma.emeraldName)) {
      this.emeralds.push(level.dilemma.emeraldName);
      this.audio.playPickup(true);
      this.spawnParticles(this.player.x, this.player.y, 14, level.dilemma.emeraldColor, 26);
    } else {
      this.audio.playPickup(false);
    }

    this.shards += option.bonusShards;
    if (option.hpDelta !== 0) {
      this.player.hp = Math.max(10, Math.min(this.player.maxHp, this.player.hp + option.hpDelta));
    }
    if (level.id === 3 && option.grantsEmerald) {
      this.player.energy = Math.max(10, this.player.energy - 30);
    }

    const nextLevel = LEVELS[this.levelIndex + 1];
    this.showBanner(
      option.grantsEmerald
        ? `CLAIMED ${level.dilemma.emeraldName.toUpperCase()} (${this.emeralds.length}/7) — TELEPORTING...`
        : nextLevel
          ? `TELEPORTING TO ${nextLevel.name.toUpperCase()}...`
          : 'TELEPORTING...',
      2.5
    );
    if (nextLevel) {
      this.teleportTimer = 0.95;
      this.spawnParticles(this.player.x, this.player.y, 14, '#38bdf8', 28);
    }
    this.setScreen('playing');
  }

  private loadLevel(idx: number): void {
    this.levelIndex = idx;
    const level = LEVELS[idx];
    this.waveIndex = 1;
    this.waveClearDelay = 0;
    this.shrineCompleted = false;
    this.shrineSpawned = false;
    this.shrineAutoOpenTimer = 0;
    this.teleportTimer = 0;
    this.portalOpen = false;
    this.pendingDefeatTimer = 0;
    this.enemies = [];
    this.projectiles = [];
    this.blasters = [];
    this.boneHazards = [];
    this.pickups = [];
    this.bossPatternTimer = 1.5;
    this.bossPatternStep = 0;

    // Spawn player on an open safe path near lower-center
    this.player.x = ARENA_WIDTH * 0.5;
    this.player.y = ARENA_HEIGHT * 0.78;
    this.player.z = 0;
    this.player.vz = 0;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.isSuper = false;
    this.player.superTimer = 0;
    this.player.superUsedThisBoss = false;

    renderStaticArenaLayer(this.arenaCacheCanvas, level);

    this.audio.updateMusicState({
      baseBpm: level.baseBpm,
      intensity: 0.3,
      isBoss: level.environment === 'void',
      isSuper: false,
      paused: false,
    });

    this.spawnWave();
    this.scatterLevelPowerUps();
    this.showBanner(`${level.name.toUpperCase()} — ${level.subtitle.toUpperCase()}`, 3.4);
    this.pushHud();
  }

  private scatterLevelPowerUps(): void {
    const level = LEVELS[this.levelIndex];
    if (level.environment === 'void') {
      // A couple of emergency energy/heal pickups in corners for boss arena
      this.pickups.push(
        { id: this.nextEntityId++, x: 130, y: 140, kind: 'powerup', powerUpType: 'heal_flask', value: 1, bobPhase: 0 },
        { id: this.nextEntityId++, x: ARENA_WIDTH - 130, y: 140, kind: 'energy_orb', value: 40, bobPhase: 1.5 }
      );
      return;
    }
    const types: PowerUpType[] = ['heal_flask', 'chaos_burst', 'haste_sigil', 'aegis_ward'];
    const spots = [
      { x: 140, y: 130 },
      { x: ARENA_WIDTH - 140, y: 130 },
      { x: 140, y: ARENA_HEIGHT - 120 },
      { x: ARENA_WIDTH - 140, y: ARENA_HEIGHT - 120 },
    ];
    for (let i = 0; i < 3; i++) {
      const s = spots[i];
      const pType = types[(this.levelIndex + i) % types.length];
      this.pickups.push({
        id: this.nextEntityId++,
        x: s.x,
        y: s.y,
        kind: 'powerup',
        powerUpType: pType,
        value: 1,
        bobPhase: i * 1.1,
      });
    }
  }

  private getAdaptiveDiff(): number {
    const accuracy =
      this.stats.totalAttacks > 0 ? this.stats.rhythmHits / this.stats.totalAttacks : 0.4;
    return computeAdaptiveDifficulty({
      hpRatio: this.player.hp / this.player.maxHp,
      rhythmAccuracy: accuracy,
      damageTaken: this.stats.damageTaken,
      levelIndex: this.levelIndex,
    });
  }

  private spawnWave(): void {
    const level = LEVELS[this.levelIndex];
    const diff = this.getAdaptiveDiff();

    if (level.environment === 'void') {
      // Spawn Sans Undertale!
      this.enemies.push({
        id: this.nextEntityId++,
        species: 'sans',
        policy: 'ranged',
        variantName: 'Sans Undertale',
        x: ARENA_WIDTH * 0.5,
        y: 220,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        radius: 24,
        hp: 360,
        maxHp: 360,
        speed: 140,
        damage: 14,
        facing: Math.PI / 2,
        hitFlashTimer: 0,
        state: 'idle',
        stateTimer: 1.0,
        koTimer: 0,
        walkPhase: 0,
        attackCooldown: 1.2,
        targetX: ARENA_WIDTH * 0.5,
        targetY: 220,
        splitGeneration: 0,
      });
      return;
    }

    const count = Math.max(
      3,
      Math.round((level.baseEnemyCount + (this.waveIndex - 1) * 2) * diff)
    );

    for (let i = 0; i < count; i++) {
      const edge = i % 4;
      let sx = 120 + Math.random() * (ARENA_WIDTH - 240);
      let sy = 90 + Math.random() * 140;
      if (edge === 1) {
        sx = 85;
        sy = 140 + Math.random() * (ARENA_HEIGHT - 280);
      } else if (edge === 2) {
        sx = ARENA_WIDTH - 85;
        sy = 140 + Math.random() * (ARENA_HEIGHT - 280);
      } else if (edge === 3) {
        sx = 160 + Math.random() * (ARENA_WIDTH - 320);
        sy = 110;
      }

      // Ensure clear spawn distance from player
      if (Math.hypot(sx - this.player.x, sy - this.player.y) < 210) {
        sy = 95;
      }

      const policy = this.pickPolicyForLevel(level.enemySpecies, i);
      const baseHp = (34 + this.levelIndex * 11 + this.waveIndex * 6) * diff;
      const baseSpeed = (86 + this.levelIndex * 8) * (0.9 + diff * 0.12);
      const isSplitter = policy === 'splitter';

      this.enemies.push({
        id: this.nextEntityId++,
        species: level.enemySpecies,
        policy,
        variantName: level.enemyLabel,
        x: sx,
        y: sy,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        radius: isSplitter ? 24 : 16,
        hp: isSplitter ? baseHp * 1.4 : baseHp,
        maxHp: isSplitter ? baseHp * 1.4 : baseHp,
        speed: policy === 'ranged' ? baseSpeed * 0.85 : baseSpeed,
        damage: Math.round((8 + this.levelIndex * 1.6) * (0.85 + diff * 0.15)),
        facing: 0,
        hitFlashTimer: 0,
        state: 'move',
        stateTimer: 0,
        koTimer: 0,
        walkPhase: Math.random() * Math.PI * 2,
        attackCooldown: 1.3 + i * 0.25 + Math.random() * 0.5,
        targetX: sx,
        targetY: sy,
        splitGeneration: isSplitter ? 0 : 1,
      });
    }
  }

  private pickPolicyForLevel(species: string, idx: number): EnemyPolicy {
    if (species === 'zombie' || species === 'desert_zombie') {
      return idx % 3 === 0 ? 'charger' : 'chaser';
    }
    if (species === 'skeleton' || species === 'water_zombie') {
      return idx % 2 === 0 ? 'ranged' : idx % 3 === 1 ? 'charger' : 'chaser';
    }
    if (species === 'goat') {
      return idx % 2 === 0 ? 'charger' : 'leaper';
    }
    if (species === 'pig_zombie') {
      return idx % 3 === 0 ? 'ranged' : idx % 2 === 0 ? 'charger' : 'chaser';
    }
    if (species === 'magma_cube') {
      return idx % 3 === 0 ? 'ranged' : idx % 2 === 0 ? 'splitter' : 'leaper';
    }
    return 'chaser';
  }

  private loop = (nowMs: number): void => {
    const rawDt = (nowMs - this.lastFrameMs) / 1000;
    this.lastFrameMs = nowMs;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    this.worldTime += dt;
    this.cameraTrauma = Math.max(0, this.cameraTrauma - dt * 1.9);

    if (this.screen === 'playing') {
      this.stats.elapsedSeconds += dt;
      this.updatePlaying(dt);
    } else if (this.screen === 'title') {
      // Subtle ambient background drift when title isn't covering
    }

    this.render();
    this.justPressed.clear();
    this.leftClickQueued = false;
    this.rightClickQueued = false;

    this.rafId = requestAnimationFrame(this.loop);
  };

  private updatePlaying(dt: number): void {
    // Handle delayed defeat beat so KO particles/shake play cleanly before end screen
    if (this.pendingDefeatTimer > 0) {
      this.pendingDefeatTimer -= dt;
      this.updateParticlesAndFloats(dt);
      if (this.pendingDefeatTimer <= 0) {
        this.finishCampaign(false);
      }
      return;
    }

    // Handle level-clear teleport warp sequence
    if (this.teleportTimer > 0) {
      this.teleportTimer -= dt;
      if (Math.random() < 0.75) {
        this.spawnParticles(this.player.x, this.player.y, this.player.z + 12, '#38bdf8', 2);
      }
      this.updateParticlesAndFloats(dt);
      if (this.teleportTimer <= 0) {
        if (this.levelIndex + 1 < LEVELS.length) {
          this.loadLevel(this.levelIndex + 1);
          this.spawnParticles(this.player.x, this.player.y, 16, '#38bdf8', 26);
        }
      }
      return;
    }

    // Hitstop freezes simulation physics briefly while rendering & shake run
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.updateParticlesAndFloats(dt);
      return;
    }

    const level = LEVELS[this.levelIndex];
    const derived = getPlayerStatsFromUpgrades(this.upgrades);

    // Cooldowns & timers
    this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    this.player.heavyCooldown = Math.max(0, this.player.heavyCooldown - dt);
    this.player.invulnTimer = Math.max(0, this.player.invulnTimer - dt);
    this.player.shieldTimer = Math.max(0, this.player.shieldTimer - dt);
    this.player.hasteTimer = Math.max(0, this.player.hasteTimer - dt);
    this.player.dodgeTimer = Math.max(0, this.player.dodgeTimer - dt);
    this.player.attackAnimTimer = Math.max(0, this.player.attackAnimTimer - dt);
    this.rhythmLabelTimer = Math.max(0, this.rhythmLabelTimer - dt);
    if (this.rhythmLabelTimer <= 0) this.lastRhythmLabel = '';
    if (this.statusBannerTimer > 0) {
      this.statusBannerTimer -= dt;
      if (this.statusBannerTimer <= 0) this.statusBanner = null;
    }

    // Delayed ghost HP bar
    if (this.delayedHp > this.player.hp) {
      this.delayedHp = Math.max(this.player.hp, this.delayedHp - dt * 36);
    } else {
      this.delayedHp = this.player.hp;
    }

    // Super Form timer (30s)
    if (this.player.isSuper) {
      this.player.superTimer -= dt;
      this.player.invulnTimer = 0.2; // Invulnerable to all enemy damage!
      if (Math.random() < 0.45) {
        this.spawnParticles(this.player.x, this.player.y, this.player.z + 8, '#facc15', 1);
      }
      if (this.player.superTimer <= 0) {
        this.player.isSuper = false;
        this.player.superTimer = 0;
        this.showBanner('SUPER FORM FADED', 2.4);
      }
    }

    // Check [Y] Super Form activation
    if (
      this.justPressed.has('KeyY') &&
      canActivateSuperForm({
        levelIndex: this.levelIndex,
        emeraldsCount: this.emeralds.length,
        hp: this.player.hp,
        isSuper: this.player.isSuper,
        superUsedThisBoss: this.player.superUsedThisBoss,
      })
    ) {
      this.activateSuperForm();
    }

    // Check [Q] Power-Up activation
    if (this.justPressed.has('KeyQ')) {
      this.usePowerUp(derived.energyCostDiscount);
    }

    // Movement & Sprint/Dodge (WASD + Shift + C)
    let moveX = 0;
    let moveY = 0;
    if (this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp')) moveY -= 1;
    if (this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown')) moveY += 1;
    if (this.heldKeys.has('KeyA') || this.heldKeys.has('ArrowLeft')) moveX -= 1;
    if (this.heldKeys.has('KeyD') || this.heldKeys.has('ArrowRight')) moveX += 1;

    const len = Math.hypot(moveX, moveY);
    if (len > 0) {
      moveX /= len;
      moveY /= len;
    }

    // Dodge roll [C]
    if (this.justPressed.has('KeyC') && this.player.dodgeTimer <= 0 && len > 0) {
      const res = trySpendStamina(this.player.stamina, 24);
      if (res.ok) {
        this.player.stamina = res.next;
        this.player.dodgeTimer = 0.22;
        this.player.invulnTimer = Math.max(this.player.invulnTimer, 0.26);
        this.player.vx = moveX * 560;
        this.player.vy = moveY * 560;
        this.player.squashX = 1.25;
        this.player.squashY = 0.78;
        this.spawnParticles(this.player.x, this.player.y, 4, '#93c5fd', 7);
      }
    }

    // Sprint [Shift]
    const wantsSprint =
      (this.heldKeys.has('ShiftLeft') || this.heldKeys.has('ShiftRight')) &&
      len > 0 &&
      this.player.stamina > 2;
    if (wantsSprint && !this.player.isSuper) {
      this.player.stamina = Math.max(0, this.player.stamina - 28 * dt);
    } else {
      this.player.stamina = Math.min(this.player.maxStamina, this.player.stamina + derived.staminaRegen * dt);
    }

    // Passive energy trickle
    this.player.energy = Math.min(this.player.maxEnergy, this.player.energy + (5 + this.upgrades.core * 2) * dt);

    // Quicksand slow check (when grounded)
    let hazardSpeedMult = 1;
    if (this.player.z < 6) {
      for (const h of level.hazards) {
        if (
          this.player.x > h.x &&
          this.player.x < h.x + h.w &&
          this.player.y > h.y &&
          this.player.y < h.y + h.h
        ) {
          if (h.kind === 'quicksand') {
            hazardSpeedMult = 0.52;
          } else if (h.kind === 'geyser' && this.player.vz <= 5) {
            this.player.vz = 390;
            this.audio.playJump();
            this.spawnParticles(this.player.x, this.player.y, 0, '#67e8f9', 10);
          } else if (
            (h.kind === 'spikes' || h.kind === 'lava' || h.kind === 'pit') &&
            this.player.invulnTimer <= 0 &&
            !this.player.isSuper
          ) {
            this.damagePlayer(h.kind === 'lava' ? 14 : 10);
            this.player.vz = 240;
          }
        }
      }
    }

    if (this.player.dodgeTimer <= 0) {
      const hasteMult = this.player.hasteTimer > 0 ? 1.32 : 1.0;
      const superSpeedMult = this.player.isSuper ? 1.48 : 1.0;
      const sprintMult = wantsSprint ? 1.42 : 1.0;
      const spd = derived.moveSpeed * hasteMult * superSpeedMult * sprintMult * hazardSpeedMult;
      this.player.vx = moveX * spd;
      this.player.vy = moveY * spd;
    }

    this.player.x = Math.max(44, Math.min(ARENA_WIDTH - 44, this.player.x + this.player.vx * dt));
    this.player.y = Math.max(46, Math.min(ARENA_HEIGHT - 44, this.player.y + this.player.vy * dt));
    if (this.player.z <= 1) {
      this.player.walkDistance += Math.hypot(this.player.vx * dt, this.player.vy * dt);
    }

    // Aim angle toward pointer
    this.player.facingAngle = Math.atan2(
      this.pointerWorld.y - (this.player.y - this.player.z),
      this.pointerWorld.x - this.player.x
    );

    // Jump / Super Flight [Space]
    if (this.justPressed.has('Space')) {
      this.jumpBufferTimer = 0.12;
    } else {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    }

    if (this.player.z <= 0.5) {
      this.coyoteTimer = 0.1;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }

    if (this.player.isSuper) {
      // Infinite flight capability in Super Form!
      const targetFlightZ = this.heldKeys.has('Space') ? 54 : 26;
      this.player.z += (targetFlightZ - this.player.z) * Math.min(1, dt * 8);
      this.player.vz = 0;
    } else {
      if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
        this.player.vz = 340;
        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
        this.player.squashX = 0.85;
        this.player.squashY = 1.18;
        this.audio.playJump();
        this.spawnParticles(this.player.x, this.player.y, 0, '#cbd5e1', 5);
      }
      // Variable jump cut
      if (!this.heldKeys.has('Space') && this.player.vz > 120) {
        this.player.vz *= 0.65;
      }
      const prevZ = this.player.z;
      this.player.vz -= 980 * dt;
      this.player.z += this.player.vz * dt;
      if (this.player.z <= 0) {
        if (prevZ > 4) {
          this.player.squashX = 1.2;
          this.player.squashY = 0.8;
          this.spawnParticles(this.player.x, this.player.y, 0, '#94a3b8', 4);
        }
        this.player.z = 0;
        this.player.vz = 0;
      }
    }

    // Damp squash/stretch back to 1
    this.player.squashX += (1 - this.player.squashX) * Math.min(1, dt * 14);
    this.player.squashY += (1 - this.player.squashY) * Math.min(1, dt * 14);

    // Attacks: Left Click (Basic) / Right Click (Heavy with Cooldown)
    if (this.leftClickQueued && this.attackCooldown <= 0) {
      this.performPlayerAttack(false, derived.basicDamage);
    } else if (this.rightClickQueued && this.player.heavyCooldown <= 0) {
      this.performPlayerAttack(true, derived.heavyDamage);
    }

    // Interactables [E]
    if (this.justPressed.has('KeyE')) {
      this.handleInteract();
    }

    // Update pickups
    this.updatePickups(dt);

    // Update enemies & Sans Boss AI
    this.updateEnemies(dt);
    if (level.environment === 'void') {
      this.updateSansBossPatterns(dt);
    }

    // Update projectiles, blasters, bone hazards
    this.updateProjectiles(dt);
    this.updateBlasters(dt);
    this.updateBoneHazards(dt);
    this.updateParticlesAndFloats(dt);

    // Wave / Shrine / Portal progression
    this.checkWaveProgression(dt);

    // Dynamic soundtrack intensity
    const activeEnemyCount = this.enemies.filter((e) => e.state !== 'ko').length;
    const intensity = Math.min(1, activeEnemyCount / 10 + (this.player.hp <= 40 ? 0.25 : 0));
    this.audio.updateMusicState({
      baseBpm: level.baseBpm,
      intensity,
      isBoss: level.environment === 'void',
      isSuper: this.player.isSuper,
      paused: false,
    });

    // Throttled HUD update (~15Hz)
    this.hudSyncTimer += dt;
    if (this.hudSyncTimer >= 0.066) {
      this.hudSyncTimer = 0;
      this.pushHud();
    }
  }

  private activateSuperForm(): void {
    this.player.isSuper = true;
    this.player.superTimer = 30.0;
    this.player.superUsedThisBoss = true;
    this.player.invulnTimer = 30.0;
    this.hitstopTimer = 0.07;
    this.cameraTrauma = 0.75;
    this.audio.playSuperTransform();
    this.spawnParticles(this.player.x, this.player.y, 18, '#facc15', 32);
    this.spawnFloatText(this.player.x, this.player.y, 44, 'SUPER FORM UNLEASHED!', '#facc15', 1.35);
    this.showBanner('SUPER FORM ACTIVE — 30S INVULNERABLE & FLIGHT!', 3.8);
    this.pushHud();
  }

  private usePowerUp(energyDiscount: number): void {
    if (this.player.powerUpCharges <= 0) {
      this.spawnFloatText(this.player.x, this.player.y, 26, 'NO POWER-UP CHARGE', '#94a3b8', 0.9);
      return;
    }
    const info = POWERUP_INFO[this.player.powerUpType];
    const cost = Math.round(info.cost * (1 - energyDiscount));
    const spend = trySpendEnergy(this.player.energy, cost);
    if (!spend.ok) {
      this.spawnFloatText(this.player.x, this.player.y, 26, 'LOW ENERGY', '#38bdf8', 0.9);
      return;
    }
    this.player.energy = spend.next;
    this.player.powerUpCharges -= 1;
    this.audio.playPickup(true);

    if (this.player.powerUpType === 'heal_flask') {
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + 38);
      this.spawnFloatText(this.player.x, this.player.y, 32, '+38 HP', '#4ade80', 1.15);
      this.spawnParticles(this.player.x, this.player.y, 12, '#ef4444', 18);
    } else if (this.player.powerUpType === 'chaos_burst') {
      this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.45);
      this.spawnParticles(this.player.x, this.player.y, 10, '#10b981', 28);
      for (const e of this.enemies) {
        if (e.state === 'ko') continue;
        if (Math.hypot(e.x - this.player.x, e.y - this.player.y) <= 210) {
          this.damageEnemy(e, 42, true, 'CHAOS BURST!');
        }
      }
    } else if (this.player.powerUpType === 'haste_sigil') {
      this.player.hasteTimer = 8.0;
      this.spawnFloatText(this.player.x, this.player.y, 32, 'HASTE 8S!', '#f59e0b', 1.1);
      this.spawnParticles(this.player.x, this.player.y, 10, '#f59e0b', 18);
    } else if (this.player.powerUpType === 'aegis_ward') {
      this.player.shieldTimer = 7.0;
      this.spawnFloatText(this.player.x, this.player.y, 32, 'AEGIS WARD 7S!', '#38bdf8', 1.1);
      this.spawnParticles(this.player.x, this.player.y, 10, '#38bdf8', 18);
    }
    this.pushHud();
  }

  private performPlayerAttack(isHeavy: boolean, baseDamage: number): void {
    const rhythm = evaluateRhythmTiming(this.audio.getBeatPhase());
    this.stats.totalAttacks += 1;
    if (rhythm.onBeat) {
      this.stats.rhythmHits += 1;
    }

    this.lastRhythmLabel = rhythm.label;
    this.rhythmLabelTimer = 0.9;

    const hasteMult = this.player.hasteTimer > 0 ? 0.72 : 1.0;
    if (isHeavy) {
      this.player.heavyCooldown = this.player.heavyMaxCooldown * hasteMult;
      this.attackCooldown = 0.28 * hasteMult;
    } else {
      this.attackCooldown = 0.24 * hasteMult;
    }

    this.player.attackAnimTimer = 0.22;
    this.player.attackIsHeavy = isHeavy;
    this.audio.playSwing(isHeavy, rhythm.onBeat);

    const reach = (isHeavy ? 105 : 82) + (this.player.isSuper ? 26 : 0);
    const coneHalf = isHeavy ? 1.35 : 0.95;
    const totalDmg = Math.round(baseDamage * rhythm.multiplier);

    // In Super Form, attacks also launch a golden energy bolt so Sans can be hit at range!
    if (this.player.isSuper) {
      const speed = 580;
      this.projectiles.push({
        id: this.nextEntityId++,
        fromPlayer: true,
        kind: 'super_wave',
        x: this.player.x + Math.cos(this.player.facingAngle) * 20,
        y: this.player.y + Math.sin(this.player.facingAngle) * 20,
        z: this.player.z,
        vx: Math.cos(this.player.facingAngle) * speed,
        vy: Math.sin(this.player.facingAngle) * speed,
        radius: isHeavy ? 16 : 11,
        damage: totalDmg,
        life: 1.2,
        angle: this.player.facingAngle,
        color: '#facc15',
      });
    }

    let hitAny = false;
    for (const e of this.enemies) {
      if (e.state === 'ko') continue;
      const dx = e.x - this.player.x;
      const dy = e.y - this.player.y;
      const dist = Math.hypot(dx, dy);
      if (dist > reach + e.radius) continue;
      let angDiff = Math.atan2(dy, dx) - this.player.facingAngle;
      while (angDiff > Math.PI) angDiff -= Math.PI * 2;
      while (angDiff < -Math.PI) angDiff += Math.PI * 2;
      if (Math.abs(angDiff) <= coneHalf || dist < 34) {
        this.damageEnemy(
          e,
          totalDmg,
          isHeavy || rhythm.perfect,
          rhythm.onBeat ? rhythm.label : '',
          rhythm.onBeat
        );
        hitAny = true;
      }
    }

    if (hitAny) {
      this.audio.playHit(isHeavy, rhythm.onBeat);
      this.hitstopTimer = isHeavy ? 0.055 : 0.03;
      this.cameraTrauma = Math.min(1, this.cameraTrauma + (isHeavy ? 0.35 : 0.16));
    }
  }

  private applyHealthSiphon(isKill: boolean, onBeat: boolean, heavy: boolean): void {
    const siphon = computeHealthSiphon({
      currentHp: this.player.hp,
      maxHp: this.player.maxHp,
      isKill,
      onBeat,
      heavy,
    });
    if (siphon.healed > 0) {
      this.player.hp = siphon.nextHp;
      this.spawnParticles(this.player.x, this.player.y, this.player.z + 10, '#34d399', isKill ? 9 : 4);
      this.spawnFloatText(
        this.player.x,
        this.player.y,
        this.player.z + 32,
        `+${siphon.healed} SIPHON`,
        '#34d399',
        isKill ? 1.05 : 0.85
      );
    }
  }

  private damageEnemy(
    e: EnemyEntity,
    rawDmg: number,
    heavy: boolean,
    tag: string,
    onBeat = false
  ): void {
    if (e.species === 'sans') {
      const res = computeBossDamage({ rawDamage: rawDmg, isSuper: this.player.isSuper });
      if (res.immune) {
        // Sans sidesteps & mocks normal-state hits!
        e.x = Math.max(120, Math.min(ARENA_WIDTH - 120, e.x + (Math.random() > 0.5 ? 90 : -90)));
        this.spawnFloatText(e.x, e.y, 44, 'DODGED! (NEED SUPER)', '#38bdf8', 1.0);
        return;
      }
      e.hp = Math.max(0, e.hp - res.damage);
      e.hitFlashTimer = 0.08;
      this.spawnParticles(e.x, e.y, 14, '#facc15', heavy ? 16 : 9);
      this.spawnFloatText(e.x, e.y, 44, `-${res.damage}${tag ? ' ' + tag : ''}`, '#facc15', 1.15);
      if (e.hp <= 0) {
        e.state = 'ko';
        e.koTimer = 0.7;
        this.stats.enemiesDefeated += 1;
        this.finishCampaign(true);
      }
      return;
    }

    e.hp -= rawDmg;
    e.hitFlashTimer = 0.07;
    const kbAngle = Math.atan2(e.y - this.player.y, e.x - this.player.x);
    e.vx += Math.cos(kbAngle) * (heavy ? 240 : 140);
    e.vy += Math.sin(kbAngle) * (heavy ? 240 : 140);

    this.spawnParticles(e.x, e.y, e.z + 10, heavy ? '#fbbf24' : '#f8fafc', heavy ? 14 : 7);
    this.spawnFloatText(
      e.x,
      e.y,
      e.z + 26,
      `-${rawDmg}${tag ? '!' : ''}`,
      tag ? '#facc15' : '#ffffff',
      heavy ? 1.15 : 0.95
    );

    if (e.hp <= 0) {
      e.state = 'ko';
      e.koTimer = 0.35;
      this.stats.enemiesDefeated += 1;
      this.shards += 4 + this.levelIndex;
      this.spawnParticles(e.x, e.y, 12, '#ef4444', 16);
      this.applyHealthSiphon(true, onBeat, heavy);

      // Splitting Magma Cubes!
      if (e.species === 'magma_cube' && e.splitGeneration === 0) {
        for (let s = -1; s <= 1; s += 2) {
          this.enemies.push({
            id: this.nextEntityId++,
            species: 'magma_cube',
            policy: 'leaper',
            variantName: 'Mini Magma Cube',
            x: e.x + s * 18,
            y: e.y,
            z: 18,
            vx: s * 120,
            vy: 0,
            vz: 160,
            radius: 12,
            hp: 34,
            maxHp: 34,
            speed: 135,
            damage: 8,
            facing: 0,
            hitFlashTimer: 0,
            state: 'move',
            stateTimer: 0,
            koTimer: 0,
            walkPhase: 0,
            attackCooldown: 0.7,
            targetX: e.x,
            targetY: e.y,
            splitGeneration: 1,
          });
        }
      }

      if (Math.random() < 0.35) {
        this.pickups.push({
          id: this.nextEntityId++,
          x: e.x,
          y: e.y,
          kind: Math.random() < 0.5 ? 'shard' : 'energy_orb',
          value: 14,
          bobPhase: Math.random() * 4,
        });
      }
    } else if (onBeat) {
      this.applyHealthSiphon(false, true, heavy);
    }
  }

  private damagePlayer(rawDmg: number): void {
    if (this.player.invulnTimer > 0 || this.player.isSuper) return;
    const derived = getPlayerStatsFromUpgrades(this.upgrades);
    const shieldMult = this.player.shieldTimer > 0 ? 0.35 : 1.0;
    const finalDmg = Math.max(1, Math.round(rawDmg * (1 - derived.armorMitigation) * shieldMult));

    this.player.hp = Math.max(0, this.player.hp - finalDmg);
    this.player.invulnTimer = 0.85;
    this.stats.damageTaken += finalDmg;
    this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.42);
    this.audio.playPlayerHurt();
    this.spawnParticles(this.player.x, this.player.y, 12, '#ef4444', 12);
    this.spawnFloatText(this.player.x, this.player.y, 30, `-${finalDmg} HP`, '#ef4444', 1.1);

    if (
      canActivateSuperForm({
        levelIndex: this.levelIndex,
        emeraldsCount: this.emeralds.length,
        hp: this.player.hp,
        isSuper: this.player.isSuper,
        superUsedThisBoss: this.player.superUsedThisBoss,
      })
    ) {
      this.showBanner('PRESS [Y] TO ACTIVATE GOLDEN SUPER FORM!', 4.0);
    }

    if (this.player.hp <= 0) {
      this.pendingDefeatTimer = 0.55;
      this.hitstopTimer = 0.06;
    }
    this.pushHud();
  }

  private updatePickups(dt: number): void {
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      if (Math.hypot(p.x - this.player.x, p.y - this.player.y) < 32) {
        if (p.kind === 'shard') {
          this.shards += p.value;
          this.spawnFloatText(p.x, p.y, 16, `+${p.value} SHARDS`, '#a78bfa', 0.9);
        } else if (p.kind === 'energy_orb') {
          this.player.energy = Math.min(this.player.maxEnergy, this.player.energy + p.value);
          this.spawnFloatText(p.x, p.y, 16, `+${p.value} ENERGY`, '#38bdf8', 0.9);
        } else if (p.kind === 'powerup' && p.powerUpType) {
          this.player.powerUpType = p.powerUpType;
          this.player.powerUpCharges += 1;
          const info = POWERUP_INFO[p.powerUpType];
          this.spawnFloatText(p.x, p.y, 18, `${info.name.toUpperCase()} [Q]`, info.color, 1.0);
        }
        this.audio.playPickup(false);
        this.pickups.splice(i, 1);
      }
    }
  }

  private updateEnemies(dt: number): void {
    // Crowd attack token limit (max 3 enemies winding up/attacking simultaneously)
    let activeAttackers = this.enemies.filter((e) => e.state === 'windup' || e.state === 'attack').length;

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      e.hitFlashTimer = Math.max(0, e.hitFlashTimer - dt);
      e.attackCooldown = Math.max(0, e.attackCooldown - dt);

      if (e.state === 'ko') {
        e.koTimer -= dt;
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        e.vx *= 0.88;
        e.vy *= 0.88;
        if (e.koTimer <= 0) {
          this.enemies.splice(i, 1);
        }
        continue;
      }

      // Vertical physics for leapers
      if (e.z > 0 || e.vz !== 0) {
        e.vz -= 780 * dt;
        e.z += e.vz * dt;
        if (e.z <= 0) {
          e.z = 0;
          e.vz = 0;
        }
      }

      if (e.species === 'sans') {
        // Sans floats calmly near upper arena and teleports periodically
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          e.stateTimer = 2.8;
          e.targetX = 220 + Math.random() * (ARENA_WIDTH - 440);
          e.targetY = 150 + Math.random() * 140;
        }
        e.x += (e.targetX - e.x) * dt * 2.4;
        e.y += (e.targetY - e.y) * dt * 2.4;
        continue;
      }

      const dx = this.player.x - e.x;
      const dy = this.player.y - e.y;
      const dist = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      e.facing = ang;

      if (e.state === 'windup') {
        e.stateTimer -= dt;
        e.vx *= 0.85;
        e.vy *= 0.85;
        if (e.stateTimer <= 0) {
          e.state = 'attack';
          if (e.policy === 'charger') {
            e.stateTimer = 0.35;
            e.vx = Math.cos(Math.atan2(e.targetY - e.y, e.targetX - e.x)) * (e.speed * 3.1);
            e.vy = Math.sin(Math.atan2(e.targetY - e.y, e.targetX - e.x)) * (e.speed * 3.1);
          } else if (e.policy === 'leaper') {
            e.stateTimer = 0.5;
            e.vz = 260;
            e.vx = Math.cos(ang) * (e.speed * 2.2);
            e.vy = Math.sin(ang) * (e.speed * 2.2);
          } else if (e.policy === 'ranged') {
            e.stateTimer = 0.15;
            this.spawnEnemyProjectile(e, ang);
          } else {
            e.stateTimer = 0.2;
            if (dist < e.radius + 34 && this.player.z < 18) {
              this.damagePlayer(e.damage);
            }
          }
        }
      } else if (e.state === 'attack') {
        e.stateTimer -= dt;
        if ((e.policy === 'charger' || e.policy === 'leaper') && dist < e.radius + 22 && this.player.z < 20) {
          this.damagePlayer(e.damage);
        }
        if (e.stateTimer <= 0) {
          e.state = 'recover';
          e.stateTimer = 0.45;
          e.attackCooldown = 1.2 + Math.random() * 0.7;
        }
      } else if (e.state === 'recover') {
        e.stateTimer -= dt;
        e.vx *= 0.85;
        e.vy *= 0.85;
        if (e.stateTimer <= 0) {
          e.state = 'move';
        }
      } else {
        // Movement & policy initiation
        if (e.policy === 'ranged') {
          const desired = 260;
          const dir = dist > desired + 40 ? 1 : dist < desired - 60 ? -0.8 : 0;
          e.vx = e.vx * 0.8 + Math.cos(ang) * e.speed * dir * 0.2;
          e.vy = e.vy * 0.8 + Math.sin(ang) * e.speed * dir * 0.2;
          if (e.attackCooldown <= 0 && dist < 440 && activeAttackers < 4) {
            e.state = 'windup';
            e.stateTimer = 0.45;
            activeAttackers++;
          }
        } else if (e.policy === 'charger' || e.policy === 'leaper') {
          e.vx = e.vx * 0.82 + Math.cos(ang) * e.speed * 0.18;
          e.vy = e.vy * 0.82 + Math.sin(ang) * e.speed * 0.18;
          if (e.attackCooldown <= 0 && dist < 240 && activeAttackers < 3) {
            e.state = 'windup';
            e.stateTimer = 0.52;
            e.targetX = this.player.x;
            e.targetY = this.player.y;
            activeAttackers++;
          }
        } else {
          // Chaser
          e.vx = e.vx * 0.82 + Math.cos(ang) * e.speed * 0.18;
          e.vy = e.vy * 0.82 + Math.sin(ang) * e.speed * 0.18;
          if (e.attackCooldown <= 0 && dist < e.radius + 32 && activeAttackers < 4) {
            e.state = 'windup';
            e.stateTimer = 0.34;
            activeAttackers++;
          }
        }
      }

      // Soft separation between living enemies so they fan out instead of stacking
      for (let j = 0; j < this.enemies.length; j++) {
        if (i === j) continue;
        const other = this.enemies[j];
        if (other.state === 'ko' || other.species === 'sans') continue;
        const sdx = e.x - other.x;
        const sdy = e.y - other.y;
        const sdist = Math.hypot(sdx, sdy);
        const minSep = e.radius + other.radius + 8;
        if (sdist > 0.01 && sdist < minSep) {
          const push = ((minSep - sdist) / minSep) * 140 * dt;
          e.x += (sdx / sdist) * push;
          e.y += (sdy / sdist) * push;
        }
      }

      e.x = Math.max(40, Math.min(ARENA_WIDTH - 40, e.x + e.vx * dt));
      e.y = Math.max(44, Math.min(ARENA_HEIGHT - 44, e.y + e.vy * dt));
      e.walkPhase += Math.hypot(e.vx * dt, e.vy * dt) * 0.12;
    }
  }

  private spawnEnemyProjectile(e: EnemyEntity, ang: number): void {
    const speed = e.species === 'water_zombie' ? 320 : 250;
    const kind =
      e.species === 'water_zombie'
        ? 'trident'
        : e.species === 'magma_cube'
          ? 'fireball'
          : e.species === 'pig_zombie'
            ? 'spore'
            : 'arrow';
    const color =
      kind === 'fireball'
        ? '#f97316'
        : kind === 'spore'
          ? '#a3e635'
          : kind === 'trident'
            ? '#38bdf8'
            : '#f8fafc';
    this.projectiles.push({
      id: this.nextEntityId++,
      fromPlayer: false,
      kind,
      x: e.x,
      y: e.y,
      z: 10,
      vx: Math.cos(ang) * speed,
      vy: Math.sin(ang) * speed,
      radius: 7,
      damage: e.damage,
      life: 2.2,
      angle: ang,
      color,
    });
  }

  private updateSansBossPatterns(dt: number): void {
    const sans = this.enemies.find((e) => e.species === 'sans' && e.state !== 'ko');
    if (!sans) return;

    this.bossPatternTimer -= dt;
    if (this.bossPatternTimer > 0) return;

    this.bossPatternTimer = this.player.isSuper ? 1.85 : 1.55;
    const pattern = this.bossPatternStep % 3;
    this.bossPatternStep += 1;

    if (pattern === 0) {
      // Sweeping Bone Wall across arena (jump over with Space!)
      const fromLeft = this.bossPatternStep % 2 === 0;
      this.boneHazards.push({
        id: this.nextEntityId++,
        x: fromLeft ? 40 : ARENA_WIDTH - 64,
        y: Math.max(120, Math.min(ARENA_HEIGHT - 220, this.player.y - 90)),
        vx: fromLeft ? 280 : -280,
        vy: 0,
        w: 24,
        h: 180,
        heightZ: 28,
        life: 4.5,
        damage: 14,
        color: '#f8fafc',
      });
    } else if (pattern === 1) {
      // Gaster Blaster pair with clear laser telegraph!
      const angToPlayer = Math.atan2(this.player.y - 110, this.player.x - 160);
      this.blasters.push({
        id: this.nextEntityId++,
        x: 160,
        y: 110,
        angle: angToPlayer,
        state: 'telegraph',
        timer: 0.72,
        maxTimer: 0.72,
        width: 24,
        damage: 16,
      });
      const ang2 = Math.atan2(this.player.y - 110, this.player.x - (ARENA_WIDTH - 160));
      this.blasters.push({
        id: this.nextEntityId++,
        x: ARENA_WIDTH - 160,
        y: 110,
        angle: ang2,
        state: 'telegraph',
        timer: 0.72,
        maxTimer: 0.72,
        width: 24,
        damage: 16,
      });
      this.audio.playGasterBlaster(false);
    } else {
      // Bone ring burst from Sans
      const count = 8;
      for (let k = 0; k < count; k++) {
        const a = (k / count) * Math.PI * 2 + this.worldTime;
        this.projectiles.push({
          id: this.nextEntityId++,
          fromPlayer: false,
          kind: 'bone',
          x: sans.x,
          y: sans.y,
          z: 8,
          vx: Math.cos(a) * 230,
          vy: Math.sin(a) * 230,
          radius: 9,
          damage: 13,
          life: 2.8,
          angle: a,
          color: '#f8fafc',
        });
      }
    }
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.life <= 0 || p.x < 20 || p.x > ARENA_WIDTH - 20 || p.y < 20 || p.y > ARENA_HEIGHT - 20) {
        this.projectiles.splice(i, 1);
        continue;
      }

      if (p.fromPlayer) {
        for (const e of this.enemies) {
          if (e.state === 'ko') continue;
          if (Math.hypot(e.x - p.x, e.y - p.y) < e.radius + p.radius) {
            this.damageEnemy(e, p.damage, true, 'SUPER');
            this.projectiles.splice(i, 1);
            break;
          }
        }
      } else {
        if (Math.hypot(this.player.x - p.x, this.player.y - p.y) < 16 + p.radius && this.player.z < 26) {
          this.damagePlayer(p.damage);
          this.projectiles.splice(i, 1);
        }
      }
    }
  }

  private updateBlasters(dt: number): void {
    for (let i = this.blasters.length - 1; i >= 0; i--) {
      const gb = this.blasters[i];
      gb.timer -= dt;
      if (gb.state === 'telegraph' && gb.timer <= 0) {
        gb.state = 'firing';
        gb.timer = 0.42;
        this.audio.playGasterBlaster(true);
        this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.25);
      } else if (gb.state === 'firing') {
        // Point-to-ray collision
        const dx = this.player.x - gb.x;
        const dy = this.player.y - gb.y;
        const dirX = Math.cos(gb.angle);
        const dirY = Math.sin(gb.angle);
        const along = dx * dirX + dy * dirY;
        const perp = Math.abs(-dx * dirY + dy * dirX);
        if (along > 0 && perp < gb.width * 0.65 && this.player.z < 36) {
          this.damagePlayer(gb.damage);
        }
        if (gb.timer <= 0) {
          gb.state = 'fade';
          gb.timer = 0.18;
        }
      } else if (gb.state === 'fade' && gb.timer <= 0) {
        this.blasters.splice(i, 1);
      }
    }
  }

  private updateBoneHazards(dt: number): void {
    for (let i = this.boneHazards.length - 1; i >= 0; i--) {
      const b = this.boneHazards[i];
      b.life -= dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.life <= 0) {
        this.boneHazards.splice(i, 1);
        continue;
      }
      if (
        this.player.x > b.x - 10 &&
        this.player.x < b.x + b.w + 10 &&
        this.player.y > b.y - 10 &&
        this.player.y < b.y + b.h + 10 &&
        this.player.z < b.heightZ
      ) {
        this.damagePlayer(b.damage);
      }
    }
  }

  private checkWaveProgression(dt: number): void {
    const level = LEVELS[this.levelIndex];
    if (level.environment === 'void') return;

    const living = this.enemies.some((e) => e.state !== 'ko');
    if (living) return;

    if (this.waveIndex < level.wavesCount) {
      this.waveClearDelay += dt;
      if (this.waveClearDelay >= 1.1) {
        this.waveClearDelay = 0;
        this.waveIndex += 1;
        this.showBanner(`WAVE ${this.waveIndex} / ${level.wavesCount}`, 2.0);
        this.spawnWave();
      }
    } else if (!this.shrineSpawned) {
      this.shrineSpawned = true;
      this.shrineAutoOpenTimer = 0.85;
      this.showBanner('REALM CLEARED — OPENING MORAL SHRINE...', 2.5);
      this.pushHud();
    } else if (!this.shrineCompleted && this.shrineAutoOpenTimer > 0) {
      this.shrineAutoOpenTimer -= dt;
      if (this.shrineAutoOpenTimer <= 0) {
        if (level.dilemma) {
          this.setScreen('dialogue');
        } else if (this.levelIndex + 1 < LEVELS.length) {
          this.teleportTimer = 0.95;
        }
      }
    }
  }

  private getNearbyInteractable(): string | null {
    const level = LEVELS[this.levelIndex];
    if (!this.shrineSpawned || level.environment === 'void') return null;

    if (!this.shrineCompleted && Math.hypot(this.player.x - this.shrinePos.x, this.player.y - this.shrinePos.y) < 76) {
      return '[E] Examine Moral Shrine';
    }
    if (Math.hypot(this.player.x - this.forgePos.x, this.player.y - this.forgePos.y) < 72) {
      return '[E] Open Equipment Forge';
    }
    if (this.portalOpen && Math.hypot(this.player.x - this.portalPos.x, this.player.y - this.portalPos.y) < 76) {
      const nextName = LEVELS[this.levelIndex + 1]?.name ?? "No Man's Land";
      return `[E] Enter Portal → ${nextName}`;
    }
    return null;
  }

  private handleInteract(): void {
    const near = this.getNearbyInteractable();
    if (!near) return;
    if (near.includes('Moral Shrine')) {
      this.setScreen('dialogue');
    } else if (near.includes('Equipment Forge')) {
      this.callbacks.onOpenArmory();
    } else if (near.includes('Enter Portal')) {
      if (this.levelIndex + 1 < LEVELS.length) {
        this.loadLevel(this.levelIndex + 1);
      }
    }
  }

  private finishCampaign(victory: boolean): void {
    const ending = resolveCampaignEnding({
      victory,
      emeralds: this.emeralds,
      choices: this.choices,
      stats: this.stats,
    });
    this.audio.stopMusic();
    this.audio.playEndSting(victory);
    this.setScreen('gameover');
    this.callbacks.onGameEnd(ending, { ...this.stats }, [...this.choices]);
  }

  private spawnParticles(x: number, y: number, z: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
      const a = Math.random() * Math.PI * 2;
      const spd = 40 + Math.random() * 140;
      p.active = true;
      p.x = x;
      p.y = y;
      p.z = z;
      p.vx = Math.cos(a) * spd;
      p.vy = Math.sin(a) * spd;
      p.vz = 60 + Math.random() * 110;
      p.size = 3 + Math.random() * 4;
      p.color = color;
      p.maxLife = 0.3 + Math.random() * 0.25;
      p.life = p.maxLife;
      p.gravity = 420;
    }
  }

  private spawnFloatText(x: number, y: number, z: number, text: string, color: string, scale: number): void {
    const f = this.floatingTexts[this.floatCursor];
    this.floatCursor = (this.floatCursor + 1) % MAX_FLOATS;
    f.active = true;
    f.x = x;
    f.y = y;
    f.z = z;
    f.vy = -34;
    f.text = text;
    f.color = color;
    f.maxLife = 0.85;
    f.life = 0.85;
    f.scale = scale;
  }

  private updateParticlesAndFloats(dt: number): void {
    for (const p of this.particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vz -= p.gravity * dt;
      p.z = Math.max(0, p.z + p.vz * dt);
    }
    for (const f of this.floatingTexts) {
      if (!f.active) continue;
      f.life -= dt;
      if (f.life <= 0) {
        f.active = false;
        continue;
      }
      f.y += f.vy * dt;
    }
  }

  private showBanner(msg: string, seconds: number): void {
    this.statusBanner = msg;
    this.statusBannerTimer = seconds;
  }

  private render(): void {
    const ctx = this.ctx;
    const level = LEVELS[this.levelIndex];

    ctx.save();
    // Decaying trauma^2 camera shake
    if (this.cameraTrauma > 0) {
      const shake = this.cameraTrauma * this.cameraTrauma * 12;
      ctx.translate((Math.random() - 0.5) * shake * 2, (Math.random() - 0.5) * shake * 2);
    }

    drawArenaEnvironment(ctx, level, this.worldTime, this.arenaCacheCanvas);

    // Draw Shrine, Forge, Portal after final wave
    if (this.shrineSpawned && level.environment !== 'void') {
      if (!this.shrineCompleted && level.dilemma) {
        drawWorldInteractable(
          ctx,
          this.shrinePos.x,
          this.shrinePos.y,
          'shrine',
          level.dilemma.emeraldName,
          this.worldTime
        );
      }
      drawWorldInteractable(ctx, this.forgePos.x, this.forgePos.y, 'forge', null, this.worldTime);
      if (this.portalOpen) {
        drawWorldInteractable(ctx, this.portalPos.x, this.portalPos.y, 'portal', null, this.worldTime);
      }
    }

    // Pickups & bone hazards
    for (const p of this.pickups) {
      drawPickup(ctx, p, this.worldTime);
    }
    for (const b of this.boneHazards) {
      drawBoneHazard(ctx, b);
    }

    // Depth-sorted actors (player + enemies by Y)
    const actors: Array<{ y: number; draw: () => void }> = [
      { y: this.player.y, draw: () => drawPlayer(ctx, this.player, this.worldTime) },
    ];
    for (const e of this.enemies) {
      actors.push({ y: e.y, draw: () => drawEnemy(ctx, e, this.worldTime) });
    }
    actors.sort((a, b) => a.y - b.y);
    for (const a of actors) {
      a.draw();
    }

    // Projectiles & Gaster Blasters
    for (const proj of this.projectiles) {
      drawProjectile(ctx, proj);
    }
    for (const gb of this.blasters) {
      drawGasterBlaster(ctx, gb, this.worldTime);
    }

    // Pooled particles
    for (const p of this.particles) {
      if (!p.active) continue;
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x - p.size / 2), Math.round(p.y - p.z - p.size / 2), p.size, p.size);
    }
    ctx.globalAlpha = 1;

    // Pooled floating combat text
    ctx.textAlign = 'center';
    for (const f of this.floatingTexts) {
      if (!f.active) continue;
      ctx.globalAlpha = Math.max(0, f.life / f.maxLife);
      ctx.font = `700 ${Math.round(14 * f.scale)}px "JetBrains Mono", monospace`;
      ctx.fillStyle = '#000000';
      ctx.fillText(f.text, f.x + 1, f.y - f.z + 1);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y - f.z);
    }
    ctx.globalAlpha = 1;

    // Teleportation warp beam overlay between levels
    if (this.teleportTimer > 0) {
      const progress = 1 - Math.max(0, Math.min(1, this.teleportTimer / 0.95));
      ctx.fillStyle = `rgba(56, 189, 248, ${0.15 + progress * 0.45})`;
      ctx.fillRect(this.player.x - 24 * (1 - progress * 0.4), 0, 48 * (1 - progress * 0.4), this.player.y);
      ctx.fillStyle = `rgba(224, 242, 254, ${progress * 0.45})`;
      ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);
    }

    ctx.restore();
  }

  public pushHud(): void {
    const level = LEVELS[this.levelIndex];
    const sans = this.enemies.find((e) => e.species === 'sans');
    const canSuper = canActivateSuperForm({
      levelIndex: this.levelIndex,
      emeraldsCount: this.emeralds.length,
      hp: this.player.hp,
      isSuper: this.player.isSuper,
      superUsedThisBoss: this.player.superUsedThisBoss,
    });

    this.callbacks.onHudUpdate({
      screen: this.screen,
      levelIndex: this.levelIndex,
      levelName: level.name,
      levelSubtitle: level.subtitle,
      waveIndex: this.waveIndex,
      wavesTotal: level.wavesCount,
      hp: Math.round(this.player.hp),
      maxHp: this.player.maxHp,
      delayedHp: Math.round(this.delayedHp),
      stamina: Math.round(this.player.stamina),
      maxStamina: this.player.maxStamina,
      energy: Math.round(this.player.energy),
      maxEnergy: this.player.maxEnergy,
      heavyCooldown: Number(this.player.heavyCooldown.toFixed(1)),
      heavyMaxCooldown: this.player.heavyMaxCooldown,
      emeralds: [...this.emeralds],
      shards: this.shards,
      powerUpType: this.player.powerUpType,
      powerUpCharges: this.player.powerUpCharges,
      isSuper: this.player.isSuper,
      superTimer: Number(this.player.superTimer.toFixed(1)),
      canActivateSuper: canSuper,
      bossActive: level.environment === 'void',
      bossName: 'SANS UNDERTALE',
      bossHp: sans ? Math.round(sans.hp) : 0,
      bossMaxHp: sans ? sans.maxHp : 360,
      bossImmune: !this.player.isSuper,
      nearInteractable: this.getNearbyInteractable(),
      bpm: this.audio.getCurrentBpm(),
      beatPhase: this.audio.getBeatPhase(),
      lastRhythmLabel: this.lastRhythmLabel,
      adaptiveDifficulty: this.getAdaptiveDiff(),
      elapsedSeconds: Math.floor(this.stats.elapsedSeconds),
      muted: this.audio.isMuted(),
      activeDilemma: this.screen === 'dialogue' ? level.dilemma : null,
      statusBanner: this.statusBanner,
    });
  }

  private screenToWorld(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return { x: ARENA_WIDTH * 0.5, y: ARENA_HEIGHT * 0.5 };
    }
    const nx = (clientX - rect.left) / rect.width;
    const ny = (clientY - rect.top) / rect.height;
    return {
      x: Math.max(0, Math.min(ARENA_WIDTH, nx * ARENA_WIDTH)),
      y: Math.max(0, Math.min(ARENA_HEIGHT, ny * ARENA_HEIGHT)),
    };
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (this.screen === 'playing') {
      this.audio.ensureUnlocked();
    }
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'ArrowDown') {
      if (this.screen === 'playing') {
        e.preventDefault();
      }
    }
    if (!this.heldKeys.has(e.code)) {
      this.justPressed.add(e.code);
    }
    this.heldKeys.add(e.code);

    if (e.code === 'KeyM') {
      this.audio.toggleMute();
      this.pushHud();
    } else if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) {
      if (this.screen === 'playing') {
        this.setScreen('paused');
      } else if (this.screen === 'paused') {
        this.setScreen('playing');
      }
    } else if (e.code === 'KeyK' && this.screen === 'playing' && e.ctrlKey) {
      // Quick save shortcut
      this.callbacks.onSaveRequested();
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.heldKeys.delete(e.code);
  };

  private onBlur = (): void => {
    this.heldKeys.clear();
    this.justPressed.clear();
  };

  private onMouseMove = (e: MouseEvent): void => {
    this.pointerWorld = this.screenToWorld(e.clientX, e.clientY);
  };

  private onMouseDown = (e: MouseEvent): void => {
    if (this.screen !== 'playing') return;
    this.audio.ensureUnlocked();
    this.pointerWorld = this.screenToWorld(e.clientX, e.clientY);
    if (e.button === 0) {
      this.leftClickQueued = true;
    } else if (e.button === 2) {
      this.rightClickQueued = true;
    }
  };

  private onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private attachListeners(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('visibilitychange', this.onBlur);
    this.canvas.addEventListener('mousemove', this.onMouseMove);
    this.canvas.addEventListener('mousedown', this.onMouseDown);
    this.canvas.addEventListener('contextmenu', this.onContextMenu);
  }

  private detachListeners(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('visibilitychange', this.onBlur);
    this.canvas.removeEventListener('mousemove', this.onMouseMove);
    this.canvas.removeEventListener('mousedown', this.onMouseDown);
    this.canvas.removeEventListener('contextmenu', this.onContextMenu);
  }
}
