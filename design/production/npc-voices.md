# Consistent voices for NPC dialogue

[Backlog #28 · Priority 5](../../TODO.md#priority-5) · [Requirements](../../ROADMAP.md#priority-5) · Brain Tree XX · Revision 1 · December 15, 2026 · In progress

**Outcome.** A returning NPC sounds like the same individual across conversations, changed locations, party switches and cold starts. Only dialogue already released to the active listener can play. Text and choices remain usable with sound disabled, interrupted or unavailable.

**Why three branches.** Speaker identity, audio preparation and live playback require separate proofs. [Witness rules](11.md), [dialogue](09.md), [offline voice adapter](../../campaign/dm-voice-runtime.js) and [speaker checks](../../tests/production-dm-voices-ui.cjs) establish textual identities and variants. They do not establish spoken audio. Reuse [audio behavior](27.md#33--respect-mute-and-backgrounding) and the [existing mixer](../../game/area-art.js). Music and ambience belong to [#25](adaptive-sound.md). [Narrator coverage](narrator-voice.md) is separate.

**Shared proposal for #28 and #27.** This plan owns the common speech player, authorization boundary and lifecycle. A current, committed line issues a revocable cue with role, opaque occurrence ID, approved text digest, voice revision and clip reference or an authorized local speech instruction. A valid cue may play once on reveal. An explicit replay, if already supported, starts a new occurrence. No hidden roster or line text in asset names. Narration uses prepared audio only. Either plan can prepare its own assets from this contract. #27 integrates against this player once available.

**Assumptions.** Use original recordings or suitable licensed offline voices. No cloned performer, remote speech service or upload of game dialogue. Actual voice availability, pronunciation and device cost need review in 1.2 and 2.2. Budget covers the shared player and one representative cast batch. Repeat content preparation for remaining speakers and re-estimate at 1. A text fallback preserves play but cannot count as voiced coverage.

## Execution schedule

N = 3 and M = 2. All 9 SMART tasks and 4 integrations are expanded (13 nodes). Needs contains only blocking completions. Linked designs and prior evidence are reference inputs. Rows give a serial order for one available contributor. Roles are proposals. Keep one writer per shared file.

The **uncorrected** active effort is **32–70 hours**, including **7–15 hours** for integration. The checkpoint through W8 accounts for **20–44 hours**. Each window begins once its prerequisites and owner are available. Finish within the indicated active range before dependent work. Estimates are low confidence, with no deadline or budget supplied. Record active work, waiting and calendar duration separately. Revisit the forecast after the first branch.

| ID | Parent | Depth | Outcome | Needs | Window | Hours | Status | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1.1 | 1 | 2 | Identify every speaking role | — | W1 | 2–4 | planned | — |
| 1.2 | 1 | 2 | Specify a voice for each identity | 1.1 | W2 | 3–6 | planned | — |
| 1.3 | 1 | 2 | Bind voices through campaign changes | 1.1 1.2 | W3 | 2–4 | planned | — |
| 1 | root | 1 | Approve the cast register | 1.1 1.2 1.3 | W4 | 1–3 | planned | — |
| 2.1 | 2 | 2 | Prepare authored dialogue clips | 1 | W5 | 3–8 | planned | — |
| 2.2 | 2 | 2 | Handle dynamic NPC speech | 1 | W6 | 4–9 | planned | — |
| 2.3 | 2 | 2 | Authorize audio for a displayed line | 1 | W7 | 3–6 | checked | [review](../../evidence/production/spells/overnight/voices/receipt.md) |
| 2 | root | 1 | Join private audio and permitted cues | 2.1 2.2 2.3 | W8 | 2–4 | planned | — |
| 3.1 | 3 | 2 | Play speech alongside readable dialogue | 2 | W9 | 3–7 | checked | [review](../../evidence/production/spells/overnight/voices/receipt.md) |
| 3.2 | 3 | 2 | Preserve focus and restart behavior | 3.1 | W10 | 2–5 | checked | [review](../../evidence/production/spells/overnight/voices/receipt.md) |
| 3.3 | 3 | 2 | Verify repeat appearances by ear | 3.1 3.2 | W11 | 3–6 | planned | — |
| 3 | root | 1 | Qualify speech playback | 3.1 3.2 3.3 | W12 | 2–4 | planned | — |
| root | — | 0 | Accept consistent NPC voices | 1 2 3 | W13 | 2–4 | planned | — |

## Work records

### 1.1 · Identify every speaking role

- **Specific** — Inventory all actual NPC speech producers and distinguish named characters, stable generic identities, narrator passages, player quotations and controls.
- **Measurable** — Compare a repeated appearance, two speakers with the same label, a renamed character and a menu hint. Require one classification per emitted line and no inferred identity from display text. Record aggregate coverage.
- **Achievable** — Dialogue owner using [dialogue renderer](../../game/dm-narrator.js) and active campaign presentation paths. No prerequisites.
- **Relevant** — The same name can refer to different people and one person can change names.
- **Time-bound** — W1, at implementation start. Allow 2–4 active hours including verification.
- **Execution** — Trace trusted speaker IDs before formatting. Identify any emitter missing a stable identity or audience and leave it unvoiced pending a verified binding.

### 1.2 · Specify a voice for each identity

- **Specific** — Create a versioned casting table of stable voice, pace, pronunciation and permissible emotional variation. Record asset provenance and availability.
- **Measurable** — Compare greeting, warning and return samples from the same character against another role. Require a consistent identity across moods, distinct intended speakers and reviewed use rights. Save a casting review and missing-source list.
- **Achievable** — Audio designer using the role inventory and approved local recordings or voice samples. Requires 1.1.
- **Relevant** — Consistency is audible as well as a matching ID.
- **Time-bound** — W2, after prerequisites clear. Allow 3–6 active hours including verification.
- **Execution** — Review original samples with a listener. If no suitable approved source exists, hold that voice and continue with synthetic audio for interface work.

### 1.3 · Bind voices through campaign changes

- **Specific** — Resolve a stable local voice revision by story identity and campaign, independent of current actor, encounter order or visible label.
- **Measurable** — Shuffle encounters, switch listeners, reload and change an unrelated casting entry. Require the same voice for every repeat appearance and no accidental identity merge. Capture anonymous key comparisons.
- **Achievable** — Host owner using [personal history](../../tests/production-dm-history31.cjs) and reader revision data. Requires 1.1, 1.2.
- **Relevant** — A character acquiring a personal history must not change voice on reload.
- **Time-bound** — W3, after prerequisites clear. Allow 2–4 active hours including verification.
- **Execution** — Bind dynamic speakers to a persistent authorized identity. Preserve pinned selections. Treat missing or retired assets as unavailable rather than recasting silently.

## 1 · Approve the cast register

**Integration** — Narrative lead in W4. Allow 1–3 active hours. Requires 1.1, 1.2, 1.3. Join speaking-role classifications, approved voice samples and persistent mappings into a private roster with a public coverage count.

**Acceptance** — Pass when all admitted roles have one stable mapping and reviewed samples, ambiguous roles remain isolated and missing voices are counted. Archive roster and review digests.

### 2.1 · Prepare authored dialogue clips

- **Specific** — Prepare clips for known lines keyed by exact approved text, locale, voice and performance revision. Retain only authorized source assets privately.
- **Measurable** — For each batch compare required and prepared keys, check decoding and listen to changed lines for clipped words or pronunciation errors. Require no incorrect voice or substituted text. Save aggregate gaps and asset sizes.
- **Achievable** — Audio producer using the cast register and reviewed dialogue variants. Requires 1.
- **Relevant** — Frequently repeated authored dialogue needs predictable sound and low start latency.
- **Time-bound** — W5, after prerequisites clear. Allow 3–8 active hours including verification.
- **Execution** — Normalize technical formatting without changing wording. Render or record once per distinct performance and invalidate obsolete variants.

### 2.2 · Handle dynamic NPC speech

- **Specific** — Determine and implement a consistent local path for runtime variants that cannot be fully prepared, preserving the cast identity and listener restrictions.
- **Measurable** — Change an approved variant and inject private quotation, markup and an unknown speaker in synthetic inputs. Require the right voice on the admitted line, no unauthorized speech, no external request and no blocked UI. Record available modes and time to first audio.
- **Achievable** — Speech owner using approved offline voice resources and a synthetic conversation. Requires 1.
- **Relevant** — Dynamic conversations must not silently switch performers or leak private text.
- **Time-bound** — W6, after prerequisites clear. Allow 4–9 active hours including verification.
- **Execution** — Prefer prepared variants. Evaluate local generation only for authorized content and a matching voice. Keep unsupported cases text-only and record the missing capability for root.

### 2.3 · Authorize audio for a displayed line

- **Specific** — Issue a bounded speech cue from a committed line, binding current audience, role, occurrence and approved revision. Limit media access to the matching projection.
- **Measurable** — Alter speaker, recipient, line digest, revision or play. Require refusal for each mismatch and zero cues for unobserved, pending or discarded speech. Save redacted authorization counts.
- **Achievable** — Session owner using the existing speaker receipt and [desktop projection](../../campaign/session-desktop40.cjs). Requires 1.
- **Relevant** — An audio resource must reveal no more than the displayed line.
- **Time-bound** — W7, after prerequisites clear. Allow 3–6 active hours including verification.
- **Execution** — Validate against the current reader, use opaque references and reject guessed paths. Recheck permission before delivery and playback. Clear stale work on observer changes.

## 2 · Join private audio and permitted cues

**Integration** — Speech lead in W8. Allow 2–4 active hours. Requires 2.1, 2.2, 2.3. Feed authored and dynamic samples through one authorization boundary and publish the shared cue contract for narrator playback.

**Acceptance** — Pass when only an approved committed line resolves to its matching voice and text, no unauthorized asset names escape and unresolved audio falls back to text. Save delivery and rejection counts.

### 3.1 · Play speech alongside readable dialogue

- **Specific** — Build one shared speech channel with role-aware cues, bounded queue, clear text, mute, interruption and music coordination.
- **Measurable** — Reveal successive lines, interrupt the first, mute and change speaker. Require no overlapping stale speech, no speech while muted, readable text and no duplicate game action. Capture line-to-play counts and gain recovery.
- **Achievable** — Client owner using [audio sink checks](../../tests/production-audio27.cjs) and dialogue UI. Requires 2.
- **Relevant** — The voice must support rather than delay the conversation.
- **Time-bound** — W9, after prerequisites clear. Allow 3–7 active hours including verification.
- **Execution** — Start on authorized text reveal. Abort late decodes on dismissal. Prioritize the current line and restore prior background gain on every completion path.

### 3.2 · Preserve focus and restart behavior

- **Specific** — Invalidate queued speech on app background, screen change, disconnect and reload. Preserve the character mapping independently of playback position.
- **Measurable** — Interrupt a clip before and after its first frame and reopen the same line. Require zero automatic duplicate starts, zero lingering sources and the same voice on a new occurrence. Record source counts and recovery outcomes.
- **Achievable** — Playback owner using [audio focus checks](../../tests/production-audio-focus31.cjs) and disposable views. Requires 3.1.
- **Relevant** — A resumed save should not repeat or misattribute speech.
- **Time-bound** — W10, after prerequisites clear. Allow 2–5 active hours including verification.
- **Execution** — Tie playback to the current display generation and occurrence. Cancel stale callbacks, close buffers and test an unavailable audio device.

### 3.3 · Verify repeat appearances by ear

- **Specific** — Compare each admitted voice across two encounters, both listeners where permitted and a restored visit. Include two similarly named speakers.
- **Measurable** — Require the same intended speaker to be identifiable across appearances, no unintended voice substitution, correct words and no sound for a private line on the wrong screen. Save anonymized review dispositions and discrepancies.
- **Achievable** — Independent reviewer using synthetic dialogue, approved audio and [phone-size speaker checks](../../tests/production-dm-dialogue-ui.cjs). Requires 3.1, 3.2.
- **Relevant** — A matching technical key alone cannot prove believable continuity.
- **Time-bound** — W11, after prerequisites clear. Allow 3–6 active hours including verification.
- **Execution** — Use a blind paired listening check for changed voices and deterministic key checks for unchanged ones. Keep missing samples or unreviewed deliveries open.

## 3 · Qualify speech playback

**Integration** — Client lead in W12. Allow 2–4 active hours. Requires 3.1, 3.2, 3.3. Combine repeat listening, playback counters and lifecycle interruptions in one authorized offline journey. Supply a reusable player receipt to the narration plan.

**Acceptance** — Pass when text and choices remain available, the intended voice persists after restart and no queued line outlives permission. Archive the focus trace and listening verdicts.

## root · Accept consistent NPC voices

**Integration** — Integration owner in W13. Allow 2–4 active hours. Requires 1, 2, 3. Join the complete speaking roster and all authorized variants to verified audio and the common player. Revisit any text-only exceptions before acceptance.

**Acceptance** — Pass when all required NPC speech has a stable verified voice across repeat appearances, hidden speech stays silent and playback never changes a decision. Save the coverage comparison, asset revision and outstanding count of zero.

## Automation and continuation

**Automation.** 1.1 and 1.3 can detect identity collisions and remapping. 2.1 and 2.3 can derive missing and stale clip keys from authorized line revisions. 3.1–3.3 can log anonymous playback and focus counters for reuse by #27. Keep casting, intelligibility and pronunciation under listening review.

[Overnight review](../../evidence/production/spells/overnight/voices/receipt.md). 3/13 checks accepted. The speech channel accepts only approved witnessed lines. No campaign performances are active.
