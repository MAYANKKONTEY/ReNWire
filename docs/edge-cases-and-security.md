# Edge cases and security, by module

Modules are listed in build order. Each section lists what the code handles and the risks that remain.

---

## 1. Schema and row-level security (`supabase/migrations`)

**Edge cases handled**
- **Cross-tenant references are impossible.** Child tables use composite foreign keys `(habit_id, user_id) → user_habits(id, user_id)`, so a row can't point at another user's habit even through a direct API call.
- **One primary habit per user**, enforced by a partial unique index. `set_primary_habit` swaps primaries in one transaction and moves the old primary to `maintenance`.
- **Timestamp checks.** Urges and slips more than 10 minutes in the future, or more than 2 years in the past, are rejected (clock skew and bad imports).
- **Slip days are computed server-side.** `slips.local_day` comes from `occurred_at` and the profile's IANA time zone, which is itself validated.
- **Idempotent writes.** Each insert carries a `client_id UNIQUE`, so offline retries can't double-count.
- **Taper rule enforced in the database.** A habit that is alcohol, or a drug in {benzodiazepines, opioids, barbiturates, GHB}, and used daily must have `quit_mode = 'taper_with_doctor'`. A modified client can't bypass it.
- **Limits:** 20 habits per user, 12 intensity samples per SOS, bounded text lengths, currency `^[A-Z]{3}$`.

**Security**
- RLS is on for every table, and all privileges are revoked from `anon`. Owner policies use `(select auth.uid())`.
- `SECURITY DEFINER` functions pin `search_path = ''`. At the end of the migration, all function privileges are revoked and only the intended RPCs are re-granted. `recovery_score` is not callable by clients.
- Partners can update only `share_habit_details` and `allow_sos`, and only the owner can do so (column-level grant plus policy).
- Invite tokens: 256 bits; only the SHA-256 is stored; single use; 72-hour expiry; at most 3 open invites and 5 active partners.
- SOS pings are rate-limited to 3 per 15 minutes in the RPC itself.
- Deleting the auth user cascades to every row.
- **Residual risk:**
  - Structured fields (habit type, times, moods) are plaintext to anyone with database admin access (see README → Privacy model).
  - There is no audit log.
  - The service-role key lives only in the Edge Functions; rotate it if a function is ever exposed.

**Tests:** `supabase/tests/rls_and_rpc.test.sql` covers cross-tenant writes, constraint violations, the full partner lifecycle, the rate limit, anonymous-role denial and cascade delete.

---

## 2. Onboarding (`src/app/onboarding`, `src/store/onboarding.ts`, `src/domain/safety.ts`)

**Edge cases handled**
- Can't continue without at least one habit. Numbers are range-checked: frequency 0–200 per day, years 0–80, costs and minutes ≥ 0. Comma decimals are accepted.
- Frequency can be set with quick chips ("A few times a week" = 0.3/day … "20+ a day" = 25/day) or typed. Years and cost are optional and hidden behind "+ Add …"; a blank years field is stored as 0 and only validated when filled in.
- The "why" step is optional ("Skip for now"). The note can be added or changed later in Settings, where it is encrypted the same way.
- Custom habits must have a name. "Drugs" must list at least one substance.
- Removing a habit also removes its trigger links in other drafts.
- **Safety screen:**
  - Daily alcohol, or daily benzodiazepines, barbiturates, GHB or opioids → **blocking** screen. The user must acknowledge it, and the habit is forced into Taper mode.
  - Other daily substances → warning.
  - "Daily" means either the "most days" toggle or a frequency of at least 1 per day.
- The user can remove the flagged habits instead, or continue in Taper mode. Taper habits change the slip copy to "went over the plan".
- **Interrupted commit:** `onboarding_completed_at` is written last. If the app dies mid-commit, the next run deletes the partial habits and starts again cleanly.
- People who only want to support someone can skip straight to the partner side.

