# 68 · Automatic adventure interpretation

Priority 1 · Brain Tree XX · revision 1 · complete · 13/13 accepted

Convert supported text patterns to candidate rooms, encounters, connections and effects. Preserve evidence for every decision and present the smallest unresolved question to an agent. Keep unconfirmed records out of playable releases.

## What other games do

[PDF to Foundry](https://foundryvtt.com/packages/pdftofoundry/) supports particular adventures. Its [import notes](https://pdftofoundry.burntpopcorn.net/version-3-0-0-released/) describe matching NPC art and actors to imported material. [Deidril’s importer](https://foundryvtt.com/packages/pf2-pdf-en-import/) produces separate scenes, actors and journal entries. These are examples of supported formats. None demonstrates reliable interpretation of arbitrary prose. Use format-specific extraction, reusable entity matches and evidence for every inferred relationship.

## Inputs and decisions

[Source reader](../../campaign/mapmaking/source63/README.md), [expedition intake](../../campaign/compiler64/expedition/README.md), #67 schema and local approved source samples. Operate offline without a vision model. When a page cannot be read, retain its reference and request only the relevant interpretation.

**Contract.** Document hash plus page, line and region IDs → typed candidates, cited decisions and unresolved records. Accept records through #67 and pass placement references to #69. Never infer an authoritative story outcome solely from a matching name.

## Schedule

N = 3, M = 2. Each of the three outcomes has three separately checkable tasks. All nine leaves and four integrations are expanded. The root has depth zero. Its three children are numbered 1–3. Dotted IDs belong to the integer parent at depth two. The work proceeds in table order, integrating each branch before starting the next. Each task uses its predecessor’s output and the inputs above. Other plans are references unless listed as prerequisites here.

Start with #67’s accepted rule vocabulary when authorized. Existing source samples are available for initial analysis. All roles describe responsibilities. One developer can fill them sequentially with independent checks at integration. **Uncorrected** planning allowances are active minutes, including verification. A sequential run budgets 112 active minutes, with the same elapsed allowance if uninterrupted. Record any access or device wait separately. No deadline was supplied.

## Tasks

| ID | Specific | Measurable | Achievable | Relevant | Time-bound | Execution |
|---|---|---|---|---|---|---|
| 1.1 | Create stable references for native text, page geometry and notes. | Process the same input twice and compare all references. Change one paragraph and identify affected references. | Import author using the listed inputs after authorization | Preserve traceability on revisions. | After authorization, 8 min | complete · [evidence](../../evidence/production/adventure-interpretation68/receipt.md) |
| 1.2 | Recognize headings, stat blocks, tables and repeated furniture lists by format. | Use a numbered list inside a room and a die table. Require the same area count as the source and every die face accounted for. | Import author using the listed inputs after 1.1 | Avoid turning rows into rooms. | After 1.1, 12 min | complete · [evidence](../../evidence/production/adventure-interpretation68/receipt.md) |
| 1.3 | Group pages, map labels, handouts and descriptions by cited section. | Pair an illustration with its keyed area. Leave a duplicated label unresolved and preserve both alternatives. | Import author using the listed inputs after 1.2 | Provide clean input for linking. | After 1.2, 10 min | complete · [evidence](../../evidence/production/adventure-interpretation68/receipt.md) |
| 2.1 | Resolve entity names and quantities against the existing stock and encounter library. | Check exact, aliased and ambiguous names. Require correct quantities and a visible hold on ambiguous matches. | Compiler author using the listed inputs after 1 | Avoid hand transcription. | After 1, 10 min | complete · [evidence](../../evidence/production/adventure-interpretation68/receipt.md) |
| 2.2 | Translate recognized conditions, consequences and rewards into supported rule records. | Compare a key, threshold and trap against known answers. Never emit a positive grant from negated text. | Compiler author using the listed inputs after 2.1 | Transfer narrative logic accurately. | After 2.1, 16 min | complete · [evidence](../../evidence/production/adventure-interpretation68/receipt.md) |
| 2.3 | Separate player descriptions from hidden triggers and unresolved facts. | Inspect the player view before and after a reveal. Require no hidden text before discovery and preserve the source in private evidence. | Compiler author using the listed inputs after 2.2 | Prevent premature disclosures. | After 2.2, 9 min | complete · [evidence](../../evidence/production/adventure-interpretation68/receipt.md) |
| 3.1 | Group related holds into minimal questions with source spans and allowed alternatives. | Feed two references to the same disputed door. Generate one question with both citations and accept an unresolved answer. | Integration owner using the listed inputs after 2 | Reduce repeated agent reading. | After 2, 9 min | complete · [evidence](../../evidence/production/adventure-interpretation68/receipt.md) |
| 3.2 | Cache approved dispositions by content and rule revision. | Rerun unchanged input with no repeated decisions. Change one fact and verify stale downstream outputs are invalidated. | Integration owner using the listed inputs after 3.1 | Reuse prior interpretation safely. | After 3.1, 10 min | complete · [evidence](../../evidence/production/adventure-interpretation68/receipt.md) |
| 3.3 | Benchmark known and unseen adventures against independent annotations. | Report correct, false, missing and held records plus agent tokens. Refuse release if required obligations are unresolved or contradicted. | Integration owner using the listed inputs after 3.2 | Measure unattended accuracy. | After 3.2, 12 min | complete · [evidence](../../evidence/production/adventure-interpretation68/receipt.md) |

## Integrations

| ID | Deliverable | Required children | Owner | Method and acceptance | After children | Status |
|---|---|---|---|---|---|---|
| 1 | Source segmentation | 1.1–1.3 | Import author | Run an indexed one-page adventure and a multi-page sample. Record coverage of every nonblank span, with tables and headings kept distinct. | 4 min | complete · [evidence](../../evidence/production/adventure-interpretation68/receipt.md) |
| 2 | Structured records | 2.1–2.3 | Compiler author | Compile the accepted subset using #67. Check one-to-one source dispositions and attach rejects to the smallest relevant passage. | 4 min | complete · [evidence](../../evidence/production/adventure-interpretation68/receipt.md) |
| 3 | Agent handoff | 3.1–3.3 | Integration owner | Replay a corrected import and score a different publisher without changing rules between runs. Save coverage, errors and intervention counts. | 4 min | complete · [evidence](../../evidence/production/adventure-interpretation68/receipt.md) |
| root | Automatic adventure interpretation | 1, 2, 3 | Coordinator | Produce a loadable supported example, an exceptions-only queue and an independent comparison. Require complete accounting with no silently omitted source lines. | 4 min | complete · [evidence](../../evidence/production/adventure-interpretation68/receipt.md) |

## Evidence and continuation

Accepted for the documented authoring syntax. The #67 control compiled and ran in #70. The independent publisher trial exposed false headings. After correction all 53 sampled obligations still need interpretation. Neither publisher import is approved. [First attempts, regression and native evidence](../../evidence/production/adventure-interpretation68/benchmark/receipt.md). [Checks and boundaries](../../evidence/production/adventure-interpretation68/receipt.md) · [Intervention](../../evidence/production/adventure-interpretation68/interventions.json) · [Token counters](../../evidence/production/adventure-interpretation68/usage.json) · [Automation](../../evidence/production/adventure-interpretation68/automation.md)
