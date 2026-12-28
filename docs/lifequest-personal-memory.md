# Personal memories (review candidate)

X's memory is not limited to study, routines or rest. The Personal category holds an explicitly authored interest, preference or contextual fact. For example:

- `Remember for personal: I like quiet puzzle games` opens the private, unsaved note editor.
- `Remember these: personal: I like puzzle games; study: I prefer examples` opens the existing independently selectable private batch review.
- `What do you remember about my interests?` or `What do you remember about my personal preferences?` reads only current, chat-enabled Personal notes. Topic search uses the same literal lookup and exact-note editing route.
- `Pause memory for personal: [exact saved note]` and `Forget memory for personal: [exact saved note]` open the existing exact-record review, including private/expired note deletion.

The note defaults to chat access **off**, and never creates a task, reminder, rest buffer, reward, usage tracking, or an AI prompt. No free-form statement is silently saved. The ordinary and batch note editors use a reviewed owner/profile day/timezone snapshot and reject calendar changes without overwriting current data; cancel/reopen is required. Text remains available while an invalid draft is open. Category and type buttons expose press state, and all four categories have full-size targets.

Personal follows the existing device-only default. Cloud sharing is independently opt-in and explicitly selected, with unchanged authenticated-owner checks, exact revision, expiry/revocation and storage limits. The forward migration only extends the existing validated scope allowlist; no production migration or data operation is part of this change. Older clients that do not recognize the new category may refuse to open a mixed note collection rather than silently drop its content; review the migration/client rollout together. Existing note categories and rest-rule constraints are unchanged.

Verification: see the exact acceptance register checkpoint and CI. Actual owner device acceptance, deployed cross-device migration and broader application release remain open.
