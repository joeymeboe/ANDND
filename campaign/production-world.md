# The Lantern Watch

The browser story is retired. Keep the fixture for deterministic authoring checks only. This original example uses the [world writer](../game/dm-world.js), [local dialogue](../game/dm-narrator.js) and [2014 rules](../game/dm-rules.js). It needs no server, account, model or phone build. The pier, workshop and light are story locations. Travel is a choice with a cost in watches.

The former preview compared what Mira and Ison knew. Its private remark review supported Back, Discard and Confirm. Binding promises required confirmation. The journal tracked cargo and progress for each traveler. Changes of leader and time came from explicit decisions.

Preserve historical browser slots under `andnd.lantern.preview`. They used two different fixed seeds and stored typed remarks in plain text. Clearing local storage can erase these records. They were separate from app saves.

## Desktop handoff

From the project root, run `node campaign/production-world.cjs` to list initial choices. Pass a sequence of visible action IDs, such as `node campaign/production-world.cjs ask promise confirm out`, to inspect the result. The command never writes a play.

The authoring check evaluates fixture data with `DMWorld.compile(scenario)` for a trusted synthetic example. Use the [fixture](production-world-fixture.js) as a worked schema. It supplies versioned identities, explicit reciprocal links or a one-way declaration, a roster with rules sheets, goals, released claims, typed effect lists, deadlines and ranked outcomes. The compiler rejects unknown operations and broken references. Distinct ranks decide event order and which competing outcome wins. Time stops when the writer encounters a required answer. Scheduled work cannot create another schedule. The supported action check is one 2014 d20 with no additional resource costs.

- `game.create(play, seed)` returns an immutable local state. Keep that state and the scenario inside the game writer.
- `game.view(state)` supplies visible actions, costs, active goals and a journal projection. `game.packet(state, person, {audience, topic, revision})` limits testimony to a current speaker and authorized listeners. A private remark is a report of speech. It cannot grant an item, a roll or an objective.
- `game.request(state, id)` binds a proposed choice to the current play, actor, revision and command history. `game.say(state, person, text)` builds a private remark instead. Submit a command through one writer. A pending decision accepts only confirmation or cancellation. An identical retry applies no second effect.
- `DMWorld.writer(game, store, play, seed)` requires `store.read()` returning null or a checkpoint, and `store.commit(previousHead, nextCheckpoint)` returning true after an atomic compare-and-swap. The retired preview used Web Locks where available. Do not resume play through this authoring interface. A production store must protect the accepted head independently. A checksum beside the text alone cannot authenticate untrusted edits.
- `game.restore(text, head)` validates the expected digest, content revision, command sequence and final head. Version 1 allows 4,096 commands per play. A full campaign needs reviewed storage migration and longer sessions before adoption.

## Future authorized regional import

The [review audit](production-world-audit.cjs) accepts an item 19 review skeleton and returns counts. An internal reference or an apparent destination confers no permission to play. No source prose, private region IDs or raw skeleton belongs in the browser.

Only for input validation, the trusted desktop owner may exercise [connect](production-world-import.cjs) with three independent inputs. The first is the approved scenario JSON text. The second is a grant document containing `format: 1`, `authority: "approved-for-play"`, the source revision digest, campaign ID, revision, scenario digest in `basis`, a complete regional inventory and an empty unresolved list. The third is the owner's separately retained SHA-256 of the grant in Area canonical form. Never accept the expected digest from the same untrusted input.

The [import test](../tests/production-world-import.cjs) shows the exact grant shape. It names each region, entrance and revision, each directed route with both endpoints and its reverse declaration, each quest revision, and the complete person, faction, event and outcome sets. A missing neighbor, changed story, unresolved obligation or unapproved grant fails before a game is returned. The authority that supplies the grant remains responsible for content review and for obtaining an approved scene and encounter handoff. This boundary does not authorize source pages, synthesize missing maps or grant release rights.

## Reproduce the checks

Use `node tests/production-world.cjs` for the original scenario and `node tests/production-world-import.cjs` for grant checks. The historical browser test exercised a retired preview and cannot certify gameplay. Rerun only affected checks. See the [production index](../design/production/README.md).

## Conversation journal

The historical phrasing selector chose between two approved lines without question or claim text. Both paths offered the same choices. Changing the speaker cancelled delayed answers. The journal recorded recent replies for the active traveler.

