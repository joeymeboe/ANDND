# Mapmaking Engine · Brain Tree XX

[Production plans](README.md) · [Existing Room Builder](room-builder.md) · [Project log](../../PROJECT_LOG.md) · [Handoff guide](../../tools/handoffs/README.md)

**Revision 1 · December 15, 2026 · Implementation.** All four chats started their assigned branches. Use the 16 leaf tasks and five integrations below with their ledger verdicts. The original forecasts are retained for comparison.

## What success looks like

An agent supplies the room's purpose, important objects, approximate regions, relationships and any exceptional source constraints once. A local program converts the map, generates ordinary furniture, solves the layout, calculates what the player can see, ranks phone views, fixes routine problems and returns only unresolved decisions. The desktop may spend more CPU, memory and disk on these jobs. **The primary measure is agent work per usable room.** Hold visual quality and fidelity to the source constant. Use no live API calls. There is no specified compute quota or deadline.

Use the existing [register](../../evidence/production/room-builder/v1/2.1/receipt.md), [catalog and fittings](../../evidence/production/room-builder/v1/accessories/receipt.md), [pilot](../../evidence/production/room-builder/v1/5.1/receipt.md), [solver](../../campaign/room-build/placement/solver/index.cjs), [compiler](../../campaign/room-build/compiler/index.cjs), [visibility decisions](../../campaign/room-build/visibility/index.cjs), [shell renderer](../../campaign/room-build/render/shell/index.cjs) and [controls](../../campaign/room-build/controls/index.cjs). Preserve their verified paths. Source material and real sessions remain local. The original Room Builder IDs and approvals remain intact. The accepted pilot plus the other 64 author records are inputs. This project feeds Room Builder 5.2–5.5, which retain responsibility for playable acceptance, compatibility and release.

**Baseline.** The first 65 interiors include the accepted Hunting Den, 26 additional builds with objects, 20 shell studies and 18 without builds. The starting floor register had just 15 independently traced footprints. Of the 46 later builds, the saved inputs contain 94 object markers but only one furnishing group. These are inventory counts. Historical agent time and per-room token counts were not metered. Record the current digests before comparison. Read `private/room-builder/v1/5.1/cohorts.md`, `allocations.json` and `author-status.json` in that directory when a real case is needed.

## Work split

| Owner | Deliverable | Start with | Earlier proposals covered |
|---|---|---|---|
| Chat 1 | One command, state, fitting, repair, cache, final integration | 1.1, adapting both input forms | 2, 7, 10, 12 |
| Chat 2 | Procedural furniture, fittings, reusable arrangements | 2.1, cabinet with adjustable size and fixed joints | 3, 4 and size ranges for 2 |
| Chat 3 | Map tracing, contacts, structure measurements and partial sight | 3.1, known room edges and the two corrected bedroom bays | 1, 5 and geometry for 8 |
| Chat 4 | Materials, architectural rendering, camera selection and automatic inspection | 4.1, dark room with spent fixtures | 6, 8, 9, 11 |

Each owner submits the technical result for independent review. Only Chat 1 edits this schedule, reconciles queue state and assembles the root. When work begins, hand off an exception once with the affected ID, input digest, expected result, observed result, smallest example and file location. Keep independent work moving. Avoid repeated chat updates and polling. Reuse accepted evidence when inputs are unchanged.

## Common interface for all four starts

This v1 description is the shared reference now. Branches can develop against small local fixtures immediately. Dependencies in the tree refer to completed work. No branch needs a different branch's implementation until the root. A branch integration reads its four verified children. Chat 1 owns schema changes and compatibility, and coordinates a migration if a contract changes.

