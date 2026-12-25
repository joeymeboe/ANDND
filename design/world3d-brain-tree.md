# Registered 3D floors · first milestone

Can the same coordinates produce a credible staircase, a usable two-way connection and believable sight and hearing upstairs? Build a developer fixture to answer this before modeling a campaign site. Joey chose XX. The 3×2 tree has three outcomes, nine tasks and four integration checks.

**Boundary** — Use a new, original two-floor measured map and the existing public square compiler. Keep the authoring tools and proof outside the Android build. No saved plays, campaign sources, hosted model, new phone build or player input are required. Existing Stage 6 and 7 gates remain independent. Follow [interaction consistency](interaction-consistency.md) for reciprocal links. The deliverable exercises geometry and local queries only. It does not implement gameplay or settle encounter rules.

**Assumptions** — One straight flight, one floor opening and two states of a hatch are enough to isolate errors. Coordinates are in feet with columns to +x, rows to +y and elevation to +z. The sample's measured pixel spans are synthetic. Geometry, stair costs and the hearing budget are provisional engineering assumptions. Human feedback and integration with a calibrated site belong to a later milestone.

## Execution schedule

One developer runs W1–W13 in sequence, reconciling the named proof before completion. Needs lists actual dependencies. A failed check reopens its row and suspends dependent work until the failing case passes. No deadline was supplied. Provisional active effort is **13–26 hours** including **4–8 hours** for integration. The first end-to-end query check accounts for **8–16 hours**. These are estimates for rebuilding the milestone with review, independent of tool runtime. Browser setup may add elapsed time.

| ID | Parent | Depth | Outcome | Needs | Window | Hours | Status | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1.1 | 1 | 2 | Register both floors in feet | — | W1 | 1–2 | complete | [1.1](../evidence/world3d/checks.log) · centers and scale |
| 1.2 | 1 | 2 | Align the two landings | 1.1 | W2 | 1–2 | complete | [1.2](../evidence/world3d/checks.log) · reciprocal pairing and rejection checks |
| 1.3 | 1 | 2 | Generate slabs, walls and treads | 1.2 | W3 | 1–2 | complete | [1.3](../evidence/world3d/checks.log) · 12 treads and plates |
| 1 | root | 1 | One measured scene | 1.1 1.2 1.3 | W4 | 1–2 | complete | [1](../evidence/world3d/checks.log) · translated bounds |
| 2.1 | 2 | 2 | Price reversible movement | 1 | W5 | 1–2 | complete | [2.1](../evidence/world3d/checks.log) · single moves |
| 2.2 | 2 | 2 | Test eye rays against solids | 1 | W6 | 1–2 | complete | [2.2](../evidence/world3d/checks.log) · blockers and corners |
| 2.3 | 2 | 2 | Trace audible paths | 1 | W7 | 1–2 | complete | [2.3](../evidence/world3d/checks.log) · detour and threshold |
| 2 | root | 1 | One consistent hatch state | 2.1 2.2 2.3 | W8 | 1–2 | complete | [2](../evidence/world3d/checks.log) · both directions and repeat |
| 3.1 | 3 | 2 | Exercise all pairs | 2 | W9 | 1–2 | complete | [3.1](../evidence/world3d/checks.log) · all 5,832 pairs and rotated flights |
| 3.2 | 3 | 2 | Render an inspectable cutaway | 1 2 | W10 | 1–2 | complete | [Interactive cutaway](../evidence/world3d/stairwell.html) · section and whole model |
| 3.3 | 3 | 2 | Inspect the small-screen view | 3.2 | W11 | 1–2 | complete | [Touch checks](../evidence/world3d/browser.log) · [open](../evidence/world3d/open.png) and [closed](../evidence/world3d/closed.png) |
| 3 | root | 1 | Reproducible inspection kit | 3.1 3.2 3.3 | W12 | 1–2 | complete | [Stable regeneration](../evidence/world3d/browser.log) · matching readouts |
| root | — | 0 | Calibrated two-floor geometry proof | 1 2 3 | W13 | 1–2 | complete | [Plan check](../tests/world3d-tree.py), [geometry](../evidence/world3d/checks.log) and [browser](../evidence/world3d/browser.log) pass. No app inputs changed. |

## Work records

### 1.1 · Register both floors in feet

