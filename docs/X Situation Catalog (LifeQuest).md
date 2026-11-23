# X Situation Catalog (LifeQuest)

Draft for Amina · Nov 18, 2026 · built from your dictation plus my proposals

## How to read this

Each situation has a **Trigger** (what the user does), **Needs** (preconditions), **X thinks**, **X says/does**, and **After** (post-conditions). Tags: *(Amina)* means it came from your dictation; *(Proposed)* means it is my idea and you should correct it. Anything in {braces} is a number or value to settle. Type your corrections directly under any entry. The lines are drafts: the full stops and tone are yours to fix.

## Global rules (apply to every situation)

- **G1. One nag at a time.** X never fires two nags together. If several situations match, the highest priority wins and the rest are dropped or merged.
- **G2. Every nag names its cause.** If the user can’t tell what X is nagging about, the nag failed. Nags that arrive too early or too late are suppressed (see timing windows in each entry).
- **G3. Priority order:** shutdown or lock, then promise break, then prayer, then scheduled task, then streak, then praise.
- **G4. Accuracy first.** A detector must be confident before X accuses. Below that threshold X uses suspicious lines (“Hm.”, “Did you…?”), never accusations.
- **G5. Address.** X calls the user Mr or Miss based on their profile gender. If the gender is unset, X uses no title.
- **G6. Tone by trust tier.** Cold, then guarded, then grudging warmth. X attacks the behavior, never the person.
- **G7. Cooldowns and variety.** Every rule has its own cooldown, and the same line is not repeated within {N} days.
- **G8. User controls.** Intensity setting, quiet hours, and an off switch always work.
- **G9. Shutdown ladder:** warn, then lock the marking, then close the app with a cooldown (see F).

* **G10. Screen awareness.** X knows which screen the user is on. On the Help screen it never nags. On the Promises screen it stays quiet while the user thinks or types, for up to {15 min}, then it may speak. *(Amina)*
* **G11. Where X speaks.** App open: a message bubble beside X’s icon, no notification. App closed: a notification. *(Amina)*
* **G12. One nag, several beats.** A single nag can arrive as 2 or 3 messages {3 to 5 s} apart, as if X is typing the next text. It counts as one nag for cooldowns and caps. *(Amina)*
* **G13. Name the thing.** X refers to a task in the user’s own words: they typed “gym”, X says “gym”, never a system label or a stock “mark it” line. A line carries context when it could be unclear and skips it when it’s obvious. *(Amina)*
* **G14. Rules table, not if/else.** Each situation here becomes a row: trigger, conditions, screen, trust tier, cooldown, line pool. New behaviors are new rows. *(Proposed)*

- **G15. Trust and level pick the line.** The same trigger gets a different line depending on the user’s trust tier and level. A low-trust or low-level user gets lines like “You don’t even do your tasks.” Each row in the rules table carries its tiers. *(Amina)*
- **G16. Trust loss is visible.** When trust drops, it shows as an animation of the trust going down (the meter falling, X’s look changing), not only a number or a line. *(Amina)*

* **G17. Voice and punctuation.** X talks like a person texting: lowercase and light punctuation. Punctuation carries the emphasis: a full stop is a hard stop, and caps show anger. The drafts in this doc use sentence case so they’re easy to read, and get converted to this style. *(Amina)*
* **G18. Every poke gets a reaction.** Even single, spaced-out taps on X’s icon get a small response; the escalation is on top of that (A1). *(Amina)*
* **G19. X knows the whole system.** X is aware of every screen and the full app state. Silence applies only where a screen says so (Help, the promise editor). *(Amina)*

## A. Poking X (the corner icon)

**A1. Taps X again and again** *(Amina)*

- Trigger: {3} taps within {20 s}
- Needs: onboarding finished, no cooldown active
- X thinks: Why is this person poking me.
- X says/does: tap 3 “What’s your problem.” Tap 6 “Stop poking me.” Tap 10 angry shake,last warning./ okay now see this {shuts off the app}” then F1.
- After: poke counter resets after {2 min} without taps; pokes count toward F1.

**A2. One tap, nothing else going on** *(Proposed)*

- Trigger: single tap, no recent pokes
- X thinks: Fine, I’m here.
- X says/does: short flat line: “Yes?” / “What.” / “Do your tasks./
- After: none.

**A3. Stays in the app idle, only testing X** *(Amina)*

- Trigger: app open {10 min} with no task or promise action, plus taps or mark/unmark noise
- Needs: unfinished tasks exist
- X thinks: They’re wasting time with me instead of working.
- X says/does: at {5 min} “You’re not here to work, are you.” At {10 min} “Just go and do your work.” The app closes by itself.
- After: short cooldown {30 s}; logged as an avoidance event for trust.

