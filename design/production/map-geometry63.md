# #63.2–63.4 · From map art to a walkable dungeon

Brain Tree XX, revision 1, plan and execute. The root owns 4 branches, each with 4 dotted children at depth 2. All 16 tasks and 5 integration checks are expanded. Deliver an offline authoring path from unedited grid art to a rehearsable, continuous 3D map. Preserve partial observations with exact holds and score omissions. No new model training, provider requests, source-specific rules, private gameplay, publication or changes to existing campaigns. The later #63.5–15 items stay separate. Reuse the source reader's private runtime and native text tools, the existing unified compiler, movement and renderer. No room inventory is required here.

Three parallel Astra 6.3 Low developers own 1–3. Chat 1 owns branch 4 and accepts joins. Code lives in campaign/mapmaking/atlas63. Branches exchange an RGB uint8 image, grid {x,y,dx,dy,rows,cols} with pixel coordinates of the top left boundary and pitches, and JSON observations. Cells use zero-based [row,column] pairs. An edge is a pair of neighboring cells. All roles log automation under map-geometry63. Each worker develops against its own small artificial cases. Preserve the benchmark input and any reference separately from the implementation. No corrections between freeze and scoring. Record setup, evaluation and run-time intervention separately. Use first-pass results even for an unsuccessful run. No agent-prepared grid, crop, connector or starting square may enter the benchmark.

Proposed windows are **uncorrected** active minutes with low confidence, starting at dependency clearance. External acquisition and execution waits are separate. One owner per parallel branch. No supplied deadline. If art lacks a physical dimension or story fact, report the assumption or hold separately from observed geometry. Accept diagnostic drafts for review, never invent a route to pass a test.

|ID|Needs|Specific|Measurable|Achievable|Relevant|Time-bound|Execution|Status|
|---|---|---|---|---|---|---|---|---|
|1.1|–|Infer repeated grid periods.|Find both pitches on an offset drawing.|Grid owner, OpenCV.|Measure floor units.|Start 3–7|Score repeated strokes and aliases.|complete|
|1.2|1.1|Measure phase and corners.|Recover source coordinate boxes within a small pixel tolerance.|Grid owner, synthetic art.|Align cell addresses.|Then 2–5|Fit lattice, include boundaries and expose confidence.|complete|
|1.3|1.2|Handle rotation, scale and sheet evidence.|Return observable metadata and separate unknowns on a control.|Grid owner, orientation and text.|Align levels without guessing.|Then 3–7|Resolve compass, units and elevation hints with provenance.|complete|
|1.4|1.3|Verify refusal and transfer.|Blank input held, valid grid accepted with JSON evidence.|Grid owner, fixtures.|Avoid fabricating grids.|Then 1–3|Check alternative styles and hold reasons.|complete|
|2.1|–|Classify interior and exterior from pixels.|Recover a sample room and leave exterior excluded.|Surface owner, raster masks.|Supply floor layout.|Start 3–7|Compare paper, grid pattern, boundaries and tone.|complete|
|2.2|2.1|Locate voids and blockers.|Keep an evidenced void closed and floor detail traversable in controls.|Surface owner, context.|Avoid carpet and missing-cell failures.|Then 2–6|Separate coverage from solid evidence.|complete|
|2.3|2.2|Identify walls between floor cells.|Return bounded cardinal barriers and keep a corridor open.|Surface owner, edge samples.|Prevent illegal shortcuts.|Then 2–6|Measure boundaries separately from floor material.|complete|
|2.4|2.3|Report uncertain cells.|Output rectangular rows and evidence for uncertain areas.|Surface owner, fixture checks.|Account for every grid cell.|Then 1–3|Validate cells and report limits.|complete|
|3.1|–|Find door symbols and passage edges.|Recognize a synthetic door with adjacent endpoints.|Passage owner, image shapes.|Preserve actual openings.|Start 3–7|Check evidence locally on grid edges.|complete|
|3.2|3.1|Separate gated and open paths.|Record lock, hidden and one-way evidence with conservative holds.|Passage owner, markers and text.|Protect restricted travel.|Then 2–5|Match explicit signals and refuse unsupported access.|complete|
|3.3|3.1|Identify and pair stairs.|Pair a supported case, hold missing or duplicated mates.|Passage owner, measured and cited marks.|Connect elevations.|Then 3–7|Match complementary endpoints and retain source references.|complete|
|3.4|3.2 3.3|Validate connector contracts.|Pass positive and negative fixtures and expose uncertain candidates.|Passage owner, small cases.|Prevent unintended edges.|Then 1–3|Check bounds, direction and ambiguity.|complete|
|4.1|–|Connect evidence to the existing compiler.|Preserve internal barriers, levels and provenance in a staged plan.|Chat 1, structured grid adapter.|Avoid duplicate maps and paths.|Start 5–10|Implement intake, alignment, entry and selective holds.|complete|
|4.2|4.1 1 2 3|Rehearse the compiled geometry in 3D.|Check real path edges and projected surfaces on a control.|Chat 1, production geometry and viewer.|Verify practical use.|Then 3–7|Check normal routing, blocked edges and output artifacts.|complete|
|4.3|4.2|Run one unfamiliar map.|One frozen automatic attempt, no reference hints or retuning.|Chat 1, independent external input.|Measure first-pass performance.|Then 2–6|Pin input, engine and scoring method, record interventions.|complete|
|4.4|4.3|Account for omissions and limitations.|Report geometry, connectors, reachability, overhead and manual work.|Chat 1, original and run records.|Separate fidelity from compile success.|Then 2–5|Compare independent evidence and save measured results.|complete|

