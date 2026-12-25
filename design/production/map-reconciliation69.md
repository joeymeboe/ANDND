# 69 · Automatic map reconciliation

Priority 1 · Brain Tree XX · revision 1 · complete · 13/13 accepted

Improve geometry and playability for unfamiliar maps without silently opening walls or replacing an unsupported drawing with an invented rectangle. Use independent reference maps and first-pass scoring.

## What other games do

[Tiled Automapping](https://doc.mapeditor.org/en/stable/manual/automapping/) applies local tile patterns to generate new layers. [Recast Navigation](https://recastnav.com/) filters walkable space from geometry and forms connected regions. ANDND should use local rules to propose repairs and an independent graph to check travel. Reachability alone cannot prove fidelity to the source. Keep free floor, solid obstacles, sight and decorative layers separate.

The [Stardew Valley map reference](https://stardewvalleywiki.com/Modding:Maps) shows that a passability flag has different meanings on the ground and building layers. Normalize a source's layer semantics before testing a carpet or bridge. A decorative sprite alone cannot settle whether the tile is blocked.

## Inputs and decisions

[Outline benchmark](../../evidence/production/map-geometry63/outlines-v2/receipt.md), [unified compiler](../../campaign/mapmaking/v2/unified/README.md), original drawings and known fixtures for stairs, carpets and bedrooms. Use native geometry and deterministic processing. Missing true scale or contradictory annotations must be surfaced.

**Contract.** Measured mask, calibration alternatives, object footprints, access rules and #68 labels → versioned geometry plus candidate changes and unresolved cells. Coordinates are zero-based x,y per floor. Preserve source transform and stair pairing. Feed the integrated pack into #66.

## Schedule

N = 3, M = 2. Each of the three outcomes has three separately checkable tasks. All nine leaves and four integrations are expanded. The root has depth zero. Its three children are numbered 1–3. Dotted IDs belong to the integer parent at depth two. The work proceeds in table order, integrating each branch before starting the next. Each task uses its predecessor’s output and the inputs above. Other plans are references unless listed as prerequisites here.

Start when authorized. The geometry work uses existing #63 fixtures. Use a reviewed sample for labels until #68 is available. All roles describe responsibilities. One developer can fill them sequentially with independent checks at integration. **Uncorrected** planning allowances are active minutes, including verification. A sequential run budgets 117 active minutes, with the same elapsed allowance if uninterrupted. Record any access or device wait separately. No deadline was supplied.

## Tasks

| ID | Specific | Measurable | Achievable | Relevant | Time-bound | Execution |
|---|---|---|---|---|---|---|
| 1.1 | Retain outline and grid hypotheses with scale, origin and orientation. | Run two shifted and rotated maps. Reproject anchors and reject a calibration that puts surveyed centers outside their squares. | Map author using the listed inputs after authorization | Separate grid failure from floor failure. | After authorization, 10 min | complete · [evidence](../../evidence/production/map-reconciliation69/receipt.md) |
| 1.2 | Reconcile painted floor, walls, voids and furniture with collision metadata. | Verify a carpet remains passable while a bed blocks its footprint. Count false and omitted squares by layer. | Map author using the listed inputs after 1.1 | Make movement match visible surfaces. | After 1.1, 14 min | complete · [evidence](../../evidence/production/map-reconciliation69/receipt.md) |
| 1.3 | Match room boundaries and floor endpoints in common coordinates. | Verify both sides of a doorway and a stair. Hold ambiguous destinations and preserve intentional one-way travel. | Map author using the listed inputs after 1.2 | Maintain continuous movement. | After 1.2, 12 min | complete · [evidence](../../evidence/production/map-reconciliation69/receipt.md) |
| 2.1 | Generate local alternatives for gaps, narrow approaches and misaligned props. | Check a blocked cabinet, wall and legitimate recess. Require a valid approach where possible and no invented opening. | Geometry author using the listed inputs after 1 | Avoid room-by-room fixes. | After 1, 14 min | complete · [evidence](../../evidence/production/map-reconciliation69/receipt.md) |
| 2.2 | Evaluate candidates using graph reachability, collision and gate rules. | Test full entry reachability with appropriate keys, plus locked and hidden routes without them. Reject illegal shortcuts. | Geometry author using the listed inputs after 2.1 | Protect authored progression. | After 2.1, 12 min | complete · [evidence](../../evidence/production/map-reconciliation69/receipt.md) |
| 2.3 | Select unique repairs and record ties with bounded source crops. | Feed equal-scoring alternatives. Require an unresolved result, then accept one supported solution and reverse it from the recorded change. | Geometry author using the listed inputs after 2.2 | Preserve evidence when confidence is low. | After 2.2, 10 min | complete · [evidence](../../evidence/production/map-reconciliation69/receipt.md) |
| 3.1 | Compare the previous two-map outline benchmark before and after reconciliation. | Report recall and false floors against the same labels. Require fewer false floors without losing verified travel cells. | Verification owner using the listed inputs after 2 | Quantify improvement on known failures. | After 2, 10 min | complete · [evidence](../../evidence/production/map-reconciliation69/receipt.md) |
| 3.2 | Run an unseen layout with no map-specific edits. | Capture initial result, held regions, wrong crossings and time spent by agents. Prevent promotion on unverified critical routes. | Verification owner using the listed inputs after 3.1 | Check transfer across publishers. | After 3.1, 9 min | complete · [evidence](../../evidence/production/map-reconciliation69/receipt.md) |
| 3.3 | Compile repaired geometry and check actual phone taps at stairs and furniture. | Replay a forward and reverse journey with a save in between. Require visible tap targets and matching endpoints at both widths. | Verification owner using the listed inputs after 3.2 | Connect the repaired map to gameplay. | After 3.2, 10 min | complete · [evidence](../../evidence/production/map-reconciliation69/receipt.md) |

## Integrations

| ID | Deliverable | Required children | Owner | Method and acceptance | After children | Status |
|---|---|---|---|---|---|---|
| 1 | Measured geometry | 1.1–1.3 | Map author | Compare proposed floor, wall and decoration layers against independent labeled cells and preserve a source overlay. | 4 min | complete · [evidence](../../evidence/production/map-reconciliation69/receipt.md) |
| 2 | Candidate repairs | 2.1–2.3 | Geometry author | Compare proposed local edits to the original mask. Accept only evidence-supported changes preserving protected constraints. | 4 min | complete · [evidence](../../evidence/production/map-reconciliation69/receipt.md) |
| 3 | Source fidelity | 3.1–3.3 | Verification owner | Score the repaired graph and geometry on frozen references and publish exact changes, false positives and residual holds. | 4 min | complete · [evidence](../../evidence/production/map-reconciliation69/receipt.md) |
| root | Automatic map reconciliation | 1, 2, 3 | Coordinator | Show a valid end-to-end route, improved known-map fidelity and explicit unknowns on independent evidence. Keep ambiguous cells in the review queue. | 4 min | complete · [evidence](../../evidence/production/map-reconciliation69/receipt.md) |

## Evidence and continuation

The paired maps retained 483/488 labeled floors and removed four false floors. Both mobile-width return routes passed on measured geometry. The unseen raw drawing was withheld by #63 before reconciliation. The separate measured control does not clear that hold. [Checks and boundaries](../../evidence/production/map-reconciliation69/receipt.md) · [Intervention](../../evidence/production/map-reconciliation69/interventions.json) · [Token counters](../../evidence/production/map-reconciliation69/usage.json) · [Automation](../../evidence/production/map-reconciliation69/automation.md)
