# Offline adventure interpretation

Use this authoring step on the desktop. Keep the source, evidence, candidate pack and review files private. There is no runtime installation or release action.

```sh
tool=campaign/interpretation68/index.cjs
node "$tool" tests/interpretation68/shore.txt private/buoy-proposal tests/interpretation68/sheet.json
```

An exit status of 2 means held. Inspect result.json privately. The example has one pending batch approval. After checking every proposal, save a review containing `{"revision":"<reported revision>","approve":true}` and rerun with a fresh destination.

```sh
node "$tool" tests/interpretation68/shore.txt private/buoy-checked tests/interpretation68/sheet.json private/buoy-review.json
```

The optional sheet supplies an adventure ID and title, starting key, measured grid and spawn per room, and a point per applicable 1-based raw line. All keys are lower case. Door arrivals use the destination spawn. Movement, cost (one second per choice), story decisions, links in each direction, melee adaptations, sight and public wording still require author review. The example uses disposable invented geometry. No dimensions are inferred. A generated pack passes the #64/#67 compiler and verification. Check playability separately with #70. The review is a local workflow decision, not authentication or permission to release.

## Input

Use UTF-8 notes with optional form-feed page breaks or a JSON packet with pages. A page has doc, page and lines. Each line is a string or an object with text and optional box and region. Preserve native top-left pixel boxes. #63 native.read packets can also be supplied as JSON. The adapter retains native text, document hashes, label references and upstream holds. Empty pages become transcription requests. Supply authoritative individual document hashes via sources with doc and sha256. No OCR, models or external calls run here.

Each nonblank span has a document digest, page, line, region, coordinates when available, and a content ID. The same span keeps its ID across document revisions if the local reference stays unchanged. Insertions that shift lines invalidate later IDs. Raw citations index the retained flattened source, including any generated label or unreadable-page evidence. Check that flattened source against the original.

## Supported forms

* Use `Room pier: Pier`, `A1. Hall`, Markdown headings or an explicit `Keyed areas:` section for numeric headings. Bare numbered rows without context require review. A recurring heading series, exact native association or supported inline location title can supply context. Procedure runs and dice rows stay separate. Explicit `Furniture:` lists, `Roll 1d6` and numbered die ranges take precedence. Use contiguous rows. One-line AC then HP blocks, handouts, map labels and illustrations can be identified for review.
* Use count and noun lists, exact model names with spaces, or supported aliases. Unspecified chests, beds and tables need a variant. The basic wharf rat and melee goblin are supported singly. Counts greater than one need encounter adaptation. Scenery, stats, tables and illustrations remain candidate evidence until an adapter binds them.
* Only `Player:` and `Read aloud:` supply room description text. Titles and action labels also become public. [The shore](../../tests/interpretation68/shore.txt) shows the full supported syntax for keys, mandatory prerequisites, searches, conditional ammunition, save-for-half traps, exits and a goal. A search is one attempt. A trap is an explicit choice. A goal has no additional prerequisites. Do not encode richer behavior with these shortcuts.

## Results and reuse

Call `interpret(input,{sheet,review})` from [index.cjs](index.cjs). The result retains the #64 intake and all span dispositions alongside typed candidates. Review the exceptions in questions. To defer a disputed source, include `answers` keyed by question ID with value `unresolved` and the matching revision. Proposed alternatives guide source correction. Resolve them by correcting the input or binding and reviewing the changed revision. An answer cannot bypass a hold. Cache scope is the entire batch, including rule code and geometry. A stale review cannot emit a pack.

* placement.json version 1 provides the revision, candidate labels and span references for #69. Match label refs to span IDs. Unapproved placements confer no authority.
* issues.json supplies #71 with stage, revision, location, reason, reproduction lines, dependencies and status. Keep the corresponding result for replay. Multiple occurrences of the same disputed door and options become one question with all citations.
* pack.json appears only when verification and approval both succeed. Retain the source evidence separately. Do not ship the authoring output directory.

## Evidence and mechanics

The [historical benchmark](../../evidence/production/adventure-interpretation68/benchmark/receipt.md) predates passage extraction. Recheck old approvals against the complete current revision. A matching pack digest alone cannot carry a prior approval forward.

