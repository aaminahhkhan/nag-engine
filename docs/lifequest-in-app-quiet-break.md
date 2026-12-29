# Take a device-local quiet break from X

## User journey

The earlier actual signed-in 390px review build could only return a generic answer to “Pause X for 30 minutes”. Quiet hours are fixed wall-clock hours and the existing X reminders switch also affects phone task alerts; neither is a temporary in-app break.

The new path is explicit: in Chat, say “Pause X for 30 minutes”, “Mute X for an hour”, “Take a quiet break from X” or “Resume X”. Quick actions also provides an editable example. The exact natural intent opens the existing Settings reminder section with the requested supported duration selected, but does **not** write before confirmation. Other durations receive a specific choice, unrelated planning or medication requests are not interpreted as a pause, and an unsaved chat review is not discarded.

Settings offers 15, 30 or 60 minutes, with the immediate Pause confirmation separated from profile Save. A compact sage status strip on Home, Agenda and Chat shows how long remains and lets the owner end the break. The other Settings sections, phone-alert status, quiet hours, intensity and existing profile switch remain independent. Direct pokes and ordinary user-initiated Chat still respond subject to the existing global reminder/lock and cooldown rules. A break never edits a task, marks work complete, moves a deadline, changes rewards/Trust, changes a phone-alert category or grants notification permission.

## Correctness and privacy

- The single stored record uses the exact account owner, version and selected elapsed-time duration. It is device-local AsyncStorage, not a new server table or cross-device mute. Reopening and process restart revalidate the exact same record; expiration requires no hidden write. The same owner record is included in explicit device-plan archive/deletion, not another owner's.
- The bounded timestamps use actual elapsed milliseconds from the device wall clock, independent of profile calendar zone. Ambiguous or invalid/corrupt data fails quiet and gives an explicit check/reset route. A detected backward clock shift before the recorded start also remains quiet until review. Focus and foreground restoration re-evaluate the current time.
- An exact guarded compare-and-set protects local writes; web storage events invalidate cached state in another tab. Web Locks serialize local commits when available. A stale or unsuccessful save does not claim success.
- The same existing nag presentation/claim gates reject unsolicited rules while paused, clear interrupted speech and discard held reminders instead of replaying them after the break. Only explicit poke responses and direct lock feedback can pass the new presentation-only gate. Other existing off/quiet/cooldown/background and protected-surface checks remain authoritative.
- Explicit chat rest and exam prompts consult the new gate too. At expiry, the current existing eligibility logic is resumed; a new eligible cue can be shown, not a queued backlog of suppressed cues. Nothing is uploaded or sent to a model when starting the break.

## Verification

The new credential and synthetic browser journeys use only fictional owners and loopback fixtures. The credential test verifies exact selection, local persistence, independent profile setting, absence of reservations while paused, Agenda availability, explicit end, expiry and owner isolation. The synthetic test verifies a due phase during protected Help, direct poke response during the pause, cold reload, no stale held cue, ordinary fresh due cue after expiry, and explicit reset of a corrupted device record at 430px. The 320/390/430px review layouts use visible accessible choice controls. Native quick-tools acceptance now includes the actual selected radio, cold restart and End break; installed Android results must be recorded separately from a local Android export.

### Local evidence — 29 Dec 2026

- Final exact credential web bundle SHA-256 `a67bed78c298f786c816217c245bd2607e8b4cbaf15b4bd2175f9504962c78cd`.
- Final exact synthetic web bundle SHA-256 `745b4b54107b31d232258b38cbe1fb893a175202d3fa6374a70ad1729e808610`.
- Local Android Hermes export SHA-256 `e560c4b4e02ec95f46642ce36b20af3e751d0818f53d85f8aa0280c22c692be1` (bundle only, not installed-device proof).
- Both TypeScript checks passed, 1,313 core tests / 218 files, 34 notification tests / 3 files, 113 fictional fixture/partition tests, and JS/Python/JSON/YAML/diff syntax checks.
- Exact new credential and synthetic UI journeys passed 320/390/430px. Inspected real review screenshots for all three sizes; 44px duration choices, complete visible selected-action panel and fixed Done footer. The 390px Home strip preserves the navigation and today's tasks. No fake visual mockup is used as product evidence.
- Initial browser runs exposed a genuine direct-poke priority conflict, fixed so an unsolicited due task cannot replace a user-requested poke during a quiet break. Initial credential and synthetic verification subsequently needed exact native-web switch and expanded-state selectors, not weaker assertions. The final exact builds pass those checks.
- Adjacent exact tests: normal nag, saved-promise and prayer presentation, foreground deferred reminders, and independently reserved overdue cue/receipt across 320/390/430px passed. Initial daily check-in Settings run lacked the workflow's explicit fictional check-in flag and consequently rejected writes; rerun with that same workflow flag is reported separately below. Nothing on main, the private preview or a production account is changed.
- Daily check-in Settings rerun with the workflow's exact fixture flag passed all three widths (clean/dirty controls, validation, changed-field-only save, cold reload and independent clear). Grouped Settings peer/CAS and exact save-and-retry also passed 320/390/430px.
- Exact final existing compact Chat action search, keyboard categories, review/game/memory/AI, history and latest-message journey passed all three widths. Total final local browser evidence: 27 width-specific journeys plus four separate saved-promise off/quiet/unconfirmed and prayer presentation checks. No hosted/installed/physical-owner completion claimed.