**Security**
- The safety screen gives guidance, not a diagnosis, and links to helplines and emergency advice. The database enforces the taper constraint, so the UI isn't the only guard.
- Custom habit names and the "why" note are encrypted before they leave the device.
- **Residual risk:** substance use is self-reported. Under-reporting daily use skips the block, which no app can fully prevent.

---

## 3. Priority engine (`src/domain/priority.ts`)

**Edge cases handled**
- Pure function with no I/O; 20+ unit tests.
- **Frequency** is normalised as `log1p(f) / log1p(20)`, capped at 20 per day, so 200 per day doesn't swamp every other factor.
- **Keystone score** = valid outgoing links / (n − 1). A single habit gets 0 instead of dividing by zero. Self-links, links to unknown habits and duplicate links are ignored.
- **Ties** break by harm, then links, then frequency, then input order, so the ranking is deterministic.
- Duplicate habit IDs throw, because that indicates a programming error.
- The explanation names only factors that contributed at least 0.05 and uses the user's own numbers ("12 times a day", "6.3 times a week").
- **Unlocking** needs both 30 days as primary and a score of at least 80%. `unlockStatus` reports the days remaining and whether the score is met.

**Decisions**
- Overriding the ranking is always allowed (stored as `priority_overridden`). Switching focus **before** unlock is also allowed, but only after a warning, to respect the user's autonomy. The old primary moves to `maintenance` and keeps being tracked.

**Security:** no special risk. Inputs are validated upstream and ranks are recomputed on the client.

---

## 4. Urge log and trigger mapping (`src/app/log-urge.tsx`, `src/lib/outbox.ts`, `src/domain/insights.ts`)

**Edge cases handled**
- **Offline-first.** The log updates the UI immediately and goes into a durable outbox. Delivery retries on foreground and on app start, with urges sent before slips. A `23505` error (duplicate `client_id`) counts as already delivered. A row that fails 5 times for non-network reasons is dropped so it can't block the queue.
- **Backdating:** "just now", 15 minutes, 1 hour or 3 hours ago. The server rejects anything implausible.
- Answering "acted on it" for the primary habit goes straight into the slip flow, linked to the urge.
- **Insights** need 7 days and at least 3 logs. Time buckets and weekdays use the user's time zone, so DST and travel are handled through `Intl`. Top patterns need at least 2 occurrences, which avoids "insights" built on one event.

**Security**
- Urge notes are encrypted. The outbox (AsyncStorage) holds the same fields as the server: structured data plus the already-encrypted note.
- **Residual risk:** on a rooted or jailbroken device, or in the web browser's storage, pending structured entries can be read until they sync.

---

## 5. SOS (`src/app/sos.tsx`, `src/domain/sos.ts`, `supabase/functions/sos-ping`)

**Edge cases handled**
- **The timer comes from the wall clock**, not from counting ticks, so backgrounding, locking the screen or a slow device can't make it drift. "Time's up" is computed from that clock, not stored separately.
- The screen stays on during a session. On web, a refused wake lock is ignored instead of throwing.
- An intensity check is due every 2 minutes and can be skipped. Reduce Motion turns off the breathing animation.
- The user can end early, add 10 minutes (total time accumulates across rounds), or report acting on it, which logs a slip.
- The plan shown is the one whose risk window is within ±2 hours of now on today's weekday; otherwise the most-used plan.
- Partner ping:
  - the button is hidden when no partner accepts pings;
  - the server limit is 3 per 15 minutes, shown as a friendly message;
  - the client falls back to the plain RPC **only** when the function returns 404 (not deployed), so partners never get a duplicate ping.
- The helpline link and emergency text are always visible.

**Security**
- The push body is deliberately vague ("Someone you support could use a quick message right now.") and never names a habit.
- The Edge Function verifies the JWT and inserts pings **as the caller**, so RLS and the rate limit apply.
- The service role is used only to read the tokens of partners where `allow_sos` is on and the partnership is active.
- Dead Expo tokens are pruned.
- CORS can be restricted with `ALLOWED_ORIGINS`.

---

