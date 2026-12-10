import { HABIT_KEYS } from '../habits';
import { dailyFact, factDeck, factsFor, HARM_AREAS, HARM_FACTS, protectingFact } from '../harms';

const keys = HABIT_KEYS.filter((k) => k !== 'custom');
const SHAMING = /\b(disgusting|pathetic|weak-willed|loser|failure|dirty|degenerate|shameful|addict)\b/i;

describe('harm facts content', () => {
  it('covers every built-in habit, all four areas, with a way back and sources', () => {
    for (const k of keys) {
      const f = HARM_FACTS[k];
      expect(f).toBeDefined();
      for (const area of HARM_AREAS) expect(f!.areas[area].length).toBeGreaterThan(0);
      expect(f!.better.length).toBeGreaterThan(0);
      expect(f!.sources.length).toBeGreaterThan(0);
    }
    expect(factsFor('custom')).toBeNull();
    expect(factsFor('constructor' as never)).toBeNull();
    expect(factsFor('__proto__' as never)).toBeNull();
  });

  it('keeps lines short enough for a card and free of shaming words', () => {
    for (const k of keys) {
      const f = HARM_FACTS[k]!;
      const lines = [
        f.summary,
        f.safety ?? '',
        ...HARM_AREAS.flatMap((a) => f.areas[a].map((x) => x.text)),
        ...f.better.flatMap((b) => [b.text, b.when]),
        ...(f.myths ?? []).flatMap((mm) => [mm.claim, mm.truth]),
      ];
      for (const line of lines) {
        expect(line.length).toBeLessThanOrEqual(220);
        expect(line).not.toMatch(SHAMING);
      }
    }
  });

  it('warns about medical risk where stopping or relapsing can be dangerous', () => {
    expect(HARM_FACTS.alcohol?.safety).toMatch(/doctor/i);
    expect(HARM_FACTS.drugs?.safety).toMatch(/overdose/i);
  });

  it('alternates harm and recovery in the deck', () => {
    const deck = factDeck(HARM_FACTS.smoking_vaping!);
    expect(deck[0].kind).toBe('harm');
    expect(deck[1].kind).toBe('better');
    const total = HARM_AREAS.reduce((n, a) => n + HARM_FACTS.smoking_vaping!.areas[a].length, 0) + HARM_FACTS.smoking_vaping!.better.length;
    expect(deck).toHaveLength(total);
  });

  it('picks the same fact all day and a different one the next day', () => {
    const a = dailyFact('alcohol', '2026-12-10');
    expect(dailyFact('alcohol', '2026-12-10')).toEqual(a);
    expect(dailyFact('alcohol', '2026-12-11')).not.toEqual(a);
    expect(dailyFact('custom', '2026-12-10')).toBeNull();
    expect(dailyFact(null, '2026-12-10')).toBeNull();
  });

  it('cycles through the whole deck over consecutive days', () => {
    const deck = factDeck(HARM_FACTS.gaming!);
    const seen = new Set<string>();
    for (let d = 1; d <= deck.length; d++) seen.add(dailyFact('gaming', `2027-01-${String(d).padStart(2, '0')}`)!.text);
    expect(seen.size).toBe(deck.length);
  });

  it('picks a recovery line for SOS from any seed', () => {
    for (const seed of [0, 1, 7, -3, 1e12, 2.7]) {
      const r = protectingFact('porn', seed);
      expect(HARM_FACTS.porn!.better).toContainEqual(r);
    }
    expect(protectingFact('custom', 1)).toBeNull();
  });
});
