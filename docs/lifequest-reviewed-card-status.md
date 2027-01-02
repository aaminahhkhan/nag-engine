# Review whole-card completion and reopening

Crosswalk issue #7 groups 35/41; full chat requirements §4; register planning/intent groups 20 and 39. This is a real card-level status transition, not a release-complete claim.

The previous exact 8a472e34 credential build immediately toggled the card on one normal Overview tap. With an active project and an exam sharing the name, “I finished project Cedar status” reached an unrelated Agenda task lookup and did not open the card. Baseline browser 390px confirmed both and actual local bytes.

## Actual routes

- Cards → exact exam/project → Overview → Mark complete or Reopen → focused review. Back/Cancel leaves the stored card unchanged.
- X Chat → “I finished my Networks exam”, “Mark project Portfolio complete”, “Reopen exam: Networks”, or Study quick action “Review card status”. Exact card kind and name (or explicit card name across kinds) are checked; duplicate matches require a choice. No fuzzy match, generic yes, archive/restore or automatic completion. A card already in the requested state does not write another receipt.
- The same focused panel shows the card identity, current/target status, retained progress records and applicable study/learning checks, deadline, relevant saved state and any remaining work. Sage summary, warm-gold remaining-work warning and a wide berry primary confirmation in a fixed dock distinguish reviewed action from secondary Cancel. The card remains accessible in the completed library, not archived or deleted.

Existing blockers remain: active or paused focus session, unfinished learning steps or linked pending study cannot be closed. Readable warnings and a disabled confirm explain exactly why. Unlinked pending study may stay saved while the card is complete; it is not checked. Saved original records, dates, check-in date, note/evidence/recall, chapter status, next step, task links and completed history remain intact. Explicit reopening reactivates the card's planning status but drops old pending study clocks/alerts (including legacy pending clocks) with a visible warning and a receipt, not silently rearming old notifications. Completed-session history is unchanged. X check-in date remains as authored and may resume if its actual saved day is due. No Agenda task, study checkbox, earned XP, Coins, Trust, model or cloud mutation.

The reviewed transition reuses the exact owner-local card document compare-and-set (including browser cooperation lock), guarded against foreign owner, wrong profile calendar, changed bytes/card, duplicate IDs, active draft and repeated status. Ordinary entry first verifies the saved library; X verifies it before navigation. A focused review independently checks the actual profile day every second while visible and again on foreground; expiry is sticky until it is closed. Final save also verifies the day directly. Reserved commands store only a generic chat review marker and clear the unsent private draft; explicit local AI does not accept the reserved request. Missing, archived, malformed and unverified records are not substituted.

## Verification and limits

See the continuation ledger for exact final browser journeys, bundle hashes, core and native fixture results. The hosted installed Android evidence phase includes a real typed closure/reopen/cancel through an authored project and the ordinary review; actual new native install results and all physical-user/release acceptance remain pending.