|ID|Needs|Chat 1 integration and acceptance|Window|Status|
|---|---|---|---|---|
|1|1.1 1.2 1.3 1.4|Inspect source-to-grid coordinates, units and ambiguous-input control.|After leaves 1–2|complete|
|2|2.1 2.2 2.3 2.4|Check grid-to-floor contract, real barriers and omissions.|After leaves 1–2|complete|
|3|3.1 3.2 3.3 3.4|Check endpoint safety, elevation and hold behavior.|After leaves 1–2|complete|
|4|4.1 4.2 4.3 4.4|Check reader integration, sealed run and honest source comparison.|After trial 1–3|complete|
|root|1 2 3 4|Reconcile scope and evidence, update the project records, report interventions and automation to Joey.|After joins 2–4|complete|

## Integration record

All 16 implementation tasks and five checks are complete for this authoring study. [Run the reader](../../campaign/mapmaking/atlas63/README.md) or inspect the [receipts, corrections and intervention ledger](../../evidence/production/map-geometry63/r1/receipt.md). These checks establish the implemented behaviors and measured limits. #63 remains open.

* 1.1–1.4 and 4.1 used grid.py and register.py with synthetic scale, grain, padding, compass, elevation, alignment and rejection controls. The first external result exposed sensitivity to a legend. After scoring, 1.1–1.2 reopened for panel detection and joint boundary votes, then passed 16 additional margin cases.
* 2.1–2.4 used surfaces.py with synthetic floor, void, wall and rug evidence. The first repair exposed a wall classification error. Reopened 2.1–2.2 for discrete material identity and verified two close-fill controls and the independent tile reference.
* 3.1–3.4 used passages.py with restrictions and complementary stair evidence. Reopened 3.1–3.2 for repeated symbols at junctions and a side approach to a locked threshold. Verified direct and restricted examples. Special travel outside supported evidence remains held.
* 4.1–4.2 use intake.py, the unified compiler, the game route reader and RoomOrbit. The joint control crossed separate levels, routed around a wall, retained the blocked case, and kept movement and sight measurements independent. 4.3–4.4 retained each attempt and its score. After three engine revisions a second untouched layout from the same generator passed with no further edits. The final engine matched all reference cells, door tiles and cardinal links on that first attempt. No player content was changed.
* Uncorrected task forecasts above are preserved. Per-task active time and token readings are unavailable. The measured processing times in the receipt exclude development and review.
