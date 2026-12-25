# 63.1 V2 · General map interpretation

Brain Tree XX, revision 1, execute. Four children per split and two levels give 16 leaves and five joins. Root owns branches 1–4 at depth one. Each branch owns its four dotted tasks at depth two. The parent of a dotted ID is its integer prefix. Numbers in Needs specify prerequisites independent of ownership.

## Contract

Extend the [original reader](map-source63.md) for unfamiliar layouts. Inputs are original public documents and optional verified past judgments. Output is cited authoring evidence, with ambiguous work held for review. Never infer travel or gameplay permission. Stay offline at inference. Small local CPU models, no provider, no changes to the game or saves. No supplied deadline. The independent study targets at least 95% correct associations and zero false accepted links, without manual intervention during processing. Report failures and stop tuning at freeze. An implementation passing its component checks can still fall short of the autonomy target.

Use the existing page coordinates, source identities and fixture interfaces. For development only, use the earlier four Trilemma examples, Ironflow and synthetic cases. Withhold all new study originals and scoring keys from implementation. No hardcoded names, room numbers, languages tied to publishers, paths to answer keys or per-map rules.

- Branch 1 supplies `layout.py` with `apply(page, model_dir)` after detection, before leader analysis. Modify page in place, using raw image paths. Return evidence under page.layout as a list of typed region records with box and kind. Tag lines with optional role (heading, prose, table, caption, marker). Preserve real map panels and exclude spurious text panels. Existing captions and legend entries keep valid references. Record diagnostics for model and fallback.
- Branch 2 supplies `conventions.py` with `recover(page, keys)` after the first text inventory. Modify labels using current panel IDs. Keys are a set of potential identifiers from documents, never an answer key. Preserve methods, confidence and source boxes. Record retry and convention findings in page.conventions. Use cv2, numpy, scipy and the original Tesseract interface.
- Branch 3 supplies `match.py`, optional `association.py`, preserving match(pages, feedback=None) and _sections(pages,names). Apply whole-document evidence, allow unlinked markers and account for ambiguity, preserve priority, context, leader and exclusion protections. Optional line.role and marker.semantic evidence may guide decisions.
- Coordinator owns other files, model runtime, learning from verified region judgments, semantic review and integrated runs. All sources in campaign/mapmaking/source63. Runtime and model files use private/mapmaking/source63-v2/{runtime,models}. Tests use previous controls and small fixtures. Consolidate original inputs, frozen reader and scorer identities, held cases, uncertainties and interventions in the [receipt](../../evidence/production/map-source63/r2/receipt.md). No pre-answer on the new benchmark.

## Schedule

Ranges are **uncorrected** active minutes with low confidence. Start when dependencies clear. Three Astra 6.3 Low branches run in parallel with the coordinator. External downloads and evaluation waits are separate. Each branch uses one owner. Agent observations use tree `map-source63-v2`.

