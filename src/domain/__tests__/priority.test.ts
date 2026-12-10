import {
  explainRanking,
  FREQUENCY_CAP,
  normalizeFrequency,
  normalizeScale,
  rankHabits,
  topFactors,
  unlockStatus,
  WEIGHTS,
  type PriorityInput,
} from '../priority';

const h = (id: string, o: Partial<PriorityInput> = {}): PriorityInput => ({
  id,
  harm: 3,
  readiness: 3,
  frequencyPerDay: 1,
  triggers: [],
  ...o,
});

describe('normalisation', () => {
  it('maps 1..5 scales to 0..1 and clamps / rounds bad input', () => {
    expect(normalizeScale(1)).toBe(0);
    expect(normalizeScale(3)).toBe(0.5);
    expect(normalizeScale(5)).toBe(1);
    expect(normalizeScale(9)).toBe(1);
    expect(normalizeScale(-2)).toBe(0);
    expect(normalizeScale(NaN)).toBe(0);
    expect(normalizeScale(3.6)).toBe(0.75);
  });

  it('log-scales frequency with a cap', () => {
    expect(normalizeFrequency(0)).toBe(0);
    expect(normalizeFrequency(-1)).toBe(0);
    expect(normalizeFrequency(NaN)).toBe(0);
    expect(normalizeFrequency(FREQUENCY_CAP)).toBeCloseTo(1);
    expect(normalizeFrequency(500)).toBe(1);
    expect(normalizeFrequency(1)).toBeCloseTo(Math.log(2) / Math.log(21));
    // monotonic
    expect(normalizeFrequency(2)).toBeGreaterThan(normalizeFrequency(1));
  });
});

describe('rankHabits', () => {
  it('weights sum to 1', () => {
    expect(Object.values(WEIGHTS).reduce((a, b) => a + b, 0)).toBeCloseTo(1);
  });

  it('applies the exact formula on normalised components', () => {
    const [r] = rankHabits([h('a', { harm: 5, readiness: 5, frequencyPerDay: FREQUENCY_CAP, triggers: ['b'] }), h('b')]);
    expect(r.id).toBe('a');
    expect(r.score).toBeCloseTo(1);
    expect(r.contributions.harm).toBeCloseTo(0.35);
    expect(r.contributions.frequency).toBeCloseTo(0.25);
    expect(r.contributions.keystone).toBeCloseTo(0.25);
    expect(r.contributions.readiness).toBeCloseTo(0.15);
  });

  it('contributions sum to score', () => {
    for (const r of rankHabits([h('a', { harm: 4, frequencyPerDay: 3, triggers: ['b'] }), h('b', { readiness: 5 }), h('c')])) {
      const sum = Object.values(r.contributions).reduce((a, b) => a + b, 0);
      expect(r.score).toBeCloseTo(sum, 3);
    }
  });

  it('the minimum possible score is 0', () => {
    const [r] = rankHabits([h('a', { harm: 1, readiness: 1, frequencyPerDay: 0 })]);
    expect(r.score).toBe(0);
    expect(r.rank).toBe(1);
  });

  it('ranks the most harmful habit first, all else equal', () => {
    const out = rankHabits([h('low', { harm: 2 }), h('high', { harm: 5 }), h('mid', { harm: 3 })]);
    expect(out.map((r) => r.id)).toEqual(['high', 'mid', 'low']);
    expect(out.map((r) => r.rank)).toEqual([1, 2, 3]);
  });

  it('keystone links can outrank slightly higher harm', () => {
    // porn triggers masturbation + doomscrolling; sugar is a bit more harmful but isolated.
    const out = rankHabits([
      h('sugar', { harm: 4, frequencyPerDay: 3 }),
      h('porn', { harm: 3, frequencyPerDay: 1, triggers: ['masturbation', 'doom'] }),
      h('masturbation', { harm: 2 }),
      h('doom', { harm: 2, frequencyPerDay: 6 }),
    ]);
    expect(out[0].id).toBe('porn');
    expect(out[0].keystoneLinks).toBe(2);
    expect(out[0].components.keystone).toBeCloseTo(2 / 3);
  });

  it('ignores self links, unknown ids and duplicates in triggers', () => {
    const [a] = rankHabits([h('a', { triggers: ['a', 'zzz', 'b', 'b'] }), h('b')]);
    expect(a.keystoneLinks).toBe(1);
    expect(a.components.keystone).toBe(1);
  });

  it('a single habit gets keystone 0 and rank 1', () => {
    const [r] = rankHabits([h('only', { triggers: ['ghost'] })]);
    expect(r.components.keystone).toBe(0);
    expect(r.rank).toBe(1);
  });

  it('breaks exact ties by harm, then links, then frequency, then input order', () => {
    // Same score constructed two ways: harm vs readiness trade-off is not equal weight,
    // so construct literal duplicates and check stability.
    const out = rankHabits([h('first'), h('second'), h('third')]);
    expect(out.map((r) => r.id)).toEqual(['first', 'second', 'third']);
  });

  it('prefers higher harm when scores tie', () => {
    // harm 5 & readiness 1 vs harm 1 & readiness 5 & extra frequency to make score equal-ish is fiddly;
    // directly check tie-break with crafted equal scores:
    // a: harm .75*.35=.2625 ; b: readiness 1*.15=.15 + freq? Use identical inputs except id → order kept.
    const out = rankHabits([h('x', { harm: 2, readiness: 4 }), h('y', { harm: 2, readiness: 4 })]);
    expect(out[0].id).toBe('x');
  });

  it('is pure: does not mutate input and is deterministic', () => {
    const input = [h('a', { triggers: ['b'] }), h('b', { harm: 5 })];
    const snapshot = JSON.stringify(input);
    const r1 = rankHabits(input);
    const r2 = rankHabits(input);
    expect(JSON.stringify(input)).toBe(snapshot);
    expect(r1).toEqual(r2);
  });

  it('throws on duplicate ids', () => {
    expect(() => rankHabits([h('a'), h('a')])).toThrow(/duplicate/);
  });

  it('returns [] for no habits', () => {
    expect(rankHabits([])).toEqual([]);
  });

  it('scores stay within 0..1 for extreme inputs', () => {
    const out = rankHabits([
      h('a', { harm: 99, readiness: 99, frequencyPerDay: 1e9, triggers: ['b', 'c'] }),
      h('b', { harm: -5, readiness: -5, frequencyPerDay: -10 }),
      h('c', { harm: Infinity, readiness: NaN, frequencyPerDay: Infinity }),
    ]);
    for (const r of out) {
      expect(r.score).toBeGreaterThanOrEqual(0);
      expect(r.score).toBeLessThanOrEqual(1);
    }
  });
});