**A4. App open, idle, no poking** *(Proposed)*

- Trigger: open {15 min}, no action
- X thinks: Staring at the screen won’t finish anything.
- X says/does: “Are you planning to do something, or just looking.” No shutdown.
- After: at most once per hour.

## B. Scheduled tasks

**B1. Task time passes, not marked** *(Amina)*

- Trigger: the task’s scheduled time arrives, then {5 min} later if it is still unmarked
- Needs: the task has a time; X uses the user’s own wording for it
- X thinks: Probably slacking. Or it’s done and they forgot to mark it.
- X says/does: one nag, three beats. At the time, a notification that asks: “have you done {task} now?” After {5 min} unmarked: “I guess you’re slacking off.” Then {4 s} later: “If you’re done with {task}, mark it.” Other openers: “I guess you forgot {task} today.” / “Maybe you’re doing {task} right now. Maybe you already did.”
- After: re-check at {+30 min}; if still unmarked, go to B2.

**B2. Still unmarked, other tasks piling up** *(Amina)*

- Trigger: {2+} overdue tasks, or one overdue {60+ min}
- X thinks: It’s piling up. They’re avoiding it.
- X says/does: “Just do your task now.” Later: “The whole day has passed, {Mr/Miss}.”
- After: nag cooldown {45 min}; at most {3} such nags per day.

**B3. Day ends with many tasks undone** *(Proposed)*

- Trigger: user’s day-end time, {50%}+ undone
- X thinks: Another day wasted.
- X says/does: flat count: “{n} tasks. Not done. you what-  nevermind.”
- After: affects streak and trust per rules; tomorrow’s first line may reference it once.

**B4. Task done early** *(Proposed)*

- Trigger: completed {30+ min} before its time
- X thinks: Early? Suspicious. Or just efficient.
- X says/does: low trust “Early. Hm.” High trust “Not bad.”
- After: no penalty; repeated early marking feeds D5.

**B5. Same task rescheduled again and again** *(Proposed)*

- Trigger: a one-off task moved to a later time or day {3} times
- X thinks: They’re dodging it.
- X says/does: “You keep moving this one. .” After {5} moves: “Admit you don’t want to do it.”
- After: counter resets when the task is done.

*Applies only to one-off tasks. Daily routines (for example brushing teeth morning and night) are logged once and recur on their own, so they are never “rescheduled”; they only use B1 and B2.*

**B6. Task done on time** *(Proposed)*

- Trigger: marked inside its window
- X thinks: Expected.
- X says/does: usually nothing; at high trust a rare tiny acknowledgment.
- After: XP awarded, no speech by default.

## C. Creating tasks

**C1. Adds a trivial task** *(Amina)*

- Trigger: low-effort task (for example a one-minute habit)
- X thinks: Fine.
- X says/does: nothing.
- After: low XP, with diminishing returns for repeated trivial tasks.

**C2. Adds an unrealistic task** *(Amina)*

- Trigger: judged unrealistic from the user’s own history (a similar task was added and failed before, for example “study till 12 am”), or from impossible scope
- X thinks: That is not going to happen.
- X says/does: “Bro- think again. Can you actually do this.”
- After: the task is allowed. First repeat: “Think again. You didn’t do this last time either. Are you sure?” If it fails again: “Look, take it easy and be consistent.” That second step is advice shown in the bot panel, not a notification. Every failed ambitious task is stored in the user’s history.

**C3. Adds a very heavy day** *(Amina)*

- Trigger: {N+} tasks planned in one day
- X thinks: low trust: they won’t finish these. High trust: they’re really trying.
- X says/does: low trust “That’s a lot for someone who finishes {x}%.” High trust “So many tasks today? I hope you do well. Don’t get the wrong idea.”
- After: once per day.

**C4. Adds and deletes tasks repeatedly** *(Proposed)*

- Trigger: {5} adds and deletes within {5 min}
- X thinks: They’re playing.
- X says/does: “Decide.”
- After: counts toward F1.

**C5. Streak of 3+ days, no activity today** *(Amina)*

- Trigger: streak {3+} days, and by {time} nothing has been added or completed today
- Needs: daily routines don’t count as “adding tasks”; the user has been active in the last {3} days
- X thinks: They’re going quiet.
- X says/does: “Listen.” (pause) “Your routines are sitting there, {Mr/Miss}.” For users who usually add their own tasks: “No plan for today? That’s new.” Shown as a message bubble if the app is open. *(Draft: your call.)*
- After: once per day; skipped for users who never add one-off tasks.

