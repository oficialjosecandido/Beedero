# Beedero mobile

React Native app (Expo) for iOS and Android, in this folder of the Beedero repo. It talks to the same Django API as the website and signs in with the same emailed code, so an account works in both without anything new on the server.

Branding matches the web app: Clash Grotesk and the mark in `assets/brand` (copied from `frontend/public`). The font license is `assets/brand/fonts/FFL.txt`.

## Setup

Node 22 or later — the version Expo SDK 58 requires. `.nvmrc` pins it, so `nvm use` picks it up.

```bash
cd mobile
cp .env.example .env     # then fill in both values
npm install
npm start
```

Then press `i` for the iOS simulator, `a` for an Android emulator, or scan the QR code with Expo Go.

`.env` holds the API URL and the Firebase Web API key. Neither is secret — `EXPO_PUBLIC_*` variables are inlined into the bundle — but `.env` is git-ignored so each machine can point at a different backend. `.env.example` says where to get each value.

## Checks

```bash
npm run typecheck
npm run lint
```

Both must be clean before a change is done.

## How signing in works

No passwords, exactly as on the website:

1. `POST /auth/signin-link/` — Django emails a six-digit code.
2. `POST /auth/signin-code/verify/` — the code comes back as a Firebase `oobCode`.
3. `accounts:signInWithEmailLink` on Google's Identity Toolkit turns that into an ID token and a refresh token.

The two tokens are kept in `expo-secure-store` (Keychain on iOS, Keystore on Android). The ID token lasts an hour, so `apiRequest` in `src/lib/auth.ts` retries once through the refresh token on a 401 — the same recovery the website does server-side. A code is used rather than the emailed link because a link can only sign in whichever browser the mail app opens, which on a phone is rarely the app.

## What is in the app

Five tabs, matching the website's mobile bar:

| Tab | Screen | Main endpoints |
| --- | --- | --- |
| Feed | `src/app/(app)/index.tsx` | `/feed/`, `/activities/<id>/reactions/`, `/activities/<id>/comments/`, `/investors/me/posts/` |
| Discover | `src/app/(app)/discover.tsx` | `/discovery/people/`, `/discovery/`, `/connections/requests/`, `/orgs/<slug>/follow/` |
| Messages | `src/app/(app)/messages.tsx` | `/conversations/`, `/conversations/<id>/messages/` |
| My profile | `src/app/(app)/profile.tsx` | `/auth/me/`, `/experience/`, `/investors/me/` |
| More | `src/app/(app)/more/` | organisations, network, notifications, opportunities, co-founder |

`More` holds what the bar has no room for, the same four destinations the website puts behind its own More button.

Everything outside `src/app/` is ordinary code: `src/lib/` wraps the API per feature, `src/components/` holds the three shared shells (`screen`, `detail`, `auth-screen`), and `src/constants/theme.ts` carries the tokens from `frontend/app/globals.css`.

## Builds

`eas.json` has two profiles: `preview` builds an installable `.apk` and an internal-distribution iOS build, and `production` builds a Play Store `.aab` and an App Store build.

```bash
npx eas-cli@latest login
npx eas-cli@latest init          # once, writes extra.eas.projectId into app.json
npx eas-cli@latest build --profile preview --platform all
npx eas-cli@latest submit --profile production --platform ios
```

`ios/` and `android/` are not in the repo on purpose — Expo generates them from `app.json` at build time. Configure native behaviour there or in a config plugin, never by editing generated folders.

Push and a development build need `npx expo install expo-dev-client`, then `npx expo run:ios` or `npx expo run:android`. Expo Go on Android cannot register for remote push (SDK 53 and later).

`eas init` (once, while logged in to Expo) writes `extra.eas.projectId` into `app.json`. Without that id the phone cannot fetch a push token. Store submission still needs your Apple and Google accounts: certificates, an App Store app, and a Play service account. Those are not in the repo.

## Not here yet

- **The full organisation editor.** More → Organisations shows the plan, the team, updates and roles, and can publish an update. The public profile, checkout and the data room stay on the website.
- **Creating an organisation**, which is still the website's flow.
