# Mobile business bookings and support parity — 2026-12-15

Implemented native Settings ? Business & bookings for customer/creator and business accounts. Business accounts can submit private licence documents and view review feedback/status. Customers request dates from active offers; both participants see history and can cancel or dispute eligible bookings. Business owners confirm and complete bookings, with completion unavailable before scheduled time. Resolved disputes show the support resolution.

Report a problem now uses /support/tickets rather than email. Includes categories, request list, messages, admin replies, user replies and reopening solved requests. Failed sends retain drafts. Pull-to-refresh, foreground refresh and periodic refresh retrieve updates. Activity links /settings/support/report?ticket=… open native conversations; /settings/business?offer=… opens the booking request screen.

Wall offers expose one booking action for nonowners on open business offers. Business offering/Buy & Sell publishing includes currency, positive integer total price and explicit truthful-pricing consent required by the existing backend.

No backend changes, dependencies or database changes were needed. The support ticket API does not support screenshot attachments, matching the current web ticket flow. Business licence uploads use its existing private multipart document API.

Validation:
- npm run typecheck passed.
- npm run test:business-support: 8 mocked API/component tests covering auth, payloads, private document multipart upload, native routes, failed-send drafts, admin replies/reopen, customer cancellation/dispute, business confirm/complete, and offer date requests.
- Activity component regression passed; settings API regressions passed.
- Full mobile suite is not green: failures include existing navigation mocks in business contacts, Discover and starter earnings; login test; circular imports; and Wall needs publishing mock. The identical circular imports were reproduced from committed HEAD sources. Other failures were not fixed or claimed baseline-verified.
- No emulator/device visual validation or live backend writes performed. Validate native date/file pickers and keyboard layout on iOS/Android before release.
