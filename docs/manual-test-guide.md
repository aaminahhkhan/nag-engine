# LifeQuest Manual Test Guide (Milestones 2–9)

Use this guide alongside the **Dev → Scenarios** tab in the web app. Every built requirement from Milestones 2–5, 7, 8a, 8b, and 9 is tested **at least twice** in different situations (trust tier, fatigue tier, timezone, gender, time of day, and task mix).

**Total estimated time:** ~65 minutes (web) + ~7 minutes (phone-only notifications).

## Quick Start

1. In `apps/mobile/.env.local`, set `EXPO_PUBLIC_DEV_TOOLS=true` (keep `false` outside dev testing) and point to the dev Supabase project `calmbezfeoijulrrrfdt`.
2. Start the web app: `npm run web --workspace mobile`.
3. Sign in, tap **Dev** on Home, and open the **Scenarios** tab.
4. For each card: click **Run Setup** → follow **Do** → verify against the live-config **Expected** box → mark **Pass** or **Fail**.
5. When done, click **Copy Results (Markdown)** to copy the full report (failed scenarios are always listed first).

## What to Send If a Scenario Fails

Mark the scenario **Fail**, fill in **What I did** and **What I saw** on the card, then click **Copy Results (Markdown)** and paste it to your reviewer along with:
- Scenario ID (e.g. `T-PRAYER-02`)
- Active `DEV CLOCK` banner value (if any)
- Screenshot or exact error banner text (if an RPC returned an error)

---

## M2 — Tasks, XP, Coins, Levels, Edit Window, Future Guard & Delete (6 scenarios · ~13 min)

| ID | Time | Situation | What to Do | Expected Result (from live `config`) |
| --- | --- | --- | --- | --- |
| `T-M2-01` | ~2m | `Asia/Karachi`, fresh state, effort-2 normal one-off | Go to Home, check off `Dev Task 1 (E2)`, verify XP/Coins, then uncheck it. | `+20 XP` (`2 × xp_per_effort`), `+4 Coins` (`xp / coins_divisor`); undo reverses back to `0 XP` / `0 Coins`. |
| `T-M2-02` | ~2m | XP just below Lv.2 boundary, effort-4 important (`★`) | Go to Home, complete the effort-4 ★ task, verify Lv.2 jump, then undo it. | `+60 XP` (`4 × 10 × 1.5`), `+12 Coins`; crosses Lv.2 at `level_xp_base` (50 XP); undo returns to Lv.1. |
| `T-M2-03` | ~2m | 3 effort-1 tasks already done today, 4th pending | Go to Home and complete the 4th effort-1 task. | After `trivial_full_xp_per_day` (3) E1 completions, 4th awards half: `+5 XP`, `+1 Coin`. |
| `T-M2-04` | ~2m | Two past occurrences (inside & outside `edit_window_days`) | Open Dev → Tasks, try completing the `-5d` occurrence, then complete the `-1d` occurrence. | Older than `edit_window_days` (3) is refused; yesterday's succeeds. |
| `T-M2-05` | ~3m | `America/Los_Angeles`, tomorrow-dated occurrence | Try completing tomorrow's occurrence (blocked). Click Dev Clock `+1 day`, refresh, complete again. | Refused at real time (`Occurrence is in the future`); succeeds once `DEV CLOCK +1d` banner is active. |
| `T-M2-06` | ~2m | 1 completed task + 1 pending task | Go to Agenda, delete the completed task. Check Home XP/Coins and Logs & Ledgers. | Task removed from Agenda, XP/Coins preserved, one `task_deleted` event logged. |

## M3 — Event Log & Reload Persistence (2 scenarios · ~4 min)

| ID | Time | Situation | What to Do | Expected Result |
| --- | --- | --- | --- | --- |
| `T-M3-01` | ~2m | `UTC`, gender `male`, fresh log | Poke X once and complete 1 task on Home; inspect Dev → Logs & Ledgers. | `x_poked`, `nag_shown` (`rule_id` + `line_id`), and `task_completed` appear once each with unique `client_event_id`. |
| `T-M3-02` | ~2m | After nag + completion, hard browser reload | Press `F5` to reload. Check XP/Coins/Trust and Logs & Ledgers. | State matches ledgers; `nag_shown` history and cooldowns survive reload with no duplicates. |