## D. Marking and reversal

**D1. Marks and unmarks the same task repeatedly** *(Amina)*

- Trigger: {3+} toggles within {60 s}
- X thinks: They’re playing with me.
- X says/does: “Make up your mind.” At 6 toggles the marking locks: “Locked. Think about what you did.”
- After: that task’s marking locked {2 min}; counts toward F1.

**D2. Marks many tasks done at once** *(Amina)*

- Trigger: {4+} tasks marked within {15 s}
- X thinks: Nobody does that. Faking.
- X says/does: “That was fast.” (pause) “Too fast.”
- After: XP held or reduced; first time no trust penalty, repeats lower trust.

**D3. Marks everything done, then undoes it** *(Proposed)*

- Trigger: bulk mark followed by {3+} undos within {2 min}
- X thinks: This is a joke to them.
- X says/does: “You think this is funny.” (a message bubble beside X’s icon, since the user is in the app)
- After: F1 ladder moves up one step.

**D4. Undoes a task right after X acknowledged it** *(Proposed)*

- Trigger: undo within {20 s} of X’s acknowledgment
- X thinks: They’re teasing.
- X says/does: “.../not funny”
- After: no more acknowledgments today.

**D5. Creates a task and completes it instantly** *(Proposed)*

- Trigger: created and completed within {10 s}
- X thinks: Farming XP.
- X says/does: “That counts as doing something?”
- After: XP zero or minimal.

**D6. Marks a task very late at night** *(Proposed)*

- Trigger: completion at {hour range}
- X thinks: Late. Maybe real work, maybe stalling.
- X says/does: “It’s {time}.” No penalty.
- After: if the user has a streak and shows a pattern, ask “Are you okay.” once.

## E. Prayer (rules carry over from the old app)

**E1. Marks a prayer before its time** *(Amina)*

- Trigger: marked before the prayer window opens
- Needs: prayer times fetched for the user’s location
- X thinks: They’re lying to me.
- X says/does: “I see what you did.”
- After: the mark is reverted; attempts are counted.

**E2. Keeps marking early** *(Amina, existing behavior)*

- Trigger: repeated early marks for the same prayer
- X thinks: They’re testing how far they can go.
- X says/does: escalating lines, and after {3} attempts a daily lockout for prayer marking, as in the old app.
- After: lockout lifts the next day.

**E3. Prayer window passes unmarked** *(Proposed)*

- Trigger: {15 min} after the window ends
- X thinks: Probably forgot to mark it.
- X says/does: “Did you pray? Mark it if you did.”
- After: one reminder per prayer.

**E4. All five marked on time** *(Proposed)*

- Trigger: five inside their windows
- X thinks: Good.
- X says/does: rare, small acknowledgment (see I2).
- After: counts toward the day’s completion.

**E5. All five marked together at night** *(Proposed)*

- Trigger: five marks within {1 min}, outside windows
- X thinks: They didn’t track it as they went.
- X says/does: “All five. At once. Hm.”
- After: marks accepted only where timing allows; the rest are flagged.

## F. Chaos and shutdown

**F1. Several teasing behaviors at once** *(Amina)*

- Trigger: combined score from A1, D1, D3, C4 and promise spam passes {threshold} within {60 s}
- X thinks: This is just noise. There’s no point nagging line by line.
- X says/does: skips normal nags. Closes the app: “Get out.”
- After: cooldown F2.

**F2. Cooldown after shutdown** *(Amina)*

- Trigger: F1 fired
- X says/does: the app can’t reopen for {20 to 30 s} of behaving; repeated the same day it grows ({30 s}, then {2 min}, then {10 min}).
- After: counter resets next day.

**F3. Comes back and misbehaves again** *(Proposed)*

- Trigger: F1 conditions again within {10 min} of reopening
- X thinks: They didn’t learn.
- X says/does: “Already?”
- After: the next cooldown level.

**F4. Comes back and behaves** *(Proposed)*

- Trigger: {2 min} of normal use after a cooldown
- X thinks: Fine.
- X says/does: “...Fine. Do your work.”
- After: ladder resets.

## G. Promises and vows

**G1. Makes a first promise** *(Amina)*

- Trigger: first valid promise
- X says/does: “So you promised not to {thing}.” (pause) “I’ll be watching you, you know.”
- After: later single promises get less commentary.

**G2. Adds 4 to 5 promises at once** *(Amina)*

