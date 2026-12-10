/**
 * Local notifications for high-risk windows + push token registration.
 * Copy is ALWAYS neutral (see domain/reminders.ts) — lock screens are public.
 * Web: browsers can't schedule local notifications reliably, so we no-op there
 * and the Plan screen says so.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { AndroidImportance, AndroidNotificationVisibility } from 'expo-notifications';
import { Platform } from 'react-native';

import { LEAD_MINUTES, neutralReminderBody, reminderSlots } from '@/domain/reminders';
import type { Plan } from '@/lib/types';

export const notificationsSupported = Platform.OS !== 'web';
const CHANNEL_ID = 'reminders';
const INDEX_KEY = 'renwire.scheduledReminders'; // planId -> notification ids

export function appDisplayName(discreet: boolean) {
  return discreet ? 'Daily' : 'ReNWire';
}

export async function configureNotifications() {
  if (!notificationsSupported) return;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: 'Reminders',
      importance: AndroidImportance.DEFAULT,
      lockscreenVisibility: AndroidNotificationVisibility.PRIVATE,
    });
  }
}

export async function ensurePermission(): Promise<boolean> {
  if (!notificationsSupported) return false;
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  const req = await Notifications.requestPermissionsAsync();
  return req.granted;
}

async function readIndex(): Promise<Record<string, string[]>> {
  try {
    return JSON.parse((await AsyncStorage.getItem(INDEX_KEY)) ?? '{}');
  } catch {
    return {};
  }
}

async function writeIndex(index: Record<string, string[]>) {
  await AsyncStorage.setItem(INDEX_KEY, JSON.stringify(index));
}

export async function cancelPlanReminders(planId: string) {
  if (!notificationsSupported) return;
  const index = await readIndex();
  await Promise.all((index[planId] ?? []).map((id) => Notifications.cancelScheduledNotificationAsync(id).catch(() => {})));
  delete index[planId];
  await writeIndex(index);
}

/** Headroom under iOS's 64-notification cap. */
export const MAX_SCHEDULED = 60;

/** Returns how many weekly reminders were scheduled (may be fewer than risk days if the cap is hit). */
export async function schedulePlanReminders(plan: Plan, discreet: boolean, lead = LEAD_MINUTES): Promise<number> {
  if (!notificationsSupported) return 0;
  await cancelPlanReminders(plan.id);
  if (!plan.active || !plan.notify || !plan.riskWindowStart || plan.riskDays.length === 0) return 0;

  // iOS keeps at most 64 pending local notifications and silently drops the rest.
  const index0 = await readIndex();
  const used = Object.values(index0).reduce((n, ids) => n + ids.length, 0);
  const slots = reminderSlots(plan.riskWindowStart, plan.riskDays, lead).slice(0, Math.max(0, MAX_SCHEDULED - used));
  const ids: string[] = [];
  for (const [i, slot] of slots.entries()) {
    ids.push(
      await Notifications.scheduleNotificationAsync({
        content: {
          title: appDisplayName(discreet),
          body: neutralReminderBody(i + plan.timesUsed),
          // Only a route — never plan text — travels in the payload.
          data: { url: '/(tabs)/plan' },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
          weekday: slot.weekday,
          hour: slot.hour,
          minute: slot.minute,
          channelId: CHANNEL_ID,
        },
      }),
    );
  }
  const index = await readIndex();
  index[plan.id] = ids;
  await writeIndex(index);
  return ids.length;
}

/** Rebuild all reminders from server state (other devices may have edited plans). */
export async function resyncReminders(plans: Plan[], discreet: boolean, lead = LEAD_MINUTES) {
  if (!notificationsSupported) return;
  const perm = await Notifications.getPermissionsAsync();
  const index = await readIndex();
  const known = new Set(plans.map((p) => p.id));
  for (const planId of Object.keys(index)) if (!known.has(planId)) await cancelPlanReminders(planId);
  if (!perm.granted) return;
  for (const p of plans) await schedulePlanReminders(p, discreet, lead);
}

export async function cancelAllReminders() {
  if (!notificationsSupported) return;
  await Notifications.cancelAllScheduledNotificationsAsync();
  await AsyncStorage.removeItem(INDEX_KEY);
}

/** Expo push token for partner SOS pushes. Needs an EAS projectId; returns null otherwise. */
export async function getPushToken(): Promise<string | null> {
  if (!notificationsSupported) return null;
  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) return null;
  const perm = await Notifications.getPermissionsAsync();
  if (!perm.granted) return null;
  try {
    return (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  } catch {
    return null;
  }
}

/** Routes a notification may open. Anything else in the payload is ignored. */
const NOTIFICATION_ROUTES = new Set(['/(tabs)/plan', '/partner/supporting']);

/**
 * The internal route from the last tapped notification, with its id so callers can
 * handle each tap once. Always null on web, where the native API doesn't exist.
 */
export const useLastNotificationRoute: () => { id: string; url: string } | null = notificationsSupported
  ? function useNativeLastNotificationRoute() {
      const res = Notifications.useLastNotificationResponse();
      const url = res?.notification.request.content.data?.url;
      if (!res || typeof url !== 'string' || !NOTIFICATION_ROUTES.has(url)) return null;
      return { id: res.notification.request.identifier, url };
    }
  : () => null;
