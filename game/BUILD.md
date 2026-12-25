# Rebuilding the demo

## Adventures

Run `node campaign/export-area.cjs | cmp - game/ferry.json` to check the reviewed public conversion. The offline build reads that JSON, [Beacon Watch](../campaign/square.json), the [Floodgate story](../campaign/lockhouse-story.json) and its [measured map](../campaign/lockhouse-map.json). It does not scan private content or require access to source volumes. Those demo inputs no longer belong to the release. Consult the [architecture audit](../design/production/architecture-audit.md). Use [the content contract](../campaign/area-format.md) for independent documents.

[The importer](area.js) checks the entire document before preview. AreaPlay was a demo writer. Its control path is retired. [The reader](area-ui.js) uses an actor-specific projection, [a bounded offline interpreter](area-dm.js) and [a two-generation vault](area-store.js) with a distinct storage namespace. Never read a private slot in a public test. Use an isolated browser profile or disposable emulator.

## Offline DM and receipts

[Story](area-dm.js) and [map](dm-tactics.js) proposals are checked against the selected actor before any cost. [The tactical panel](dm-tactics-ui.js) persists drafts and confirmations. [Slot replay](area-store.js) checks each committed action and binds it to the correct map revision. Upgrading an existing save preserves the prior interpreter and dice versions for historical entries. The [desktop adapter](../campaign/dm-host.md) is separate from the Android asset list.

Run `node tests/dm-host.cjs`, `DM_FRESH=1 node tests/dm-journal.cjs` and `python3 -B tests/dm-bridge.py` for provider mocks, independent recovery and the disposable SQLite exercise. Run `node tests/dm-story-ui.cjs`, `node tests/dm-tactics-ui.cjs` and `node tests/square-handoff-ui.cjs` with Playwright for phone-sized fixtures. Keep private visit tests out of public builds.

## Bell Lane quest

The retired Bell Lane demo coordinated dialogue, all three trail routes, combat, journal and settlement. The campaign save uses two generations with a revision check and a verified readback. Browser saves use `andnd.bell.v1.0` and `andnd.bell.v1.1`. In the Android app, [BellDisk](../android/src/io/joey/briarwick/BellDisk.java) persists these slots synchronously. Keep the old street, layout and practice keys for upgrades. Only import a street record on first creation.

Run `node tests/bell-replay.cjs` and `node tests/bell-combat.cjs` for storage, decision and combat recovery. Run `bash tests/independent.sh --browser` for the offline browser suite. [The quest test](../tests/bell-ui.cjs) writes screenshots under `BELL_SHOTS` when set, and [the startup test](../tests/bell-startup.cjs) covers an active practice save, interrupted movement and storage failure.

## Street party in 0.14

[StreetParty](street-party.js) draws from the current quest and projects the companion’s touch target. [Navigation](navigation.js) calculates the same formation during a walk and when [Explore](explore.js) saves it. A name or model tap opens the existing character sheet. Leave the camera and animation out of the saved state. Check [positions](../tests/street-party.cjs), [touch and reload](../tests/street-party-ui.cjs) and [an Android upgrade](../tests/android-follow.cjs). On a cold WebView launch, check that the street controls appear only once above the 3D view.

## Interaction consistency in 0.13

Follow the [interaction checks](../design/interaction-consistency.md). Add pick volumes beside the corresponding model in [Interiors](interiors.js). The lens projects a tap into the current scene, with floor centers reserved for movement. [ExploreUI](explore-ui.js) sends each object tap through the same live button as its accessible label. Pointer release identifies the object on the original canvas. The native click commits that action once, so the same tap cannot activate a new screen or swallow a quick follow-up tap on Stop. Direct actions must still pass the quest controller and save validation.

Use [the touch route](../tests/transitions-ui.cjs), [exploration checks](../tests/exploration.cjs), [Mara’s dialogue](../tests/mara-delivery.cjs) and [Android upgrade](../tests/android-transitions.cjs). A closed ordinary door opens on arrival. Cancelling earlier leaves the latch alone. The street pose on exit always uses the bakery landing, including for older saves.

## Movement and camera controls in 0.12

From 0.17 the [joystick](joystick.js) uses the existing street preference only on Bell Lane. Grid movement uses taps, including in the bakery and loft. The [steady camera check](../tests/square-steady-ui.cjs) measures fixed points and board bounds before, during and after a walk or Stop. Test with the old joystick preference enabled. The optional bakery destination is part of the saved walk. When the party reaches the entrance, [Explore](explore.js) opens the door and enters in the same revision. Camera focus is local view state and never consumes a turn. Keep the street following the hero and preserve the original coordinates for existing combat saves.