- Put new code under `campaign/mapmaking/`. Each row names an exclusive path relative to that directory. Directories export `index.cjs`. Unit evidence goes in `evidence/production/mapmaking/v1/<ID>/receipt.md` with public synthetic cases only. Use `private/mapmaking/v1/<ID>/` for actual images, documents, candidate builds, command output and exceptions. Compare against earlier rooms read-only. No shared writes to existing services, campaign state, Android, player saves or the accepted room set.
- Use versioned plain data. Every module returns `{version:1, value, findings:[]}`. A finding carries `code, owner, severity, subject, cause, suggestedChange, evidenceRef` locally. Severity is `repair`, `review` or `hold`. Holds block the affected candidate. Consumers must refuse unknown versions, unsafe references and invalid states. In-process modules are trusted desktop code. Input files cannot select executable paths.
- **Input and state.** Chat 1 exposes `normalize(input, references)` and `observe(intent, observation)`. An intent carries `room, sourceRevision, environment, objects, groups, overrides`. Objects carry stable IDs, roles, bounded regions, allowed support, required status and references to action keys. Retain the independent source inventory and the original marker contract. The current observer supplies exact choices. Hidden or removed parts cannot affect visible geometry, lighting, framing, markers, identifiers or response size.
- **Stock.** Chat 2 exposes `expand(intent, policy)` returning `markers, requirements, variants, components`. Its trusted `open(options)` extends the [existing loader](../../campaign/room-build/assets/accessories/index.cjs) with allowed dimensions, model revisions, attachment points and separate visual states. Chat 1 selects amongst candidates. Fixed unique art stays fixed. A size declaration defines permitted range, step, constraints and preferred dimensions. Support for a role comes from the source. Artistic defaults add only permitted optional dressing.
- **Space.** Chat 3 exposes `survey(plan, register, overrides)` returning `outline, contacts, sections, visibility`, and `visible(survey, observation)` returning the currently authorized portion. Use the established [coordinate module](../../campaign/room-build/placement/coordinates.cjs). One square is ten half-foot units. Rectangles are [left, top, width, depth], Z increases upward and XY uses the calibrated floor orientation. Section fields are `id, kind, points, baseZ, topZ, material, openingRef, evidenceRef` with ordered local vertices. Missing measurements carry a hold. A picture, occupancy mask or visible landing grants no passage.
- **Appearance.** Chat 4 exposes `style(environment, overrides)`, `renderPair(visibleScene, style, width)` and `inspect(pair, targets, limits)`. A result names both views, scores, sizes, defects and affected marker IDs. Accept only an authorized slice. Preserve original indices and stable scale. Keep the existing 320 and 390 × 276 views. Use `transport: 'zerotier'` on a desktop projection for [ZeroTier sizing](../../campaign/reply-limits.cjs). Unspecified projections retain legacy file budgets. Unrenderable cases keep the current fallback and earn no visual credit.
- **Coordination.** Chat 1 connects these providers to `buildBatch(inputs, providers, options)`. Normalize, resolve sources and state, generate compatible parts, solve, apply observer filtering, render and inspect. Static geometry can be precomputed locally. A state change reruns the affected slice before output. A hidden-only edit must never change a public result. All lanes use the same input and configuration digests. Reconcile current, superseded and held results separately.

## Keeping agent usage low

1. **Local code first.** Spend desktop compute on floor scans, repeated model generation, placement search, sight, ray or depth comparisons, camera ranking, byte limits, state comparisons and evidence indexing. Use a shared bounded worker pool with local backpressure, deterministic tie breaks and a checkpointed cache. Keep enough resources free for the live game. Stop on a repeated candidate, an exhausted allowed set or a measured lack of improvement. Never relax a route, concealment or save rule to make a render pass.
2. **Group pending judgment calls.** Deduplicate by cause, asset or template revision, evidence digest and rule. One request can cover many rooms. A corrected family triggers a local rebuild of just the affected rooms and checks. No agent for a clean repeat. Send one representative example, relevant source excerpt when allowed, and the minimum context needed to judge it. Record reusable review outcomes and route uncertain or conflicting answers once to the owner.
3. **Optional lightweight reviewers.** Luna at low reasoning can sort exception text, match everyday prop names, check inventories against a short authorized description and summarize repeated deviations. Terra at low reasoning can compare small contact sheets, mark ambiguous wall strokes, check silhouettes and identify a visibly wrong material or fixture. Return only affected IDs, verdict, visible evidence and uncertainty. These roles are suggestions for existing authorized chat tools. Never upload private files to a model service or invoke a provider from the engine. Actual plan charges and model savings are unknown. Begin with one reviewer per distinct batch and expand only when independent batches justify it.
4. **Lead review.** Reserve conflicting source interpretation, gameplay state, unexpected access, save compatibility and sign-off for the responsible owner and independent reviewer. No model can grant an action, open a route, authorize a hidden view, waive a failing check or release a build. No extra chat or scheduled worker is required.

## Tree index

All active minutes are **uncorrected**. Writer numbers match the four project chats. The independent lead handles recorded verdicts.