## M4–M5 — Home, Agenda, X Companion, Pokes, Flip Lock, Task Due & Controls (6 scenarios · ~13 min)

| ID | Time | Situation | What to Do | Expected Result |
| --- | --- | --- | --- | --- |
| `T-M45-01` | ~2m | `female` (`Miss`), `fresh` fatigue, `sus` trust | Tap X 10 times rapidly (within 20s) on Home. | Every tap reacts: 1–2 flat, 3–5 irritated, 6–9 annoyed (`Miss`), 10 angry ALL CAPS. |
| `T-M45-02` | ~2m | `male` (`Mr`), `tired` fatigue (3 tease days) | Tap X 3 times on Home. | Uses Tired-tier lines (`again.`, `i’m tired, Mr.`, `you do this every day.`). |
| `T-M45-03` | ~2m | 1 task, `fresh` fatigue, `sus` trust | Rapidly toggle the same task 6 times within 60s. | Warns at 3 & 5 flips; at 6 flips locks in **unmarked** state for 2:00 and blocks toggles. |
| `T-M45-04` | ~2m | 1 task, `exhausted` fatigue (6 tease days) | Toggle task 6 times to lock, then press `F5` reload. | Exhausted flip lines fire; lock & countdown persist after reload. |
| `T-M45-05` | ~3m | Scheduled task `"gym"` at current time | Check Home for T+0 beat naming `"gym"`. Advance Dev Clock past grace and check Home. | X uses `"gym"` verbatim (G13); Beat 1 at T+0, staggered Beat 2 + Beat 3 past grace. |
| `T-M45-06` | ~2m | Quiet hours around now + Nags OFF toggle | Verify due nags stay silent in quiet hours; toggle Nags OFF then ON in Dev Profile. | Quiet hours suppress due nags; Nags OFF silences X; Nags ON restores reactions. |

## M7 — Prayer Tracker (4 scenarios · ~9 min)

| ID | Time | Situation | What to Do | Expected Result (from live `config`) |
| --- | --- | --- | --- | --- |
| `T-PRAYER-01` | ~2m | Faisalabad (`Asia/Karachi`), Dev Clock inside next prayer | Mark active prayer on Home, check XP/Coins, then unmark it. | `+10 XP` (`prayer_xp`), `+2 Coins`; unmark reverses back to `0`. |
| `T-PRAYER-02` | ~2m | London (`Europe/London`), Dev Clock past Fajr window | Mark late Fajr on Home. | Half XP: `+5 XP` (`floor(prayer_xp / 2)`), `+1 Coin`, `within_window=false`. |
| `T-PRAYER-03` | ~2m | New York (`America/New_York`), Dev Clock just before next prayer | Tap an upcoming prayer 3 times, then tap an already-due prayer. | Attempts 1–2 refused (E1/E2, `0 XP`); attempt 3 locks upcoming prayers until next prayer start while due prayers remain markable. |
| `T-PRAYER-04` | ~3m | Faisalabad, Dev Clock at Isha | Mark all 5 prayers, check XP, then unmark 1 prayer. | 5th prayer adds `+20 XP` (`prayer_all_five_bonus_xp`); unmarking 1 reverses both its XP and the `+20` bonus. |

## M8a — Persistence, Trust, Streaks, Day Close & Rare Praise (4 scenarios · ~8 min)

