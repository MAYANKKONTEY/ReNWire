/**
 * Data access. The ONLY place that talks to Supabase tables/RPCs. Encrypts
 * user-written text on the way out and decrypts it on the way in, so the rest of
 * the app only ever handles plaintext domain objects.
 */
import { localDay, type Day } from '@/domain/dates';
import { HABITS, type HabitKey } from '@/domain/habits';
import { dec, enc } from '@/lib/keyStore';
import { cacheHas, cacheRead, cacheWrite } from '@/lib/offlineCache';
import { isNetworkError, must, supabase } from '@/lib/supabase';
import type {
  FrictionItem,
  Habit,
  MyPartner,
  Plan,
  Profile,
  Slip,
  SupportedPerson,
  UrgeLog,
} from '@/lib/types';

type Row = Record<string, any>;

/** Options every cached query must apply: `.retry(o.retry).abortSignal(o.signal)`. */
interface ReadOpts {
  retry: boolean;
  signal: AbortSignal;
}
/** With a saved copy, wait at most this long for the network (bad signal) before using it. */
const CACHED_READ_TIMEOUT_MS = 8000;

/**
 * Runs a read and remembers its raw rows; on a network failure, returns the last
 * rows instead (see lib/offlineCache). Other errors still throw.
 *
 * supabase-js retries failed GETs with 1s/2s/4s backoff, which would make an
 * offline start take ~30 s. When a saved copy exists we try once (with a timeout)
 * and fall back to it; the app refreshes when it's back online. With no copy,
 * the normal retries apply.
 */
