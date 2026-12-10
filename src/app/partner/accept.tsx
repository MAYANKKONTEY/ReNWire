import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';

import { Button, Card, ErrorText, Screen, T } from '@/components/ui';
import * as api from '@/services/api';
import { useSession } from '@/store/session';

const TOKEN_RE = /^[0-9a-f]{64}$/;

/** Opened from an invite link. Works before sign-in (token is held until then). */
export default function AcceptInvite() {
  const { token: raw } = useLocalSearchParams<{ token?: string }>();
  const token = typeof raw === 'string' && TOKEN_RE.test(raw) ? raw : null;
  const signedIn = useSession((s) => !!s.userId);
  const setPendingInvite = useSession((s) => s.setPendingInvite);
  const [preview, setPreview] = useState<{ inviterName: string; isValid: boolean } | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token || !signedIn) return;
    setPendingInvite(null);
    api
      .previewInvite(token)
      .then(setPreview)
      .catch((e) => setError(e.message));
  }, [token, signedIn, setPendingInvite]);

  if (!token) {
    return (
      <Screen>
        <T v="title">Invalid invite link</T>
        <T v="dim">Ask your friend to send a new one.</T>
        <Button label="Go home" onPress={() => router.replace('/')} />
      </Screen>
    );
  }

  if (!signedIn) {
    return (
      <Screen
        footer={
          <Button
            label="Continue"
            onPress={() => {
              setPendingInvite(token);
              router.replace('/welcome');
            }}
          />
        }>
        <T v="title">You’ve been invited to support someone</T>
        <T v="dim">Create a free private account (no email needed) to accept. You’ll see their progress score and get a ping when they need support — nothing more.</T>
      </Screen>
    );
  }

  async function accept() {
    setBusy(true);
    setError(null);
    try {
      await api.acceptInvite(token!);
      router.replace('/partner/supporting');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not accept');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen
      footer={
        <>
          <ErrorText error={error} />
          <Button label="Accept" onPress={accept} loading={busy} disabled={!preview?.isValid} />
          <Button kind="ghost" label="Not now" onPress={() => router.replace('/')} />
        </>
      }>
      <T v="title">{preview ? `${preview.inviterName} asked you to be their accountability partner` : 'Accountability invite'}</T>
      {preview === null || preview?.isValid === false ? <T v="dim">This invite is no longer valid. Ask for a new link.</T> : null}
      <Card>
        <T v="heading">You’ll see</T>
        <T v="dim">• Their 30-day recovery score{'\n'}• A ping when they hit SOS — a quick “thinking of you” message helps more than you’d think</T>
        <T v="small">You won’t see their notes, logs or details unless they choose to share which habit it is.</T>
      </Card>
      <Card>
        <T v="heading">How to help</T>
        <T v="dim">Be curious, not critical. Ask “what helped today?” more than “did you slip?”. If they slip, remind them that one day doesn’t erase the rest.</T>
      </Card>
    </Screen>
  );
}