| Window | ID | Parent | Depth | Writer | Outcome | Blocking IDs | Output | Active minutes | Status |
|---|---|---|---:|---:|---|---|---|---:|---|
| W1 | 1.1 | 1 | 2 | 1 | Short room instructions | — | `runner/brief/` | 12–22 | complete |
| W2 | 2.1 | 2 | 2 | 2 | Parametric furniture parts | — | `stock/parts/` | 16–27 | complete |
| W3 | 3.1 | 3 | 2 | 3 | Recover room boundaries from floor images | — | `survey/trace/` | 22–40 | complete |
| W4 | 4.1 | 4 | 2 | 4 | Inherited materials and light | — | `studio/style/` | 15–27 | complete |
| W5 | 1.2 | 1 | 2 | 1 | Stateful objects and shared actions | 1.1 | `runner/state/` | 20–36 | complete |
| W6 | 2.2 | 2 | 2 | 2 | Generated furniture families | 2.1 | `stock/furniture/` | 24–44 | complete |
| W7 | 3.2 | 3 | 2 | 3 | Doors, stairs and matching edges | 3.1 | `survey/contacts/` | 19–34 | complete |
| W8 | 4.2 | 4 | 2 | 4 | Procedural architectural surfaces | 4.1 | `studio/architecture/` | 25–45 | complete |
| W9 | 1.3 | 1 | 2 | 1 | Automatic fitting and bounded repair | 1.2 | `runner/repair/` | 24–46 | complete |
| W10 | 2.3 | 2 | 2 | 2 | Fittings and reusable detail | 2.1 2.2 | `stock/details/` | 19–35 | complete |
| W11 | 3.3 | 3 | 2 | 3 | Interior geometry and elevation | 3.2 | `survey/sections/` | 23–42 | complete |
| W12 | 4.3 | 4 | 2 | 4 | Select two stable camera angles | 4.1 4.2 | `studio/cameras/` | 18–36 | complete |
| W13 | 1.4 | 1 | 2 | 1 | Incremental builds and exception queue | 1.3 | `runner/batch/` | 19–36 | complete |
| W14 | 2.4 | 2 | 2 | 2 | Furnishing templates and catalog adapter | 2.2 2.3 | `stock/templates/` | 17–33 | complete |
| W15 | 3.4 | 3 | 2 | 3 | Precompute visibility for real positions | 3.3 | `survey/sight/` | 20–38 | complete |
| W16 | 4.4 | 4 | 2 | 4 | Automatic visual inspection and review packets | 4.3 | `studio/inspect/` | 20–36 | complete |
| W17 | 1 | root | 1 | 1 | Authoring and repair pipeline | 1.1 1.2 1.3 1.4 | `runner/index.cjs` | 9–16 | complete |
| W18 | 2 | root | 1 | 2 | Furniture and dressing library | 2.1 2.2 2.3 2.4 | `stock/index.cjs` | 10–18 | complete |
| W19 | 3 | root | 1 | 3 | Floor geometry and visibility | 3.1 3.2 3.3 3.4 | `survey/index.cjs` | 9–17 | complete |
| W20 | 4 | root | 1 | 4 | Rendering and review | 4.1 4.2 4.3 4.4 | `studio/index.cjs` | 10–18 | complete |
| W21 | root | — | 0 | 1 | One reproducible desktop map build | 1 2 3 4 | `index.cjs` | 22–44 | complete |

## 1 · Authoring and repair pipeline

**Integration** — Chat 1 · W17 · 9–16 active minutes (uncorrected). Start when 1.1, 1.2, 1.3, 1.4 have passed. Deliver `runner/index.cjs`. Connect normalized records, current object states, fitting and incremental batches through one command. Run a changed and unchanged three-room sample with fixture providers. Require a stable successful room, one automatic correction, one held exception, and no redundant work on repeat. Keep a per-stage work summary. Record the result in the 1 receipt.

### 1.1 · Short room instructions

- **Specific** — Translate room intent, approximate regions, relations and existing references to one normalized record. Accept the original author format through adapters. Keep the independent inventory separately sourced. Deliver `runner/brief/`.
- **Measurable** — Compare one synthetic intent to its legacy equivalent. Require identical roles, contacts and constraints. Reject an invented exit, embedded code and a false source. Save a field comparison.
- **Achievable** — Chat 1 from the common specification. Use the existing marker validator, independent brief reviewer and register. Read real examples only from local inputs.
- **Relevant** — Removes the need for a separate author script for each group of rooms.
- **Time-bound** — W1 starts from the common specification. Allow 12–22 active minutes (uncorrected).
- **Execution** — Define schema v1, parse both forms, validate references, emit the normalized record or a precise correction request. Record the comparison in the 1.1 receipt.

### 1.2 · Stateful objects and shared actions

- **Specific** — Map existing reader offers and known object state to visible parts, available actions and label targets. Represent one container with several current choices, a removed part and a conditional wall feature. Deliver `runner/state/`.
- **Measurable** — Replay saved or synthetic before, after and resume cases. Require exact choice IDs, no hidden contents, no duplicate dispatch and no visible or clickable removed part. Keep a redacted transition table.
- **Achievable** — Chat 1 after 1.1 passes. Use the normalized record and current reader contract. Stub observations locally. All save and action authority stays with the game.
- **Relevant** — A single visual prop can follow changes without a hand-drawn replacement for every state.
- **Time-bound** — W5 starts after 1.1 passes. Allow 20–36 active minutes (uncorrected).
- **Execution** — Resolve the observed state, filter parts before fitting, map multiple offers to one chooser, invalidate affected parts and leave unmatched controls in the existing text path. Record the comparison in the 1.2 receipt.

