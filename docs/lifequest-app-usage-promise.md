# Selected-app promise — Android implementation checkpoint
Status: policy code tested, **not yet a working Android monitor**. Do not present it as enabled or grant trust based on it.

The catalog's G4/G5 requirement is a voluntarily selected app, not whole-device surveillance. At 20 minutes of actual selected-app foreground use X can warn once; second at 30 minutes, quiet for one hour. An absence shorter than 60 seconds does not reset the episode, but does not count as use. Sustained departure within three minutes of an actual warning can produce a response; a stale or unknown observation cannot. No force-closing other apps.

## Implemented
`packages/core/src/promises/appUsageSession.ts` is the pure policy. It accepts only an explicitly enabled single package and already-filtered observation window. It rejects permission revocation, unknown boundaries, stale or incomplete coverage, malformed overlaps and unrelated packages. Only actual warning delivery receipts suppress subsequent warnings; no duplicate stop response once acknowledged. An older rolling observation can establish a reset only with fully observed selected-app absence for a minute. Invalid/unknown observations never create trust events, and this module performs no device reads or cloud mutations.

The normalized event adapter in `packages/core/src/promises/appUsageObservation.ts` converts known selected-package foreground transitions into spans; unknown initial state, contradictory transitions, gaps and unavailable permission produce an unavailable observation instead of zero. Four additional tests exercise conversion, policy integration and invalid evidence. Seven policy tests cover 20/30-minute thresholds, five-second dodge, minute reset, receipt deduplication, quiet hour across sessions, true/false stops, permission revocation, invalid evidence, cutoff and later bounded rolling queries.

## Next implementation gates
1. Use the local Expo module approach for this app's Expo SDK 58, with explicit permission disclosure and a user-initiated Android Usage Access settings handoff. Android 15/API 35 supports package-filtered `UsageEventsQuery.Builder.setPackageNames`; do not enumerate installed apps or query all app packages for convenience. For older Android, evaluate whether a selected-package-only read can be guaranteed before enabling; clearly show unsupported rather than claiming monitoring exists.
2. Native observation must prove event continuity and boundaries, handle activity lifecycle/multi-window ambiguity, locked screen, reboot, missing data and clock adjustments, and return only the chosen app's intervals. Unknown periods are unavailable, not zero usage. No historical read before opt-in, no screen content or overlay/accessibility access, no general device usage history.
3. Provide a visible, optional local promise configuration and stop/revoke action, scoped to the signed-in account and selected package. Pair the UI with a real Android fixture and permission-revocation tests. Account changes and disabling stop observation and cancel warning work; no cross-account or background monitoring without the user's own opt-in.
4. A live warning while another app is active needs a user-visible, permitted Android mechanism and confirmed notification permission. Android 14+ foreground service types and Google Play eligibility need review; do not misuse an unrelated foreground service type or bypass platform controls. An on-return usage review is not a live warning. Only actual notification delivery is a warning receipt.
5. When verified, use contextual human lines and explicit opt-out; no proof of successful promises from unsupported or partial usage. Keep server trust effects separate and guarded by the canonical ledger rather than arbitrary client usage claims. No automatic cross-promise penalty from uncertain local evidence.

Primary platform references:
- Android UsageEventsQuery.Builder: https://developer.android.com/reference/android/app/usage/UsageEventsQuery.Builder
- Android UsageStatsManager: https://developer.android.com/reference/android/app/usage/UsageStatsManager
- Android UsageEvents.Event: https://developer.android.com/reference/android/app/usage/UsageEvents.Event
- Android foreground service types: https://developer.android.com/develop/background-work/services/fgs/service-types
- Expo modules configuration: https://docs.expo.dev/modules/module-config/
