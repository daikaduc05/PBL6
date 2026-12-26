# English Self-Study — Mobile (student app)

React Native / Expo app with the same student features as the website. Full design notes: [mobile.md](mobile.md).

```bash
cp .env.example .env     # EXPO_PUBLIC_API_BASE_URL = origin of the Next.js BFF, e.g. http://192.168.1.10:3000
npm install
npx expo start           # scan the QR code with Expo Go
```

Checks before a PR: `npx tsc --noEmit`, `npx expo lint`, `npx expo-doctor`.
