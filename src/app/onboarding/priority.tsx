import { useMemo, useState } from 'react';

import { PriorityList } from '@/components/PriorityList';
import { StepHeader } from '@/components/StepHeader';
import { Button, Card, ErrorText, Screen, Stack, T } from '@/components/ui';
import { HABITS } from '@/domain/habits';
import { explainRanking } from '@/domain/priority';
import { requiresTaper } from '@/domain/safety';
import * as api from '@/services/api';
import { useData } from '@/store/data';
import { draftLabel, parseNum, rankDrafts, safetyOf, useOnboarding } from '@/store/onboarding';
import { useSession } from '@/store/session';
import { colors, space } from '@/theme';

/** Step 5: show the ranking, explain it, allow override, then save everything. */
export default function Priority() {
  const ob = useOnboarding();
  const userId = useSession((s) => s.userId);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const results = useMemo(() => rankDrafts(ob.order, ob.drafts), [ob.order, ob.drafts]);
  const enginePick = results[0]?.id ?? null;
  const primaryId = ob.primaryOverride ?? enginePick;
  const label = (id: string) => draftLabel(ob.drafts[id]);
  const explanation = useMemo(
    () =>
      explainRanking(results, {
        label,
        raw: (id) => {
          const d = ob.drafts[id];
          return { harm: d.harm ?? 1, readiness: d.readiness ?? 1, frequencyPerDay: parseNum(d.frequencyPerDay) ?? 0 };
        },
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [results],
  );

  async function commit() {
    if (!userId || !primaryId) return;
    setSaving(true);
    setError(null);
    try {
      // A previous attempt may have half-finished; start clean.
      if ((await api.listHabits()).length > 0) await api.deleteAllHabits(userId);

      const byId = new Map(results.map((r) => [r.id, r]));
      const habits: api.NewHabit[] = ob.order.map((k) => {
        const d = ob.drafts[k];
        const r = byId.get(k)!;
        const taper = requiresTaper({ habitKey: d.key, frequencyPerDay: parseNum(d.frequencyPerDay) ?? 0, dailyUse: d.dailyUse, substances: d.substances });
        return {
          clientKey: k,
          key: d.key,
          customLabel: d.key === 'custom' ? d.customLabel : null,
          substances: d.substances,
          frequencyPerDay: parseNum(d.frequencyPerDay) ?? 0,
          dailyUse: d.dailyUse,
          years: parseNum(d.years) ?? 0,
          harm: d.harm ?? 1,
          readiness: d.readiness ?? 1,
          quitMode: taper ? 'taper_with_doctor' : 'cold_turkey',
          priorityScore: r.score,
          priorityRank: r.rank,
          costPerUnit: parseNum(d.costPerUnit),
          minutesPerUnit: parseNum(d.minutesPerUnit),
          triggers: d.triggers,
        };
      });
      await api.createHabits(userId, habits, primaryId, primaryId !== enginePick);

      const anyBlocked = ob.order.some((k) => safetyOf(ob.drafts[k]).level === 'block');
      // Mark onboarding complete LAST so a failure above can be retried.
      await useData.getState().updateProfile({
        whyNote: ob.whyNote,
        displayName: ob.displayName || null,
        medicalAckAt: anyBlocked && ob.medicalAck ? new Date().toISOString() : null,
        onboardingCompletedAt: new Date().toISOString(),
      });
      await useData.getState().reloadData();
      ob.reset();
      // The root layout's guard now routes into the app.
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save. Try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen
      footer={
        <>
          <ErrorText error={error} />
          <Button label={primaryId ? `Start with ${label(primaryId)}` : 'Start'} onPress={commit} loading={saving} disabled={!primaryId} />
        </>
      }>
      <StepHeader step={5} of={5} title="Your focus" subtitle="One primary habit gets the full program. The rest stay in awareness mode — just log them." />
      <PriorityList results={results} label={label} primaryId={primaryId} onSelect={(id) => ob.set({ primaryOverride: id === enginePick ? null : id })} />
      <Card>
        <Stack gap={space.sm}>
          {explanation.map((line, i) => (
            <T key={i} v={i === 0 ? 'body' : 'dim'}>
              {line}
            </T>
          ))}
        </Stack>
      </Card>
      {ob.primaryOverride ? (
        <Card tone="accent">
          <T v="dim">
            You chose {label(ob.primaryOverride)} over our pick ({enginePick ? label(enginePick) : '—'}). That’s fine — you know your life best.
          </T>
        </Card>
      ) : (
        <T v="small">Tap a habit to make it your primary instead.</T>
      )}
      {primaryId && HABITS[ob.drafts[primaryId].key].needsSafetyScreen && safetyOf(ob.drafts[primaryId]).level === 'block' ? (
        <T v="small" style={{ color: colors.warn }}>
          This habit will run in Taper-with-doctor mode.
        </T>
      ) : null}
    </Screen>
  );
}