- Trigger: {4+} within {10 min}, passing the validity check
- X thinks: They’re not going to keep all of these.
- X says/does: “Are you sure?” “Don’t make promises you can’t keep.” “Promises are important.” At low trust or low level, X adds: “You don’t even do your tasks. How will you keep all these promises?”
- After: the active-promise cap applies.

**G3. Adds 10 to 100 promises at once** *(Amina)*

- Trigger: {10+} within {10 min}
- X says/does: refuses the extra ones: “No.”  / dont play with me .
- After: counts toward F1; the cap stays at {N} active.

**G4. Doomscroll limit reached** *(Amina)*

- Trigger: {20 to 25 min} on a promised app
- Needs: the user made that promise and Android checks are on
- X says/does: “You promised.”
- After: watching continues.

**G5. User stops within 2 to 3 minutes** *(Amina)*

- Trigger: leaves the app within {3 min} of the warning
- X says/does: “If you can’t keep this one, do you keep the others?”
- After: small drop in trust; small drops on other promises, with a daily cap.

**G6. Keeps a promise for a milestone** *(Proposed)*

- Trigger: {7} days clean
- X says/does: grudging: “...Still going. Hm.”
- After: trust up.

**G7. Promise spam with trivial promises** *(Proposed)*

- Trigger: many low-weight promises
- X says/does: “That’s not a promise. That’s a habit.”
- After: no trust gain.

**G8. Adds a promise after losing trust** *(Amina)*

- Trigger: new promise while trust is low
- X says/does: “You break them. Why make another.”
- After: the promise is still allowed.

## H. Streaks and absence

**H1. Five days consistent, then a delay** *(Amina)*

- Trigger: streak {5+}, silence {N h} past the usual time
- X says/does: “Are you okay.” (pause 1 to 2 s) “I hope you are.” Later: “If you’re tired, it’s okay to take a break.”
- After: the break message is a soft landing so the user returns tomorrow.

**H2. Returns after a long absence** *(Proposed)*

- Trigger: away {3+ days}
- X says/does: “...where were you.” /'dont get me wrong/ ' didnt miss u at all Then it moves on.
- After: no nag spiral on return.

**H3. Streak milestone (7, 14, 30)** *(Proposed)*

- Trigger: milestone day
- X says/does: a tiny crack in the coldness: “...Not bad.”
- After: rare by design.

**H4. Streak broken** *(Proposed)*

- Trigger: streak ends
- X says/does: “It ended.” The sulk size follows the streak’s length, never shaming.
- After: path back through quests.

**H5. Opens the daily gift** *(Proposed)*

- Trigger: first open of the day
- X says/does: hands it over reluctantly: “Take it.”
- After: gift added to rewards.

## I. Trust and affinity (history-dependent)

**I1. Trust grows over weeks** *(Amina)*

- X thinks: They’re improving.
- X says/does: tone softens very slightly; nags get shorter. Never fully warm.

**I2. All tasks done for the day** *(Amina)*

- Trigger: everything marked, verified by the detectors
- X says/does: rare: “...Good.” At most once per {3 days}.

**I3. Heavy day at high trust** *(Amina)*

- See C3.

**I4. Trust crash** *(Proposed)*

- Trigger: several broken checkable promises
- X says/does: noticeably colder for {N days}; recovery only through kept promises. The drop plays as an animation of the trust going down (G16).

**I5. Affinity ceiling** *(Amina)*

- X never says it likes the user. Its warmest lines stay in the style of “I’m not that good to you.”

## J. Achievements

**J1. Claims an achievement with a photo and text** *(Amina)*

- X says/does: “Show me.” The proof is reviewed; accepted ones become a memory card.

**J2. Claims one without proof** *(Proposed)*

- X says/does: “No proof, no card.”

**J3. Claims too many** *(Proposed)*

- X says/does: “Not everything is an achievement.”

## K. Context modifiers (apply to every situation)

- Time of day and quiet hours
- Gender address (G5)
- Prayer windows
- Streak length and trust tier
- Today’s task load
- Recent nags already sent today
- Whether the app is open or closed
- User-declared rest or sick day *(Proposed)*

## L. Message bank from the old app (to refine)

Lines are exactly as the old app had them. “Follow-up” is the second beat that arrived 3 to 5.5 seconds later, the same idea as G12. Write your refined version in the last column. Rows marked *never fired* existed in the old code but nothing triggered them.

**Old style rules:** lowercase normally; ALL CAPS only for repeated or blatant defiance; about 10 words at most; no emojis, no apology, no enthusiastic praise; exclamation marks only with caps emphasis.

### Flipping a task back and forth (D1). Three tiers, then silent for the rest of the day

