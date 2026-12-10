// POST /functions/v1/sos-ping
// Records an SOS ping for each active partner (via the rate-limited RPC, as the
// caller) and sends them a neutral push notification. Never includes habit details.
import { adminClient, json, preflight, requireUser, userClient } from '../_shared/http.ts';

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const EXPO_ACCESS_TOKEN = Deno.env.get('EXPO_ACCESS_TOKEN'); // optional: Expo "enhanced push security"

// Deliberately vague: shows on a lock screen that other people may see.
const TITLE = 'Check-in';
const BODY = 'Someone you support could use a quick message right now.';

type Ticket = { status: 'ok' | 'error'; details?: { error?: string } };

Deno.serve(async (req) => {
  const early = preflight(req);
  if (early) return early;

  const user = await requireUser(req);
  if (!user) return json(req, 401, { error: 'unauthorized' });

  // 1) Insert pings as the user. The RPC enforces auth, rate limit and allow_sos.
  const { data: pinged, error } = await userClient(req).rpc('send_sos_ping');
  if (error) {
    if (error.code === '54000') return json(req, 429, { error: 'rate_limited' });
    console.error('send_sos_ping failed', error.code);
    return json(req, 500, { error: 'ping_failed' });
  }
  if (!pinged) return json(req, 200, { pinged: 0, pushed: 0 });

  // 2) Push to partners. Failures here must not fail the request: the ping is recorded
  //    and partners also see it in-app.
  let pushed = 0;
  try {
    const admin = adminClient();
    const { data: partners } = await admin
      .from('partnerships')
      .select('partner_id')
      .eq('user_id', user.id)
      .eq('status', 'active')
      .eq('allow_sos', true);
    const partnerIds = (partners ?? []).map((p) => p.partner_id).filter(Boolean);
    if (partnerIds.length) {
      const { data: tokens } = await admin
        .from('push_tokens')
        .select('user_id, token')
        .in('user_id', partnerIds)
        .in('platform', ['ios', 'android']);
      const list = (tokens ?? []).filter((t) => /^Expo(nent)?PushToken\[.+\]$/.test(t.token)).slice(0, 100);
      if (list.length) {
        const res = await fetch(EXPO_PUSH_URL, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            ...(EXPO_ACCESS_TOKEN ? { Authorization: `Bearer ${EXPO_ACCESS_TOKEN}` } : {}),
          },
          body: JSON.stringify(
            list.map((t) => ({
              to: t.token,
              title: TITLE,
              body: BODY,
              sound: 'default',
              priority: 'high',
              channelId: 'reminders',
              data: { url: '/partner/supporting' },
            })),
          ),
        });
        const out = (await res.json().catch(() => null)) as { data?: Ticket[] } | null;
        const tickets = out?.data ?? [];
        pushed = tickets.filter((t) => t.status === 'ok').length;
        // Drop tokens Expo says are dead.
        const dead = list.filter((_, i) => tickets[i]?.details?.error === 'DeviceNotRegistered');
        for (const d of dead) await admin.from('push_tokens').delete().eq('user_id', d.user_id).eq('token', d.token);
      }
    }
  } catch (e) {
    console.error('push send failed', e instanceof Error ? e.name : 'unknown');
  }

  return json(req, 200, { pinged, pushed });
});
