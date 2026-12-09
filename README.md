# OnlyMe mobile

Expo SDK 57 React Native app for the same OnlyMe backend used by the web frontend.

## Run

1. Copy `.env.example` to `.env.local` and set `EXPO_PUBLIC_API_BASE_URL` for your device.
2. Start the backend on port `3104`.
3. Run `npm install`, then `npm start`.
4. Scan the QR code with Expo Go, or press `a` for Android.

Expo Go and Expo CLI must normally be signed in to the same Expo account. Run `npx expo login` on the computer, sign in inside Expo Go on the phone, and restart with `npm run start:go`. If Expo's account service is unavailable, use `npm run start:offline` while the phone and computer are on the same Wi-Fi. If LAN discovery is blocked, use `npm run start:tunnel` after signing in.

For a physical phone, use the development computer's LAN IP instead of `localhost`, and allow the backend port through the firewall. Long-press the sparkle button in the Seen header to log out during this early milestone.

## Onboarding

The native welcome screen follows `frontend/src/components/onboarding/WelcomeCarousel.jsx`: four video cards, peeking neighbours, scroll-linked scale/opacity, a 760 ms cubic transition, 4.2-second auto-advance, and a separate vertical Gym/Surf/Food deck. The answer bubbles, crown/coin overlay, and eight-language welcome copy use the web assets. Videos and timers pause in the background and while choosing a language; reduced motion disables autoplay and animated travel.

Get started opens the video interest picker before registration, as on web. Swipe sideways for topics and vertically for clips, search topics/creators, and select 3–8 interests. Selections survive navigation and relaunch, transfer to the authenticated API after registration, and remain available if saving fails. Registration supports email or phone, validates birthday and minimum age on the server, and saves the mobile access/refresh session in SecureStore. Terms and privacy content is bundled from `frontend/src/components/auth/legalDocuments.json`; update the mobile copy in `assets/legalDocuments.json` when those documents change.

Media in `assets/onboarding` is copied from `frontend/src/assets`, and `topics.json`/`copy.json` are derived from the web interest definitions and locale files. Keep these copies aligned when changing the web introduction. `test:onboarding` verifies gesture boundaries, transition timings, media parity, and draft-to-account recovery. The bundled videos add approximately 31 MB before packaging compression.

The welcome footer remembers the last account's display details in SecureStore, with a forget button matching the web. Continue as opens sign-in with that account filled in when no active session is available; valid saved sessions still restore automatically.

Registration follows the mobile prototype: the saved-interest preview, paired name fields, inline legal links, and a `DD.MM.YYYY` birthday field. Username generation, normalization, validation and candidate generation mirror `frontend/src/utils/username.js`. Availability is checked after 400 ms using the public `/profile/username-availability` endpoint; candidates are verified before display, and cancelled or stale replies cannot overwrite current input. Signup still validates uniqueness on the server. The birthday is converted to ISO only after calendar and minimum-age checks.

Authenticated users load `/api/onboarding` before the main tabs. The server decides the resumable step: welcome, 3–8 interests, Personal/Creator/Business account type, professional category and business contact buttons, optional profile photo/status, suggested follows, eligible early-member ticket, then completion. Failed requests retain the current screen and can be retried. Photo access is requested only when the user chooses a photo. Choosing Creator does not grant creator verification or paid capabilities.

Account type and interests remain editable in native Settings; contact details are in Edit profile. Changes use the same database and APIs as the web frontend. The backend must include mobile registration tokens in its registration response.

Validate with `npm run typecheck`, `npm run test:onboarding`, and from `backend`, `node --test src/services/mobileOnboarding.test.js src/validators/onboardingValidator.test.js src/validators/authValidator.test.js`. The service tests stub persistence and do not require a running MongoDB. Device checks should cover a new account in each category, relaunch halfway through, denied photo permission, failed requests/retry, and changing account type and interests after completion.

### Mobile Google sign-in

The mobile app uses the existing Google web OAuth client and callback, then exchanges a one-time code bound to a device-generated verifier. Deploy the updated backend before testing the mobile button.

- Existing deployment referenced by `frontend/vercel.json`: `https://onlyme-backend-3uoh.onrender.com`.
- In Google Auth Platform > Clients > the web OAuth client, add `https://onlyme-backend-3uoh.onrender.com/api/auth/google/callback` to Authorized redirect URIs.
- On that backend, set `GOOGLE_CALLBACK_URL` to the same exact URI and retain the matching `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`.
- For a mobile build using that deployment, set `EXPO_PUBLIC_API_BASE_URL=https://onlyme-backend-3uoh.onrender.com/api`. Keep the backend and mobile API pointed at the same deployment/database; a localhost callback cannot be completed by a physical phone.
- Rebuild the development app after installing `expo-web-browser` and `expo-crypto`; its configured callback scheme is `onlyme://auth/google`.
- Apple sign-in remains disabled. Password login, recovery, terms/privacy, and account creation remain available.
- Accounts remembered before saved-login credentials existed must opt in once while signed in. The app offers this before logout if no saved credential exists for the account. No password is stored.