- **Specific** — Bind lower and upper origins and heights to an original square document with independent x and y spans.
- **Measurable** — Record two world centers, a 5 ft interval and a rejected stretched axis.
- **Achievable** — Developer using Square.map and independent hand calculations. No prerequisites.
- **Relevant** — All later visibility and stair queries require a shared frame.
- **Time-bound** — W1 at implementation start. Allow 1–2 active hours.
- **Execution** — Compile the public schema, validate the extra measurements and resolve grid addresses to centers.

### 1.2 · Align the two landings

- **Specific** — Match an up link to its reverse across two reserved shaft cells.
- **Measurable** — Record the rise and run and reject a shifted return, a filled shaft and a missing reverse.
- **Achievable** — Developer using the registered map and modified copies. Requires 1.1.
- **Relevant** — A reciprocal name alone cannot prove that the stairs fit.
- **Time-bound** — W2 after prerequisites clear. Allow 1–2 active hours.
- **Execution** — Compare direction vectors, world positions and reserved cells before accepting the pair.

### 1.3 · Generate slabs, walls and treads

- **Specific** — Produce solid boxes for each structural element and an optional hatch.
- **Measurable** — Save the tread count and confirm the flight meets both floor edges and the opening admits no stray slab.
- **Achievable** — Developer using aligned cells and axis-aligned boxes. Requires 1.2.
- **Relevant** — Sight and visualization must agree on where matter exists.
- **Time-bound** — W3 after prerequisites clear. Allow 1–2 active hours.
- **Execution** — Extrude the floors, omit reserved volumes, fit uniform steps and close the opening on demand.

## 1 · One measured scene

**Integration** — Developer in W4 using the original fixture and Node, 1–2 active hours after prerequisites clear. Requires 1.1, 1.2, 1.3.

**Acceptance** — Pass when changing both origins together translates every solid and landing equally while a single shifted landing fails. Save the geometry assertions.

### 2.1 · Price reversible movement

- **Specific** — Expose legal single moves on a floor and a deliberate transition at each landing.
- **Measurable** — Record equal costs both directions, one blocked corner, a rejected shortcut and zero crossings through a closed hatch.
- **Achievable** — Developer using square neighbors and measured slope length. Requires 1.
- **Relevant** — Approaching the landing must leave crossing under player control.
- **Time-bound** — W5 after prerequisites clear. Allow 1–2 active hours.
- **Execution** — Check local adjacency first and require the precise pair for vertical movement.

### 2.2 · Test eye rays against solids

- **Specific** — Intersect eye-to-eye segments with the shared scene.
- **Measurable** — Save clear and obstructed results for open stairs, closed stairs, solid floor and wall in both directions.
- **Achievable** — Developer using segment clipping and fixed eye heights. Requires 1.
- **Relevant** — Characters cannot see through opaque floors merely because the map cells align.
- **Time-bound** — W6 after prerequisites clear. Allow 1–2 active hours.
- **Execution** — Clip against all three axes and test an exact corner as well as a positive interior crossing.

### 2.3 · Trace audible paths

- **Specific** — Price sound propagation through air around walls and along the flight.
- **Measurable** — Record audible at the exact budget, inaudible one foot below, a detour and a disconnected route.
- **Achievable** — Developer using a weighted graph on public cells. Requires 1.
- **Relevant** — Hearing may justify investigating an unseen source.
- **Time-bound** — W7 after prerequisites clear. Allow 1–2 active hours.
- **Execution** — Search four-way neighbors and the open flight by lowest cumulative distance.

## 2 · One consistent hatch state

**Integration** — Developer in W8 using open and closed scene instances, 1–2 active hours after prerequisites clear. Requires 2.1, 2.2, 2.3.

**Acceptance** — Pass when switching only the hatch changes movement, visibility and hearing consistently at both landings. Save the results and check that the original scene still answers independently.

### 3.1 · Exercise all pairs

- **Specific** — Audit all ordered walkable address pairs in each hatch state.
- **Measurable** — Record pair counts and require zero asymmetric sight or sound results and zero closed-floor leaks.
- **Achievable** — Developer using generated addresses and Node assertions. Requires 2.
- **Relevant** — Two handpicked viewpoints alone can miss unintended gaps.
- **Time-bound** — W9 after prerequisites clear. Allow 1–2 active hours.
- **Execution** — Compare opposite queries, test disconnected floors and reject malformed addresses.

### 3.2 · Render an inspectable cutaway

- **Specific** — Build a local developer view directly from the measured solid boxes.
- **Measurable** — Save a standalone view with two floor heights, both landing markers and a hatch toggle tied to the query results.
- **Achievable** — Developer using local JavaScript and a browser canvas. Requires 1, 2.
- **Relevant** — A visible registration error is easier to diagnose beside a working query.
- **Time-bound** — W10 after prerequisites clear. Allow 1–2 active hours.
- **Execution** — Project faces with depth ordering, label the measurement and allow inspection from several angles.