Run [controls-ui](../tests/controls-ui.cjs), [interior-controls](../tests/interior-controls.cjs) and [board3d-camera](../tests/board3d-camera.cjs) through the browser suite. [Android checks](../android/README.md#runtime-checks) cover a real WebView upgrade.

## Exploration and 3D maps in 0.11

[Explore](explore.js) upgrades safe v3 scenes to v4 in memory. The retired Bell Lane writer committed each action, its actor, pending movement, clock, inventory, surviving opponents and witnessed facts together. Acknowledging a new victory returns to the cleared board. Only a tower arrival changes the search to a discovery. The existing save origin and two generations stay in place. Saves beyond v4 stop the reader.

[Board3D](board3d.js) shares the original WebGL scenery and models with the street renderer. It adds 3D mill geometry and projects touch targets from the same camera. [Interiors](interiors.js) builds the rooms and tower. The tap layer handles input and labels. Both exploration and combat use [the map engine](tactics-map.js) for legal cells.

Keep earlier saves and signed proof intact. Never reconstruct a playable client from archived inputs.

## Party encounters in 0.10

[Tactics](tactics.js) processes initiative, individual turns, actions, effects and recovery. [Map queries](tactics-map.js) supply both maps, movement, cover and automated opponent choices. [The phone board](tactics-ui.js) sends intents through BellQuest and restores the saved decision. The v3 reader preserves active v1 and v2 solo duels or detours until settlement. The original duel notes below describe that compatibility path.

Run `node tests/tactics.cjs`, `node tests/tactics-map.cjs` and `node tests/tactics-quest.cjs` for rules, recorded replay, paths and save checks. Set `TACTICS_TRACE` to an output file to retain synthetic inputs and dice. For archive checks include 0.9 alongside the 0.6–0.8 HTML fixtures described in [character rules](../design/character-rules.md). Use `bash tests/independent.sh --browser` to exercise the built quest including the party touch interface.

## Characters and party

[Characters](characters.js) validates a draft and derives the rules profile shared by [the sheet](character-ui.js), conversation and [combat](wolf-duel.js). [Party](party.js) owns membership, skill rolls, rests and milestone state. The v2 payload stays in the same two slots. A v1 load creates the original wizard in memory and preserves the pending choice until a player action writes the next revision. Do not convert the WebView origin or replace the signing key.

See the [worked examples and original APK replay instructions](../design/character-rules.md). Run `node tests/characters.cjs`, `node tests/party.cjs` and `node tests/character-combat.cjs` for model coverage. The browser suite includes creation, equipment, sheet comparisons, combat for both classes, the detour, recovery and advancement. Current evidence is under `evidence/characters/`.

## Wolf duel

A pre-0.10 save may contain an old wolf encounter. Preserve its data without restoring the demo. The [rules](wolf-rules.js) use the [spell catalog](spell-data.js), [filters and costs](spell-practice.js) and [combat drawer](spellbook.js). The 5-ft grid uses a Medium one-hex wolf with [dire wolf statistics](https://www.dndbeyond.com/monsters/16841-dire-wolf). The controlled hero acts first. See the 2014 [combat](https://www.dndbeyond.com/sources/dnd/basic-rules-2014/combat), [spellcasting](https://www.dndbeyond.com/sources/dnd/basic-rules-2014/spellcasting) and [spell descriptions](https://www.dndbeyond.com/sources/dnd/basic-rules-2014/spells) used for this encounter.

`node tests/wolf-rules.cjs` verifies deterministic die streams.

## Release scope

The previous web build was a release input. Preserve retired-mode data. Neither a historical build nor an isolated browser run certifies the current game.

## Release build

Use the project root as the working directory. All source assets needed at runtime are bundled locally. The HTML and APK are build products.

1. Optional, regenerate `game/scene.bin` and `game/scene.json` together using `blender -noaudio -b --factory-startup --python-exit-code 1 -P game/export.py`. The included export used Blender 5.3 with 64 samples. The original street and character generators are in `art/`. Export metadata gives triangle ranges, light positions and mesh bounds. The flat triangle buffer stores three little-endian 32-bit XYZ coordinates and four normalized RGBA bytes per vertex. The included Blender scene is the earlier exploration study. The exporter runs the procedural scripts directly.
2. Web assembly and Android packaging are held for [architecture review](../design/production/architecture-audit.md). Preserve the original signing certificate and all source assets.
4. Run `node tests/math.cjs` for path and projection checks. With Playwright and Chromium available, set CHROME to the Chromium executable and run `bash tests/run.sh` from the project root to exercise the offline UI. Tests write local evidence and drafts.

5. Run `node tests/visibility.cjs` and `blender -b --factory-startup -noaudio --python-exit-code 1 -P tests/visibility.py` for 57,600 sight lines against the exported scene. This samples hero and baker visibility at four heights across 7,200 camera and player configurations. Each hidden house is replaced by an opaque black foundation. For a future campaign, load undiscovered interiors separately from this outdoor scene.
6. The [Android guide](../android/README.md) records identity and storage requirements. Release authorization is separate.

The 3D renderer uses WebGL 1. The host declares OpenGL ES 3.0. WebView local storage retains camera preferences. The Android quest uses BellDisk. Cinzel is distributed with its [SIL Open Font License](Cinzel-OFL.txt).
