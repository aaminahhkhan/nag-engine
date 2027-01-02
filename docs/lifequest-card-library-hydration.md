# Exact card selection after a cold reload

GitHub integration run 52472833166, signed-in shard 7 job 162331275194
failed at the 390px cold-reload test. Artifact 18127276732 shows the
Exam / Software testing card with “Practised MCQs”, after a request to
open the same-named Project / Software testing card. Both saved records
remained intact; the visible route was wrong, not the stored progress.

On a cold library entry the profile calendar can arrive after local
card data. The date/status chips change width and can shift the tap
targets before a touch finishes. The existing exact-card row controls
are now disabled during the initial calendar load and through the
settling layout frame, with a concise “Preparing saved cards…” summary.
The enabled handler additionally checks its current library state.
This keeps the existing cards visible and avoids letting a stale tap
open a neighboring card. Once an offline or unsuccessful calendar
load actually finishes, local cards can still be opened; unavailable
calendar status remains truthful. No card content, history, ID,
storage or progress write changes.

The retained regression saves separate project and exam records with
the same title, reloads, taps the exact project ID, asserts that the
detail kind is Project, and verifies its original multiline note and
surviving separate exam record. At 390px the actual profile fetch is
deliberately held after reload; the exact row must be disabled and
the preparing label shown before the fetch is released. The actual
touch then opens the project, not the duplicate exam. The full existing
history, edit/cancel, stale peer/day, duplicate and owner checks remain.

The adjacent exact next-step stale-source regression from hosted job
162346298974 is also covered. A source preflight verifies the original
card/step/day/zone before reading read-only task advice. If the advice
is invalidated by a peer change during the request, recheck the original
source and give the explicit stale-source message rather than silently
closing preparation. This retains the existing authoritative create
guard, never saves automatically, and adds no network write. The actual
320px fixture holds the lookup, changes the card from a peer and releases
it, proving visible refusal and no task write.