The retired preview stored public story progress and private remarks in this browser profile. Use synthetic dialogue only. Browser storage is neither encrypted nor a durable production archive.

## Paired map and story exercise

[The Post Road adapter](production-world-post.cjs) projects a small original courier quest over the [four-room public map](../evidence/production/06/Post-Road.andnd). It accepts only that area digest. It has no import, provider or live-save path. The historical `tests/production-world-post.cjs` exercise covered the [three routes](../evidence/production/25/post.log).

The retired adapter took a synthetic play name and a positive seed. Only its projected view was public. A pending journey used the reader’s confirmation and cost. The selected traveler stayed with the party. The one-way lift required a route home.

The game reader supplies elapsed seconds and positions. Crossings, fare payments and turns back follow its ordinary receipts. Only elapsed time advances the second clock. An interruption never credits arrival. World events at a deadline run before handing in a delivery at that instant. A faction can spend a resource without revealing its private report to the party. The ending records success or failure after returning home. The underlying map stays unchanged.

Keep one private checkpoint from `save(state)` with a separately trusted head. A store must preserve both atomically and enforce the current writer. The historical restore exercised both projections. Preserve those records for compatibility review. A duplicate acknowledgement of the last command returns the current state. An older or conflicting command is refused. The [paired replay test](../tests/production-world-post.cjs) uses isolated in-memory checkouts and includes five portable reader restores. This adapter has no Android UI, separated-party handling or general regional authoring permission.

## Reader handoff and quest questions

The [witness reader](dm-witness.js) uses a version 1 packet. Call `prepare(game,state,person,question,options)` at the trusted writer. Give the local renderer only the returned text and an independently retained expected binding. Use `read(text,expected)` to reconstruct the response. Send its Area canonical form back through `receive(game,current,person,question,options,reply)` immediately before display. Never accept a caller's expected digest as authority. The renderer has no permission to change the game. Discard the answer when the active play, branch, listener, topic, revision or traveler changes.

The historical Lantern Watch fixture tested “What are my goals?”, “What am I carrying?” or “What should I do next?” The journal labels these answers and draws them from the current traveler’s visible goals, gear and choices. It ranks visible action labels by overlap with goal words. A suggested choice leaves the decision with the player. The journal also displays these suggestions directly. A changed revision removes earlier suggestions from the active list. Looking at an old reply never executes it.

The [fresh-process test](../tests/production-dm-witness.cjs) uses three separate Node processes. The middle process receives only local synthetic packets. The final process compares them with the game after a cold restore.

```sh
node tests/production-dm-witness.cjs --provide | node tests/production-dm-witness.cjs --consumer | node tests/production-dm-witness.cjs --check
node tests/production-dm-objectives.cjs
```

## Read-only consumers for the public 0.26 fixtures

[Watch on the Post Road](dm-clock.cjs) projects a new timed objective from the optional public regional example. Keep the verified slot and its expected `Area.hash(Area.canonical(slot))` digest at the writer. A digest supplied by the person making a request cannot authenticate a save. The host supplies the current actor and reads the current revision again before presenting an answer.

- Use `objective(slot, head, viewer)` to obtain only that traveler’s current goal and journal. Use `answer(slot, head, viewer, text)` for questions such as “How much time do I have?” and “What is next?” A null return means this reader has no answer. A validation error invalidates the request.
- Reserve `project(slot, head)` for internal clock comparisons. It contains unobserved events. Never put it into a player panel, a model prompt or another actor’s packet.
- The projection replays a committed inspection, the deadline and the actual victory audience. It has no independent clock or save. The last local event is at 120 seconds. Read total game time from the original writer even after that event.

The [clock test](../tests/production-dm-clock.cjs) includes two cold-restored outcomes, a solo journal, a prior draft, cancellation, interrupted rest and a separate traveler. The public quest is a desktop exercise. Neither the service nor the APK receives these additions.

The Bell Lane [witness adapter](dm-transactions.cjs) takes `consumer({Explore, BellSave}, current)`. The trusted callback supplies the active slot, writer, epoch, observer, additional audience and committed save head. Keep the value from `prepare()` with the request. Use `summary(expected)` only on the same revision, owner and audience. The [audience test](../tests/production-dm-transactions.cjs) checks that a report can reach a listener without the underlying trade details. Balances and automatic settlement require the full authoritative ledger.
