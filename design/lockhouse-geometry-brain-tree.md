# The Floodgate · registered 3D spaces in the app

Continue the [two-floor proof](world3d-brain-tree.md) in the actual square renderer. The 3×2 tree chosen for XX separates calibration, scenery and touch verification into nine tasks and four integrations. The finished scope is an original public three-space map under the current controls. The 5e encounter engine, gate decisions, persistence, packaging and release belong to the parent implementation.

Use only authored geometry, existing models and public play data. Respect hidden targets and disabled routes. Current game rules own all movement costs, visibility and sound. The developer's 3D cross-checks do not grant players extra actions. The earlier geometry suite and remaining stage schedules were rerun before work. The live provider gate is independent of this map.

## Execution schedule

One developer follows the windows in order. Needs lists actual dependencies. The provisional active effort is **13–26 hours** including **4–8 hours** for integration. The first playable geometry accounts for **8–16 hours**. These estimates include verification. Waiting for the shared engine and a local HTML candidate adds elapsed time. No deadline was supplied. A failed check reopens its task and suspends dependent completion until corrected.

| ID | Parent | Depth | Outcome | Needs | Window | Hours | Status | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1.1 | 1 | 2 | Measure the original map | — | W1 | 1–2 | complete | [Authored spans](../campaign/lockhouse-map.json) |
| 1.2 | 1 | 2 | Pair the door and flight | 1.1 | W2 | 1–2 | complete | [Door and flight](../evidence/lockhouse-geometry/geometry.log) |
| 1.3 | 1 | 2 | Check sight and connected paths | 1.2 | W3 | 1–2 | complete | [Approach checks](../tests/lockhouse-geometry.cjs) |
| 1 | root | 1 | One registered building | 1.1 1.2 1.3 | W4 | 1–2 | complete | [Registration log](../evidence/lockhouse-geometry/geometry.log) |
| 2.1 | 2 | 2 | Build the wharf | 1 | W5 | 1–2 | complete | [Gate, wharf and doorway](../evidence/lockhouse-geometry/geometry.log) |
| 2.2 | 2 | 2 | Build the lower gear room | 1 | W6 | 1–2 | complete | [Conditional model test](../tests/lockhouse-geometry.cjs) |
| 2.3 | 2 | 2 | Build the loft | 2.2 | W7 | 1–2 | complete | [Tread heights](../evidence/lockhouse-geometry/geometry.log) |
| 2 | root | 1 | Three original in-game scenes | 2.1 2.2 2.3 | W8 | 1–2 | complete | [Mesh and registration](../evidence/lockhouse-geometry/geometry.log) |
| 3.1 | 3 | 2 | Verify tap alignment | 2 | W9 | 1–2 | complete | [Open cell and target checks](../tests/lockhouse-geometry-ui.cjs) |
| 3.2 | 3 | 2 | Walk both directions | 3.1 | W10 | 1–2 | complete | [Two screen sizes](../evidence/lockhouse-geometry/browser.log) |
| 3.3 | 3 | 2 | Check framing and regressions | 3.2 | W11 | 1–2 | complete | [Frame regression](../evidence/lockhouse-geometry/steady.log) and three captures below |
| 3 | root | 1 | Touch and visual evidence | 3.1 3.2 3.3 | W12 | 1–2 | complete | [Touch evidence](../evidence/lockhouse-geometry/browser.log) · zero measured drift |
| root | — | 0 | The Floodgate geometry in the app | 1 2 3 | W13 | 1–2 | complete | [Plan validator](../tests/lockhouse-geometry-tree.py), [geometry](../evidence/lockhouse-geometry/geometry.log) and [app check](../evidence/lockhouse-geometry/browser.log) pass. Delivered to release owner. |

## Work records

### 1.1 · Measure the original map

- **Specific** — Register the quay, works and loft.
- **Measurable** — Record three 7 × 5 grids at five feet per square with two independent spans each.
- **Achievable** — Developer using square data and the public compiler. No prerequisites.
- **Relevant** — Measured terrain keeps movement and modeling on one scale.
- **Time-bound** — W1 at implementation start. Allow 1–2 active hours.
- **Execution** — Mark starts, clear approach cells, adversaries and the item. Verify floor dimensions and adjacency.

### 1.2 · Pair the door and flight

