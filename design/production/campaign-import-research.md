# Getting adventure text and maps into ANDND with fewer agent decisions

Research and recommendations for #63, #68 and #69. No engine changes or new benchmark runs are represented here. See the [prior results and usage](../../evidence/production/campaign-pipeline68-71/receipt.md).

## Recommendation

Start with the point where #63 discards the map. Then change #68 to understand an entire keyed passage and preserve its individual claims. Join the two using independent references to the same place. Keep the existing #67 rules, #69 geometry checks, #70 playtester and #71 decision ledger. All image processing proposed below uses native drawing data or conventional algorithms. No vision model or model training is required.

## 1. Let the map reader reconsider a disputed square

The [paired benchmark and fresh drawing](../../evidence/production/map-reconciliation69/benchmark/receipt.md) expose two distinct problems.

| Input | Measured result | Next objective |
|---|---|---|
| Two existing publisher drawings | 483 of 488 labeled floor centers retained. False floors fell from 151 to 147. | Distinguish genuine interior floor from margins, decoration and voids without losing verified travel. |
| New procedural PNG | The grid was correct. The material check withheld all 646 proposed floor cells. The rejected mask missed ten doorway cells and contained zero false floor cells. | Recover justified floor and examine the gaps. The rejected mask had 12 fragments where the reference had two regions. |
| Separate measured input | #69 preserved 156 valid cells and 546 directed connections while removing two false floors and 14 extra connections. | Supply stronger measurements upstream. This control only establishes behavior when the geometry is available. |

