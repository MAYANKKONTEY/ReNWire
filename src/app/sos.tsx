import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Linking, View } from 'react-native';

import { BreathingCircle } from '@/components/BreathingCircle';
import { WhenPill } from '@/components/Facts';
import { Mascot } from '@/components/Mascot';
import { Button, Card, ErrorText, Row, Scale, Screen, Stack, T } from '@/components/ui';
import { localParts } from '@/domain/dates';
import { protectingFact } from '@/domain/harms';
import {
  BREATH_PATTERNS,
  breathPhase,
  dueCheckIndex,
  elapsedSeconds,
  formatClock,
  remainingSeconds,
  urgeTrend,
} from '@/domain/sos';
import { useScreenAwake } from '@/lib/keepAwake';
import { isLockedText } from '@/lib/keyStore';
import { goBack } from '@/lib/nav';
import { shareText } from '@/lib/share';
import * as api from '@/services/api';
import { useData } from '@/store/data';
import { usePrimary, useTz } from '@/store/hooks';
import { usePrefs } from '@/store/prefs';
import { colors, space } from '@/theme';

type Stage = 'surfing' | 'finished' | 'saved';

/**
 * 10-minute urge-surfing session. Time is derived from timestamps so it stays
 * right if the phone sleeps. Works offline (the log goes to the outbox).
 */
