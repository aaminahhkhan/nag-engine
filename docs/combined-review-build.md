# Combined LifeQuest review build

This combines the current Daily Gift, Blue Hour, and continuous-room build with the latest separate review work, without overwriting later designs:

- Agenda: meal/hydration templates and stale-refresh protection, plus the guarded Android QA entry point from the Agenda branch. The current review-before-moving and protected rest flows remain in place.
- Settings: narrow-phone and keyboard fixes, explicit save confirmation, and quiet hours evaluated in the profile’s timezone. Current X dialogue pools retain their newer lines.
- Cards: saved revision practice and a recoverable focus timer.
- X Room: durable hunt discoveries, the approved spontaneous-wake line, and activity dialogue that does not cover the room’s own feedback.
- Wallet: SQL changes for serialized rewards and safeguarded focus claims are included for review. They were not applied to any live database. The browser sample has fictional data and does not verify production payouts or physical notification delivery.

Independent draft branches remain review history, not separate versions users should install. The private sample can be refreshed without merging main.
