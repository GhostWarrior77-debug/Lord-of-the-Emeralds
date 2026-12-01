import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canActivateSuperForm,
  computeAdaptiveDifficulty,
  computeBossDamage,
  computeHealthSiphon,
  evaluateRhythmTiming,
  getPlayerStatsFromUpgrades,
  resolveCampaignEnding,
  trySpendEnergy,
  trySpendStamina,
  validateSaveSlot,
} from './rules';

test('rhythm combat evaluates perfect, on-beat, and off-beat windows', () => {
  assert.equal(evaluateRhythmTiming(0.02).perfect, true);
  assert.equal(evaluateRhythmTiming(0.95).perfect, true);
  assert.equal(evaluateRhythmTiming(0.18).onBeat, true);
  assert.equal(evaluateRhythmTiming(0.18).perfect, false);
  assert.equal(evaluateRhythmTiming(0.5).onBeat, false);
  assert.equal(evaluateRhythmTiming(0.5).multiplier, 1.0);
});

test('Super Form activates only in Boss Fight with all 7 emeralds and HP <= 40', () => {
  assert.equal(
    canActivateSuperForm({
      levelIndex: 7,
      emeraldsCount: 7,
      hp: 40,
      isSuper: false,
      superUsedThisBoss: false,
    }),
    true
  );
  assert.equal(
    canActivateSuperForm({
      levelIndex: 7,
      emeraldsCount: 6,
      hp: 30,
      isSuper: false,
      superUsedThisBoss: false,
    }),
    false
  );
  assert.equal(
    canActivateSuperForm({
      levelIndex: 7,
      emeraldsCount: 7,
      hp: 41,
      isSuper: false,
      superUsedThisBoss: false,
    }),
    false
  );
  assert.equal(
    canActivateSuperForm({
      levelIndex: 6,
      emeraldsCount: 7,
      hp: 25,
      isSuper: false,
      superUsedThisBoss: false,
    }),
    false
  );
});

test('Sans boss cannot be damaged in normal state, only in Super Form', () => {
  const normalHit = computeBossDamage({ rawDamage: 45, isSuper: false });
  assert.equal(normalHit.damage, 0);
  assert.equal(normalHit.immune, true);

  const superHit = computeBossDamage({ rawDamage: 45, isSuper: true });
  assert.ok(superHit.damage > 0);
  assert.equal(superHit.immune, false);
});

test('campaign endings enforce exact trial pass/fail messages', () => {
  const win = resolveCampaignEnding({
    victory: true,
    emeralds: ['1', '2', '3', '4', '5', '6', '7'],
    choices: Array.from({ length: 7 }, (_, i) => ({
      levelId: i + 1,
      principle: 'Accountability',
      choseGood: true,
      emeraldName: `E${i + 1}`,
    })),
    stats: { damageTaken: 90, enemiesDefeated: 120, rhythmHits: 60, totalAttacks: 90, elapsedSeconds: 900 },
  });
  assert.equal(win.victory, true);
  assert.match(win.trialMessage, /passed the trials/i);
  assert.match(win.trialMessage, /knowledge is power/i);

  const failMissingEmerald = resolveCampaignEnding({
    victory: false,
    emeralds: ['1', '2', '3', '4', '5', '6'],
    choices: [],
    stats: { damageTaken: 210, enemiesDefeated: 95, rhythmHits: 30, totalAttacks: 80, elapsedSeconds: 800 },
  });
  assert.equal(failMissingEmerald.victory, false);
  assert.match(failMissingEmerald.trialMessage, /failed the trials/i);
  assert.match(failMissingEmerald.trialMessage, /improve yourself/i);
});

test('adaptive difficulty, stamina/energy, upgrades, and save validation work deterministically', () => {
  const highSkill = computeAdaptiveDifficulty({
    hpRatio: 0.9,
    rhythmAccuracy: 0.8,
    damageTaken: 20,
    levelIndex: 2,
  });
  const lowSkill = computeAdaptiveDifficulty({
    hpRatio: 0.25,
    rhythmAccuracy: 0.2,
    damageTaken: 400,
    levelIndex: 2,
  });
  assert.ok(highSkill > lowSkill);

  assert.equal(trySpendStamina(25, 30).ok, false);
  assert.equal(trySpendStamina(35, 30).next, 5);
  assert.equal(trySpendEnergy(40, 40).next, 0);

  const upgraded = getPlayerStatsFromUpgrades({ blade: 2, armor: 1, boots: 2, core: 1 });
  assert.ok(upgraded.basicDamage > 18);
  assert.ok(upgraded.maxEnergy === 125);

  assert.equal(validateSaveSlot({ bad: true }), null);
  assert.ok(
    validateSaveSlot({
      slotId: 1,
      savedAt: '2026-11-30',
      levelIndex: 3,
      levelName: 'Desert',
      hp: 80,
      maxHp: 100,
      energy: 90,
      stamina: 100,
      emeralds: ['E1', 'E2', 'E3'],
      choices: [],
      shards: 50,
      upgrades: { blade: 1, armor: 0, boots: 0, core: 0 },
      powerUpType: 'heal_flask',
      powerUpCharges: 2,
      stats: { damageTaken: 30, enemiesDefeated: 20, rhythmHits: 10, totalAttacks: 20, elapsedSeconds: 180 },
    }) !== null
  );
});

test('health siphon restores HP on kills and rhythmic hits without exceeding maxHp', () => {
  const killRes = computeHealthSiphon({
    currentHp: 60,
    maxHp: 100,
    isKill: true,
    onBeat: true,
    heavy: true,
  });
  assert.equal(killRes.healed, 15);
  assert.equal(killRes.nextHp, 75);

  const hitRes = computeHealthSiphon({
    currentHp: 98,
    maxHp: 100,
    isKill: false,
    onBeat: true,
    heavy: true,
  });
  assert.equal(hitRes.healed, 2);
  assert.equal(hitRes.nextHp, 100);

  const offBeatHit = computeHealthSiphon({
    currentHp: 50,
    maxHp: 100,
    isKill: false,
    onBeat: false,
    heavy: false,
  });
  assert.equal(offBeatHit.healed, 0);
});
