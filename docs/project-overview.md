# LifeQuest Project Overview & Origin

**Last updated:** Nov 17, 2026

## Summary

Gamified life-tracking desktop app (in progress, not finished) — origin notes and early remake vision.

## Details

- Building **LifeQuest**, a gamified life-tracking desktop app; not finished (corrected Nov 2026).
- **Original stack:** React + TypeScript + Vite + Tailwind + Supabase + Tauri + Groq API.
- **Original features:** radar chart, XP system, prayer tracker, cycle calendar, character profile, and a personality-specified AI nag bot with complex escalation logic.
- Involved architectural fixes.
- Plans to release LifeQuest on the Google Play Store.
- **Remake & onboarding vision:** Plans to remake LifeQuest with new interfaces/UI; ideas: the bot gets a character appearance with light animations; on first launch an animated, cute bot guides new users through setup by asking questions, game-like; once the user has set up their stuff, those onboarding animations stop.
- **Design decision:** The bot character stays after onboarding and keeps watching the user; not everything it does will be AI — some behavior will be rule-based, but should still feel real.
- **Remake direction:** Wants a web version too, platform (maybe native) still undecided; needs a full requirements list because the feature set is huge. Wants:
  - A reward system to keep users engaged.
  - Streaks that keep users engaged and change the bot's behavior.
  - A nag bot with many rules before it responds — very specific and deliberately nerve-hitting, human tone with user-specified sentences/tone.
  - A consent-based commitment feature where, if the user committed to not doomscrolling, the app closes Instagram/YouTube in a playful way and warns or nags them.
  - Many more feature ideas still to be classified.
- **Character ("X"):** After the user breaks a promise, X gets mad and acts pouty and really angry.
- X's anger is meant to be playful and cute, not guilt-tripping.
- Wants users to feel the weight of a promise (while keeping X's anger playful).
- **Trust-level design:** AI should assess whether a promise deserves its expected trust level, or set it automatically, so users can't farm trust by making trivial promises.
