# Offline dungeon authoring

Use Node 22 and the [native reader](../source63/README.md) Python environment. The visual check uses the local Playwright, pngjs and Chromium installation. Set `ANDND_MAP_PYTHON`, `NODE_PATH` and `CHROME` if needed. The command uses local computation and cannot publish to a player.

```sh
node campaign/mapmaking/v2/index.cjs autonomous /path/to/batch.json --out private/mapmaking/autonomous63/my-study
node tools/autonomous63_report.cjs private/mapmaking/autonomous63/my-study/batch-<digest>.json
```

The second command takes the exact batch receipt. It checks the frozen inputs, checksums, first results and staged saves before giving aggregate counts. It does not redo rendering or inference. Keep command output with private authoring evidence unless all job names and counts are appropriate to share.

## Inputs

```json
{
  "version": 1,
  "jobs": [
    {
      "id": "sample",
      "files": ["map.pdf", "notes.md"],
      "interventions": []
    }
  ]
}
```

Use paths relative to the manifest, image or PDF sources first and optional text notes last. For pinning, supply `sha256` as an ordered array of file digests. Use stable lowercase slugs. Record any work done outside the program in `interventions` using `role`, `type` and `cause`. Use `type: setup` for extraction, selection or preparation. Include manual corrections, assisted interpretations and any separate reviews. The runner cannot discover undeclared external edits. The optional `survey` file takes a [structured V2 plan](../v2/unified/README.md) alongside text notes in place of original art. It always counts as prepared.

For a native PDF, keep actual text, a printed start, a scale, north and a floor number. The reader checks for elevations and common marks between levels. Story notes can use a unique printed floor number or the sheet ID. A simple supported example follows.

```text
Floor s1p1
Room A1: A rug. Take the rug.
```

A supported native label must match the source citation. Multiple keyed regions must be separated by measured walls or thresholds. A key alone cannot create a partition. The brief records references, negations, groups and unresolved prose. Missing text stays unknown. Image-only text stays unlinked. Native text on a uniform digital background can be excluded from lattice voting when the surrounding rim is uniform. The original pixels still supply passage evidence.

## Stages

1. `source.py` and `regions.cjs` preserve page coordinates, marker links and uncertain surfaces. `brief.cjs` builds the cited inventory and action ledger. The original source digest and line identify each obligation.
2. `world.cjs` registers all floors once. `stock.cjs` fits measured models and checks supports, approaches, cutouts, occupied space and neighboring props. Solid footprints cut movement. Rugs remain traversable.
3. `journey.cjs` exercises the V2 offline reader through saved decisions. The current actions are inspect, open and nonstructural pickup. The optional `scenario` file can provide rules keyed by action ID, door locks keyed by route, explicit clear squares and fitted model specifications. Supported rule fields are `requires`, `revealAfter`, `viewer`, `resolve`, `cost`, `foes` and `at`. Only zero-cost interactions with the player are currently supported. A named resolution must be supplied for a scripted encounter. This rehearsal covers activation, pursuit and resolution. It does not simulate every possible tactical outcome.
4. `visual.cjs` checks actual WebGL output, occlusion, markers and taps at 320 and 390 pixels. A separate `texture` JSON may override `stone` and `slab` with six hex digits. Each different image is saved once. The free-camera check keeps the initial angle and attempts pans on clipped subjects. Camera behavior on the phone is unchanged.
5. `check.cjs` checks the final topology, actions, object counts, changed states and save replay. For independent scoring, supply a `reference` JSON with `cells`, `edges`, `props`, `actions`, `encounters` and `states`. See the [original PDF fixture](../../../tests/autonomous63-digital.py) and [two-story calibration](../../../tests/autonomous63-integration.cjs) for the exact schema. A missing reference holds verification. Only the scorer reads expected values. A job with `disposable: true` can stage a verified bundle into a new isolated pair, check both heads and replay the saved decisions from both copies. A test receipt grants no publication authority.

## Recovery and limits

Keep the same output directory for resumption. Each job records its first result, input and implementation digests, attempts and stage cache. A changed input reruns dependent steps. Immutable first results keep failures in the denominator. A missing file fails its job and unrelated jobs can continue. Exit status alone cannot identify a staged candidate. Inspect each job's status, holds and receipt. A held job can retain useful private drafts.

Use the [receipt](../../../evidence/production/autonomous63/r1/receipt.md) for measured coverage. Unsupported prose, uncertain wall or stair placement, incomplete mappings, nonrectangular room conflicts, conditions outside the rule registry and missing reference evidence all require follow-up. No runtime vision model, learned OCR, per-map ChatGPT judgment, training or provider access is part of this path.

## Geometry evidence

The trace adds a review-only `geometryStudy` for supported detected grids. It leaves existing holds intact. To deskew a measured quadrilateral, use the same Python runtime from the project root.

```python
from campaign.mapmaking.autonomous63.geometry import analyze
study = analyze(gray, [top_left, top_right, bottom_right, bottom_left], rows, cols)
```

Use uint8 grayscale and four outer pixel (x,y) corners. The default samples bright centers at threshold 185. For printed grid ink try `mode='grid', threshold=212`. These are hypotheses. Compare the zero-based [row,column] floor and [row,column,nextRow,nextColumn,label] edges against the source. `components` follows open pairs only. `withDoors` also admits paired-jamb proposals. Neither authorizes hidden crossings or confirms that shaded paper is floor. Multiply rectified homogeneous pixel coordinates (32 pixels per cell) by `pixelFromRectified` and divide by the third coordinate to return to source pixels. Partly clipped tiles appear under `excluded`.
