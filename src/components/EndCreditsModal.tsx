import type { CampaignEnding, ChoiceRecord, PerformanceStats } from '../game/types';

interface EndCreditsModalProps {
  ending: CampaignEnding;
  stats: PerformanceStats;
  choices: ChoiceRecord[];
  onPlayAgain: () => void;
  onReturnTitle: () => void;
}

export function EndCreditsModal({
  ending,
  stats,
  choices,
  onPlayAgain,
  onReturnTitle,
}: EndCreditsModalProps) {
  const accuracy =
    stats.totalAttacks > 0 ? Math.round((stats.rhythmHits / stats.totalAttacks) * 100) : 0;
  const mins = Math.floor(stats.elapsedSeconds / 60);
  const secs = Math.floor(stats.elapsedSeconds % 60)
    .toString()
    .padStart(2, '0');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={ending.victory ? 'Trials Passed — End Credits' : 'Game Over — End Credits'}
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#06080c]/95 p-4 text-[#f3efe6]"
    >
      <div className="grid w-full max-w-3xl grid-cols-1 gap-6 rounded-md bg-[#111622] p-7 shadow-2xl ring-1 ring-white/15 md:grid-cols-2">
        {/* Outcome Summary & Trial Verdict */}
        <div className="flex flex-col justify-between">
          <div>
            <div
              className={`font-display text-xs font-bold tracking-widest ${
                ending.victory ? 'text-yellow-300' : 'text-red-400'
              }`}
            >
              {ending.victory ? 'VICTORY · END OF TRIALS' : 'GAME OVER · JUDGMENT'}
            </div>
            <h2 className="font-display mt-1 text-2xl font-extrabold text-white">
              {ending.headline}
            </h2>

            <p className="mt-3 rounded border border-amber-400/35 bg-amber-950/30 p-3 text-sm font-semibold text-amber-200">
              {ending.trialMessage}
            </p>

            <p className="mt-3 text-xs leading-relaxed text-slate-300">{ending.narrative}</p>

            <div className="mt-4 grid grid-cols-3 gap-2 text-center">
              <div className="rounded bg-[#171e2e] p-2.5">
                <div className="text-[10px] text-slate-400">TIME</div>
                <div className="font-mono-tabular text-sm font-bold text-white">
                  {mins}:{secs}
                </div>
              </div>
              <div className="rounded bg-[#171e2e] p-2.5">
                <div className="text-[10px] text-slate-400">RHYTHM</div>
                <div className="font-mono-tabular text-sm font-bold text-amber-300">
                  {accuracy}%
                </div>
              </div>
              <div className="rounded bg-[#171e2e] p-2.5">
                <div className="text-[10px] text-slate-400">INTEGRITY</div>
                <div className="font-mono-tabular text-sm font-bold text-emerald-300">
                  {ending.accountabilityScore}%
                </div>
              </div>
            </div>

            {choices.length > 0 ? (
              <div className="mt-4 text-xs text-slate-400">
                Moral Choices Upheld:{' '}
                <span className="font-mono-tabular font-bold text-slate-200">
                  {choices.filter((c) => c.choseGood).length}/{choices.length}
                </span>
              </div>
            ) : null}
          </div>

          <div className="mt-6 flex items-center gap-3">
            <button
              type="button"
              data-start="true"
              onClick={onPlayAgain}
              className="font-display cursor-pointer rounded bg-amber-400 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-300 whitespace-nowrap"
            >
              {ending.victory ? 'Play Again' : 'Try Again'}
            </button>
            <button
              type="button"
              onClick={onReturnTitle}
              className="font-display cursor-pointer rounded border border-slate-700 px-4 py-2.5 text-sm font-semibold text-slate-200 hover:border-slate-500 whitespace-nowrap"
            >
              Title Screen
            </button>
          </div>
        </div>

        {/* End Credits Panel */}
        <div className="relative flex h-80 flex-col items-center justify-center overflow-hidden rounded border border-slate-800 bg-[#080b12] p-6 text-center">
          <div className="font-display mb-3 text-xs font-bold tracking-widest text-slate-500">
            END CREDITS
          </div>
          <div className="animate-credits space-y-5 text-sm text-slate-300">
            <div>
              <div className="font-display text-lg font-bold text-amber-300">
                LORD OF THE EMERALDS
              </div>
              <div className="mt-1 text-xs text-slate-400">
                Trials of Accountability, Integrity &amp; Responsibility
              </div>
            </div>

            <div>
              <div className="text-[11px] text-slate-500">CREATED &amp; DESIGNED BY</div>
              <div className="font-display mt-1 text-base font-extrabold text-white">
                Sriramachandra, Ashwath Raviraman and Sidhaarth Srinath
              </div>
            </div>

            <div className="space-y-1 text-xs text-slate-400">
              <div>7 Realms · Dungeon to Nether</div>
              <div>Boss Encounter · Sans Undertale in No Man’s Land</div>
              <div>Dynamic Rhythm Combat &amp; Adaptive Difficulty</div>
            </div>

            <div className="pt-2 text-xs font-semibold text-amber-200">
              Always remember that knowledge is power.
            </div>
          </div>

          {/* Static bottom signature so attribution is always readable */}
          <div className="absolute right-0 bottom-3 left-0 px-3 text-center text-xs font-semibold text-amber-300/90">
            Made by Sriramachandra, Ashwath Raviraman and Sidhaarth Srinath
          </div>
        </div>
      </div>
    </div>
  );
}
