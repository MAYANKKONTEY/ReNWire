import { computeInsights, mappingProgress, patternToTriggerText, timeBucket, type UrgeLogLite } from '../insights';

const log = (iso: string, o: Partial<UrgeLogLite> = {}): UrgeLogLite => ({
  occurredAt: iso,
  mood: 'bored',
  location: 'home',
  activity: 'phone',
  intensity: 6,
  actedOn: false,
  ...o,
});

describe('insights', () => {
  it('buckets hours', () => {
    expect(timeBucket(5)).toBe('morning');
    expect(timeBucket(12)).toBe('afternoon');
    expect(timeBucket(20)).toBe('evening');
    expect(timeBucket(21)).toBe('night');
    expect(timeBucket(3)).toBe('night');
  });

  it('gates insights on 7 days of mapping', () => {
    expect(mappingProgress('2026-12-01', '2026-12-05')).toEqual({ daysElapsed: 4, complete: false });
    expect(mappingProgress('2026-12-01', '2026-12-08')).toEqual({ daysElapsed: 7, complete: true });
    expect(mappingProgress('2026-12-01', '2027-01-08').daysElapsed).toBe(7);
  });

  it('builds a local-time heatmap and the riskiest patterns', () => {
    const tz = 'UTC';
    const logs = [
      log('2026-12-07T22:10:00Z', { actedOn: true, intensity: 8 }), // Mon night home bored
      log('2026-12-08T22:40:00Z', { actedOn: true, intensity: 9 }), // Tue night
      log('2026-12-09T22:05:00Z', { intensity: 7 }), // Wed night
      log('2026-12-09T09:00:00Z', { mood: 'stressed', location: 'work', activity: 'working' }),
      log('2026-12-10T09:30:00Z', { mood: 'stressed', location: 'work', activity: 'working' }),
      log('2026-12-10T15:00:00Z', { mood: 'happy', location: 'social' }), // singleton, not a pattern
    ];
    const i = computeInsights(logs, tz);
    expect(i.total).toBe(6);
    expect(i.resisted).toBe(4);
    expect(i.heatmap[1][22]).toBe(1);
    expect(i.heatmap[3][22]).toBe(1);
    expect(i.heatmapMax).toBe(1);
    expect(i.topPatterns).toHaveLength(2);
    expect(i.topPatterns[0]).toMatchObject({ bucket: 'night', location: 'home', mood: 'bored', count: 3, peakHour: 22, weekdays: [1, 2, 3] });
    expect(i.topPatterns[0].actedRate).toBeCloseTo(2 / 3);
    expect(i.topPatterns[1]).toMatchObject({ bucket: 'morning', location: 'work', mood: 'stressed', count: 2, peakHour: 9 });
    expect(i.byMood[0]).toMatchObject({ key: 'bored', count: 3 });
    expect(i.byLocation.map((r) => r.key)).toEqual(['home', 'work', 'social']);
  });

  it('respects the user timezone for heatmap placement', () => {
    const i = computeInsights([log('2026-12-09T20:00:00Z')], 'Asia/Kolkata');
    expect(i.heatmap[4][1]).toBe(1); // Thursday 01:30 local
  });

  it('handles no logs and logs with no context', () => {
    expect(computeInsights([], 'UTC')).toMatchObject({ total: 0, topPatterns: [], heatmapMax: 0 });
    const i = computeInsights(
      [log('2026-12-09T20:00:00Z', { mood: null, location: null }), log('2026-12-09T20:10:00Z', { mood: null, location: null })],
      'UTC',
    );
    expect(i.topPatterns).toEqual([]);
  });

  it('writes a natural trigger phrase', () => {
    const labels = { location: (k: string) => k[0].toUpperCase() + k.slice(1), mood: (k: string) => k[0].toUpperCase() + k.slice(1) };
    expect(patternToTriggerText({ bucket: 'night', location: 'home', mood: 'bored' }, labels)).toBe(
      'it’s late night, I’m at home and I feel bored',
    );
    expect(patternToTriggerText({ bucket: 'evening', location: null, mood: null }, labels)).toBe('it’s evening');
  });
});
