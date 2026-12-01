export type GameScreenState = 'title' | 'playing' | 'paused' | 'dialogue' | 'armory' | 'gameover';

export type MoralPrinciple = 'Accountability' | 'Integrity' | 'Responsibility';

export type EnemySpecies =
  | 'zombie'
  | 'skeleton'
  | 'goat'
  | 'desert_zombie'
  | 'pig_zombie'
  | 'water_zombie'
  | 'magma_cube'
  | 'sans';

export type EnemyPolicy = 'chaser' | 'ranged' | 'charger' | 'leaper' | 'splitter';

export type PowerUpType = 'heal_flask' | 'chaos_burst' | 'haste_sigil' | 'aegis_ward';

export interface PlatformRect {
  x: number;
  y: number;
  w: number;
  h: number;
  elevation: number; // visual ledge height in px
  kind: 'stone' | 'wood' | 'ice' | 'sandstone' | 'moss' | 'coral' | 'obsidian' | 'void';
}

export interface HazardRect {
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'pit' | 'quicksand' | 'lava' | 'geyser' | 'spikes';
}

export interface MoralChoiceOption {
  id: 'good' | 'shortcut';
  label: string;
  subtext: string;
  outcomeText: string;
  grantsEmerald: boolean;
  bonusShards: number;
  hpDelta: number;
}

export interface MoralDilemma {
  id: string;
  principle: MoralPrinciple;
  shrineTitle: string;
  speaker: string;
  prompt: string;
  emeraldName: string;
  emeraldColor: string;
  options: [MoralChoiceOption, MoralChoiceOption];
}

export interface LevelConfig {
  id: number;
  slug: string;
  name: string;
  subtitle: string;
  environment: 'dungeon' | 'mineshaft' | 'mountain' | 'desert' | 'forest' | 'sea' | 'nether' | 'void';
  enemySpecies: EnemySpecies;
  enemyLabel: string;
  wavesCount: number;
  baseEnemyCount: number;
  baseBpm: number;
  palette: {
    floorA: string;
    floorB: string;
    wall: string;
    accent: string;
    ambient: string;
  };
  platforms: PlatformRect[];
  hazards: HazardRect[];
  dilemma: MoralDilemma | null;
  introQuote: string;
}

export interface UpgradeLevels {
  blade: number; // 0..4
  armor: number; // 0..4
  boots: number; // 0..4
  core: number;  // 0..4
}

export interface EquipmentTier {
  level: number;
  name: string;
  description: string;
  cost: number;
  bonusValue: number;
}

export interface ChoiceRecord {
  levelId: number;
  principle: MoralPrinciple;
  choseGood: boolean;
  emeraldName: string;
}

export interface PlayerSnapshot {
  x: number;
  y: number;
  z: number;
  vz: number;
  vx: number;
  vy: number;
  facingAngle: number;
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  energy: number;
  maxEnergy: number;
  heavyCooldown: number;
  heavyMaxCooldown: number;
  powerUpType: PowerUpType;
  powerUpCharges: number;
  isSuper: boolean;
  superTimer: number;
  superUsedThisBoss: boolean;
  shieldTimer: number;
  hasteTimer: number;
  dodgeTimer: number;
  invulnTimer: number;
  attackAnimTimer: number;
  attackIsHeavy: boolean;
  walkDistance: number;
  squashX: number;
  squashY: number;
}

export interface EnemyEntity {
  id: number;
  species: EnemySpecies;
  policy: EnemyPolicy;
  variantName: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  radius: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  facing: number;
  hitFlashTimer: number;
  state: 'idle' | 'move' | 'windup' | 'attack' | 'recover' | 'ko';
  stateTimer: number;
  koTimer: number;
  walkPhase: number;
  attackCooldown: number;
  targetX: number;
  targetY: number;
  splitGeneration: number; // for magma cubes
}

export interface ProjectileEntity {
  id: number;
  fromPlayer: boolean;
  kind: 'bone' | 'arrow' | 'fireball' | 'trident' | 'spore' | 'frost' | 'chaos_bolt' | 'super_wave';
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  life: number;
  angle: number;
  color: string;
}

export interface GasterBlaster {
  id: number;
  x: number;
  y: number;
  angle: number;
  state: 'telegraph' | 'firing' | 'fade';
  timer: number;
  maxTimer: number;
  width: number;
  damage: number;
}

export interface BoneWallHazard {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  heightZ: number; // jumpable with Space!
  life: number;
  damage: number;
  color: string;
}

export interface WorldPickup {
  id: number;
  x: number;
  y: number;
  kind: 'powerup' | 'shard' | 'energy_orb';
  powerUpType?: PowerUpType;
  value: number;
  bobPhase: number;
}

export interface FloatingText {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  gravity: number;
}

export interface PerformanceStats {
  damageTaken: number;
  enemiesDefeated: number;
  rhythmHits: number;
  totalAttacks: number;
  elapsedSeconds: number;
}

export interface HudStateSnapshot {
  screen: GameScreenState;
  levelIndex: number;
  levelName: string;
  levelSubtitle: string;
  waveIndex: number;
  wavesTotal: number;
  hp: number;
  maxHp: number;
  delayedHp: number;
  stamina: number;
  maxStamina: number;
  energy: number;
  maxEnergy: number;
  heavyCooldown: number;
  heavyMaxCooldown: number;
  emeralds: string[];
  shards: number;
  powerUpType: PowerUpType;
  powerUpCharges: number;
  isSuper: boolean;
  superTimer: number;
  canActivateSuper: boolean;
  bossActive: boolean;
  bossName: string;
  bossHp: number;
  bossMaxHp: number;
  bossImmune: boolean;
  nearInteractable: string | null;
  bpm: number;
  beatPhase: number; // 0..1
  lastRhythmLabel: string;
  adaptiveDifficulty: number;
  elapsedSeconds: number;
  muted: boolean;
  activeDilemma: MoralDilemma | null;
  statusBanner: string | null;
}

export interface CampaignEnding {
  victory: boolean;
  hasAllEmeralds: boolean;
  headline: string;
  trialMessage: string;
  narrative: string;
  rank: string;
  accountabilityScore: number;
}

export interface SaveSlotData {
  slotId: number;
  savedAt: string;
  levelIndex: number;
  levelName: string;
  hp: number;
  maxHp: number;
  energy: number;
  stamina: number;
  emeralds: string[];
  choices: ChoiceRecord[];
  shards: number;
  upgrades: UpgradeLevels;
  powerUpType: PowerUpType;
  powerUpCharges: number;
  stats: PerformanceStats;
}
