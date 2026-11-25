# LifeQuest Issues

**Last updated:** Nov 18, 2026

## Summary

Running log of open issues and Play Store release concerns for LifeQuest, to revisit as work on the app moves forward.

## Details

Issues log for LifeQuest (Play Store release plan), added Nov 2026.

- **Platform:** Current stack is Tauri desktop; Android needs Tauri 2 mobile, a Capacitor-style wrapper, or a rewrite. Check how portable the code is.
- **Groq API key:** If called directly from the client, the key can be extracted from a public app. Route it through a backend (e.g., Supabase Edge Function).
- **Sensitive personal data:** Play requires a privacy policy and data safety declaration, and Supabase Row Level Security (RLS) must be airtight.
- **Play account rules:** New personal developer accounts must run a closed test with a minimum number of testers for a set period before production. Verify Google's current requirements.
- **Codebase audit:** Waiting on the VS Code bot's full codebase audit; bring its output back to plan what's left.
- **Cost & AI quota:** Doesn't want to pay to run the app for only a few users, or to pay more without a benefit back. Testing Groq with 6–7 notifications on one user ran out of free quota very quickly, so AI use per notification needs measuring and the app should work without paid AI.
