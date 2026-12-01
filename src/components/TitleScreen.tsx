import { useEffect } from 'react';
import type { PersistentMeta } from '../game/storage';

interface TitleScreenProps {
  meta: PersistentMeta;
  hasAnySave: boolean;
  onStartNew: () => void;
  onOpenLoad: () => void;
  onOpenArmory: () => void;
}

export function TitleScreen({
  meta,
  hasAnySave,
  onStartNew,
  onOpenLoad,
  onOpenArmory,
}: TitleScreenProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        onStartNew();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onStartNew]);

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between bg-[#090b10] text-[#f3efe6]">
      {/* Illustrated Key-Art Backdrop with fallback gradient */}
      <div
        className="absolute inset-0 bg-cover bg-center"
        style={{
          backgroundImage:
            'radial-gradient(circle at 75% 45%, rgba(245,158,11,0.16), rgba(9,11,16,0.94))',
        }}
      >
        <img
          src="/src/assets/images/title_bg_1796110467658.jpg"
          alt="Hooded hero facing the ancient dungeon archway beneath seven glowing Chaos Emeralds"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover object-center"
        />
        {/* Left-third negative-space scrim for crisp 4.5:1+ contrast */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, rgba(9,11,16,0.92) 0%, rgba(9,11,16,0.72) 42%, rgba(9,11,16,0.18) 100%)',
          }}
        />
      </div>

      {/* Main Left-Third Lockup & Primary Menu (<= 3 actions) */}
      <main className="relative z-10 flex flex-1 items-center px-8 md:px-16">
        <div className="max-w-lg space-y-7">
          {/* Bespoke Inline SVG Title Emblem */}
          <div className="space-y-3">
            <svg
              viewBox="0 0 500 112"
              className="w-full max-w-[460px] overflow-visible"
              role="img"
              aria-label="Lord of the Emeralds"
            >
              {/* Seven faceted Chaos Emerald crest */}
              {[
                { x: 30, y: 18, c: '#EF4444' },
                { x: 64, y: 14, c: '#F97316' },
                { x: 98, y: 11, c: '#FACC15' },
                { x: 132, y: 9, c: '#10B981' },
                { x: 166, y: 11, c: '#06B6D4' },
                { x: 200, y: 14, c: '#3B82F6' },
                { x: 234, y: 18, c: '#A855F7' },
              ].map((g, i) => (
                <polygon
                  key={i}
                  points={`${g.x},${g.y - 8} ${g.x + 8},${g.y} ${g.x},${g.y + 8} ${g.x - 8},${g.y}`}
                  fill={g.c}
                  stroke="#090b10"
                  strokeWidth="1.5"
                />
              ))}
              <text
                x="0"
                y="68"
                fill="#f3efe6"
                fontFamily="Oxanium, sans-serif"
                fontWeight="800"
                fontSize="36"
                letterSpacing="1.5"
              >
                LORD OF THE EMERALDS
              </text>
              <text
                x="2"
                y="96"
                fill="#facc15"
                fontFamily="Oxanium, sans-serif"
                fontWeight="600"
                fontSize="16"
                letterSpacing="4"
              >
                SEVEN TRIALS OF INTEGRITY
              </text>
            </svg>

            <p className="max-w-md text-sm leading-relaxed text-slate-300">
              Descend through seven perilous realms, strike in rhythm with the shifting soundtrack, and prove your accountability to unlock the Golden Super Form before facing Sans in No Man’s Land.
            </p>

            {meta.victories > 0 || meta.shardsBank > 0 ? (
              <div className="font-mono-tabular flex items-center gap-3 text-xs text-amber-300/90">
                <span>Shards {meta.shardsBank}</span>
                <span aria-hidden="true">·</span>
                <span>Clears {meta.victories}</span>
                {meta.bestRank ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Best {meta.bestRank}</span>
                  </>
                ) : null}
              </div>
            ) : null}
          </div>

          {/* Primary Actions (<= 3 total) */}
          <div className="flex flex-col items-start gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            <button
              type="button"
              data-start="true"
              onClick={onStartNew}
              className="font-display cursor-pointer rounded-md bg-amber-400 px-6 py-3 text-sm font-bold tracking-wider text-slate-950 transition-transform duration-150 hover:bg-amber-300 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 whitespace-nowrap shrink-0"
            >
              Start Campaign
            </button>

            <button
              type="button"
              onClick={onOpenLoad}
              className="font-display cursor-pointer rounded-md border border-slate-600/80 bg-[#121620]/90 px-5 py-3 text-sm font-semibold tracking-wide text-slate-100 transition-colors duration-150 hover:border-amber-400/70 hover:text-amber-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 whitespace-nowrap shrink-0"
            >
              {hasAnySave ? 'Load Saved Run' : 'Save Slots'}
            </button>

            <button
              type="button"
              onClick={onOpenArmory}
              className="font-display cursor-pointer rounded-md border border-slate-700/80 bg-[#121620]/80 px-5 py-3 text-sm font-semibold tracking-wide text-slate-300 transition-colors duration-150 hover:border-slate-500 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 whitespace-nowrap shrink-0"
            >
              Upgrades &amp; Gear
            </button>
          </div>
        </div>
      </main>

      {/* Single Flat Borderless Control-Hint Line */}
      <footer className="relative z-10 px-8 pb-5 md:px-16">
        <p className="font-mono-tabular text-xs text-slate-400">
          WASD Move · Space Jump · Shift Sprint · C Dodge · Left/Right Click Attack · Q Power-Up · E Interact · Y Super Form · Esc Pause
        </p>
      </footer>
    </div>
  );
}
