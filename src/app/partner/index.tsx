import * as Clipboard from 'expo-clipboard';
import * as Linking from 'expo-linking';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Platform } from 'react-native';

import { Button, Card, Divider, ErrorText, Row, Screen, Stack, T, ToggleRow } from '@/components/ui';
import { goBack } from '@/lib/nav';
import { shareText } from '@/lib/share';
import type { MyPartner } from '@/lib/types';
import * as api from '@/services/api';
import { colors, space } from '@/theme';

function inviteUrl(token: string) {
  const web = process.env.EXPO_PUBLIC_WEB_URL;
  return web ? `${web.replace(/\/$/, '')}/partner/accept?token=${token}` : Linking.createURL('/partner/accept', { queryParams: { token } });
}

/** Manage accountability partners: invite by link, choose what they see, revoke. */
export default function Partners() {
  const [partners, setPartners] = useState<MyPartner[] | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Neutral status ("Copied.") — kept apart from errors so it isn't shown in red. */
  const [note, setNote] = useState<string | null>(null);

  const load = useCallback(() => {
    api
      .listMyPartners()
      .then(setPartners)
      .catch((e) => setError(e.message));
  }, []);
  useFocusEffect(load);

  async function invite() {
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      const { token } = await api.createPartnerInvite();
      const url = inviteUrl(token);
      setLink(url);
      load();
      const res = await shareText(`I’d like you to be my accountability partner. You’ll only see my progress score and when I need support. Accept here (link expires in 72 hours): ${url}`);
      if (res === 'copied') setNote('Link copied to clipboard.');
      else if (res === 'unavailable') setNote('Link ready — copy it above and send it yourself.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not create invite');
    } finally {
      setBusy(false);
    }
  }

  async function setFlag(p: MyPartner, flags: { shareHabitDetails?: boolean; allowSos?: boolean }) {
    setPartners((cur) => cur?.map((x) => (x.partnershipId === p.partnershipId ? { ...x, ...flags } : x)) ?? null);
    try {
      await api.updatePartnerFlags(p.partnershipId, flags);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update');
      load();
    }
  }

  function revoke(p: MyPartner) {
    const go = async () => {
      try {
        await api.revokePartnership(p.partnershipId);
        load();
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not remove');
      }
    };
    const msg = p.status === 'pending' ? 'Cancel this invite?' : `Remove ${p.partnerName ?? 'this partner'}? They’ll immediately stop seeing your score.`;
    if (Platform.OS === 'web') return window.confirm(msg) && go();
    Alert.alert(msg, undefined, [
      { text: 'Keep', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: go },
    ]);
  }

  return (
    <Screen footer={<Button label="Invite a partner" onPress={invite} loading={busy} />}>
      <Row style={{ justifyContent: 'space-between' }}>
        <T v="title">Accountability partner</T>
        <Button kind="ghost" label="Done" onPress={() => goBack()} style={{ minHeight: 40 }} />
      </Row>
      <Card>
        <T v="heading">What a partner sees</T>
        <T v="dim">• Your 30-day recovery score and how many days you’ve been at it{'\n'}• SOS pings when you ask for support{'\n'}• Your habit’s name — only if you switch it on below</T>
        <T v="small">They never see your urge logs, notes, triggers, plans or slips.</T>
      </Card>

      {link ? (
        <Card tone="accent">
          <T v="small" selectable>
            {link}
          </T>
          <Button kind="secondary" label="Copy link" onPress={() =>
              Clipboard.setStringAsync(link)
                .then(() => {
                  setError(null);
                  setNote('Copied.');
                })
                .catch(() => {
                  setNote(null);
                  setError('Couldn’t copy. Select the link above and copy it manually.');
                })
            } />
        </Card>
      ) : null}
      {note ? (
        <T v="small" style={{ color: colors.info }} live>
          {note}
        </T>
      ) : null}
      <ErrorText error={error} />

      {partners === null ? <T v="dim">Loading…</T> : partners.length === 0 ? <T v="dim">No partners yet.</T> : null}

      {partners?.map((p) => (
        <Card key={p.partnershipId}>
          <Row style={{ justifyContent: 'space-between' }}>
            <T v="heading">{p.status === 'active' ? (p.partnerName ?? 'Your partner') : 'Invite pending'}</T>
            <Button kind="ghost" label={p.status === 'pending' ? 'Cancel' : 'Remove'} onPress={() => revoke(p)} style={{ minHeight: 36 }} />
          </Row>
          {p.status === 'pending' && p.inviteExpiresAt ? <T v="small">Expires {new Date(p.inviteExpiresAt).toLocaleString()}</T> : null}
          {p.status === 'active' ? (
            <Stack gap={0}>
              <Divider />
              <ToggleRow label="Can receive my SOS pings" value={p.allowSos} onChange={(v) => setFlag(p, { allowSos: v })} />
              <Divider />
              <ToggleRow label="Can see which habit I’m working on" hint="Off by default." value={p.shareHabitDetails} onChange={(v) => setFlag(p, { shareHabitDetails: v })} />
            </Stack>
          ) : null}
        </Card>
      ))}
      <T v="small" style={{ marginTop: space.sm }}>
        Invite links work once and expire after 72 hours. Your partner needs a free account to accept.
      </T>
    </Screen>
  );
}
