import { useEffect, useReducer, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Mascot } from '@/components/Mascot';
import { Button, Card, Row, Screen, Stack, T, tap } from '@/components/ui';
import {
  GAME_SECONDS,
  gameReducer,
  gridSize,
  initialGame,
  isTimeUp,
  judgeTap,
  levelAfter,
  makePattern,
  RESULT_MS,
  showMs,
  tileCount,
} from '@/domain/game';
import { formatClock } from '@/domain/sos';
import { useScreenAwake } from '@/lib/keepAwake';
import { goBack } from '@/lib/nav';
import { usePrefs } from '@/store/prefs';
import { colors, font, radius, space } from '@/theme';

const GAP = 8;
const patternFor = (level: number) => makePattern(gridSize(level), tileCount(level));

/** Glow Grid: tiles glow, go dark, you tap the ones that glowed. Opened from SOS. */
export default function GlowGrid() {
  useScreenAwake('game');
  const best = usePrefs((s) => s.gameBest);
  const { width } = useWindowDimensions();
  const [g, dispatch] = useReducer(gameReducer, initialGame);
  const [now, setNow] = useState(() => Date.now());

  const size = gridSize(g.level);
  const gridPx = Math.min(width - space.lg * 2, 360);
  const tilePx = (gridPx - GAP * (size - 1)) / size;
  const left = g.startedAt === null ? GAME_SECONDS : Math.max(0, GAME_SECONDS - Math.floor((now - g.startedAt) / 1000));
  const playing = g.stage === 'show' || g.stage === 'recall' || g.stage === 'result';

  // Clock.
  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [playing]);

  // Pattern glows, then goes dark.
  useEffect(() => {
    if (g.stage !== 'show') return;
    const t = setTimeout(() => dispatch({ type: 'recall' }), showMs(g.pattern.length));
    return () => clearTimeout(t);
  }, [g.stage, g.pattern]);

  // After a result: next round, or the end once time is up (a round in progress always finishes).
  useEffect(() => {
    if (g.stage !== 'result') return;
    const t = setTimeout(
      () => {
        if (isTimeUp(g, Date.now())) {
          if (g.cleared > usePrefs.getState().gameBest) usePrefs.getState().set({ gameBest: g.cleared });
          dispatch({ type: 'end' });
          return;
        }
        const level = levelAfter(g);
        dispatch({ type: 'next', level, pattern: patternFor(level) });
      },
      g.missed === null ? RESULT_MS : RESULT_MS * 1.8,
    );
    return () => clearTimeout(t);
  }, [g]);

  const start = () => {
    tap('medium');
    setNow(Date.now());
    dispatch({ type: 'begin', pattern: patternFor(1), now: Date.now() });
  };

  const onTile = (tile: number) => {
    const r = judgeTap(g.pattern, g.found, tile);
    if (r === 'repeat') return;
    tap(r === 'done' ? 'medium' : 'light');
    dispatch({ type: 'tap', tile });
  };

  const prompt =
    g.stage === 'show'
      ? `Remember these ${g.pattern.length}…`
      : g.stage === 'recall'
        ? `Tap the ${g.pattern.length - g.found.length} that glowed`
        : g.stage === 'result'
          ? g.missed === null
            ? 'Got them all.'
            : 'Close. Here’s where they were.'
          : '';

  return (
    <Screen>
      <Row style={{ justifyContent: 'space-between' }}>
        <T v="pixel">Glow Grid</T>
        <Button kind="ghost" label="Close" onPress={goBack} style={{ minHeight: 40 }} />
      </Row>

      {g.stage === 'ready' ? (
        <Card>
          <Row style={{ gap: space.md, alignItems: 'center' }}>
            <Mascot mood="calm" size={72} animate={false} />
            <Stack gap={4} style={{ flex: 1 }}>
              <T v="heading">Busy eyes, quieter cravings</T>
              <T v="dim">Some tiles glow, then go dark. Tap the ones that glowed. {GAME_SECONDS / 60} minutes, no game over.</T>
            </Stack>
          </Row>
          <T v="small">Cravings run on mental pictures. A visual puzzle competes for the same space: in studies, a few minutes of one made cravings weaker.</T>
          <Button label="Start" onPress={start} />
          {best > 0 ? <T v="small">Your best: {best} rounds</T> : null}
        </Card>
      ) : null}

      {playing ? (
        <>
          <Row style={{ justifyContent: 'space-between' }}>
            <T v="small" style={{ fontFamily: font.pixel }}>
              Level {g.level} · {g.cleared} cleared
            </T>
            <T v="small" style={{ fontFamily: font.pixel, fontVariant: ['tabular-nums'] }}>
              {left > 0 ? `${formatClock(left)} left` : 'Last round'}
            </T>
          </Row>
          <View accessibilityLiveRegion="polite">
            <T v="heading" center>
              {prompt}
            </T>
          </View>
          <View style={[styles.grid, { width: gridPx, height: gridPx }]}>
            {Array.from({ length: size * size }, (_, i) => {
              const lit = g.pattern.includes(i);
              const found = g.found.includes(i);
              const glowing = g.stage === 'show' && lit;
              const reveal = g.stage === 'result' && g.missed !== null && lit && !found;
              const wrong = g.stage === 'result' && g.missed === i;
              const r = Math.floor(i / size) + 1;
              const c = (i % size) + 1;
              return (
                <Pressable
                  key={`${size}-${i}`}
                  accessibilityRole="button"
                  accessibilityLabel={`Row ${r}, column ${c}${glowing ? ', glowing' : ''}${found ? ', found' : ''}`}
                  accessibilityState={{ disabled: g.stage !== 'recall', selected: found }}
                  disabled={g.stage !== 'recall'}
                  onPress={() => onTile(i)}
                  style={({ pressed }) => [
                    styles.tile,
                    { width: tilePx, height: tilePx },
                    glowing || found ? styles.lit : null,
                    reveal ? styles.reveal : null,
                    wrong ? styles.wrong : null,
                    pressed ? { opacity: 0.7 } : null,
                  ]}
                />
              );
            })}
          </View>
        </>
      ) : null}

      {g.stage === 'over' ? (
        <Card>
          <Mascot mood="proud" size={112} style={{ alignSelf: 'center' }} />
          <T v="heading" center>
            {g.cleared} round{g.cleared === 1 ? '' : 's'} cleared
          </T>
          <T v="dim" center>
            {g.cleared >= best && g.cleared > 0 ? 'Your best yet. ' : best > 0 ? `Your best: ${best}. ` : ''}How strong is the urge now? If it’s still loud, go back and keep breathing.
          </T>
          <Button label="Back" onPress={goBack} />
          <Button kind="ghost" label="Play again" onPress={start} />
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { alignSelf: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
  tile: { borderRadius: radius.sm, backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.border },
  lit: { backgroundColor: colors.accent, borderColor: colors.accent },
  reveal: { borderColor: colors.accent, borderWidth: 2 },
  wrong: { backgroundColor: colors.dangerSoft, borderColor: colors.danger },
});