### 1.3 · Automatic fitting and bounded repair

- **Specific** — Wrap the existing solver with deterministic choices over size, orientation, permissible movement, nearby furniture, attachments and permitted optional omissions. Accept a catalog provider and visual feedback. Deliver `runner/repair/`.
- **Measurable** — Compare a crowded bedroom, an inset tabletop action and an impossible doorway. Pass on an intact route and required set in the first two and an explicit failure in the last. Save attempts, constraints and selected candidate.
- **Achievable** — Chat 1 after 1.2 passes. Use the current solver and compact catalog with fixture scoring. Integrate the new catalog and visual scorer at the root.
- **Relevant** — Moves trial placements, size changes and repair loops onto the desktop.
- **Time-bound** — W9 starts after 1.2 passes. Allow 24–46 active minutes (uncorrected).
- **Execution** — Protect mandatory constraints, search plausible alternatives first, reuse rejected states, keep the best legal result and stop on exhaustion or no improvement. Record the comparison in the 1.3 receipt.

### 1.4 · Incremental builds and exception queue

- **Specific** — Index dependencies by input, shape, family, style, state and renderer. Run independent rooms to completion even if another fails. Cache successful results and failed identical attempts. Group exceptions by shared cause and responsible owner. Deliver `runner/batch/`.
- **Measurable** — Change one family in a fixture batch and insert one impossible room. Only dependents rebuild, other rooms finish, failures retain previous good outputs and an unchanged rerun requests no duplicate reviews. Save dependency and queue counts.
- **Achievable** — Chat 1 after 1.3 passes. Use 1.3, existing revision digests and the handoff snapshot. Keep a separate candidate directory and a local resumable work list.
- **Relevant** — Prevents repeated checks, unnecessary agent wakeups and abandoned batch runs.
- **Time-bound** — W13 starts after 1.3 passes. Allow 19–36 active minutes (uncorrected).
- **Execution** — Hash inputs, schedule CPU jobs, stage isolated candidates, retain last good results, merge duplicate findings and produce one local summary. Record the comparison in the 1.4 receipt.

## 2 · Furniture and dressing library

**Integration** — Chat 2 · W18 · 10–18 active minutes (uncorrected). Start when 2.1, 2.2, 2.3, 2.4 have passed. Deliver `stock/index.cjs`. Join parts, families, fittings and templates in one catalog provider. Exercise the existing compact bedroom and one furnished group. Require all mandatory roles and connections, the prior 93 designs still selectable and distinct revisions for changed dimensions. Save model counts, bounds and the contact sheet. Record the result in the 2 receipt.

### 2.1 · Parametric furniture parts

- **Specific** — Create deterministic construction rules for panels, legs, frames, shelves, doors, drawers and trim. Declare dimensions, finishes, joints, attachment patches and origin using the 93-model catalog as the compatibility reference. Deliver `stock/parts/`.
- **Measurable** — Generate one minimum and one maximum legal cabinet. Require stable geometry on repeat, a supported base, faces inside bounds and usable anchors. Reject an impossible drawer count. Save dimensions and digests.
- **Achievable** — Chat 2 from the common specification. Use the existing local shapes, rotations, mesh bounds and catalog loader. Supply synthetic sizing inputs to other builders.
- **Relevant** — Lets one design serve many sizes while keeping proportions credible.
- **Time-bound** — W2 starts from the common specification. Allow 16–27 active minutes (uncorrected).
- **Execution** — Specify ranges and fixed thicknesses, assemble joints, derive physical bounds and export a normal catalog entry. Record the comparison in the 2.1 receipt.

### 2.2 · Generated furniture families

- **Specific** — Use the parts to generate beds, tables, chairs, desks, cabinets, wardrobes, shelves and stands. Offer bounded size choices and style variants alongside fixed stock. Keep distinctive art available by exact selection. Deliver `stock/furniture/`.
- **Measurable** — Compare the existing tight bedroom against the stock footprints. Supply all five roles using compatible variants and unchanged clearance. Verify a wide room retains ordinary proportions. Save the chosen dimensions and sheet.
- **Achievable** — Chat 2 after 2.1 passes. Use 2.1 and the previous compact fit as the reference. The current solver can consume an isolated catalog for the fit check.
- **Relevant** — Solves the recurring resize requests once for common furniture.
- **Time-bound** — W6 starts after 2.1 passes. Allow 24–44 active minutes (uncorrected).
- **Execution** — Choose family parameters, keep usable seats and fronts, emit deterministic alternatives and refuse implausible dimensions. Record the comparison in the 2.2 receipt.

