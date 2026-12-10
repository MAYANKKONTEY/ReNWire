import { usePathname } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { applyUpdate, promptInstall, usePwa } from '@/lib/pwa';
import { usePrefs } from '@/store/prefs';
import { colors, radius, space } from '@/theme';
import { Mascot } from './Mascot';
import { Button, Card, Row, T } from './ui';

/** "New version ready" pill. Hidden during SOS so an update never interrupts a session. */
export function UpdateBanner() {
  const ready = usePwa((s) => s.updateReady);
  const path = usePathname();
  const insets = useSafeAreaInsets();
  if (Platform.OS !== 'web' || !ready || path === '/sos') return null;
  return (
    <View style={[styles.pillWrap, { top: insets.top + space.sm }]} pointerEvents="box-none">
      <Pressable accessibilityRole="button" accessibilityLabel="A new version is ready. Reload to update." onPress={applyUpdate} style={styles.pill}>
        <Text style={styles.pillText}>New version ready · Reload</Text>
      </Pressable>
    </View>
  );
}

/**
 * Install the web app. Chrome/Edge/Android get a real install button; iOS Safari
 * gets the two Share-sheet steps; already-installed shows nothing.
 */
export function InstallCard({ compact = false, onDismiss }: { compact?: boolean; onDismiss?: () => void }) {
  const { canInstall, standalone, iosManual } = usePwa();
  const discreet = usePrefs((s) => s.discreet);
  const [result, setResult] = useState<string | null>(null);
  if (Platform.OS !== 'web' || standalone) return null;
  if (compact && !canInstall && !iosManual) return null;
  const name = discreet ? 'Daily' : 'ReNWire';

  return (
    <Card tone="accent">
      <Row style={{ alignItems: 'flex-start', gap: space.md }}>
        <Mascot mood="wave" size={64} animate={false} style={{ alignSelf: 'flex-start' }} />
        <View style={{ flex: 1, gap: space.xs }}>
          <T v="heading">Install {name}</T>
          <T v="dim">
            {iosManual
              ? 'Add it to your Home Screen: tap Share, then “Add to Home Screen”. It opens full screen with SOS one tap away.'
              : canInstall
                ? 'Get an app icon, a full-screen window and offline start. No app store needed.'
                : 'Use your browser’s menu → “Install app” or “Add to Home screen”.'}
          </T>
        </View>
      </Row>
      <Row>
        {canInstall ? (
          <Button
            label="Install"
            onPress={async () => {
              const ok = await promptInstall();
              setResult(ok ? 'Installed — look for the icon on your home screen.' : 'No problem. You can install it later from Settings.');
            }}
            style={{ flex: 1 }}
          />
        ) : null}
        {onDismiss ? <Button kind="ghost" label="Not now" onPress={onDismiss} style={{ flex: canInstall ? 0 : 1 }} /> : null}
      </Row>
      {result ? <T v="small">{result}</T> : null}
    </Card>
  );
}

/** Thin notice while the app is showing its saved snapshot. */
export function OfflineNotice() {
  return (
    <View style={styles.offline} accessibilityRole="alert">
      <Text style={styles.offlineText}>Offline — showing your saved data. SOS, urge logs and slips still save and sync when you’re back online.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pillWrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  pill: { backgroundColor: colors.accent, borderRadius: radius.pill, paddingHorizontal: space.lg, paddingVertical: space.sm },
  pillText: { color: colors.accentInk, fontWeight: '600' },
  offline: { borderRadius: radius.md, borderWidth: 1, borderColor: colors.warn, padding: space.md },
  offlineText: { color: colors.warn, fontSize: 14 },
});
