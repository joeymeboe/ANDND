# 3D Room Builder · Brain Tree XX

**December 15, 2026 · [Hunting Den connected](../../evidence/production/room-camera/v1/den/receipt.md).** The 5.1 reference is live on the 0.53b desktop for current ZeroTier House visits. The two fallback views and free rotation share the same authorized choices. The 64 other decisions and full-house restoration remain under 5.2–5.5.

[Production plan](README.md) · [Models and lighting](27.md) · [House map](death-house/minimap.md) · [Project log](../../PROJECT_LOG.md)

**Revision 3 · December 15, 2026 · First authoring pass.** Preserve all 25 tasks, six integrations, original estimates and IDs. The Hunting Den passed 5.1. The other 64 rooms have initial decisions and remain under review. See the current handoff below.

## What the player should see

A furnished 3D cutaway fills the room panel. The player can distinguish the two cabinets and the return passage at a glance, tap either cabinet or its corresponding action, turn the camera and return to the hall. Lighting, materials and silhouettes approach the approved Hunting Den study. The app keeps its current phone layout, map, choices and save behavior. A first visit only reveals scenery the current character can see.

**Build once, reuse everywhere.** A development agent reads a local room illustration, plan and description and marks what belongs in each area. The computer selects the meshes, positions them and checks them against the map. The desktop supplies only the current character’s permitted view. No inference or model downloads during play. The underlying scene is 3D with the existing two camera views. Free orbit and a new mobile 3D runtime are outside this pass.

**First decision** — Generate the Hunting Den from data alone and pass 5.1 in the actual game view. Stop broad rollout if the view is unreadable, too large, unsafe, or needs special drawing code. The study in `private/map-preview/hunting-den-052/` used the existing 4 × 4 footprint, custom meshes, lighting and a substituted canvas. It is a visual reference only. Reuse pieces from `den.cjs` and `wolf.cjs`, never the fixed arrangement or screenshot as a live surface.

