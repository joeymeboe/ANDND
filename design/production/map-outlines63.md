# #63.3 V2 · Playable area before grid

Brain Tree XX revision 1. Plan and execute offline. Four branches at depth one, four leaves each at depth two. All 16 leaves and 5 integration stages expanded, 21 nodes. A dotted ID belongs to its first number and each integer belongs to root. The four owners can build against the contract below together. Needs lists only completion dependencies. This extends [the geometry study](map-geometry63.md) branch 2. Keep all prior attempts intact.

Build reusable map outlines directly from original art. Preserve islands, negative space, barriers and uncertainty. Apply the measured grid afterward, check movement against visual evidence and retain the existing unified compiler, diagnostics and offline preview. Require synthetic evidence for both art families, wall and gap controls, and paired runs with original files and unchanged independent labels from [the publisher trial](../../evidence/production/map-geometry63/publishers/receipt.md). Report all measured outcomes, including any unsafe or held drafts. No per-map edits, answer leakage, training, remote inference, saves or publication. Minimize usage by reusing frozen baselines. No supplied deadline. All windows below are low-confidence **uncorrected** active minutes after Needs clears, parallel across roles, separate from machine waits.

Files in campaign/mapmaking/atlas63. Programs 1 and 2 each expose propose(rgb) with no grid. Input is uint8 RGB at a bounded working resolution. Return None for unsupported art or a dict with mask (2D bool, True for floor), quality (0–1), evidence (JSON diagnostics), optional barriers (bool, solid ink or wall). Preserve evidence for alternate hypotheses. Program 3 exposes inspect(rgb, grid, mask, barriers, rows), where the grid is already in working pixels, rows are . and #, and mask and optional barriers have the dimensions of rgb. Return walls (pairs of neighboring [row,col]), holds and evidence. All owners use synthetic development cases only. The coordinator owns model selection, storage, measurement and release of the report. Shared automation key map-outlines63.

|ID|Needs|Specific|Measurable|Achievable|Relevant|Time-bound|Execution|Status|
|---|---|---|---|---|---|---|---|---|
|1.1|–|Separate paper and structural ink.|Refuse blank art in a control.|Astra Low, OpenCV.|Avoid blank-page travel.|1–3|Classify ink and record support.|complete|
|1.2|1.1|Recover interiors against hatching.|Recover a room inside an exterior margin.|Ink owner, raster operations.|Trace irregular ground.|2–5|Compare enclosure and texture cues.|complete|
|1.3|1.2|Preserve solid cuts and thin passages.|Reject an exterior sample and retain a corridor.|Ink owner, synthetic linework.|Keep recognizable topology.|2–5|Retain a structural barrier mask.|complete|
|1.4|1.3|Deliver ink_regions.py.|Control passes and diagnostics serialize.|Ink owner, Python tests.|Transfer a grid-independent proposal.|1–3|Record measured checks.|complete|
|2.1|–|Estimate illustrated exterior from RGB.|Reject uniform input on a fixture.|Astra Low, local OpenCV.|Separate paper from scenery.|1–3|Sample border and texture evidence.|complete|
|2.2|2.1|Find connected painted interiors.|Distinguish room from exterior in control.|Color owner, local clustering.|Avoid brightness-only tests.|2–5|Score multiple regional cues.|complete|
|2.3|2.2|Retain shading and voids.|A shaded interior survives while background stays closed.|Color owner, generated art.|Protect dark routes.|2–5|Inspect spatial support before filling holes.|complete|
|2.4|2.3|Deliver color_regions.py.|Check mask shape and serializable diagnostics.|Color owner, Python tests.|Join illustrated proposal with coordinator.|1–3|Record measured checks.|complete|
|3.1|–|Inspect proposed crossings in working coordinates.|Probes align with offset grid fixture.|Astra Low, sampled masks.|Avoid phase errors.|1–3|Map centerlines and clearance.|complete|
|3.2|3.1|Identify intervening walls and voids.|Wall separates two supported centers.|Boundary owner, OpenCV.|Avoid false shortcuts.|2–5|Compare ink, mask and RGB support.|complete|
|3.3|3.2|Keep valid open routes.|Grid stroke and genuine opening stay traversable.|Boundary owner, artificial cases.|Avoid artificial fragments.|2–5|Check sustained barrier thickness and gaps.|complete|
|3.4|3.3|Deliver boundaries.py.|Bounds, polarity and JSON checks pass.|Boundary owner, Python tests.|Feed explicit partitions to compiler.|1–3|Record controls and exceptions.|complete|
|4.1|–|Define pre-grid proposal evaluation and reusable outlines.|Check a contour with a hole and separate island before grid access.|Chat 1, local raster and vector tools.|Keep geometry independent of pitch.|3–8|Store source-space polygons, ambiguity and evidence.|complete|
|4.2|4.1 1 2 3|Align grid, project coverage, apply independent edge checks and compile.|Check measured cells, blocked edge, rejected input and reusable output on controls.|Chat 1, existing reader and compiler.|Integrate travel safely.|4–10|Connect intake, preserve supported flat tiles and record holds.|complete|
|4.3|4.2|Pin code and run both unchanged drawings.|Verify source and label hashes, one measured run each, keep all outcomes.|Chat 1, existing private study.|Measure transfer fairly.|1–3|Keep score data separate. Record elapsed machine time.|complete|
|4.4|4.3|Compare both versions and intervention.|Show paired misses, false floors, regions, walk safety, time and manual work.|Chat 1, existing grader and attempts.|Distinguish map quality from replay.|2–5|Check parity, score, publish aggregate receipt.|complete|

