import { useCallback, useEffect, useRef, useState } from 'react';
import { ArmoryModal } from './components/ArmoryModal';
import { EndCreditsModal } from './components/EndCreditsModal';
import { GameHUD } from './components/GameHUD';
import { MoralChoiceModal } from './components/MoralChoiceModal';
import { PauseModal } from './components/PauseModal';
import { SaveLoadModal } from './components/SaveLoadModal';
import { TitleScreen } from './components/TitleScreen';
import { GameEngine } from './game/engine';
import { ARENA_HEIGHT, ARENA_WIDTH, LEVELS } from './game/levels';
import {
  deleteSaveSlot,
  loadAllSaveSlots,
  loadPersistentMeta,
  savePersistentMeta,
  writeSaveSlot,
} from './game/storage';
import type {
  CampaignEnding,
  ChoiceRecord,
  HudStateSnapshot,
  MoralChoiceOption,
  PerformanceStats,
  SaveSlotData,
  UpgradeLevels,
} from './game/types';

const INITIAL_HUD: HudStateSnapshot = {
  screen: 'title',
  levelIndex: 0,
  levelName: LEVELS[0].name,
  levelSubtitle: LEVELS[0].subtitle,
  waveIndex: 1,
  wavesTotal: LEVELS[0].wavesCount,
  hp: 100,
  maxHp: 100,
  delayedHp: 100,
  stamina: 100,
  maxStamina: 100,
  energy: 100,
  maxEnergy: 100,
  heavyCooldown: 0,
  heavyMaxCooldown: 2.4,
  emeralds: [],
  shards: 0,
  powerUpType: 'heal_flask',
  powerUpCharges: 2,
  isSuper: false,
  superTimer: 0,
  canActivateSuper: false,
  bossActive: false,
  bossName: 'SANS UNDERTALE',
  bossHp: 360,
  bossMaxHp: 360,
  bossImmune: true,
  nearInteractable: null,
  bpm: 112,
  beatPhase: 0,
  lastRhythmLabel: '',
  adaptiveDifficulty: 1,
  elapsedSeconds: 0,
  muted: false,
  activeDilemma: null,
  statusBanner: null,
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [hud, setHud] = useState<HudStateSnapshot>(INITIAL_HUD);
  const [meta, setMeta] = useState(() => loadPersistentMeta());
  const [saveSlots, setSaveSlots] = useState<(SaveSlotData | null)[]>(() => loadAllSaveSlots());
  const [showSaveLoad, setShowSaveLoad] = useState(false);
  const [showArmory, setShowArmory] = useState(false);
  const [endData, setEndData] = useState<{
    ending: CampaignEnding;
    stats: PerformanceStats;
    choices: ChoiceRecord[];
  } | null>(null);

  const metaRef = useRef(meta);
  metaRef.current = meta;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new GameEngine(canvas, {
      onHudUpdate: (snapshot) => setHud(snapshot),
      onGameEnd: (ending, stats, choices) => {
        setEndData({ ending, stats, choices });
        const latestMeta = loadPersistentMeta();
        const earnedShards = engine.getShards();
        const nextMeta = {
          ...latestMeta,
          shardsBank: Math.max(latestMeta.shardsBank, earnedShards),
          victories: latestMeta.victories + (ending.victory ? 1 : 0),
          bestRank: ending.victory ? ending.rank : latestMeta.bestRank,
        };
        savePersistentMeta(nextMeta);
        setMeta(nextMeta);
      },
      onSaveRequested: () => setShowSaveLoad(true),
      onOpenArmory: () => {
        engine.setScreen('armory');
        setShowArmory(true);
      },
    });
    engineRef.current = engine;

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      const m = metaRef.current;
      const stageParam = Number(params.get('stage'));
      const emeraldsParam = Number(params.get('emeralds'));
      if (!Number.isNaN(stageParam) && stageParam >= 0 && stageParam < LEVELS.length) {
        engine.jumpToLevelForPractice(stageParam, emeraldsParam >= 7);
      } else {
        engine.startNewCampaign(m.upgrades, m.shardsBank);
      }
    }

    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  const handleStartNew = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    setEndData(null);
    setShowSaveLoad(false);
    setShowArmory(false);
    const activeElem = document.activeElement as HTMLElement | null;
    activeElem?.blur?.();
    engine.audio.ensureUnlocked();
    engine.startNewCampaign(meta.upgrades, meta.shardsBank);
    canvasRef.current?.focus();
  }, [meta]);

  const handleSaveToSlot = useCallback((slotId: number) => {
    const engine = engineRef.current;
    if (!engine) return;
    const slotData = engine.exportSaveSlot(slotId);
    const updated = writeSaveSlot(slotId, slotData);
    setSaveSlots(updated);
    const nextMeta = {
      ...metaRef.current,
      shardsBank: engine.getShards(),
      upgrades: engine.getUpgrades(),
    };
    savePersistentMeta(nextMeta);
    setMeta(nextMeta);
  }, []);

  const handleLoadFromSlot = useCallback((slot: SaveSlotData) => {
    const engine = engineRef.current;
    if (!engine) return;
    setEndData(null);
    setShowSaveLoad(false);
    setShowArmory(false);
    engine.audio.ensureUnlocked();
    engine.loadFromSave(slot);
    canvasRef.current?.focus();
  }, []);

  const handleDeleteSlot = useCallback((slotId: number) => {
    setSaveSlots(deleteSaveSlot(slotId));
  }, []);

  const handleUpgrade = useCallback(
    (slot: keyof UpgradeLevels, nextLevel: number, cost: number) => {
      const engine = engineRef.current;
      const inGame = hud.screen !== 'title';
      const currentShards = inGame && engine ? engine.getShards() : meta.shardsBank;
      if (currentShards < cost) return;

      const nextShards = currentShards - cost;
      const currentUpgrades = inGame && engine ? engine.getUpgrades() : meta.upgrades;
      const nextUpgrades: UpgradeLevels = { ...currentUpgrades, [slot]: nextLevel };

      if (inGame && engine) {
        engine.applyUpgradeChange(nextUpgrades, nextShards);
      }

      const nextMeta = {
        ...meta,
        shardsBank: nextShards,
        upgrades: nextUpgrades,
      };
      savePersistentMeta(nextMeta);
      setMeta(nextMeta);
    },
    [hud.screen, meta]
  );

  const handleMoralChoice = useCallback((option: MoralChoiceOption) => {
    engineRef.current?.resolveMoralChoice(option);
    canvasRef.current?.focus();
  }, []);

  const handleResume = useCallback(() => {
    setShowSaveLoad(false);
    setShowArmory(false);
    engineRef.current?.setScreen('playing');
    canvasRef.current?.focus();
  }, []);

  const handleReturnTitle = useCallback(() => {
    setEndData(null);
    setShowSaveLoad(false);
    setShowArmory(false);
    engineRef.current?.audio.stopMusic();
    engineRef.current?.setScreen('title');
  }, []);

  const hasAnySave = saveSlots.some((s) => s !== null);
  const currentShards =
    hud.screen !== 'title' && engineRef.current ? hud.shards : meta.shardsBank;
  const currentUpgrades =
    hud.screen !== 'title' && engineRef.current ? engineRef.current.getUpgrades() : meta.upgrades;

  return (
    <div className="relative flex h-screen w-screen items-center justify-center overflow-hidden bg-[#07090e]">
      {/* Isolated Canvas Mount */}
      <div className="relative flex h-full w-full items-center justify-center">
        <canvas
          ref={canvasRef}
          data-testid="game-canvas"
          tabIndex={0}
          width={ARENA_WIDTH}
          height={ARENA_HEIGHT}
          className="max-h-full max-w-full cursor-crosshair object-contain outline-none"
          style={{ imageRendering: 'pixelated' }}
        />
      </div>

      {/* Title Screen */}
      {hud.screen === 'title' ? (
        <TitleScreen
          meta={meta}
          hasAnySave={hasAnySave}
          onStartNew={handleStartNew}
          onOpenLoad={() => setShowSaveLoad(true)}
          onOpenArmory={() => setShowArmory(true)}
        />
      ) : null}

      {/* Active Playing HUD */}
      {hud.screen !== 'title' && hud.screen !== 'gameover' ? (
        <GameHUD
          hud={hud}
          onToggleMute={() => {
            engineRef.current?.audio.toggleMute();
            engineRef.current?.pushHud();
          }}
          onPause={() => {
            if (hud.screen === 'playing') {
              engineRef.current?.setScreen('paused');
            } else if (hud.screen === 'paused') {
              handleResume();
            }
          }}
          onOpenSave={() => {
            if (hud.screen === 'playing') {
              engineRef.current?.setScreen('paused');
            }
            setShowSaveLoad(true);
          }}
        />
      ) : null}

      {/* Moral Dilemma Overlay */}
      {hud.screen === 'dialogue' && hud.activeDilemma ? (
        <MoralChoiceModal dilemma={hud.activeDilemma} onChoose={handleMoralChoice} />
      ) : null}

      {/* Pause Modal */}
      {hud.screen === 'paused' && !showSaveLoad && !showArmory ? (
        <PauseModal
          levelName={hud.levelName}
          emeraldsCount={hud.emeralds.length}
          onResume={handleResume}
          onOpenSaveLoad={() => setShowSaveLoad(true)}
          onOpenArmory={() => setShowArmory(true)}
          onRestartLevel={() => {
            engineRef.current?.restartCurrentLevel();
            canvasRef.current?.focus();
          }}
          onReturnTitle={handleReturnTitle}
        />
      ) : null}

      {/* Save / Load Modal */}
      {showSaveLoad ? (
        <SaveLoadModal
          slots={saveSlots}
          canSaveCurrent={hud.screen !== 'title' && hud.screen !== 'gameover'}
          onSaveToSlot={handleSaveToSlot}
          onLoadFromSlot={handleLoadFromSlot}
          onDeleteSlot={handleDeleteSlot}
          onClose={() => {
            setShowSaveLoad(false);
            if (hud.screen === 'paused') {
              handleResume();
            }
          }}
        />
      ) : null}

      {/* Armory / Upgrades Modal */}
      {showArmory ? (
        <ArmoryModal
          shards={currentShards}
          upgrades={currentUpgrades}
          onUpgrade={handleUpgrade}
          onClose={() => {
            setShowArmory(false);
            if (hud.screen === 'armory' || hud.screen === 'paused') {
              handleResume();
            }
          }}
        />
      ) : null}

      {/* End Credits / Victory / Game Over Modal */}
      {hud.screen === 'gameover' && endData ? (
        <EndCreditsModal
          ending={endData.ending}
          stats={endData.stats}
          choices={endData.choices}
          onPlayAgain={handleStartNew}
          onReturnTitle={handleReturnTitle}
        />
      ) : null}
    </div>
  );
}