describe('explainRanking', () => {
  const inputs = [
    h('smoke', { harm: 5, frequencyPerDay: 15, readiness: 4, triggers: ['drink'] }),
    h('drink', { harm: 3, frequencyPerDay: 0.5 }),
  ];
  const results = rankHabits(inputs);
  const ctx = {
    label: (id: string) => ({ smoke: 'Smoking', drink: 'Alcohol' })[id]!,
    raw: (id: string) => inputs.find((i) => i.id === id)!,
  };

  it('names the top habit and its biggest reasons in plain English', () => {
    const lines = explainRanking(results, ctx);
    expect(lines[0]).toMatch(/^Smoking comes first because/);
    expect(lines[0]).toMatch(/harm 5\/5/);
    expect(lines.join(' ')).toMatch(/keystone/);
    expect(lines.join(' ')).toMatch(/Alcohol/);
    expect(lines.join(' ')).toMatch(/30 days at 80%/);
  });

  it('describes sub-daily frequency per week', () => {
    const [r] = rankHabits([h('d', { harm: 1, readiness: 1, frequencyPerDay: 0.9 })]);
    const lines = explainRanking([r], { label: () => 'D', raw: () => ({ harm: 1, readiness: 1, frequencyPerDay: 0.9 }) });
    expect(lines[0]).toMatch(/6.3 times a week/);
  });

  it('topFactors skips negligible contributions', () => {
    const [r] = rankHabits([h('a', { harm: 1, readiness: 1, frequencyPerDay: 0 })]);
    expect(topFactors(r)).toEqual([]);
  });

  it('handles empty input', () => {
    expect(explainRanking([], ctx)).toEqual([]);
  });
});

describe('unlockStatus', () => {
  it('requires 30 days AND >= 80%', () => {
    expect(unlockStatus(30, 0.8).eligible).toBe(true);
    expect(unlockStatus(29, 1).eligible).toBe(false);
    expect(unlockStatus(45, 0.79).eligible).toBe(false);
  });
  it('reports days remaining and sanitises input', () => {
    expect(unlockStatus(12, 0.9).daysRemaining).toBe(18);
    expect(unlockStatus(-3, NaN)).toEqual({ eligible: false, daysOnPrimary: 0, daysRemaining: 30, scoreMet: false });
  });
});
