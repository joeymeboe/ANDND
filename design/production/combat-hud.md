# Option B · Phone combat

December 16, 2026 · Revision 1 · Brain Tree XX · N = 4, M = 2 · 16 leaves, five integrations, 21 nodes. Joey selected [Option B](../../evidence/production/combat-hud/design/option-b.png) and requested implementation. The [design brief](../combat-ui.md) and existing 0.119 House reader are inputs.

**Complete** · [Android 0.120 receipt and captures](../../evidence/production/combat-hud/r1/receipt.md) · [Automation by task](../../evidence/production/combat-hud/r1/automation.md). All 16 leaves and five integrations accepted. Phone pickup remains external.

## Shared contract

1. The shared reader in campaign/session-desktop40.cjs optionally emits view.combat = `{v:1,round,active,order,units,grid?,moves,targets,end?,reaction?}` for a current House encounter. active is the turn unit ID. order is an array of unit IDs. units is an array of `{id,name,side,role?,hp?,max?,move?,q?,r?}`. IDs are hero, ally, guardian or enemies. side is party or enemy. move is remaining feet when known. Grouped foes share one card, with no invented HP or coordinates. reaction is an optional boolean. Use current view.actor as decision maker. No source IDs, hidden positions or unrevealed stats. grid when measured is `{cells:[[q,r],...]}` of playable board squares. moves is an array of `{q,r,id}`, targets an array of `{unit,id}`, end an optional offer ID. Each id here must be a current view.actions[].id. No rule or journal changes.
2. game/combat-tracker.js and .css own `CombatTracker.mount(host,{v,select,play,photos,models})` returning `{highlight(id),dispose()}`. Host is a div spanning the full viewport width at top, around 100 CSS px high at 390. It includes location, round, initiative cards with current turn and HP, and reaction or decision cues. select(unitId) only changes selection. Prefix ct-. Support 320/390, use existing portrait helpers if useful.
3. game/combat-stage.js and .css own `CombatStage.mount(host,{v,select,move,models,camera})` returning `{highlight(id),dispose(),reset?(),toggleGrid?()}`. Host is a full-width flex child with min-height:0, position:relative, remaining space between header and sheet. Draw tactical diorama, selectable active and target figures, and offered movement. select(unitId) only changes selection. move(offerId) invokes parent. Grouped or unmeasured encounters get an attractive nonspatial combat composition without a fictional grid. Prefix cs-. Use actual character appearance and Option B palette. Avoid duplicate controls. No global events after disposal.
4. game/combat-hud.js and .css with session-ui.js and build.cjs own the screen, actions, panels, pending controls, detail text and integration. The coordinator owns pins, existing reader wiring outside session-desktop40, acceptance, logs and release. All UI is ordinary local game code. Children never submit commands themselves. The session resolves all IDs against the active view. Use existing previews, roll and confirmation flows. Back dismisses panels first. The complete text view remains available if there's no projection or a renderer fails.

## Execution record

Deliver a playable phone turn from the existing House reader, preserving party control, action costs, decisions, saves, offline resolution and exploration. The illustration guides layout. Board coordinates and actions always come from the current turn. No rule expansion, rewrites of encounters, new save fields or live provider tests. Four writers own separate files as above. Each hands evidence to Chat 1 for acceptance. Public fixtures only.

**Uncorrected planning allowances** in active minutes, approximate given GPU and worker variability. Four branches start together from the contract. Within each branch start at contract availability or immediately after the listed blocking predecessor, and finish within the row allowance. Elapsed equals active per row absent interruptions. Other branches are reference inputs until root. No fixed deadline. Parent allowances follow the same convention. The integration run excludes the external wait for the phone. Test evidence is recorded by branch below. Use `tools/automation.py combat-hud` with the same IDs.