## 6. If-then plans and reminders (`src/app/plan-editor.tsx`, `src/lib/notifications.ts`, `src/domain/reminders.ts`)

**Edge cases handled**
- Each risk day becomes a weekly local notification 10 minutes before the window. A window at 00:05 correctly fires at 23:55 the **previous** day.
- Editing or deleting a plan cancels its scheduled reminders, tracked in a local index. On login, reminders are re-synced from the server, so edits made on other devices apply and reminders for deleted plans are removed.
- If notification permission is denied, the plan is still saved and the user is told reminders are off.
- **iOS limit:** at most 64 pending notifications. The app caps itself at 60 and says so when a plan only got some days.
- Toggling discreet mode reschedules reminders under the new title.
- The plan editor can be pre-filled from slips and insights (trigger, kind, hour, days).
- Web has no local notifications, and the UI says so.

**Security**
- Notification text comes from a fixed neutral list ("A good moment for a 2-minute reset."). The payload carries only an allow-listed route, never plan text.
- When a notification is tapped, only routes on the allow-list are followed.
- Android channel visibility is `PRIVATE`.

---

## 7. Progress and slips (`src/domain/progress.ts`, `src/app/slip.tsx`)

**Edge cases handled**
- Recovery score = clean days / days in the window. The window is the last 30 days, or since tracking started if that's shorter, so the first week isn't diluted.
- Several slips on one day count as one unclean day.
- There is **no reset to zero**: a slip changes one day out of 30.
- Day 1 counts as clean until a slip is logged.
- Streaks (current and longest) are computed for information only; the score doesn't depend on them.
- Money saved applies to smoking, alcohol, drugs and fast food, and needs a cost per unit. Time saved applies to porn, social media, gaming and doomscrolling. Both use the user's frequency × clean days, and units are editable later.
- Slips record when, what triggered it and an optional encrypted note. "Save & update my plan" opens the plan editor pre-filled with that trigger.

**Security:** none specific. Partners see the score through a server function and never see slip rows.

---

## 8. Accountability partner (`src/app/partner`, partner RPCs)

**Edge cases handled**
- Invites are single-use and expire after 72 hours. Self-accept, duplicate active pairs and over-limit invites are rejected server-side.
- Opening an invite link while signed out stores the token, then resumes acceptance after sign-in.
- Either side can revoke. Revoked partners immediately lose access to `get_supported_people` data.
- The partner view polls every 30 seconds. Acknowledging a ping marks it seen. "Send a check-in" opens the share sheet.

**Security**
- Partners see only: display name, recovery score, days tracked, last SOS and open SOS count. The habit name appears only if `share_habit_details` is on (off by default).
- Partners can't read any user tables (RLS) and can't change the sharing flags.
- **Residual risk:**
  - The invite link is a bearer token: whoever opens it first within 72 hours becomes the partner. Mitigations: the expiry, a preview that shows the inviter, and the owner seeing the accepted partner and being able to revoke.
  - Share links only over a private channel.

---

## 9. Privacy (`src/app/account`, `src/lib/appLock.ts`, `src/lib/crypto.ts`, `src/lib/keyStore.ts`)

**Edge cases handled**
- **App lock**
  - The PIN is 4–6 digits, hashed with PBKDF2-SHA256 (25k iterations) and a random salt in secure storage, and compared in constant time.
  - After 5 wrong tries, a backoff starts at 30 seconds and doubles up to 1 hour. The counter persists across restarts.
  - Biometrics are optional and always fall back to the PIN.
  - The app re-locks after 0, 60 or 300 seconds in the background, and starts locked on a cold launch.
- **App-switcher cover:** when the lock or discreet mode is on, a plain cover renders as soon as the app goes `inactive` (before iOS takes its snapshot).
- **Forgot PIN:** the user can sign out. Anonymous users are warned first that they will lose the account.
- **Discreet mode**
  - The in-app name and notification titles switch to "Daily".
  - The launcher icon switches to a neutral icon on native development or production builds. On web and Expo Go the switch is reported as unsupported.
