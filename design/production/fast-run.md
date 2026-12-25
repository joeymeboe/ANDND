# Fast run during exploration

[Backlog #14 · Priority 4](../../TODO.md#priority-4) · [Requirements](../../ROADMAP.md#priority-4) · Brain Tree XX · Revision 1 · December 15, 2026 · Accepted

**Outcome.** A player who selects Fast run gets visibly quicker exploration along the same legal path. Off preserves the current pace. A faster animation never carries the party through a hazard or crossing without the correct host decision.

**Decision.** Use the existing boolean `fastRun` for **2× exploration animation only**. It keeps movement allowances, elapsed game time and combat unchanged. Compare 1.5× and 2× at W1 using the same route. Document the selected speed and policy before enabling anything. If a gameplay speed bonus is requested, resolve its effect on costs, timing and replay with Joey and revise this plan before implementing it.

**Why two branches.** Define pace and campaign policy, then prove animation and interruption behavior. The [menu](optional-rules.md#rule-catalog) stores preferences with no gameplay effect. Reuse [the timing plan](continuity56.md), [current walk](../../game/room-travel.js) and [supported saved settings](../../campaign/session-rule-preferences.cjs). A client reads the effective setting at route start and passes a duration scale to the current animation clock. Legacy or unsupported views keep their existing pace. Keep grid taps and the free-roam street’s existing control scheme. Separate visual speed from network latency, the primary timing uncertainty.

## Execution schedule

N = 2 and M = 2. All 4 SMART tasks and 3 integrations are expanded (7 nodes). Needs contains only blocking completions. Linked designs and prior evidence are reference inputs. Rows give a serial order for one available contributor. Roles are proposals. Keep one writer per shared file.

The **uncorrected** active effort is **9–19 hours**, including **3–6 hours** for integration. The checkpoint through W6 accounts for **8–17 hours**. Each window begins once its prerequisites and owner are available. Finish within the indicated active range before dependent work. Estimates are low confidence, with no deadline or budget supplied. Record active work, waiting and calendar duration separately. Revisit the forecast after the first branch.

| ID | Parent | Depth | Outcome | Needs | Window | Hours | Status | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1.1 | 1 | 2 | Choose a measurable pace | — | W1 | 1–2 | checked | [review](../../evidence/production/spells/overnight/fast-run/receipt.md) |
| 1.2 | 1 | 2 | Bind pace to the active campaign | 1.1 | W2 | 1–3 | checked | [review](../../evidence/production/spells/overnight/fast-run/receipt.md) |
| 1 | root | 1 | Approve the exploration timing contract | 1.1 1.2 | W3 | 1–2 | checked | [review](../../evidence/production/spells/overnight/fast-run/receipt.md) |
| 2.1 | 2 | 2 | Apply one continuous animation scale | 1 | W4 | 2–4 | checked | [review](../../evidence/production/spells/overnight/fast-run/receipt.md) |
| 2.2 | 2 | 2 | Preserve Stop and rule outcomes | 2.1 | W5 | 2–4 | checked | [review](../../evidence/production/spells/overnight/fast-run/receipt.md) |
| 2 | root | 1 | Join pace and interruption behavior | 2.1 2.2 | W6 | 1–2 | checked | [review](../../evidence/production/spells/overnight/fast-run/receipt.md) |
| root | — | 0 | Accept fast exploration | 1 2 | W7 | 1–2 | checked | [review](../../evidence/production/spells/overnight/fast-run/receipt.md) |

## Work records

### 1.1 · Choose a measurable pace

- **Specific** — Specify the affected exploration surfaces, the multiplier and the unchanged movement budget. Include waypoints, manual approach and reduced motion.
- **Measurable** — Compare standard and candidate pacing on a straight route, a turn and a short stop. Require a shorter animation with the same landing, no skipped corner and reachable Stop. Save timings and the chosen scope.
- **Achievable** — Movement owner using [RoomView](../../game/minimap.js), [square movement](../../game/square-ui.js) and a synthetic clock. No prerequisites.
- **Relevant** — Resolves the speed question before changing a rule.
- **Time-bound** — W1, at implementation start. Allow 1–2 active hours including verification.
- **Execution** — Inventory surfaces reading campaign preferences. Compare effective segment durations, handling of short clips and acknowledgment stalls. Mark unsupported modes explicitly.

### 1.2 · Bind pace to the active campaign

- **Specific** — Expose effective speed and scope in setup and in-play settings. Separate stored preference from client capability and active route timing.
- **Measurable** — With A on and B off, restart and edit A. Require independent settings, accurate descriptions and baseline behavior for an older client and a missing value. Record selected and effective values.
- **Achievable** — Settings owner using [optional rules](../../game/optional-rules.js) and [host fixture](../../tests/optional-rules-host.cjs). Requires 1.1.
- **Relevant** — A player should know which campaign and movement the switch changes.
- **Time-bound** — W2, after prerequisites clear. Allow 1–3 active hours including verification.
- **Execution** — Resolve the stored boolean once per route. Explain previously inactive settings when enabling support. Apply edits to the next route only. Preserve other pending rules.

## 1 · Approve the exploration timing contract

**Integration** — Movement lead in W3. Allow 1–2 active hours. Requires 1.1, 1.2. Combine the decision record and effective settings into a single duration policy, including compatibility and motion reduction.

**Acceptance** — Pass when each supported view resolves exactly one pace, old clients keep baseline and combat costs never reference the multiplier. Save the policy table.

### 2.1 · Apply one continuous animation scale

- **Specific** — Apply the approved scale to travel and footfall interpolation without changing the number or order of acknowledged steps.
- **Measurable** — With a deterministic clock and ready replies, require scaled animation time within one frame of baseline divided by the multiplier. Verify no camera drift, step skips, extra actor loops or animation under reduced motion. Save frame samples.
- **Achievable** — Client owner using [continuous walking](continuity56.md) and the current frame clock. Requires 1.
- **Relevant** — Delivers the visible speedup without changing the world clock.
- **Time-bound** — W4, after prerequisites clear. Allow 2–4 active hours including verification.
- **Execution** — Scale the time budget once. Carry fractional progress through bends. Leave the pose at the latest permitted point if the next step has no authority.

### 2.2 · Preserve Stop and rule outcomes

- **Specific** — Compare standard and fast routes during delays, Stop, combat entry, manual approach, crossing preview and resume.
- **Measurable** — At 320 and 390 px require identical costs and committed positions for the same acknowledged prefix, zero extra submissions after Stop, and no trigger on a walk past. Record route, game-time and request deltas.
- **Achievable** — Interaction reviewer using [room travel](../../tests/room-travel55.cjs) and [steady square checks](../../tests/square-steady-ui.cjs). Requires 2.1.
- **Relevant** — Faster animation must not accelerate spending or remove cancellation.
- **Time-bound** — W5, after prerequisites clear. Allow 2–4 active hours including verification.
- **Execution** — Use a delayed reply and a lost one. Stop mid-segment and at the last frame. Restore and compare with ordinary movement, including next combat allowance.

## 2 · Join pace and interruption behavior

**Integration** — Client lead in W6. Allow 1–2 active hours. Requires 2.1, 2.2. Combine timing and Stop evidence on the same build with both preference states and an interrupted approach.

**Acceptance** — Pass when the pace improvement is measurable in animation time, latency is reported separately, and cost, camera and next decision match. Save an annotated timing trace.

## root · Accept fast exploration

**Integration** — Integration owner in W7. Allow 1–2 active hours. Requires 1, 2. Enable the policy on a disposable campaign and compare a complete route and restart to a second baseline campaign.

**Acceptance** — Pass when the advertised pace works, Off restores the old pace, and no movement grant, extra charge or save change appears beyond the preference and normal journey. Archive the settings and movement comparison.

## Automation and continuation

**Automation.** 1.1 and 2.1 can share a deterministic frame sampler. 2.2 and root can compare identical acknowledged prefixes across delays, actor switches and cancellations. Human judgment remains useful for the pace choice and ease of stopping.

[Overnight review](../../evidence/production/spells/overnight/fast-run/receipt.md). 7/7 checks accepted. Exploration speed doubles. Rules, time, route endpoints and the Stop window stay unchanged. Reduced motion skips interpolation.