### 2.3 · Fittings and reusable detail

- **Specific** — Generate chests, mounted locks, rugs, curtain panels, containers, lamp and candle stands, ledges and simple architectural fittings. Supply attachment coordinates and independent switchable parts for locks, lids and removable contents. Deliver `stock/details/`.
- **Measurable** — Check a chest latch, a wall latch, unlit floor stands and shelf clutter. Require distinct supports, no unsupported geometry and independently removable pieces. Keep an anchor diagram and component manifest.
- **Achievable** — Chat 2 after 2.1 and 2.2 pass. Use the parts and furniture support metadata. Model parts have no gameplay effects. Chat 1 supplies transitions.
- **Relevant** — Eliminates repeated small accessory requests and avoids permanent static contents.
- **Time-bound** — W10 starts after 2.1 and 2.2 pass. Allow 19–35 active minutes (uncorrected).
- **Execution** — Define mount constraints, generate families and state variants, validate contact surfaces and export component IDs. Record the comparison in the 2.3 receipt.

### 2.4 · Furnishing templates and catalog adapter

- **Specific** — Extend dining, tabletop and hearth arrangements with writing desk, bedroom, reading area, shelving, kitchen station, study and booth templates. Expose the same model selection and support interface as fixed stock. Deliver `stock/templates/`.
- **Measurable** — Expand each template once. Require stable IDs, working parent links and respecting explicit omissions. A six-seat setting has six requested seats. A bare room adds no invented interaction or hidden prop. Save expansion and override differences.
- **Achievable** — Chat 2 after 2.2 and 2.3 pass. Use generated families, fittings and the existing arrangement expander. Provide a local intent fixture for Chat 1.
- **Relevant** — One room instruction replaces repeated prop-by-prop authoring.
- **Time-bound** — W14 starts after 2.2 and 2.3 pass. Allow 17–33 active minutes (uncorrected).
- **Execution** — Declare defaults and relative regions, resolve overrides, expand optional dressing, then export ordinary markers, supports and the matching catalog. Record the comparison in the 2.4 receipt.

## 3 · Floor geometry and visibility

**Integration** — Chat 3 · W19 · 9–17 active minutes (uncorrected). Start when 3.1, 3.2, 3.3, 3.4 have passed. Deliver `survey/index.cjs`. Connect candidate outlines, seams, sections and visibility. Compare the registered directions and positions in one local pass. Require zero new or lost movement rights, no hidden branch leakage and a specific hold for each unmeasured section. Save the reconciliation and unresolved geometry. Record the result in the 3 receipt.

### 3.1 · Recover room boundaries from floor images

- **Specific** — Convert calibrated local map pixels, printed scale, existing traces and independent walk samples into candidate room boundaries. Detect wall runs, gaps and uncertain spans. Preserve reviewed overrides. Deliver `survey/trace/`.
- **Measurable** — Compare a clean synthetic plan and the two corrected bedroom traces with the known corners. Pass if both bed bays are retained, ambiguous marks are flagged and no walk sample is added. Save local overlays and redacted counts.
- **Achievable** — Chat 3 from the common specification. Use the six floor registrations and original imagery locally. Tune on known outlines. Hand off uncertainty where furniture hides a boundary.
- **Relevant** — Eliminates repeated coordinate conversion and catches clipped rooms before placement.
- **Time-bound** — W3 starts from the common specification. Allow 22–40 active minutes (uncorrected).
- **Execution** — Align pixels, extract strokes, close only evidenced corners, reconcile shared edges and emit a confidence reason for each unresolved segment. Record the comparison in the 3.1 receipt.

### 3.2 · Doors, stairs and matching edges

- **Specific** — Join proposed apertures to surveyed reciprocal endpoints. Support ordinary doors, separate stair mouths, named landings, shifted transfers and open edges. Preserve measured position, direction and permission. Deliver `survey/contacts/`.
- **Measurable** — Account for all 144 registered directions once, reporting uncertain matches separately. A double stair retains separate endpoints. A named transfer creates no cut. Save the comparison and unresolved reasons.
- **Achievable** — Chat 3 after 3.1 passes. Use the registered contact table and candidate trace. Existing reciprocal records settle identity. Hold a disputed extent for source review.
- **Relevant** — Prevents false openings and cuts the repeated work of fitting doors on both sides.
- **Time-bound** — W7 starts after 3.1 passes. Allow 19–34 active minutes (uncorrected).
- **Execution** — Match each side by token and reverse, project to local units, reserve each approach and emit confirmed seams or explicit landing-only records. Record the comparison in the 3.2 receipt.