| Old line | Follow-up | Your refined line |
| --- | --- | --- |
| Tier 1: what are you doing?! |  |  |
| Tier 1: pick one. done or not done. |  |  |
| Tier 1: wtf are you doing. |  |  |
| Tier 2: .... |  |  |
| Tier 2: still flipping things. why. |  |  |
| Tier 3: FINE. DO WHATEVER YOU WANT. |  |  |
| Tier 3: done reacting to that today. |  |  |
| Tier 3: not watching that anymore. do what you want. |  |  |

### Several tasks marked or unmarked together (D2, D3). Once a day each

| Old line | Follow-up | Your refined line |
| --- | --- | --- |
| if you actually did them, ok. | god is watching though. |  |
| all at once. sure. | no rush next time either. |  |
| that’s a lot in one second. |  |  |
| ... | i’m not convinced. |  |
| unmarked {n} at once. what happened. |  |  |
| all of them, gone. change your mind? |  |  |
| that's a lot to take back all together. |  |  |

### Unmarking after an all-done reaction (D4)

| Old line | Follow-up | Your refined line |
| --- | --- | --- |
| did you just take that back? |  |  |
| wait. you unmarked that. | after i said something too. |  |
| so it wasn’t actually done. |  |  |
| undoing it now? after i noticed? |  |  |

### Naming a task (B1, B2). Only a test preview in the old app

| Old line | Follow-up | Your refined line |
| --- | --- | --- |
| {task}? still not done. |  |  |
| you didn't do {task}. | ok. |  |
| {task} — no? | get on it. |  |
| still waiting on {task}. |  |  |
| why did you even bother tagging {task} important? (important task, 60+ min overdue) | did i make it important just to get my reaction? |  |
| {task}, marked important. | still not done though. |  |
| important, huh. | doesn’t look like it. |  |

### Too fast (never fired)

| Old line | Follow-up | Your refined line |
| --- | --- | --- |
| that was fast. did you actually do that or just tap it? |  |  |
| three tasks in one minute. sure. |  |  |

### Everything done (I2)

| Old line | Follow-up | Your refined line |
| --- | --- | --- |
| all done. | -.- |  |
| huh. everything’s checked off. | did you just mark them done to avoid me? |  |
| that was fast. | suspicious. |  |
| you actually did everything. | or you’re lying to me. |  |
| Small day, 3 tasks or fewer: you did all 3 tasks today?! | don't get so proud. that wasn't much. |  |
| Small day: all 3 of them. wow. | easy day though. |  |
| Rare praise, 12%: fine. you actually did it. |  |  |
| Rare praise: ok. that was a real day. |  |  |

### Partway through the day (B2)

| Old line | Follow-up | Your refined line |
| --- | --- | --- |
| Afternoon: {done}/{total} done. the rest isn't going to do itself. |  |  |
| Afternoon: did you forget about the other {remaining}? |  |  |
| Afternoon: {done} out of {total}. that's it? |  |  |
| Evening: it's late and you haven't touched anything today. |  |  |
| Evening: a whole day and nothing marked. explain. |  |  |
| Evening: were you going to do any of this or just look at it. |  |  |

The old evening trigger needed at least one task done, so “nothing marked” didn’t match it.

### Nothing started by 11 am (B2)

| Old line | Follow-up | Your refined line |
| --- | --- | --- |
| With a morning task: morning task's still sitting there, mr / miss. |  |  |
| With a morning task: still nothing done. what am i even supposed to call you, mr / miss / mr or miss — you never said. |  |  |
| Without one: wake up, mr / miss / mr or miss — you never said. |  |  |
| at this time? are you still sleeping. |  |  |
| nothing done yet, mr / miss. what's the plan. |  |  |
| morning's basically gone and you haven't started. |  |  |

### Prayer (E1, E2, E3)

| Old line | Follow-up | Your refined line |
| --- | --- | --- |
| Overdue 15 min after Isha: isha's in and prayer's still not marked. |  |  |
| Overdue: day is basically over. did you pray or not. |  |  |
| Early mark, 1st: nice try, liar. |  |  |
| Early mark, 1st: nice try. wrong time. |  |  |
| Early mark, 1st: that prayer isn’t in yet. try again when it actually is. |  |  |
| Early mark, 1st: are you kidding me? it hasn’t even started yet. |  |  |
| Early mark, 2nd: stop it. |  |  |
| Early mark, 2nd: i said stop. |  |  |
| Early mark, 3rd, then locked for the day: fine. do whatever you want. |  |  |

### Streaks (H3, H4)