let bypassCache = 0;
async function cachedRead<T>(name: string, run: (o: ReadOpts) => Promise<T>): Promise<T> {
  const ctrl = new AbortController();
  if (bypassCache > 0) return run({ retry: true, signal: ctrl.signal });
  const fallback = await cacheHas(name);
  let timedOut = false;
  const timer = fallback
    ? setTimeout(() => {
        timedOut = true;
        ctrl.abort();
      }, CACHED_READ_TIMEOUT_MS)
    : null;
  try {
    const value = await run({ retry: !fallback, signal: ctrl.signal });
    void cacheWrite(name, value);
    return value;
  } catch (e) {
    if (timedOut || isNetworkError(e)) {
      const cached = await cacheRead<T>(name);
      if (cached !== null) return cached;
    }
    throw e;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

const num = (v: unknown) => (v == null ? null : Number(v));
const hhmm = (t: string | null) => (t ? t.slice(0, 5) : null);

// ---------------------------------------------------------------------------
// Mappers
// ---------------------------------------------------------------------------
export const mapProfile = (r: Row): Profile => ({
  id: r.id,
  displayName: r.display_name,
  timezone: r.timezone,
  whyNote: dec(r.why_note_enc),
  discreetMode: r.discreet_mode,
  currency: r.currency,
  medicalAckAt: r.medical_ack_at,
  onboardingCompletedAt: r.onboarding_completed_at,
  keyCheckEnc: r.key_check_enc,
});

const mapHabit = (r: Row, triggers: string[]): Habit => ({
  id: r.id,
  key: r.habit_key,
  customLabel: r.habit_key === 'custom' ? dec(r.custom_label_enc) : null,
  substances: r.substances ?? [],
  frequencyPerDay: Number(r.frequency_per_day),
  dailyUse: r.daily_use,
  years: Number(r.years),
  harm: r.harm,
  readiness: r.readiness,
  mode: r.mode,
  quitMode: r.quit_mode,
  priorityScore: num(r.priority_score),
  priorityRank: r.priority_rank,
  priorityOverridden: r.priority_overridden,
  trackingStartedAt: r.tracking_started_at,
  primaryStartedAt: r.primary_started_at,
  costPerUnit: num(r.cost_per_unit),
  minutesPerUnit: num(r.minutes_per_unit),
  triggers,
});

const mapUrge = (r: Row): UrgeLog => ({
  id: r.id,
  habitId: r.habit_id,
  occurredAt: r.occurred_at,
  location: r.location,
  mood: r.mood,
  activity: r.activity,
  intensity: r.intensity,
  actedOn: r.acted_on,
  source: r.source,
  sosDurationSeconds: r.sos_duration_seconds,
  intensitySeries: r.intensity_series,
  note: dec(r.note_enc),
});

const mapSlip = (r: Row): Slip => ({
  id: r.id,
  habitId: r.habit_id,
  occurredAt: r.occurred_at,
  localDay: r.local_day,
  urgeLogId: r.urge_log_id,
  location: r.location,
  mood: r.mood,
  activity: r.activity,
  note: dec(r.note_enc),
  planUpdated: r.plan_updated,
});

const mapPlan = (r: Row): Plan => ({
  id: r.id,
  habitId: r.habit_id,
  triggerKind: r.trigger_kind,
  triggerText: dec(r.trigger_text_enc) ?? '',
  actionText: dec(r.action_text_enc) ?? '',
  replacementKey: r.replacement_key,
  riskWindowStart: hhmm(r.risk_window_start),
  riskDays: r.risk_days ?? [],
  notify: r.notify,
  active: r.active,
  timesUsed: r.times_used,
});

const mapFriction = (r: Row): FrictionItem => ({
  id: r.id,
  habitId: r.habit_id,
  itemKey: r.item_key,
  customLabel: dec(r.custom_label_enc),
  completedAt: r.completed_at,
});

// ---------------------------------------------------------------------------
// Profile
// ---------------------------------------------------------------------------
export async function getProfile(userId: string): Promise<Profile | null> {
  const data = await cachedRead(
    'profile',
    async (o) => must(await supabase.from('profiles').select('*').eq('id', userId).abortSignal(o.signal).retry(o.retry).maybeSingle()) as Row | null,
  );
  return data ? mapProfile(data) : null;
}

/** Fallback if the auth trigger hasn't created the row (e.g. trigger not installed). */
export async function ensureProfile(userId: string, timezone: string): Promise<Profile> {
  const existing = await getProfile(userId);
  if (existing) return existing;
  must(await supabase.from('profiles').upsert({ id: userId, timezone }, { onConflict: 'id', ignoreDuplicates: true }));
  const created = await getProfile(userId);
  if (!created) throw new Error('Could not create your profile.');
  return created;
}

export interface ProfilePatch {
  displayName?: string | null;
  timezone?: string;
  whyNote?: string | null;
  discreetMode?: boolean;
  currency?: string;
  medicalAckAt?: string | null;
  onboardingCompletedAt?: string | null;
}

export async function updateProfile(userId: string, patch: ProfilePatch): Promise<Profile> {
  const row: Row = {};
  if ('displayName' in patch) row.display_name = patch.displayName?.trim() || null;
  if (patch.timezone) row.timezone = patch.timezone;
  if ('whyNote' in patch) row.why_note_enc = patch.whyNote?.trim() ? enc(patch.whyNote.trim()) : null;
  if (patch.discreetMode !== undefined) row.discreet_mode = patch.discreetMode;
  if (patch.currency) row.currency = patch.currency.toUpperCase();
  if ('medicalAckAt' in patch) row.medical_ack_at = patch.medicalAckAt;
  if ('onboardingCompletedAt' in patch) row.onboarding_completed_at = patch.onboardingCompletedAt;
  const data = must(await supabase.from('profiles').update(row).eq('id', userId).select('*').single()) as Row;
  return mapProfile(data);
}

/** Sets key_check_enc only if unset. Returns the value now stored (ours or another device's). */
export async function claimKeyCheck(userId: string, keyCheckEnc: string): Promise<string> {
  must(await supabase.from('profiles').update({ key_check_enc: keyCheckEnc }).eq('id', userId).is('key_check_enc', null));
  const row = must(await supabase.from('profiles').select('key_check_enc').eq('id', userId).single()) as Row;
  return row.key_check_enc;
}

// ---------------------------------------------------------------------------
// Habits
// ---------------------------------------------------------------------------
export async function listHabits(): Promise<Habit[]> {
  const { habitRows, linkRows } = await cachedRead('habits', async (o) => {
    const [habits, links] = await Promise.all([
      supabase.from('user_habits').select('*').order('priority_rank', { ascending: true, nullsFirst: false }).retry(o.retry).abortSignal(o.signal),
      supabase.from('habit_links').select('source_habit_id,target_habit_id').retry(o.retry).abortSignal(o.signal),
    ]);
    return { habitRows: must(habits) as Row[], linkRows: must(links) as Row[] };
  });
  return habitRows.map((r) =>
    mapHabit(
      r,
      linkRows.filter((l) => l.source_habit_id === r.id).map((l) => l.target_habit_id),
    ),
  );
}

export interface NewHabit {
  clientKey: string; // draft key, used to resolve links
  key: HabitKey;
  customLabel: string | null;
  substances: string[];
  frequencyPerDay: number;
  dailyUse: boolean;
  years: number;
  harm: number;
  readiness: number;
  quitMode: 'cold_turkey' | 'taper_with_doctor';
  priorityScore: number;
  priorityRank: number;
  costPerUnit: number | null;
  minutesPerUnit: number | null;
  triggers: string[]; // clientKeys
}

/**
 * Creates habits, links and default friction checklists, then sets the primary.
 * Not a single DB transaction (PostgREST), but each step is idempotent enough to
 * retry: a failure mid-way leaves rows the onboarding screen can resume from.
 */
export async function createHabits(userId: string, habits: NewHabit[], primaryClientKey: string, overridden: boolean) {
  const rows = habits.map((h) => ({
    user_id: userId,
    habit_key: h.key,
    custom_label_enc: h.key === 'custom' ? enc(h.customLabel?.trim() || 'Custom habit') : null,
    substances: h.key === 'drugs' ? h.substances : [],
    frequency_per_day: h.frequencyPerDay,
    daily_use: h.dailyUse,
    years: h.years,
    harm: h.harm,
    readiness: h.readiness,
    quit_mode: h.quitMode,
    priority_score: h.priorityScore,
    priority_rank: h.priorityRank,
    cost_per_unit: h.costPerUnit,
    minutes_per_unit: h.minutesPerUnit,
  }));
  const inserted = must(await supabase.from('user_habits').insert(rows).select('id,habit_key')) as Row[];
  // Insert order is preserved by PostgREST for a bulk insert with RETURNING.
  const idByClient = new Map(habits.map((h, i) => [h.clientKey, inserted[i].id as string]));

  const links = habits.flatMap((h) =>
    h.triggers
      .filter((t) => t !== h.clientKey && idByClient.has(t))
      .map((t) => ({ user_id: userId, source_habit_id: idByClient.get(h.clientKey), target_habit_id: idByClient.get(t) })),
  );
  if (links.length) must(await supabase.from('habit_links').insert(links));

  const friction = habits.flatMap((h) =>
    HABITS[h.key].friction.map((f) => ({ user_id: userId, habit_id: idByClient.get(h.clientKey), item_key: f.key })),
  );
  if (friction.length) must(await supabase.from('friction_items').insert(friction));

  const primaryId = idByClient.get(primaryClientKey);
  if (!primaryId) throw new Error('Primary habit missing');
  must(await supabase.rpc('set_primary_habit', { p_habit_id: primaryId, p_overridden: overridden }));
}

/** Used to retry a partially-failed onboarding commit from a clean slate. */
export async function deleteAllHabits(userId: string) {
  must(await supabase.from('user_habits').delete().eq('user_id', userId));
}

export async function setPrimaryHabit(habitId: string, overridden: boolean) {
  must(await supabase.rpc('set_primary_habit', { p_habit_id: habitId, p_overridden: overridden }));
}

export async function updateHabit(
  habitId: string,
  patch: Partial<Pick<Habit, 'costPerUnit' | 'minutesPerUnit' | 'mode' | 'quitMode'>>,
) {
  const row: Row = {};
  if ('costPerUnit' in patch) row.cost_per_unit = patch.costPerUnit;
  if ('minutesPerUnit' in patch) row.minutes_per_unit = patch.minutesPerUnit;
  if (patch.mode) row.mode = patch.mode;
  if (patch.quitMode) row.quit_mode = patch.quitMode;
  must(await supabase.from('user_habits').update(row).eq('id', habitId));
}

// ---------------------------------------------------------------------------
// Urges & slips
// ---------------------------------------------------------------------------
export async function listUrges(sinceIso: string): Promise<UrgeLog[]> {
  const data = await cachedRead(
    'urges',
    async (o) =>
      must(
        await supabase.from('urge_logs').select('*').gte('occurred_at', sinceIso).order('occurred_at', { ascending: false }).limit(2000).retry(o.retry).abortSignal(o.signal),
      ) as Row[],
  );
  return data.filter((r) => r.occurred_at >= sinceIso).map(mapUrge);
}

export interface UrgeInsert {
  clientId: string;
  habitId: string;
  occurredAt: string;
  location: string | null;
  mood: string | null;
  activity: string | null;
  intensity: number;
  actedOn: boolean;
  source: 'manual' | 'sos';
  sosDurationSeconds?: number | null;
  intensitySeries?: number[] | null;
  /** already encrypted */
  noteEnc?: string | null;
}

export function urgeRow(u: UrgeInsert, userId: string): Row {
  return {
    id: u.clientId,
    client_id: u.clientId,
    user_id: userId,
    habit_id: u.habitId,
    occurred_at: u.occurredAt,
    location: u.location,
    mood: u.mood,
    activity: u.activity,
    intensity: u.intensity,
    acted_on: u.actedOn,
    source: u.source,
    sos_duration_seconds: u.sosDurationSeconds ?? null,
    intensity_series: u.intensitySeries ?? null,
    note_enc: u.noteEnc ?? null,
  };
}

export async function insertUrgeRow(row: Row) {
  must(await supabase.from('urge_logs').insert(row));
}

export async function listSlips(sinceDay: Day): Promise<Slip[]> {
  const data = await cachedRead(
    'slips',
    async (o) =>
      must(
        await supabase.from('slips').select('*').gte('local_day', sinceDay).order('occurred_at', { ascending: false }).limit(2000).retry(o.retry).abortSignal(o.signal),
      ) as Row[],
  );
  return data.filter((r) => r.local_day >= sinceDay).map(mapSlip);
}

export interface SlipInsert {
  clientId: string;
  habitId: string;
  occurredAt: string;
  urgeLogId: string | null;
  location: string | null;
  mood: string | null;
  activity: string | null;
  noteEnc: string | null;
  planUpdated: boolean;
}

export function slipRow(s: SlipInsert, userId: string): Row {
  return {
    id: s.clientId,
    client_id: s.clientId,
    user_id: userId,
    habit_id: s.habitId,
    occurred_at: s.occurredAt,
    urge_log_id: s.urgeLogId,
    location: s.location,
    mood: s.mood,
    activity: s.activity,
    note_enc: s.noteEnc,
    plan_updated: s.planUpdated,
  };
}

/** local_day is computed server-side by a BEFORE trigger from the profile timezone. */
export async function insertSlipRow(row: Row) {
  must(await supabase.from('slips').insert(row));
}

/** Optimistic local copy for UI before the server computes local_day. */
export function optimisticSlip(s: SlipInsert, tz: string, note: string | null): Slip {
  return {
    id: s.clientId,
    habitId: s.habitId,
    occurredAt: s.occurredAt,
    localDay: localDay(s.occurredAt, tz),
    urgeLogId: s.urgeLogId,
    location: s.location as Slip['location'],
    mood: s.mood as Slip['mood'],
    activity: s.activity as Slip['activity'],
    note,
    planUpdated: s.planUpdated,
    pending: true,
  };
}

// ---------------------------------------------------------------------------
// If-then plans
// ---------------------------------------------------------------------------
export async function listPlans(): Promise<Plan[]> {
  const data = await cachedRead('plans', async (o) => must(await supabase.from('if_then_plans').select('*').order('created_at').retry(o.retry).abortSignal(o.signal)) as Row[]);
  return data.map(mapPlan);
}

export type PlanInput = Omit<Plan, 'id' | 'timesUsed'> & { id?: string };

export async function savePlan(userId: string, p: PlanInput): Promise<Plan> {
  const row: Row = {
    user_id: userId,
    habit_id: p.habitId,
    trigger_kind: p.triggerKind,
    trigger_text_enc: enc(p.triggerText.trim()),
    action_text_enc: enc(p.actionText.trim()),
    replacement_key: p.replacementKey,
    risk_window_start: p.riskWindowStart,
    risk_days: p.riskDays,
    notify: p.notify,
    active: p.active,
  };
  const q = p.id
    ? supabase.from('if_then_plans').update(row).eq('id', p.id).select('*').single()
    : supabase.from('if_then_plans').insert(row).select('*').single();
  return mapPlan(must(await q) as Row);
}

export async function deletePlan(id: string) {
  must(await supabase.from('if_then_plans').delete().eq('id', id));
}

export async function bumpPlanUse(plan: Plan) {
  must(await supabase.from('if_then_plans').update({ times_used: plan.timesUsed + 1 }).eq('id', plan.id));
}

// ---------------------------------------------------------------------------
// Friction
// ---------------------------------------------------------------------------
export async function listFriction(): Promise<FrictionItem[]> {
  const data = await cachedRead('friction', async (o) => must(await supabase.from('friction_items').select('*').order('created_at').retry(o.retry).abortSignal(o.signal)) as Row[]);
  return data.map(mapFriction);
}

export async function setFrictionDone(id: string, done: boolean) {
  must(await supabase.from('friction_items').update({ completed_at: done ? new Date().toISOString() : null }).eq('id', id));
}

export async function addCustomFriction(userId: string, habitId: string, label: string, clientKey: string): Promise<FrictionItem> {
  const data = must(
    await supabase
      .from('friction_items')
      .insert({ user_id: userId, habit_id: habitId, item_key: `custom:${clientKey}`, custom_label_enc: enc(label.trim()) })
      .select('*')
      .single(),
  ) as Row;
  return mapFriction(data);
}

export async function deleteFriction(id: string) {
  must(await supabase.from('friction_items').delete().eq('id', id));
}

// ---------------------------------------------------------------------------
// Partners
// ---------------------------------------------------------------------------
export async function createPartnerInvite(): Promise<{ partnershipId: string; token: string; expiresAt: string }> {
  const rows = must(await supabase.rpc('create_partner_invite')) as Row[];
  const r = rows[0];
  return { partnershipId: r.partnership_id, token: r.token, expiresAt: r.expires_at };
}

export async function previewInvite(token: string): Promise<{ inviterName: string; isValid: boolean } | null> {
  const rows = must(await supabase.rpc('preview_partner_invite', { p_token: token })) as Row[];
  return rows[0] ? { inviterName: rows[0].inviter_name, isValid: rows[0].is_valid } : null;
}

export async function acceptInvite(token: string): Promise<string> {
  return must(await supabase.rpc('accept_partner_invite', { p_token: token })) as string;
}

export async function revokePartnership(id: string) {
  must(await supabase.rpc('revoke_partnership', { p_partnership_id: id }));
}

export async function listMyPartners(): Promise<MyPartner[]> {
  return (must(await supabase.rpc('list_my_partners')) as Row[]).map((r) => ({
    partnershipId: r.partnership_id,
    status: r.status,
    partnerName: r.partner_name,
    shareHabitDetails: r.share_habit_details,
    allowSos: r.allow_sos,
    createdAt: r.created_at,
    acceptedAt: r.accepted_at,
    inviteExpiresAt: r.invite_expires_at,
  }));
}

export async function updatePartnerFlags(id: string, flags: { shareHabitDetails?: boolean; allowSos?: boolean }) {
  const row: Row = {};
  if (flags.shareHabitDetails !== undefined) row.share_habit_details = flags.shareHabitDetails;
  if (flags.allowSos !== undefined) row.allow_sos = flags.allowSos;
  must(await supabase.from('partnerships').update(row).eq('id', id));
}

export async function getSupportedPeople(): Promise<SupportedPerson[]> {
  return (must(await supabase.rpc('get_supported_people')) as Row[]).map((r) => ({
    partnershipId: r.partnership_id,
    displayName: r.display_name,
    recoveryScore: num(r.recovery_score),
    daysTracked: r.days_tracked,
    habitKey: r.habit_key,
    lastSosAt: r.last_sos_at,
    openSosCount: r.open_sos_count ?? 0,
  }));
}

export async function ackSos(partnershipId: string) {
  must(await supabase.rpc('ack_sos_ping', { p_partnership_id: partnershipId }));
}

/**
 * Pings partners. Goes through the `sos-ping` Edge Function so partners also get
 * a push notification; falls back to the RPC alone if the function isn't deployed.
 */
export async function sendSosPing(): Promise<number> {
  const { data, error } = await supabase.functions.invoke('sos-ping', { body: {} });
  if (!error && data && typeof data.pinged === 'number') return data.pinged;
  const status = (error as { context?: { status?: number } } | null)?.context?.status;
  if (status === 429) throw new Error('You just sent a few of these. Try again in a few minutes.');
  // Fall back to the RPC only when the function isn't deployed (404). Other failures may
  // have happened after pings were recorded; retrying would ping partners twice.
  if (status === 404) return must(await supabase.rpc('send_sos_ping')) as number;
  throw new Error('Couldn’t reach your partner. Check your connection and try again.');
}

// ---------------------------------------------------------------------------
// Push tokens, export, deletion, encryption reset
// ---------------------------------------------------------------------------
export async function upsertPushToken(userId: string, token: string, platform: 'ios' | 'android' | 'web') {
  must(
    await supabase
      .from('push_tokens')
      .upsert({ user_id: userId, token, platform, updated_at: new Date().toISOString() }, { onConflict: 'user_id,token' }),
  );
}

/** Always reads fresh from the server: an export must never be a stale or partial snapshot. */
export async function exportAllData(userId: string) {
  bypassCache++;
  try {
    const [profile, habits, urges, slips, plans, friction, partners] = await Promise.all([
      getProfile(userId),
      listHabits(),
      listUrges('1970-01-01T00:00:00Z'),
      listSlips('1970-01-01'),
      listPlans(),
      listFriction(),
      listMyPartners(),
    ]);
    return {
      exportedAt: new Date().toISOString(),
      format: 'renwire-export-v1',
      note: 'Text fields are decrypted on this device. Keep this file private.',
      profile: profile && { ...profile, keyCheckEnc: undefined },
      habits,
      urgeLogs: urges,
      slips,
      ifThenPlans: plans,
      frictionChecklist: friction,
      partners,
    };
  } finally {
    bypassCache--;
  }
}

/** Calls the `delete-account` Edge Function (service role deletes the auth user → cascades). */
export async function deleteAccount() {
  const { error } = await supabase.functions.invoke('delete-account', { body: { confirm: true } });
  if (error) throw new Error('Could not delete your account. Check your connection and try again.');
}

/**
 * Lost recovery key: wipe everything encrypted under the old key and start a new one.
 * Structured data (counts, days, moods) is kept.
 */
export async function resetEncryptedData(userId: string, newKeyCheckEnc: string) {
  must(await supabase.from('if_then_plans').delete().eq('user_id', userId));
  must(await supabase.from('urge_logs').update({ note_enc: null }).eq('user_id', userId).not('note_enc', 'is', null));
  must(await supabase.from('slips').update({ note_enc: null }).eq('user_id', userId).not('note_enc', 'is', null));
  must(await supabase.from('friction_items').delete().eq('user_id', userId).like('item_key', 'custom:%'));
  const customs = must(await supabase.from('user_habits').select('id').eq('user_id', userId).eq('habit_key', 'custom')) as Row[];
  for (const c of customs) {
    must(await supabase.from('user_habits').update({ custom_label_enc: enc('Custom habit') }).eq('id', c.id));
  }
  must(await supabase.from('profiles').update({ why_note_enc: null, key_check_enc: newKeyCheckEnc }).eq('id', userId));
}
