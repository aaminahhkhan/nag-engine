# X chat: confirm completion and undo

Users can tell X "I finished Read a chapter", "Mark Read a chapter done", or "Undo completion of Read a chapter". X matches exact names only among pending/done tasks on the current profile day. It does not infer a future, skipped, bulk or fuzzy task from conversational text.

- A separate review displays the task name, status, routine/one-off, effort, schedule and duration. If several tasks share the same title the user must choose one; no default guesses. Saying yes in chat does not trigger the action. Keep unchanged cancels.
- The confirmation rechecks the same task ID, name, status and day against the current loaded Agenda. If the day changed or Agenda is not verifiable, confirmation is blocked. The existing canonical task toggle path, server reward ledger, flip-lock and notification cancellation behavior remain authoritative. No duplicate or custom completion RPC.
- X reports success only if the updated Agenda contains the exact desired status. If the change cannot be verified, X asks the user to refresh rather than automatically retrying or reporting a fabricated reward.

Core parser tests cover exact matches, duplicates, future and skipped exclusion, negation and bulk ambiguity. Chromium synthetic sign-in at 320/390/430px covered typed review, no write on yes, actual completion and undo routes, visible Agenda state, duplicate choice, future exclusion, cancel and mocked server failure. At 430px going over midnight in the Karachi profile while device is UTC disables a stale review. Narrow-phone screenshot inspected; two duplicate tasks with effort details and fully visible confirmation controls. No real accounts or production data used, and actual physical phone acceptance still pending.
