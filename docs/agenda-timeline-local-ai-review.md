# Agenda timeline and optional local AI — review slice (2026-12-22)

This is a code increment against the 18 December main checkpoint, **not the complete promised app**. The full scope remains in FULL_VISION_INTEGRATION.md and LIFEQUEST_CHAT_REQUIREMENTS.md.

## Implemented in this change

- Agenda's Timeline uses the same task occurrences, linked study sessions, current prayer occurrences and dated project/exam cards. It groups dates and sorts by profile-local time. It never creates another task, reward, reminder or completion store. Tap to go to the relevant existing editor or screen; fixed future occurrences are not silently moved.
- Upcoming one-off pending tasks have the same Blue Hour action button as Today; other future entries no longer offer an unsupported Move operation.
- Chat defaults to its deterministic planner. If an eligible unresolved same-day task message is submitted with a configured private Ollama endpoint, the user can explicitly ask local AI or stay rule-based. Only the current message is sent. The response is limited to an editable, reviewable single unscheduled task for today (or a request to clarify). No model tool calls, auto-saving, paid API, memory upload, or fabricated scheduled time. Unavailable/invalid responses return to the existing offline workflow.
- Cancel and navigating away cancel the outstanding AI request; a stale result cannot write or open a draft. Model output is never executed.

## Local provider setup (optional; no live provider assumed)

Configure the existing Expo app's local build environment:
`EXPO_PUBLIC_OLLAMA_URL=http://127.0.0.1:11434` (or your own private-network Ollama address) and `EXPO_PUBLIC_OLLAMA_MODEL` (installed model tag). Neither is a secret. Leave both empty for rules alone. On a phone, localhost means the phone; a separate computer must provide a reachable private service. Web browsers may block mixed-content, private-network or cross-origin requests; configure your own trusted local endpoint and browser origin deliberately. Do not expose Ollama to the public internet. This integration does not ship a model or claim that a live model is installed.

## Evidence

The normal Profile & Settings screen now provides Optional local AI → Set up local AI. Enter the exact trusted local URL and installed model tag, optionally test the server’s model list, then explicitly enable it for this device/account. Test sends only a metadata GET; X still requests consent for each eligible current message, displaying the endpoint and model. Turn off local AI persists across reload and overrides build defaults. Local configuration is included in the explicitly selected device plans export and removed after confirmed account deletion. No Android-wide cleartext policy is relaxed; if HTTP is blocked, use a trusted HTTPS local endpoint or the deterministic offline planner. A test listing a model is not a live inference result.

Local timeline and AI tests: `npm exec --workspace mobile -- vitest run tests/localPlannerAndTimeline.test.mjs` (uses the app-compatible TypeScript resolver; six cases). Browser test scripts checked for JavaScript syntax. Existing UI smoke now exercises timeline at 320/360/390/430px, and signed-in browser QA checks consent, discard, and failure with synthetic AI responses. Existing CI is set to build Expo and run these plus previous browser/Android emulator checks. Those results must be inspected; no physical device, real Ollama response, or production connection tested in this workspace.

## Dec 23 — close inconsistent free-time and date-boundary paths

The quick suggestion and full-day preview previously disagreed: a pending fixed commitment without a duration could be ignored by quick suggestions, and a fixed task whose estimated end was in the past could be offered again as flexible work. The chat/Agenda quick path now distinguishes unknown start time and unknown ending, names the commitment, and leaves the gap alone. Timed tasks cannot enter the flexible recommendation pool. Quick recommendations stop at the profile-zone midnight, ignore stale/future occurrence dates, and never silently move or mark a task. The read-only day preview and travel/rest check-in use the same profile-date scope. Agenda work suggestions wait for both Agenda and study data; explicit rest remains available if either is loading or failed.

Tests: 419 core tests, both typechecks, real offline Agenda at 320/360/390/430px and typed check-in at 320/390/430px pass. Signed-in browser exercises the exact same unsized past commitment through Agenda and X chat, then restores the ordinary study conflict. This protects unknown commitments without guessing their duration; it does not implement automatic schedule movement or the remaining full time-window/medication constraint acceptance.

The earlier hosted 0ba6ec8 room suite failed in the reduced-motion 430px furniture check because it first waited for a speech bubble on opening the cupboard, although optional narration may now correctly be absent. The test now accepts a silent opening but still requires each physical coat/scarf/blanket inspection to produce its own distinct visible response; passed locally at four widths.