### 3.3 · Interior geometry and elevation

- **Specific** — Translate confirmed outlines and contacts into floor regions and measured profiles for open edges, stairs, railings, columns, walls, recesses, slope, curved returns, platforms and water. Describe supports, barriers and height changes independently of travel. Deliver `survey/sections/`.
- **Measurable** — Overlay a balcony, split landing, partition and stepped water edge. Require the rail to remain open above, separate floor elevations and unchanged walk graph. Refuse unknown heights. Save the section and discrepancy summaries.
- **Achievable** — Chat 3 after 3.2 passes. Use 3.2 and local source measurements. Emit the shared section record for the renderer. Do not infer an elevation from a decorative mark.
- **Relevant** — Provides structure for automatic construction beyond rectangular rooms.
- **Time-bound** — W11 starts after 3.2 passes. Allow 23–42 active minutes (uncorrected).
- **Execution** — Classify boundaries, intersect floors and obstacles, produce ordered sections, report only unsupported fragments and verify protected samples. Record the comparison in the 3.3 receipt.

### 3.4 · Precompute visibility for real positions

- **Specific** — Precompute reusable visible regions for unobstructed rooms, bends, openings and partitions from the existing walk positions. Use a conservative partial view when the full room is hidden. Restrict to current reader knowledge before exposing any visible data. Deliver `survey/sight/`.
- **Measurable** — Classify the 438 open positions by full, partial or withheld. Require a corner revealing only one side and an occluded room with zero full positions to be handled safely. Hidden-only mutations leave public output unchanged. Record counts and redacted comparisons.
- **Achievable** — Chat 3 after 3.3 passes. Use 3.3, the existing observer and saved local positions. Begin with clipped cells and line segments. Use finer rays only at disputed edges.
- **Relevant** — Allows useful partial maps without agent decisions for every angle or costly per-frame work.
- **Time-bound** — W15 starts after 3.3 passes. Allow 20–38 active minutes (uncorrected).
- **Execution** — Compute geometry on the desktop, reuse equivalent regions, apply actual opening states at observation, remove occluded geometry before framing and withhold only unresolved views. Record the comparison in the 3.4 receipt.

## 4 · Rendering and review

**Integration** — Chat 4 · W20 · 10–18 active minutes (uncorrected). Start when 4.1, 4.2, 4.3, 4.4 have passed. Deliver `studio/index.cjs`. Combine inherited finishes, architectural meshes, camera selection and inspection. Compare one previously obstructed room and the zero-light case. Require stable views, no extra emitters, actionable defect codes and compliance with the existing frame limits. Save paired evidence and measured sizes. Record the result in the 4 receipt.

### 4.1 · Inherited materials and light

- **Specific** — Resolve environment defaults, floor, room and explicit object exceptions into finishes, wear, fixture state and emitters. Preserve the distinction between visible unlit fixtures and ambient readability. Deliver `studio/style/`.
- **Measurable** — Run a dark-room example with a spent fixture and a deliberately lit room override. Require zero emitters for the former and only the specified source for the latter. Record resolved values and origins.
- **Achievable** — Chat 4 from the common specification. Use the existing material presets, lighting anchors and three shell finishes. Treat conflicting explicit source facts as one exception.
- **Relevant** — Prevents repeated room-by-room lighting correction and invented fixtures.
- **Time-bound** — W4 starts from the common specification. Allow 15–27 active minutes (uncorrected).
- **Execution** — Merge values from broad to specific, record the winning source, handle unknowns, and pass only permitted light and material data on to rendering. Record the comparison in the 4.1 receipt.

### 4.2 · Procedural architectural surfaces

- **Specific** — Render measured sections as repeatable stair runs, rails, columns, openings with arches, niches, partitions, raised floors and water. Support approved curves and slopes with bounded segments. Keep openings aligned through the camera cutaway. Deliver `studio/architecture/`.
- **Measurable** — Use one fixture sheet spanning each family. Require capped ends, seams on measured endpoints, no floor bridging a void and no new target. An unmeasured rise must stay unresolved. Save overlays and refusals.
- **Achievable** — Chat 4 after 4.1 passes. Use 4.1 and the architecture section format below with fixtures. Chat 3 supplies the real shapes at final integration.
- **Relevant** — A shared generator handles unusual rooms without custom room drawing code.
- **Time-bound** — W8 starts after 4.1 passes. Allow 25–45 active minutes (uncorrected).
- **Execution** — Build the common profile sweep and step repeaters, apply finishes, emit occlusion and cutaway geometry, compare the landing and rail silhouettes. Record the comparison in the 4.2 receipt.

