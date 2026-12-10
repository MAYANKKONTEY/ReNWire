import { GAME_SECONDS, gameReducer, gridSize, initialGame, isTimeUp, judgeTap, levelAfter, makePattern, MAX_LEVEL, nextLevel, showMs, tileCount } from '../game';

/** Deterministic pseudo-random sequence for tests. */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

describe('Glow Grid', () => {
  it('grows the grid and the pattern with level, within limits', () => {
    expect(gridSize(1)).toBe(4);
    expect(gridSize(4)).toBe(5);
    expect(tileCount(1)).toBe(3);
    expect(tileCount(5)).toBe(7);
    expect(tileCount(99)).toBe(10);
    expect(tileCount(0)).toBe(3);
    for (let l = 1; l <= MAX_LEVEL; l++) expect(tileCount(l)).toBeLessThan(gridSize(l) ** 2);
    expect(showMs(5)).toBeGreaterThan(showMs(3));
  });

  it('makes distinct, sorted, in-range patterns', () => {
    const rng = seeded(42);
    for (let i = 0; i < 200; i++) {
      const size = i % 2 ? 4 : 5;
      const p = makePattern(size, 7, rng);
      expect(new Set(p).size).toBe(7);
      expect([...p].sort((a, b) => a - b)).toEqual(p);
      expect(p.every((t) => t >= 0 && t < size * size)).toBe(true);
    }
    expect(makePattern(2, 10, seeded(1))).toHaveLength(4);
    expect(makePattern(4, -1, seeded(1))).toEqual([]);
  });

  it('works even when rng returns its extremes', () => {
    expect(makePattern(4, 5, () => 0)).toHaveLength(5);
    expect(new Set(makePattern(4, 5, () => 0.999999)).size).toBe(5);
  });

  it('judges taps', () => {
    const pattern = [1, 5, 9];
    expect(judgeTap(pattern, [], 5)).toBe('hit');
    expect(judgeTap(pattern, [5], 5)).toBe('repeat');
    expect(judgeTap(pattern, [5], 2)).toBe('miss');
    expect(judgeTap(pattern, [1, 5], 9)).toBe('done');
  });

  it('steps levels up on a clear and gently down on a miss', () => {
    expect(nextLevel(3, true)).toBe(4);
    expect(nextLevel(3, false)).toBe(2);
    expect(nextLevel(1, false)).toBe(1);
    expect(nextLevel(MAX_LEVEL, true)).toBe(MAX_LEVEL);
  });
});

describe('Glow Grid rounds', () => {
  const begin = gameReducer(initialGame, { type: 'begin', pattern: [0, 3, 6], now: 1000 });

  it('shows, then recalls, then clears a round', () => {
    expect(begin.stage).toBe('show');
    expect(gameReducer(begin, { type: 'tap', tile: 0 })).toBe(begin); // taps ignored while showing
    let g = gameReducer(begin, { type: 'recall' });
    g = gameReducer(g, { type: 'tap', tile: 3 });
    g = gameReducer(g, { type: 'tap', tile: 3 }); // repeat ignored
    expect(g.found).toEqual([3]);
    g = gameReducer(g, { type: 'tap', tile: 0 });
    g = gameReducer(g, { type: 'tap', tile: 6 });
    expect(g).toMatchObject({ stage: 'result', cleared: 1, missed: null });
    expect(levelAfter(g)).toBe(2);
    g = gameReducer(g, { type: 'next', level: 2, pattern: [1, 2, 3, 4] });
    expect(g).toMatchObject({ stage: 'show', level: 2, found: [], cleared: 1 });
  });

  it('a miss ends the round without a game over and eases the next one', () => {
    let g = gameReducer(begin, { type: 'recall' });
    g = { ...g, level: 3 };
    g = gameReducer(g, { type: 'tap', tile: 15 });
    expect(g).toMatchObject({ stage: 'result', missed: 15, cleared: 0 });
    expect(levelAfter(g)).toBe(2);
  });

  it('times out after the session length and restarts cleanly', () => {
    expect(isTimeUp(initialGame, 1e12)).toBe(false);
    expect(isTimeUp(begin, 1000 + GAME_SECONDS * 1000 - 1)).toBe(false);
    expect(isTimeUp(begin, 1000 + GAME_SECONDS * 1000)).toBe(true);
    const over = gameReducer({ ...begin, cleared: 4 }, { type: 'end' });
    const again = gameReducer(over, { type: 'begin', pattern: [2], now: 5 });
    expect(again).toMatchObject({ stage: 'show', cleared: 0, level: 1, startedAt: 5 });
  });
});
