import { EMERALD_COLORS, POWERUP_INFO } from '../game/levels';
import type { HudStateSnapshot } from '../game/types';

const EMERALD_ORDER = [
  'Emerald of Candor',
  'Emerald of Honor',
  'Emerald of Vigilance',
  'Emerald of Atonement',
  'Emerald of Guardianship',
  'Emerald of Sacrifice',
  'Emerald of Truth',
];

interface GameHUDProps {
  hud: HudStateSnapshot;
  onToggleMute: () => void;
  onPause: () => void;
  onOpenSave: () => void;
}

export function GameHUD({ hud, onToggleMute, onPause, onOpenSave }: GameHUDProps) {
  const hpPct = Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100));
  const delayedPct = Math.max(hpPct, Math.min(100, (hud.delayedHp / hud.maxHp) * 100));
  const stamPct = Math.max(0, Math.min(100, (hud.stamina / hud.maxStamina) * 100));
  const energyPct = Math.max(0, Math.min(100, (hud.energy / hud.maxEnergy) * 100));
  const heavyReady = hud.heavyCooldown <= 0;
  const heavyPct = heavyReady
    ? 100
    : Math.max(0, Math.min(100, (1 - hud.heavyCooldown / hud.heavyMaxCooldown) * 100));

  const powerInfo = POWERUP_INFO[hud.powerUpType];
  const beatDist = Math.min(hud.beatPhase, 1 - hud.beatPhase);
  const inBeatWindow = beatDist <= 0.2;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 select-none">
      {/* Low-HP peripheral danger vignette */}
      {hud.hp <= 35 && !hud.isSuper ? (
        <div
          className="fixed inset-0 transition-opacity duration-300"
          style={{
            boxShadow: 'inset 0 0 90px rgba(220, 38, 38, 0.42)',
          }}
        />
      ) : null}

      {/* Top-Left Cluster: Vitality, Stamina, Energy, Heavy CD, Power-Up, Super Form */}
      <div className="fixed top-4 left-4 flex flex-col gap-2">
        <div className="w-64 rounded bg-[#0c1018]/88 px-3 py-2.5 shadow-[0_4px_16px_rgba(0,0,0,0.55)] ring-1 ring-white/10">
          {/* HP Bar with delayed trailing damage ghost bar */}
          <div className="mb-1 flex items-baseline justify-between">
            <span className="font-display text-[11px] font-bold tracking-wider text-slate-300">
              HP {hud.isSuper ? '· INVULNERABLE' : hud.hp <= 40 ? '· CRITICAL' : ''}
            </span>
            <span className="font-mono-tabular text-sm font-bold text-white hud-text-stroke">
              {hud.hp}/{hud.maxHp}
            </span>
          </div>
          <div className="relative h-3 w-full overflow-hidden rounded-sm bg-slate-900 ring-1 ring-white/10">
            <div
              className="absolute inset-y-0 left-0 bg-amber-300/70 transition-[width] duration-150"
              style={{ width: `${delayedPct}%` }}
            />
            <div
              className={`absolute inset-y-0 left-0 transition-[width] duration-75 ${
                hud.isSuper ? 'bg-yellow-400' : hud.hp <= 40 ? 'bg-red-500' : 'bg-emerald-500'
              }`}
              style={{ width: `${hpPct}%` }}
            />
          </div>

          {/* Stamina & Energy Split Bars */}
          <div className="mt-2 grid grid-cols-2 gap-2">
            <div>
              <div className="flex justify-between text-[10px] text-slate-400">
                <span>STAMINA</span>
                <span className="font-mono-tabular text-amber-300">{hud.stamina}</span>
              </div>
              <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-sm bg-slate-900">
                <div
                  className="h-full bg-amber-400 transition-[width] duration-75"
                  style={{ width: `${stamPct}%` }}
                />
              </div>
            </div>
            <div>
              <div className="flex justify-between text-[10px] text-slate-400">
                <span>ENERGY</span>
                <span className="font-mono-tabular text-sky-300">{hud.energy}</span>
              </div>
              <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-sm bg-slate-900">
                <div
                  className="h-full bg-sky-400 transition-[width] duration-75"
                  style={{ width: `${energyPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* Heavy Attack Cooldown & Power-Up [Q] */}
          <div className="mt-2 flex items-center justify-between gap-2 border-t border-white/10 pt-2 text-[11px]">
            <div className="flex-1">
              <div className="flex justify-between text-[10px] text-slate-400">
                <span>HEAVY [RMB]</span>
                <span className="font-mono-tabular text-slate-200">
                  {heavyReady ? 'READY' : `${hud.heavyCooldown.toFixed(1)}s`}
                </span>
              </div>
              <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-sm bg-slate-900">
                <div
                  className={`h-full ${heavyReady ? 'bg-orange-400' : 'bg-orange-700'}`}
                  style={{ width: `${heavyPct}%` }}
                />
              </div>
            </div>

            <div className="flex items-center gap-1.5 pl-2 text-right">
              <span
                className="inline-block h-2.5 w-2.5 rounded-xs"
                style={{ backgroundColor: powerInfo.color }}
              />
              <span className="font-mono-tabular text-[10px] text-slate-200 whitespace-nowrap">
                [Q] {powerInfo.name.split(' ')[0]} ×{hud.powerUpCharges}
              </span>
            </div>
          </div>
        </div>

        {/* Super Form Prompt / Active Timer */}
        {hud.canActivateSuper ? (
          <div className="rounded border border-yellow-400 bg-yellow-950/90 px-3 py-2 text-xs font-bold tracking-wide text-yellow-200 shadow-lg">
            [Y] TRANSFORM: GOLDEN SUPER FORM READY!
          </div>
        ) : null}

        {hud.isSuper ? (
          <div className="rounded border border-yellow-300 bg-yellow-500/20 px-3 py-1.5 text-xs font-bold tracking-wider text-yellow-200">
            SUPER FORM · FLIGHT &amp; INVULNERABLE ·{' '}
            <span className="font-mono-tabular">{hud.superTimer.toFixed(1)}s</span>
          </div>
        ) : null}
      </div>

      {/* Top-Center Boss Health Bar (No Man's Land vs Sans) */}
      {hud.bossActive ? (
        <div className="fixed top-4 left-1/2 w-[min(460px,54vw)] -translate-x-1/2 rounded bg-[#0c1018]/92 px-4 py-2 ring-1 ring-sky-400/35">
          <div className="mb-1 flex items-center justify-between text-xs">
            <span className="font-display font-bold tracking-widest text-sky-300">
              {hud.bossName}
            </span>
            <span className="font-mono-tabular text-[11px] font-semibold text-slate-300">
              {hud.bossImmune ? 'IMMUNE (SUPER FORM REQUIRED)' : `${hud.bossHp} / ${hud.bossMaxHp}`}
            </span>
          </div>
          <div className="h-3 w-full overflow-hidden rounded-sm bg-slate-900 ring-1 ring-white/15">
            <div
              className={`h-full transition-[width] duration-100 ${
                hud.bossImmune ? 'bg-sky-500' : 'bg-yellow-400'
              }`}
              style={{ width: `${Math.max(0, (hud.bossHp / hud.bossMaxHp) * 100)}%` }}
            />
          </div>
        </div>
      ) : null}

      {/* Top-Right Cluster: Realm, Wave, 7 Chaos Emerald Sockets & Utility Buttons */}
      <div className="fixed top-4 right-4 flex flex-col items-end gap-2">
        <div className="flex items-center gap-2">
          <div className="rounded bg-[#0c1018]/88 px-3.5 py-2 text-right shadow-[0_4px_16px_rgba(0,0,0,0.55)] ring-1 ring-white/10">
            <div className="font-display text-xs font-bold tracking-wide text-amber-300">
              REALM {hud.levelIndex + 1}/8 · {hud.levelName.toUpperCase()}
            </div>
            <div className="font-mono-tabular mt-0.5 text-[11px] text-slate-300">
              {hud.bossActive ? 'FINAL BOSS' : `WAVE ${hud.waveIndex}/${hud.wavesTotal}`} · SHARDS{' '}
              {hud.shards} · DIFF {hud.adaptiveDifficulty.toFixed(2)}x
            </div>
            {/* 7 Faceted Chaos Emerald Sockets */}
            <div className="mt-1.5 flex items-center justify-end gap-1.5" aria-label={`Chaos Emeralds ${hud.emeralds.length} of 7`}>
              {EMERALD_ORDER.map((name) => {
                const owned = hud.emeralds.includes(name);
                const color = EMERALD_COLORS[name];
                return (
                  <svg key={name} viewBox="0 0 18 18" className="h-4 w-4">
                    <polygon
                      points="9,1 17,9 9,17 1,9"
                      fill={owned ? color : '#1e293b'}
                      stroke={owned ? '#ffffff' : '#475569'}
                      strokeWidth="1.4"
                    />
                  </svg>
                );
              })}
              <span className="font-mono-tabular ml-1 text-[11px] font-bold text-slate-200">
                {hud.emeralds.length}/7
              </span>
            </div>
          </div>

          {/* Utility Icon Buttons */}
          <div className="pointer-events-auto flex flex-col gap-1.5">
            <button
              type="button"
              tabIndex={-1}
              aria-label={hud.muted ? 'Unmute audio (M)' : 'Mute audio (M)'}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded bg-[#0c1018]/90 text-xs font-bold text-slate-200 ring-1 ring-white/15 hover:text-amber-300"
              title="Mute [M]"
            >
              {hud.muted ? (
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M11 5L6 9H2v6h4l5 4V5z" />
                  <line x1="22" y1="9" x2="16" y2="15" />
                  <line x1="16" y1="9" x2="22" y2="15" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M11 5L6 9H2v6h4l5 4V5z" />
                  <path d="M15.5 8.5a5 5 0 0 1 0 7" />
                  <path d="M18.5 5.5a9 9 0 0 1 0 13" />
                </svg>
              )}
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label="Save gameplay"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenSave();
              }}
              className="font-mono-tabular flex h-8 w-8 cursor-pointer items-center justify-center rounded bg-[#0c1018]/90 text-[11px] font-bold text-slate-200 ring-1 ring-white/15 hover:text-amber-300"
              title="Save Game"
            >
              S
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label="Pause game (P or Esc)"
              onClick={(e) => {
                e.currentTarget.blur();
                onPause();
              }}
              className="font-mono-tabular flex h-8 w-8 cursor-pointer items-center justify-center rounded bg-[#0c1018]/90 text-[11px] font-bold text-slate-200 ring-1 ring-white/15 hover:text-amber-300"
              title="Pause [P / Esc]"
            >
              II
            </button>
          </div>
        </div>
      </div>

      {/* Status Banner (non-blocking top-center fade) */}
      {hud.statusBanner ? (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 rounded bg-[#090b10]/90 px-4 py-1.5 text-center ring-1 ring-amber-400/40">
          <span className="font-display text-xs font-bold tracking-widest text-amber-300">
            {hud.statusBanner}
          </span>
        </div>
      ) : null}

      {/* Bottom-Center: Interact Prompt & Rhythmic Beat Bar */}
      <div className="fixed bottom-4 left-1/2 flex -translate-x-1/2 flex-col items-center gap-2">
        {hud.nearInteractable ? (
          <div className="rounded bg-[#0c1018]/92 px-4 py-1.5 font-display text-xs font-bold tracking-wider text-emerald-300 ring-1 ring-emerald-400/50">
            {hud.nearInteractable}
          </div>
        ) : null}

        <div className="flex items-center gap-3 rounded bg-[#0c1018]/85 px-3.5 py-1.5 ring-1 ring-white/10">
          <span className="font-mono-tabular text-[10px] font-semibold text-slate-400">
            RHYTHM {hud.bpm} BPM
          </span>
          <div className="relative h-2 w-28 overflow-hidden rounded-full bg-slate-800">
            <div
              className={`absolute top-0 bottom-0 left-1/2 w-4 -translate-x-1/2 rounded-full ${
                inBeatWindow ? 'bg-amber-400' : 'bg-slate-600'
              }`}
            />
            <div
              className="absolute top-0 bottom-0 w-1.5 bg-white"
              style={{ left: `${hud.beatPhase * 100}%` }}
            />
          </div>
          <span
            className={`font-mono-tabular w-24 text-right text-[10px] font-bold ${
              hud.lastRhythmLabel.includes('PERFECT')
                ? 'text-yellow-300'
                : hud.lastRhythmLabel.includes('ON BEAT')
                  ? 'text-emerald-300'
                  : 'text-slate-400'
            }`}
          >
            {hud.lastRhythmLabel || 'STRIKE ON BEAT'}
          </span>
        </div>
      </div>
    </div>
  );
}