- **Encryption keys**
  - Keys are generated on the device.
  - A `key_check_enc` value detects a wrong or stale key on a second device, which then prompts for the recovery key instead of silently writing under a new key.
  - The recovery code has a checksum, so typos are caught and lookalike characters (I/L→1, O→0) are normalised.
  - If the key is lost: "reset encrypted data" wipes only the ciphertext fields and creates a new key.
- **Export:** a JSON file with decrypted notes. The temporary file on native is deleted after 60 seconds.
- **Delete account:** the user must type `DELETE`. The Edge Function deletes the auth user, which cascades to all rows. Then the app clears local reminders, the outbox, the PIN and the lock settings, and signs out.

**Security**
- Cipher: XChaCha20-Poly1305 with a random 192-bit nonce per value and a versioned format (`v1.`).
- On mobile, the session is stored as "large secure storage": a random 256-bit key in the Keychain or Keystore and the session, encrypted with XChaCha20-Poly1305, in AsyncStorage. Copying AsyncStorage alone is useless.
- **Residual risk:**
  - On web, the key, PIN hash and session are in `localStorage`, so any XSS exposes them. `npm run build:web` adds a strict CSP (see section 10); keep the app free of third-party scripts.
  - Android recents thumbnails may be captured before JavaScript renders the cover. Add `expo-screen-capture` (FLAG_SECURE) for a hard guarantee, at the cost of blocking screenshots.
  - The OS launcher label can't be renamed at runtime.
  - The exported JSON is plaintext by design.

## 10. Installable web app, offline mode and preferences (`public/`, `scripts/build-web.mjs`, `src/lib/pwa.ts`, `src/lib/offlineCache.ts`, `src/store/prefs.ts`)

**Edge cases handled**
- **Install**
  - Chrome, Edge and Android: the Install button uses the browser's own prompt. If the user dismisses it, the button goes away until the browser offers it again.
  - iOS Safari has no install prompt, so the card explains Share → Add to Home Screen. Already-installed (standalone) sessions show no card.
  - Users can dismiss the hint on Today; Settings always offers it.
- **Shortcuts and deep links:** protected routes redirect while the session loads. The path the page was opened at (`/sos`, `/log-urge`, the tabs; never a query string) is re-opened once booting finishes. "Done" or "Back" on a screen with no history goes home instead of doing nothing.
- **Offline start**
  - supabase-js retries failed reads with 1 s, 2 s and 4 s backoff. That would make an offline start take about 30 seconds.
  - When a saved copy exists, each read gets one try with an 8-second timeout, then uses the copy. With no copy, the normal retries apply.
  - While the app shows saved data, it retries every 30 seconds and when the browser reports it is back online.
- **Queued writes:** urge logs and slips made offline go to the existing outbox and sync on reconnect. Other writes fail with "You seem to be offline."
- **Updates**
  - A new service worker waits. The page activates it only when the user taps "Reload".
  - The pill is hidden on `/sos`, so an update never interrupts a session.
  - Old caches are deleted when the new version activates.
- **Navigation offline:** pages load network-first with a 4-second timeout for weak signal, then fall back to the cached app shell (also used for 404s, so deep links work on hosts without SPA fallback).
- **Discreet mode on web:** switches the document title, `link[rel=manifest]`, the apple-touch-icon and `apple-mobile-web-app-title` to the "Daily" set, so new installs get the neutral name and icon. An app that's already installed keeps its name and icon, because browsers don't let a page change them.
- **Badges**
  - Badges count only totals, so they never "reset".
  - A count can still dip: a slip logged later the same day lowers clean days, and urges older than 90 days drop out of the loaded window. Earned badges are therefore remembered per habit on the device.
- **Preferences**
  - Preferences are device-local and never synced.
  - "Reset to defaults" keeps discreet mode, the install-hint choice and earned badges.
  - Changing the reminder lead re-schedules existing reminders.
  - SOS length and breathing rhythm are read once when a session starts, so changing them mid-session can't break the timer.

