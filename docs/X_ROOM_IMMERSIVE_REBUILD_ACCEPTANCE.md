# LifeQuest X Room — immersive experience rebuild (owner directive, 2026-12-09)

## Nonnegotiable product intent

The room is the **world in which activities happen**, not a visual landing page leading to boxed minigames. X is a character who occupies a coherent space, not a static image next to generic forms. The owner explicitly rejects the current poor-flow, menu/card/score-screen experience. Fix the actual Expo app, not a separate HTML prototype. Preserve the original seated X design and approved 62-feature vision.

The recent core helpers and RoomActivities were scaffolding, **not a finished UX**. Do not call them complete.

### Verified source-level failures to eliminate
- `apps/mobile/src/components/RoomActivities.tsx` computes `airplaneFrame({ ..., elapsedMs: 2500 })` once when the Throw button is pressed; displays `Landing score` in a card. **The plane never travels visibly through the actual room**. This is the concrete owner complaint and must be rebuilt first.
- Same component presents the puzzle, hunt, RPS, airplane and keepsake list as separate menu/card activities with text buttons rather than physically inspecting/using room props.
- Rain drawing, tea/snacks, falling stars and future letters are largely independent full-screen panels; make their actions native to the world, with overlays only for necessary fine control.
- `ConnectedRoomPreview.tsx` is still titled and structured like a preview; the cupboard side should be an ordinary room area with purposeful navigation, not a disconnected demo.
- `XRoomScene.tsx` preserves some interactions but still uses action bars, hotspots and modals as primary navigation. Bring interactions into the world.

## Core UX rule for all room features

**Discover in room → approach / examine real prop → action visibly happens in room → X sees, reacts, remembers → user returns naturally to same room state.**

1. The room backdrop remains recognizable during play. Avoid replacing it with a full-screen score/game menu.
2. Actions originate from relevant **visible, tappable objects**: desk paper, window, cupboard, shelf, teacup, character hands. Optional accessible navigation menu can remain secondary; it must not be primary for sighted players.
3. Use deliberate, coherent animation states (reach, pick up, move, play, settle); correct floor/chair anchors and visual z-order. Do not simply calculate a completed result and display it.
4. Use handcrafted consistent pixel assets; no generic emojis, mismatched vector stickers, floaty score cards or random UI gradients as substitutes for the actual objects. Reuse assets where suitable, create coherent new art where needed.
5. X's face/head size, silhouette, torso/limbs, clothing, scale and position remain consistent across seated/standing/walking/turning/corner poses. Restore seated X reference. No sprite stretching, duplicate ghost limbs, teleporting between sides, sliding, clipped sprites or floating feet.
6. X is autonomous without being noisy: reading, small idles, gazing at window, folding paper, moving across room, reacting contextually. Pokes depend on activity/location/trust. Do not spam repeating text, forced popups or timers ejecting the user.
7. Meaningful actions save per user; transitions, phone restart/reload and offline mode preserve progress. Server-authoritative rewards stay server-authoritative; no accidental economy duplication.
8. Real mobile input: use pointer/touch interactions, large enough interactive hit areas, 360/390/430px checks, screen rotation safe layout, reduced-motion alternatives, OS back handling and accessible labels.
9. Room state not separate copies: do not let a cupboard game move X while chair room state incorrectly says he sits there; ensure one authoritative room-state machine.
10. Provide a restrained HUD only when useful. Score can appear *after* real action as a subtle prop/X reaction, not as the activity itself.

## Feature-specific rebuild acceptance

### A. Paper airplane — highest priority, owner named
- Paper is a visible object on X's actual desk. Interacting shows X lifting/folding it; there should be an airplane sprite visibly in his hand / in world space.
- Owner drags/swipes or chooses direction naturally; an accessible alternative may use controls.
- On throw, airplane visibly **flies across the room** with multiple successive animation frames, a plausible arc and changing rotation. It moves relative to the room and objects, not a separate panel.
- Proper depth: airplane may travel in front of X or behind furniture as appropriate. It lands on a real room surface or floor, not at a text-only endpoint. If it hits another prop, acknowledge it.
- X looks at its flight and reacts to landing (small pose/micro-expression and dialogue); replay picks up or refolds the plane.
- If the room backgrounds before landing, return to X holding the folded plane with the selected aim intact. A new throw requires an explicit action, and the interrupted throw does not record a landing or update the keepsake.
- Validate actual appearance on 360px phone and desktop. Record short capture/screenshots of launch, mid-flight and landing. **Fails if only `Landing score` is shown.**