- **Specific** — Resolve thresholds and stair ends in a common coordinate system.
- **Measurable** — Record one shared door center and the rise and run in feet for both directions.
- **Achievable** — Developer using the map, a tape calculation and flight checks. Requires 1.1.
- **Relevant** — Reciprocal references must fit the building.
- **Time-bound** — W2 after prerequisites clear. Allow 1–2 active hours.
- **Execution** — Compare world centers, check both landings and require space for a companion at each.

### 1.3 · Check sight and connected paths

- **Specific** — Audit visibility and approach routes across local floors.
- **Measurable** — Record a visible first opponent, a reachable crank and clear stair sight at four-foot eye height.
- **Achievable** — Developer using the square compiler and the earlier 3D reference. Requires 1.2.
- **Relevant** — A blocked objective defeats an otherwise convincing map.
- **Time-bound** — W3 after prerequisites clear. Allow 1–2 active hours.
- **Execution** — Trace open cells, test the two levels against the registered flight, and compare solid floor sight.

## 1 · One registered building

**Integration** — Developer using map and geometry checks in W4 after prerequisites clear, 1–2 active hours. Requires 1.1, 1.2, 1.3.

**Acceptance** — Pass when all three rooms are connected, the shared door coincides and the flight clears its opening. Save the alignment results.

### 2.1 · Build the wharf

- **Specific** — Model the exterior flood works and the correct exit.
- **Measurable** — Save a distinct quayside mesh with one reachable door target and a visible gate.
- **Achievable** — Developer using SquareSurface and the public layout. Requires 1.
- **Relevant** — An identifiable exterior makes the return route recognizable.
- **Time-bound** — W5 after prerequisites clear. Allow 1–2 active hours.
- **Execution** — Fit a water gate, stone piers and timbers beside the grid. Keep the playing surface clear.

### 2.2 · Build the lower gear room

- **Specific** — Create the lower cutaway and its removable crank.
- **Measurable** — Record the item mesh appearing only with the authorized item target and two visible passages.
- **Achievable** — Developer using the public view and mesh hashes. Requires 1.
- **Relevant** — An item should disappear on pickup without damaging the scene.
- **Time-bound** — W6 after prerequisites clear. Allow 1–2 active hours.
- **Execution** — Place machinery around walkable cells, generate the stair run and bind picking to visible objects.

### 2.3 · Build the loft

- **Specific** — Expose the same stairs from above and give the loft an upper mechanism.
- **Measurable** — Save the descending target and check all 12 tread positions against the lower deck.
- **Achievable** — Developer using the paired stair mesh and elevation transform. Requires 2.2.
- **Relevant** — Matching treads clarify what the return action means.
- **Time-bound** — W7 after prerequisites clear. Allow 1–2 active hours.
- **Execution** — Cut the floor around the well, place the flight relative to the loft, and check for stray floor geometry.

## 2 · Three original in-game scenes

**Integration** — Developer using the production mesh and projection functions in W8 after prerequisites clear, 1–2 active hours. Requires 2.1, 2.2, 2.3.

**Acceptance** — Pass when all meshes are finite, distinct and deterministic and the flight and door align. Save the geometry log.

### 3.1 · Verify tap alignment

- **Specific** — Measure projected centers, target hit volumes and camera framing.
- **Measurable** — Record reachable cells and zero inaccessible opening targets on all three floors.
- **Achievable** — Developer using Chromium with the actual WebGL surface. Requires 2.
- **Relevant** — Visible doors and staircases must have reliable hit areas.
- **Time-bound** — W9 after prerequisites clear. Allow 1–2 active hours.
- **Execution** — Probe open cell centers and physical portal positions on a phone-sized board.

### 3.2 · Walk both directions

- **Specific** — Check object taps, on-screen actions and return travel.
- **Measurable** — Save a complete round trip with exactly four arrivals, both party members and a stopped attempt.
- **Achievable** — Developer using the shared game engine and a disposable public play. Requires 3.1.
- **Relevant** — Symmetric entry and return behavior preserves the control convention.
- **Time-bound** — W10 after prerequisites clear. Allow 1–2 active hours.
- **Execution** — Use trusted taps for travel, interrupt an approach, and compare selected traveler and positions.

### 3.3 · Check framing and regressions

