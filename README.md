# ZUARI Site (mobile)

Expo (React Native) app for site teams: sign in, see tasks, capture progress/issues/site updates with photos, works offline.
Talks to the ZUARI Next.js server over `/api/mobile/*` with bearer tokens.

## Run

```bash
# 1. the server (from ../zuari): npm run build && npm start   (port 3100, needs Postgres up)
# 2. the app
npm install
npx expo start
```

Pick a target in the Expo terminal: `a` Android emulator, `i` iOS simulator, or scan the QR code with Expo Go on a phone.

Server address: the Android emulator reaches your Mac at `http://10.0.2.2:3100` (default); iOS simulator uses `http://localhost:3100`.
For a real phone or production set it explicitly: `EXPO_PUBLIC_API_URL=http://<your-mac-ip>:3100 npx expo start`.
Release builds need `https`.

## How it works

- `src/lib/api.ts` request client, token in SecureStore, last good GET cached for offline reading.
- `src/lib/outbox.ts` offline queue. A capture is sent immediately; with no signal it is saved (photos copied into app storage) and retried on reconnect, app foreground and every 30 s. Each item has a `clientId` so the server ignores duplicates.
- `src/app/` expo-router screens: `login`, `(tabs)/` home, tasks, capture, more, and `capture/[kind]` (modal form).

## Release

`npx eas build --platform all` then `npx eas submit` (needs an Expo account, Apple Developer and Google Play accounts).
