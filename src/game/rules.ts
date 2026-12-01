import {
  ARMOR_TIERS,
  BLADE_TIERS,
  BOOTS_TIERS,
  CORE_TIERS,
} from './levels';
import type {
  CampaignEnding,
  ChoiceRecord,
  PerformanceStats,
  SaveSlotData,
  UpgradeLevels,
} from './types';

export interface RhythmEvaluation {
  onBeat: boolean;
  perfect: boolean;
  multiplier: number;
  label: string;
}

/**
 * Evaluates how close an attack timestamp is to the nearest musical beat.
 * beatPhase is normalized 0..1 where 0 and 1 are exact beat downbeats.
 */
export function evaluateRhythmTiming(beatPhase: number): RhythmEvaluation {
  const dist = Math.min(beatPhase, 1 - beatPhase);
  if (dist <= 0.11) {
    return { onBeat: true, perfect: true, multiplier: 1.75, label: 'PERFECT BEAT 1.75x' };
  }
  if (dist <= 0.22) {
    return { onBeat: true, perfect: false, multiplier: 1.35, label: 'ON BEAT 1.35x' };
  }
  return { onBeat: false, perfect: false, multiplier: 1.0, label: 'OFF BEAT' };
}

/**
 * Adaptive difficulty multiplier (0.78 to 1.45) based on player HP, rhythm accuracy, and low damage taken.
 */
export function computeAdaptiveDifficulty(params: {
  hpRatio: number;
  rhythmAccuracy: number;
  damageTaken: number;
  levelIndex: number;
}): number {
  const { hpRatio, rhythmAccuracy, damageTaken, levelIndex } = params;
  let score = 1.0;
  // Reward/challenge strong rhythm & high HP
  if (hpRatio >= 0.75) score += 0.12;
  else if (hpRatio <= 0.35) score -= 0.15;

  if (rhythmAccuracy >= 0.55) score += 0.1;
  if (damageTaken < (levelIndex + 1) * 28) score += 0.08;
  else if (damageTaken > (levelIndex + 1) * 75) score -= 0.12;

  return Math.max(0.78, Math.min(1.45, Number(score.toFixed(2))));
}

/**
 * Super Form eligibility:
 * - Only in the Boss Fight (levelIndex === 7, i.e., No Man's Land)
 * - Must have ALL 7 Chaos Emeralds
 * - Health must be <= 40 (and > 0)
 * - Not already in Super Form or already spent in this fight
 */
export function canActivateSuperForm(params: {
  levelIndex: number;
  emeraldsCount: number;
  hp: number;
  isSuper: boolean;
  superUsedThisBoss: boolean;
}): boolean {
  const { levelIndex, emeraldsCount, hp, isSuper, superUsedThisBoss } = params;
  if (levelIndex !== 7) return false;
  if (emeraldsCount < 7) return false;
  if (hp <= 0 || hp > 40) return false;
  if (isSuper || superUsedThisBoss) return false;
  return true;
}

/**
 * Boss damage rule:
 * Sans CANNOT be damaged in normal state. Only Super Form can damage Sans.
 */
export function computeBossDamage(params: {
  rawDamage: number;
  isSuper: boolean;
}): { damage: number; immune: boolean } {
  if (!params.isSuper) {
    return { damage: 0, immune: true };
  }
  return { damage: Math.max(1, Math.round(params.rawDamage * 1.35)), immune: false };
}

export function getPlayerStatsFromUpgrades(upgrades: UpgradeLevels) {
  const bladeBonus = BLADE_TIERS[upgrades.blade]?.bonusValue ?? 0;
  const armorMitigation = ARMOR_TIERS[upgrades.armor]?.bonusValue ?? 0;
  const speedBonus = BOOTS_TIERS[upgrades.boots]?.bonusValue ?? 0;
  const energyBonus = CORE_TIERS[upgrades.core]?.bonusValue ?? 0;

  return {
    basicDamage: 18 + bladeBonus,
    heavyDamage: 36 + Math.round(bladeBonus * 1.85),
    armorMitigation,
    moveSpeed: Math.round(255 * (1 + speedBonus)),
    staminaRegen: 26 * (1 + speedBonus * 2.1),
    maxEnergy: 100 + energyBonus,
    energyCostDiscount: upgrades.core * 0.1,
  };
}

