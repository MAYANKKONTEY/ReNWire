/**
 * Glow Grid: a short visuospatial memory game for riding out an urge.
 *
 * Why a visual puzzle: cravings run on vivid mental imagery, and tasks that load
 * visual working memory compete with it. In real-world studies, a few minutes of
 * a visual puzzle game lowered craving strength (Skorka-Brown et al., 2015).
 * A round: some tiles glow, then go dark; tap the ones that glowed.
 * No game over: a miss just makes the next round a little easier.
 */

export const GAME_SECONDS = 150;
export const MAX_LEVEL = 12;
export const RESULT_MS = 900;

/** 4×4 for the first three levels, then 5×5. */
export function gridSize(level: number): number {
  return level <= 3 ? 4 : 5;
}

/** Tiles to remember: 3 at level 1, one more per level, capped at 10. */
export function tileCount(level: number): number {
  const l = Math.min(Math.max(1, Math.floor(level)), MAX_LEVEL);
  return Math.min(2 + l, 10);
}

/** How long the pattern stays lit. */
export function showMs(count: number): number {
  return 700 + count * 200;
}

/** `count` distinct tile indices on a size×size grid, sorted. */
export function makePattern(size: number, count: number, rng: () => number = Math.random): number[] {
  const cells = Array.from({ length: size * size }, (_, i) => i);
  const n = Math.min(Math.max(0, count), cells.length);
  for (let i = 0; i < n; i++) {
    const j = i + Math.floor(rng() * (cells.length - i));
    [cells[i], cells[j]] = [cells[j], cells[i]];
  }
  return cells.slice(0, n).sort((a, b) => a - b);
}

export type TapResult = 'hit' | 'done' | 'miss' | 'repeat';

/** `found` = tiles already tapped correctly this round. */
export function judgeTap(pattern: readonly number[], found: readonly number[], tile: number): TapResult {
  if (found.includes(tile)) return 'repeat';
  if (!pattern.includes(tile)) return 'miss';
  return found.length + 1 >= pattern.length ? 'done' : 'hit';
}

export function nextLevel(level: number, cleared: boolean): number {
  return cleared ? Math.min(level + 1, MAX_LEVEL) : Math.max(1, level - 1);
}

// ---------------------------------------------------------------------------
// Round state machine. Pure: random patterns are made by the caller and passed in.
// ---------------------------------------------------------------------------
export type GameStage = 'ready' | 'show' | 'recall' | 'result' | 'over';

export interface GameState {
  stage: GameStage;
  level: number;
  pattern: number[];
  found: number[];
  /** The wrong tile tapped this round, if any. */
  missed: number | null;
  cleared: number;
  startedAt: number | null;
}

export type GameAction =
  | { type: 'begin'; pattern: number[]; now: number }
  | { type: 'recall' }
  | { type: 'tap'; tile: number }
  | { type: 'next'; level: number; pattern: number[] }
  | { type: 'end' };

export const initialGame: GameState = { stage: 'ready', level: 1, pattern: [], found: [], missed: null, cleared: 0, startedAt: null };

/** Level for the round after the current result. */
export const levelAfter = (g: GameState) => nextLevel(g.level, g.missed === null);

export function isTimeUp(g: GameState, now: number): boolean {
  return g.startedAt !== null && now - g.startedAt >= GAME_SECONDS * 1000;
}

export function gameReducer(g: GameState, a: GameAction): GameState {
  switch (a.type) {
    case 'begin':
      return { ...initialGame, stage: 'show', pattern: a.pattern, startedAt: a.now };
    case 'recall':
      return g.stage === 'show' ? { ...g, stage: 'recall' } : g;
    case 'tap': {
      if (g.stage !== 'recall') return g;
      const r = judgeTap(g.pattern, g.found, a.tile);
      if (r === 'repeat') return g;
      if (r === 'miss') return { ...g, stage: 'result', missed: a.tile };
      if (r === 'done') return { ...g, stage: 'result', found: [...g.found, a.tile], cleared: g.cleared + 1 };
      return { ...g, found: [...g.found, a.tile] };
    }
    case 'next':
      return g.stage === 'result' ? { ...g, stage: 'show', level: a.level, pattern: a.pattern, found: [], missed: null } : g;
    case 'end':
      return { ...g, stage: 'over' };
  }
}
