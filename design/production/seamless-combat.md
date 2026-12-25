# Seamless combat and Game Log · Brain Tree XX

December 16, 2026 · Revision 1 · Plan and execute. N = 4, M = 2. The four branches own the room, turn rules, result data and shared log respectively. All 16 leaves and five integrations are expanded. The helper returned 21 nodes. This is the governing record. [Option B](combat-hud.md#combat-feedback) and [exploration](object-menu.md) supply design inputs. They remain historical releases.

Keep the House scene on screen from exploration through initiative and back. Retain camera orientation, scale, projection, manual pan and controls. Permit translation to follow the active actor. Put the existing tracker and actions around the map. Resolve legal movement on connected terrain and show only witnessed information. Make hits, saves and resulting damage inspectable in two lines above actions. Keep the translucent Game Log available in either mode and preserve it offline. The health options in #46 and #47 remain separate. No provider calls, private saves, new models or edits to the 3D renderer. Use disposable House journeys, preserve existing saves and publish one compatible signed Android update through the normal channel.

## Agreements and schedule

The coordinator owns the public view, save compatibility gate, client wiring, release and integration. Spatial owns the encounter map, feedback owns calculation receipts, gamelog owns the history window and client store. New scopes are project work outside the previously adopted queues. The House observer translates private cell triples to relative floor cells. Only current action IDs authorize a move. The map belongs to RoomView. Hide exploration actions in combat. No invented coordinates for unpositioned groups. Combat feedback returns ordered visible events and display results via timeline(rows). Each gameLog group carries a revision and ordered rows of display text or a structured title, kind, outcome, roll, damage, breakdown, effect and optional spell and summary. The client stores each entry by campaign, revision and ordinal. Do not send raw saved commands. Reuse existing event audience checks, protect hidden terrain and support old replay. Check restored and fresh fights independently.

Each ID gives its parent by stripping the final component. Single numbers belong to root and have depth one. Leaves have depth two. All deadlines below are **uncorrected**, approximate active minutes from the named prerequisite, with no user deadline. Four lanes run in parallel using the contracts above as reference inputs. Entries in each lane run in order. Acceptance of each join requires its four children, then root runs after all joins. Cross-lane runtime verification is at root. Active work and elapsed duration differ, with host permissions and physical delivery outside the estimate. Keep only targeted offline checks and capture evidence under [seamless-combat](../../evidence/production/seamless-combat/). Record timing only if measured.

| ID | Specific | Measurable | Achievable | Relevant | Time-bound | Execution | Status |
|---|---|---|---|---|---|---|---|
| 1.1 | Project the House scene under combat and pending actions | Compare scene and actor frame with exploration, no leaked exits | Coordinator, House reader and RoomView | Continuous map | Ready, 9–20 | Trace, attach frame, inspect fixture | Complete |
| 1.2 | Reuse the exploration viewport and lens on HUD change | Same drawing surface, scale, orientation and pan across decisions | Coordinator after 1.1, existing scene controls | No camera jump | After 1.1, 12–30 | Isolate controls, retain surface, compare | Complete |
| 1.3 | Overlay tracker, moves, selectable units and actions | Tap a legal move and attack in the room, no free exploration | Coordinator after 1.2, Option B | Playable turn | After 1.2, 10–24 | Bind scene taps and inspect current IDs | Complete |
| 1.4 | Supply history on resume and delta on actions | Visible rows arrive in order after replay, no duplicate action | Coordinator after 1.3, committed event stream | Shared feedback | After 1.3, 6–12 | Project, bound and inspect groups | Complete |
| 2.1 | Bind actual party and armor positions to surveyed cells | Compare new trigger and legacy start, old save still replays | Spatial, existing board and survey | No teleport | Ready, 8–18 | Bind, initialize, compare | Complete |
| 2.2 | Permit connected paths, passages and stairs | Show valid path and spent movement, blocked links refused | Spatial after 2.1, House adjacency | Legal retreat | After 2.1, 10–25 | Build graph, exercise moves | Complete |
| 2.3 | Resolve sight, range, interruptions and enemy pursuit | Check occlusion, legal pursuit and movement cost in fixture | Spatial after 2.2, tactical rules | Coherent enemy turn | After 2.2, 10–25 | Route checks through graph | Complete |
| 2.4 | Carry authoritative cells back into exploration | Replay and exit agree on final actor position | Spatial after 2.3, saved board | Continuity | After 2.3, 8–18 | Sync members, restore, compare | Complete |
| 3.1 | Collect hit and miss outcomes from rolls | Inspect actual d20 and bonuses, no enemy AC | Feedback, existing tactics | Explain attacks | Ready, 7–16 | Extract, format and compare | Complete |
| 3.2 | Project saves and damage arithmetic | Check dice, DC, modifiers and mitigation where present | Feedback after 3.1, receipts | Explain effects | After 3.1, 8–22 | Trace final amounts against rolls | Complete |
| 3.3 | Interleave visible outcomes with House events | Ordered fixture covers enemy actions and grouped or terminal events | Feedback after 3.2, House events | No lost outcomes | After 3.2, 8–18 | Filter and compare public results | Complete |
| 3.4 | Provide local spell summaries | Inspect a spell result and readable summary offline | Feedback after 3.3, spell data | Tappable names | After 3.3, 4–12 | Reuse text and verify fallback | Complete |
| 4.1 | Store one chronological campaign log | More than 12 messages survive reload without duplicates | Gamelog, local browser storage | Persistent history | Ready, 6–16 | Append by revision and compare | Complete |
| 4.2 | Open a small translucent scrollable panel | Background alpha below one, text opaque, reading position held | Gamelog after 4.1, DOM | Keep map visible | After 4.1, 5–12 | Render and scroll with incoming rows | Complete |
| 4.3 | Reuse interactive two-line results | Tap roll, damage, spell and no-damage cases in fixture | Gamelog after 4.2, display contract | Fast feedback | After 4.2, 6–14 | Bind details and close back to row | Complete |
| 4.4 | Connect persistent and compact icons | Both open same history, exit closes panel and leaves persistent button | Gamelog after 4.3, HUD host | Consistent access | After 4.3, 5–12 | Mount and dismiss through either button | Complete |

## Integration record

| ID | Inputs | Owner and method | Acceptance and output | Uncorrected active minutes | Status |
|---|---|---|---|---|---|
| 1 | 1.1–1.4 | Coordinator joins reader, camera and HUD | Assembled client with visible scene and current offers | 5–12 | Complete |
| 2 | 2.1–2.4 | Spatial exercises tactical adapter | Connected route and compatible saved state evidence | 5–12 | Complete |
| 3 | 3.1–3.4 | Feedback compares resolved examples | Public ordered explanations agree with rolls | 4–10 | Complete |
| 4 | 4.1–4.4 | Gamelog runs focused panel fixture | Persistent entries and matching buttons | 4–10 | Complete |
| root | 1–4 | Coordinator runs disposable offline journey, checks signed build and publishes once | Transitions, turn input, results, log before and after, restoration, recorded release status and automation findings | 12–30 | Complete |

## Execution checkpoint

**Complete** · [Joined evidence and release](../../evidence/production/seamless-combat/receipt.md) · [Automation report](../../evidence/production/seamless-combat/automation.md). All 16 leaves and five integrations passed within the listed scope. Desktop release122a is active. Signed Android 0.122 was published once over ZeroTier.

- Branch 1 used the same canvas through entry, a pending decision, both player turns, a camera change and withdrawal. The full-size journal stays in the exploration corner. The compact journal sits at the right end of the result above the action sheet.
- [Branch 2](../../evidence/production/seamless-combat/spatial/receipt.md) connected the measured armor encounter to witnessed terrain. Existing legacy boards keep their original movement. Group encounters without positions retain group rules.
- [Branch 3](../../evidence/production/seamless-combat/feedback/receipt.md) linked observed rolls, damage and spell descriptions. Unrecorded details are never inferred.
- [Branch 4](../../evidence/production/seamless-combat/gamelog/receipt.md) preserved 106 entries through reload. Integration added a multiple-result count on the combat shortcut and combined identical shared arrivals.
- Root verified matching queued decisions and desktop save, previous reader compatibility, signed release and the initial PUBLISHED receipt. Phone pickup remains external. No repeat delivery requested.