### 4.3 · Select two stable camera angles

- **Specific** — Generate and rank pairs using the existing bearings, wall cutaways and projection. Require stable floor framing, visible actor, readable actions and clear exits first. Rank remaining pairs by focal objects, wall support, overlap and composition. Deliver `studio/cameras/`.
- **Measurable** — Use the saved reference layout and two adjoining-wall examples at 320 and 390. Require both focal walls to face the viewer where possible, distinct angles, unchanged anchors during a walk and no obscured required marker. Record winner and rejection reasons.
- **Achievable** — Chat 4 after 4.1 and 4.2 pass. Use 4.1 and 4.2 with the existing camera, badge and scene tools. An impossible pair returns a specific hold.
- **Relevant** — Removes repeated manual camera experiments and screenshot comparisons.
- **Time-bound** — W12 starts after 4.1 and 4.2 pass. Allow 18–36 active minutes (uncorrected).
- **Execution** — Reject impossible views with geometry, rank cheaply, rasterize finalists locally, reuse common scale and freeze the chosen pair across movement. Record the comparison in the 4.3 receipt.

### 4.4 · Automatic visual inspection and review packets

- **Specific** — Measure floating or buried objects, bad mounts, intersections, back-facing art, hidden actors, unreadable labels, lighting outliers and frame sizes. Return typed findings and compact before-and-after crops for ambiguous cases. Deliver `studio/inspect/`.
- **Measurable** — Use a clean fixture and deliberately broken variants. Detect each seeded defect, pass the clean case, preserve text actions on fallback, and issue at most one packet per identical cause. Save a result matrix and representative crops locally.
- **Achievable** — Chat 4 after 4.3 passes. Use 4.3 and the existing render, contact and budget checks. Reuse saved phone replies where their inputs match.
- **Relevant** — Keeps routine inspection in code and confines visual review to unresolved evidence.
- **Time-bound** — W16 starts after 4.3 passes. Allow 20–36 active minutes (uncorrected).
- **Execution** — Measure from geometry and object ID buffers, inspect finalist images, distinguish hard failure from taste, attach proposed remedies and output a deduplicated contact sheet. Record the comparison in the 4.4 receipt.

## root · One reproducible desktop map build

**Integration** — Chat 1 · W21 · 22–44 active minutes (uncorrected). Start when 1, 2, 3, 4 have passed. Deliver `index.cjs`. Chat 1 connects all four providers. Run the baseline and acceptance procedure below on a separate candidate set. Require the same source IDs, valid outputs or named holds for each room, unchanged gameplay authority, no repeated work for unchanged input and evidence of fewer agent decisions. Return each remaining exception to its branch with a repro. Save the combined comparison and the pickup for the existing Room Builder schedule. Record the result in the root receipt.

## Acceptance and measurement

**Compare the same work.** Freeze the 65 source records and preserve the original approved revision. Use the same recorded information for both paths. For the existing route, count manual placement decisions, separate room-specific corrections, visual escalations and rechecked artifacts only where the author files document them. Mark unavailable values unknown. For the new route, log those fields and the numbers of program attempts, cached decisions, reviewer batches, reopened holds and usable outputs. Keep agent-reported usage, when actually available, separate from local CPU work. Do not infer token savings from account-wide limits or elapsed runtime.

- Start with the completed Den, the two corrected bed boundaries, a tight multi-prop arrangement, adjoining-wall views, an unlit example, an obscured corner and a changing container. Reuse matching recorded captures. A clean reference must retain all required pieces, current actions and return path. The compact layout must fit all five mandatory props without changing travel. Both corrected outlines must keep every walk sample. The unlit example may have no emissive sources. Conditional cases must reveal only observed parts and preserve the same consequences through resume.
- Run all 65 through a separate desktop candidate index, reusing identical work. Require exactly one disposition per place, zero overwritten originals and no lost or added travel, choices or discoveries. For every hold, group the cause and supply a resolution condition. A shell or fallback cannot count as a furnished success. Retain the named threshold and excluded index separately. Where a room remains open, its original behavior remains available.
- Require fewer distinct manual interventions on matched cases of equal or better quality. Count every input correction, model escalation and owner decision. Record agent review batches separately from their affected room counts. If a baseline is missing, resolve it with a bounded comparison of the saved legacy steps for the same cases before claiming improvement. Quantify changes only on comparable inputs. The earlier 70–85% figure is an aspiration, with no measured savings yet.
- Require an unchanged repeat to schedule zero extra agent reviews. The dependency example must invalidate only affected rooms and leave existing approvals intact elsewhere. The review evidence must include both repaired cases and unresolved exceptions. Reuse checks for unchanged behavior. Scope phone captures to changed paths. Deliver the evidence and upgrade to the original Room Builder owners. The existing release and save gates remain in that plan.

