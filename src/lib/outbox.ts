/**
 * Offline outbox for urge logs and slips. SOS must work in a basement with no
 * signal: we save locally, show it immediately, and replay later. Rows carry a
 * client_id (UNIQUE in SQL) so a replay after a lost response is idempotent.
 * Free text is already encrypted before it reaches the outbox.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

import { insertSlipRow, insertUrgeRow } from '@/services/api';
import { ApiError, isNetworkError } from './supabase';

export type OutboxKind = 'urge' | 'slip';
export interface OutboxItem {
  id: string;
  kind: OutboxKind;
  row: Record<string, unknown>;
  attempts: number;
  createdAt: string;
}

const key = (userId: string) => `renwire.outbox.${userId}`;
let flushing: Promise<void> | null = null;

export async function readOutbox(userId: string): Promise<OutboxItem[]> {
  try {
    return JSON.parse((await AsyncStorage.getItem(key(userId))) ?? '[]');
  } catch {
    return [];
  }
}

async function write(userId: string, items: OutboxItem[]) {
  await AsyncStorage.setItem(key(userId), JSON.stringify(items));
}

export async function enqueue(userId: string, item: Omit<OutboxItem, 'attempts' | 'createdAt'>) {
  const items = await readOutbox(userId);
  if (!items.some((i) => i.id === item.id)) items.push({ ...item, attempts: 0, createdAt: new Date().toISOString() });
  await write(userId, items);
}

/** Returns ids that were successfully delivered (or were already on the server). */
export function flushOutbox(userId: string): Promise<void> {
  if (flushing) return flushing;
  flushing = (async () => {
    const items = await readOutbox(userId);
    const remaining: OutboxItem[] = [];
    // urges first: slips may reference them via urge_log_id
    const ordered = [...items].sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'urge' ? -1 : 1));
    for (const item of ordered) {
      try {
        if (item.kind === 'urge') await insertUrgeRow(item.row);
        else await insertSlipRow(item.row);
      } catch (e) {
        if (e instanceof ApiError && e.code === '23505') continue; // already delivered earlier
        if (isNetworkError(e) || item.attempts < 5) {
          remaining.push({ ...item, attempts: item.attempts + (isNetworkError(e) ? 0 : 1) });
        }
        // else: permanently invalid (e.g. habit deleted) → drop after 5 tries
      }
    }
    await write(userId, remaining);
  })().finally(() => {
    flushing = null;
  });
  return flushing;
}

export async function clearOutbox(userId: string) {
  await AsyncStorage.removeItem(key(userId));
}
