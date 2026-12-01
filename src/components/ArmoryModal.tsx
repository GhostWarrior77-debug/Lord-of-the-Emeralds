import { ARMOR_TIERS, BLADE_TIERS, BOOTS_TIERS, CORE_TIERS } from '../game/levels';
import type { EquipmentTier, UpgradeLevels } from '../game/types';

interface ArmoryModalProps {
  shards: number;
  upgrades: UpgradeLevels;
  onUpgrade: (slot: keyof UpgradeLevels, nextLevel: number, cost: number) => void;
  onClose: () => void;
}

const SLOTS: Array<{ key: keyof UpgradeLevels; title: string; tiers: EquipmentTier[] }> = [
  { key: 'blade', title: 'Weapon Blade', tiers: BLADE_TIERS },
  { key: 'armor', title: 'Armor Mantle', tiers: ARMOR_TIERS },
  { key: 'boots', title: 'Strider Boots', tiers: BOOTS_TIERS },
  { key: 'core', title: 'Chaos Energy Core', tiers: CORE_TIERS },
];

export function ArmoryModal({ shards, upgrades, onUpgrade, onClose }: ArmoryModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Equipment and Persistent Upgrades"
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4"
    >
      <div className="w-full max-w-2xl rounded-md bg-[#111622] p-6 text-[#f3efe6] shadow-2xl ring-1 ring-white/15">
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div>
            <h2 className="font-display text-xl font-bold text-white">Armory &amp; Persistent Upgrades</h2>
            <p className="text-xs text-slate-400">
              Equipment upgrades persist across campaigns and save slots.
            </p>
          </div>
          <div className="font-mono-tabular text-sm font-bold text-amber-300">
            Shards: {shards}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {SLOTS.map(({ key, title, tiers }) => {
            const currentLvl = upgrades[key];
            const currentTier = tiers[currentLvl];
            const nextTier = tiers[currentLvl + 1] ?? null;
            const canAfford = nextTier ? shards >= nextTier.cost : false;

            return (
              <div
                key={key}
                className="flex flex-col justify-between rounded border border-slate-700/80 bg-[#171e2e] p-4"
              >
                <div>
                  <div className="flex items-baseline justify-between text-xs text-slate-400">
                    <span>{title}</span>
                    <span className="font-mono-tabular text-amber-300">
                      Tier {currentLvl}/4
                    </span>
                  </div>
                  <div className="font-display mt-1 text-base font-bold text-white">
                    {currentTier.name}
                  </div>
                  <p className="mt-1 text-xs text-slate-300">{currentTier.description}</p>
                </div>

                <div className="mt-4">
                  {nextTier ? (
                    <button
                      type="button"
                      disabled={!canAfford}
                      onClick={() => onUpgrade(key, nextTier.level, nextTier.cost)}
                      className={`font-display w-full cursor-pointer rounded px-3 py-2 text-xs font-bold transition-colors ${
                        canAfford
                          ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                          : 'cursor-not-allowed bg-slate-800 text-slate-500'
                      }`}
                    >
                      Upgrade to {nextTier.name} ({nextTier.cost} Shards)
                    </button>
                  ) : (
                    <div className="font-mono-tabular rounded bg-emerald-950/60 px-3 py-2 text-center text-xs font-semibold text-emerald-300">
                      MAX TIER EQUIPPED
                    </div>
                  )}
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