### B. Rock-paper-scissors
- Trigger by tapping X when contextually available; X visibly raises a hand and performs count/hand pose, user selects a gesture via compact in-scene overlay.
- Reveal both gestures as animation near the two participants; X reacts visually and says a context-aware one-liner. Score is incidental and optional; persists.
- No generic list screen with 3 buttons as the whole game.

### C. Puzzle box
- A tangible box on shelf/cupboard; inspect opens a close-up **of that same box** with a recognizable room behind it.
- Turn three physical dial sprites with tactile clicks and feedback, open lid with animation after correct code, see the reward on shelf/in hands.
- Hints are found in-world (book/window/note), not purely a `Read clue` button in a form.

### D. Scavenger hunt and hide-and-seek
- Search via tapping actual props in both room sides, not `Search desk` / `Search bed` textual list buttons.
- Small reveal animations as object is moved/inspected, X may hint unprompted. Collected clues persist, no duplicate awards.
- A hide-and-seek activity should involve X changing real positions behind objects, not an abstract guessing dialog.

### E. Rainy-window drawing
- User draws directly on the glass of the **existing visible window** on a rainy day (or optional mode); glass/translucency and room behind remain evident.
- Accurate finger tracking; clip strokes to window pane, eraser/undo unobtrusive, persist locally, don't hijack taps meant for leaving.

### F. Falling stars
- Stars fall in/near the actual room window at night with perspective/particle motion, tap to catch, with X watching/reacting.
- A separate isolated star-grid page does not satisfy the vision.

### G. Tea, snacks, gifts and keepsakes
- X fetches/places teacup or snack on room desk/table, sits with user, naturally responds; don't treat this as a generic multi-choice text form.
- Gift is presented physically by X or discovered in a room location, claimed under existing backend daily-gift rules (never a wished-for item).
- Collected keepsakes visible physically on shelf/drawer, can be inspected. No substitute list of labels for actual objects.
- X’s recycle bin is a physical prop beside the desk. A discarded draft is available only after the same account has opened the corresponding saved room note. Inspection is read-only, leaves folded notes private, and returns to the same prop. Check empty, folded, opened, cold reload and separate accounts.

### H. Room furniture, ambient world and transitions
- Cupboard physically opens and has visible contents. Window curtains actually change on room artwork; lamp visibly lights local area; watered plant visually responds. Existing recently added `RoomLivingPanel` alone is a settings-style menu: improve by making in-scene props the main controls.
- X must transition between both sides with coherent movement and proportions. Both sides accessible without developer flags, visually consistent, no static preview labels.
- Natural day/night lighting, optional weather; avoid animation overdraw, flicker or misplaced transparent overlays.

### I. Plans, study, memory and user goals
- Essential productivity remains effortless. Study-with-X should begin at actual desk, task completion should change room/story state gradually. Important reminders visible without gamification hiding them.
- X's notes, trust, relationships, contextual dialogue and history should connect actions over time; avoid repeated stock lines.

## Implementation strategy — integrated vertical slices

Do not add ten disconnected screens just to tick off checkboxes. First repair the scene renderer and X pose/state continuity, then deliver **one excellent in-world paper-airplane experience** end-to-end, with capture + live verification. Use same world-scene interaction infrastructure for RPS/puzzle/scavenger/rain/stars/tea. In later runs group 2–4 related complete, tested interactions per large commit series; QA between changes; track all 62 planned features with status **not started / scaffold / integrated / human-tested / approved**. Never mark merely scaffolded code as done.

Use existing `packages/core` simulation functions as models when useful, but drive them frame by frame with React Native Animated/Reanimated supported by current dependencies. Do not invent asset paths. Avoid network/paid AI requirements and don't mutate production data. Prevent conflict with Chuchu's work and read current HEAD before each edit.

## Mandatory live human QA acceptance

On each run attempt to open the actual **latest build** in an interactive browser/device. If it cannot launch due to auth, unavailable runtime/browser, or missing credentials, report **BLOCKED** with exact reason, instead of saying tested. Don't use a stale hosted preview as proof. Never assert "finished" from source review alone.

For real QA: navigate home → room chair → talk/poke X → touch desk paper → aim/throw plane, witness it traverse room → land → X responds → return, then chair↔cupboard via tap and swipe → inspect cupboard/drawers/shelf/bed/curtains → use every minigame in world → save/reload and inspect persistence → test phone 360/390/430px and desktop. Check background/sprite ratio, popovers/hit areas, overdraw, keyboard/back, touch gestures, console errors, React warnings, typecheck, Vitest, Expo export, and report exact output. Compare screenshot frames **before and after**; fix each reproducible failure and retest.

Owner acceptance requires it to look and feel *crafted*, with **real spatial consequences and no third-rate boxed gameplay**. Preserve continuity/meaning, not just feature count.
