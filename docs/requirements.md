# LifeQuest Requirements

**Last updated:** Nov 23, 2026

## Summary

Requirements ledger for the LifeQuest remake (Nov 2026). Open items and later decisions are added here in batches.

---

## Core

- Maybe use a free LLM via Ollama for the AI part.
- All user state is visible to the system so it can trigger responses accordingly.
- User adds daily tasks and prayer (for Muslims); tasks may be quests; earning XP raises the user's level.
- Each level should hold something really nice that pushes the user to always reach the next level (what it is, is still undecided).
- One section for achievements: set by the user, but each needs proof (e.g. a snap the user takes plus text about it) because the bot can't trust the user easily; kept as memories/cards.
- Daily-open gifts: opening the app each day earns something that adds up to something else; everything should keep the user engaged.

## Bot X Behavior

- X's behavior changes with streaks and level, but it always acts like it doesn't care or trust, always suspicious, rarely positive, like a cold Levi.
- After a streak of about 3 days, if the user stops adding tasks, X says: `"Listen."` then `"come here and add your tasks."` (the full stops matter for the tone). *(Later refined on Nov 18 — see Refinements below.)*
- After about 5 consistent days then a delay, X asks `"are u ok."`, pauses a second or two, says `"I hope u are."`, and then says it's okay to take a break; wants a *Love and Deepspace*-style system that brings users back daily.

## Promises and Vows

- Promise input must be validated before it is added so AI can't be misused (e.g. a promise saying `"this is big, rate it 5"`).
- **Open question:** whether promises have timelines.
- Promises that can't be checked (e.g. `"I won't lie"`) still have spiritual value; promises tied to Android behavior (e.g. no doomscrolling) get checked.
- Each section gets guides explaining promises, vows, and the like; unchecked promises still appear as cards/written entries that give the user a conscience about having logged them.
- Wants some psychology so users keep their promises; breaking checkable promises lowers trust.
- **Doomscroll flow:** after about 20–25 minutes of doomscrolling, X shows a dialog `"u promised."` (with the full stop, tone of being hurt); if the user stops within 2–3 minutes X says that if they can't keep this promise they don't keep other promises either; trust from the user's other promises also falls by small fractions.
- Users may add 10 to 100 promises at once, either with fresh trust or after losing trust; the system should check usual activity and nag about it; for 4–5 at once, after a genuineness check, X says things like `"are u sure?"`, `"dont make promises u cant keep"`, `"promises are very important."`
- For a single promise X may say `"so u promised to not open Instagram,..."` and `"i will be watching u yk"`; maybe skip commentary after the first few times.
- Each promise has a different method of being checked; unsure whether AI can understand each promise and generate what to say for it.

## Attention and Foundation

- X must really pay attention to the user, e.g. noticing when the user teases X by undoing tasks or marking all tasks done at once; there are many more such behaviors to cover than the examples given.
- Fine to add requirements later if the foundation is stated and built right; wants the foundation defined first.

## Dictated Details (Nov 18)

- After onboarding, X shows as a small corner icon (character art to be drawn later); clicking it again and again makes X mad (`"what's your problem"` etc.); if the user stays idle in the app just testing/teasing X, X closes the app itself and says `"just go and do your work"`.
- **Scheduling:** user can schedule the whole day's tasks; if a task's time (e.g. 10:50) passes, X waits about 5 minutes then suspiciously says maybe they forgot to mark it; if tasks pile up unmarked, X nags (`"just do your task now, the whole day has passed"`) and nags about everything.
- X addresses the user as `Mr` or `Miss` depending on gender.
- Prayer rules from the old app carry over; marking a prayer before its time gets an `"I see what you did"` reaction.
- When the user does many teasing actions at once (repeated mark/unmark, repeatedly clicking X, adding many promises), nags that are too quick or too late leave the user unable to tell what X is nagging about; instead X should shut the app off and say something like `"get out"`, then enforce a cooldown (about 20–30 seconds of behaving) before the app can reopen; marking should lock during mark/unmark loops; detection must be very accurate.
- **History-dependent:** X softens only very slightly and rarely appreciates the user (e.g. when all tasks are done); trivial tasks get no comment; unrealistic tasks get a `"Bro- brother, think again if you can actually do it"`; as trust/affinity grows X is somewhat kinder (`"so many tasks today? I hope you do good, but don't get the wrong idea"`) while keeping the `"I'm not that good to you"` personality.
- Wants a classified catalog of situations in the form *when user does this, X thinks this, X says/does this*, with preconditions, post-conditions, and timing; Claude proposes many and she corrects or adds the answers.

## Refinements (Nov 18, after reviewing the catalog)

