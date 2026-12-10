# ReNWire

Quit one habit at a time, with trigger mapping, if-then plans, friction and urge surfing instead of willpower or shame.

Runs on iOS, Android and web from one Expo codebase. On the web it is an installable app (PWA) that also opens offline. The backend is Supabase (Auth, Postgres with row-level security, two Edge Functions).

A cartoon buddy, **Wren**, shows up on the welcome screen, after urges and slips, in SOS, on empty screens and next to milestone badges. Users can turn Wren off in Preferences.

**How to install, run or launch it:** see [docs/install-and-launch.md](docs/install-and-launch.md). It has sections for people using the app, accountability partners, testers, developers and whoever launches it.

## How it works

| Stage | What the user does | Where it lives |
| --- | --- | --- |
| Onboarding | Picks habits. For each: times per day, years, harm 1–5, readiness 1–5, and which other habits it triggers. Daily alcohol, benzodiazepines, barbiturates, GHB or opioids show a blocking medical screen and force **Taper with doctor** mode. | `src/app/onboarding/*`, `src/domain/safety.ts` |
| Priority | Ranks habits with `harm·0.35 + frequency·0.25 + keystone links·0.25 + readiness·0.15`, explains the ranking in plain English and allows an override. The top habit is **Primary**; the rest stay in **Awareness** (log only). The next habit unlocks after 30 days at ≥ 80%. | `src/domain/priority.ts`, `src/app/account/habits.tsx` |
| Trigger mapping | Logs urges with time, place, mood, activity, intensity and whether the user acted on it. After 7 days, Insights shows a weekday × hour heatmap plus mood, place and activity breakdowns. | `src/app/log-urge.tsx`, `src/domain/insights.ts` |
| If-then plans | "If [trigger], then I will [action]", with suggested replacements per habit. Sends a weekly local notification before each risky window (10 minutes by default; 5–30 in Preferences). | `src/app/plan-editor.tsx`, `src/domain/reminders.ts`, `src/lib/notifications.ts` |
| SOS | One tap from every tab. An urge-surfing session (5, 10 or 15 minutes; 10 by default) with a breathing animation (Calm 4-2-6, Box 4-4-4-4 or Relax 4-7-8), an intensity check every 2 minutes, the user's "why" and best-matching plan, and optional pings to a partner. | `src/app/sos.tsx`, `src/domain/sos.ts` |
| Learn | For each habit: what it does to your **brain & mood, looks & body, communication and relationships**, paired with what comes back after you stop and roughly when. Every claim has an evidence label (strong / moderate / mixed) and the page lists its sources; common myths are corrected. Alcohol and drugs open with a medical-safety warning. Shown as a full page (from Today and Insights), a daily fact on Today, a "What you're protecting" line in SOS, and a one-line summary during onboarding. | `src/domain/harms.ts`, `src/app/learn.tsx`, `src/components/Facts.tsx` |
| Glow Grid | A 2.5-minute memory puzzle opened from SOS: tiles glow, go dark, you tap the ones that glowed. It gets harder as you clear rounds and eases off after a miss; there is no game over. Visual puzzles like this weakened cravings in real-world studies. | `src/domain/game.ts`, `src/app/game.tsx` |
| Friction | A checklist per habit, seeded from templates; custom items can be added. | `src/app/friction.tsx` |
| Progress | Recovery score = clean days in the last 30 days (or since tracking started). It never resets to zero. Also shows longest streak, urges resisted, money or time saved, and 10 milestone badges that a slip can't take away. Slips are non-judgmental: the flow asks what triggered it and offers to update the plan. | `src/domain/progress.ts`, `src/app/slip.tsx` |
| Partner | Invited by a single-use link that expires after 72 hours. Partners see the recovery score and SOS pings only, plus the habit name if the user allows it. | `src/app/partner/*`, SQL RPCs |
| Preferences | Show or hide Wren, tap vibration (mobile), SOS length, breathing rhythm, reminder lead time. Saved on the device only. | `src/app/account/preferences.tsx`, `src/store/prefs.ts` |
| Privacy | PIN or biometric app lock, an app-switcher cover, discreet name and icon, neutral notification text, end-to-end encryption of free text, export, and account deletion. | `src/app/account/*`, `src/lib/crypto.ts`, `src/lib/keyStore.ts` |