|ID|Needs|Chat 1 integration and acceptance|Window|Status|
|---|---|---|---|---|
|1|1.1 1.2 1.3 1.4|Review mask and ink control, check no grid or source hints.|1–2|complete|
|2|2.1 2.2 2.3 2.4|Review painted control and exterior evidence against contract.|1–2|complete|
|3|3.1 3.2 3.3 3.4|Verify open and blocked crossings and admitted cut shape.|1–2|complete|
|4|4.1 4.2 4.3 4.4|Review actual pipeline order and paired metrics with pinned baseline.|1–3|complete|
|root|1 2 3 4|Reconcile evidence, record remaining weaknesses and combined automation, deliver comparisons.|2–4|complete|

Assumptions include mainly axis-aligned maps, local scientific Python and the existing desktop OCR runtime. Candidate methods use local computation. Learned segmentation is optional if already available and useful. No success threshold for unseen art is assumed. A sealed comparison can finish while unattended approval remains open.

## Acceptance and continuation

**Execution complete.** The coordinator accepted 16 tasks, four branch integrations and the combined offline implementation. Both real maps remain inspection-only. The scope was to implement and compare the method. Unattended authoring under #63 remains open.

* **1.1–1.4 and 1** · Reviewed [ink regions](../../campaign/mapmaking/atlas63/ink_regions.py) and the [two-scale control](../../tests/atlas63_ink.py). The ink proposal ignores the grid, preserves the open entrance, narrow corridor and internal solid, and rejects blank art.
* **2.1–2.4 and 2** · Reviewed [painted regions](../../campaign/mapmaking/atlas63/color_regions.py) and [generated texture control](../../tests/atlas63_color.py). Floor intersection over union was 0.9669. Darkened floor and the bridge survived. The stone hole and blank cases stayed closed.
* **3.1–3.4 and 3** · Reviewed [crossing probes](../../campaign/mapmaking/atlas63/boundaries.py) against [offset controls](../../tests/atlas63_boundaries.py). Horizontal and vertical cuts, opening, grid, texture and bounds checks passed. High contrast can still come from decoration.
* **4.1–4.2** · The [reader](../../campaign/mapmaking/atlas63/intake.py) estimates the [outline](../../campaign/mapmaking/atlas63/outlines.py) before grid calibration, then projects it onto the measured grid. [Integrated checks](../../tests/atlas63_outlines.py) covered nested islands, a retained gridless outline, two pitches without new segmentation, refusal, 46 supported cells and five walls. [Grid controls](../../tests/atlas63_grid.py) retained offsets and marginal bands. Two development corrections on synthetic evidence restored the open entrance and flat tile obstacles before freezing. No publisher-specific adjustments.
* **4.3–4.4, 4 and root** · [Frozen comparison](../../evidence/production/map-geometry63/outlines-v2/receipt.md) includes actual reader times, exact original grading parity, one new attempt per source, paired automation, intervention and limitations. Active developer time was not instrumented. The original planning windows are retained. Three Astra Low workers, coordinator review, no new model training or inference service.

The reader found 483/488 labeled floor centers. It accepted 151 labeled exclusions into its proposals. Keep both holds. The next work is independent validation of candidate regions and crossings before pathfinding, then a new evaluation with independently known travel geometry. No change to the live game.