| ID | Specific | Measurable | Achievable | Relevant | Time-bound | Execution |
|---|---|---|---|---|---|---|
| 1.1 | Project board order, round, actor and visible units into the reader | Compare armor fixture against board order and movement, record assertions | Reader writer, current state and square adapter, start | Makes initiative and reaction ownership truthful | 4 min | Complete · Public tactical order, HP and movement matched |
| 1.2 | Join scene intents to legal cells, target IDs and End | Resolve each emitted ID to the corresponding live aim, record fixture result | Reader writer, offer table after 1.1 | Keeps taps subject to the existing rules | 4 min | Complete · All move, target and End IDs checked |
| 1.3 | Map aggregate fights to one enemy card | Group fixture must omit enemy HP, positions and grid, capture result | Reader writer, party sheets after 1.2 | Retains meaningful play off grid | 3 min | Complete · Grouped roster and omitted positions checked |
| 1.4 | Bound optional data to the current decision and reader | Reject stale stamp and mismatched list, hide invisible coordinates, check no mutation | Reader writer, fixture after 1.3 | Protects saves and hidden facts | 4 min | Complete · Stale stamp, action drift and unseen unit checks passed |
| 2.1 | Build place, round and ordered portrait strip | Inspect header and card sequence against fixture order in capture | Tracker writer, contract and phone CSS, start | Keeps the next turn visible | 3 min | Complete · Header and initiative matched across both widths |
| 2.2 | Add actor portraits, foe art and health bars | Inspect visible health ratios and unknown-health omission in fixture | Tracker writer, appearance helpers after 2.1 | Distinguishes the combatants | 4 min | Complete · Both party portraits, enemy and known HP bars checked |
| 2.3 | Separate active marker, responder and selected unit | Select an inactive card and check unchanged current turn and accessible selection | Tracker writer, DOM callbacks after 2.2 | Avoids accidental commands | 3 min | Complete · Selected unit changed without submitting a choice |
| 2.4 | Fit phone widths and accessible names | Record 320 and 390 checks for unclipped controls and readable names | Tracker writer, disposable browser after 2.3 | Preserves map space | 3 min | Complete · Long labels, large text and both normal widths checked |
| 3.1 | Convert measured cells into a landing diorama | Compare playable locations with the six-cell fixture and capture scene | Stage writer, RoomOrbit and contract, start | Makes real movement legible | 6 min | Complete · Six squares recorded in the real worker journey |
| 3.2 | Draw miniatures, foe and turn and selection rings | Check visible figures against occupied cells and inspect capture | Stage writer, RoomHero after 3.1 | Links tracker and map | 6 min | Complete · Three figures, selection marks and active pointer visible |
| 3.3 | Wire cell taps, recenter and grid control | Select a unit without spending and dispatch one legal move per tap, record browser check | Stage writer, current move IDs after 3.2 | Offers direct movement without extra choices | 5 min | Complete · Projected tap moved Ash to the offered square |
| 3.4 | Provide grouped scene and dispose old rendering | Verify no movement for grouped foes and old canvas retired on turn replacement | Stage writer, lifecycle hooks after 3.3 | Supports both encounter families | 4 min | Complete · Grouped composition checked and one stage survived turn change |
| 4.1 | Mount tracker, scene and target sheet in session | Check full screen with current actor and no duplicate text page in capture | Chat 1, session renderer and contract, start | Replaces the text-only turn | 6 min | Complete · Built the full screen in session-ui.js and combat-hud.js |
| 4.2 | Bind selection, action cost, Dodge, More and End to current offers | Compare IDs to the live buttons and observe one dispatch for one tap | Chat 1, current decision after 4.1 | Keeps common actions within reach | 5 min | Complete · Confirmed matching attack, move and End through the session |
| 4.3 | Preserve full actions, rolls, journal and Back | Exercise drawer return and a real decision, check available choices and no duplicate roll | Chat 1, existing controls after 4.2 | Keeps less common turns playable | 5 min | Complete · More, Back, journal and decision controls checked |
| 4.4 | Package the client and document the phone journey | Capture widths 320 and 390, verify actions fit and turn change preserves UI | Chat 1, Chromium and app build after 4.3 | Makes the design reproducible | 5 min | Complete · Phone captures saved from tests/combat-hud.cjs |

## Integrations

Each row blocks on all listed children. A failure reopens the smallest affected child and its ancestors. Reuse unchanged evidence. The first four rows include each writer's handoff check. Chat 1 folds acceptance into the shared phone journey.

| ID | Inputs | Method and pass condition | Owner and window | Evidence and status |
|---|---|---|---|---|
| 1 | 1.1, 1.2, 1.3, 1.4 | Run public projection assertions and compare worker prefix with reader | Reader writer, 2 min | Complete · Projection fixture passed, prefix pinned |
| 2 | 2.1, 2.2, 2.3, 2.4 | Mount both rosters and verify order, selection and responsive layout | Tracker writer, 2 min | Complete · Tracker phone checks passed, including grouped HP omission |
| 3 | 3.1, 3.2, 3.3, 3.4 | Compare rendered units and movement callbacks for measured and grouped views | Stage writer, 3 min | Complete · Measured tap and grouped composition checks passed |
| 4 | 4.1, 4.2, 4.3, 4.4 | Join session, decision controls and build, check current offers and restore | Chat 1, 3 min | Complete · Real offline journey advanced from revision 11 to 17 |
| root | 1, 2, 3, 4 | Run the shared offline phone journey, inspect Option B and validate sibling reader, publish one matching build after acceptance | Chat 1, 6 min plus external phone pickup | Complete · Desktop release120a active, Android 0.120 published once |