**Prefer the richest available source.** If a map comes with a Universal VTT export, read its authored walls, openings and grid first. If it has a vector PDF, examine strokes, fills and repeated paths before rasterizing. Keep PNG input for ordinary artwork. Validate each coordinate transform against the drawing. A wall authored for visual occlusion alone needs separate movement evidence. [Foundry’s Universal Battlemap Importer](https://foundryvtt.com/packages/dd-import) demonstrates the structured route. [PyMuPDF’s drawing examples](https://pymupdf.readthedocs.io/en/latest/recipes-drawing-and-graphics.html) show the vector data a reader can use. [Foundry’s wall model](https://foundryvtt.com/article/walls/) separates movement, sight, sound and light.

**Keep competing explanations.** The [current intake](../../campaign/mapmaking/atlas63/intake.py#L66) audits the projected outline before detecting passages. The [material audit](../../campaign/mapmaking/atlas63/verification.py#L45) can interpret a broad smooth interior as blank paper. Run the existing enclosure and flat-tile methods on the same calibrated grid. Retain the original candidate mask, the verified mask, the reasons for withholding each cell and a list of possible crossings. Different methods can win in different regions. Keep final movement on verified edges only.

**Compare regions with their surroundings.** Start from reliable floor, wall and exterior samples. Look for matching material in repeated grid-aligned interiors, a consistent perimeter, and continuity with corridors. Compare against actual page margins and enclosed empty courtyards. Where reliable samples exist, try [marker-based random-walker segmentation](https://scikit-image.org/docs/stable/auto_examples/segmentation/plot_random_walker_segmentation.html) on uncertain regions. Stop similarity from spreading across known walls. When there are no defensible samples, leave the region undecided. Test whether this extra pass improves the paired scores before retaining it.

**Detect crossings independently.** The [repeated threshold detector](../../campaign/mapmaking/atlas63/passages.py#L107) currently samples cells already classified as floor. Also search the original art at gaps between facing floor fronts, including disputed and excluded cells. Look for paired jambs, interruptions of a wall, a repeated symbol in the same orientation or rotation, and usable space on the two sides. A [floor-plan study](https://www.mdpi.com/2227-7080/6/4/101) proposes openings from shape and checks their surroundings. Adapt that principle to dungeon symbols. Architectural door arcs alone would miss many game maps.

Record a candidate doorway independently from whether it is usable, locked, one-way, hidden or purely decorative. Retain its two endpoints and source evidence. Do the same for a staircase with floor and elevation information. A proposed connection that happens to fix reachability still needs physical evidence. Keep the intentionally separate annex separate. Pass candidates to #69 in inspection mode so a disagreement on one doorway need not erase the rest of the map.

## 2. Turn adventure prose into small, checkable claims

The [text comparison](../../evidence/production/adventure-interpretation68/benchmark/receipt.md) initially found seven valid room keys and 26 false keys. The stricter reader held all 53 sampled obligations. A [native PDF pass](../../evidence/production/adventure-interpretation68/benchmark/native.json) produced 74 questions from 71 spans. A question per line is expensive even when the agent answers correctly.

**Reconstruct each section.** Keep existing page, font and coordinate evidence. Rejoin wrapped lines by column, indentation, line gap and punctuation. Stop at a box, a different column, a list boundary or a new heading. Look for aligned dice ranges and complete die coverage, then distinguish procedure steps from room descriptions. For text without coordinates, use neighboring headings, numbering resets, dice notation, cross-references and repeated structure. Keep the exact original offsets for every joined clause. [PDFMiner](https://pdfminersix.readthedocs.io/en/latest/topic/converting_pdf_to_text.html) groups text spatially. [pdfplumber](https://github.com/jsvine/pdfplumber/blob/stable/README.md) can infer table boundaries from word alignment. [Foundry’s Dynamic Adventure Journal Builder](https://foundryvtt.com/packages/dynamic-adventure-journal-builder) illustrates reusable formatting rules. Use these signals as evidence instead of writing a parser per publisher.

**Allow one line to carry several facts.** The [rule reader](../../campaign/interpretation68/rules.cjs#L26) skips headings and holds many conditional expressions. Split the heading prefix from its body and keep parsing. Classify read-aloud text, GM-only knowledge, creatures, traps, treasure and later developments separately. [Paizo’s adventure guidelines](https://paizo.com/writersguidelines/dungeon_writer_guidelines.pdf#page=12) illustrate these recurring roles. Treat these as cues that may vary by publisher.

**Extract mechanics in two passes.** First identify named objects and creatures, counts, dice, check types, targets, quantities, conditions and references using the existing catalogs and overlapping phrase patterns. [spaCy’s rule-based matching guide](https://spacy.io/usage/rule-based-matching) describes this technique. Then associate each trigger with its conditions, consequences and timing. Record whether multiple consequences are alternatives or simultaneous. Keep unsupported mechanics and unknown quantities explicit. Check every candidate against its cited words, including negation and exceptions. Source anchoring follows the principle in [LangExtract](https://github.com/google/langextract). A matching phrase alone cannot prove the interpretation.

For example, consider this original test sentence.

> 7. Pump room. Two rats attack if the valve is turned. The key under the grate opens the east gate.

A useful importer records a room candidate, two rats, a conditional encounter, a hidden key and a gate relationship. It must preserve the count even if the runtime only supports a single creature in that template. It must not grant the key on entry, invent a search difficulty, expose its location or assume the east gate leads to room 8. If two gates could match, ask one question about the destination. If the encounter needs a new handler, classify that separately as unsupported gameplay.

## 3. Reserve agent work for unresolved meaning

1. Join map and text candidates by document, floor, keyed section, cited links and plausible adjacency. Keep the evidence from both sides. A statement copied from text into a map proposal is still one source.
2. Resolve deterministic facts locally. Let #71 group dependent failures by a shared cause. One uncertain exit can block several paths. Retain all dependent checks and their locations.
3. Give Astra Low a compact packet with the passage, necessary nearby context, candidate IDs, source references and a specific decision. Permit an unresolved answer. Keep hidden material in authorized authoring storage. No automated calls to external services are needed.
4. Store the reviewed choice with the relevant text, map region, rule version and dependencies. Reuse unaffected decisions after an edit. Require the existing complete-pack check before promotion. [#71](../../campaign/exceptions71/README.md) already supports exact-input reuse. Partial reuse needs this narrower dependency tracking.
5. Compile with [#67](../../campaign/compiler64/gameplay67.md) and test with [#70](../../campaign/playtesting70/README.md). Exercise both sides of conditions, returning across doors, one-way restrictions, interrupted saves, repeat rewards and early disclosure. A completable route does not establish that the source was faithfully converted.

## 4. Decide whether the next version earns its keep

Keep old labels out of the inference path. Run the old cases as regressions, then freeze the implementation before a new publisher and a new visual style. Score the first unattended attempt separately from any agent-assisted result.

| Measure | Proposed check |
|---|---|
| Fresh PNG regression | Compare against 656 floor cells, 1,102 undirected neighbor pairs, ten thresholds and two regions. Account for any missing or invented connection. Require no unsupported crossing before play. |
| Existing publisher maps | Improve on 147 false floors without losing the 483 correct centers or any of the 45 verified travel positions. Verify the actual edges as well. |
| Text | Report exact, wrong, missing and held facts separately. Recover the seven known keys without the 26 false keys. Demonstrate correctly compiled mechanics from independent prose, including a condition and a consequence. Count a held fact as unresolved. |
| Workload | Count setup and labeling, questions, distinct agent decisions, edits, reruns and token counters per adventure. Separate cached input, fresh input and output for workers and coordinator. Measure a second unchanged run and a one-fact edit. |
| Release | No unresolved mandatory trigger, destination, secret or reward. No claim of savings until matched runs reach the same fidelity. |

The first useful milestone is the ten-threshold regression and one real passage that compiles end to end with all source clauses accounted for. Expand only after measuring both.
