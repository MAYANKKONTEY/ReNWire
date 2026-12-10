import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { EmptyState } from '@/components/EmptyState';
import { ScoreRing } from '@/components/ScoreRing';
import { Button, Card, ErrorText, Row, Screen, Stack, T } from '@/components/ui';
import { HABITS } from '@/domain/habits';
import { goBack } from '@/lib/nav';
import { shareText } from '@/lib/share';
import type { SupportedPerson } from '@/lib/types';
import * as api from '@/services/api';
import { useData } from '@/store/data';
import { space } from '@/theme';

/** Supporter dashboard: score + SOS pings only. Polls while open. */
export default function Supporting() {
  const onboarded = useData((s) => !!s.profile?.onboardingCompletedAt);
  const [people, setPeople] = useState<SupportedPerson[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    api
      .getSupportedPeople()
      .then((p) => {
        setPeople(p);
        setError(null);
      })
      .catch((e) => setError(e.message));
  }, []);
  useFocusEffect(load);
  useEffect(() => {
    const t = setInterval(load, 30_000);
    return () => clearInterval(t);
  }, [load]);

  return (
    <Screen>
      <Row style={{ justifyContent: 'space-between' }}>
        <T v="title">People I support</T>
        {router.canGoBack() ? <Button kind="ghost" label="Done" onPress={() => goBack()} style={{ minHeight: 40 }} /> : null}
      </Row>
      <ErrorText error={error} />
      {people?.length === 0 ? (
        <EmptyState mood="sleepy" title="No one yet" body="When someone sends you an invite link, open it on this device." />
      ) : null}

      {people?.map((p) => (
        <Card key={p.partnershipId} tone={p.openSosCount > 0 ? 'warn' : undefined}>
          <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <Stack gap={4} style={{ flex: 1 }}>
              <T v="heading">{p.displayName}</T>
              {p.habitKey ? (
                <T v="small">
                  {HABITS[p.habitKey].emoji} {HABITS[p.habitKey].label}
                </T>
              ) : null}
              {p.daysTracked ? <T v="small">Day {p.daysTracked}</T> : null}
              {p.lastSosAt ? <T v="small">Last SOS: {new Date(p.lastSosAt).toLocaleString()}</T> : null}
            </Stack>
            {p.recoveryScore != null ? <ScoreRing value={p.recoveryScore} size={96} label="30-day" /> : <T v="small">Not started</T>}
          </Row>
          {p.openSosCount > 0 ? (
            <Stack gap={space.sm}>
              <T>
                {p.displayName} reached out {p.openSosCount > 1 ? `${p.openSosCount} times` : ''} in the last 24 hours.
              </T>
              <Button
                label="Send a check-in"
                onPress={async () => {
                  await shareText('Thinking of you. You’ve got this — want to talk?');
                  await api.ackSos(p.partnershipId).catch(() => {});
                  load();
                }}
              />
              <Button
                kind="ghost"
                label="Mark as seen"
                onPress={() =>
                  api
                    .ackSos(p.partnershipId)
                    .then(load)
                    .catch((e) => setError(e.message))
                }
              />
            </Stack>
          ) : null}
        </Card>
      ))}

      {!onboarded ? (
        <Card>
          <T v="dim">Want to work on a habit of your own?</T>
          <Button kind="secondary" label="Start my own program" onPress={() => router.push('/onboarding')} />
        </Card>
      ) : null}
    </Screen>
  );
}
