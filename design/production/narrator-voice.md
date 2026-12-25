# Prepare and play every narrator line

[Backlog #27 · Priority 5](../../TODO.md#priority-5) · [Requirements](../../ROADMAP.md#priority-5) · Brain Tree XX · Revision 1 · December 15, 2026 · In progress

**Outcome.** Every narrator passage has approved audio prepared before the passage is revealed. It plays alongside the displayed words, with clear text even when muted. Aim for the intimate, measured storytelling feel Joey likes in Baldur’s Gate using an original performance. No imitation of an identifiable performer, extracted audio or runtime remote generation.

**Why two branches.** The independent risks are complete audio preparation and correct presentation. [Narrative text](09.md), [the local narrator](../../game/dm-narrator.js), [session presentation](../../game/session-ui.js) and [audio lifecycle](27.md#33--respect-mute-and-backgrounding) are existing references. [NPC voice plan](npc-voices.md) owns the shared cue authorization, speech player, mute and focus behavior. That plan does not depend on these narrator clips.

**Interfaces and boundaries.** Privately join passage revision, exact displayed variant, locale, delivery direction and text digest to a prepared clip or reviewed sequence. A cue may contain only an opaque clip reference and the authorized current occurrence metadata. Never ship unrevealed prose or a browsable future playlist. NPC speech, player questions, UI notices, repeated journal listings and ambient music are distinct. Classify mixed passages by approved speaking role before playback. A missing clip must leave text working and the coverage gate open.

**External inputs.** W1 and W2 can use the written NPC cue proposal now. For W4 use an isolated mock player until #28 branch 2 and 3.1 supply an accepted cue contract and speech channel. W5 and root require #28 branch 3 playback evidence or a verified compatible implementation of that same contract. No wait for full NPC casting. The forecast covers one representative passage batch and integration. Repeat W2 by changed passage set and revise recording effort once W1 measures actual word counts, variants and available original audio. Asset and review waits remain unknown.

## Execution schedule

N = 2 and M = 2. All 4 SMART tasks and 3 integrations are expanded (7 nodes). Needs contains only blocking completions. Linked designs and prior evidence are reference inputs. Rows give a serial order for one available contributor. Roles are proposals. Keep one writer per shared file.

The **uncorrected** active effort is **19–43 hours**, including **5–11 hours** for integration. The checkpoint through W6 accounts for **17–39 hours**. Each window begins once its prerequisites and owner are available. Finish within the indicated active range before dependent work. Estimates are low confidence, with no deadline or budget supplied. Record active work, waiting and calendar duration separately. Revisit the forecast after the first branch.

| ID | Parent | Depth | Outcome | Needs | Window | Hours | Status | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1.1 | 1 | 2 | Build the narrator passage ledger | — | W1 | 3–6 | planned | — |
| 1.2 | 1 | 2 | Prepare original performances and variants | 1.1 | W2 | 6–14 | planned | — |
| 1 | root | 1 | Reconcile prepared narration | 1.1 1.2 | W3 | 2–4 | planned | — |
| 2.1 | 2 | 2 | Synchronize approved text and sound | 1 | W4 | 3–7 | checked | [review](../../evidence/production/spells/overnight/voices/receipt.md) |
| 2.2 | 2 | 2 | Keep navigation and restoration silent when appropriate | 2.1 | W5 | 2–5 | checked | [review](../../evidence/production/spells/overnight/voices/receipt.md) |
| 2 | root | 1 | Join narration to the shared player | 2.1 2.2 | W6 | 1–3 | planned | — |
| root | — | 0 | Accept complete prepared narration | 1 2 | W7 | 2–4 | planned | — |

## Work records

### 1.1 · Build the narrator passage ledger

- **Specific** — Produce a private index of every narrator-bearing screen, passage, variant and text substitution. Mark the speaker for each segment, first reveal point and proof of authorization.
- **Measurable** — Compare the authored inventory with emitted lines from disposable branches. Require a reason for each non-narrator exclusion and coverage keys for repeated, conditional, variable and mixed passages. Record counts and unresolved variants.
- **Achievable** — Narrative owner using the active reader, presenter and approved line inventory. No prerequisites.
- **Relevant** — Every line needs a stable identity before a complete recording pass is possible.
- **Time-bound** — W1, at implementation start. Allow 3–6 active hours including verification.
- **Execution** — Trace actual output rather than inferring the speaker from punctuation. Deduplicate identical performances while preserving occurrence order. Classify unbounded substitutions for resolution.

### 1.2 · Prepare original performances and variants

- **Specific** — Create a short direction sheet and prepare each approved variant before play. Use a consistent storyteller, intelligible phrasing and deliberate pauses. Permit prepared fragments only after a joined line passes review.
- **Measurable** — Compare exact spoken words to the approved text, decode every asset and listen to changed passages and joins. Require no omitted names, clipped endings or wrong emphasis that changes meaning. Record duration, byte count, review disposition and missing keys.
- **Achievable** — Audio producer using the passage ledger, approved original recordings or licensed offline voice resources and a local decoder. Requires 1.1.
- **Relevant** — The intended dramatic feel depends on a coherent performance prepared ahead of the scene.
- **Time-bound** — W2, after prerequisites clear. Allow 6–14 active hours including verification.
- **Execution** — Approve one quiet and one urgent reading. Produce the batch by revision, preassemble variable passages privately and check their rendered wording. Hold genuinely open-ended lines until a prepared exact rendering is possible.

## 1 · Reconcile prepared narration

**Integration** — Narrative lead in W3. Allow 2–4 active hours. Requires 1.1, 1.2. Join each required passage and variant to its reviewed recording. Produce a private manifest and a redacted coverage report for the common player.

**Acceptance** — Pass when every admitted passage resolves to exactly one intended performance and stale or missing audio is separately identified. Archive digests, duration totals and any unvoiced exceptions.

### 2.1 · Synchronize approved text and sound

- **Specific** — Issue the narrator cue for the exact displayed passage. Play alongside text through the shared channel and switch correctly between narration and NPC segments.
- **Measurable** — For a ready local clip, compare text reveal and start on a synthetic clock. Proposed target is within 250 ms of reveal with zero early starts, no stale audio on fast advance and no overlapping voices. Record start differences, text availability and sequence order.
- **Achievable** — Client owner using [shared speech contract](npc-voices.md), the session UI and [audio fixture](../../tests/production-audio27.cjs). Requires 1.
- **Relevant** — The player should hear the passage being read without waiting to continue.
- **Time-bound** — W4, after prerequisites clear. Allow 3–7 active hours including verification.
- **Execution** — Build against the written interface first, then verify on the shared player. Start only when the current occurrence is authorized and visible. Reject late or incorrect assets. Preserve normal advance and Back.

### 2.2 · Keep navigation and restoration silent when appropriate

- **Specific** — Compare uninterrupted narration, skip, mute, background, actor switch, resume and missing-file recovery. Verify prepared audio remains distinct from ambient effects.
- **Measurable** — At 320 and 390 px require readable text, zero automatic replay of a completed occurrence, no audio after permission loss, one play for a new authorized occurrence and no change to gameplay. Save playback counts and state comparisons.
- **Achievable** — Playback reviewer using [focus checks](../../tests/production-audio-focus31.cjs), shared lifecycle evidence and disposable histories. Requires 2.1.
- **Relevant** — Prevents repeated or premature narration after a screen or save change.
- **Time-bound** — W5, after prerequisites clear. Allow 2–5 active hours including verification.
- **Execution** — Invalidate stale decoder callbacks, reuse the shared focus policy and test a corrupt clip. Restore a previous branch and check that future audio cannot be discovered.

## 2 · Join narration to the shared player

**Integration** — Presentation lead in W6. Allow 1–3 active hours. Requires 2.1, 2.2. Run a disposable mixed-speaker passage through text reveal, transition, skip and restore using the accepted common player. Compare the timeline with the prepared manifest.

**Acceptance** — Pass when authorized narration follows the exact text order without overlap, duplicate starts, secret disclosures or blocked input. Capture a timing trace and asset mismatch count.

## root · Accept complete prepared narration

**Integration** — Integration owner in W7. Allow 2–4 active hours. Requires 1, 2. Reconcile the entire narrator ledger and all preparation batches to authorized playback. Review changed passages for continuity and repeat only affected comparisons.

**Acceptance** — Pass when all required narrator variants have verified prepared performances, unresolved required lines are zero and the same client preserves reading, skip, mute and recovery. Archive coverage totals and listening and timing evidence.

## Automation and continuation

**Automation.** 1.1 and 1.2 can regenerate a missing, changed and orphaned clip list from text and audio digests. 2.1 and 2.2 reuse the #28 speech recorder to compare display and audio timestamps. Root coverage can join the two reports by opaque occurrence ID. Keep dramatic direction and the quality of edited joins under listening review.

[Overnight review](../../evidence/production/spells/overnight/voices/receipt.md). 2/7 checks accepted. Approved cues can follow visible text and stop on navigation. Prepared campaign recordings remain open.
