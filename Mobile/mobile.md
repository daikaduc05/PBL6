# Mobile — Technical Document

**Project:** English Self-Study Platform (PBL6)
**Stack:** React Native · Expo SDK 58 · Expo Router · TypeScript · TanStack Query
**Platforms:** Android and iOS from one codebase (demo target: Android)

---

## 1. Scope

The mobile app is a **student client only**. It has the same features as the student side of the website; the editor and admin console stay on the web.

| Feature | Screen | BFF endpoint(s) |
|---|---|---|
| Register, log in, log out | `(auth)/login`, `(auth)/register`, Profile | `/api/auth/register`, `/api/auth/login`, `/api/auth/logout`, `/api/auth/refresh` |
| Forgot password | `(auth)/forgot-password` | `/api/auth/forgot-password` (the reset link in the email opens the website) |
| Browse lessons: category, level, search, infinite scroll | Tab **Bài học** | `/api/categories`, `/api/lessons` |
| Lesson detail: body, images, audio player, VIP gate | `lessons/[id]` | `/api/lessons/[id]`, `/api/media/lessons/[id]` |
| Favourites | Heart on lesson detail, tab **Yêu thích** | `/api/learning/favorites`, `/api/learning/favorites/[lessonId]` |
| Quiz: answer, submit, see score and correct answers | `quiz/[lessonId]` | `/api/quizzes/lesson/[id]`, `/api/quizzes/[id]/submit` |
| Attempt history | Tab **Lịch sử** | `/api/learning/me/attempts` |
| In-app notifications: list, unread filter, mark read, mark all, delete | Tab **Thông báo** (badge = unread count) | `/api/notifications`, `/api/notifications/[id]`, `/api/notifications/read-all` |
| Study-reminder settings | `notification-settings` | `/api/notifications/settings` |
| Profile: edit name, change password | Tab **Tài khoản**, `change-password` | `/api/users/me`, `/api/users/me/change-password` |
| VIP upgrade: VietQR code, copyable transfer details, wait for confirmation | `checkout` | `/api/payments/checkout`, then polls `/api/users/me` |

**Out of scope:** content authoring, moderation, user administration, statistics; push notifications (the web has in-app notifications only — push would need a device-token table and an Expo push channel in Notification Service); offline lesson download.

---

## 2. Architecture: the app goes through the BFF

Since PR #44 the five FastAPI services are not reachable from outside the Docker network and trust only requests that carry `X-Internal-Secret`. The app therefore calls the **same Next.js BFF route handlers (`/api/*`) as the website**, never a service directly.

```
Mobile app ──HTTPS──▶ Next.js BFF (/api/*) ──REST + X-Internal-Secret + X-User-*──▶ services
```

The BFF supports two ways of carrying the session:

| Client | Access token | Refresh token | How auth routes answer |
|---|---|---|---|
| Web | httpOnly cookie | httpOnly cookie | `{ ok: true }` + `Set-Cookie` |
| Mobile (`X-Client: mobile`) | `Authorization: Bearer` | body field `refresh_token` | the `TokenPair` JSON in the body |

`getSession()` in `Frontend/src/lib/session.ts` reads the Bearer header first and falls back to the cookie, and verifies the JWT in both cases — so every existing route handler serves the app unchanged.

---

## 3. Directory Layout

```
Mobile/
├── app.json                 # name, package id, plugins (expo-router, secure-store, audio)
├── .env.example             # EXPO_PUBLIC_API_BASE_URL
└── src/
    ├── app/                 # Expo Router — every file is a screen
    │   ├── _layout.tsx      # providers + auth gate (signed-out → /login)
    │   ├── (auth)/          # login, register, forgot-password
    │   ├── (tabs)/          # index (lessons), favorites, history, notifications, profile
    │   ├── lessons/[id].tsx
    │   ├── quiz/[id].tsx    # id = lesson id, same as the web route
    │   ├── checkout.tsx
    │   ├── change-password.tsx
    │   └── notification-settings.tsx
    ├── components/
    │   ├── ui.tsx           # Button, Field, Card, Badge, Chip, Banner, Loading, ErrorView, Empty
    │   └── feature.tsx      # LessonCard, FavoriteButton, AudioPlayer, VipGate, LessonBody
    ├── lib/
    │   ├── api.ts           # fetch wrapper: Bearer, 15 s timeout, single shared refresh, secure-store
    │   ├── auth.tsx         # AuthProvider: login / register / logout, session state
    │   ├── queries.ts       # TanStack Query hooks (same keys as the web hooks)
    │   └── theme.ts         # colours from Design/tailwind.config.mobile.js, formatters
    └── types/api.ts         # same shapes as Frontend/src/types/*
```

Styling uses React Native `StyleSheet` with the design tokens in `lib/theme.ts` (no NativeWind, to keep the build free of extra Babel/Metro configuration).

---

## 4. Authentication

1. Login / register post to the BFF with `X-Client: mobile` and receive `{ access_token, refresh_token, expires_in }`.
2. Both tokens are stored with `expo-secure-store` (Keychain / Keystore), never AsyncStorage.
3. `lib/api.ts` sends `Authorization: Bearer <access_token>` on every request.
4. On a `401` it calls `/api/auth/refresh` **once** (concurrent 401s share one in-flight refresh), stores the rotated pair and retries. If refresh fails, tokens are cleared and the auth gate returns to `/login`.
5. Logout revokes the refresh token through the BFF (best effort), clears secure storage and the query cache.

**VIP after payment:** the JWT `tier` claim only changes when a new token is issued. When `/users/me` reports `is_vip: true` after checkout, the app calls refresh immediately so Content Service stops masking VIP lessons.

---

## 5. Running the app

Prerequisites: the backend stack and the Next.js BFF are running (see the root `start_all.sh` or `docker compose`), and the phone is on the same Wi-Fi as the PC.

```bash
cd Mobile
cp .env.example .env        # set EXPO_PUBLIC_API_BASE_URL to the BFF origin
npm install
npx expo start              # scan the QR code with Expo Go (Android/iOS)
```

`EXPO_PUBLIC_API_BASE_URL` is the BFF **origin**, without `/api`:

| Where the app runs | Value |
|---|---|
| Phone on the same Wi-Fi | `http://<LAN-IP-of-PC>:3000` |
| Android emulator | `http://10.0.2.2:3000` |
| Anywhere, through the tunnel | `https://<name>.trycloudflare.com` |

Everything prefixed `EXPO_PUBLIC_` is inlined into the bundle — never put a secret there. Restart `expo start` after changing `.env`.

| Command | Purpose |
|---|---|
| `npx tsc --noEmit` | Typecheck |
| `npx expo lint` | Lint (includes the React Compiler rules) |
| `npx expo-doctor` | Verifies dependency versions match the SDK |
| `npx eas-cli@latest build -p android --profile preview` | Installable APK for the demo (needs an Expo account) |

---

## 6. Conventions

Same as the web: `kebab-case` files, `PascalCase` components, `useCamelCase` hooks, no `any`, query keys `["resource", params]`, Vietnamese user-facing copy, English code and commits. Lists that can grow use `FlatList`; every request goes through `lib/api.ts`.

---

## 7. Known Risks

| Risk | Mitigation |
|---|---|
| The phone cannot reach `localhost` | Use the PC's LAN IP or the Cloudflare tunnel URL (§5) |
| Quick-tunnel URL changes on every restart | Update `.env` and restart Metro, or use a named tunnel |
| iOS builds need a paid Apple Developer account | Demo on Android (Expo Go or an EAS APK) |
| In-app VIP purchase may breach store payment rules if published | Fine for an APK demo; a store release would move upgrades to the website |
