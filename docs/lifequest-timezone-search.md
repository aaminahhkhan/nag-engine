# First setup and calendar review: choose a real time zone

## Reproduced through the real entry points

The preceding exact review commit `a49205c9eb744f4d73f98a3510f73f9da789e9a2` passed the 13 actual fictional-account owner-day (320/360/390/430), guest-to-account, unfinished-setup recovery and login/isolation journeys. It also passed the existing synthetic account onboarding and calendar preview/apply tests. But a new person typing a city rather than an IANA identifier had no choice to select. Typing `asia/karachi` during ordinary signup appeared valid to JavaScript Intl, then the actual client profile PATCH failed with HTTP 400; using the exact spelling succeeded. The ordinary Settings review allowed `America/new_york` to reach a real rejected RPC. Both were reproduced at 320/390/430 using the narrow fictional HTTP contract with case-sensitive zone lookup. Separate isolated migrated PostgreSQL tests verify the genuine existing case-sensitive guard and review RPC; failed lowercase inputs do not complete setup/change the profile. No schema or production data changes.

| Preceding setup and review | Final explicit selection |
| --- | --- |
| [Lowercase setup refusal, 320](evidence/timezone-search/before-setup-rejected-320.png) | [Search Faisalabad, choose Karachi, 320](evidence/timezone-search/city-choices-320.png) |
| [Rejected review, 390](evidence/timezone-search/before-review-rejected-390.png) | [City search in Settings, 390](evidence/timezone-search/settings-city-390.png) |
| Exact spelling required, but no chooser | [Explicit canonical choice, 430](evidence/timezone-search/canonical-choice-430.png) |
| Raw text or common zone chips | [Bounded country search, 430](evidence/timezone-search/many-matches-430.png), [actual calendar comparison, 430](evidence/timezone-search/exact-review-430.png) |

## Implementation and guardrails

- Shared offline catalog: public-domain IANA tzdb 2026c `zone.tab`, `iso3166.tab`, `tzdata.zi` (419 city/country rows and 598 exact identifiers/links); search normalized words and curated alternate city names, with at most six visible choices. Faisalabad, Lahore, Islamabad and other authored Pakistani aliases return Asia/Karachi. Ambiguous Hyderabad can return both Karachi and Kolkata; neither is auto-selected. Broad country matches disclose the count and ask for refinement. Results must be supported by runtime Intl; exact-case named aliases and exact newer runtime-canonical zones can be used, but the existing server's timezone database remains authoritative.
- General runtime handling of previously saved profile zones is unchanged. Only new profile setup and proposed review use the stricter exact-case name validation. No raw offsets, guessed clocks, location permission, network geocoding or private data transfer.
- Setup and Settings use the same accessible, contrasting paper suggestion chooser with at least 44px rows, explicit choice and keyboard focus restoration on web. The Settings input stays in the same card position as common shortcuts yield to matching results; invalid-choice feedback is readable on the dark shell (4.5:1 minimum tested). The normal reviewed timezone apply pathway and pre-existing calendar/alert safety guards remain in place.
- Suggestions modify a draft only. Choosing or editing a different target invalidates an existing comparison. Setup keeps reminders explicitly off unless chosen; Settings requires a separate review and confirmation/save. Ordinary back retains the saved profile clock. No automatic schedule write, permission request, reminder, reward or profile migration.
- The broader actual owner-day screens are not replaced: [reviewed first plan](evidence/timezone-search/first-plan-320.png), [Home respects rest](evidence/timezone-search/home-rest-320.png). Existing first-plan, ordinary Agenda, study, project, care, check-in, account isolation and recovery remain part of actual end-to-end regression.

## Verification

Exact final credential browser: four independent normal signup/Settings cases at 320/360/390/430. A Pakistan city query and lowercase zone are rejected locally until explicit canonical selection (no invalid PATCH). 430 keyboard Enter and focus return; selected choice fits a 44px minimum target. Exactly one successful normal setup PATCH with Asia/Karachi and alerts off. Settings rejects the invalid/lowercase proposal before RPC; explicit New York choice alone makes no request, explicit Review gives exactly one successful read response for America/New_York; a broad US query exposes six out of 29 choices without auto-selection, resets the comparison, and London/back preserves the original saved clock. No apply request or external network, and no page error.

Adjacent regression uses the same final exact source: owner-day 320/360/390/430 (23 logged stages per width), guest journey, damaged setup recovery, and actual sign-in/signup isolation each 320/390/430. Synthetic account setup 1 and existing timezone review/apply each 360/390/430 (including fixed instants, DST, private/medication plans and uncertain reviewed save retry); offline setup four widths plus Agenda time-zone journey at UTC, Asia/Karachi, and America/Los_Angeles browser clocks. The first intermediate Agenda test mistakenly used the non-fixture synthetic web variant; reran it on the exact offline variant used by the integration workflow, retaining all original assertions.

**31 final distinct browser scenarios pass**: 17 actual credential (4 new timezone, 4 complete owner day, 3 guest, 3 setup recovery, 3 auth), 7 synthetic account/calendar review/apply, 7 offline (4 onboarding and 3 device-zone Agenda contexts). The 13 preceding credential regression cases, 3 preceding exact failure reproductions, 7 preceding synthetic cases and intermediate repeats are separate evidence, not counted again.

- Core: 1,656 tests / 279 files (includes three new chooser tests).
- Notifications: 49 tests / 4 files; full final Python fixture/partition/native-policy discovery 168 tests. Both TypeScript checks, final mobile typecheck, Python/JS syntax, exact git diff and four exports pass.
- Isolated migrated PostgreSQL: `calendar-mutation-guard-smoke.mjs` and `profile-timezone-review-smoke.mjs` pass. The exact-case denial is tested on the real release SQL, not just a fixture. Existing guards on direct mutation and pending/settled/history scope retained.
- Credential manifest group 181 appended; first 180 entries exactly unchanged, manifest plan and full Python checks pass.

Exact final SHA-256:
- credential web JS `e408fea1fd96dd8ac4be45639cdccbc4a2d9dd8143e9bc857a8f75ec95049570`
- synthetic web JS `38617c735e0e1944d2032d5ee40a9da797de5477967b9141010c5b31789d4025`
- offline QA web JS `35a9a15f68cbb604e9df0226158a39ec8968c4bd03ab9061f51c7745c7b0e476`
- Android Hermes `3ee74d373067bddc442d2128946c33213c1b041ccdbeb3db14cea8bec7826cd6`
- credential manifest `bcbb887a16ad0cc98630ae666b5ee1360e0accee2d82e6834f6872a9d6dc2010`


No change to Room source/art, main, private preview, production, or other repos. All 62 groups remain open for full owner/physical-device/deployed release acceptance. Current native script checks exact lower-case selection in real setup and a proposed city in ordinary Settings, where leaving without apply preserves UTC; installed execution is pending. Local artifacts are in `../lq-owner-day/` (baseline logs/screenshots, final logs/screenshots, final exports, SQL and typecheck logs).
