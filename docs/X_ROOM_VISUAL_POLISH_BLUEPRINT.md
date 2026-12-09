# X Room: visual-quality and interaction polish blueprint

**Owner directive, 2026-12-09:** More enhancements are required beyond feature count. A working button is NOT an accepted feature. This document expands `X_ROOM_IMMERSIVE_REBUILD_ACCEPTANCE.md` with scene-level art, motion and experience requirements.

## 1. Design north star

A warm, cohesive pixel-art attic that feels inhabited even when the user does nothing. Every meaningful event should be observable **in the same room**. Character motion, furniture, attention, atmosphere and dialogue must agree with each other. User should not have to navigate away from the room to understand that something happened.

## 2. Scene continuity architecture

- One canonical spatial scene with furniture anchors and a reusable X actor rig. A room-side transition should not make an unrelated new X appear. Keep world state while visiting cupboard side and back.
- Add a visible, natural reason for switching sides: doorway/opening and a camera pan, short walk and turn, or an explicit low-motion crossfade. The current switch is not enough.
- Distinguish scene layers: background walls and window → distant furniture → X and held props → foreground furniture/landed objects → contextual bubble/HUD. Correct shadow scale; objects move with their parent.
- Author interaction envelopes/hotspots from real object bounds, not arbitrary floating UI positions. Place subtle labels only when an object is discoverable; remove permanently floating text buttons.
- Define z-order and occlusion in a centralized scene model. An airplane passing behind a bookshelf should look behind it; when on floor it should not float above X.
- Define scene objects with world coordinates and normalized anchors so 360/390/430px and tablet resize without clipping.

## 3. X character animation bible

- **Seated reference is master**: same head/eyes/hair/clothes colors and apparent proportions in standing/walking/turning. No global stretching.
- Pixel-art frames for idle breathing, eyes turning toward pointer/touch, blink, gaze shift to window, adjusting sleeve, chair rise/settle, walking in both directions, holding an object, placing an object, being surprised, shy, annoyed and sulking.
- Each animation defines initial and terminal poses, anchor continuity, timing, interruption/rollback and lower-motion fallback. No snapping through unrelated poses, ghost duplicates or clipping.
- Hands must physically meet objects for paper folding, teacup, book, letter or gift; no hovering object unconnected to the character.
- X looks toward moving objects for 0.5–2 seconds; small contextual reactions beat repetitive one-liners.
- Trust affects *frequency and intimacy*, not essential access or basic competence. Angry/sulking states don't randomly trap or eject the user.

## 4. Tangibility of minigames and meaningful consequences

For every activity, require four visible beats: **initiation (touch object) → anticipation (X prepares) → action (object truly animates) → consequence (object rests in world and X responds)**. Then return to the same room with no jarring full-screen menu.

- **Paper airplane:** paper on real desk; fold prop, aim with swipe, launch; see successive positions of flight crossing the scene and landing visibly. Distinguish launch/flight/landing/return. Real folded-plane art asset required for final polish; simple geometry is scaffold only.
- **Puzzle box:** actual small box on shelf; fingers spin dials; lid opens and keepsake is visually revealed; clues exist in other furniture, with replay and reset logic.
- **Rock/paper/scissors:** X’s hand gestures physically animate in the room, result registered on his expression before text. Winning changes playfulness, not mandatory coins.
- **Hide and seek/scavenger:** in-scene discovery by tapping cupboard folds, bed blanket, books or window ledge; surprise reveal props in the very spot clicked.
- **Falling stars:** stars beyond window with correct glass clipping. Tap near window without replacing room with a separate stars grid.
- **Rain drawing:** finger strokes belong to the pane; water trails/condensation wipe reveal the world behind the glass.
- **Tea:** X carries cup to table with a walk/hold/place sequence; steam fades; idle conversation continues while cup remains visible.
- **Gifts/keepsakes:** X physically offers gift; opened item persists on shelf or in keepsake drawer. Separate store UI can exist but isn't the interaction payoff.

## 5. Living environment polish

- Window actually changes when curtains are pulled; use layered curtain sprites rather than just tint.
- Lamp beam should originate from physical lamp and affect nearby surfaces/character; subtle warm lighting and cast-shadow sprite.
- Weather and day/night affect window scene first, then soft room ambience; don't indiscriminately darken whole UI.
- Plants show dry/watered/health states visually, never reward overwatering.
- Real paper, blanket, desk items, curtains and cupboard doors change pose in-place when manipulated, with small anticipation and post-action rests.
- Background life: once per several minutes X naturally reads/looks away/yawns/changes activity when appropriate. Avoid rapid repetitive idle loops or interrupting focus sessions.
- Low-overhead animation: prefer transforms and opacity, cancel animations on unmount, avoid timers and component state updates that leak or churn.

## 6. Controls and comfort

- Primary actions by **directly touching objects**; secondary expandable radial/context tools on long-press; keep text-menu fallback for accessibility.
- Avoid overlaying the user’s play scene with full-screen panels or grids. Only use a close-up for detailed inspection, and retain recognizable background.
- Touch gestures need feedback and priority rules: dragging plane must not accidentally navigate side; window drawing must not swipe away room; OS Back should consistently exit current interaction before room.
- Keep controls reachable on 360px phones without horizontal-bar hunting. Use adaptive safe-area inset and contextual positioning rather than adding many permanent buttons.
- Optional **Mute** and **Reduce motion** are first-class. No copyrighted music or mandatory loud sounds; silence should still feel expressive.
- State save: in-progress item activity either completes or is safely reset on relaunch, never creates duplicate claims/coins or disappears without feedback.

## 7. Acceptance QA rubric — review in real time

For each feature mark separately:
- **Visual**: same room visible; scene objects match aesthetic, correct scale/depth, no clipped sprites.
- **Physical**: movement really unfolds across frames and interacts with room geometry.
- **Character**: X prepares, watches, reacts, finishes in coherent pose.
- **Flow**: enter by touching object, intuitive gestures, clean exit and return.
- **Reliability**: no crash or console errors, persistent state; 360/390/430px and desktop tested; reduced-motion alternate verified.
- **Evidence**: before/after captures including mid-action, commit and exact test commands/results. If blocked, say so and leave status unverified.

A feature only counts as **accepted** when all six dimensions pass, not when it merely exists in source code.

## 8. Prioritized delivery increments

P0: **compile and run canonical Expo scene** (there were JSX closing-tag errors corrected by commit `60688c0b78ff46a06d690b67ef29fa38b969a8ba`), visual baseline screenshots, remove old menu-only paper plane, implement flight in world and verified device captures.

P1: X gesture/holding art and paper plane asset; two-side camera/actor continuity; direct furniture interactions.

P2: in-world tea/stars/rain/puzzle/gesture games, natural reaction system, actual persistent decor.

P3: complete 62-feature integration and performance/security/accessibility QA, final owner acceptance of art/experience.

**No new stand-alone menu features count as progress toward owner acceptance until P0/P1 are satisfactory.**
