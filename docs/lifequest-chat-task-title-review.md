# X understands named tasks and routines without confusing the name with the schedule

31 December 2026 · issue #7 items 35–38, 61–62 · register groups 7–9, 39, 62 · review only.

## Actual failure and fix

During the preceding genuine signed-in monthly-plan test, the explicit request `Add routine: Cedar weekend review every Sunday and Monday starting on January 3, 2027 at 8 am for 15 minutes` was declined by the generic exact-time response. The ordinary editor could create the named routine, but X treated the word “weekend” in the title as leftover schedule wording. The task was not saved by the rejected chat request. The preceding [baseline record](lifequest-month-routine-summary.md#actual-baseline) deliberately used the normal editor, not a fixture-injected task.

The same actual request now opens the canonical editable task review with **Cedar weekend review**, Monday/Sunday, 3 Jan, 08:00, 15 minutes; the explicit priority and effort remain separate. Conventional weekday/cadence words can modify familiar deliverable names (review, report, notes, assignment, etc.) only once an explicit schedule has been parsed. Naked dates, relative/conditional wording, competing times, repeated weekday clauses, unclear start dates and invalid values still fail closed. An unqualified timing-like name isn't treated as a hidden routine. A single date-only request with such a title routes to the existing dated-task review without inventing a clock.

For more unusual names, the user can put **just the title** in straight or curly double quotes. The parser masks the leading delimited name before parsing schedule/metadata and restores it only when the entire remaining name matches the placeholder. The actual punctuation/words inside the name stay literal (including “at 7” and “important”); an outside ambiguous six is still resolved only by the existing AM/PM choice. Unclosed/mixed quotes, extra clauses, invalid metadata or separators refuse. This is explicit single task/routine authoring; it is not a general natural-language or arbitrary multi-line quoted-file grammar. The existing private/medical and ordinary reminder lanes, unrelated scheduling, multi-task review, explicit save and exact owner/date/reward protections remain distinct. No automatic save, guessed clock, new alert, completion, XP, Coins or Trust change occurs.

## Genuine credential phone evidence

The exact final signed-in web export ran at 320, 390 and 430 CSS px, with reduced motion at 430 and a mismatching device timezone. Each journey:

1. Opens the original timed repeating request in the real editable review and cancels; it does not send a creation write.
2. Authors the same named **untimed** rule in X, checks the target date, cadence, duration, effort/importance and explicitly saves. The fictional backend receives exactly one owner-scoped creation with those fields.
3. Uses the literal title `"Prepare at 7, Friday notes, important"` and a separately authored outside clock of six. Choosing PM opens the real review at 18:00, not 07:00; the name's “important” remains name text and the priority checkbox is false. An explicit save makes precisely one separate one-off.
4. Opens a date-only Daily review, checks the date, and discards. Malformed quotes, unresolved dates, competing clocks and conditional requests make no review or write.
5. Verifies the saved titles and schedule in real Agenda, reloads and reads the named routine again; at 430 a different credential owner cannot see either. Exactly two deliberate creation requests per journey, no other tracked task/reward writes, external calls or page errors, no horizontal overflow.

[320px narrow recurring review](evidence/task-title-review/timed-routine-320.png) · [390px exact date and clock review](evidence/task-title-review/timed-routine-390.png) · [390px quoted title and separate clock/effort](evidence/task-title-review/quoted-one-off-390.png) · [430px actually saved/reloaded routine](evidence/task-title-review/saved-routine-430.png). Inspected all four; the existing Blue Hour paper review retains a fixed primary action, visible selected days and readable warm/cool sections. The narrow view scrolls inside the sheet; the screenshots are actual running app output, not mockups.

The isolated credential backend intentionally models only **untimed new routine saves**. Timed new routine review/cancel is genuine; the existing canonical timed routine conflict and server guards are unchanged. The installed native chat scenario now independently verifies the explicit named recurring draft, date, clock, minutes and weekday selections and cancels before save. New installed verification and real-device/owner acceptance remain open.

## Exact local verification

- **10 genuine-credential browser journeys PASS**: the new author/review/save/refusal/readback test at 320/390/430, unchanged AM/PM clock-choice/reminder/practice tests at all three widths, unchanged dated list and selective-save tests at all three widths, and the existing real far routine/month summary at 390 (including independent unavailable-source retry and no writes after authoring).
- **1,543 core tests / 264 files**, **41 notification tests / 3 files**, **164 Python fixture/runner tests**, both exact TypeScript workspace checks, JS/Python syntax, credential manifest validation and Git diff checks passed. The new core cases cover exact types, literal metadata isolation, clipped/competing inputs and the same named-date/routine behavior. Manifest adds credential group 139 only; all 138 earlier groups structurally unchanged. Prior SHA-256 `9f6c0d0aaf48fc9b73573c5d721dfd79132a582a79775ab2a6ebc47b1ac16d8e`, final `3639ac25f057d95f471b8c5c0c099978d75520a998f3b457ba61d0c987023cff`.
- Three exact exports passed: signed-in QA web SHA-256 `f7265188086ad6089d8a4c8cce7ed4c78fff9dd1f34168ba4b9d9214726799c6` (actual credential journeys above); synthetic web `1e7a07c3e012c3a1fe82a1d65bca9ffb1175fbd5a4a255a3a61fabd5f9fc6c7f`; Android Hermes `7c7376e3b7be5a754b01e309fa8ae947ba0091f6e2a4c57ce4972e7af174661b`. Export is not an installed APK or a live deployment.
- No SQL, production data, backend migration, paid AI, other repository or main/private preview changes. All 62 full release and owner/physical-device acceptance groups remain open.