export default function SOS() {
  useScreenAwake('sos');
  const tz = useTz();
  const primary = usePrimary();
  const plans = useData((s) => s.plans);
  const whyNote = useData((s) => s.profile?.whyNote);
  const logUrge = useData((s) => s.logUrge);
  const markPlanUsed = useData((s) => s.markPlanUsed);

  // Captured once: changing Preferences mid-session shouldn't move the goalposts.
  const [durationSec] = useState(() => Math.max(60, usePrefs.getState().sosMinutes * 60));
  const [pattern] = useState(() => BREATH_PATTERNS[usePrefs.getState().breathPattern] ?? BREATH_PATTERNS.calm);
  const minutes = Math.round(durationSec / 60);
  const [startedAt, setStartedAt] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  const [stage, setStage] = useState<Stage>('surfing');
  const [initial, setInitial] = useState<number | null>(null);
  const [checks, setChecks] = useState<number[]>([]);
  const [checksDone, setChecksDone] = useState(0);
  const [extraRounds, setExtraRounds] = useState(0);
  const [planUsed, setPlanUsed] = useState(false);
  const [partners, setPartners] = useState<number | null>(null);
  const [pingState, setPingState] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [priorSeconds, setPriorSeconds] = useState(0); // surfed in earlier rounds

  const elapsed = elapsedSeconds(startedAt, now, durationSec);
  const remaining = remainingSeconds(startedAt, now, durationSec);
  const breath = breathPhase(elapsed, pattern);
  const checkDue = stage === 'surfing' ? dueCheckIndex(elapsed, checksDone) : 0;
  const protecting = useMemo(() => protectingFact(primary?.key, Math.floor(startedAt / 60_000)), [primary?.key, startedAt]);
  const series = useMemo(() => [initial, ...checks].filter((n): n is number => n !== null), [initial, checks]);
  const totalSeconds = priorSeconds + elapsed;
  // Derived, not stored: the timer can't drift from the clock or need a sync effect.
  const timeUp = stage === 'surfing' && remaining === 0 && checkDue === 0;

  useEffect(() => {
    if (stage !== 'surfing' || timeUp) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [stage, timeUp]);

  // Who can we ping? Offline → just hide the button.
  useEffect(() => {
    api
      .listMyPartners()
      .then((ps) => setPartners(ps.filter((p) => p.status === 'active' && p.allowSos).length))
      .catch(() => setPartners(0));
  }, []);

  const plan = useMemo(() => {
    const mine = plans.filter((p) => p.active && p.habitId === primary?.id && !isLockedText(p.triggerText));
    const n = localParts(new Date(), tz);
    const m = n.hour * 60 + n.minute;
    return (
      mine.find((p) => {
        if (!p.riskWindowStart || !p.riskDays.includes(n.weekday)) return false;
        const [h, mm] = p.riskWindowStart.split(':').map(Number);
        return Math.abs(h * 60 + mm - m) <= 120;
      }) ?? [...mine].sort((a, b) => b.timesUsed - a.timesUsed)[0]
    );
  }, [plans, primary, tz]);

  async function finish(actedOn: boolean) {
    if (!primary) return goBack();
    setSaving(true);
    setError(null);
    try {
      const peak = series.length ? Math.max(...series) : 5;
      const urgeId = await logUrge({
        habitId: primary.id,
        intensity: peak,
        actedOn,
        source: 'sos',
        sosDurationSeconds: totalSeconds,
        intensitySeries: series.slice(0, 12),
        location: null,
        mood: null,
        activity: null,
      });
      if (actedOn && primary.mode === 'primary') {
        router.replace({ pathname: '/slip', params: { habitId: primary.id, urgeId } });
        return;
      }
      setStage('saved');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save — your session still counts.');
    } finally {
      setSaving(false);
    }
  }

  async function ping() {
    setPingState('Sending…');
    try {
      const n = await api.sendSosPing();
      setPingState(n > 0 ? `Sent to ${n} partner${n === 1 ? '' : 's'}.` : 'No partner accepts pings right now.');
    } catch (e) {
      setPingState(e instanceof Error ? e.message : 'Could not send.');
    }
  }

  if (stage === 'saved') {
    const trend = urgeTrend(series);
    return (
      <Screen footer={<Button label="Done" onPress={() => goBack()} />}>
        <Mascot mood="cheer" size={140} />
        <T v="title" center>
          You rode the wave.
        </T>
        <T v="dim">
          {trend === 'falling'
            ? `It went from ${series[0]} to ${series[series.length - 1]}. Urges peak and fade — you just proved it.`
            : 'Urges rise, peak and pass. Each time you wait one out, the next one gets weaker.'}
        </T>
        <T v="small">{formatClock(totalSeconds)} surfed. Logged as an urge resisted.</T>
      </Screen>
    );
  }

  if (stage === 'finished' || timeUp) {
    return (
      <Screen
        footer={
          <>
            <ErrorText error={error} />
            <Button label="The urge passed" onPress={() => finish(false)} loading={saving} />
            <Button
              kind="secondary"
              label={`Still strong — ${minutes} more minutes`}
              onPress={() => {
                setPriorSeconds((p) => p + elapsed);
                setExtraRounds((r) => r + 1);
                setStartedAt(Date.now());
                setNow(Date.now());
                setChecksDone(0);
                setStage('surfing');
              }}
            />
            <Button kind="ghost" label="I acted on it" onPress={() => finish(true)} />
          </>
        }>
        <Mascot mood={remaining === 0 ? 'proud' : 'support'} size={120} />
        <T v="title">{remaining === 0 ? `${minutes} minutes. You stayed with it.` : 'How are you now?'}</T>
        {series.length > 0 ? <T v="dim">Intensity: {series.join(' → ')}</T> : null}
        <T v="dim">Whatever you pick, this session counts. Honest answers make your plan better.</T>
      </Screen>
    );
  }

  return (
    <Screen
      footer={
        <Row style={{ justifyContent: 'space-between' }}>
          <T v="small">{formatClock(remaining)} left{extraRounds ? ` · round ${extraRounds + 1}` : ''}</T>
          <Button kind="ghost" label="End session" onPress={() => setStage('finished')} style={{ minHeight: 40 }} />
        </Row>
      }>
      <T v="label" center>
        Urge surfing
      </T>
      <T v="dim" center>
        Don’t fight it. Notice it, breathe, and let it crest and fall.
      </T>
      <BreathingCircle phase={breath.phase} secondsLeft={breath.secondsLeft} pattern={pattern} />

      {initial === null ? (
        <Card>
          <T v="heading">How strong is it right now?</T>
          <Scale label="Current intensity" value={initial} onChange={setInitial} max={10} />
        </Card>
      ) : null}

      {checkDue > 0 ? (
        <Card tone="accent">
          <T v="heading">{checkDue * 2}-minute check: how strong now?</T>
          <Scale
            label="Current intensity"
            value={null}
            max={10}
            onChange={(v) => {
              setChecks((c) => [...c, v]);
              setChecksDone(checkDue);
            }}
          />
          <Button kind="ghost" label="Skip" onPress={() => setChecksDone(checkDue)} style={{ minHeight: 36 }} />
        </Card>
      ) : null}

      <Button kind="secondary" label="Busy your eyes: play Glow Grid" accessibilityHint="A short memory puzzle. Visual puzzles weakened cravings in studies." onPress={() => router.push('/game')} />

      {whyNote ? (
        <Card>
          <T v="label">Why I’m doing this</T>
          <T>{whyNote}</T>
        </Card>
      ) : null}

      {protecting ? (
        <Card>
          <T v="label">What you’re protecting</T>
          <T>{protecting.text}</T>
          <Row>
            <WhenPill when={protecting.when} />
          </Row>
        </Card>
      ) : null}

      {plan ? (
        <Card>
          <T v="label">My plan</T>
          <T>
            <T style={{ color: colors.textDim }}>If </T>
            {plan.triggerText}
            <T style={{ color: colors.textDim }}>, then I will </T>
            {plan.actionText}.
          </T>
          <Button
            kind={planUsed ? 'ghost' : 'secondary'}
            label={planUsed ? 'Plan done ✓' : 'I’m doing my plan'}
            disabled={planUsed}
            onPress={() => {
              setPlanUsed(true);
              markPlanUsed(plan);
            }}
          />
        </Card>
      ) : null}

      <Stack gap={space.sm}>
        {partners ? <Button kind="secondary" label="Ping my partner" onPress={ping} /> : null}
        <Button
          kind="ghost"
          label="Text someone I trust"
          onPress={async () => {
            const res = await shareText('Hey — I’m having a hard moment. Could you check in on me?');
            if (res === 'copied') setPingState('Message copied — paste it into a chat.');
            else if (res === 'unavailable') setPingState('Sharing isn’t available here. Call or text someone directly.');
          }}
        />
        {pingState ? <T v="small" center>{pingState}</T> : null}
      </Stack>

      <View style={{ marginTop: space.md }}>
        <T v="small" center>
          If you’re in danger or thinking about harming yourself, contact local emergency services now.
        </T>
        <Button kind="ghost" label="Find a helpline" onPress={() => Linking.openURL('https://findahelpline.com')} style={{ minHeight: 40 }} />
      </View>
    </Screen>
  );
}
