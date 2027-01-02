# Keep a stale card review visibly recoverable

## Actual reproduction

The ece0750 Android engagement job 162123962320 failed at the UTC date rollover. Artifact 18099014092 contains a real installed-app UI hierarchy with the actual Deadline field, date 28 Dec and **enabled=false** (as intended for a stale calendar review), but the notice is below the fold. A focused browser reproduction on a879682 authenticated through the fixture, authored a normal draft, selected Today and advanced across midnight: save correctly disabled and original unchanged, but no fixed warning or accessible cancel was visible. At 320 px the bottom notice clipped out of the viewport.

## Change

An amber fixed notice directly beneath the card header now gives the existing precise stale-calendar or stale-peer reason, and offers the original cancel operation (44 px minimum) without hunting below disabled fields. The stale form's exact unsaved values remain visible but not writable; the old draft cannot silently save. The same fixed notice covers the final exam/study move review, retaining disabled confirm/back. No duplicate cancel, automatic draft replacement, task, or reward. On reopen a new explicit review uses the current date and latest saved card.

Added true credential-authenticated midnight journeys at 320/390/430: author, old day, advance clock, stale-save refusal, fixed warning/Cancel in viewport, original bytes unchanged, cancel, fresh new-day authoring, save exactly once, cold restore, no reward/task mutation. Real credential ordinary editor (including stale peer and slow storage lock), offline and signed-in synthetic atomic exam-deadline reviews pass all three widths (12 journeys total). Actual 320/390/430 screenshots and 430 atomic final-move notice inspected.

Exact browser export hashes:
- Credential index-07f68d63cee91df2af0baeb111f0c2c4.js SHA256 f75e0432355b885667a91f61e2c249c7cbc910adecb2902c0898721458fe8597.
- Internal index-d03dd51746cb37f6b0094517f1509820.js SHA256 c3cb3329f6a6431a1d5b0fb7b53a7e973a2e644275464b1b1bb623af5903a6bc.
- Synthetic index-94f36444d5b731af0ac5c8f40fd7d439.js SHA256 f7dab9e8d6fc32bd87c12104e9664e7d631e3a4981caa541092730fb66c0ef81.

Native engagement test may now retry only on a demonstrably changed real UTC profile day while explicitly observing the visible stale-refusal notice and cancelling. Exact new native and hosted runs pending.

## Other observed prior CI date-sensitive failures (not waived)

- ece learning 162123962309 artifact 18097204668: actual open-time summary displays 30 Dec with 0 untimed tasks and 1 untimed study session; the journey created its task for yesterday's relative tomorrow, and asked for tomorrow again after midnight. Use an exact captured date throughout each authored scenario while independently checking relative date semantics.
- ece domain 162123962342 artifact 18097869478: selected 29 Dec Timeline explicitly refused with "Calendar changed", asking user to reselect; test attempted the old source filter. Verify stale refusal, then explicitly re-open same intended saved calendar date and resume exact assertions.
- ece care 162123962325 artifact 18098863433: Help route opens **Today** on the next day, correctly 0 mL; previous-day 250 mL was recorded and confirmed before crossing midnight. Capture the exact record date when authored, use day chooser after reopen, and verify both original-day data and current-day empty state when appropriate.
- ece account 162123962298 artifact 18099825338: 23:54 profile time; plan-rest UI shows no suggestion, likely because insufficient time remains today. Need exact chosen real free window and proof of estimate retention rather than expecting a task to fit just before midnight.
- Earlier 4d4ff10's exact signed-in and Agenda aggregate passed on hosted CI. These findings do not yet prove every cause or fix; actual rollover and original assertions must be checked again. Prior ece offline shortcut dimensions failure locally passed three widths; intermittent test still tracked.

Main, private preview and production untouched. All 62 full physical/owner gates open.
