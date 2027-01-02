# Selected Agenda task and routine promises

In Promises → Tasks → One saved task, the user can select a real pending one-off (today or upcoming) or an active weekly routine. The searchable selection displays distinct saved identities with their dates or repeat days, including same-name tasks. It never creates a new task. The explicit review follows the task ID through date edits, not matching text. The stored title is a snapshot of the reviewed name.

The server checks the same current owner, calendar, task ID, kind and title before accepting the existing exact request receipt. A one-off must still have a pending eligible occurrence. A changed or removed target returns a definitive stale result; no promise or receipt is written. The same calendar lock serializes selection with task edits/deletion. It remains one active task-check contract per owner, so overlapping checks cannot multiply Trust.

Evaluation uses the original settled profile-day evidence only for that task. Completions before creation and undone ticks cannot count. Missing occurrences create no result. A one-off becomes kept/broken after a real final result; a routine remains active until ended. A carried-forward successor is a new task identity and is not silently substituted. History remains immutable. Existing all/count contracts and prior receipts are preserved.

## Legacy result safety

The unused legacy manual result endpoint previously accepted arbitrary self-reported checkable results. It now refuses those, and permits current-profile-day vows only through the existing canonical check-in. Direct old-client calls share the same daily positive vow cap, including legacy positive gains; missed voluntary vows do not incur losses. Historical results are not rewritten.

## Evidence

- 588 core tests and both typechecks; full-migration isolated PostgreSQL exact owner, duplicate and capacity, selected same-name task, undone task, no missing day penalty, one-off final result, manual result/refusal and vow cap passed.
- Synthetic signed-in browser 320/390/430: actual selection with duplicate names and weekdays, wrong target, one-off selection/cancel, exact review, save/reload, account switch and existing count/lost response regression. Narrow selection and review inspected.
- Real concurrent selected task deletion test added to hosted PostgreSQL workflow; pending exact result. No production migration, deployment, owner acceptance or physical-device evidence.
