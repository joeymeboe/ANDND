# Place magic effects on the 3D map

[Priority 2 · #35](../../TODO.md#priority-2) · [Roadmap](../../ROADMAP.md) · Brain Tree XX · Revision 1 · Accepted · [0.59 evidence](../../evidence/production/spells/overnight/release59.md)

**Player outcome.** In a furnished Death House room, confirm a legal cast and see it land where the rules resolved it. Turn the camera, move, then reopen the disposable save. A continuing effect stays on its owner or terrain. A spent impact never repeats. A wall can obscure a visible effect. A blocked cast cannot reveal anything behind the obstruction.

**Shape.** N = 3, M = 2. Three decisions need independent checks — what may be disclosed, how it is drawn and when it remains valid. Each has three concrete deliverables. All nine leaves and four integrations are expanded, 13 nodes total. This file is the authoritative #35 record. Joey authorized implementation in the [overnight run](overnight.md).

## Starting evidence and limits

- [0.52 receipt](../../evidence/production/animation-engine/v1/receipt.md) documents compact playback, self attachments, restoration and the offline gallery. [MagicSession](../../campaign/magic-session.cjs) emits role names after commitment. [MagicDraw](../../game/magic-draw.js) validates a strict v1 envelope. [MagicPlayer](../../game/magic-player.js) can attach a subset to the current actor. Gallery segments do not establish witnessed coordinates.
- [Player on map](player-on-map.md), [connected floors](connected-floors.md), [RoomView](../../game/minimap.js), [RoomOrbit](../../game/room-orbit.js) and the [actor proof](../../evidence/production/player-on-map/chat2/proof.json) supply the camera, local-to-floor transform and test pattern. Use the actual checkout at pickup. These are references, with no dependency on finishing either entire plan.
- Reuse [directed](../../tests/magic-directed.cjs), [area](../../tests/magic-area.cjs), [projection](../../tests/magic-projection.cjs), [phone](../../tests/magic-phone.cjs) and [restore](../../tests/magic-session.cjs) evidence for unchanged behavior. Scope covers presentation of existing legal effects. Exclude new spells, targeting rights, map discovery, save schema changes and gameplay controls. Only disposable offline cases. Keep actual campaign captures private. No providers, credentials, player records or device work.
- **First proof.** Use the existing confirmed Mage Armor case in a furnished room, then move the caster and cold restore. Separately prove a directed cast and a blocked path. Use approved synthetic geometry to cover shapes unavailable in play. Record those gaps by mode. A gallery image cannot pass the furnished cast or establish live support for a missing mode.

## Proposed interface

1. Negotiate an optional map capability. Preserve v1 unchanged. Propose a separate bounded attachment keyed by cue ID, current view stamp and frame identity. Resolve actor slots and ordered endpoint indices only against this viewer’s current approved points. If area vertices are necessary, send only clipped, authorized surface coordinates with explicit height and local frame. Never expose hidden counts, private IDs, full collision maps, scripts or arbitrary assets. 1.1 decides availability and 1.3 freezes field names, caps and transport behavior.
2. The host supplies the observed result, ordered visible branches, first disclosed obstruction and permitted footprint. No client ray can decide hit, movement or visibility. An unknown endpoint or unverified path gets only the existing safe compact cue. A secret or undisclosed event stays silent. Trim optional location data before ordinary replies under the separate [file and ZeroTier limits](../../campaign/reply-limits.cjs).
3. Apply RoomOrbit.world once to local positions. Animated actor poses already in world space pass through unchanged. Use the same view, depth and clipping as terrain. Preserve authorized layer and elevation. Camera cuts never grant sight. Reuse the existing palette and cue timeline. Each cue has one display owner. No extra pointer surface, independent clock or camera motion.
4. Active geometry derives from current authoritative state on every refresh. Attachments follow witnessed actors, while ground patches stay fixed. Invalidate on observer, stamp, frame, floor or session change. Unknown geometry never inherits a previous location. Keep geometry outside saves. Branch 3 owns disposal, replay suppression and compact fallback.

## Execution order and ownership

Read top to bottom. Needs lists blocking completions only. The first row becomes ready at implementation kickoff after ownership and source reconciliation. The first published subset covers self and witnessed personal effects. Each window starts after Needs and the preceding use of the same editor. Finish and record checks within that window. All estimates are **uncorrected**, low confidence, active minutes including verification. Serial staffing is assumed. No budget or deadline supplied. Track actual active minutes, review and environment waits, and elapsed duration separately. Concurrent preparation may reuse fixtures without claiming shared files.

| ID | Parent | Depth | Output | Needs | Window | Minutes | Status |
|---|---|---|---|---|---|---|---|
| 1.1 | 1 | 2 | Mode and location inventory | — | W01 | 20–35 | [checked](../../evidence/production/spells/overnight/map-host/receipt.md) |
| 1.2 | 1 | 2 | Witnessed spatial result | 1.1 | W02 | 45–80 | [checked](../../evidence/production/spells/overnight/map-host/receipt.md) |
| 1.3 | 1 | 2 | Validated optional attachment | 1.2 | W03 | 30–55 | [checked](../../evidence/production/spells/overnight/map-host/receipt.md) |
| 1 | root | 1 | Safe host projection | 1.1, 1.2, 1.3 | W04 | 15–25 | [checked](../../evidence/production/spells/overnight/map-host/receipt.md) |
| 2.1 | 2 | 2 | Camera and depth pass | 1 | W05 | 45–80 | [checked](../../evidence/production/spells/overnight/map-preview/receipt.md) |
| 2.2 | 2 | 2 | Directed motion and branches | 2.1 | W06 | 35–65 | [checked](../../evidence/production/spells/overnight/map-preview/receipt.md) |
| 2.3 | 2 | 2 | Impacts and persistent surfaces | 2.1 | W07 | 45–85 | [checked](../../evidence/production/spells/overnight/map-preview/receipt.md) |
| 2 | root | 1 | Combined room rendering | 2.1, 2.2, 2.3 | W08 | 20–35 | [checked](../../evidence/production/spells/overnight/release62.md) |
| 3.1 | 3 | 2 | Playback and fallback ownership | 1, 2 | W09 | 30–55 | [checked](../../evidence/production/spells/overnight/map-player/receipt.md) |
| 3.2 | 3 | 2 | Active state recovery | 3.1 | W10 | 30–55 | [checked](../../evidence/production/spells/overnight/release59.md) |
| 3.3 | 3 | 2 | Phone interaction and load proof | 3.1, 3.2 | W11 | 25–45 | [checked](../../evidence/production/spells/overnight/map-controls/receipt.md) |
| 3 | root | 1 | Furnished journey | 3.1, 3.2, 3.3 | W12 | 20–40 | [checked](../../evidence/production/spells/overnight/release62.md) |
| root | — | 0 | Accepted #35 presentation | 1, 2, 3 | W13 | 20–40 | [checked](../../evidence/production/spells/overnight/release62.md) |

**Uncorrected total** 380–695 active minutes including 75–140 for integration. With one continuously available editor the same range applies to working time before waits. Calendar duration remains unknown. Roles below are proposed. Reserve one writer per shared module and serialize client changes. If independent capacity exists, W06 and W07 can overlap after W05 using separate effect modules.

## SMART leaf records

Each Time-bound cell refers to the start condition and finish allowance in the schedule. Each Measurable cell names the evidence to save by ID. Execution lists the next steps in order. Use the schedule links for recorded results.

| ID | Specific | Measurable | Achievable | Relevant | Time-bound | Execution |
|---|---|---|---|---|---|---|
| 1.1 | Join current MagicSession modes to committed event, status and frame sources. Hand a capability table to 1.2. | Compare with registered modes. Every entry has exactly one disposition of mapped, compact, silent or held with reason. Save counts and reference cases. | Host owner uses existing recipe and journal fixtures. Provisional live area availability is resolved by tracing one legal source per family. | Prevents #35 from passing invented locations to branch 1. | W01 at kickoff | Enumerate, trace source and target authority, choose furnished and synthetic fixtures, record gaps. |
| 1.2 | Derive viewer-safe points, ordered legs and surface fragments from 1.1 results and the current frame for 1.3. | Compare paired scenes differing only behind a wall. Require identical disclosed data, no hidden endpoint or branch, no path beyond a disclosed block. Save redacted comparisons including mismatched floors. | Host owner uses observed room projection and authorized effect records after 1.1. Missing support stays compact. | Establishes branch 1 visibility boundaries. | W02 after 1.1 | Bind the current viewer, intersect allowed geometry, preserve ordered branches, compare blocked and clear cases. |
| 1.3 | Define capability, serializer and strict reader for the attachment alongside v1. Deliver versioned fixtures to 1. | Replay valid and malformed indices, duplicate IDs, stale stamps, nonfinite heights and oversized arrays. Require rejection of unsafe locations, identical legacy output and both byte budgets met. Save schema and byte counts. | Protocol owner uses 1.2 samples, MagicDraw and reply limits. Provisional caps become fixed from the largest approved case and transport headroom. | Preserves branch 1 compatibility and normal commands. | W03 after 1.2 | Set limits, negotiate both peers, validate references, strip unsupported data, compare ordinary replies. |
| 2.1 | Attach a reusable depth-tested pass to RoomOrbit with actor and terrain transforms. Supply projected anchors and clipping to both draw families. | At 320 and 390 px compare reference and drawn anchors through yaw, zoom, pan, tilt, floor offset and two elevations. Require ≤1 CSS px drift and zero changed pixels behind a fully occluding wall. Save paired frames and errors. | World owner uses branch 1 fixtures and the hero depth proof. Resolve transparent draw order on one small scene first. | Places branch 2 geometry in the same space as visible actors. | W05 after 1 | Transform once, reuse depth without writing over scenery, isolate render state, check cutaway and solid views. |
| 2.2 | Adapt rays, projectiles and branching bolts to 2.1 using approved source, leg order and impact anchors. | Compare sampled launch, middle and final frames for one missile, a fork and a block. Require correct order, endpoints within 1 CSS px, zero extra legs and no motion beyond the stop. Save traces. | Effects owner reuses directed recipes, seeded timing and 2.1 pass. | Makes branch 2 travel readable without disclosing unseen targets. | W06 after 2.1 | Map each directed mode, bind launch and destination, animate by segment length, replay under rotation. |
| 2.3 | Adapt bursts, splashes, walls, vines, fields and actor attachments to the approved surfaces and poses. | Compare a raised impact, bent wall with a gap, clipped vines and moving ward against a labeled mask. Require correct center and elevation, no fill in excluded cells and no terrain drift during motion. Save mask differences and stills. | Effects owner uses 2.1 and existing area and burst art. Use synthetic samples where 1.1 lacks a live mode. | Keeps fixed and attached branch 2 effects distinct. | W07 after 2.1 | Tessellate authorized pieces, respect breaks and heights, move only owner effects, compare before and after camera changes. |
| 3.1 | Route each public cue once through map or compact playback. Preserve accessible text and reduced motion. | Remove endpoints, disable WebGL, lose context mid-cast and switch rooms. Require no duplicate, stale or invented map effect, one safe representation per eligible cue and no animation in still mode. Save routing counts. | Client owner uses branches 1 and 2 with MagicPlayer receipts and RoomView lifecycle. | Keeps branch 3 usable when placement fails. | W09 after 1 and 2 | Pick the owner, transfer remaining lifetime on failure, detach callbacks and compare fallback with v1. |
| 3.2 | Reconstruct active cues from fresh observed status across movement, observer switches, expiry and cold restore. | Compare live and restored attachment sets. Require exact surviving effects, zero repeated impacts, removed or expired effects absent and unchanged game state, dice and costs. Save normalized diffs. | Session owner extends the disposable confirmation fixture after 3.1. Unsupported persistent sources stay listed under 1.1. | Maintains branch 3 continuity without adding save data. | W10 after 3.1 | Confirm once, move, switch seats, reopen, expire or break concentration, compare against a presentation-disabled run. |
| 3.3 | Demonstrate responsive controls and bounded rendering on 320×568 and 390×844 layouts using 3.1 and 3.2 cases. | Compare idle and busiest admitted scene. Proposed pass requires five of five Stop taps, zero gesture-triggered actions or layout shifts, zero pending callbacks after disposal and busy p95 frame ≤33.4 ms on the same fixture host. Save frame and input counts. | Client owner reuses phone harness after 3.2. Record browser and baseline. These are layout measurements only. | Protects branch 3 controls while effects play. | W11 after 3.1 and 3.2 | Exercise tap, label, path, interruption, pinch and background. Reduce decorative detail before dropping to compact mode. Check stable scenery. |

## Integration records

Every parent starts after the named children pass. Keep child evidence linked to the exact input revision. A parent requires its own passing comparison. Open comparisons remain in the schedule.

| ID | Proposed owner and allowance | Assembly and acceptance evidence |
|---|---|---|
| 1 | Host lead · W04 · 15–25 min | Feed the 1.1 matrix and 1.2 witness pairs through 1.3. Hand branch 2 a frozen public fixture set. Save a mode-by-mode diff showing identical ordinary game outcomes and no undisclosed geometry for either viewer. |
| 2 | World lead · W08 · 20–35 min | Combine 2.2 and 2.3 on 2.1 in one camera sweep. Require the same ordered endpoints, impact mask, wall occlusion and persistent placement together as separately. Save a synthetic comparison sheet and hand one draw/dispose interface to 3.1. |
| 3 | Client lead · W12 · 20–40 min | Combine 3.1 routing, 3.2 recovery and 3.3 controls in a disposable furnished House journey. Record one real legal cast, movement, rotation, blocked path and cold restore. Require correct placement, no duplicate spend, replay or unintended crossing and identical choices after fallback. A rules refusal emits no invented block animation. |
| root | Independent coordinator · W13 · 20–40 min | Match the host schema from 1, draw pass from 2 and integrated journey from 3 on one assembled client revision. Reuse matching captures. Verify #35 against both widths, a blocked and clear comparison, persistent restoration and legacy fallback. Publish a redacted coverage and exception table. Keep missing required cases open. Release remains a separate owner decision. |

## Automation and continuation

Use tree name `magic-on-map` for future observations. Proposed automation by task ID follows.

- **1.1–1.3, 1** Generate the mode table, mutate one witness field at a time and compare normalized replies and byte limits.
- **2.1–2.3, 2** Reuse one camera sweep for endpoint errors, occlusion and mask checks. Retain visual judgment for readability.
- **3.1–3.3, 3** Capture one deterministic action sequence and compare playback counts, mounted callbacks and restored state.
- **root** Shape and dependency checks automated during planning. Collect receipts by revision and flag stale results for independent review.

[0.62 review](../../evidence/production/spells/overnight/release62.md). 13/13 accepted. Both widths passed the furnished comparison. A blocked target without a public impact point uses the compact presentation.
