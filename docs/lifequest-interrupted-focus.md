# Interrupted focus: keep the minutes you actually used

LifeQuest's private **local card or Agenda study** timer can be ended early. This is intentionally separate from the server-timed Focus & earn economy.

- Start the existing focus timer or open a planned study block. Pause/resume remains available. After at least one whole active minute, End early freezes the timer. No history, task check, reward or alarm is written.
- Early finish uses the stored unworked milliseconds; time spent paused is excluded and partial minutes round down. The last active instant is the recorded pause time or the actual early-stop instant. The timer retains its original zone.
- A legacy paused timer without a known pause instant must be resumed before ending early. A stopped timer may be reviewed after reload or intentionally discarded, but cannot be resumed.
- Review elapsed time displays actual whole active minutes out of the intended duration, and the actual last-active profile date. Keep a focus-only note, explicitly record separate study history or choose a ready project learning step. None of these checks off a planned study block, completes a learning step, or mints Coins/XP/Trust.
- Confirming creates one existing private progress record with original intended minutes and actual recorded minutes, preserving all previous records. The existing owner-scoped storage guard, exact timer snapshot and reviewed local-calendar guard reject mismatched edits, changed credit choices, stale timestamps and duplicate confirmation.
- The plan remains visible and unchecked even if it was the source of the timer; no remaining work is inferred, rewritten or automatically rescheduled.

The full-length timer still works as before, including the reviewed exact planned-study credit option. Early finish does not change task, focus rewards, notification or production policy.
