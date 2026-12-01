interface PauseModalProps {
  levelName: string;
  emeraldsCount: number;
  onResume: () => void;
  onOpenSaveLoad: () => void;
  onOpenArmory: () => void;
  onRestartLevel: () => void;
  onReturnTitle: () => void;
}

export function PauseModal({
  levelName,
  emeraldsCount,
  onResume,
  onOpenSaveLoad,
  onOpenArmory,
  onRestartLevel,
  onReturnTitle,
}: PauseModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Game Paused"
      className="fixed inset-0 z-30 flex items-center justify-center bg-black/75 p-4"
    >
      <div className="w-full max-w-sm rounded-md bg-[#111622] p-6 text-[#f3efe6] shadow-2xl ring-1 ring-white/15">
        <div className="text-xs text-slate-400">
          {levelName} · Emeralds {emeraldsCount}/7
        </div>
        <h2 className="font-display mt-1 text-2xl font-bold text-white">Paused</h2>

        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="font-display cursor-pointer rounded bg-amber-400 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-300"
          >
            Resume
          </button>
          <button
            type="button"
            onClick={onOpenSaveLoad}
            className="font-display cursor-pointer rounded border border-slate-700 bg-[#171e2e] px-4 py-2.5 text-sm font-semibold text-white hover:border-amber-400"
          >
            Save / Load Gameplay
          </button>
          <button
            type="button"
            onClick={onOpenArmory}
            className="font-display cursor-pointer rounded border border-slate-700 bg-[#171e2e] px-4 py-2.5 text-sm font-semibold text-white hover:border-amber-400"
          >
            Upgrades &amp; Gear
          </button>
          <button
            type="button"
            onClick={onRestartLevel}
            className="font-display cursor-pointer rounded border border-slate-700 bg-[#171e2e] px-4 py-2.5 text-sm font-semibold text-slate-200 hover:border-slate-500"
          >
            Restart Current Realm
          </button>
          <button
            type="button"
            onClick={onReturnTitle}
            className="font-display cursor-pointer rounded border border-slate-800 bg-transparent px-4 py-2 text-xs font-semibold text-slate-400 hover:text-white"
          >
            Return to Title
          </button>
        </div>
      </div>
    </div>
  );
}