|ID|Needs|Specific|Measurable|Achievable|Relevant|Time-bound|Execution|Status|
|---|---|---|---|---|---|---|---|---|
|1.1|–|Local layout model and reproducible provenance.|Load real weights and return region boxes on a known page.|Layout worker, CPU ONNX.|Recognize structure.|Start 4–10|Obtain model, identify classes and verify transform.|complete|
|1.2|1.1|Reconcile visual and native text regions.|Exclude a paragraph falsely marked as art while keeping real drawing.|Layout worker, Ironflow.|Prevent false panels.|Then 3–7|Combine geometry and text coverage.|complete|
|1.3|1.2|Assign roles, protect crossed paragraphs and figures.|Keep location text accessible and preserve references.|Layout worker, words and panels.|Separate prose and tables.|Then 2–6|Tag and validate references.|complete|
|1.4|1.3|Report model method and degraded operation.|A missing model is visible and input remains processable.|Layout worker, control.|Preserve evidence.|Then 1–4|Exercise model and fallback.|complete|
|2.1|–|Infer recurring ink, type and marker patterns.|Describe a repeated ink group without named source rules.|Recognition worker, image crops.|Adapt to new conventions.|Start 3–7|Cluster contrasting marks.|complete|
|2.2|2.1|Read glyphs independently of background.|Recover a colored number on a textured fixture.|Recognition worker, OCR.|Read isolated labels.|Then 3–8|Mask, group and recognize.|complete|
|2.3|2.2|Target retries to evidence gaps.|A missing-key example invokes an alternate method, records attempted work and creates no missing number by sequence.|Recognition worker, second pass.|Reduce manual retries.|Then 3–7|Run bounded retries and compare.|complete|
|2.4|2.3|Merge competing results in page coordinates.|Deduplicate co-located hits and keep provenance.|Recognition worker, test crops.|Prevent duplicate labels.|Then 2–5|Check overlaps and conflicting readings.|complete|
|3.1|–|Separate keyed descriptions and unrelated numbered lists.|Prefer actual location headings over a repeated encounter list in a control.|Matching worker, native text.|Avoid false rooms.|Start 3–6|Infer heading families and boundaries.|complete|
|3.2|3.1|Rank links across document and panel evidence.|A known repeated number keeps correct floor and scope.|Matching worker, existing sources.|Respect map variants.|Then 3–7|Index alternatives and context.|complete|
|3.3|3.2|Resolve spatial and semantic conflicts.|One room cannot silently accept two locations on one sheet. Ties withheld.|Matching worker, controls.|Safer associations.|Then 3–7|Compare, deduplicate and explain.|complete|
|3.4|3.3|Preserve contradictions, revisions and feedback.|Scoped exclusion and conflict checks still pass.|Matching worker, tests.|Keep prior guarantees.|Then 2–5|Verify fixtures and hand off.|complete|
|4.1|–|Provide local runtime, vision-language region fallback and integration.|One real model pass returns scored evidence. Unavailability is explicit.|Coordinator, CPU and public weights.|Use semantic cues.|Start 5–15|Stage libraries, score uncertain crops and wire stages.|complete|
|4.2|4.1|Learn from reviewed examples and preserve reproducibility.|Verified examples train a reusable profile. Input changes invalidate it. No implicit learning on holdouts.|Coordinator, region features.|Reduce repeated corrections.|Then 4–10|Store decisions, fit and check use.|complete|
|4.3|–|Obtain ten unseen maps with independent publishers and keys.|Ten unique originals, publishers and grading keys sealed separately.|Coordinator, public material and graders.|Independent generalization test.|Start 8–20|Source originals and grade separately. Confirm isolation.|complete|
|4.4|1 2 3 4.1 4.2 4.3|Freeze reader and evaluate originals.|One first attempt per source with no edits between. Report matches, errors, misses, intervention and work remaining.|Coordinator, sealed harness.|Measure autonomy.|After freeze 3–10|Run batch, audit and summarize.|complete|

|ID|Needs|Integration and acceptance|Window|Status|
|---|---|---|---|---|
|1|1.1 1.2 1.3 1.4|Check usable regions and role evidence in the reader.|After leaves 1–3|complete|
|2|2.1 2.2 2.3 2.4|Check visual retries and source coordinates in a known case.|After leaves 1–3|complete|
|3|3.1 3.2 3.3 3.4|Check matching decisions and uncertainty against known sources.|After leaves 1–3|complete|
|4|4.1 4.2 4.3 4.4|Confirm input and engine identity, interventions and first-run metrics.|After batch 1–3|complete|
|root|1 2 3 4|Reconcile usability, benchmark outcome, exceptions, handoff and automation report. Keep unmet quality goals open.|After joins 2–5|complete|

## Acceptance and continuation

The requested V2 implementation and independent benchmark are complete. **Autonomous use failed the quality targets and remains open under #63.** The reader found 67 of 197 markers, linked 58 correctly, and emitted 19 wrong or extra links. All ten originals still need review. No external service was used for inference. All first-pass outcomes are retained without changes to the frozen reader.

The [receipt](../../evidence/production/map-source63/r2/receipt.md) records the tests for each branch, agent assignments, original input attribution, measured reader time, intervention accounting and consolidated automation notes. Original effort ranges remain uncorrected. Active agent effort and token consumption were not metered. The [frozen identities](../../evidence/production/map-source63/r2/scores.json) cover the same ten original sources, reader, model profile and scorer throughout.

Branches 1–3 were executed in parallel by separate Astra 6.3 Low workers. The coordinator supplied branch 4, with two additional isolated Astra Low graders for 4.3. Layout analysis alone misclassified a location paragraph as a caption on a development page. Corroboration with repeated heading structure fixed that before freezing. The tenth scorable source replaced an unmarked candidate before any benchmark attempt.

The next quality work is to keep table numbers out of the location index and search the art independently of how well the first text pass performed. Use new examples for any future blind evaluation. Keep the original [V1 evidence](../../evidence/production/map-source63/r1/receipt.md) and all prior reader outputs.