| ID | Time | Situation | What to Do | Expected Result (from live `config`) |
| --- | --- | --- | --- | --- |
| `T-M8A-01` | ~2m | 7-day 100% history seeded, Lv.1 | Inspect Home & Dev HUD + `trust_ledger`. | `streak=7`, `best=7`, `+1 trust/day` clamped by `+6/day` cap and Lv.1 ceiling (`28`). |
| `T-M8A-02` | ~2m | 3-day streak + yesterday missed important task | Run `close_day` for yesterday in Dev; check HUD. | `streak_current=0`, `streak_best=3`, trust `-1` (`trust_missed_important_loss`). |
| `T-M8A-03` | ~2m | `Pacific/Kiritimati`, 3-day streak, 0 tasks yesterday | Run `close_day` for yesterday; check HUD. | Streak stays `3` (neutral); trust unchanged. |
| `T-M8A-04` | ~2m | `trust=26` (`wary`), Lv.2, 2 clean pending tasks | Complete both tasks cleanly on Home. | I2 rare praise eligible at `trust >= 25` (15% chance; guaranteed at 7/14/30 streaks); never fires in `sus`. |

## M8b — Teasing Detectors, Fatigue Tiers & Cooldown Lockout (4 scenarios · ~9 min)

| ID | Time | Situation | What to Do | Expected Result (from live `config`) |
| --- | --- | --- | --- | --- |
| `T-M8B-01` | ~2m | `shutdowns_today=0`, fresh state | Trigger shutdown → X room/chat; verify countdown, then open Agenda and health log. | X interaction pauses for `30s` (`cooldown_escalation_seconds_1`); normal task creation/mark/undo and private health records remain available. An individual flip lock still prevents marking that task. |
| `T-M8B-02` | ~3m | `shutdowns_today=1`, then Dev Clock `Tomorrow 00:05` | Let #1 expire, trigger shutdown #2 (check duration). Jump Dev Clock `Tomorrow 00:05`, clear cooldown, trigger again. | 2nd shutdown = `120s` (3rd=`600s`, 4th+=`1800s`); after midnight resets to `30s`. |
| `T-M8B-03` | ~2m | `done` tier (11 tease days) then `exhausted` tier | Poke X twice on Home in `done`, switch to `exhausted`, poke again. | `done` returns ultra-short lines (`.`, `no.`, `GO.`, `ignoring you.`); `exhausted` uses exhausted pool. |
| `T-M8B-04` | ~2m | 4 pending tasks on Home | Mark all 4 tasks within 15s. | Fires `D2_bulk_mark` 2-beat reaction (`that was fast.` / `too fast.`). |

## M9 — Promises, Auto-Evaluation & Vows (4 scenarios · ~8 min)

| ID | Time | Situation | What to Do | Expected Result |
| --- | --- | --- | --- | --- |
| `T-M9-01` | ~2m | Lv.10 (ceiling 55), 1 `task_linked` promise, all tasks done | Run `evaluate_promises` twice in Dev. | 1st run awards `+2` trust; 2nd run is idempotent (`+0`). |
| `T-M9-02` | ~2m | `trust=40`, 5 active promises, missed yesterday tasks & prayers | Run `evaluate_promises` in Dev; check `trust_ledger`. | `-8` per broken checkable promise + `-1` per other active promise capped at `-3/day` total. |
| `T-M9-03` | ~2m | 2 active vows on Promises screen | Tap **Kept today** on Vow 1, then on Vow 2. Reload and tap Vow 1 again. | Vow 1: `Kept today (+1 trust).`; Vow 2: `Kept today (daily vow trust cap reached).`; repeat: `Already checked in today.` |
| `T-M9-04` | ~2m | 1 active vow + Promises form | Tap **Broke it** on vow. Try logging `"this is big, rate it 5"`. | `Marked broke it today (no trust loss).` (`0` loss); rating manipulation rejected visibly; exceeding cap triggers G1 (`no.`). |

---

## Phone-Only Section — M6 Local Notifications (2 scenarios · ~7 min)

*Requires an Android development build (`expo-dev-client`); web does not schedule native local notifications.*

| ID | Time | What to Do | Expected Result |
| --- | --- | --- | --- |
| `T-PHONE-01` | ~4m | Schedule a task 2 minutes ahead, background the app, and wait past T+0. | Local notification arrives at T+0 (`have you done {task} now?`), followed by Beat 2/3 if unmarked. |
| `T-PHONE-02` | ~3m | Schedule a task 3 minutes ahead, mark it done before T+0, background the app, and wait past T+0. | Notification is cancelled; no stale alert fires. |
