# Earned LifeQuest palettes

The original Blue Hour remains the default, including the original Home skyline and X Room art. Two optional palette concepts unlock from the canonical **highest reached level**, rather than current level or Trust:

- **Plum Glow**, Level 3: warm plum surfaces and pale rose paper.
- **Indigo Moon**, Level 15: indigo surfaces and lavender paper.

The milestones follow the existing catalog's theme examples; they are provisional until the owner accepts the final balance. The actual Achievements → Themes shelf previews each palette, labels locked/earned/active choices, and applies the exact confirmed choice. It never creates Coins, XP, Trust, or alters another cosmetic choice.

The signed-in shell owns the selected palette context. A shared cached transformation of existing static style tables applies only exact design/color tokens to Home cards and navigation, Agenda, Chat, Settings, Rewards, Project cards, and the other normal planner/health/account controls. Button geometry, semantic warning/complete states, existing runtime layout, icon art and original room/skyline illustration are preserved. The unmodified Blue Hour tables are returned directly when the original palette is selected; each alternative static style table is cached once per palette.

The new owner-checked PostgreSQL RPC compares the reviewed previous selection, validates the durable gate and preserves unlocks after actual level loss. Exact retry is idempotent, wrong account is refused, and conflicting edits require a new choice. No direct authenticated write to user_state is granted. Existing account progression export reads the owner row, including the new selection.

Local actual browser tests use synthetic accounts at 320, 390 and 430px: locked choices, simulated write failure, wrong-owner receipt, successful equip, actual computed surface colors on Home, Agenda and Chat, settings appearance, reload, competing selection, level drop, other account isolation, and switching back to Blue Hour. SQL smoke verifies gate, conflict, retry, ownership and reward invariance through the complete migration chain.

This is earned cosmetic palette functionality, not a claim that purchasable themes, platform launcher icon skins, room art reskins or physical-device visual acceptance are complete. No live database or preview publication.

During actual separate signed-in Android QA, Settings was a 23-pixel-tall hit target (native failure artifact 17701223919). Home now uses the same raised 44dp minimum as the other controls; the long Achievements label gets room and single-line fitting. The Settings paper modal is opaque immediately rather than exposing overlapping Home text during its prior fade. Verify the native auth rerun independently; this is not a claim that it already passed.
