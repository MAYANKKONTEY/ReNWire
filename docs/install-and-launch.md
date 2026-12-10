# Install, run and launch ReNWire

One guide, five kinds of people. Jump to yours:

| You are… | What you want | Section |
| --- | --- | --- |
| Someone quitting a habit | Get the app on your phone or computer | [1. Get the app](#1-get-the-app) |
| A friend invited as a supporter | Accept the invite | [2. Accountability partners](#2-accountability-partners) |
| A tester | Try a build before it's in the stores | [3. Testers](#3-testers) |
| A developer | Run and change the code | [4. Developers](#4-developers-run-it-locally) |
| The person launching it | Put it online and in the stores | [5. Launch](#5-launch-it) |

> **Status:** nothing is deployed yet. Sections 1–3 work once the owner finishes [section 5](#5-launch-it) and shares a link.

---

## 1. Get the app

The easiest way is the **web app**. You don't need an app store. You open a link, tap Install, and it behaves like a normal app: it has its own icon, opens full screen and works offline.

### iPhone or iPad

1. Open the ReNWire link in **Safari**.
2. Tap **Share** (the square with an up arrow).
3. Tap **Add to Home Screen**, then **Add**.
4. Open ReNWire from the new icon on your Home Screen.

### Android phone

1. Open the link in **Chrome**.
2. Tap **Install** on the welcome screen. If you don't see it, open Chrome's menu ⋮ and tap **Install app** or **Add to Home screen**.
3. Open ReNWire from your home screen. Long-press the icon to see the **SOS** and **Log an urge** shortcuts.

If the owner has published the Android app, you can also get it from Google Play or from an install link instead (see [Testers](#3-testers)).

### Computer (Windows, Mac, Linux)

1. Open the link in **Chrome** or **Edge**.
2. Click **Install** on the welcome screen, or the install icon at the right end of the address bar.
3. ReNWire opens in its own window. You'll find it with your other apps.

If your browser has no Install option, keep it as a bookmark. Everything works in a normal tab.

### First time you open it

- **Start privately (no email):** creates an account that lives only on this device. If you clear your browser data or delete the app, you lose it. To keep it, go to **Settings › Back up your account** and add an email.
- **Use email:** lets you sign in on more than one device.
- **Recovery key:** your private notes and plans are encrypted. To read them on a new device you need your recovery key, found in **Settings › Privacy & security**. Write it down. Nobody can recover it for you.
- You choose your habits, answer a few questions, and the app picks **one** habit to work on first.

### Good to know

| Topic | Web app | Phone app (from a store or test link) |
| --- | --- | --- |
| Works offline | Yes: SOS, urge logs and slips save and sync later | Yes |
| Reminders before risky times | No | Yes |
| Face ID / fingerprint lock | No. PIN lock works; the PIN and keys are stored in the browser. | Yes |
| Discreet icon ("Daily") | Name and icon change for installs made after you switch it on | Yes |
| Partner SOS notifications | Shown inside the app | Push notification |
| Updates | A "New version ready · Reload" pill appears. It never shows during SOS. | Through the app store |

### Removing it

1. **Delete your data first:** Settings › Privacy & security › Delete account. Type `DELETE` and tap **Delete everything**.
2. Then remove the icon:
   - **iPhone:** long-press the icon › Remove App › Delete.
   - **Android:** long-press the icon › Uninstall (or App info › Uninstall).
   - **Computer:** open ReNWire › menu ⋮ › Uninstall.

---

## 2. Accountability partners

Someone asked you to support them? Here's what to do:

1. Open the invite link they sent. It works **once** and expires after **72 hours**.
2. Tap **Continue**, then **Start privately — no email**. You don't have to choose any habits.
3. Tap **Accept**.

You'll see their 30-day recovery score and get a ping when they tap **Ping my partner** during SOS. You only see their habit's name if they turn that on. You never see their urge logs, notes, triggers, plans or slips.

People you support are listed under **Settings › People I support**. To get pings as phone notifications, use the phone app. On the web, pings show inside the app.

---

## 3. Testers

The owner builds test versions with Expo's build service (EAS) and sends you a link.

### Android

1. Open the link on your phone and download the app file (`.apk`).
2. If Android asks, allow your browser to **install unknown apps**.
3. Tap **Install**, then open ReNWire.

Or, if you were added to the Google Play **internal testing** track, accept the invite and install it from Play.

### iPhone

Apple only lets approved devices run test builds. There are two ways:

- **TestFlight (simplest):** install the **TestFlight** app from the App Store. Open the invite email or link, then tap **Install**.
- **Direct link (ad hoc):** the owner sends you a link that registers your iPhone. Open it in Safari and follow the steps. When the owner sends a new build that includes your device, open that link and install it. Apple can take up to 24–72 hours to approve a new device on new developer accounts.

Report bugs to the owner, along with your phone model and a screenshot if possible.

---

## 4. Developers: run it locally

### You need

- **Node.js** (tested with Node 22) and npm.
- A **Supabase** project. The free tier is fine for development. A local one via the Supabase CLI also works.
- **Optional:**
  - the **Expo Go** app on your phone;
  - Android Studio (for the Android emulator);
  - a Mac with Xcode (for the iOS simulator and iOS builds).

### First run

```bash
npm install
```

```bash
cp .env.example .env
```

Open `.env` and fill in `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY`, from Supabase › Project Settings › API. Use the **anon** key, never the service-role key. Then set up the database and Auth as in [Set up Supabase](#set-up-supabase) below.

```bash
npx expo start
```

Then:
- press **w** to open the web app in your browser;
- press **a** for the Android emulator, or **i** for the iOS simulator (Mac only);
- or scan the QR code: with **Expo Go** on Android, or with the Camera app on iPhone.

### Set up Supabase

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

`EXPO_PUBLIC_WEB_URL` in `.env` is optional: set it to your web address so partner invite links open on the web.

Partner push notifications also need an EAS project ID: run `npx eas-cli@latest init` to write `extra.eas.projectId` into the app config. Without it, SOS pings are still recorded and shown in the app.

### Features Expo Go can't run

The discreet icon, Face ID and partner push need a **development build**:

```bash
npx expo run:android
```

```bash
npx expo run:ios
```

`run:ios` needs a Mac with Xcode.

### Try the production web build

```bash
npm run build:web
```

```bash
npx serve -s dist
```

`-s` makes every path fall back to `index.html`, the way your host will. The service worker and Install button work on `localhost` without HTTPS.

### Before you share a change

| Command | Checks |
| --- | --- |
| `npm run typecheck` | TypeScript |
| `npm run lint` | ESLint, including React Compiler rules |
| `npm test` | Unit tests for priority engine, progress, crypto, facts and game logic |
| `npm run test:db` | SQL schema and row-level security. Needs Postgres and `psql`, and `PGHOST`/`PGPORT`/`PGUSER` set. |
| `npm run e2e` | Builds the web app and clicks through it against a mock backend, including offline mode. Needs Playwright with Chromium. |

### When something goes wrong

| Problem | Fix |
| --- | --- |
| Screen says to set `EXPO_PUBLIC_SUPABASE_URL` | `.env` is missing or empty. Fill it in and restart. |
| Changed `.env` and nothing happened | Restart with `npx expo start --clear` |
| Phone can't reach the dev server | Put both on the same Wi-Fi, or run `npx expo start --tunnel` |
| "Start privately" fails | Turn on **anonymous sign-ins** in Supabase › Authentication |
| Email sign-in link opens the wrong place | Add `renwire://**` and your web URL to Supabase Auth redirect URLs |

---

## 5. Launch it

### What it costs to start

| Service | What for | Cost |
| --- | --- | --- |
| Supabase | Accounts and database | Free tier available. Check their pricing for limits. |
| Web host (Vercel, Netlify, others) | The web app | Free tiers available. Read each plan's terms on commercial use. |
| Expo (EAS) | Building the phone apps | Free plan with a monthly build limit |
| Google Play Console | Android store | $25 once |
| Apple Developer Program | iPhone store and TestFlight | $99 a year |

The web app alone needs only the first two.

### Step 1: Production backend (Supabase)

Follow [Set up Supabase](#set-up-supabase) on a **new production project**. Don't reuse your dev project. Then:

- Turn on **anonymous sign-ins**.
- Add redirect URLs: `renwire://**` and your web address (e.g. `https://app.example.com`).
- Deploy both Edge Functions. Set `ALLOWED_ORIGINS` to your web address.
- Set up custom SMTP for email sign-in. Supabase's built-in email sender is meant for testing and has low limits.

### Step 2: Web app

The repo already has the host settings this app needs:
- SPA fallback;
- no caching for `sw.js` and `index.html`;
- long caching for `/_expo/`;
- a header that blocks other sites from framing it.

The settings live in `vercel.json` (for Vercel) and in `public/_headers` and `public/_redirects` (for Netlify; they're copied into `dist/`).

**Vercel**
1. Put the project in a Git repository, and import it at vercel.com. `vercel.json` sets the build command (`npm run build:web`) and the output folder (`dist`).
2. In Project Settings › Environment Variables, add:
   - `EXPO_PUBLIC_SUPABASE_URL`
   - `EXPO_PUBLIC_SUPABASE_ANON_KEY`
   - `EXPO_PUBLIC_WEB_URL` (your final address, so invite links open on the web)
3. Deploy, then add your own domain if you have one. HTTPS is automatic.

**Netlify**
1. Import the repository. Set the build command to `npm run build:web` and the publish directory to `dist`.
2. Add the same three environment variables, then deploy.

**Any other static host** (Cloudflare Pages, S3 + CloudFront, …): run `npm run build:web` and upload `dist/`. Then set these rules by hand:
- serve over **HTTPS** (install and the service worker need it);
- answer unknown paths with `index.html` (single-page app fallback);
- send `Cache-Control: no-cache` for `/sw.js` and `/index.html`, and long-lived caching for `/_expo/*`;
- send `Content-Security-Policy: frame-ancestors 'none'` (or `X-Frame-Options: DENY`) as a header, because a `<meta>` CSP can't block framing.

**What `npm run build:web` adds:** it runs `expo export` into `dist/`, then
- injects a Content-Security-Policy `<meta>` that only allows scripts from your own origin and API calls to your Supabase URL;
- generates `dist/sw.js`, a service worker that caches the app's own files so it opens offline.

Add the web address to `ALLOWED_ORIGINS` for the Edge Functions and to Supabase Auth's redirect URLs.

`EXPO_PUBLIC_*` values are baked in at **build** time. If you change one, deploy again.

**Check it after deploying:**
1. Open the site on a phone and complete onboarding.
2. Install it.
3. Turn on airplane mode and reopen it. SOS should still work.
4. Turn the network back on. The urge you logged offline should sync.

### Step 3: Phone apps (Expo EAS)

```bash
npm install --global eas-cli
```

```bash
eas login
```

```bash
eas init
```

```bash
eas build:configure
```

`eas init` links the project to your Expo account and writes the project ID that partner push needs. `eas build:configure` sets up the build profiles in `eas.json`. EAS works best with the project in Git. Commit before you build.

**Give the builds your Supabase settings.** `.env` is git-ignored, so cloud builds don't see it. Add the three `EXPO_PUBLIC_*` values to each profile's `env` in `eas.json`, or store them as EAS environment variables. They're public values; never add the service-role key.

A starting `eas.json`:

```json
{
  "build": {
    "preview": {
      "distribution": "internal",
      "android": { "buildType": "apk" },
      "env": {
        "EXPO_PUBLIC_SUPABASE_URL": "https://YOUR-PROJECT.supabase.co",
        "EXPO_PUBLIC_SUPABASE_ANON_KEY": "YOUR-ANON-KEY",
        "EXPO_PUBLIC_WEB_URL": "https://app.example.com"
      }
    },
    "production": {
      "env": {
        "EXPO_PUBLIC_SUPABASE_URL": "https://YOUR-PROJECT.supabase.co",
        "EXPO_PUBLIC_SUPABASE_ANON_KEY": "YOUR-ANON-KEY",
        "EXPO_PUBLIC_WEB_URL": "https://app.example.com"
      }
    }
  }
}
```

**Test builds (for section 3):**

```bash
eas build --platform android --profile preview
```

This gives you an `.apk` link to share. By default, anyone with the link can download the build. You can turn that off in your Expo project settings.

```bash
eas device:create
```

```bash
eas build --platform ios --profile preview
```

For iPhone testers: `eas device:create` gives you a link that registers a tester's iPhone. Build again after adding devices. Ad hoc builds need the paid Apple account and allow at most 100 iPhones per year.

**Store builds:**

```bash
eas build --platform all --profile production
```

```bash
eas submit --platform ios
```

```bash
eas submit --platform android
```

- **iPhone:** `eas submit` uploads to App Store Connect and creates the app there if needed. The build lands in **TestFlight**. Release to the App Store is a separate step you take in App Store Connect, after Apple's review.
- **Android:** first create the app in **Google Play Console**. The first submission goes to the **internal testing** track. Promote it to production in Play Console when you're ready.
- Each new store upload needs a higher build number. Set `ios.buildNumber` and `android.versionCode`, or let EAS manage them.

**Updates without a store release:** EAS Update isn't set up in this project (`expo-updates` isn't installed). To add it, follow Expo's [EAS Update guide](https://docs.expo.dev/eas-update/getting-started/) (`eas update:configure`, then `eas update --channel production --environment production --message "…"`).

### Step 4: Store listing checklist

Both stores will ask about these:

- [ ] **Privacy policy URL.** Say what's stored (account, logs, encrypted notes), where (Supabase), and that partners see only the score and SOS pings.
- [ ] **Data safety (Google) and privacy labels (Apple).** These must match the policy.
- [ ] **Account deletion inside the app.** Already built: Settings › Privacy › Delete account.
- [ ] **Content rating questionnaire.** The app talks about porn, alcohol and drugs, so expect a mature rating.
- [ ] **Health wording.** Call it a habit tool, not a treatment. The Learn page already says it isn't medical advice. Keep the store text the same.
- [ ] **Encryption export question (Apple).** `app.json` currently sets `usesNonExemptEncryption: false`, but the app encrypts user notes itself (XChaCha20-Poly1305). Check Apple's export compliance guidance and confirm the right answer before you submit. Don't assume `false` is correct.
- [ ] **Screenshots.** `npm run e2e` saves screens to `e2e/.shots/`. These are a starting point, not store-sized images.

### Step 5: Share it

Send people the right link:
- **Most people:** the web address, plus [section 1](#1-get-the-app).
- **Testers:** the EAS or TestFlight link, plus [section 3](#3-testers).
- **Partners:** they get invite links from inside the app. Nothing to send.

Ready-to-paste message:

> I've been building **ReNWire**, an app that helps you quit one habit at a time. It's private, works offline and has an SOS button for strong urges. Open **https://YOUR-LINK** on your phone. On iPhone, use Safari: Share › Add to Home Screen. On Android, use Chrome: tap Install. It's free and you don't need an email to start.