The authoring result has three views of a passage.

* `passages` follows reading order. Each part has a span ID in `ref`, half-open `start,end` in the joined text and `offset` in the original span. Indices use JavaScript UTF-16 units. Follow the span to its document, page, region, coordinates and source line.
* `facts` includes whole clauses and smaller claims. For each range slice the referenced original line with `slice(start,end)` and join slices with one space. A fact names its parent `clause` where applicable. Follow `links` by ID to other facts or candidates. A reference with competing antecedents keeps `options` and no chosen link. Treat the links as a graph, since a condition may cite its trigger and that trigger may cite the condition. A normalized noun may carry a catalog identifier, explicit count, `countRanges`, `countDice`, `countOptions`, modifiers and model choices. Inventory names come from literal priced CreatorGear rows. A bundle name does not imply a quantity.
* `candidates` holds structured records and tentative placement hints. Only the verified, approved pack is playable. The private placement result preserves facts, grouped questions and original span metadata for the #63/#69 join. Match `section` to the heading candidate ID and inspect the source document and layout anchor. Never treat an `evidenceOnly` label or a null prerequisite list as an available crossing. For wrapped choices the surveyed point and pack citation use the first original line. Keep the other range citations with the authoring evidence.

An `identified` fact records an observation. An `unresolved-only` mention lacks a known identity. A `held` interpretation needs review. A `linked-candidate` identifies a proposed link or binding. A `validated` record has a binding in the approved pack. Only an action binding can set `executable`. A held clause can still have usable individual facts. Question `claims` retain clause IDs and source ranges. Unresolved required behavior blocks the entire pack.

For example, “If the active character succeeds on a DC 12 Wisdom check while searching the deck, they find four rounds of ammunition.” can compile as a one-shot Search choice. The active character makes an untrained check and gets ammunition only on success. The reader offers no retry on failure. Check the subject, reward, timing and geometry before approving. Unrecognized action wording, skill bonuses, ambiguous quantities, continuing conditions, negation and alternatives remain review work. Catalog and verb matches are heuristics. Complex pronouns, coordinate clauses, subjects shared across sentences, irregular plurals and unsupported dialects can be missed or linked incorrectly. Inspect the complete quoted clause and its exclusions before using a proposal.

Run `node tests/prose68r-facts.cjs`, `node tests/prose68r-facts-play.cjs` and `python3 -B tests/prose68r-facts-review.py` for the focused evidence, execution and historical refusal checks.

## Native title evidence

Supply a complete native packet from `campaign.mapmaking.source63.native.read(paths)`. For numeric titles, the native adapter checks the original label panel, key, box and matching description origin of an exact-key association. It also recognizes a recurring bold title at a shared margin and similar line height. A conflicting key, mismatched association or table role vetoes the proposal. Inline body text remains a separate passage with the original heading span ID. Review unusual layout conventions and any title that could reveal hidden information.

## Tables, events and encounters

The normal reader runs [tables](tables.cjs), [events](events.cjs) and [encounters](encounters.cjs) after recognition and before question grouping. Each file contributes to the rule digest. Reinterpret and review after any rule change.

* Table and numbered-list spans carry a `schema` candidate ID. Inspect each row's `refs` and `outcome`, including wrapped cells. Check die coverage and any separate row effects. One list can have a shared classification question plus several independent effect questions. The reader never rolls a table. The later event and encounter passes skip schema spans.
* A single passage such as “You search the deck with a DC 12 Wisdom check. On a success, you find four rounds of ammunition. On failure, nothing happens.” can propose a one-shot search. The surveyed point belongs to the first line. Check both outcomes, the active character and the ability before approval. Event facts can describe conditions even when the reader cannot turn them into actions.
* Inspect `encounter` on participant candidates. Check count, modifiers, conditions, alternatives and disposition against their citations. A supported single foe can use the existing placement workflow. Treat conditional, variable and disputed groups as review evidence. They cannot authorize a spawn.

Run `python3 -B tests/joint68x.py` for the combined reader, pack and #71 checks. Run `node tests/events68x.cjs` for conditional play and save restoration.