**Finish line** — A reproducible offline build, reviewed scenes for all 65 measured interiors, correct controls and visibility, preserved saves and a compatible released pair. Count coverage by distinct place ID. Preserve the named threshold and exclude the non-playable index. No new rules, playable locations, actor customization or spell animation work. [Backlog item 35](../../ROADMAP.md#spell-and-ability-effects-on-the-3d-map) can reuse authorized projection coordinates later.

**Why 5 × 2** — Five independently reviewable results cover assets, authoring, placement, visible rendering and playable rollout. Each needs five concrete tasks. Two levels below the root keep each task small enough for one handoff or one bounded batch of data. N = 5, M = 2, 31 nodes, no unexpanded branches.

## Four assigned owners

Joey requested the lightest full assignment for Chat 2 after its current project. [Universal handoff v1](../../evidence/production/universal-handoff/v1/receipt.md) finished before dispatch. The existing assets assignment has the lowest corrected combined workload among the three roles available. Retain the split. Use stable writer IDs `chat1`, `chat2`, `chat3`, `chat4` respectively. Follow the [handoff procedure](../../tools/handoffs/README.md) for adopted public work. Read the matching ledger row before claiming and use its private stage. Keep restricted authoring evidence in the private locations below. Report each submitted row to the coordinator for independent review and schedule reconciliation.

| Chat | Owns before the pilot | Handoff | After 5.1 |
|---|---|---|---|
| 1 · Coordinator | Coordinates, placement compiler, host delivery, final merge and release | 3.1 fixtures, 3.2 clearances, 4.3 transport and 3 compiled scene | 10 compact, 2 medium, 4 large. Own 5 and root |
| 2 · Assets | Local inventory, free model acquisition, conversions and style | 1.1 fixture catalog then 1 checked catalog and licenses | 10 compact, 2 medium, 4 large. Lead 5.4 |
| 3 · Room authoring | Source registration, indicator files, reusable arrangements, observer filter | 2.2 schema, 2.4 groups, 2 den data and 4.4 approved projection | 9 compact, 3 medium, 4 large. Lead 5.2 and 5.5 |
| 4 · Presentation | Frame sizing, scene renderer, lighting and phone controls | 4.1 budget decision, 4.2 renderer and 4 joined live view | 9 compact, 3 medium, 4 large. Lead 5.3 |

Four lets the first four tasks run at once. With three, one person would own two early inputs. A fifth would wait for a shared contract or split a tightly coupled renderer. After the pilot each chat gets 16 rooms. Divide each size group by stable IDs and the quotas above, spreading complex cases across owners. Publish the disjoint list once. Each chat edits only its own room files. Move untouched IDs only, updating the register first. The lead joins results for the group. The compiler and shared file owners stay fixed.

**File boundaries** — Desktop modules under `campaign/room-build/` are owned by Chat 1 at the top level and in `placement/`, Chat 2 in `assets/`, Chat 3 in `authoring/` and Chat 4 in `render/`. Chat 1 alone merges session and release changes. Chat 3 owns the House observation adapter. Chat 4 owns the room surface and phone UI. Exchange versioned examples and one receipt per handoff with IDs, input hashes, output location, measured checks, limitations and next consumer. No duplicate edits to shared files. Chat 1 reconciles this record. Other chats can use fixtures between handoffs.

**Kickoff receipt.** All four writers picked up the assigned units in the shared ledger. [3.1 coordinate fixtures and evidence](../../evidence/production/room-builder/v1/3.1/receipt.md) were independently accepted at head 3. Use the [coordinate module](../../campaign/room-build/placement/coordinates.cjs) for source boxes and local transforms. Asset fronts must be normalized individually, including legacy furniture that faces −Y. The shared convention alone cannot identify a model’s original front.

**First handoffs accepted · December 15, 2026.** Independent review accepted all three remaining opening submissions at head 4. See [1.1 inventory and placement fixtures](../../evidence/production/room-builder/v1/1.1/receipt.md), [2.1 source register](../../evidence/production/room-builder/v1/2.1/receipt.md) and [4.1 image sizing](../../evidence/production/room-builder/v1/4.1/receipt.md). All 109 prop roles and 22 pilot requirements have a candidate or a recorded gap. The ten placement fixtures do not count toward finished artwork. The den has a traced outline. Fifty other spaces still need boundary review before generating walls, including twelve with only one sample. For 4.3 retain inline, observer-specific indexed PNGs. The largest study frame was 91,394 bytes with both angles. Recheck the complete generated frame at integration.

## Ground truth and interfaces

1. **Measure before decorating.** [Floor review](../../evidence/production/death-house/geometry43.md) and the [full register reader](../../campaign/room-geometry43.cjs) cover six grids, 452 sampled centers, 438 unobstructed. [Movement evidence](../../evidence/production/death-house/world43-replay.md) covers 11 journeys, 66 visitable places and 144 directions, four with named endpoints. Survey centers establish travel samples. Fifteen spaces have just one. Recover walls and doors separately from supported source outlines, [survey](../../campaign/room-survey.cjs), [fittings](../../campaign/room-fittings43.cjs) and approved actions. Mark uncertain geometry for review. A guessed wall, decorative height or inferred passage cannot change travel.
2. **Author intent privately.** Use the local map and selected adaptation as evidence. Distinguish measured facts, visual choices and unresolved disagreements. If a design choice is genuinely undefined, check public creator discussions for precedent and record the source. Keep hidden material local. Never infer an action, secret or route from a picture. A material gameplay conflict stays held for its existing owner. Reuse [room layout](../../campaign/room-layout.cjs) conventions where useful, with explicitly calibrated units.
3. **Use the existing art first.** [Local shapes](../../campaign/room-art31.cjs) include bed, chair, desk, table, harp, piano, stove and cabinet types. Reuse [prior furnishing evidence](../../evidence/production/27/furnishings.log), [marker filtering](../../campaign/room-markers31.cjs) and the [depth rasterizer](../../campaign/room-preview31.cjs). During implementation Chat 2 handles retrieval and conversion. Candidate sources include [KayKit Dungeon](https://github.com/KayKit-Game-Assets/KayKit-Dungeon-Remastered-1.0), [KayKit Furniture](https://github.com/KayKit-Game-Assets/KayKit-Furniture-Bits-1.0), [Kenney Furniture](https://kenney.nl/assets/furniture-kit) and the free subset of [Quaternius Fantasy Props](https://quaternius.com/packs/fantasypropsmegakit). Check exact files, rights and style before admission. No paid dependencies or manual downloads by Joey. Prefer original local models for distinctive pieces.
4. **Solve offline.** The compiler takes validated markers, clearances and a pinned catalog. It returns exact transforms, supports, visual bounds, permitted approach anchors and an exception list. Reserve routes and interaction space first. An impossible required fit blocks the room. A proposed substitute needs equivalent style, role and support. Optional clutter may be omitted with a reason. A revised library should update all dependent rooms without rewriting the indicators.
5. **Show only authorized scenery.** [Crossings](../../campaign/dm-house-crossings43.cjs) and the [House view](../../campaign/room-house43.cjs) currently depend on observed cells. Model currently visible space separately from visited cells, remembered exits and legal destinations. Authorize before drawing or exposing bounds. Hidden scenery must have no effect on visible placements, framing, occlusion, lighting, shadows, identifiers, affordances or cache keys. Never reveal adjacent rooms or private contents just to improve framing.
6. **Fit the selected connection.** Measure both 320 or 390 × 276 fallback views, controls and optional geometry with the [desktop transport limits](../../campaign/reply-limits.cjs). For ZeroTier the complete game reply may use 8 MiB including the wrapper. Only the older file path needs a frame under 135,000 bytes, House at most 155,000 and session at most 192,000. Preserve choices and the authorized fallback when a scene cannot be displayed. [Den measurements and next integration](../../evidence/production/room-camera/v1/zero/receipt.md).
7. **Use the same camera everywhere.** [RoomView and ContextMap](../../game/minimap.js), [session controls](../../game/session-ui.js) and the [current actor overlay](../../game/magic-player.js) share consistent visible anchors. Accurately project with the selected view, independently of CSS scaling. Keep camera and scenery steady while walking. Maintain tap destinations, Stop, text actions, return paths, character selection, interrupted walks and existing legal costs.

### Synthetic marker example

Proposed schema v1 uses integer half-foot placement units, ten per five-foot square. A region is local x, y, width and depth. The following two-by-three-square area is an allowed search area. A normal sofa occupies only part of it. A different support might be the named top of another marker.

```json
{
  "version": 1, "room": "sample-room", "units": "half-foot",
  "objects": [
    {
      "id": "sofa-a", "kind": "sofa", "region": [0, 0, 20, 30],
      "facing": "inward", "support": "floor", "clearance": "front",
      "required": true, "source": "example-plan", "certainty": "reviewed",
      "action": null, "visibility": "when-visible"
    }
  ]
}
```

**Shared starting convention.** Use local X east, Y south, Z up. Start at the northwest corner of a registered room reference box. One square = ten half-foot units. Source cells are [layer, column, row] with north to the left, so east decreases the source row and south increases the source column. Zero rotation faces south (+Y). Positive quarter turns rotate +Y toward −X. Floor pivots sit at the footprint center at z = 0. Only convert to five-foot units at the renderer boundary. Keep source origins, layer IDs and unrevealed extents private.

Chat 1 pins these conventions in 3.1. Chat 3 freezes the schema in 2.2. Chat 2 supplies measured footprints and allowed orientations. The agent can request a relation such as a cabinet against the east wall. The solver chooses a specific model and transform. The rules reader alone supplies any tap action. The client receives filtered views and authorized controls only.

## Forecast and schedule

**Provisional, low confidence.** No deadline or spending budget supplied. Assume four available chats, existing local tools, free assets, reusable geometry and a compatible inline delivery path. These are elapsed working windows with all predecessor waits included. Combined active effort sums each chat’s work. Both include integration and focused checks. Exclude external waits for downloads, access, approvals, recovery of missing source material, platform limits and phone pickup. The full estimate includes the pilot and publication work. Figures are rounded to the nearest minute.

| Scope | Uncorrected elapsed | Corrected elapsed | Uncorrected combined active | Corrected combined active |
|---|---:|---:|---:|---:|
| Through 5.1 · working Hunting Den | 179–365 min | 61–132 min | 401–827 min | 149–321 min |
| Through root · all 65 measured spaces | 236–493 min | 118–260 min | 568–1,216 min | 316–710 min |
| Six integrations included above | Overlap | Overlap | 49–96 min | 19–39 min |

| Owner | Uncorrected active, minutes | Corrected active, minutes |
|---|---:|---:|
| Chat 1 | 207–433 | 88–192 |
| Chat 2 | 135–285 | 69–159 |
| Chat 3 | 145–317 | 78–178 |
| Chat 4 | 81–181 | 81–181 |

**Calibration.** The [four-chat character builders](../../evidence/production/character-engines/v1/receipt.md#timing-and-measurement) had an uncorrected 51–108 minute elapsed forecast, 141–300 combined active minutes. The joined pass took 9 minutes 43 seconds elapsed. Divide 583 seconds by the 4,770-second forecast midpoint for a 0.122 factor. Apply this proxy only to B rows, where code generation and reuse of existing readers resemble that project. This was an elapsed observation, so the active-effort correction is extrapolated. Leave U rows unchanged for acquisition, original art, phone rendering, interaction, actual room review and release. The [animation release](../../evidence/production/animation-engine/v1/receipt.md#timing) took 17 minutes 33 seconds to APK against an uncorrected 31–68 hours elapsed for a broader project. It deferred full spatial rendering. Using that ratio here would overstate the expected speedup. [Earlier House forecasts](death-house/timing-forecast.md) lack a matching end-to-end room rollout.

**Queue calculation.** W numbers break ties in each owner’s queue. They are relative work windows from approval, with one task per chat at a time. For each endpoint and each row in order, start at the later of the owner’s previous finish and the last blocking finish. Add the row’s active minutes, multiplying only B rows for the corrected scenario. W1–4 can start together. The den joins after the catalog, specification, scene and viewer. The next stretch runs from pilot approval to the last room, house reconciliation and release.

W26–28 are shared by all four owners, with combined effort allocated by their quotas. Each chat proceeds directly to its own next size group. Uncorrected active allowances per space are 1–3 minutes for 38 compact, 3–6 for ten medium and 5–11 for 16 large. Include generation, visual review and minor fixes. Chats 3 and 4 finish their rooms together in this model. Chat 3 then reconciles the register before Chat 1 joins the release. Recheck this after the first representative of each size. If either owner with ten compact spaces encounters unusually difficult outlines, redistribute untouched IDs by expected effort. Group coordination is included in the allowance.

**Reforecast triggers.** Measure encoding at 4.1, evidence quality at 2.1, catalog gaps at 1, actual building and review time at 5.1 and first examples of each size. Preserve original forecasts alongside active and elapsed observations. Recalculate remaining effort if a new transport, extensive manual boundary tracing or bespoke modeling becomes necessary. These risks could move the result beyond the range. No elapsed promise for a blocked room or the phone receipt.

## Tree index

Each row is the status record for the matching detailed section below. Blocking IDs are completion requirements. Existing sources and fixtures are inputs. B and U are the calibration categories above. Estimates in this index and detailed records are uncorrected active minutes. The chat number identifies the assigned lead. The live ledger tracks claims, provisional work and review separately.

| Window | ID | Parent | Depth | Chat | Outcome | Blocking IDs | Class | Minutes | Status |
|---|---|---|---:|---:|---|---|---|---:|---|
| W1 | 1.1 | 1 | 2 | 2 | Index local props and gaps | — | B | 16–29 | complete |
| W2 | 2.1 | 2 | 2 | 3 | Register measured rooms and references | — | B | 18–35 | complete |
| W3 | 3.1 | 3 | 2 | 1 | Calibrate the placement coordinates | — | B | 18–35 | complete |
| W4 | 4.1 | 4 | 2 | 4 | Measure a viable phone image path | — | U | 10–22 | complete |
| W5 | 1.2 | 1 | 2 | 2 | Acquire and clear free model sources | 1.1 | U | 9–24 | complete |
| W6 | 2.2 | 2 | 2 | 3 | Define the indicator file | 2.1, 3.1 | B | 18–35 | complete |
| W7 | 3.2 | 3 | 2 | 1 | Protect traversable space and interactions | 3.1 | B | 24–47 | complete |
| W8 | 4.2 | 4 | 2 | 4 | Render the shell and lighting | 4.1, 3.1 | U | 15–32 | complete |
| W9 | 1.3 | 1 | 2 | 2 | Convert reusable models | 1.2, 3.1 | B | 32–64 | complete |
| W10 | 2.3 | 2 | 2 | 3 | Prepare the agent authoring workflow | 2.2 | B | 17–36 | complete |
| W11 | 3.3 | 3 | 2 | 1 | Choose models and solve placements | 3.2, 2.2, 1.1 | B | 37–76 | complete |
| W12 | 2.4 | 2 | 2 | 3 | Describe supported groups and room styles | 2.2, 1.1 | B | 15–33 | complete |
| W13 | 1.4 | 1 | 2 | 2 | Unify materials and fill distinctive gaps | 1.3 | U | 15–32 | complete |
| W14 | 3.4 | 3 | 2 | 1 | Resolve attachments and lighting anchors | 3.3, 2.4 | B | 25–53 | complete |
| W15 | 4.3 | 4 | 2 | 1 | Deliver bounded views and cache safely | 4.1 | U | 19–39 | complete |
| W16 | 2.5 | 2 | 2 | 3 | Author the Hunting Den from indicators | 2.3, 2.4 | U | 8–18 | complete |
| W17 | 1.5 | 1 | 2 | 2 | Publish a versioned model catalog | 1.4, 2.4 | B | 15–30 | complete |
| W18 | 1 | root | 1 | 2 | Accept the Death House starter library | 1.1, 1.2, 1.3, 1.4, 1.5 | B | 12–20 | complete |
| W19 | 2 | root | 1 | 3 | Accept an independent room specification | 2.1, 2.2, 2.3, 2.4, 2.5 | B | 8–19 | complete |
| W20 | 4.4 | 4 | 2 | 3 | Separate visible space from explored paths | 2, 3.2 | U | 14–33 | complete |
| W21 | 3.5 | 3 | 2 | 1 | Compile scenes and explain rejected layouts | 3.4, 1, 2 | B | 18–38 | complete |
| W22 | 3 | root | 1 | 1 | Rebuild the den from source data | 3.1, 3.2, 3.3, 3.4, 3.5 | B | 14–26 | complete |
| W23 | 4.5 | 4 | 2 | 4 | Connect visible art to phone controls | 3, 4.2, 4.3, 4.4 | U | 13–27 | complete |
| W24 | 4 | root | 1 | 4 | Accept a private playable view | 4.1, 4.2, 4.3, 4.4, 4.5 | U | 5–11 | complete |
| W25 | 5.1 | 5 | 2 | 1 | Review the Hunting Den on the phone layout | 1, 2, 3, 4 | U | 6–13 | complete |
| W26 | 5.2 | 5 | 2 | 3 | Dress compact spaces and junctions | 5.1 | U | 38–114 | in_progress |
| W27 | 5.3 | 5 | 2 | 4 | Dress mid-sized rooms | 5.1 | U | 30–60 | in_progress |
| W28 | 5.4 | 5 | 2 | 2 | Dress large and exceptional rooms | 5.1 | U | 80–176 | in_progress |
| W29 | 5.5 | 5 | 2 | 3 | Reconcile the house and save behavior | 5.2, 5.3, 5.4 | U | 9–19 | planned |
| W30 | 5 | root | 1 | 1 | Accept the complete measured interior set | 5.1, 5.2, 5.3, 5.4, 5.5 | U | 4–8 | planned |
| W31 | root | — | 0 | 1 | Ship the approved room builder and house | 1, 2, 3, 4, 5 | U | 6–12 | planned |

## 1 · Accept the Death House starter library

**Integration** — Chat 2 · W18 · 12–20 active minutes (uncorrected, provisional). Requires 1.1, 1.2, 1.3, 1.4, 1.5. Join 1.1–1.5 as a pinned starter catalog and origin ledger. Resolve the den shopping list and a synthetic out-of-room sample through the same loader.

**Acceptance** — Pass when the den has full required coverage, every selected asset has provenance and physical bounds, alternatives fit the same logical role and a missing item produces a named exception. Save the library digest, model sheet and remaining House gap list.

### 1.1 · Index local props and gaps

- **Specific** — Produce a demand list keyed by object type, size and support. Inventory the eight existing primitives, the den’s custom pieces and repeated needs across the measured House.
- **Measurable** — Compare each cited prop with the local catalog. Every den item and every distinct required House type must have a reusable candidate, a conversion task or a named gap. Save the counts and private crosswalk.
- **Achievable** — Chat 2 using room-art31, earlier furnishing checks and the local den scene. No prerequisites.
- **Relevant** — Gives the library an end point and avoids collecting unused packs.
- **Time-bound** — W1 · 16–29 active minutes (uncorrected, provisional). Start at implementation kickoff.
- **Execution** — Index local silhouettes before searching for gaps. Keep a normal and a small tabletop example for placement.

### 1.2 · Acquire and clear free model sources

- **Specific** — Retrieve only useful free files from the listed original sources during implementation. Supply the catalog owner with a local archive, source URL, version, file digest, license and usage restrictions for each selection.
- **Measurable** — Trace each admitted file to the exact free edition and retained license. Reject an unlicensed or paid-only sample. Record unavailable downloads and their local replacements.
- **Achievable** — Chat 2 using public author repositories and the gap list. Requires 1.1.
- **Relevant** — Keeps acquisition off Joey’s plate and makes future distribution reviewable.
- **Time-bound** — W5 · 9–24 active minutes (uncorrected, provisional). Start after prerequisites clear.
- **Execution** — Prefer CC0, pin the upstream version and retain notices. Skip inaccessible or ambiguous assets. Build a local equivalent for a required gap in 1.4.

### 1.3 · Convert reusable models

- **Specific** — Convert selected static assets into local colored triangles, measured extents, pivot, facing and allowed support surfaces. Start with one format that covers the chosen assets.
- **Measurable** — On a chair, a tall cabinet and a deliberately malformed mesh, require upright floor contact, correct front, bounded dimensions and refusal of invalid geometry. Save dimensions, triangle counts and a before/after contact sheet.
- **Achievable** — Chat 2 using the existing triangle representation, source format metadata and 3.1 transforms. Requires 1.2, 3.1.
- **Relevant** — Lets imported and handmade pieces obey identical placement rules.
- **Time-bound** — W9 · 32–64 active minutes (uncorrected, provisional). Start after prerequisites clear.
- **Execution** — Read units and axes, bake transforms, simplify and sample the palette. Keep large authoring files outside the playable output. If an importer cannot preserve a required silhouette, pass that gap to 1.4.

### 1.4 · Unify materials and fill distinctive gaps

- **Specific** — Create a coherent oak, stone, brass, textile and glass palette. Extract reusable hearth, mounted wolf, antlers and light fixtures from the study. Supply missing distinctive models as separate definitions.
- **Measurable** — Compare near and far views against the approved look. All three wolves must read separately, cabinets must remain identifiable and the mantel must clear the trophy. Capture silhouettes and flag unresolved gaps.
- **Achievable** — Chat 2 using the local study, normalized assets and the existing primitive helpers. Requires 1.3.
- **Relevant** — Retains the quality Joey liked across different source packs.
- **Time-bound** — W13 · 15–32 active minutes (uncorrected, provisional). Start after prerequisites clear.
- **Execution** — Remove absolute room coordinates from the pieces, align their stylistic proportions, add lower-detail variants where needed and inspect one shelf of models.

### 1.5 · Publish a versioned model catalog

- **Specific** — Generate a catalog with stable model IDs, revision, variants, anchor points, allowed rotations, scale bounds, collision hints, optional interaction faces and per-model provenance.
- **Measurable** — Build twice in different file orders. Require identical sorted keys and digests. A changed chair must invalidate dependent scenes only. Record the dependency list and missing-key report.
- **Achievable** — Chat 2 using 1.4 models, 2.4 group definitions and local digest tools. Requires 1.4, 2.4.
- **Relevant** — Supports global replacements without redressing rooms.
- **Time-bound** — W17 · 15–30 active minutes (uncorrected, provisional). Start after prerequisites clear.
- **Execution** — Compile metadata alongside triangles. Exercise a catalog upgrade in an isolated copy. Keep saved gameplay identity independent of model IDs.

## 2 · Accept an independent room specification

**Integration** — Chat 3 · W19 · 8–19 active minutes (uncorrected, provisional). Requires 2.1, 2.2, 2.3, 2.4, 2.5. Join the room register, schema, guide, reusable arrangements and den file. Hand them to the solver owner without a pre-positioned scene.

**Acceptance** — Pass when a second reader can validate the file, expand it and account for every marker without consulting the prototype source. Save the schema revision, expansion digest and resolved exceptions.

### 2.1 · Register measured rooms and references

- **Specific** — Build a private register joining the source illustrations, descriptions, measured centers, reviewed boundaries, doorway contacts, existing actions and known adaptations for each location.
- **Measurable** — Join by stable place ID and require the measured, named and excluded totals to match the register. Identify every location supported by centers alone. Save counts and private evidence pointers.
- **Achievable** — Chat 3 using the full geometry register, local source art and the existing traversal index. No prerequisites.
- **Relevant** — Stops a single sampled center from becoming a fictional tiny room.
- **Time-bound** — W2 · 18–35 active minutes (uncorrected, provisional). Start at implementation kickoff.
- **Execution** — Trace the den first. Compare each source frame against registration. Distinguish surveyed geometry, illustrative choices and unresolved layout conflicts.

### 2.2 · Define the indicator file

- **Specific** — Specify the versioned indicator data and validator. Include room ID, object ID, category, region, facing, support, clearance, source reference, certainty, existing action reference if any and visibility policy.
- **Measurable** — Accept the sofa, cabinet and supported candle examples. Reject unknown IDs, ambiguous units, arbitrary meshes, unsupported actions, duplicates and out-of-bounds regions. Save a valid example and error list.
- **Achievable** — Chat 3 using the coordinate contract and the measured reference register. Requires 2.1, 3.1.
- **Relevant** — Separates an agent’s description from exact placement.
- **Time-bound** — W6 · 18–35 active minutes (uncorrected, provisional). Start after prerequisites clear.
- **Execution** — Keep the format independent of file names. Define required and optional fields, reject extra keys and supply shared fixtures to Chats 1 and 2.

### 2.3 · Prepare the agent authoring workflow

- **Specific** — Write an authoring guide and repeatable agent prompt that converts local evidence into candidate indicators plus a review overlay. Include provenance and a conflict queue.
- **Measurable** — Give an author a clear reference and an ambiguous one. Require every mandatory item to be accounted for, every guess to be labeled and a disagreement to appear in the queue. Capture the annotated examples.
- **Achievable** — Chat 3 using available local maps, room text and the indicator validator. Requires 2.2.
- **Relevant** — Lets multiple authors work independently and review only ambiguous calls.
- **Time-bound** — W10 · 17–36 active minutes (uncorrected, provisional). Start after prerequisites clear.
- **Execution** — Read the calibrated map and selected adaptation together. Label broad regions. Refer uncertain scenic choices for review. Never upload private material for a test.

### 2.4 · Describe supported groups and room styles

- **Specific** — Define reusable arrangements such as a table with chairs, a fireplace group and a supported tabletop set. Define House-specific finish, wear, clutter and light presets.
- **Measurable** — Expand two uses of a group with distinct stable child IDs. An explicit empty table must stay empty. Save the expansion and show that decoration cannot create loot or an interaction.
- **Achievable** — Chat 3 using the local type list and indicator schema. Requires 2.2, 1.1.
- **Relevant** — Reduces repeated authoring and keeps rooms visually consistent.
- **Time-bound** — W12 · 15–33 active minutes (uncorrected, provisional). Start after prerequisites clear.
- **Execution** — Declare relations rather than exact transforms. Apply explicit room instructions before defaults. Make optional clutter removable without losing required pieces.

### 2.5 · Author the Hunting Den from indicators

- **Specific** — Author the den from the registered sources using indicators alone. Give the compiler a reviewed room file, an overhead overlay and a list of intentional artistic choices.
- **Measurable** — Account for three mounted wolves, both cabinets, hearth, trophy, seating, table, lights, rug and the Main hall passage. No furniture location may rely on executing the study script. Save the overlay and source decisions privately.
- **Achievable** — Chat 3 using the 16-cell den layout, approved image and group templates. Requires 2.3, 2.4.
- **Relevant** — Makes the pilot an honest demonstration of the proposed workflow.
- **Time-bound** — W16 · 8–18 active minutes (uncorrected, provisional). Start after prerequisites clear.
- **Execution** — Check the plan against the description, preserve the two distinct cabinet actions, and explicitly resolve their placement before approval.

## 3 · Rebuild the den from source data

**Integration** — Chat 1 · W22 · 14–26 active minutes (uncorrected, provisional). Requires 3.1, 3.2, 3.3, 3.4, 3.5. Build the den from a clean directory using the catalog, reviewed indicators, transforms and protected paths. Reuse the previous geometry evidence where unchanged.

**Acceptance** — Pass when every required prop has a valid support and an explainable placement, no gameplay coordinate changes, and the same input yields the same scene without per-room drawing code. Record the build manifest and clearance overlay.

### 3.1 · Calibrate the placement coordinates

- **Specific** — Define coordinate conversion, floor heights, axes, wall normals, front faces, sub-square precision and tolerances for each source grid. Publish synthetic fixtures.
- **Measurable** — Round-trip corners, a threshold and an offset tabletop across all six grids. Require exact cell identity and error no greater than half a placement unit. Record maxima and one rejected mirrored input.
- **Achievable** — Chat 1 using room-survey, current calibrated geometry and the provisional common contract. No prerequisites.
- **Relevant** — Prevents axis reversals, drift and oversized furniture.
- **Time-bound** — W3 · 18–35 active minutes (uncorrected, provisional). Start at implementation kickoff.
- **Execution** — Choose one fixed unit, test the conversion at room boundaries and pin the transforms for Chats 2–4.

### 3.2 · Protect traversable space and interactions

- **Specific** — Create an immutable mask of walkable paths, occupied squares, door sweeps, stairs, interactions and permitted approach sides, independently of proposed scenery.
- **Measurable** — Overlay on the existing route register. Proposed blocking pieces must fail at an entrance, an interaction face and a return landing. Existing narrow-arrival restrictions must stay intact. Save the route comparison.
- **Achievable** — Chat 1 using the original crossing reader and access receipts. Requires 3.1.
- **Relevant** — Keeps scenery from silently changing movement or making a required action look unreachable.
- **Time-bound** — W7 · 24–47 active minutes (uncorrected, provisional). Start after prerequisites clear.
- **Execution** — Reserve mandatory clearances first. Distinguish visual extents from gameplay solids. Return a review issue on conflict.

### 3.3 · Choose models and solve placements

- **Specific** — Implement deterministic model choice, rotation, translation and fit inside allowed regions. Prefer declared anchors, intended use, style and natural scale, with a stable final tie break.
- **Measurable** — A sofa in a two-by-three-square region must fit without stretching to fill it. Two competing cabinets must resolve identically on reordering. An impossible required placement must stop the build with its ID. Save transforms and reasons.
- **Achievable** — Chat 1 using the fixture catalog from 1.1, region validator and protected-space mask. Requires 3.2, 2.2, 1.1.
- **Relevant** — Delivers the core automatic placement behavior.
- **Time-bound** — W11 · 37–76 active minutes (uncorrected, provisional). Start after prerequisites clear.
- **Execution** — Enumerate feasible fits, place constrained pieces first, resolve ties by ID and retry alternatives within a bounded search. Keep the best feasible plan or report what prevents it.

### 3.4 · Resolve attachments and lighting anchors

- **Specific** — Place supported props and lights in parent order, including wall-mounted trophies, candles on a table, ceiling fixtures and rugs under seating. Return a stable assembly tree.
- **Measurable** — Move a table and require its candles to follow. Reject circular support, floating objects and protruding solids while allowing intended rug overlap. Save support heights and conflict IDs.
- **Achievable** — Chat 1 using the group definitions and fit solver. Requires 3.3, 2.4.
- **Relevant** — Adds believable relationships without requiring hand-authored world positions.
- **Time-bound** — W14 · 25–53 active minutes (uncorrected, provisional). Start after prerequisites clear.
- **Execution** — Sort by support dependency, fit children to real surfaces, reserve headroom and remove optional clutter only with an explicit reason.

### 3.5 · Compile scenes and explain rejected layouts

- **Specific** — Expose a desktop build command producing the private scene, reusable static geometry, visible-object anchors, source hashes, a coverage report and diagnostic overlays.
- **Measurable** — Two builds with frozen inputs must match. Changing only one indicator must rebuild only the affected room and preserve IDs of unrelated pieces. Save digests, failed placements and rebuild counts.
- **Achievable** — Chat 1 using the placement code, released starter catalog and approved data file. Requires 3.4, 1, 2.
- **Relevant** — Makes later revisions fast and debuggable.
- **Time-bound** — W21 · 18–38 active minutes (uncorrected, provisional). Start after prerequisites clear.
- **Execution** — Validate inputs, solve, assemble, write to a new staging directory and compare before promoting. Keep the last good output on failure.

## 4 · Accept a private playable view

**Integration** — Chat 4 · W24 · 5–11 active minutes (uncorrected, provisional). Requires 4.1, 4.2, 4.3, 4.4, 4.5. Join the shell, solved placements, current observer projection, transport and phone controls through the actual House reader using an isolated save. Compare entry with a legitimately revealed room.

**Acceptance** — Pass when both widths and angles show the correct authorized room, with no canvas substitution, missing frame, secret, drift or stale tap. Save four private captures per visibility state, serialized sizes and a redacted result for the pilot.

### 4.1 · Measure a viable phone image path

- **Specific** — Establish whether the den can fit the existing two-view frame on a phone. Produce a small sample and a size report before rollout.
- **Measurable** — Measure both camera images together with points, portals and the enclosing envelopes at both widths. Record exact serialized byte counts, render and decode times and a legibility comparison for the original and candidate. Select a feasible path or document the failing bound.
- **Achievable** — Chat 4 using the existing den scene as a private stress sample and the current frame serializer. No prerequisites.
- **Relevant** — Finds an oversized image before it silently disappears in the app.
- **Time-bound** — W4 · 10–22 active minutes (uncorrected, provisional). Start at implementation kickoff.
- **Execution** — Use the study only for sizing. Try native resolution, palette reduction and less texture noise. If they fail, propose a bounded transport for 4.3. Remeasure actual output at 4.

### 4.2 · Render the shell and lighting

- **Specific** — Build the shared floor, trim, cutaway walls, openings, light falloff, shadows and camera fit using registered boundaries and approved surfaces.
- **Measurable** — Compare a den shell and a narrow junction at both angles. Require visible floor edges, readable passage, no ceiling obstruction, correct contact shadows and a fixed projection through a same-floor walk. Save paired captures.
- **Achievable** — Chat 4 using the preview rasterizer, palette sample, calibrated axes and 4.1 budget. Requires 4.1, 3.1.
- **Relevant** — Recreates the study’s depth, room scale and atmosphere in a reusable renderer.
- **Time-bound** — W8 · 15–32 active minutes (uncorrected, provisional). Start after prerequisites clear.
- **Execution** — Use a stable public framing region, cut away near walls and derive shading only from approved pieces. Keep the near wall readable with a low sill. Provide a render function for 4.5.

### 4.3 · Deliver bounded views and cache safely

- **Specific** — Deliver filtered room views and their anchors to the current session reader within hard limits. Define cache identity, invalidation and recovery.
- **Measurable** — Use the 4.1 sample and an oversized fixture. Require successful delivery of the intended sample in both directions of rotation. An oversize, stale or interrupted request must recover without a stale image, extra action or broken text. Record payload sizes and a compatibility result.
- **Achievable** — Chat 1 using the current desktop session and House frame interfaces with a synthetic visibility filter. Requires 4.1.
- **Relevant** — Prevents transport failures from erasing the room or exposing another character’s view.
- **Time-bound** — W15 · 19–39 active minutes (uncorrected, provisional). Start after prerequisites clear.
- **Execution** — Keep the inline frame when possible. Use only observer-scoped ephemeral cache entries keyed by approved visible state, view, width, scene revision and session. Clear on switch, revoke or rollback. For a new protocol, agree bounds and version with Chat 4 before implementing either end.

### 4.4 · Separate visible space from explored paths

- **Specific** — Add a read-only desktop projection of presently visible scenery, geometry and existing action anchors for one actor. Preserve separate exploration history and movement authority.
- **Measurable** — Compare two actors, before/after discovery, a dark or occluded area and a resumed save. A hidden change must leave public image inputs, framing, identifiers, tap regions and shadows identical. Record the comparison and unchanged movement and history.
- **Achievable** — Chat 3 using the observation reader, approved room file and protected routes. Requires 2, 3.2.
- **Relevant** — Allows a player to see a furnished room on arrival without revealing secrets or making the whole map explored.
- **Time-bound** — W20 · 14–33 active minutes (uncorrected, provisional). Start after prerequisites clear.
- **Execution** — Ask the existing rules reader for witnessed state. Allow visible surfaces beyond footsteps only with a justified sight rule. Filter before layout projection, rendering and cache lookup. If sight is undecidable, hold that view and identify the missing rule.

### 4.5 · Connect visible art to phone controls

- **Specific** — Mount the approved rendered frame in RoomView. Project markers, labels, objects and existing movement targets through the same camera. Keep the minimap and actor overlay aligned.
- **Measurable** — Exercise direct tap and label on both cabinets and the passage, ambiguous overlaps, disabled objects, rotation, manual approach, reverse crossing, Stop, Back and resume. Require one authorized action per choice and stable scenery while walking. Capture both widths and action IDs with synthetic data.
- **Achievable** — Chat 4 using the compiled scene, 4.2 renderer, session adapter, filtered anchors and current phone UI. Requires 3, 4.2, 4.3, 4.4.
- **Relevant** — Turns the render into a usable room at phone scale.
- **Time-bound** — W23 · 13–27 active minutes (uncorrected, provisional). Start after prerequisites clear.
- **Execution** — Keep choices reachable by text. Use a single dispatch path. Resolve ambiguity with the matching label or explicit selector. Decorative pieces never capture a tap. Preserve current zoom, map, gesture and accessibility behavior where supported.

## 5 · Accept the complete measured interior set

**Integration** — Chat 1 · W30 · 4–8 active minutes (uncorrected, provisional). Requires 5.1, 5.2, 5.3, 5.4, 5.5. Merge pilot and cohort receipts with 5.5. Count compiled, visually accepted, gameplay-checked, held and fallback-only spaces separately. Produce a versioned private scene set and a public summary.

**Acceptance** — Pass when 65 distinct measured spaces have accepted generated views and functioning controls, the named threshold remains supported by its existing presentation and the excluded index stays absent. No required scene is held or fallback-only. Record the manifest digest, review totals and remaining out-of-scope limits.

### 5.1 · Review the Hunting Den on the phone layout

- **Specific** — Decide whether the generated Hunting Den is ready to serve as the visual and interaction reference for other rooms.
- **Measurable** — Compare the four fully visible samples from 4 with the approved study at phone scale. Require three distinct wolves, two distinguishable usable cabinets, a readable hearth, depth, floor detail, visible actor and a clear return. Record each result and any approved artistic departure.
- **Achievable** — Chat 1 using branch receipts 1–4, private study, joined reader and clean phone-sized harness. Requires 1, 2, 3, 4.
- **Relevant** — Avoids multiplying a poor result across 64 more spaces.
- **Time-bound** — W25 · 6–13 active minutes (uncorrected, provisional). Start after prerequisites clear.
- **Execution** — Review arrival and revealed views side by side. Reuse branch captures. Reject a fallback, staged canvas or den-only renderer. Repair the owning branch before unlocking 5.2–5.4. Freeze the accepted revision.

### 5.2 · Dress compact spaces and junctions

- **Specific** — Generate and review the 38 compact spaces, including 15 one-center records and 23 with two to five centers. Produce reviewed data, a scene and a coverage row for each.
- **Measurable** — For each ID require a confirmed boundary or scoped passage treatment, correct openings, a legible actor and no blocked travel. Save a private contact sheet, individual decisions and unresolved IDs. A single center cannot establish four walls.
- **Achievable** — Chat 3 leads all four authors using the register, approved pilot and four disjoint author lists. Requires 5.1.
- **Relevant** — Makes small spaces distinct without overcrowding or inventing floor area.
- **Time-bound** — W26 · 38–114 combined active minutes (uncorrected, provisional). Start after prerequisites clear.
- **Execution** — Inspect a one-center example first. Prefer wall detail and room-specific materials where appropriate. Compile each batch and inspect both angles. Escalate unsupported outlines to 2.1.

### 5.3 · Dress mid-sized rooms

- **Specific** — Generate and review the ten spaces with six to ten sampled centers. Include their sourced arrangements, local character and existing interaction bindings.
- **Measurable** — Every required item must fit with a supported base, an authorized approach where applicable and no collision with a protected path. Save ten review decisions, exception IDs and paired views.
- **Achievable** — Chat 4 leads all four authors using the approved pilot, group templates and assigned room references. Requires 5.1.
- **Relevant** — Exercises repeated arrangements in mixed-use rooms.
- **Time-bound** — W27 · 30–60 combined active minutes (uncorrected, provisional). Start after prerequisites clear.
- **Execution** — Use a representative furnished space first. Expand assemblies, fit light sources and check silhouette at the smaller width. Correct indicators or reusable definitions at their source.

### 5.4 · Dress large and exceptional rooms

- **Specific** — Generate and review the remaining 16 large spaces with at least eleven centers. Include unusual silhouettes, multi-part features and changes in disclosed scenery.
- **Measurable** — Require 16 distinct approved records and legible focal features at both widths and angles. Verify the busiest frame against byte limits and a changed object against the same room after resume. Save private comparisons and exceptions.
- **Achievable** — Chat 2 leads all four authors using the accepted pilot, model catalog, assigned large-room references and scene compiler. Requires 5.1.
- **Relevant** — Proves the system scales beyond the example without per-room rendering code.
- **Time-bound** — W28 · 80–176 combined active minutes (uncorrected, provisional). Start after prerequisites clear.
- **Execution** — Start with a dense room. Where necessary add a reusable model through 1.4–1.5, then rebuild affected scenes. Use partial views only when required by the observer. Route unsupported rooms to a named hold.

### 5.5 · Reconcile the house and save behavior

- **Specific** — Reconcile the 65 measured scenes with the complete visit register, the named threshold, excluded index, crossings, knowledge changes and save continuity.
- **Measurable** — Compare all 144 direction records and existing journey evidence against the unchanged reader. Check a changed interaction, a return and an old save on a disposable copy. Require no new passage, grant or save field dependency. Record counts and deviations.
- **Achievable** — Chat 3 using cohort manifests, full geometry and replay receipts, staged pre-upgrade snapshots. Requires 5.2, 5.3, 5.4.
- **Relevant** — Keeps visual completeness separate from playable correctness.
- **Time-bound** — W29 · 9–19 active minutes (uncorrected, provisional). Start after prerequisites clear.
- **Execution** — Join by place ID. Check for gaps and duplicates. Use existing journey results for untouched routes. Rerun only affected paths, including cache invalidation after a reveal or rollback.

## root · Ship the approved room builder and house

**Integration** — Chat 1 · W31 · 6–12 active minutes (uncorrected, provisional). Requires 1, 2, 3, 4, 5. Join 1–5 in a clean staging directory. Rebuild a changed example from indicators, document the author workflow, verify a compatible desktop and Android pair, and follow the release procedure below for a finished playable update.

**Acceptance** — Pass when the workflow is reproducible, the current room and save survive the upgrade, all five branch receipts refer to matching inputs and release checks pass. Record versions, compatibility, signed release receipt, current transfer state and rollback procedure. Keep phone installation evidence separate from publication.

## Verification, delivery and continuation

**Revision 1 planning check · December 15, 2026** — A read-only plan check matched the enumerated 5 × 2 shape, all 25 ordered SMART specifications, six integrations with their child requirements, 31 unique windows, four independent starts and an acyclic dependency order. It checked the example JSON and local links. A separate calculation from the saved rows reproduced both forecast ranges and the 16-room allocations after correcting the pilot’s combined active total. These checks cover the document only.

**Evidence locations.** Keep local source files, restricted room references, author overlays, private manifests, scene builds, per-actor captures and experimental saves under `private/room-builder/v1/<ID>/`. Do not package them. Put reusable source in the modules above. Put only redacted results, synthetic examples, measurements and input digests in `evidence/production/room-builder/v1/<ID>/`. Each row’s output follows its Specific or Integration field. Each Measurable or Acceptance field specifies the required receipt. Promote builds atomically and retain the last compatible scene set and reader for rollback.

**Minimum verification.** First use [earlier room checks](../../evidence/production/death-house/surface-ui.md) and [replay evidence](../../evidence/production/death-house/world43-replay.md) for unchanged behavior. Keep new checks offline with disposable characters and save copies. For changed surfaces or joins use [surface](../../tests/house-room-surface43.cjs) and [live reader](../../tests/house-room-live43.cjs) checks. For changed privacy, controls and travel select relevant cases from [personal views](../../tests/house-map-private43.cjs), [controls](../../tests/house-map-controls.cjs), [projection](../../tests/house-projections43.cjs), [transfers](../../tests/house-map-transfers43.cjs) and [restores](../../tests/house-map-outcomes43.cjs). Follow [interaction checks](../interaction-consistency.md), including `node tests/square-steady-ui.cjs` and `node tests/interior-controls.cjs` for affected shared controls. One automated review of the generated catalog and room manifests plus visual sheets for both views. Repeat only changed scenes and impacted comparisons. No provider calls, campaign uploads or requests for routine phone retesting.

**Release boundary.** The 5.1 preview is an internal integration fixture by default. For each finished playable Android test update follow [AGENTS.md](../../AGENTS.md). Check the current receipt first. Increment both Android version fields, preserve package, signing identity, local storage, enrollment, desktop journal, previous reader and save recovery. Run focused checks on the matching pair, then `bash android/release.sh` once over ZeroTier. Read `python3 -B android/publish.py --status`. Report PUBLISHED as waiting, VERIFIED as matching staged bytes, INSTALLED as matching installed bytes. Report a block explicitly. Never resend to check. Never count an emulator fixture as delivery.

**Status rules.** Use planned, ready, in_progress, blocked, awaiting_verification and complete. Start each task when the project is authorized, the owner is free and prerequisites are complete. A parent requires all five child receipts and its own acceptance. An outstanding hold prevents acceptance of that work. Save output paths, checks, results, timing, remaining blocker, resolution condition and next action against each ID. If a shared input changes, reopen dependent work and preserve valid evidence. Reconcile the latest artifacts before resuming.

**Asset review · December 15, 2026.** [1.2 source acquisition](../../evidence/production/room-builder/v1/1.2/receipt.md) passed at head 3. The two public KayKit editions supply eleven meshes. All 26 archived files match the pinned byte counts, SHA-256 hashes and Git blob IDs. Both original license notices are retained locally. The medium cabinet is a source for the proposed taller variant. Its proportions, orientation and support surfaces still require conversion review.

**Conversion and schema review · December 15, 2026.** Accepted [1.3 head 4](../../evidence/production/room-builder/v1/1.3/receipt.md). The [source and fitted models](../../evidence/production/room-builder/v1/1.3/contact.png) cover 11 generic models and 4,361 triangles. The tall storage variant has one base, four drawer sections and one crown. It does not replace either den cabinet. Accepted [2.2 head 5](../../evidence/production/room-builder/v1/2.2/receipt.md) with five valid example markers, stable ordering and 33 refusal cases. Use the schema with the reviewed context. It does not confer gameplay permissions.

**Shell review · December 15, 2026.** [4.2 head 5](../../evidence/production/room-builder/v1/4.2/receipt.md) accepted at both widths and angles. The largest sample frame was 82,109 bytes. Supply authorized faces and their palette at integration. The furnishing and phone controls still need their joined check.

**Groups · December 15, 2026.** [2.4 head 4](../../evidence/production/room-builder/v1/2.4/receipt.md) supplies style definitions, parent relations and owner-bound lights. Eight generated parts preserve two action bindings. Fit remains a placement check.

**Delivery · December 15, 2026.** [4.3 head 4](../../evidence/production/room-builder/v1/4.3/receipt.md) bounds the paired views and reconstructs controls on each call. Synthetic isolation, interruption and size checks passed. Check real wrapper sizes in 4.

**Clearance · December 15, 2026.** [3.2 head 3](../../evidence/production/room-builder/v1/3.2/receipt.md) protects all registered walk segments and both sides of known crossings. Occupancy and narrow grouped arrivals still use the original reader. Placement must reserve each fitted interaction face.

**Author workflow · December 15, 2026.** [2.3 head 4](../../evidence/production/room-builder/v1/2.3/receipt.md) separates sources from candidate indicators. The clear example accounted for all requirements. The ambiguous example was held with three findings.

**Model finish · December 15, 2026.** [1.4 head 4](../../evidence/production/room-builder/v1/1.4/receipt.md) passed the three paired sheets and 37 variant bounds. The shallow cabinet and hearth preserve a four-unit depth along walk lines. Physical fit remains under 3.

**Placement · December 15, 2026.** [3.3 head 7](../../evidence/production/room-builder/v1/3.3/receipt.md) passed after correcting the approach check at an inside corner. Cabinet positions remain identical after reversing both input lists.

**Catalog · December 15, 2026.** [1.5 head 8](../../evidence/production/room-builder/v1/1.5/receipt.md) preserves the 37-model revision and accepts half-unit XY pivots for odd-width footprints. The direct cabinet case now agrees with 3.3.

**Pilot indicators · December 15, 2026.** [2.5 head 4](../../evidence/production/room-builder/v1/2.5/receipt.md) covers 22 roles and 28 markers including 13 required pieces. No unreviewed positions or new interactions.

**Attachments · December 15, 2026.** [3.4 head 7](../../evidence/production/room-builder/v1/3.4/receipt.md) seats fixtures against the physical wall and ceiling. The compiler applies offsets to mesh vertices once. Owner-bound light positions already include them.

**Authoring join · December 15, 2026.** [2 head 3](../../evidence/production/room-builder/v1/2/receipt.md) independently reconstructed all 28 markers, the two bindings and return. Eligible for placement and visibility.

**Starter library · December 15, 2026.** [1 head 4](../../evidence/production/room-builder/v1/1/receipt.md) covers all requested pilot roles with provenance. Other areas still have 76 open design categories. Keep 5.4 behind the pilot gate.

**Current sight · December 15, 2026.** [4.4 head 5](../../evidence/production/room-builder/v1/4.4/receipt.md) isolates current offers and witnessed artwork. A hidden-only change produced identical image and tap data. Other room shapes remain out of scope for this pilot.

**Compiler · December 15, 2026.** [3.5 head 5](../../evidence/production/room-builder/v1/3.5/receipt.md) joins the [dense solver fix](../../evidence/production/room-builder/v1/dense-fit/receipt.md) to the pinned asset and authoring records. 24 pieces fit with no required omissions. Only the edited room rebuilt.

**Placement accepted · December 15, 2026.** [3 head 3](../../evidence/production/room-builder/v1/3/receipt.md) clean-built an identical pilot. All 13 required props, two bindings and three distinct mounts are present. Four optional game chairs have no clear approach. Review the wall bearing at phone scale before promoting any view.

**Phone controls · December 15, 2026.** [4.5 head 7](../../evidence/production/room-builder/v1/4.5/receipt.md) corrects the bearing, reduces lamp overlap and projects only authorized targets into both cameras. The two-width phone control check passed. Use the same four authentic session envelopes for the final presentation join.

**Presentation join · December 15, 2026.** [4 head 4](../../evidence/production/room-builder/v1/4/receipt.md) joins the two authorized House observations with the real campaign UI. Both angles at both widths preserve the actor and return. Reuse these eight captures in 5.1.

**Pilot decision · December 15, 2026.** [5.1 head 3](../../evidence/production/room-builder/v1/5.1/receipt.md) passed independent review. Reuse the frozen revision for comparisons. Work on the 38 small, ten medium and 16 large spaces can now proceed in parallel. Preserve the scope of earlier proofs. The phone layout preview alone does not authorize a release.

**First authoring pass · December 15, 2026.** All 64 post-pilot IDs have individual decisions in the four assigned private directories. The retained index and scene digests show 46 compilations, including 20 geometry studies without placed objects. The remaining 18 have no usable build. All 64 keep open conditions. These counts exclude the approved reference room.

| Group | Decisions | With objects | Shell only | No build | Isolated app layouts |
|---|---:|---:|---:|---:|---:|
| 5.2 compact | 38 | 13 | 16 | 9 | 1 |
| 5.3 medium | 10 | 7 | 2 | 1 | 2 |
| 5.4 large | 16 | 6 | 2 | 8 | 2 |

Use `private/room-builder/v1/5.1/author-status.json` as the current inventory. Refresh using the adjacent `rollup.cjs` after changed decisions. Earlier author summaries reflect earlier builds. The five layouts have paired actual app captures from isolated session replies. Two rooms have 320 and 390 evidence, three have 320 only. The [corner view](../../evidence/production/room-builder/v1/corner-view/receipt.md) kept the two adjacent feature walls in both angles in the larger rooms. Their three available actions still matched, their markers remained separate and all four replies fit. The earlier views remain alongside them. No saved game or installation was used.

**Shared changes accepted.** Use the same optional library for marker types and [compilation](../../evidence/production/room-builder/v1/stock-build/receipt.md). The 37 base designs remain separately selectable. [Starter](../../evidence/production/room-builder/v1/stock/receipt.md), [additional](../../evidence/production/room-builder/v1/stock2/receipt.md), [compact](../../evidence/production/room-builder/v1/compact-stock/receipt.md) and [accessories](../../evidence/production/room-builder/v1/accessories/receipt.md) libraries provide 74, 81, 87 and 93 models respectively. Preserve the selected version per room. [Wall art](../../evidence/production/room-builder/v1/wall-seating/receipt.md) seats below the trim. [Freestanding bindings](../../evidence/production/room-builder/v1/free-binding/receipt.md) and [supported actions](../../evidence/production/room-builder/v1/support-edge/receipt.md) retain real approach checks. The two affected private scenes now fit all seven and eleven requested pieces. Dressing, state and control reviews remain open.

Use a separately approved [observer projection](../../evidence/production/room-builder/v1/batch-view/receipt.md) with the [finish and bearing](../../evidence/production/room-builder/v1/sight-materials/receipt.md) supported by the source. [Masonry](../../evidence/production/room-builder/v1/batch-shell/receipt.md), [earth](../../evidence/production/room-builder/v1/earth/receipt.md), [camera clearance](../../evidence/production/room-builder/v1/room-camera/receipt.md) and [action targets](../../evidence/production/room-builder/v1/batch-hits/receipt.md) are separate from room approval. A missing or rejected view must keep the existing reader fallback.

**Current handoff.** Preserve the four 16-room allocations. Reuse the private evidence and reopen only affected decisions. Chat 3 leads partial sight, compact traces and stair boundaries for 5.2. Chat 4 leads the medium join and camera treatment of open sides and opposite walls for 5.3. Chat 2 leads remaining stock and the 5.4 join, including dense views and changed-object restore. Chat 1 owns compiler integration, reader evidence and review coordination. Prioritize partial sight, distinct actions on the same object, conditional contents, partitions, steps and exterior edges. Defer 5.5 and release until all three groups meet their individual acceptance conditions.