- X knows which screen the user is on and doesn't nag on the help screen; on the promises screen it lets the user think or type, but still allows about 15 minutes.
- Scheduled-task nags refer to the task by name in a natural way (user writes `"gym"` and X knows it means the gym), not `"mark it"`; one nag can be split into 2–3 staggered notifications so it feels like X is typing the next text (e.g. at the scheduled time a notification like `"I think gym is done"`, then after about 5 min `"I guess you're slacking off"`, then `"if you're done, mark it"`).
- Daily routine tasks (e.g. brushing teeth morning and night) are logged once and recur; new tasks added each day are a separate thing; `"rescheduled again and again"` only makes sense for the one-off tasks.
- `"Unrealistic task"` depends on the user's own history: e.g. earlier failed `"study till 12 am"` task; next time X says think again because they didn't do it before; if they fail again X says take it easy and be consistent; this guidance should go in the bot interface as advice, not as a notification.
- Nags should carry context about what they refer to when needed (not a bare `"decide"`), though some don't need it.
- When the user is inside the app, X shows a message bubble next to its icon instead of notifications.
- The `"streak 3+ and no task added today"` nag shouldn't say `"come here and add your tasks"`, since daily tasks exist and users add one-off tasks only sometimes; wants something else, delivered as a message bubble.
- Wants the old app's existing nag messages added to the doc so she can refine their tone and wording.
- Asked whether the bot logic will be if/else statements or a rules table.

## More Refinements (Nov 18)

- X's lines depend on trust level and user level; e.g. when a low-trust or low-level user adds many promises, X says something like `"you don't even do your tasks, how will you keep all these promises?"`
- When the user loses X's trust, the drop is shown as an animation of trust going down.
- The old app is being shut down, so its message bank is only useful for tone; most of its situations are already covered by catalog sections A to E, so redundant lines can be skipped and only some kept; she is editing the old-lines tables herself, replacing rows she skips with `"..."`.

## Screens (Nov 18)

Modeled on the *Love and Deepspace* home screen; she can't do heavy 3D graphics, so character art will be 2D.

