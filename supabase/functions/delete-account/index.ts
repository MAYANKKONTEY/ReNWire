// POST /functions/v1/delete-account  body: { "confirm": true }
// Deletes the caller's auth user. Every table references auth.users ON DELETE
// CASCADE, so all rows (habits, logs, plans, partnerships, pings, tokens) go too.
import { adminClient, json, preflight, requireUser } from '../_shared/http.ts';

Deno.serve(async (req) => {
  const early = preflight(req);
  if (early) return early;

  const user = await requireUser(req);
  if (!user) return json(req, 401, { error: 'unauthorized' });

  const body = (await req.json().catch(() => null)) as { confirm?: unknown } | null;
  if (body?.confirm !== true) return json(req, 400, { error: 'confirmation_required' });

  const { error } = await adminClient().auth.admin.deleteUser(user.id);
  if (error) {
    console.error('deleteUser failed', error.status);
    return json(req, 500, { error: 'delete_failed' });
  }
  return json(req, 200, { deleted: true });
});