## Schedule and continuation

All timing here is **uncorrected** and provisional. Windows specify active minutes, including scoped checks and handoff, measured from the point that the owner and all blockers are available. Within a lane use the listed order. Across lanes start W1–W4 together. Later windows represent a dependency order, with no barrier between rounds. Slots W17–W20 are local joins. W21 starts after all four pass. No external wait is planned. Actual desktop queue time, waiting for reviews and elapsed time must be logged separately. Timing assumptions need calibration against the first four tasks because historical active effort was not metered.

| Chat | Uncorrected active minutes through branch integration | Additional uncorrected integration |
|---|---:|---|
| 1 | 84–156 | 22–44 for root |
| 2 | 86–157 | Included |
| 3 | 93–171 | Included |
| 4 | 88–162 | Included |

Uncorrected total effort is 373–690 active minutes. With all four lanes available together, the uncorrected elapsed planning range is 115–215 minutes before review delays and machine contention. This uses the longest lane, Chat 3, followed by the root. It is a scheduling allowance with considerable uncertainty. Rebalance independent unstarted work if measured load differs. Do not add work to an owner who is integrating just to keep every chat occupied.

**Current checkpoint.** The four integrations and combined [desktop candidate pass](../../evidence/production/mapmaking/v1/root/receipt.md) passed independent review. All 21 handoffs are reconciled. The [Room Builder](room-builder.md) still owns 64 room decisions, gameplay controls, restoration and release. Reuse the original approved Den, prior author files and eight grouped exceptions. The separate candidate index grants no release or reader authority. See [pickup instructions](map-handoff.md).

**Plan check · December 15, 2026.** All 21 IDs matched the 4 × 2 enumeration. The 16 leaves each have the five ordered SMART fields and an execution record. All five integrations follow their four children. The dependency order, four independent starts, output paths, effort sums and local references passed the plan check. All 21 assignments were registered with distinct write scopes. This paragraph records the initial plan check. Use the schedule and current checkpoint for execution status.

## Recorded work windows

December 15, 2026 in Denver. Original estimates are uncorrected active minutes. Ledger elapsed seconds include review, handoff, waiting and overlapping work. The last column counts publication through review verdicts included in elapsed seconds. Active effort and model usage are unavailable. The two time measures cannot establish a correction factor.

| Unit | Uncorrected active min | First claim | Schedule accepted | Elapsed s | Review s |
|---|---:|---:|---:|---:|---:|
| 1.1 | 12–22 | 12:14:26 | 12:18:40 | 254 | 163 |
| 2.1 | 16–27 | 12:14:33 | 12:19:34 | 301 | 105 |
| 3.1 | 22–40 | 12:14:38 | 12:20:12 | 334 | 25 |
| 4.1 | 15–27 | 12:14:36 | 12:16:18 | 102 | 71 |
| 1.2 | 20–36 | 12:18:42 | 12:20:34 | 112 | 41 |
| 2.2 | 24–44 | 12:19:53 | 12:25:24 | 331 | 14 |
| 3.2 | 19–34 | 12:20:31 | 12:22:05 | 94 | 38 |
| 4.2 | 25–45 | 12:16:41 | 12:21:33 | 292 | 87 |
| 1.3 | 24–46 | 12:20:35 | 12:22:32 | 117 | 30 |
| 2.3 | 19–35 | 12:25:34 | 12:30:20 | 286 | 27 |
| 3.3 | 23–42 | 12:22:17 | 12:23:50 | 93 | 16 |
| 4.3 | 18–36 | 12:21:49 | 12:24:06 | 137 | 15 |
| 1.4 | 19–36 | 12:22:36 | 12:23:39 | 63 | 12 |
| 2.4 | 17–33 | 12:30:35 | 12:34:03 | 208 | 14 |
| 3.4 | 20–38 | 12:24:01 | 12:25:24 | 83 | 24 |
| 4.4 | 20–36 | 12:24:14 | 12:26:05 | 111 | 21 |
| 1 | 9–16 | 12:23:40 | 12:25:10 | 90 | 12 |
| 2 | 10–18 | 12:34:13 | 12:37:15 | 182 | 16 |
| 3 | 9–17 | 12:25:39 | 12:27:00 | 81 | 24 |
| 4 | 10–18 | 12:26:14 | 12:28:44 | 150 | 43 |
| root | 22–44 | 12:37:17 | 12:40:16 | 179 | 15 |