export function trySpendStamina(current: number, cost: number): { ok: boolean; next: number } {
  if (current < cost) {
    return { ok: false, next: current };
  }
  return { ok: true, next: Math.max(0, current - cost) };
}

export function trySpendEnergy(current: number, cost: number): { ok: boolean; next: number } {
  if (current < cost) {
    return { ok: false, next: current };
  }
  return { ok: true, next: Math.max(0, current - cost) };
}

/**
 * Siphons health back to the player on enemy kills and rhythmic on-beat hits.
 */
export function computeHealthSiphon(params: {
  currentHp: number;
  maxHp: number;
  isKill: boolean;
  onBeat: boolean;
  heavy: boolean;
}): { nextHp: number; healed: number } {
  const { currentHp, maxHp, isKill, onBeat, heavy } = params;
  if (currentHp <= 0 || currentHp >= maxHp) {
    return { nextHp: currentHp, healed: 0 };
  }
  let amount = 0;
  if (isKill) {
    amount = 8 + (onBeat ? 4 : 0) + (heavy ? 3 : 0);
  } else if (onBeat) {
    amount = heavy ? 3 : 2;
  }
  if (amount <= 0) {
    return { nextHp: currentHp, healed: 0 };
  }
  const nextHp = Math.min(maxHp, currentHp + amount);
  return { nextHp, healed: nextHp - currentHp };
}

/**
 * Resolves the campaign ending & exact required trial message.
 */
export function resolveCampaignEnding(params: {
  victory: boolean;
  emeralds: string[];
  choices: ChoiceRecord[];
  stats: PerformanceStats;
}): CampaignEnding {
  const { victory, emeralds, choices, stats } = params;
  const hasAllEmeralds = emeralds.length >= 7;
  const goodCount = choices.filter((c) => c.choseGood).length;
  const accountabilityScore = Math.round((goodCount / 7) * 100);

  if (victory && hasAllEmeralds) {
    return {
      victory: true,
      hasAllEmeralds: true,
      headline: 'TRIALS PASSED — THE SEVEN EMERALDS ASCEND',
      trialMessage:
        'You have passed the trials! Always remember that knowledge is power.',
      narrative:
        'Standing firm in accountability, integrity, and responsibility across all seven realms, you unlocked the Golden Super Form inside No Man’s Land and overcame Sans’s final judgment.',
      rank: stats.damageTaken < 160 ? 'S · Paragon of Truth' : 'A · Steadfast Guardian',
      accountabilityScore,
    };
  }

  if (!victory && !hasAllEmeralds) {
    return {
      victory: false,
      hasAllEmeralds: false,
      headline: 'TRIALS FAILED — THE VOID CLAIMS THE UNREADY',
      trialMessage:
        'You have failed the trials. You must reflect on your choices and improve yourself.',
      narrative: `With only ${emeralds.length}/7 Chaos Emeralds claimed, the Golden Super Form remained sealed. Sans could not be wounded in normal form—every shortcut taken along the descent weighed against you in No Man’s Land.`,
      rank: 'D · Unresolved Trial',
      accountabilityScore,
    };
  }

  if (!victory && hasAllEmeralds) {
    return {
      victory: false,
      hasAllEmeralds: true,
      headline: 'FALLEN IN NO MAN’S LAND',
      trialMessage:
        'You gathered all 7 Emeralds, yet fell before completing the final trial. Rise again and remember: knowledge is power.',
      narrative:
        'Your character stood true across all seven realms, though Sans’s relentless barrage overwhelmed your guard. Load your save or begin anew to finish the battle.',
      rank: 'B · Valiant Contender',
      accountabilityScore,
    };
  }

  return {
    victory: true,
    hasAllEmeralds,
    headline: 'TRIALS CONCLUDED',
    trialMessage: 'Always remember that knowledge is power.',
    narrative: 'The campaign has reached its conclusion.',
    rank: 'A',
    accountabilityScore,
  };
}

export function validateSaveSlot(raw: unknown): SaveSlotData | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<SaveSlotData>;
  if (
    typeof obj.slotId !== 'number' ||
    typeof obj.levelIndex !== 'number' ||
    typeof obj.hp !== 'number' ||
    !Array.isArray(obj.emeralds) ||
    !Array.isArray(obj.choices)
  ) {
    return null;
  }
  return obj as SaveSlotData;
}