| Old line | Follow-up | Your refined line |
| --- | --- | --- |
| {n} days. yeah yeah, i noticed. |  |  |
| {n} days of showing up. | yeah yeah. |  |
| you've been consistent. | doesn’t mean much yet. |  |
| Streak broken (never fired): you were doing so well. |  |  |
| Streak broken: and there it goes. |  |  |
| Streak broken: that streak meant something. apparently not today. |  |  |

## M. Trust, levels, and rewards

- **Two separate numbers.** Level measures effort (XP from tasks and prayers) and unlocks features and content. Trust measures reliability (promises kept, tasks actually done, honest proof) and controls how X talks and acts. High level with low trust is allowed, and X points it out. Never merge them. *(Adopted)*
- **Level opens the app; trust opens X.** Level unlocks features and content: shop access, themes, more promise slots, the user’s own character and its items, companion characters, achievement slots, with big unlocks at levels 5, 10, and 20 and small ones between. Trust unlocks X’s side: its notes, silly photos, expressions, reluctant lines, the name reveal (which also needs a minimum level), and how X treats the user (suspicion, grace periods, proof rules, bigger promise stakes). Everything is visible and teased in advance. New trust unlocks can be added later as rows in an unlock registry. *(Adopted)*
- **Trust rules.** Gains are slow and losses are fast. Gains are weighted by checkability and difficulty. There is a daily cap on trust gain, and a trust ceiling tied to level. Nothing in the shop buys trust directly. *(Adopted)*
- **Big unlocks need both keys.** Some content needs level only; the big things need level and trust. Trust comes mainly from keeping promises. *(Amina)*
- **Trust perks must help the user.** For example a bigger daily-gift multiplier, a free streak freeze each month, cheaper pardons, rare X photos and notes, and slightly warmer lines. X stays cold at the top tier: “I’m not that good to you.” *(Amina, perks Proposed)*
- **Trust loss is visible** as an animation (G16). *(Amina)*

### Promise types and anti-farming

- Checkable inside the app: task-linked (“gym 4 times this week”), time-based, prayer-linked, streak, proof-based (photo plus text). *(Proposed)*
- Checkable with Android usage access: app-time limits like “no Instagram.” A warning shows “u promised.” when the limit passes; X does not force-close the app. *(Proposed, needs a Play Console check)*
- Vows (uncheckable, like “I won’t lie”): almost no trust, about 3 active at a time, optionally a daily “kept it today?” check-in with a tiny capped gain. *(Proposed)*
- Getting users to log promises: a first promise during onboarding, locked content that shows what trust it needs, a gentle X nag when none are logged, and guides on the Promises screen. *(Amina, details Proposed)*

## N. Daily gifts and the shop

- **Gift ladder.** A 7-day cycle where day 7 is best. A missed day makes X say “you disappeared.” and drops the ladder partway, not to zero. Gifts add up to the Wish currency. *(Adopted)*
- **Shop items that need no art or AI:** streak freeze, small pardon (restores a little trust, capped per week), app themes and icon skins, X outfits later. X’s lines and notes are never sold; they unlock through levels and trust. *(Amina)*
- **X reacts to the purchase.** Buying a pardon gets sarcasm (“pathetic.”). Earning trust back gets grudging respect (“...fine.”). *(Proposed, waiting on your answer)*
- **Open:** see the ideas below and change what you don’t like.

### Ideas to pick from

- **Currency name:** Coins, earned alongside XP (your pick). XP and level are never spent; only Coins are. *(Proposed)*\
*wel none of these thee are w**eird.*
- **Daily gift ladder:** day 1 10 Coins, day 2 10 Coins, day 3 a streak freeze (one a week at most), day 4 15 Coins, day 5 a photo piece (collect 3 pieces to reveal one silly photo of X, like a puzzle), day 6 15 Coins, day 7 40 Coins plus a page of X’s notes. X hands it over reluctantly. Higher trust tiers add a multiplier. *(Proposed)*\
*i cnat unserdtadn what a shard is. *
- **Level unlocks:** level 2 the first X note, 3 an app theme, 5 silly photo #1 and a title, 7 a new X expression, 10 the first reluctant line plus a free streak freeze each month, 15 a second theme and photo, 20 a bigger photo set and an X outfit (once art exists), 25 X tells you its real name, in a short scripted chat: X says it will tell you, the user picks a reply (for example “yes i would” or “no no please tell”), X gets pouty or angry depending on the pick, and tells the name anyway at the end. *(Proposed)  yeah name thng is good.  we could have  ad a temporary automated chat with user while it tells  user its real name saying .. okay iw ill tell you my user name, usr will have option to pick repy from . yes i would, and  no  no please tell*\
*based on thi s x will be pouty or  angyr adn will  be yk , then  inthe en t tells name anyway*
- **Achievement celebrations:** confetti, a card-stamp thud, X’s grudging half-clap, X looking away while the card flips. These go on the animation list for later. *(Proposed) yeah later*

