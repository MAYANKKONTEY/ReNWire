import { useCallback, useEffect, useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { authenticateBiometric, verifyPin } from '@/lib/appLock';
import { appDisplayName } from '@/lib/notifications';
import { useLock } from '@/store/lock';
import { usePrefs } from '@/store/prefs';
import { useSession } from '@/store/session';
import { colors, space } from '@/theme';
import { Icon } from './Icon';
import { Button, T, tap } from './ui';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'];

/** Full-screen lock. Rendered above the navigator so nothing underneath is readable. */
export function LockOverlay() {
  const { locked, enabled, biometrics, lockedUntil, unlock, recordFailure, obscured } = useLock();
  const signedIn = useSession((s) => !!s.userId);
  const isAnonymous = useSession((s) => s.isAnonymous);
  const discreet = usePrefs((s) => s.discreet);
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const show = enabled && locked && signedIn;
  const waitMs = lockedUntil ? Math.max(0, lockedUntil - now) : 0;

  useEffect(() => {
    if (!waitMs) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [waitMs]);

  const tryBiometric = useCallback(() => {
    authenticateBiometric().then((ok) => {
      if (!ok) return;
      setPin('');
      unlock();
    });
  }, [unlock]);

  // Prompt once when the lock appears. The prompt is an external system; state only
  // changes in its callback.
  useEffect(() => {
    if (!show || !biometrics || Platform.OS === 'web') return;
    let live = true;
    authenticateBiometric().then((ok) => {
      if (!live || !ok) return;
      setPin('');
      unlock();
    });
    return () => {
      live = false;
    };
  }, [show, biometrics, unlock]);

  const submit = useCallback(
    async (value: string) => {
      setChecking(true);
      const ok = await verifyPin(value);
      setChecking(false);
      if (ok) {
        setPin('');
        setError(null);
        unlock();
      } else {
        recordFailure();
        setPin('');
        setError('Wrong PIN');
      }
    },
    [unlock, recordFailure],
  );

  if (!show) {
    // App switcher / recents: hide content whenever the user asked for privacy.
    if (obscured && signedIn && (enabled || discreet)) {
      return (
        <View style={[StyleSheet.absoluteFill, styles.root]} pointerEvents="none">
          <T v="title">{appDisplayName(discreet)}</T>
        </View>
      );
    }
    return null;
  }

  const forgotPin = () => {
    const go = async () => {
      useLock.getState().setEnabled(false);
      await useSession.getState().signOut();
    };
    const body = isAnonymous
      ? 'This private account has no email. Signing out means you can’t get back into it.'
      : 'You can sign back in with your email and set a new PIN.';
    if (Platform.OS === 'web') return window.confirm(`Sign out?\n\n${body}`) && go();
    Alert.alert('Sign out?', body, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: go },
    ]);
  };

  const press = (k: string) => {
    if (waitMs || checking) return;
    tap();
    if (k === '⌫') return setPin((p) => p.slice(0, -1));
    if (!k) return;
    const next = (pin + k).slice(0, 6);
    setPin(next);
    setError(null);
  };

  return (
    <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
      <SafeAreaView style={styles.root}>
        <View style={styles.top}>
          <Icon name="lock" size={32} color={colors.textDim} />
          <T v="title">{appDisplayName(discreet)}</T>
          <T v="dim">{waitMs ? `Too many tries. Wait ${Math.ceil(waitMs / 1000)}s.` : 'Enter your PIN'}</T>
          <View style={styles.dots} accessibilityLabel={`${pin.length} digits entered`}>
            {Array.from({ length: 6 }).map((_, i) => (
              <View key={i} style={[styles.dot, i < pin.length && { backgroundColor: colors.text }]} />
            ))}
          </View>
          <Text style={{ color: colors.danger, minHeight: 20 }}>{error ?? ''}</Text>
        </View>
        <View style={styles.pad}>
          {KEYS.map((k, i) => (
            <Pressable
              key={i}
              disabled={!k || !!waitMs}
              accessibilityRole="button"
              accessibilityLabel={k === '⌫' ? 'Delete' : k}
              onPress={() => press(k)}
              style={({ pressed }) => [styles.key, !k && { opacity: 0 }, pressed && { backgroundColor: colors.surface2 }]}>
              <Text style={styles.keyText}>{k}</Text>
            </Pressable>
          ))}
        </View>
        <View style={{ gap: space.sm, width: '100%', maxWidth: 320 }}>
          <Button label="Unlock" onPress={() => submit(pin)} disabled={pin.length < 4 || !!waitMs} loading={checking} />
          {biometrics && Platform.OS !== 'web' ? <Button kind="ghost" label="Use Face ID / fingerprint" onPress={tryBiometric} /> : null}
          <Button
            kind="ghost"
            label="Forgot PIN? Sign out"
            onPress={forgotPin}
          />
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'space-around', padding: space.xl },
  top: { alignItems: 'center', gap: space.sm },
  dots: { flexDirection: 'row', gap: 12, marginTop: space.md },
  dot: { width: 12, height: 12, borderRadius: 6, borderWidth: 1, borderColor: colors.textDim },
  pad: { flexDirection: 'row', flexWrap: 'wrap', width: 264, justifyContent: 'space-between', rowGap: 12 },
  key: { width: 76, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  keyText: { color: colors.text, fontSize: 26, fontWeight: '500' },
});
