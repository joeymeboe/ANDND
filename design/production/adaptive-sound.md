# 25 · Adapt music and ambient sound to the scene

[Priority 4](../../TODO.md) · [Roadmap #25](../../ROADMAP.md#priority-4) · Brain Tree XX · Revision 1 · In progress

**Player outcome.** Music and environmental sound respond to where the party is and what the player has witnessed. Combat changes the mix. When combat ends, the current location sounds right again, even after a retreat or reload.

**Shape.** N = 3, M = 2. Three branches define public scene cues, the two-layer mix and its lifecycle in the paired campaign. All 9 leaf plans and 4 integrations are expanded, including the root. 13 nodes total.

## Starting point and decisions

[Earlier scene scoring and focus work](27.md#32--score-scene-changes) and [offline mix evidence](../../evidence/production/27/stage31.md) cover loop seams, mode changes and focus recovery. [Local composition](../../game/area-art.js) supplies a useful precedent. Reuse its proven behavior and [focus fixtures](../../tests/production-audio-focus31.cjs). The [portable build](../../game/build.cjs) needs a paired-session path for simultaneous location music and ambience. Do not bundle the old adventure to obtain it.

**Proposed interface.** Map the latest authorized view to public mood, ambience family, visible event and mode. Use a stable observer and session revision to ignore duplicates. Send no hidden room or encounter identifiers. A neutral fallback is required when a location is unknown. Combat takes priority over exploration. On exit derive both layers from the newest committed view. Keep original offline sound, opt-in controls and silence while hidden. Narration and character voice work remain separate.

**Boundaries.** Use [project rules](../../AGENTS.md) and [interaction checks](../interaction-consistency.md). Plan with public examples, disposable campaigns and offline fixtures. Keep private content, identities and secrets out of builds and reports. No live provider or player data. This plan makes no code, save or release changes.

## Execution schedule

Read top to bottom for a serial schedule. Needs lists blocking completions only. Linked plans and evidence are inputs available now. Each window starts when those dependencies pass and the proposed owner is available, after development kickoff. Finish within the stated active hours, including verification. The coordinator accepts results independently. Serialize shared edits. Independent rows may overlap only with separate capacity.

**Uncorrected estimate** · 19–43 active person-hours including 4–8 for integration. Low confidence. One executor working continuously would use 19–43 elapsed working hours without waits. No calendar deadline or cost budget supplied. The time ranges exclude waits for decisions and access. Track active work, external waits and actual elapsed time separately. Revisit ranges after branch 1, preserving the original forecast.

| ID | Parent | Depth | Outcome | Needs | Window | Hours | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1.1 | 1 | 2 | Public cue vocabulary | — | W01 | 1–2 | checked |
| 1.2 | 1 | 2 | Personal cue projection | 1.1 | W02 | 2–4 | checked |
| 1.3 | 1 | 2 | Transition rules | 1.1 | W03 | 1–3 | checked |
| 1 | root | 1 | Authorized scene timeline | 1.1 1.2 1.3 | W04 | 1–2 | checked |
| 2.1 | 2 | 2 | Music profiles | 1.1 | W05 | 2–5 | checked |
| 2.2 | 2 | 2 | Environmental beds | 1.1 | W06 | 2–5 | checked |
| 2.3 | 2 | 2 | Layered mixer | 2.1 2.2 1 | W07 | 2–5 | checked |
| 2 | root | 1 | Offline score and ambience | 2.1 2.2 2.3 | W08 | 1–2 | checked |
| 3.1 | 3 | 2 | Session audio lifecycle | 2 | W09 | 2–4 | checked |
| 3.2 | 3 | 2 | Sound controls and focus | 2 | W10 | 1–3 | checked |
| 3.3 | 3 | 2 | Repeatable listening journey | 3.1 3.2 | W11 | 2–4 | planned |
| 3 | root | 1 | Paired sound experience | 3.1 3.2 3.3 | W12 | 1–2 | planned |
| root | — | 0 | Accept adaptive sound | 1 2 3 | W13 | 1–2 | planned |

## SMART records

Each row inherits its status and proposed time window from the schedule. Record actual outputs and passing checks under the matching task ID in this plan. Proposed evidence directory is `evidence/production/adaptive-sound/`. Retain only redacted results. An unmet check holds that task and its dependent work.

### 1 · Choose cues without spoilers

| ID | Specific | Measurable | Achievable | Relevant | Time-bound | Execution |
| --- | --- | --- | --- | --- | --- | --- |
| 1.1 | Classify visible locations and events into reusable music and ambience families. | Compare two distinct public locations, a neutral case and a public event. Record assigned pairs with no private names or unrevealed conditions. | Audio lead using previous mix and current session views at kickoff. | Both layers must fit the visible scene. | W01 at kickoff, 1–2 h. | Inventory audible states, choose contrasting profiles and define a neutral fallback. |
| 1.2 | Derive bounded cue fields from authorized session state with no raw location table sent to the phone. | Change a hidden threat or undiscovered exit while preserving observed facts. Require identical audible fields. Compare two observers and save redacted differences. | Host owner using [personal view checks](../../tests/house-map-personal.cjs) after 1.1. | Prevents audio from giving away discoveries. | W02 after 1.1, 2–4 h. | Whitelist cue families, bind public events to the proper observer and suppress unavailable details. |
| 1.3 | Define a deterministic decision for entry, same-room events, combat, retreat, victory and disconnected states. | Feed repeated and reordered views through the decision table. Require no restart for an unchanged cue and correct current destination after retreat. Save transition traces. | Client owner using synthetic view sequences after 1.1. | Makes return to exploration reliable. | W03 after 1.1, 1–3 h. | Order priorities, distinguish persistent loops from one-shots and invalidate pending transitions on session changes. |

### 2 · Build the location mix

| ID | Specific | Measurable | Achievable | Relevant | Time-bound | Execution |
| --- | --- | --- | --- | --- | --- | --- |
| 2.1 | Adapt original offline motifs for contrasting locations and combat with compatible loop points. | Render two complete loops per new profile. Require no clipping or audible seam. Save peak readings and a listening note. | Composer using [offline loop tests](../../tests/production-audio27.cjs) after 1.1. | Location changes must affect the score. | W05 after 1.1, 2–5 h. | Reuse proven loops where appropriate, add missing contrast and compare joins and levels. |
| 2.2 | Create independently adjustable offline ambience and bounded event accents for the same profiles. | Compare location pairs with music isolated. Require distinguishable ambience, one accent per witnessed event and no sound from concealed events. Save offline clips and counts. | Audio owner with synthetic public environments after 1.1. | The world must change audibly even with music muted. | W06 after 1.1, 2–5 h. | Define texture and level per family, loop the bed and deduplicate short accents. |
| 2.3 | Apply bounded crossfades to both channels and cancel superseded fades. | Stress rapid room and combat changes. Require at most one steady loop per layer, at most two during a fade, zero clipped samples and no orphan sources. Save gain and source traces. | Client audio owner using offline audio context after 2.1 and 2.2 1. | Prevents stacked loops and abrupt returns. | W07 after 2.1 and 2.2 1, 2–5 h. | Reuse gain ramps, retire old sources, preserve effects headroom and listen to a return mix. |

### 3 · Connect the paired client

| ID | Specific | Measurable | Achievable | Relevant | Time-bound | Execution |
| --- | --- | --- | --- | --- | --- | --- |
| 3.1 | Connect the mixer to committed session replies and the existing display lifecycle. | Enter, cancel movement, cross, fight and retreat in a disposable trace. Require no change on preview, one transition per commit and the arrival soundscape on exit. Save a mode log. | Client owner using [session UI](../../game/session-ui.js) after 2. | Makes scene changes follow actual play. | W09 after 2, 2–4 h. | Load only needed audio modules, update on accepted replies and discard pending cues on actor or campaign switch. |
| 3.2 | Expose opt-in sound, music and ambience controls with mute and unsupported-audio fallback. | Test cold start, mute, blur, background, foreground and disabled audio. Require silence before opt-in and while hidden, one current mix after resume and usable controls without audio. Save listener counts. | UI owner with [campaign settings](../../game/campaign-app.js) after 2. | Players control their listening experience. | W10 after 2, 1–3 h. | Restore preferences, unlock on a gesture, stop all sources on focus loss and never replay a backlog. |
| 3.3 | Exercise the assembled client across location changes, public events, combat end, retreat, reload and reconnect. | Compare expected cue families to actual connected sources at each checkpoint. Require correct location after both endings and no stale sound or game-state changes. Save a public recording and log. | QA using the assembled offline preview after 3.1 and 3.2. | Covers the missing end-to-end transitions. | W11 after 3.1 and 3.2, 2–4 h. | Drive two location visits, force a lost reply, restore the visible scene and compare muted and enabled play. |

## Integration and acceptance

Each owner joins the children listed in Needs during the assigned window. Require every child and the combined checks to pass. Record the artifact revision and verdict before continuing.

| ID | Proposed owner and window | Method and output | Acceptance and evidence |
| --- | --- | --- | --- |
| 1 | Audio lead · W04 · 1–2 h | Combine public profiles, personal filtering and transition rules into one trace fixture. | Confirm two distinct locations, visible event and combat return while hidden variants have the same audible timeline. Record cue counts. |
| 2 | Audio lead · W08 · 1–2 h | Render the authorized timeline with both channels and accents. | Require audible location contrast, distinct combat and correct return without pops or lingering combat music. Retain a waveform and listening verdict. |
| 3 | Client lead · W12 · 1–2 h | Join session updates, controls and offline listening results. | At both phone widths verify settings return, immediate mute and current-location recovery after backgrounding. Save the focus trace. |
| root | Coordinator · W13 · 1–2 h | Compare public journeys with a private-state variant and a muted control. | Require the correct score and ambience on every committed change, no hidden cues, no stacked tracks and no side effects. Record technical and listening approval. |

## Automation and continuation

Use `adaptive-sound` as the proposed automation tree name. These are proposals for implementation.

| Task IDs | Repeated work | Automation and retained review |
| --- | --- | --- |
| 1.1–1.3, 1 | Classify repeated scene replies | Generate observer pairs and diff cue histories. Review mood choices. |
| 2.1–2.3, 2 | Measure joins and gains | Reuse the offline renderer to detect clipping and overlapping sources. Keep listening review. |
| 3.1–3.3, 3, root | Exercise focus transitions | Script focus and reconnect traces. Review perceived continuity and comfort. |

**Plan check · root.** A shared read-only check compared this schedule to the Brain Tree shape helper, verified every SMART row and integration window, checked dependency order, summed the effort ranges and resolved the local links. Reuse this check pattern for later plan revisions. Independent review still owns scope and gameplay decisions.

[Overnight review](../../evidence/production/spells/overnight/sound/receipt.md). 10/13 checks accepted. Opt-in music and ambience passed automated transitions. Actual listening and device focus remain open.
