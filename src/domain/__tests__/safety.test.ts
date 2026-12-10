import { assessSafety, isDaily, requiresTaper, type SafetyInput } from '../safety';

const s = (o: Partial<SafetyInput>): SafetyInput => ({
  habitKey: 'alcohol',
  frequencyPerDay: 0,
  dailyUse: false,
  substances: [],
  ...o,
});

describe('safety screen', () => {
  it('treats >= 1/day as daily even if the user said no', () => {
    expect(isDaily({ dailyUse: false, frequencyPerDay: 1 })).toBe(true);
    expect(isDaily({ dailyUse: false, frequencyPerDay: 0.9 })).toBe(false);
    expect(isDaily({ dailyUse: true, frequencyPerDay: 0 })).toBe(true);
  });

  it('blocks daily alcohol', () => {
    expect(assessSafety(s({ dailyUse: true })).level).toBe('block');
    expect(assessSafety(s({ frequencyPerDay: 4 })).level).toBe('block');
    expect(requiresTaper(s({ dailyUse: true }))).toBe(true);
  });

  it('allows occasional alcohol', () => {
    expect(assessSafety(s({ frequencyPerDay: 0.3 })).level).toBe('ok');
  });

  it.each(['benzodiazepines', 'opioids', 'barbiturates', 'ghb'] as const)('blocks daily %s, warns on non-daily', (sub) => {
    expect(assessSafety(s({ habitKey: 'drugs', substances: [sub], dailyUse: true })).level).toBe('block');
    expect(assessSafety(s({ habitKey: 'drugs', substances: [sub], frequencyPerDay: 0.2 })).level).toBe('warn');
  });

  it('blocks when ANY selected substance is supervised', () => {
    const r = assessSafety(s({ habitKey: 'drugs', substances: ['cannabis', 'opioids'], dailyUse: true }));
    expect(r.level).toBe('block');
    expect(r.reasons).toEqual(['opioids_daily']);
  });

  it('warns on daily unknown substances and daily stimulants, ok for occasional cannabis', () => {
    expect(assessSafety(s({ habitKey: 'drugs', substances: [], dailyUse: true })).level).toBe('warn');
    expect(assessSafety(s({ habitKey: 'drugs', substances: ['other'], dailyUse: true })).level).toBe('warn');
    expect(assessSafety(s({ habitKey: 'drugs', substances: ['stimulants'], dailyUse: true })).level).toBe('warn');
    expect(assessSafety(s({ habitKey: 'drugs', substances: ['cannabis'], frequencyPerDay: 0.3 })).level).toBe('ok');
  });

  it('never blocks behavioural habits', () => {
    for (const habitKey of ['porn', 'sugar', 'gaming', 'smoking_vaping'] as const) {
      expect(assessSafety(s({ habitKey, dailyUse: true, frequencyPerDay: 20 })).level).toBe('ok');
    }
  });
});
