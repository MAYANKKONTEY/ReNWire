import { AmaticSC_700Bold } from '@expo-google-fonts/amatic-sc/700Bold';
import { PixelifySans_600SemiBold } from '@expo-google-fonts/pixelify-sans/600SemiBold';
import { useFonts } from 'expo-font';
import { DarkTheme, router, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef } from 'react';
import { AppState, Platform, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { LockOverlay } from '@/components/LockOverlay';
import { Button, Loading, Screen, T } from '@/components/ui';
import { UpdateBanner } from '@/components/WebApp';
import { takeInitialWebPath } from '@/lib/nav';
import { configureNotifications, useLastNotificationRoute } from '@/lib/notifications';
import { applyWebDiscreet, initPwa, usePwa } from '@/lib/pwa';
import { flushOutbox } from '@/lib/outbox';
import { isSupabaseConfigured } from '@/lib/supabase';
import { useData } from '@/store/data';
import { useLock } from '@/store/lock';
import { usePrefs } from '@/store/prefs';
import { useSession } from '@/store/session';
import { colors, FONT_FILES } from '@/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

const navTheme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: colors.bg, card: colors.bg, primary: colors.accent, text: colors.text, border: colors.border },
};

// Web: catch the install prompt and register the service worker as early as possible.
initPwa();

export default function RootLayout() {
  // Title fonts (free, OFL). If they fail to load, text falls back to the system font.
  const [fontsLoaded, fontError] = useFonts({ [FONT_FILES.display]: AmaticSC_700Bold, [FONT_FILES.pixel]: PixelifySans_600SemiBold });
  const ready = useSession((s) => s.ready);
  const userId = useSession((s) => s.userId);
  const pendingInvite = useSession((s) => s.pendingInviteToken);
  const status = useData((s) => s.status);
  const error = useData((s) => s.error);
  const onboarded = useData((s) => !!s.profile?.onboardingCompletedAt);
  const lockHydrated = useLock((s) => s.hydrated);
  const discreet = usePrefs((s) => s.discreet);
  const online = usePwa((s) => s.online);
  const offline = useData((s) => s.offline);
  const tapped = useLastNotificationRoute();
  const handledTap = useRef<string | null>(null);

  useEffect(() => useSession.getState().init(), []);
  useEffect(() => {
    configureNotifications().catch(() => {});
  }, []);

  useEffect(() => {
    if (userId) useData.getState().load(userId);
    else useData.getState().clear();
  }, [userId]);

  useEffect(() => applyWebDiscreet(discreet), [discreet]);

  // Back online (web): swap the saved snapshot for fresh data and send queued logs.
  useEffect(() => {
    if (online && useData.getState().offline) useData.getState().refresh();
  }, [online]);

  // While showing the saved snapshot, keep checking (native has no "online" event).
  useEffect(() => {
    if (!offline) return;
    const t = setInterval(() => useData.getState().refresh(), 30_000);
    return () => clearInterval(t);
  }, [offline]);

  // App lock + offline outbox on foreground/background.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      // 'inactive' fires before iOS snapshots the app for the switcher.
      useLock.getState().setObscured(state !== 'active');
      if (state === 'active') {
        useLock.getState().onForeground();
        const uid = useSession.getState().userId;
        if (uid) flushOutbox(uid).catch(() => {});
        if (useData.getState().offline) useData.getState().refresh();
      } else if (state === 'background') {
        useLock.getState().onBackground();
      }
    });
    return () => sub.remove();
  }, []);

  const signedIn = !!userId;
  const fontsReady = fontsLoaded || !!fontError;
  const booting = !fontsReady || !ready || !lockHydrated || (signedIn && (status === 'idle' || status === 'loading'));

  useEffect(() => {
    if (!booting) SplashScreen.hideAsync().catch(() => {});
  }, [booting]);

  // Resume a partner invite opened before signing in.
  useEffect(() => {
    if (!booting && signedIn && pendingInvite) {
      router.replace({ pathname: '/partner/accept', params: { token: pendingInvite } });
    }
  }, [booting, signedIn, pendingInvite]);

  // Web: re-open the screen the page was loaded at (e.g. the SOS home-screen shortcut).
  useEffect(() => {
    if (booting) return;
    const path = takeInitialWebPath();
    if (path && signedIn && onboarded) router.push(path as never);
  }, [booting, signedIn, onboarded]);

  // Tapping a reminder opens its screen once. Only allow-listed routes are honoured.
  useEffect(() => {
    if (!tapped || booting || !signedIn || !onboarded || handledTap.current === tapped.id) return;
    handledTap.current = tapped.id;
    router.push(tapped.url as never);
  }, [tapped, booting, signedIn, onboarded]);

  return (
    <SafeAreaProvider>
      <ThemeProvider value={navTheme}>
        <StatusBar style="light" />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
          <Stack.Protected guard={signedIn && onboarded}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="sos" options={{ presentation: 'fullScreenModal', animation: 'fade', gestureEnabled: false }} />
            <Stack.Screen name="log-urge" options={{ presentation: 'modal' }} />
            <Stack.Screen name="slip" options={{ presentation: 'modal' }} />
            <Stack.Screen name="plan-editor" options={{ presentation: 'modal' }} />
            <Stack.Screen name="friction" />
            <Stack.Screen name="learn" />
            <Stack.Screen name="game" options={{ presentation: 'modal' }} />
            <Stack.Screen name="account" />
            <Stack.Screen name="partner/index" />
          </Stack.Protected>
          <Stack.Protected guard={signedIn && !onboarded}>
            <Stack.Screen name="onboarding" />
          </Stack.Protected>
          <Stack.Protected guard={!signedIn}>
            <Stack.Screen name="(auth)" />
          </Stack.Protected>
          <Stack.Protected guard={signedIn}>
            <Stack.Screen name="partner/supporting" />
          </Stack.Protected>
          <Stack.Screen name="partner/accept" />
        </Stack>

        {!isSupabaseConfigured ? (
          <Overlay>
            <Screen>
              <T v="title">Backend not configured</T>
              <T v="dim">
                Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY in .env, then restart the dev server. See README → Setup.
              </T>
            </Screen>
          </Overlay>
        ) : booting ? (
          <Overlay>
            <Loading />
          </Overlay>
        ) : signedIn && status === 'error' ? (
          <Overlay>
            <Screen>
              <T v="title">Couldn’t load your data</T>
              <T v="dim">{error}</T>
              <Button label="Try again" onPress={() => userId && useData.getState().load(userId)} />
              <Button kind="ghost" label="Sign out" onPress={() => useSession.getState().signOut()} />
            </Screen>
          </Overlay>
        ) : null}

        <UpdateBanner />
        <LockOverlay />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

function Overlay({ children }: { children: React.ReactNode }) {
  return <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg, zIndex: Platform.OS === 'web' ? 10 : undefined }]}>{children}</View>;
}