### Final split: level, trust, coins

|  | Level (XP) | Trust | Coins |
| --- | --- | --- | --- |
| Means | How far you’ve come | How reliable you are in X’s eyes | Something to spend |
| Controls | What you can do in the app | How X treats you | What you can buy |
| Rises by | Tasks and prayers | Promises kept, honest proof | Tasks and daily gifts |
| Unlocks | Shop, themes, promise slots, the user’s character, companions, achievement slots | X’s notes, photos, expressions, lines, the name reveal; also suspicion, grace, proof rules, bigger stakes | Streak freeze, pardon, themes, outfits |
| Can be bought? | No | No | n/a |

Trust has an unlock registry, so new trust unlocks and features are added later as rows without changing the foundation. *(Amina)*

### Earned versus buyable

- **The rule:** if it shows effort or trust, it is earned and can never be bought. If it is cosmetic or a convenience, it can be bought with Coins. *(Proposed)*
- **Earned only (levels, trust, milestones, gifts):** X’s notes, X’s silly photos, X’s expressions and reluctant lines, the name reveal, titles, trust perks, achievement cards, and new companion characters. *(Proposed)*
- **Buyable with Coins:** streak freeze, small pardon (weekly cap), app themes and icon skins, looks and outfits for the user’s own character, X outfits later. *(Amina, details Proposed)*
- **How Coins arrive:** each completed task gives XP and a smaller amount of Coins (about one fifth of the XP to start, tune later), and daily gifts add more. XP is never converted or spent, so buying something can never lower a level. *(Proposed)*
- **Open:** whether companion characters are earned at set levels (my proposal) or can also be bought.

## O. Screens

- **Home.** User’s name and level badge at top left. The center shows today’s urgent and common tasks, about 5 rows, with the full list in Agenda. X is a small icon in a bottom corner, and its message bubble appears beside it while the app is open. *(Amina)*
- **Side menu.** Agenda (all tasks), Promises, Daily gift, Shop, X’s room. *(Amina)*
- **Bottom row.** Achievements, cards (memories), Help, and a large add-task button. *(Proposed)*
- **X’s room** unlocks after about 2 days and holds X’s notes about the user (how hurt it is), a recycle bin, and silly photos it doesn’t want seen. Viewing a photo makes X say “why did you see them?” as a playful reaction with no trust penalty. *(Amina, no-penalty rule Proposed)*
- **Achievements** include milestones like a 5-day streak. X celebrates with a short animation but stays suspicious. Each user-set achievement needs proof (photo plus text). *(Amina)*
- **Background** is a simple 2D scene tinted by time of day, since heavy art isn’t possible. *(Proposed) yes yes all to yes*

## Starting values (tunable)

These are proposed starting numbers, worked out for the situations above. Test them with real users and change them freely.