### 3.3 · Inspect the small-screen view

- **Specific** — Check that the geometry and readout remain legible at phone width.
- **Measurable** — Capture a phone-sized image and verify two toggle directions, rotation and zero horizontal overflow.
- **Achievable** — Developer using offline Chromium and a disposable page. Requires 3.2.
- **Relevant** — A clipped readout would hide the results of a corrected measurement.
- **Time-bound** — W11 after prerequisites clear. Allow 1–2 active hours.
- **Execution** — Exercise the controls, compare screenshots and inspect the resulting frame.

## 3 · Reproducible inspection kit

**Integration** — Developer in W12 using the fixture, tests and preview, 1–2 active hours after prerequisites clear. Requires 3.1, 3.2, 3.3.

**Acceptance** — Pass when a fresh render matches the stored preview and the displayed states agree with the tested queries. Save rerun instructions and the browser results.

## root · Calibrated two-floor geometry proof

**Integration** — Developer in W13 using the schedule validator and the combined geometry and preview checks, 1–2 active hours after prerequisites clear. Requires 1, 2, 3.

**Acceptance** — Pass when the tree validates, the public sample and state changes reproduce offline, and all proofs stay outside the Android application. Keep the commands, outputs and remaining vertical modeling limits with this record.

## Reproduction and continuation

Open the [offline cutaway](../evidence/world3d/stairwell.html). Drag horizontally or use the turn buttons. The section removes the nearest two rows so the treads and both eyes are visible. Switch to the full model to see the surrounding walls. The diagram labels floor elevations at the observation points. Its line joins eyes four feet above those floors. Compare [open](../evidence/world3d/open.png) and [closed](../evidence/world3d/closed.png). These are local Chromium captures at 390 × 844. No device session was used.

[The fixture](../campaign/world3d-sample.json) wraps a public square map. Its encounter binding satisfies the map schema and never runs here. [The compiler](../campaign/world3d.cjs) accepts the fixture and an optional boolean hatch setting through `build(source, {closed: true})`. Query addresses use `[floorId, column, row]`. Each scene has its own immutable geometry and distance cache. The 20 ft crossing includes two half-squares and a 10 by 10 ft slope, rounded up to whole 5 ft intervals. The upper plate covers both reserved cells when shut. An open hatch connects only the two landing centers. The compiler rejects locked, hidden or disabled links, additional flights, invalid alignments and unsupported terrain before query use.

Run from the repository root. [Geometry tests](../tests/world3d.cjs) use Node alone. [Browser checks](../tests/world3d-ui.cjs) use Playwright with a local Chromium binary. The preview is byte-compared before opening. To update it after a geometry change, run `node campaign/world3d-preview.cjs > evidence/world3d/stairwell.html` and set `WORLD3D_SHOTS=1` during the browser check to refresh both captures. Inspect captures again before updating the schedule.

```bash
python3 -B tests/world3d-tree.py
node tests/world3d.cjs
export NODE_PATH="$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules"
CHROME=/tmp/chromium node tests/world3d-ui.cjs
```

**Verification scope** — [Geometry log](../evidence/world3d/checks.log) covers 54 walkable addresses in two states, including 5,832 ordered pairs. [Browser log](../evidence/world3d/browser.log) covers the published HTML. After the first render, a lower column moved beneath the exposed upper corner for visual support. Both suites were rerun and the captures inspected. The game build explicitly reads the existing square sample. This proof is independent of that input, the phone, the release process and save storage.

**Next work** — Review a measured site before assigning real elevations. This first compiler assumes one straight flight, two stacked floors, an 8–12 ft rise and 12 solid treads. It has no continuous body sweep, under-stair access, collision clearance, falling or mid-flight turns. Eye rays model opaque geometry with a fixed height and permit vertex grazes. Sound follows four-way open neighbors and the stair edge without leakage through materials or a separate air volume over the opening. Revisit those approximations before binding encounter rules. The [preview renderer](../campaign/world3d-preview.cjs) uses the sample’s row ordering and section plane. Extend depth handling and test additional orientations for arbitrary meshes. Before any app integration, verify party placement, reverse object and label actions, interruption, save recovery and camera behavior on the actual target.

The follow-on implementation is tracked in [The Floodgate geometry](lockhouse-geometry-brain-tree.md).
