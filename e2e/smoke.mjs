// End-to-end smoke test for the web build.
// Serves the exported bundle and drives the real UI through onboarding → urge log →
// SOS → plan → progress → insights → settings → preferences → privacy → partner invite,
// then checks the installable web app: manifest, service worker, and an offline restart
// (app shell from cache, offline notice, SOS, an urge logged offline that syncs later).
// Runs against an in-memory mock of the Supabase REST/Auth API. Fails on any step,
// uncaught page error or Content-Security-Policy violation.
//
//   npm run e2e            (builds with the mock URL, then runs this file)
//
// Needs the `playwright` package and a Chromium (npx playwright install chromium).
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { Buffer } from 'node:buffer';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const DIST = path.resolve(process.argv[2] ?? 'e2e/.dist');
const SHOTS = path.resolve(process.argv[3] ?? 'e2e/.shots');
fs.rmSync(SHOTS, { recursive: true, force: true });
fs.mkdirSync(SHOTS, { recursive: true });
const PORT = 8089;
const API = 'http://127.0.0.1:54321';

// ---------- static SPA server ----------
const types = { '.webmanifest': 'application/manifest+json', '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json', '.ttf': 'font/ttf' };
const server = http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let file = path.join(DIST, p);
  if (!file.startsWith(DIST) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(DIST, 'index.html');
  res.writeHead(200, { 'Content-Type': types[path.extname(file)] ?? 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(PORT, r));

// ---------- in-memory Supabase ----------
const uid = crypto.randomUUID();
const now = () => new Date().toISOString();
const db = { profiles: [], user_habits: [], habit_links: [], urge_logs: [], slips: [], if_then_plans: [], friction_items: [], partnerships: [], push_tokens: [] };
const DEFAULTS = {
  profiles: () => ({ display_name: null, timezone: 'UTC', why_note_enc: null, discreet_mode: false, currency: 'USD', key_check_enc: null, medical_ack_at: null, onboarding_completed_at: null }),
  user_habits: () => ({ custom_label_enc: null, substances: [], mode: 'awareness', quit_mode: 'cold_turkey', priority_overridden: false, tracking_started_at: now(), primary_started_at: null, cost_per_unit: null, minutes_per_unit: null, daily_use: false }),
  urge_logs: () => ({ source: 'manual', sos_duration_seconds: null, intensity_series: [], note_enc: null, location: null, mood: null, activity: null }),
  slips: () => ({ note_enc: null, urge_log_id: null, plan_updated: false }),
  if_then_plans: () => ({ active: true, times_used: 0, notify: false, risk_days: [], risk_window_start: null, replacement_key: null }),
  friction_items: () => ({ completed_at: null, custom_label_enc: null }),
};
const log = [];
const b64u = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = `${b64u({ alg: 'HS256', typ: 'JWT' })}.${b64u({ sub: uid, role: 'authenticated', aud: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600, is_anonymous: true })}.sig`;
const user = { id: uid, aud: 'authenticated', role: 'authenticated', is_anonymous: true, app_metadata: {}, user_metadata: {}, created_at: now() };
const session = () => ({ access_token: jwt, token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'refresh', user });

function parseVal(v) {
  if (v === 'null') return null;
  if (v === 'true') return true;
  if (v === 'false') return false;
  return v;
}
function matches(row, filters) {
  return filters.every(([col, expr]) => {
    let neg = false;
    if (expr.startsWith('not.')) {
      neg = true;
      expr = expr.slice(4);
    }
    const dot = expr.indexOf('.');
    const op = expr.slice(0, dot);
    const raw = expr.slice(dot + 1);
    const v = row[col];
    let ok;
    switch (op) {
      case 'eq': ok = String(v) === raw; break;
      case 'neq': ok = String(v) !== raw; break;
      case 'gte': ok = v != null && String(v) >= raw; break;
      case 'lte': ok = v != null && String(v) <= raw; break;
      case 'gt': ok = v != null && String(v) > raw; break;
      case 'lt': ok = v != null && String(v) < raw; break;
      case 'is': ok = v === parseVal(raw) || (raw === 'null' && v === undefined); break;
      case 'like': ok = v != null && new RegExp('^' + raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*') + '$').test(v); break;
      case 'in': ok = raw.replace(/^\(|\)$/g, '').split(',').map((s) => s.replace(/^"|"$/g, '')).includes(String(v)); break;
      default: throw new Error('op ' + op);
    }
    return neg ? !ok : ok;
  });
}
function rpc(name, args) {
  switch (name) {
    case 'set_primary_habit': {
      for (const h of db.user_habits) if (h.mode === 'primary' && h.id !== args.p_habit_id) h.mode = 'maintenance';
      const h = db.user_habits.find((x) => x.id === args.p_habit_id);
      Object.assign(h, { mode: 'primary', primary_started_at: now(), priority_overridden: !!args.p_overridden });
      return null;
    }
    case 'list_my_partners': return db.partnerships.map((p) => ({ ...p, partner_name: null }));
    case 'get_supported_people': return [];
    case 'send_sos_ping': return 0;
    case 'create_partner_invite': {
      const p = { id: crypto.randomUUID(), user_id: uid, partner_id: null, status: 'pending', share_habit_details: false, allow_sos: true, invite_expires_at: new Date(Date.now() + 72 * 3600e3).toISOString(), created_at: now() };
      db.partnerships.push(p);
      return [{ partnership_id: p.id, token: crypto.randomBytes(32).toString('hex'), expires_at: p.invite_expires_at }];
    }
    default: throw new Error('rpc ' + name);
  }
}

let apiDown = false; // simulates losing the network (the browser is also set offline)
async function handle(route) {
  if (apiDown) return route.abort('internetdisconnected');
  const req = route.request();
  const url = new URL(req.url());
  const method = req.method();
  const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*', 'Access-Control-Expose-Headers': '*', 'Content-Type': 'application/json' };
  const reply = (status, body) => route.fulfill({ status, headers, body: body === undefined ? '' : JSON.stringify(body) });
  if (method === 'OPTIONS') return reply(204);
  const body = req.postData() ? JSON.parse(req.postData()) : null;
  log.push(`${method} ${url.pathname}${url.search}`);
  try {
    if (url.pathname === '/auth/v1/signup' || url.pathname === '/auth/v1/token') {
      if (!db.profiles.length) db.profiles.push({ id: uid, ...DEFAULTS.profiles(), created_at: now(), updated_at: now() });
      return reply(200, session());
    }
    if (url.pathname === '/auth/v1/user') return reply(200, user);
    if (url.pathname === '/auth/v1/logout') return reply(204);
    if (url.pathname.startsWith('/functions/v1/sos-ping')) return reply(200, { pinged: 0, pushed: 0 });
    if (url.pathname.startsWith('/rest/v1/rpc/')) return reply(200, rpc(url.pathname.split('/').pop(), body ?? {}));

    const table = url.pathname.replace('/rest/v1/', '');
    const rows = db[table];
    if (!rows) return reply(404, { message: 'no table ' + table });
    const reserved = new Set(['select', 'order', 'limit', 'on_conflict', 'columns', 'offset']);
    const filters = [...url.searchParams].filter(([k]) => !reserved.has(k));
    const prefer = req.headers()['prefer'] ?? '';
    const accept = req.headers()['accept'] ?? '';
    const single = accept.includes('vnd.pgrst.object');
    const out = (list, status = 200) => {
      if (single) return list.length === 1 ? reply(status, list[0]) : reply(406, { code: 'PGRST116', message: `${list.length} rows` });
      return reply(status, list);
    };
    const wantRep = prefer.includes('return=representation');
    if (method === 'GET') {
      let list = rows.filter((r) => matches(r, filters));
      const order = url.searchParams.get('order');
      if (order) {
        const [col, dir] = order.split('.');
        list = [...list].sort((a, b) => (String(a[col] ?? '\uffff') < String(b[col] ?? '\uffff') ? -1 : 1) * (dir === 'desc' ? -1 : 1));
      }
      return out(list);
    }
    if (method === 'POST') {
      const items = Array.isArray(body) ? body : [body];
      const created = [];
      for (const it of items) {
        const conflict = url.searchParams.get('on_conflict');
        if (conflict) {
          const keys = conflict.split(',');
          const existing = rows.find((r) => keys.every((k) => String(r[k]) === String(it[k])));
          if (existing) {
            if (!prefer.includes('ignore-duplicates')) Object.assign(existing, it);
            continue;
          }
        }
        const row = { id: crypto.randomUUID(), user_id: uid, ...(DEFAULTS[table]?.() ?? {}), created_at: now(), updated_at: now(), ...it };
        if (table === 'slips') row.local_day = String(row.occurred_at ?? now()).slice(0, 10);
        if (table === 'habit_links' || table === 'push_tokens') delete row.id;
        rows.push(row);
        created.push(row);
      }
      return wantRep ? out(created, 201) : reply(201);
    }
    if (method === 'PATCH') {
      const list = rows.filter((r) => matches(r, filters));
      for (const r of list) Object.assign(r, body, { updated_at: now() });
      return wantRep ? out(list) : reply(204);
    }
    if (method === 'DELETE') {
      const keep = rows.filter((r) => !matches(r, filters));
      const removed = rows.length - keep.length;
      rows.length = 0;
      rows.push(...keep);
      return reply(204, undefined, removed);
    }
    return reply(405, { message: method });
  } catch (e) {
    console.log('MOCK ERROR', e.message, method, url.pathname);
    return reply(500, { message: e.message });
  }
}

// ---------- drive the UI ----------
const browser = await chromium.launch();
// E2E_WIDTH / E2E_HEIGHT: rerun at another phone size (e.g. 360×740 for small Android phones).
const context = await browser.newContext({ viewport: { width: Number(process.env.E2E_WIDTH) || 420, height: Number(process.env.E2E_HEIGHT) || 900 }, deviceScaleFactor: 1 });
const page = await context.newPage();
const errors = [];
// Failed requests are expected while the network is down; anything else is a bug.
const offlineNoise = /ERR_INTERNET_DISCONNECTED|Failed to load resource|Failed to fetch|NetworkError/;
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
const consoleAll = [];
page.on('console', (m) => {
  consoleAll.push(`${m.type()}: ${m.text().slice(0, 200)}`);
  if (m.type() !== 'error') return;
  if (apiDown && offlineNoise.test(m.text())) return;
  errors.push('console: ' + m.text().slice(0, 300));
});
page.on('dialog', (d) => d.accept());
page.on('requestfailed', (r) => consoleAll.push(`reqfail: ${r.method()} ${r.url().slice(0, 120)}`));
await context.addInitScript(() => {
  document.addEventListener('securitypolicyviolation', (e) => console.error(`CSP violation: ${e.violatedDirective} ${e.blockedURI}`));
});
// context.route also sees requests that pass through the service worker.
await context.route(`${API}/**`, handle);

let n = 0;
const shot = async (name) => page.screenshot({ path: `${SHOTS}/${String(++n).padStart(2, '0')}-${name}.png`, fullPage: true });
const text = async () => (await page.locator('body').innerText()).replace(/\n+/g, ' | ').slice(0, 700);
const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const click = async (t, opts = {}) => {
  const loc = page.getByText(opts.exact ? new RegExp('(^|\\s)' + esc(t) + '$') : t).filter({ visible: true }).last();
  await loc.waitFor({ timeout: 8000 });
  await loc.click();
  await page.waitForTimeout(opts.wait ?? 400);
};
const step = async (name, fn) => {
  try {
    await fn();
    await page.waitForTimeout(300);
    await shot(name);
    console.log(`OK   ${name} :: ${await text()}`);
  } catch (e) {
    await shot(name + '-FAIL');
    console.log(`FAIL ${name}: ${e.message.split('\n')[0]}\n     page: ${await text()}`);
    console.log(`     storage keys: ${await page.evaluate(() => Object.keys(localStorage).sort().join(', ')).catch(() => '?')}`);
    console.log(`     recent console/requests:\n       ${consoleAll.slice(-12).join('\n       ')}`);
    console.log(`     last API calls: ${log.slice(-6).join(' ; ')}`);
    throw e;
  }
};

let failed = false;
try {
  await step('welcome', async () => {
    await page.goto(`http://127.0.0.1:${PORT}/`);
    await page.getByText('Start privately').waitFor({ timeout: 20000 });
  });
  const btn = (re) => page.getByRole('button', { name: re }).filter({ visible: true }).last();
  const press = async (re, wait = 500) => {
    await btn(re).waitFor({ timeout: 8000 });
    await btn(re).click();
    await page.waitForTimeout(wait);
  };
  const fill = async (label, v) => page.getByLabel(label).filter({ visible: true }).last().fill(v);
  const radio = async (group, n) => page.getByLabel(`${group}: ${n} of`, { exact: false }).filter({ visible: true }).last().click();

  await step('select-habits', async () => {
    await click('Start privately');
    await page.getByText(/Social media$/).waitFor({ timeout: 10000 });
    await click('Social media', { exact: true });
    await click('Smoking / vaping', { exact: true });
    await click('Alcohol', { exact: true });
  });
  await step('details-social', async () => {
    await press(/^Continue|^Next/);
    await click('20+ a day', { exact: true });   // quick-pick chip, no typing
    await radio('Harm', 3);
    await radio('Readiness', 4);
    await page.getByText(/Feeds are built to keep you scrolling/).filter({ visible: true }).waitFor({ timeout: 3000 });
    await page.getByText(/What comes back:/).filter({ visible: true }).first().waitFor({ timeout: 3000 });
  });
  await step('details-smoking', async () => {
    await press(/Next habit/);
    await fill(/type a number per day/, '12');
    await radio('Harm', 5);
    await radio('Readiness', 3);
    await click('+ Add years and cost (optional)', { exact: true });
    await fill(/how many years/, '4');
    await fill(/\(optional\)/, '0.6');
  });
  await step('details-alcohol', async () => {
    await press(/Next habit/);
    await click('2–4 a day', { exact: true });
    await radio('Harm', 4);
    await radio('Readiness', 3);
    await click('Smoking / vaping', { exact: true }); // alcohol triggers smoking
    await page.getByRole('switch').filter({ visible: true }).last().click();   // daily use
  });
  await step('safety-block', async () => {
    await press(/^Continue/, 800);
    await page.getByText(/doctor/i).first().waitFor({ timeout: 5000 });
  });
  await step('why', async () => {
    await page.getByRole('switch').filter({ visible: true }).last().click();
    await press(/^Continue$/, 800);
    await fill(/My reason/, 'Be present for my kids and breathe easier on the stairs.');
    await fill(/Name/, 'Sam');
  });
  await step('priority', async () => {
    await press(/See my plan/, 800);
    await page.getByText(/Start with/).waitFor({ timeout: 5000 });
  });
  await step('today', async () => {
    await press(/Start with/, 2000);
    await page.getByText(/Log an urge/).waitFor({ timeout: 10000 });
  });
  await step('learn', async () => {
    const factCard = page.getByText(/Today’s fact|What comes back ·/).filter({ visible: true }).first();
    await factCard.waitFor({ timeout: 5000 });
    await factCard.scrollIntoViewIfNeeded();
    await shot('today-fact');
    await press(/What it does & what comes back/, 800);
    for (const t of ['Brain & mood', 'Looks & body', 'Communication', 'Relationships', 'Sources', 'How to read the labels']) {
      await page.getByText(t, { exact: false }).filter({ visible: true }).first().waitFor({ timeout: 5000 });
    }
    await page.getByText(/Within 12 hours/).filter({ visible: true }).first().waitFor({ timeout: 3000 });
    await shot('learn-top');
    await press(/^Done$/, 800);
  });
  await step('log-urge', async () => {
    await press(/Log an urge/, 800);
    await radio('Intensity', 7);
    await click('Bedroom', { exact: true });
    await click('Bored', { exact: true });
    await click('On my phone', { exact: true });
    await click('No — I rode it out');
  });
  await step('after-log', async () => {
    await press(/^Save$/, 1200);
  });
  await step('sos', async () => {
    await press(/^Done$/, 800);
    await page.getByText(/Log an urge/).filter({ visible: true }).waitFor({ timeout: 5000 });
    await press(/SOS/, 1000);
    await radio('Current intensity', 8);
    await page.waitForTimeout(1500);
  });
  await step('sos-game', async () => {
    await page.getByText(/What you’re protecting/).filter({ visible: true }).waitFor({ timeout: 3000 });
    await press(/Glow Grid/, 800);
    await press(/^Start$/, 100);
    const glowing = await page.getByLabel(/, glowing$/).evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
    if (glowing.length !== 3) throw new Error('expected 3 glowing tiles, saw ' + glowing.length);
    await page.getByText(/Tap the 3 that glowed/).filter({ visible: true }).waitFor({ timeout: 5000 });
    for (const label of glowing) await page.getByLabel(label.replace(/, glowing$/, ''), { exact: true }).filter({ visible: true }).click();
    await page.getByText(/1 cleared/).filter({ visible: true }).waitFor({ timeout: 5000 });
    await page.getByText(/Remember these 4/).filter({ visible: true }).waitFor({ timeout: 5000 }); // level 2
    await shot('glow-grid');
    await press(/^Close$/, 800);
    await page.getByText(/Urge surfing/i).filter({ visible: true }).first().waitFor({ timeout: 5000 });
  });
  await step('sos-finish', async () => {
    await press(/End session/);
    await press(/The urge passed/, 1200);
  });
  await step('plan-tab', async () => {
    await press(/^Done$/, 800);
    await page.getByRole('tab', { name: /Plan/ }).click();
    await page.waitForTimeout(800);
  });
  await step('plan-editor', async () => {
    await press(/\+ If-then/, 800);
    await fill(/^If…$/, 'it’s after 10pm and I’m in bed with my phone');
    await fill(/then I will…/, 'put my phone on the kitchen counter');
    await page.getByRole('switch').filter({ visible: true }).first().click();
    await click('22', { exact: true });
  });
  await step('plan-saved', async () => {
    await press(/Save plan/, 1200);
  });
  await step('progress-badges', async () => {
    await page.getByRole('tab', { name: /Progress/ }).click();
    await page.getByText(/[1-9]\d* of 10 earned/).filter({ visible: true }).waitFor({ timeout: 5000 });
    await page.getByLabel(/Planner: earned/).filter({ visible: true }).first().waitFor({ timeout: 3000 });
    await page.getByText(/[1-9]\d* of 10 earned/).filter({ visible: true }).scrollIntoViewIfNeeded();
  });
  await step('insights', async () => {
    await page.getByRole('tab', { name: /Insights/ }).click();
    await page.waitForTimeout(800);
    await btn(/What it does ›/).waitFor({ timeout: 3000 });
  });
  await step('settings', async () => {
    await page.getByRole('tab', { name: /Settings/ }).click();
    await page.waitForTimeout(800);
  });
  await step('preferences', async () => {
    await click('Preferences');
    await click('5 min', { exact: true });
    await click('Box 4-4-4-4', { exact: true });
    await page.waitForTimeout(300);
    const prefs = await page.evaluate(() => JSON.parse(localStorage.getItem('renwire.prefs') ?? '{}').state);
    if (prefs?.sosMinutes !== 5 || prefs?.breathPattern !== 'box') throw new Error('prefs not saved: ' + JSON.stringify(prefs));
    await shot('preferences-screen');
    await press(/^Done$/, 600);
    await page.getByLabel(/SOS: start a 5 minute/).filter({ visible: true }).first().waitFor({ timeout: 3000 });
  });
  await step('habits-priority', async () => {
    await click('Habits & priority');
    await page.waitForTimeout(800);
  });
  await step('privacy', async () => {
    await press(/^Done$/, 600);
    await click('Privacy & security');
    await page.waitForTimeout(800);
  });
  await step('recovery-key', async () => {
    await press(/Show my recovery key/, 600);
    await press(/Reveal/, 400);
  });
  await step('partner', async () => {
    await page.goBack();
    await page.waitForTimeout(400);
    await press(/^Done$/, 600);
    await click('Accountability partner');
    await press(/Invite a partner/, 1200);
  });
  await step('pwa-manifest-sw', async () => {
    const res = await page.request.get(`http://127.0.0.1:${PORT}/manifest.json`);
    const m = await res.json();
    if (m.name !== 'ReNWire' || m.display !== 'standalone' || !m.icons?.some((i) => i.purpose === 'maskable')) throw new Error('bad manifest');
    for (const i of m.icons) if (!(await page.request.get(`http://127.0.0.1:${PORT}${i.src}`)).ok()) throw new Error('missing ' + i.src);
    const href = await page.evaluate(() => document.querySelector('link[rel=manifest]')?.getAttribute('href'));
    if (href !== '/manifest.json') throw new Error('manifest link ' + href);
    const sw = await page.evaluate(async () => {
      const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((r) => setTimeout(r, 15000, null))]);
      return reg?.active?.scriptURL ?? null;
    });
    if (!sw?.endsWith('/sw.js')) throw new Error('service worker not active: ' + sw);
    await page.reload();
    await page.getByRole('tab', { name: /Today/ }).filter({ visible: true }).first().waitFor({ timeout: 15000 });
    const controlled = await page.evaluate(() => !!navigator.serviceWorker.controller);
    if (!controlled) throw new Error('page not controlled by the service worker');
  });
  const urgesBefore = db.urge_logs.length;
  await step('offline-start', async () => {
    apiDown = true;
    await context.setOffline(true);
    await page.goto(`http://127.0.0.1:${PORT}/today`);
    await page.getByText(/Offline — showing your saved data/).filter({ visible: true }).waitFor({ timeout: 15000 });
    await page.getByText(/Log an urge/).filter({ visible: true }).first().waitFor({ timeout: 5000 });
  });
  await step('offline-sos', async () => {
    await press(/SOS/, 1000);
    // The 5-minute length chosen in Preferences applies.
    await page.getByText(/^(5:00|4:[0-5]\d) left/).filter({ visible: true }).first().waitFor({ timeout: 5000 });
    await page.getByText(/Breathe in|Hold|Breathe out/).filter({ visible: true }).first().waitFor({ timeout: 5000 });
    await radio('Current intensity', 6);
    await page.waitForTimeout(800);
  });
  await step('offline-log-urge', async () => {
    await page.goto(`http://127.0.0.1:${PORT}/log-urge`);
    await radio('Intensity', 5);
    await click('No — I rode it out');
    await press(/^Save$/, 1200);
    await page.getByText(/That urge didn’t win/).filter({ visible: true }).waitFor({ timeout: 5000 });
  });
  await step('back-online-sync', async () => {
    await press(/^Done$/, 800); // opened directly: falls back to home
    await page.getByText(/Log an urge/).filter({ visible: true }).first().waitFor({ timeout: 5000 });
    apiDown = false;
    await context.setOffline(false);
    for (let i = 0; i < 40 && db.urge_logs.length <= urgesBefore; i++) await page.waitForTimeout(250);
    if (db.urge_logs.length <= urgesBefore) throw new Error('offline urge did not sync');
    await page.getByText(/Offline — showing your saved data/).filter({ visible: true }).waitFor({ state: 'detached', timeout: 8000 }).catch(async () => {
      if (await page.getByText(/Offline — showing your saved data/).filter({ visible: true }).count()) throw new Error('offline notice still shown');
    });
  });
} catch {
  failed = true;
} finally {
  console.log('ERRORS:', errors.length ? '\n  ' + errors.join('\n  ') : 'none');
  console.log(`Screenshots: ${SHOTS}`);
  await browser.close();
  server.close();
  if (failed || errors.length) process.exitCode = 1;
}
