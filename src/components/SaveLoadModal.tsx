import type { SaveSlotData } from '../game/types';

interface SaveLoadModalProps {
  slots: (SaveSlotData | null)[];
  canSaveCurrent: boolean;
  onSaveToSlot: (slotId: number) => void;
  onLoadFromSlot: (slot: SaveSlotData) => void;
  onDeleteSlot: (slotId: number) => void;
  onClose: () => void;
}

export function SaveLoadModal({
  slots,
  canSaveCurrent,
  onSaveToSlot,
  onLoadFromSlot,
  onDeleteSlot,
  onClose,
}: SaveLoadModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Save and Load Gameplay"
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4"
    >
      <div className="w-full max-w-lg rounded-md bg-[#111622] p-6 text-[#f3efe6] shadow-2xl ring-1 ring-white/15">
        <h2 className="font-display text-xl font-bold text-white">Save &amp; Load Gameplay</h2>
        <p className="mt-1 text-xs text-slate-400">
          Store your realm progress, Chaos Emeralds, moral choices, and equipment.
        </p>

        <div className="mt-5 flex flex-col gap-3">
          {[1, 2, 3].map((slotId) => {
            const data = slots[slotId - 1];
            return (
              <div
                key={slotId}
                className="flex flex-col justify-between gap-3 rounded border border-slate-700/80 bg-[#171e2e] p-4 sm:flex-row sm:items-center"
              >
                <div>
                  <div className="font-display text-sm font-bold text-white">
                    Slot {slotId} {data ? `· ${data.levelName}` : '· Empty'}
                  </div>
                  {data ? (
                    <div className="font-mono-tabular mt-1 text-xs text-slate-300">
                      Emeralds {data.emeralds.length}/7 · HP {data.hp}/{data.maxHp} · Shards {data.shards}
                      <div className="text-[11px] text-slate-400">Saved {data.savedAt}</div>
                    </div>
                  ) : (
                    <div className="mt-1 text-xs text-slate-500">No saved campaign recorded</div>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {canSaveCurrent ? (
                    <button
                      type="button"
                      onClick={() => onSaveToSlot(slotId)}
                      className="font-display cursor-pointer rounded bg-amber-400 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-300 whitespace-nowrap"
                    >
                      Save Here
                    </button>
                  ) : null}

                  {data ? (
                    <>
                      <button
                        type="button"
                        onClick={() => onLoadFromSlot(data)}
                        className="font-display cursor-pointer rounded bg-sky-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-sky-400 whitespace-nowrap"
                      >
                        Load
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete Slot ${slotId}`}
                        onClick={() => onDeleteSlot(slotId)}
                        className="cursor-pointer rounded border border-slate-600 px-2.5 py-1.5 text-xs text-slate-300 hover:border-red-400 hover:text-red-300 whitespace-nowrap"
                      >
                        Delete
                      </button>
                    </>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="font-display cursor-pointer rounded bg-slate-800 px-5 py-2 text-xs font-bold text-white hover:bg-slate-700"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