| Setting | Starting value | Why |
| --- | --- | --- |
| Poke (A1)\
one  by one poke shoudl also gt responses fromt he  X&#32; | Every tap gets a small reaction (a pool of short lines, never the same one twice in a row). Escalation on top: 3 taps in 20 s irritated, 6 annoyed, 10 angry and counts toward F1; resets after 2 min | Mobile double-taps are common, so 3 avoids false alarms |
| Idle shutdown (A3) | Warn at 5 min, close at 10 min, only if the user is also poking or toggling; pure idle (A4) never shuts down | Reading the Agenda or thinking isn’t teasing |
| Grace after task time (B1) | Notification at the task’s time, the “slacking” line 5 min later (after the task’s end if it has a duration) | Keeps your 5 min, and stops X nagging a 2-hour task at minute 5 |
| Overdue (B2) | Important task 60 min overdue, or 2+ overdue tasks, or one normal task 90 min; nag cooldown 45 min; at most 4 check-in nags a day | The old app used 60 and 45 and capped 2 a day, but B1 adds more |
| Unrealistic (C2) | The user’s history first, plus rules: planned hours exceed the waking hours left, one task over 8 h, or a similar task failed before. A little AI only for borderline new tasks, at most 1 call per task; the app works without it | History-based as you said, with AI kept small and optional |
| Heavy day (C3) | Planned tasks above 2x the user’s 7-day average completions | Fits each user instead of a fixed number |
| Mass-mark (D2) | 4+ tasks within 15 s (all tasks within 5 s if the day has 3 or fewer). Tasks whose time passed 2+ h ago count as late catch-up: X notes it, no penalty | People forget to mark and catch up at night |
| Shutdown score (F1) | Points inside 60 s: poke past 6 = 1, toggle loop = 2, add and delete loop = 2, bulk mark then undo = 3, promise spam = 3. Lock marking at 6, shut down at 10 | One accident never reaches shutdown; a real pile-up does in seconds |
| Cooldowns (F2) | 1st shutdown 30 s, 2nd 2 min, 3rd 10 min, 4th and later 30 min; resets at midnight. The cooldown screen shows X turned away with a countdown | The countdown stops the user wondering what happened (G2) |
| Promise caps (G3) | Active checkable promises: 3 at levels 1 to 9, 5 at 10 to 19, 7 at 20+. 3 vows. 2 new promises a day | The cap grows with level |
| Doomscroll (G4) | 20 min in a promised app (leaving for under 60 s doesn’t reset the timer); second warning at 30 min, then quiet for an hour; the “stopped within 3 min” check follows each warning | Blocks the leave-for-5-seconds dodge and notification spam |
| Appreciation (I2) | All tasks done, no suspicion flags that day, trust 25+: 15% chance, at most once per 4 days; guaranteed once at 7, 14, and 30-day streaks | Cold characters give almost nothing |
| Trust scale | 0 to 100, start at 20. Ceiling = 25 + 3 x level (max 100). Kept checkable promise day +2, daily gain cap +6. Broken checkable promise −8, each other promise −1 (cap −3 a day). Vow check-in up to +1 a day, never a loss | Slow gain, fast loss, and a new user can’t max out in a week |
| Trust tiers | 0 to 24 sus, 25 to 49 wary, 50 to 74 grudging, 75 to 100 reluctant. Big unlocks need trust 50 and level 10 | The tier names pick X’s line pools |

## Open questions

- When the app is shut or locked, should the user still be able to see their tasks, or is it fully closed?   if user teased too much then the app is fully locked like hone gets ocked, sicne the user was teasing by markign unmarkignso basally we are sttigni him. it will be open after 30 seco, \
if this even after this  shut down userkeeps teasing then he  tiemr will increse or we cna decide what else coudl happen
- What does X say if gender is not set? we basically need to set th gender in onboardding.
- Who decides “unrealistic”: a rule on total hours, or AI?  unrealistic based on  history o fuser, and lil bt ai .  based on user perfomarncae, we can know wheher it is unrealistic or not
- Should X ever apologize after an over-harsh shutdown? . YES  very rarelyl. very very reacly and likee. 'sry'&#32;
- Do uncheckable vows affect trust at all? wel i dont know, we cant keep sheartnegn the ueser we ned to make sme realistc stuff

* The old lines are all lowercase, while the catalog drafts use capitals and full stops. Which style does X use? ofc humna, lower case , less puntuation,  use punctuaton to put  emphasis.  lik to sho anger
* Which screens does X know about (Home, Schedule, Promises, Achievements, Help, Profile), and which of them silence X completely? ALL OF THEM. FULL SYSTEM
* The old app used “mr or miss — you never said.” when gender was unset. Keep it? well no ig
* At a task’s scheduled time, is the first notification “{task} time.” or something else? it will tell have u deon this now. about hte task&#32;&#32;

**Proposed answers for the questions you haven’t answered (your own answers above stay as you wrote them):**

- **Does X apologize after a harsh shutdown?** Your answer: very rarely, a muttered “sry.” Proposed rule: at most once a week, and only after a shutdown the detector wasn’t fully sure about, never after clear teasing. When the user returns calm it says “...Fine. Do your work.” *(Proposed)*
- **What else could happen on repeated shutdowns, besides a longer timer?** Options: the daily gift pauses for the day, a small trust drop (−1 each), or X’s room stays locked until tomorrow. Your call. *(Proposed)*
- **Do vows affect trust?** Slightly: a daily check-in up to +1 a day, never a loss. *(Proposed)*
- **Style of X’s lines.** Your answer: lowercase and light punctuation, like a person. Punctuation carries the emphasis and caps show anger (G17). *(Proposed)*
- **Screens where X stays silent.** Your answer: X knows every screen, the full system (G19). Proposed silence only on Help, onboarding, the promise editor (up to 15 min), the camera and proof screen, and shop confirmations. *(Proposed)*
- **First notification at a task’s time.** Your answer: it asks “have you done {task} now?” *(Proposed)*
- **The old “mr or miss — you never said.” line.** Retire it, since gender is set in onboarding. If the user picks “prefer not to say”, X uses no title. *(Proposed)*
