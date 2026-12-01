import { validateSaveSlot } from './rules';
import type { SaveSlotData, UpgradeLevels } from './types';

const SAVES_KEY = 'chaos_trials_saves_v1';
const META_KEY = 'chaos_trials_meta_v1';

export interface PersistentMeta {
  shardsBank: number;
  upgrades: UpgradeLevels;
  bestRank: string | null;
  victories: number;
  highestLevelReached: number;
}

const DEFAULT_META: PersistentMeta = {
  shardsBank: 0,
  upgrades: { blade: 0, armor: 0, boots: 0, core: 0 },
  bestRank: null,
  victories: 0,
  highestLevelReached: 0,
};

export function loadPersistentMeta(): PersistentMeta {
  try {
    const raw = localStorage.getItem(META_KEY);
    if (!raw) return { ...DEFAULT_META, upgrades: { ...DEFAULT_META.upgrades } };
    const parsed = JSON.parse(raw) as Partial<PersistentMeta>;
    return {
      shardsBank: typeof parsed.shardsBank === 'number' ? parsed.shardsBank : 0,
      upgrades: {
        blade: parsed.upgrades?.blade ?? 0,
        armor: parsed.upgrades?.armor ?? 0,
        boots: parsed.upgrades?.boots ?? 0,
        core: parsed.upgrades?.core ?? 0,
      },
      bestRank: typeof parsed.bestRank === 'string' ? parsed.bestRank : null,
      victories: typeof parsed.victories === 'number' ? parsed.victories : 0,
      highestLevelReached: typeof parsed.highestLevelReached === 'number' ? parsed.highestLevelReached : 0,
    };
  } catch {
    return { ...DEFAULT_META, upgrades: { ...DEFAULT_META.upgrades } };
  }
}

export function savePersistentMeta(meta: PersistentMeta): void {
  try {
    localStorage.setItem(META_KEY, JSON.stringify(meta));
  } catch {
    // Ignore storage quota issues gracefully
  }
}

export function loadAllSaveSlots(): (SaveSlotData | null)[] {
  const slots: (SaveSlotData | null)[] = [null, null, null];
  try {
    const raw = localStorage.getItem(SAVES_KEY);
    if (!raw) return slots;
    const parsed = JSON.parse(raw) as unknown[];
    if (!Array.isArray(parsed)) return slots;
    for (let i = 0; i < 3; i++) {
      slots[i] = validateSaveSlot(parsed[i]);
    }
  } catch {
    return slots;
  }
  return slots;
}

export function writeSaveSlot(slotId: number, data: SaveSlotData): (SaveSlotData | null)[] {
  const slots = loadAllSaveSlots();
  if (slotId >= 1 && slotId <= 3) {
    slots[slotId - 1] = data;
    try {
      localStorage.setItem(SAVES_KEY, JSON.stringify(slots));
    } catch {
      // Ignore storage quota issues gracefully
    }
  }
  return slots;
}

export function deleteSaveSlot(slotId: number): (SaveSlotData | null)[] {
  const slots = loadAllSaveSlots();
  if (slotId >= 1 && slotId <= 3) {
    slots[slotId - 1] = null;
    try {
      localStorage.setItem(SAVES_KEY, JSON.stringify(slots));
    } catch {
      // Ignore
    }
  }
  return slots;
}
