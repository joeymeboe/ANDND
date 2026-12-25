# From original map art to a 3D walking draft

Run from the ANDND root with Node 22. Each attempt takes original images or map PDFs and a **new** private output directory. Supply one floor per sheet. The reader takes no grid hints, tile references, room list or training data.

```sh
node campaign/mapmaking/v2/index.cjs trace path/to/map.png --out private/mapmaking/study-1
node campaign/mapmaking/v2/index.cjs trace lower.png upper.png --out private/mapmaking/study-2
```

The program uses the installed [source reader](../source63/README.md) image, PDF and text runtime with NumPy, OpenCV, Pillow and pypdfium2. Set `ANDND_MAP_PYTHON` to override the Codex Python runtime. No network, provider, #63.1 room-key decisions or game save is required. Use `interpret` separately for key and prose proposals.

## Inspect a run

* Read `result.json` first. A **rehearsed** result means the connected draft passed an outbound trip, return and saved-decision replay. Read the holds even on success. A trip samples a route. Reachability is counted separately across all cells.
* **Inspection-only** keeps evidence, including `disconnected-draft.json` where possible. `regions.json` records the size and a sample cell for each component. `separate-journey.json` exercises the largest disconnected area with a fresh reader. No route connects the two tests. A **held** attempt lacks enough evidence for geometry. A **failed** attempt reports an execution error. All three exit with code 2.
* `attempt.json` pins sources and implementation. `observations.json` records evidence, rejected hypotheses, uncertainties and assumptions. `plan.json` goes to the [unified compiler](../v2/unified/README.md). `compile.json` reports omissions. Only a successful compile returns `geometry.json`. All outputs are drafts without permissions to play or publish.
* Open `preview.html` locally to rotate, pan, zoom, switch layers, toggle plan view or replay the main walk. Mint traces the route. Coral highlights isolated squares. Gold marks gate edges, violet marks stairs. The viewer uses the game's WebGL orbit renderer with a simple inspection mesh. No furniture or encounter placement. Oversized meshes report an error and preserve geometry.
* `tools/atlas63_render.cjs DIRECTORY [NEW_SCREENSHOT]` verifies the generated view with Playwright, with optional `CHROMIUM` executable override. `tools/atlas63_score.py STUDY ATTEMPT FREEZE NEW_SCORE` is a **separate** grader for paired ASCII tile maps. See the [study](../../../evidence/production/map-geometry63/r1/receipt.md). No grading input enters the reader.

## Supported evidence

The #63.3 V2 trace builds a candidate floor outline from the artwork **before** measuring the grid. The ink reader measures enclosure at several gap sizes. The painted reader estimates background color and texture at the margins, with a second pass at lower resolution. A digital tile reader tests repeated flat materials. Proposal quality, outside leakage, shape support and overlap are recorded. A disagreement stays visible for review.

Each sheet in `observations.json` retains `outline` if supported, including on a grid failure. Its rings are pixel centers in the working image. Fill them even-odd, including islands and holes. Transform a working pixel center to source coordinates using `(p + 0.5) * sourcePerPixel - 0.5` per axis. For another measured grid, verify the original source hash and pass the original RGB, grid and stored outline to `outlines.project`. This repeats coverage and crossing checks without repeating region detection. Recompute passage and registration evidence if the lattice changes.

The projection compares interior coverage, center coverage and structural barriers. Flat drawings also retain a separate veto for solid tile materials. Every neighboring pair gets a crossing check against the outline, solid ink and independent image contrast. Thin rulings should remain traversable. A detected door cannot reopen an unsupported void. Review ambiguous containment, dark surfaces and all unverified door symbols. Neither a plausible outline nor a replay grants play permission.

The reader looks for axis-aligned rulings or regular tile boundaries and handles quarter turns. It checks solid-color panel boundaries independently of page legends. Native text can yield scale, orientation, elevation, landmarks, stair IDs, endpoints and a printed entrance. Five, ten, fifteen and twenty foot squares expand to five foot steps. Without a scale, start, heading or height it records uncertainty and uses a five-foot rehearsal, peripheral position, image orientation or relative layer if possible. A rehearsal position never establishes a campaign start.

Floor masks distinguish repeated floor fills from exterior, enclosed walls, solid obstructions and incidental surface markings. An internal wall cuts the edge between two walkable neighbors. Door evidence includes compact rectangles and repeated, contrasting threshold tiles. A threshold normally has two gate edges per lane. At junctions the reader requires independent examples elsewhere on the page. Detected locked, hidden, ambiguous or one-way crossings are held closed. Unknown symbols, freehand maps, mixed textures and arbitrary prose can defeat these rules.

Shared alignment marks or a unique footprint fit can register sheets. Repeated labels or ambiguous transforms do not establish vertical travel. A flight needs complementary stair labels, a compatible elevation order and a measured length. Explicit sight lengths are separate. Missing sight never derives from travel distance. Multiple maps per page, unsupplied restrictions, semantic claims and unusual passages require review.

## Focused checks

```sh
python3 -B tests/atlas63_grid.py
python3 -B tests/atlas63_ink.py
python3 -B tests/atlas63_color.py
python3 -B tests/atlas63_boundaries.py
python3 -B tests/atlas63_outlines.py
python3 -B tests/atlas63_register.py
python3 -B tests/atlas63_surfaces.py
python3 -B tests/atlas63_passages.py
python3 -B tests/atlas63_join.py | node tests/atlas63_join.cjs
```

Use the same Python environment as the reader. Controls are generated offline. Keep authoring sources, geometry and previews private. The compiler never marks an unexpected island sealed simply to pass validation.

## Repeating the two-publisher study

Keep the original public and private roots. Choose **new** output directories under their respective parents. The repeat tool checks the original file digests, records the new engine and grader, then gives only the original art to the reader. The comparator regrades the original attempts for exact parity and writes aggregate scores to the new public directory. See the [measured comparison](../../../evidence/production/map-geometry63/outlines-v2/receipt.md).

```sh
node tools/atlas63_repeat.cjs OLD_PUBLIC OLD_PRIVATE NEW_PUBLIC NEW_PRIVATE
python3 -B tools/atlas63_compare.py OLD_PUBLIC OLD_PRIVATE NEW_PUBLIC NEW_PRIVATE
```