- **Specific** — Inspect the finished composition and check movement stability.
- **Measurable** — Capture three phone views and verify a fixed landmark drifts at most 0.5 CSS px during a local walk.
- **Achievable** — Developer using Playwright and the existing movement regression. Requires 3.2.
- **Relevant** — A steady frame makes a small board readable.
- **Time-bound** — W11 after prerequisites clear. Allow 1–2 active hours.
- **Execution** — Review each capture, compare idle, walking and settled views and rerun existing movement checks.

## 3 · Touch and visual evidence

**Integration** — Developer using the running local build in W12 after prerequisites clear, 1–2 active hours. Requires 3.1, 3.2, 3.3.

**Acceptance** — Pass when the three views, four crossings and camera checks agree with the geometry. Save browser results.

## root · The Floodgate geometry in the app

**Integration** — Developer using the record validator and both test layers in W13 after prerequisites clear, 1–2 active hours. Requires 1, 2, 3.

**Acceptance** — Pass when the plan and implementation checks pass together and the release owner has the verified public map and limits. Keep commands, logs and captures here.

## Handoff

The [map](../campaign/lockhouse-map.json) and [SquareSurface](../game/square-ui.js) now share three original 35 × 25 ft spaces. These are authored measurements. Pixel spans represent synthetic grids. The gatehouse and water face the wharf, brass gears mark the gear room, and the upper windows and winch identify the loft. Each map remains a discrete cutaway. The camera keeps the floor centered until the player rotates or zooms.

The grid origins in feet are (0, 0, 0), (40, 0, 0) and (40, 0, 10) for quay, works and loft respectively. Rows increase toward the front of the cutaway. The two doorway models occupy the same center at (37.5, 12.5, 0). The registered flight occupies columns 3 and 4 in the north row on both interior floors. Twelve treads span the ten-foot run and rise. The upper board has a physical cut in its three slabs. Both ends use the same steps. The upper hit test clips submerged treads to the well so a tap beside it stays on the floor.

The [developer checks](../tests/lockhouse-geometry.cjs) use the earlier 3D reference compiler on the two connected interiors. They compare each world-space tread and examine the upper mesh by intersecting the actual top triangles. The checks also cover shared doorway coordinates, hidden passages, item removal, local sight and an independent 20 ft hearing budget. The active game uses its existing discrete passage rules. Continuous movement between floors, simultaneous vertical combat, cross-floor NPC perception, dynamic water simulation and material sound attenuation remain outside this milestone. The geometry does not reveal a crank that the current view withholds.

The [browser test](../tests/lockhouse-geometry-ui.cjs) opens the packaged adventure through its shelf on both screen sizes and checks an attempted entrance before victory. It then mounts a separate [replay-validated checkpoint](../tests/lockhouse-geometry-state.cjs) reached by ordinary game commands. This isolates repeated geometry tests from combat variability. Trusted touch input handles travel, Stop, pickup and return. It checks both travelers, visibility of all open cell centers, four exact arrivals, projected landmark drift and manual return to the loft stairs. The parent campaign and release tests cover the full encounter and outcome sequence.

Review [the wharf](../evidence/lockhouse-geometry/quay.png), [the gear room](../evidence/lockhouse-geometry/works.png) and [the loft](../evidence/lockhouse-geometry/loft.png). These are local Chromium screenshots at 390 × 844. The early prototype used the old action labels. The final candidate showed the correct loft action and shorter pickup label. Both the crank model and the camera bounds were adjusted after review. The [browser log](../evidence/lockhouse-geometry/browser.log) identifies the exact tested HTML. This work did not sign or transfer an APK.

### Reproduce

Run at the repository root with the bundled game available. The browser scripts accept SQUARE_HTML for an isolated candidate, and CHROME for a local Chromium executable. Omit BELL_SHOTS for a read-only check. Rerun when changing the layout, party positioning, projection, item visibility or encounter binding.

```bash
python3 -B tests/lockhouse-geometry-tree.py
node tests/lockhouse-geometry.cjs
node tests/world3d.cjs
node tests/square-handoff.cjs
export NODE_PATH="$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules"
BELL_SHOTS=evidence/lockhouse-geometry node tests/lockhouse-geometry-ui.cjs
node tests/square-steady-ui.cjs
```
