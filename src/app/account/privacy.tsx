import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Platform } from 'react-native';

import { Button, Card, Chip, Divider, ErrorText, Field, ListItem, Row, Screen, Stack, T, ToggleRow } from '@/components/ui';
import { biometricsAvailable, clearPin } from '@/lib/appLock';
import { applyDiscreetIcon } from '@/lib/discreet';
import { hasKey } from '@/lib/keyStore';
import { goBack } from '@/lib/nav';
import { cancelAllReminders, notificationsSupported, resyncReminders } from '@/lib/notifications';
import { clearOutbox } from '@/lib/outbox';
import { isHardwareBacked } from '@/lib/secureKV';
import { shareJsonFile } from '@/lib/share';
import * as api from '@/services/api';
import { useData } from '@/store/data';
import { useLock } from '@/store/lock';
import { usePrefs } from '@/store/prefs';
import { useSession } from '@/store/session';
import { space } from '@/theme';

const LOCK_AFTER = [
  { sec: 0, label: 'Immediately' },
  { sec: 60, label: '1 min' },
  { sec: 300, label: '5 min' },
];

export default function Privacy() {
  const lock = useLock();
  const profile = useData((s) => s.profile);
  const plans = useData((s) => s.plans);
  const keyState = useData((s) => s.keyState);
  const { updateProfile, resetEncryption } = useData.getState();
  const userId = useSession((s) => s.userId);
  const [bioOk, setBioOk] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmText, setConfirmText] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    biometricsAvailable().then(setBioOk).catch(() => setBioOk(false));
  }, []);

  const ask = (title: string, body: string, ok: () => void) => {
    if (Platform.OS === 'web') return window.confirm(`${title}\n\n${body}`) && ok();
    Alert.alert(title, body, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Continue', style: 'destructive', onPress: ok },
    ]);
  };

  async function toggleDiscreet(v: boolean) {
    setError(null);
    try {
      await updateProfile({ discreetMode: v });
      const icon = await applyDiscreetIcon(v);
      // Re-schedule reminders so their title uses the new name.
      await resyncReminders(plans, v, usePrefs.getState().reminderLead);
      setMsg(icon === 'unsupported' && v ? 'Discreet name on. Icon switching needs the installed app (not web / Expo Go).' : null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update');
    }
  }

  async function exportData() {
    if (!userId) return;
    setBusy('export');
    setError(null);
    try {
      const data = await api.exportAllData(userId);
      await shareJsonFile(`renwire-export-${new Date().toISOString().slice(0, 10)}.json`, data);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Export failed');
    } finally {
      setBusy(null);
    }
  }

  async function deleteAccount() {
    if (!userId) return;
    setBusy('delete');
    setError(null);
    try {
      await api.deleteAccount();
      await cancelAllReminders();
      await clearOutbox(userId);
      await clearPin();
      useLock.getState().setEnabled(false);
      await useSession.getState().signOut();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not delete');
      setBusy(null);
    }
  }

  return (
    <Screen>
      <Row style={{ justifyContent: 'space-between' }}>
        <T v="title">Privacy & security</T>
        <Button kind="ghost" label="Done" onPress={() => goBack()} style={{ minHeight: 40 }} />
      </Row>
      <ErrorText error={error} />
      {msg ? <T v="small">{msg}</T> : null}

      <Card>
        <T v="label">App lock</T>
        <ToggleRow
          label="Require PIN to open"
          value={lock.enabled}
          onChange={async (v) => {
            if (v) router.push('/account/pin');
            else {
              await clearPin();
              lock.setEnabled(false);
            }
          }}
        />
        {lock.enabled ? (
          <>
            <Divider />
            <ToggleRow label="Unlock with Face ID / fingerprint" value={lock.biometrics} disabled={!bioOk} onChange={lock.setBiometrics} hint={bioOk ? undefined : 'Not available on this device.'} />
            <Divider />
            <T v="small">Lock again after leaving the app</T>
            <Row>
              {LOCK_AFTER.map((o) => (
                <Chip key={o.sec} label={o.label} selected={lock.lockAfterSec === o.sec} onPress={() => lock.setLockAfter(o.sec)} />
              ))}
            </Row>
            <ListItem label="Change PIN" onPress={() => router.push('/account/pin')} />
          </>
        ) : null}
        {!isHardwareBacked ? <T v="small">On the web, your PIN and keys are stored in this browser, not a hardware keychain.</T> : null}
      </Card>

      <Card>
        <T v="label">Discretion</T>
        <ToggleRow
          label="Discreet mode"
          hint="Shows “Daily” instead of ReNWire in the app and reminders, and switches to a neutral icon where supported."
          value={profile?.discreetMode ?? false}
          onChange={toggleDiscreet}
        />
        <T v="small">
          {notificationsSupported ? 'Reminder text is always neutral (“A good moment for a 2-minute reset.”) and never names a habit.' : 'Reminders are only available in the mobile apps.'}
        </T>
      </Card>

      <Card>
        <T v="label">Encryption</T>
        <T v="dim">
          Your “why”, plans, notes and custom habit names are encrypted on this device with a key the server never sees. Everything is also encrypted in transit and at rest by the database provider.
        </T>
        {keyState === 'needs_import' || !hasKey() ? (
          <Button kind="secondary" label="Enter recovery key" onPress={() => router.push({ pathname: '/account/recovery-key', params: { mode: 'import' } })} />
        ) : (
          <Button kind="secondary" label="Show my recovery key" onPress={() => router.push({ pathname: '/account/recovery-key', params: { mode: 'show' } })} />
        )}
        <Button
          kind="ghost"
          label="Lost my key — reset encrypted data"
          loading={busy === 'reset'}
          onPress={() =>
            ask(
              'Reset encrypted data?',
              'Your why-note, plans, notes and custom habit names will be erased and a new key created. Scores, logs and days are kept.',
              async () => {
                setBusy('reset');
                try {
                  await resetEncryption();
                  setMsg('New key created. Save your new recovery key.');
                } catch (e) {
                  setError(e instanceof Error ? e.message : 'Reset failed');
                } finally {
                  setBusy(null);
                }
              },
            )
          }
        />
      </Card>

      <Card>
        <T v="label">Your data</T>
        <Button kind="secondary" label="Export all my data (JSON)" onPress={exportData} loading={busy === 'export'} />
        <T v="small">The export contains your decrypted notes. Store it somewhere private.</T>
      </Card>

      <Card tone="danger">
        <T v="label">Delete account</T>
        <T v="dim">Permanently deletes your account and all data, including partner links. This can’t be undone.</T>
        <Stack gap={space.sm}>
          <Field label="Type DELETE to confirm" value={confirmText} onChangeText={setConfirmText} autoCapitalize="characters" />
          <Button kind="danger" label="Delete everything" disabled={confirmText !== 'DELETE'} loading={busy === 'delete'} onPress={deleteAccount} />
        </Stack>
      </Card>
    </Screen>
  );
}
