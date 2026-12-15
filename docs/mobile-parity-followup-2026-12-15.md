# Mobile parity follow-up — 2026-12-15

Added a native moderation appeal screen using POST /appeals, preserving the statement on failure, preventing duplicate submission and showing success. Activity links resolve /appeals/MessageReport/:id and /appeals/PublicationReport/:id.

Added native destinations for profile editing, account/security preferences, notifications, content preferences, Direct Access, privacy settings and About. Privacy links open Settings at the privacy section. Notification links open the notification sheet. Existing screens and permissions remain responsible for their own actions.

Business dashboard adds verification/bookings beside the offer/contact shortcuts. Offering links now open the Offering composer directly rather than the category picker.

Wall voice drafts can be transcribed and translated using the existing voice APIs. Users choose the target language returned by the server; transcript and translations are included in the publish payload. Published voice notes with transcripts expose translation controls. Editing a transcript invalidates previous draft translations. Errors preserve the original copy. No transcript is translated automatically or in the background.

Language infrastructure reuses the web catalogue, with 1,981 source-matched UI entries and new appeal/booking/voice labels across Arabic, Russian, Ukrainian, Spanish, Portuguese, French and German. English is the default. The saved session language initializes the runtime and language selection applies immediately. The Babel transform localizes matched source-authored UI literals and labels only; API values and user content remain unchanged. Text and layout primitives support Arabic writing/layout direction and preserve centred text and explicit layout directions.

Translation limitation: this is not complete copy coverage. Unmatched strings, dynamic labels, and server messages retain English fallback. Do not describe the entire app as fully translated. A subsequent translation pass must cover those strings and test each locale on devices. The catalogue generator depends on the sibling frontend source and should be run from this monorepo after adding catalogue-backed copy; the generated JSON is bundled locally and needs no runtime web assets.

Validation: 12 mocked business/support/appeal/voice API and screen tests passed. Mobile TypeScript check passed. All mobile TSX files compiled through the Expo preset/localization plugin. Android JavaScript/Hermes export succeeded (1,263 modules). No emulator, physical-device, or live-database testing was performed. No backend edits or dependencies were added for this follow-up.

The previously documented broader-suite failures remain outside this follow-up. Device QA should include Arabic layout, screen readers, notifications opening the correct sheet/conversation, voice recording/transcription/translation and rejected appeal retries.
