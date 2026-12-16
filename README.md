# Multi-Posting

Personal iOS-first app (Expo / React Native) that publishes one video from the Photos library to several
Instagram professional accounts and YouTube channels through their official APIs.

Status: early development. Not affiliated with Instagram, Meta, YouTube or Google.

```bash
npm install
npm run check        # typecheck + lint + tests
npm run scan:secrets # run before every commit
npx expo run:android # local development build
```

No secrets belong in this repository. OAuth client IDs are configured through EAS environment variables.
