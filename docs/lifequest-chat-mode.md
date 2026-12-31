# How X works — honest conversation and local AI scope

Owner feedback: ordinary chat should feel natural, and the user specifically asked how rule-based chat can understand many different messages without an AI model. This extends acceptance groups 36, 39, 40 and 62 (issue #7 items 31, 33, 35, 59 and 61). It does not close a physical-owner or release gate.

## What was wrong

A genuine fictional account in the prior exact `a7ce9135` signed-in browser build at 320 px showed only a small mode label. "Does this use AI?", "Rule based?" and "u ignore me?" each got the generic misunderstanding response. The next shared parent `2df4a2cc` changes the room curtain art only; this Chat path was unchanged. [Before, header](evidence/chat-mode-320/before-header.png) and [before, actual questions](evidence/chat-mode-320/before-questions.png) show the running prior app, not a mockup.

## Changed behavior

- Chat's mode rail now has an explicit 44px **How X works** entry. It opens an owner-scoped, focused reading surface with the existing blue-hour design: paper introduction, blue examples, sage limits, warm-gold optional AI. The actual selected/not-enabled model status appears immediately; selected never claims connected. Examples are informational, not task commands. The surface can be dismissed via its header, bottom return, web Escape or Android Back. Underlying conversation is kept mounted but hidden from interaction/accessibility; another account does not inherit an open guide.
- Ordinary typed questions about the mode, interpretation limits or AI privacy are recognized by an explicitly bounded parser, including "Does it use AI?", "Rule based?", "How do you understand me?" and "Rule based? but we could say a lot of things, how will it work?". Replies are authored, current-configuration-aware, honest about incomplete interpretation, and distinguish verified saved planner data from model replies. These exact information questions return before consuming a pending task review, draft, task reference or optional AI offer. Mixed planner/safety/model prompts are not captured by this parser.
- Specific short complaints about being ignored or unanswered now have eight distinct, nonjudgmental attention-repair responses (not ordinary annoyed banter), independent of Trust/intensity. For example the actual first response to "u ignore me?" is "No, I’m here. Sorry if I missed what you meant." No imagined human activity, promises, task/reward/Trust mutations or unsolicited AI request.
- No change to planner actions, existing tool catalogue, model setup/consent, privacy policy, or stored account values. All optional model requests still need their own explicit review. The guide does not probe a model or send any message. Normal history preferences stay unchanged.

## Actual visual evidence

[Chat entry](evidence/chat-mode-320/after-header.png) · [Guide](evidence/chat-mode-320/after-guide.png) · [Privacy and return](evidence/chat-mode-320/after-privacy.png) · [Actual repair reply](evidence/chat-mode-320/after-repair.png) · [Model selected, no connection claimed](evidence/chat-mode-320/after-configured.png).

The first attempted repair reused the ordinary "Fair. What bothered you?" pool; inspecting the actual 320px screenshot exposed the mismatch. The final dedicated attention-repair intent and status-at-top guide were then rebuilt and tested at 320/390/430px, including normal/reduced motion. All three final screenshots were inspected.

## Local verification

The new genuine signed-in browser journey uses fictional Agenda Birch and Returning River with the actual Supabase client and isolated credential HTTP service. All three phone widths pass: guide entry and minimum target, statement and privacy read, hidden underlying controls, exact unsent text and tool search preserved, Escape and focus return, typed questions and repair, open task draft remains unchanged, explicit device-local AI configuration without a probe or model request, information question preserves the exact unapproved AI message, cancellation without sending, reload and independent account sign-in. No planner/reward/memory write, external request or local model request was observed. The baseline did reproduce all three fallback responses. Core tests include the exact input boundaries, strict/gentle repair tone, eight non-repeating responses and factual configuration-dependent wording.

Exports of the tested tracked app source from parent `2df4a2ccffe22c401921140dbfe6254bd7d44164`:
- Signed-in web SHA256 `26641a6cd965f8211c5f827905efa4ef44f19fd83025f79c7edf412269b87010`.
- Synthetic web SHA256 `398fd7b86327c534695ce4704bf3a467f3cc976c9604f6adf854514fd8a5b3c6`.
- Signed-in Android Hermes SHA256 `ed179dffeb35cdca70a61b09b8d748b7993bcdfcf5df0c0c23e8f6f3ed690932` (source export, not an installed Android run).

Exact final local results: 24 phone-width browser journeys passed (15 genuine credential: capability, local conversation, social conversation, user-led story, and purpose-grouped actions at all three widths; nine synthetic: quick tools, X voice, and Local AI Settings at all three widths). 1,511 core tests in 259 suites, 41 notification tests in 3 suites, 162 Python fixture/harness tests, both TypeScript checks, all three exports, JS/Python syntax and diff checks passed. Manifest SHA256 `996ba74e02975338fae5aa6e26c29aa0f6cf4d0174969cb0d286023893c7d2ef`, 130 groups with all earlier 129 definitions exactly preserved.

`credential-130` adds this complete genuine browser scenario without changing any of the 129 previous definitions. The existing mandatory installed chat-tools phase adds real guide open, Android Back, exact draft preservation, explicit header close, typed explanation and repair checkpoints; installed result is not yet available. Model availability, real owner/deployed account data, physical phone accessibility, owner visual approval and full release remain separate gates. No main/private preview/deployed backend or other repository changes.