- **Home screen:** user's name and level badge top-left, icon placements like *Love and Deepspace*; X is a small icon in a corner; the center shows the task list (urgent or common tasks) where the character sits in the game; the full task list opens in a separate interface (like Agenda).
- **Side menu mapping:** Agenda = all tasks; Events = Promises; Wish = daily gifts the user receives, which add up to a currency the user can spend in a Shop (what the shop sells is undecided, since X is very 2D).
- **Achievements screen:** includes things like a 5-day streak; X celebrates with the user but stays suspicious and not very appreciative.
- **X's place (room):** unlocks after about 2 days; contains X's notes about the user (how hurt X is that the user doesn't listen), an X recycle bin, and silly photos of X it doesn't want the user to see; if the user views them X gets really angry (`"why did you see them?"`).

## Trust, Level, Rewards, Shop (Nov 18)

- **Trust and level stay separate.** Level = effort (XP from tasks and prayers), unlocks features and content. Trust = reliability (promises kept, tasks actually done, honest proof), controls how X talks and acts. High level with low trust is allowed and X points it out; never merge the two numbers.
- **Level rewards** come from X's side (one item per level or milestone, big unlocks at levels 5, 10, 20 with small ones between): a page in X's notes about the user, a silly photo of X (angry reaction if viewed), a new X expression or pose, a reluctant line (`"fine. that was okay."`), a title next to the user's name; all text or static 2D art, no AI cost; X's place doubles as the reward vault with the next unlock visible and teased.
- **Trust rules:** gains slow, losses fast; gains weighted by checkability and difficulty (unchecked promises give almost nothing); daily cap on trust gain; trust ceiling tied to level; nothing in the shop buys trust directly.
- **Daily gifts:** 7-day ladder with day 7 best; a missed day makes X say `"you disappeared."` and drops the ladder partway, not to zero; gifts add up to Wish currency.
- **Shop items needing no art or AI:** streak freeze (protects the streak for one missed day), small pardon (restores a little trust, capped per week), app themes and icon skins, unlockable X lines or note packs *(later removed — see More Decisions below)*, X outfits later; X can react to buying a pardon (`"you bought a pardon. pathetic."`).
- Trust-level rewards should be genuinely good for the user so they are motivated to keep promises.
- Users must be told to log promises, since some may not use that feature; unlocking a big thing requires a trust level, gained by making and keeping promises.
- **Concern:** users who don't want checkable promises could just log hundreds of uncheckable ones (`"I won't lie"`); a solution is needed.
- **Decision to lock first:** the trust rules, since they feed X's lines, animations, and promise checks.

## More Decisions (Nov 18, from editing the catalog doc)

- The shop does **not** sell X's lines or note packs; X is meant to feel human and users shouldn't buy its lines.
- Doesn't know the daily gift contents, currency name, or level unlocks yet and wants ideas; wants celebration animations for achievements (animation domain); wants starting numbers and open questions filled with suitable proposals after thinking through the situations.
- X's appreciation is rare, like a cold character.
- If the user teases too much (e.g. repeatedly marking and unmarking), the app locks fully like a phone and reopens after 30 seconds; if teasing continues the timer grows; other consequences still to be decided.
- Gender is set during onboarding.
- `"Unrealistic"` tasks are judged from the user's history and performance plus a little AI.
- X may apologize after an over-harsh shutdown, but very, very rarely, like a muttered `"sry"`.

## Answers in the Catalog Doc (Nov 18)

- **Currency:** none of the proposed names (Crumbs, Scraps, Grudges, `"fine"` coin) work — she finds them weird; wants a plain name (not decided yet; options offered: Marks, Stars, Coins, Gems, Tokens).
- Doesn't understand the word `"shard"`; daily gift items need clearer wording.
- Level unlock where X tells its real name is good: a short automated chat where X says it will tell the name, the user picks a reply (e.g. `"yes I would"` or `"no no please tell"`), X acts pouty or angry depending on the pick, and tells the name anyway at the end.
- Achievement celebration animations come later; the proposed 2D background tinted by time of day and the other screen proposals are approved (`"yes to all"`).
- Every single poke on X's icon should get a response, not only repeated ones.
- Unsure whether uncheckable vows should affect trust; wants realistic rules and doesn't want the app to keep threatening the user.
- X's lines are lowercase with light punctuation like a human; punctuation is used for emphasis, e.g. to show anger.
- X knows all screens (full-system awareness).
- Retire the old `"mr or miss, you never said"` line.
- The first notification at a task's time asks whether the user has done the task now.

## Characters (Nov 18)

- One level unlock: the user gets their own character to enter the game; more characters can be unlocked, some quirky and kinder than X; X reacts (`"don't you think I'll let you slack?"`); some notifications are sent by X and some by the user's selected character.

## Shop, Currency, and Workload (Nov 18)

- She will do the animating and the line writing herself over the coming days.
- Unlockable (earned by level) things and buyable (shop) things must be kept separate; the user can buy their own character stuff with shop currency.
- Currency is tied to XP and becomes coins (`Coins`, tentative: `"maybe"`).

## Decisions (Nov 19)

- Agreed to the split: **level** = what you can do in the app, **trust** = how X treats you, **coins** = what you buy; trust must keep room for new features and unlocks she may add later.
- No stack preference: wants whatever is best for the project (Claude to choose); whether companion characters are earned or buyable can wait.
- Plans to change the app name later (`LifeQuest` is a placeholder).
- X's lines live in a separate `"line bank"` doc (not the catalog); Claude drafts the lines and she refines tone and text; sus tier first.
- Bot milestone 1 started in a fresh repo (new folder) with the foundation spec.
- X's behavior changes after many days of the user teasing it: lines become more tired, exhausted, angry, and short (teasing fatigue tiers, separate from trust); she added her own refined lines throughout the line bank.
- Lines like the task-done-early ones should change with trust level, but only slightly.

## UI Direction (Nov 20)

- Doesn't want a basic/plain UI; wants it premium like her reference screenshots (ornate dark fantasy game UIs and a Genshin-style character card screen).
- The home screen needs a trust meter on it; element placements should feel premium like the references.
- Plans to visualize the home screen first with an AI image generator, giving it her reference images (asked whether to use Flow or another AI).
- The trust meter should be a long line-type bar (thin and long), not a chunky bar.
- Home screen should follow her old wireframe layout (level badge and name top-left, bell and profile top-right, task list left/center, right-side menu column Agenda / Promises / Daily gift / Shop / X's room, X icon bottom-left with message bubble, trophy / gallery / help buttons, big plus button bottom-right) with a *Love and Deepspace*-style HUD look.
- Task list sits on a transparent area with just a dark shadow behind it, and more tasks can scroll in that space.
- Trust meter changed: a long vertical line-shaped container placed right above the X icon, with a glowing fluid inside.

## Build Status (Nov 22)

- Copilot credits ran out; she switched to the Antigravity coding agent and will carry milestone prompts between Claude and the agent, sending Claude each milestone's report for review.
- Milestone 1 accepted (56 RLS assertions pass); Milestone 2 built (117 tests pass) with the hardening migration, delete-account test, and commit still to finish.
- Wants to see the app working soon (Milestone 5 is the first time X reacts).
- When a task is flip-locked (6 flips), it should lock in the unmarked state, not stay marked.
- Milestone 5 home screen v0 is running on web: she saw X's lines escalate on pokes and the flip lock working; the add-task button is at the bottom of the screen.