## Integrated handoff

The 21-node shape, all five SMART columns, execution records, child lists and blocking links were checked for completeness and cycles. The planning allowances total 70 active writer-minutes before integrations, with each branch independent. The five joins add 16 active minutes. These are uncorrected allowances. With four writers in parallel the uncorrected elapsed allowance is 30 minutes before external pickup. No per-task actual timing or usage savings were measured.

1. [Reader](../../campaign/session-desktop40.cjs) and [projection test](../../tests/combat-projection.cjs) · 1.1–1.4. Current House offers provide all button authority. The phone worker uses the same reviewed prefix.
2. [Tracker](../../game/combat-tracker.js) and [styles](../../game/combat-tracker.css) · 2.1–2.4. Exploration supplies cached faces. The tracker distinguishes turns, responding actors and selected targets.
3. [Scene](../../game/combat-stage.js) and [styles](../../game/combat-stage.css) · 3.1–3.4. Grid, camera and selection follow the actual combat board. Grouped encounters have no positions. Decorative scenery does not change the underlying House survey.
4. [Panel](../../game/combat-hud.js), [styles](../../game/combat-hud.css), [session](../../game/session-ui.js) and [phone journey](../../tests/combat-hud.cjs) · 4.1–4.4. A short attack caption is available only for a simple current attack against one identified guardian. Other choices retain all qualified cost and target text. Future work could extend the same journey to rare reaction and spell branches.

## Combat feedback

Implemented for [Android 0.122](seamless-combat.md), separate from the completed 0.120 release. Keep the latest result above the actions without resizing the map. Use the same two lines in the [Game Log](#game-log) so players can inspect a result after the turn ends.

1. Show who acted, the target and the attack or spell name. Tap a spell name for a short, reusable description.
2. Show **Attack · Hit** or **Save · Failed**, followed by the final damage and type if damage was dealt. Handle misses, critical hits and successful saves the same way. Omit the damage field when no damage was dealt. Keep non-damage effects in the details.

Tap the outcome to see the original dice, bonuses, penalties and total, including advantage or disadvantage and the DC for saves. Tap damage to see the dice, modifiers and any resistance or other adjustment leading to the final amount. Use the recorded resolution for every detail. Never show enemy AC or before-and-after HP in the result or its pop-ups. [Enemy health bars and the separate numeric HP option](../../ROADMAP.md#priority-4) are tracked as #46 and #47.

### Game Log

Implemented for both [exploration](object-menu.md) and combat. Use **Game Log** for the window title and accessible name of both journal buttons. Every entry point opens the same window and chronological history for the current campaign.

- **Always available.** Keep the full-size journal icon in the same position on the right edge of the screen during exploration and combat. Tapping it opens the Game Log directly.
- **During combat.** Add a second copy of the journal icon inside the far right edge of the combat message box above the actions, with the persistent button in its usual corner. Size the icon to one line of text and give it a larger invisible tap area that clears tappable results.
- **When combat ends.** Hide the combat message box and its small shortcut. Close the scrolling log if open. Keep the right-side journal button in place so the player can immediately reopen the full history, including the final result.

- Open a compact, scrollable window over the map. Use a **partially transparent dark background** so scenery remains visible through the panel. Keep text, buttons and links fully opaque. Scrolling inside the window must never move the camera or the party. Close or Back returns to the exact view and selection.
- Start at the newest entry. Scroll up through earlier fights, exploration and previous sessions. Follow new entries only while already at the bottom. Preserve the reading position when inspecting a roll or spell.
- Include all player-visible interactions in order, including movement, pickups, dialogue, checks, room transitions, combat starts and ends, turns, attacks, saves and effects. Keep roll, damage and spell details tappable after combat. Preserve repeated actions as separate events. Exclude unrevealed game state.
- Keep one history across modes, party control changes, save/resume and offline sync. Load older entries on demand. Record a shared event once, even when both party members witnessed it or a synced action is replayed.

**History source.** The older 12-line character journal remains separate. The [House reader](../../campaign/dm-house43.cjs) rebuilds public rows from verified commits within reply space. The [Game Log](../../game/game-log.js) stores those entries locally and pages older entries on demand. [Test and release limits](../../evidence/production/seamless-combat/receipt.md).

**Acceptance example.** Pick up a candlestick, then enter combat and scroll back to the pickup after more than 12 messages. Attack the animated armor. After returning to exploration, inspect the same attack roll and damage. Resume offline and reconnect. Both entries should remain in order, once each, from every log button.
