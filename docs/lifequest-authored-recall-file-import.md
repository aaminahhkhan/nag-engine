# Reviewed authored recall and quiz import

**Scope:** LifeQuest only; review/integrated-room-reliability, PR #22. The tested combined parent is 8c4b810 (includes the independent airplane launch fix). Acceptance register groups 24, 39, 43, 62; issue #7 items 35, 41, 42, 44, 60, 61. This is an additional real study workflow, not a claim that all acceptance groups are done.

## Owner workflow

Open Project cards, select an exam or project, open its recall cards and choose Add recall cards. Choose a local text or Markdown file, or type the same explicit format manually (including in X's existing reviewed authoring flow):

```text
Q: What is a subnet? | A: A logical subdivision
Q: Which join preserves left rows? | A: Inner join | B: Left join | C: Cross join | Correct: B | Why: Left rows remain
```

The file is read locally only after explicit selection. Review the filename/count before replacing any unsaved typed draft. Select individual rows, optionally link to a chapter, and explicitly save. The existing recall library and prior results remain intact. Quiz options and the authored correct letter are retained; the normal quiz practice engine can shuffle display order and still grade the selected answer accurately. This uses exact authored text, not an AI-generated answer key.

## Input and privacy

- Accept bounded UTF-8 .txt/.md, 16 KiB before decoding and a 5,000-character batch limit; 1–10 complete rows. Reject an invalid file as a whole, rather than silently dropping questions. Unsupported or oversized files are rejected before browser byte reading. Strict UTF-8, ambiguous/malformed keys, missing choices and duplicate options are rejected.
- Supports two to four labeled sequential options; the author supplies the exact correct choice and optional explanation. Existing flashcard syntax and literal pipes in flashcard text remain supported. Duplicate or stale saved-card state blocks the atomic save, without replacing existing questions.
- Explicit browser/native document selection, not folder watching. Native request token, account/card/date/time zone and enabled-state guards prevent late results from affecting another draft. The raw file/filename is ephemeral, never uploaded; only chosen authored recall rows persist through the existing owner-scoped save. No model, automatic completion, task, Coin, Trust or reward write.
- The fictional signed-in fixture verifies both same-owner reload and separate-owner isolation. No production data, Supabase changes, deployment or public sharing.

## Build and checks

- Core: 1,343 tests / 224 files; notifications: 37 tests / 3 files; Python native fixture/partition tests: 115; both TypeScript checks, JS/Python/YAML validation and diff whitespace pass.
- Exact authorized fictional-credential web export SHA-256: `edf2da934cddf58282eb45d94414419582ac277286949df363c4715fc120e1e1`.
- Exact offline/synthetic test web export: `c376cbae2b8d39cd132f6858e8a1f14ed137b18431f33453e0cf9545651c0322`.
- Exact Android Hermes export: `426c22ff3f7a77017caa1e1db370fecadea648d1b5afa3ec5bdbf7279000dacb`.
- Actual fictional-credential browser: nine complete width-specific journeys (320/390/430 px each for mixed file import/quiz grading, existing selected-text evidence, and missed-recall practice). All nine passed on the combined export. Visual review at all three widths confirmed readable source/selection/answer UI.
- Existing synthetic X-authored flashcard batch and revision library: 320, 390, 430 px each; all six passed.
- New installed Android evidence-phase scenario selects an actual file via DocumentsUI, discards a preview without losing draft, saves an exact flashcard and quiz, resumes and grades the actual quiz and checks the saved source file bytes and unchanged Coin balance. This scenario is authored and partition-checked, not yet an installed-device pass.
- Physical owner acceptance, release-ready deployment, and all 62 release gates remain open.