## Setup

### 1. Install

```bash
npm install
```

### 2. Supabase

1. Create a project at supabase.com, or run one locally with the Supabase CLI.
2. Apply the schema. Either paste `supabase/migrations/20261210000000_init.sql` into the SQL editor, or use the CLI:

   ```bash
   supabase link --project-ref YOUR_REF
   ```

   ```bash
   supabase db push
   ```

3. In **Authentication** settings:
   - turn on **anonymous sign-ins** (used by "Start privately");
   - add your redirect URLs: `renwire://**` and your web origin.
4. Deploy the Edge Functions:

   ```bash
   supabase functions deploy sos-ping
   ```

   ```bash
   supabase functions deploy delete-account
   ```

   The functions read `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY`, which Supabase normally injects. If your project doesn't provide them, set them with `supabase secrets set`.

   Optional secrets:
   - `ALLOWED_ORIGINS`: a comma-separated list of web origins allowed by CORS. Set this in production.
   - `EXPO_ACCESS_TOKEN`: only needed if you turn on Expo's enhanced push security.

### 3. Environment

```bash
cp .env.example .env
```

Fill in:
- `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY`. Never put the service-role key in the app.
- `EXPO_PUBLIC_WEB_URL` (optional): makes invite links open on the web.

### 4. Run

```bash
npx expo start
```

Press `w` for web.

Expo Go is enough for most screens. These features need a **development build** (`npx expo run:ios`, `npx expo run:android`, or EAS):
- alternate (discreet) app icons;
- Face ID;
- remote push to partners.

Partner push also needs an EAS project ID. Run `eas init` to write `extra.eas.projectId` into the app config. Without it, SOS pings are still recorded and shown in-app.

### 5. Deploy the web app

```bash
npm run build:web
```

This runs `expo export` into `dist/`, then:
- injects a Content-Security-Policy `<meta>` that only allows scripts from your own origin and API calls to your Supabase URL (read from the environment or `.env`);
- generates `dist/sw.js`, a service worker that caches the app's own static files so it opens offline.

Upload `dist/` to any static host (Vercel, Netlify, Cloudflare Pages, S3 + CloudFront). `vercel.json` (Vercel) and `public/_headers` + `public/_redirects` (Netlify) already set the rules below. On other hosts, set them yourself. The host must:
- serve over **HTTPS** (install and the service worker need it);
- answer unknown paths with `index.html` (single-page app fallback);
- send `Cache-Control: no-cache` for `/sw.js` and `/index.html`, and long-lived caching for `/_expo/*`;
- send `Content-Security-Policy: frame-ancestors 'none'` (or `X-Frame-Options: DENY`) as a header, because a `<meta>` CSP can't block framing.

Add the web URL to `ALLOWED_ORIGINS` for the Edge Functions and to Supabase Auth's redirect URLs.

**Installing.** Chrome, Edge and Android show an **Install** button on Today, Welcome and Settings. On iPhone and iPad (Safari) the same card explains Share → Add to Home Screen. The installed app opens full screen; a long press on the icon offers **SOS** and **Log an urge** shortcuts. In discreet mode the page title, manifest, icon and home-screen name switch to "Daily". This applies to installs made after switching. Browsers keep the name of an app that's already installed.

**Offline.** The last data the app saw is kept on the device. Without a connection it opens with that data and an "Offline" notice. SOS works, and urge logs and slips are queued and sent when the connection returns. Changes to plans, friction and settings need a connection.

**Updates.** A new deploy shows a "New version ready · Reload" pill. It never appears during SOS and never reloads on its own.

## Scripts