**Security**
- **CSP (meta tag, injected at build):**
  - `script-src 'self'`; the build fails if `index.html` has an inline script.
  - `connect-src` allows only the configured Supabase origin (https and wss); `object-src 'none'`; `base-uri 'self'`; `form-action 'none'`.
  - `style-src` allows `'unsafe-inline'`, because react-native-web writes inline styles. Style injection is a much smaller risk than script injection.
  - A `<meta>` CSP can't set `frame-ancestors`. Hosts must send it (or `X-Frame-Options: DENY`) as a header to prevent clickjacking.
  - `vercel.json` and `public/_headers` send `frame-ancestors 'none'`, `no-referrer` and `nosniff`, and no-cache for `sw.js`. They were written from the hosts' docs and haven't been tried on a live deploy. After the first deploy, check the response headers (browser dev tools › Network). `_headers` and `_redirects` are left out of the service-worker precache: Netlify doesn't serve them as files, and one failed fetch would stop the worker from installing.
- **Service worker scope**
  - It handles only same-origin `GET` requests, so Supabase API calls (cross-origin) never touch it, and responses with user data are never cached by it.
  - Its runtime cache accepts only `/_expo/`, `/assets/` and `/icons/` paths with `basic` (same-origin) responses.
- **Offline copy (`renwire.cache.<userId>.*` in localStorage or AsyncStorage)**
  - Holds the raw server rows: free text stays as ciphertext and is decrypted in memory with the device key.
  - The structured fields (habits, timestamps, mood, place and activity codes, intensity) are plaintext, as they are on the server.
  - It is deleted on sign-out, including when global sign-out fails offline.
  - Data exports bypass it, so an export is never stale.
- `<meta name="referrer" content="no-referrer">` keeps partner-invite tokens in URLs from leaking through the Referer header.
- **Residual risk**
  - Anyone with the unlocked device or browser profile can read the structured offline copy. The app lock covers the UI, not storage.
  - On a shared computer, users should sign out (which deletes the copy) rather than just closing the tab.

## 11. Habit facts and Glow Grid (`src/domain/harms.ts`, `src/app/learn.tsx`, `src/domain/game.ts`, `src/app/game.tsx`)

**Edge cases handled**
- **Content rules (enforced by tests)**
  - Every built-in habit has facts for all four areas, at least one "what comes back" item, and sources.
  - Lines fit on a card, and a word list keeps shaming language out.
  - Alcohol and drugs carry a safety warning.
- **Honesty**
  - Where research is thin (for example porn and erections, or sugar "addiction"), the line says so and is labelled "Evidence is mixed".
  - Where there's no evidence for an area (for example fast food and communication), the app says that instead of inventing a harm.
  - Myths cards correct popular claims, such as hair loss from masturbation or porn causing permanent brain damage.
- **Custom habits** have no facts. The Learn page says so, and the daily card and SOS line are hidden.
- **Daily fact** is chosen from the local date, so it stays the same all day and cycles through the whole deck.
- **SOS** only shows "what comes back" lines during an urge (recovery, not threat). The line is chosen once per session.
- **Learn route parameter** is matched against the known habit keys. A value like `constructor` can't reach `Object.prototype`.
- **Glow Grid**
  - There is no game over: a miss shows where the tiles were and eases the next round.
  - A round in progress always finishes, even after time runs out.
  - The SOS timer keeps running underneath, because it is based on the clock.
  - The round logic is a pure reducer, and random patterns are made outside it, so React's double-invoked reducers can't change a pattern.
  - Tiles are announced ("Row 2, column 3, glowing"), so screen-reader users can play by memorising positions.

**Security / risk**
- **Health content risk:** the text is general information, not medical advice, and says so.
  - Before changing a claim, keep its source in `sources` and re-check its evidence label.
  - Have a clinician review the content before a public launch. It was written from the cited sources, not clinically reviewed.
- **Fear-based messaging** can backfire after a slip. The copy pairs every harm with a recovery and avoids shame words; keep it that way when editing.
- **Glow Grid** stores only a best score on the device.

