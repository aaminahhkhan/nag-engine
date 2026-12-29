# Owner-scoped Privacy checkup

## User-facing flow

Settings → Your data & privacy → **Privacy checkup**. A compact overview of memory consent, saved chat on this device, optional local AI and remembered folders/paired devices. Each status links to its existing real control; no content, folder access, model probe, permission or upload starts simply because the overview opens. Export and account deletion remain separately accessible.

- Memory review reuses the existing owner-scoped note/consent controller.
- Saved chat uses the same mounted owner-keyed history controller as Chat; its direct management screen has no active X conversation, composer or automatic response. Saving, search, exact removal review, cancellation, stale peer detection and cold restore retain the existing safeguards.
- Local AI uses actual settings and explicit approval, never an automatic request.
- Folder and paired-device controls retain explicit permission, review and revocation. Navigation from the checkup returns to Your data.
- The overview receives counts/status only, not note or chat text. It does not create another storage writer.

## Verified evidence

Exact candidate based on 151a225 (includes sibling Android room focus fix). Both TypeScript checks; 1,366 core tests across 229 files; 37 notifications across three files; 126 Python tests; nine sharding tests. All 85 previous credential groups byte-equivalent, new group 086 appended. 33 actual browser journeys across 320/390/430: 18 signed-in fictional credential flows (privacy checkup, paired folder, remembered folder, chat history, personal memory and memory consent) and 15 synthetic adjacent flows (archive, device chat, local AI, feature guide and peer Settings). Initial actual 320px screenshot revealed overlapping history/header due to the old absolute scrolling style; dedicated flex layout corrected and tested exact hit targets, no overlap and one-line header. 390px top shows all three main status cards; direct save-chat screen preserves unsent live drafts. Cold reload, peer invalidation, owner separation and note retention after consent off passed. Android Hermes export passed; installed native checkup and paired-device journeys added, actual native device and hosted acceptance still pending.

SHA256 of tested exact web bundle e6436836766e11a4897bf89cf4bdc8948790b7ae69bbde7eb321f81aba22d16a; signed-in fixture web bundle 39d08c644827a5bda5ab6790b72d93abf5cc679cfe9e1f749715f80d11483c03; Android Hermes ab39a40283597f4e71c572e5e4eff685a269e4f8ee25e356566b4e7651a4b7b1.

At Amina's direct request to try the build, the existing owner-only sample preview was updated using the exact tested web bundle, retaining its isolated fictional data fixture and external-request block. Home, chat, room and direct privacy route rendered in Chromium without page exceptions or external requests. Deploy succeeded with Site version 31. This is not a real backend, production release or physical-device acceptance; mock service coverage differs from the real application.