| Command | What it checks |
| --- | --- |
| `npm test` | Jest unit tests for the pure domain logic and crypto: priority engine, safety rules, progress, insights, reminders, SOS timing, recovery-code round-trips. |
| `npm run test:db` | Applies the migration to a scratch Postgres (with a minimal `auth` stub) and runs the RLS and RPC tests in `supabase/tests/`. Needs `psql` and a Postgres server (tested on 16); set `PGHOST`, `PGPORT` and `PGUSER`. |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint (Expo config, including React Compiler rules) |
| `npm run build:web` | Production web build into `dist/`, with the CSP and service worker (see *Deploy the web app*). |
| `npm run e2e` | Runs `build:web` against an in-memory Supabase mock and drives the real UI through onboarding, urge log, SOS, plans, progress and badges, insights, settings, preferences, privacy and the partner invite. Then checks the installable app: manifest and icons, service worker, an offline restart, SOS offline, and an urge logged offline that syncs on reconnect. Fails on any page error or CSP violation. Needs `playwright` and Chromium (`npx playwright install chromium`). Screenshots go to `e2e/.shots/`. |

## Folder structure

```
src/
  app/                  Expo Router screens
    (auth)/             welcome, email sign-in
    onboarding/         select → details → safety → why → priority
    (tabs)/             today, insights, plan, progress, settings (+ floating SOS)
    account/            habits & priority, preferences, privacy, PIN, recovery key
    partner/            invite / manage, accept, people I support
    sos.tsx, game.tsx, learn.tsx, log-urge.tsx, slip.tsx, plan-editor.tsx, friction.tsx
  domain/               Pure, tested logic: priority, safety, progress, insights, reminders, SOS, milestones,
                        habit facts (harms.ts), Glow Grid rules
  lib/                  Platform code: Supabase client, crypto, key store, app lock,
                        notifications, offline outbox + read cache, PWA, sharing, discreet icon
  services/api.ts       All database access; encrypts and decrypts at this boundary
  store/                Zustand stores: session, data, lock, prefs, onboarding draft
  components/           UI kit and visual components (Wren mascot, badges, score ring, heatmap,
                        breathing circle, install card)
public/                 Web: HTML template, manifests (normal + discreet), app icons
scripts/build-web.mjs   Web build: export + CSP + service worker
supabase/
  migrations/           Schema, RLS, RPCs
  functions/            sos-ping, delete-account (Deno)
  tests/                SQL tests and runner
e2e/smoke.mjs           Web UI smoke test with a mocked backend
docs/                   Install and launch guide; edge cases and security notes per module
vercel.json             Vercel build, SPA fallback and headers
public/_headers, _redirects  Same rules for Netlify
```

## Privacy model

- **Encrypted on the device** (XChaCha20-Poly1305, with a 256-bit key that never leaves the device): the "why" note, if-then text, urge and slip notes, custom habit and friction names. The server stores only ciphertext.
- **Stored in plaintext** (encrypted at rest by the provider and protected by RLS): which habits, frequencies, ratings, timestamps, intensity, and the enumerated mood, place and activity codes. The server needs these to compute a partner's view of the recovery score and to enforce safety constraints. Anyone with database admin access can see them. Encrypting them too would mean dropping server-side partner scores.
- **Moving to a new device**: the user enters a 54-character recovery key (with a checksum) under Settings › Privacy. If the key is lost, the user can reset only the encrypted fields; scores and logs are kept.
- **Key storage**: Keychain or Keystore on mobile (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`). On web, keys and the session live in `localStorage`, so `npm run build:web` adds a strict Content-Security-Policy (no inline or third-party scripts).
- **Offline copy**: the last server rows are kept on the device, per user, so the app opens offline. Free text stays encrypted in that copy, exactly as on the server; the structured fields above are plaintext, as on the server. The copy is deleted on sign-out. The service worker caches only the app's own static files, never API responses.

## Known limitations

- Reminders are local notifications, so they only work in the mobile apps. iOS allows 64 pending notifications; the app caps itself at 60 and tells the user when a plan only got some days.
- Discreet mode changes the in-app name, notification titles and the launcher **icon**. iOS and Android can't rename the launcher label at runtime, so the label under the icon stays "ReNWire".
- On Android the app-switcher cover is best effort. Use `expo-screen-capture` (FLAG_SECURE) if you also want screenshots blocked.
- Anonymous accounts are tied to one device until the user adds an email.
- Offline, only urge logs and slips are queued. Plans, friction items and settings need a connection.
- Badges are remembered per device. On a new device, badges based on urges older than 90 days are not re-awarded.
- The web app can't rename itself once installed. Discreet mode only affects installs made after it's turned on.

See `docs/edge-cases-and-security.md` for module-by-module detail.
