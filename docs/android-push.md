# Network — Android push delivery

## Source ownership
- Core: `database/network/0012_android_push.sql`, migration commit `c11ccc78e5614846c622fb9ab7906166546c29a3`. Existing notifications and messages remain authoritative. The migration introduces device subscriptions and a persistent delivery queue; it does not backfill old events.
- Network gateway: `api/network/src/pushDelivery.ts`; registration derives the profile and session from verified Core identity. Expo receipts and bounded retries are processed by the scheduled handler. Current provider sessions may receive push outside the two-hour validation window; revoked, suspended or inactive sessions cannot receive new deliveries.
- APK: `frontend/app.config.js`, Android-only provider, existing notification settings, Expo SDK 58 dependencies and npm lock. Consent is explicit, stored per account on the installation; no business data is stored locally. Deep links are account checked; server APIs still enforce authorization. Lock-screen text contains no message contents or names. A message notification opens its chat; other notifications open the existing feed. Existing event category preferences are respected; the device switch also controls message alerts. No separate messages preference has been introduced.
- Web Push and iOS/APNs delivery are outside this first Android transport.

## Activation checklist (not yet executed)
1. Register Firebase Android app with exact package `com.jenlow.network`. Configure `google-services.json` through the EAS build file variable `GOOGLE_SERVICES_JSON` or the ignored local file `frontend/google-services.json`. Upload the FCM v1 service account credential to the existing Expo project (never commit that credential). [Expo FCM setup](https://docs.expo.dev/push-notifications/fcm-credentials/).
2. Review and apply only the additive Core migration after backup and isolated validation. Never replay historical migrations. Keep delivery disabled during the migration.
3. Enable Expo enhanced push security, configure the Expo push access token as the Worker secret `EXPO_PUSH_ACCESS_TOKEN`, then activate `EXPO_PUSH_ENABLED=true`. Configure the Network gateway's scheduled trigger for a one-minute delivery cadence after verifying the migration. Without the flag and credential, registration and sending remain disabled. No cron has been added to the live Worker in this change.
4. Resolve existing Expo SDK dependency compatibility diagnostics before release. Validate reproducible npm installation, TypeScript, Expo prebuild configuration and all frontend and Core security checks.
5. Produce the Android APK with the existing EAS preview profile (`cd frontend && eas build --platform android --profile preview`). Install on a physical Android device with Google Play services; enable the device switch in Settings.
6. Verify real account A → B messages, contact invitations, accepted invitations and collaborations while B's app is backgrounded or normally closed, preference changes, logout and account switching, permission revocation, provider receipts and correct deep linking. Android force-stop and OS notification restrictions may prevent delivery. A provider receipt confirms handoff, not device display.

No production migration, FCM credential or real device notification is claimed by this implementation.
