# ANDND

**[Engine registry](design/engines.md)** · Find the implementation, dependencies, plans and limits of each shared system. [Live lookup and automatic refresh](tools/engine_registry/README.md)

**Windows development** · [Open the project in Android Studio](WINDOWS.md) · [Repository scope and migration](design/production/private-github-windows.md)

Clone into a short local path such as `C:\src\ANDND`, open the repository root and run **app**. The Gradle build produces **ANDND Debug** using the same game sources as the phone build. Production campaigns, saves, desktop enrollment and release credentials stay on the enrolled computer. A fresh clone can build the client and open the character creator. Playing the full campaign requires separately provisioned content.

Commit source changes on a branch. Before pushing, review the staged files and run `python -B tools/repository/check.py` with Python 3. Avoid adding local material with `git add -f`. On the enrolled Linux checkout, bring reviewed changes into a clean working tree with `git pull --ff-only`. Development builds do not publish to phones. Use the existing [Publishing Engine V2](tools/release/README.md) on that computer for an authorized playtest release.

## Historical campaign notes for 0.42

[Project log and handoff](PROJECT_LOG.md) · [Roadmap](ROADMAP.md) · [Test history](TESTING.md)

Historic artifact `ANDND-0.42.apk` · [Play and recover a campaign](campaign/session40.md) · Historic artifact `ANDND-Play.html` · [Checksums](ANDND-0.42-SHA256.txt) · [Delivery record](evidence/production/31/delivery42.log)

Open ANDND directly to [Campaign](evidence/production/31/home42.png). Choose **New campaign** to build a party or [resume a saved campaign](evidence/production/31/resume42.png). **Link desktop** connects to the offline campaign host. **Settings** controls text size and motion. **Local updates** is at the bottom of the screen on Android.

The adventure shelf, standalone quests, imports and practice screens have been retired from the app. Their existing saves remain on the device. The desktop holds the current campaign journals. A compatible saved character draft can still be used in the creator.

## Earlier releases

The paths below describe previous versions.

**New in 0.41** — Choose a level 1 Human Fighter, Rogue or Wizard in either slot. You can edit both characters before pairing. Choose **Menu → Adventures → Campaign · New or resume → New campaign**. The updated desktop host still opens your older visits. [Character choices](evidence/production/01/campaign41.md) · [Party review](evidence/production/01/preview-41.png) · [Remaining work](design/production/creator41.md)

**New in 0.40** — The desktop hosted the campaign without an API. The local fighter and wizard pilot and independent browser launcher are retired.

**New in 0.39** — During a [walk](evidence/production/31/approach39.png), tap **Stop** or **Back** to stay where you started. Turning the camera during an approach also cancels it. The [map](evidence/production/31/lantern39.png) keeps the same controls. Large restored saves and the first 3D room opened faster in the [offline browser test](evidence/production/31/profile39.log).

**Visit Bell Wharf** — Use **Adventures → Import adventure** to open [The Mill Bell · Wharf Edition](examples/The-Mill-Bell-Wharf.andnd). If a compatible character is saved, choose **Start with** and their name. The original party can play too. A Pugilist can [learn the public landmarks](evidence/production/32/wharf37.md) by spending time in town. This optional file is separate from the installer.

**Back up a play** — Choose **Adventures → Options → Manage saves**. Select the play by number, location and character, then **Export save**. Keep the matching adventure file. Each export contains readable play data. An unsaved edit after a storage warning only survives while the screen stays open. Return to the draft before leaving the game.

Open **Adventures → Beacon Watch**. Tap the [map in the top bar](evidence/production/31/yard39.png) and choose **Stairs up**. Reopen the map upstairs to see [your position and the stairs back](evidence/production/31/lantern38.png). The game remembers visited floors after a restart.

For a separate story, import [The Mill Bell](examples/The-Mill-Bell.andnd) from **Adventures → Import adventure**. A crossing, a flooded pump and a choice at the bell await. You can play with the original party or a saved [Pugilist](design/player-content.md).

## Update recovery

When storage runs short while checking a replacement installer, ANDND keeps the previously saved update paired with the right version. On restart it clears unfinished copies from its own staging area. The [offline checks](evidence/production/29/stage31.md) used full installation files and disposable saves.

The 0.31 game carries forward. Cancelling a restored move returns focus to Move. An interrupted save opens recovery at the last committed choice. Parked scenes stop drawing. [The optional Pugilist trial](design/player-content.md) adds individual kit and training choices, tool checks, two shove outcomes and more combat reactions. It covers one club at levels 5 and 6.

## Smoother stops on the grid

When you tap **Stop**, your character briefly retraces the preview to the last saved square. The camera stays still. Reduced motion skips the return animation.

The [room view](evidence/production/27/light29-room-1.png) has a clearer active ring and grid, with cover values shifted away from characters. A Medicine check now shows its result even when the ally stays down. Enabling reduced motion ends the current effect. Turning motion back on applies to new effects.

Ask DM and the board agree when a doorway is barred by an encounter. An older blocked request returns to editing. Once the way opens, confirming a crossing takes the party through exactly once.

The [seven character views](evidence/production/27/actors27.png) show the Pugilist’s stance and wraps and the rune sentinel’s crown. In **Adventures → Import adventure**, open [The Last Edition](examples/The-Last-Edition.andnd) for a three-floor print shop with a missing piece of type and two encounters. Optional imports remain separate from the installation.

Open **Adventures → Import adventure** and select [Watch on the Post Road](examples/Post-Road-Watch.andnd) to play the optional regional example. A shared clock follows the party through travel, combat and rest. A pause preserves the remaining interval and waits for your choice. [Release scope and checks](evidence/production/31/handoff26.md).

Choose **Bell Lane → Customize build → Save draft**, then **Adventures → New Floodgate with …**. Your hero travels with the party through story decisions, both fights and the ending. A separate play keeps the original party available.

Bell Lane now has a trade screen in Bags and another encounter after the level 6 milestone. The optional [Last Pump](examples/Split-Level.andnd) adventure adds terrain heights, falls and a spellcasting sentinel. Open it with **Adventures → Import adventure**. See the [playing guide](Demo.md).

Use **Menu → Export save** to keep one adventure in a file. Choose **Adventures → Restore save** to open it. Anyone with the file can read it. Only older encrypted files ask for the original password.

On square maps, active Invisibility and Fly can carry over when you withdraw. Open the map menu to check remaining rounds or end concentration.

In a scene with several people, **Ask DM → Speaking to** selects who hears the request. A 35-foot character can stand up after a knockdown and keep 18 feet of movement.

The [Pugilist trial](design/player-content.md) supports The Sweet Science at levels 5 and 6. Load the separate player pack in character creation. A saved draft can also start an independent Beacon Watch game. [Test scope](TESTING.md).

## ANDND 0.20 · Custom player options

Historic artifact `ANDND-0.20.apk` · Historic artifact `ANDND-Play.html` · [Checksums](ANDND-0.20-SHA256.txt) · [Five-phase production plan](design/production/README.md)

In a new Bell Lane character, open **Customize build → Import player options**. The [sample pack](examples/lantern-player.json) supplies eight kinds of choices for levels 5–6. [Supported mechanics and PDF workflow](design/player-content.md).

## ANDND 0.19 · Optional desktop DM

Historic artifact `ANDND-0.19.apk` · Historic artifact `ANDND-Play.html` · [Checksums](ANDND-0.19-SHA256.txt) · [Desktop setup](campaign/dm-host.md)

**Ask DM → Send** stays offline. On Android, **Desktop DM** can suggest a legal action for an unfamiliar phrase after you review the text and approve one OpenAI request. Only the game can confirm an action or spend resources. The desktop key stays in the keyring. [Offline results and remaining limits](evidence/interactive-dm/host-019.md).

## ANDND 0.18 · The Floodgate

Open **Adventures → The Floodgate** and talk to Ivo on the quay. Lead Elara and Rowan through three [3D spaces](evidence/linked-campaign/android-gears.png). Their wounds and spells carry over between fights. Bring back the missing crank and decide where to send the water.

The story is original and runs offline. [Controls](Demo.md) · [Test results](TESTING.md) · [Development roadmap](ROADMAP.md)

## ANDND 0.17 · Tap to move

Historic artifact `ANDND-0.17.apk` · Historic artifact `ANDND-Play.html` · [Checksums](ANDND-0.17-SHA256.txt)

Tap a destination on the grid. The board stays still as your character moves. **Stop** cancels the approach. The optional joystick remains available on the free-roaming street. See the [controls](Demo.md) and [test results](TESTING.md).

## ANDND 0.16 · Ask DM in 3D

Historic artifact `ANDND-0.16.apk` · Historic artifact `ANDND-Play.html` · [Checksums](ANDND-0.16-SHA256.txt)

**Adventures → Beacon Watch → Ask DM** opens the [current character’s choices](evidence/interactive-dm/tactics-390-ask.png). Tap a suggestion or type an action. Review the [cost and target](evidence/interactive-dm/tactics-320-cast.png), then confirm or go back. A draft or unfinished confirmation survives closing the app.

In **The Last Ferry**, try a private promise, then ask what you said. Switch travelers to check who remembers it. The DM uses local rules and a limited vocabulary. The app has no API key and works offline.

[Play guide](Demo.md) · [Test results](TESTING.md) · [DM and API setup](campaign/dm-host.md) · [Remaining work](ROADMAP.md#remaining-brain-trees)

## ANDND 0.15 · Adventures

Historic artifact `ANDND-0.15.apk` · Historic artifact `ANDND-Play.html` · [Checksums](ANDND-0.15-SHA256.txt)

**Adventures** opens on a fresh Android install. In Bell Lane, return to the street and choose **Pause → Adventures**. You can keep playing your current quest. Update in place using **Update** or **Local updates → Select one APK**.

1. **[The Last Ferry](evidence/campaign-loading/area-390-start.png)** — Tap an object or its label. Switch travelers to see what each knows. **Ask DM** accepts simple questions and actions offline. The DM asks before acting. Open **Journal** to tell a companion something you learned. The tide advances only when you choose.
2. **[Beacon Watch](evidence/campaign-loading/square-quay.png)** — Explore in 3D. Tap a square to walk, tap a doorway or stairs to cross. In combat you control each party member on their turn.
3. **[Saved plays](evidence/campaign-loading/area-390-shelf.png)** — Use **Menu → Export save** and **Adventures → Restore save**. Keep the matching adventure revision. Imported adventures are separate from the save file.

The two public adventures and Bell Lane are separate. The private campaign stays on your computer. There’s no API key or Internet permission in this build.

[Directions](Demo.md) · [Verification](TESTING.md) · [Roadmap](ROADMAP.md)

## ANDND 0.14 · Companions on Bell Lane

Historic artifact `ANDND-0.14.apk` · Historic artifact `ANDND-Play.html` · [Directions](Demo.md) · [Checksums](ANDND-0.14-SHA256.txt)

Your [companion](evidence/street-party/party-joined.png) follows you outside. Tap them or their name to open their sheet. Choose **Wait at the bakery** to leave them [by the steps](evidence/street-party/party-waiting.png). Choose **Rejoin party** there or from **Sheet** to bring them along.

[Test results](TESTING.md) · [Stage 5 and the remaining Brain Trees](ROADMAP.md#remaining-brain-trees)

## ANDND 0.13 · The bakery round trip

Historic artifact `ANDND-0.13.apk` · Historic artifact `ANDND-Play.html` · [Directions](Demo.md) · [Checksums](ANDND-0.13-SHA256.txt)

Tap the [bakery door](evidence/transitions/android-bakery.png) to go in or out. Tap the [stairs](evidence/transitions/android-loft.png) from either floor. The party walks to the opening and crosses once. If you walk over yourself, tap when ready. Labels work too.

Tap the counter, shutters, chest or merchant’s cart directly. Talk to Mara to return the tally or report a delivery. The character sheet opens the selected member’s bag.

[Interaction guide](design/interaction-consistency.md) · [Test results](TESTING.md) · [Roadmap](ROADMAP.md)

## ANDND 0.12 · Movement and camera controls

Historic artifact `ANDND-0.12.apk` · Historic artifact `ANDND-Play.html` · [Directions](Demo.md) · [Checksums](ANDND-0.12-SHA256.txt)

Tap the [bakery door on Bell Lane](evidence/controls/android-street.png) to walk over and enter. On the street, turn on **Pause → Joystick** if desired. Tap to move inside. In [combat](evidence/controls/android-pivot.png), tap a figure or space and swipe right to turn counterclockwise around it.

[Testing](TESTING.md) · [Stage 4 follow-up](design/exploration-brain-tree.md#movement-follow-up--012) · [Campaign plan](design/campaign-loading-brain-tree.md)

## ANDND 0.11 · Bell Lane in 3D

Historic artifact `ANDND-0.11.apk` · Historic artifact `ANDND-Play.html` · [Directions](Demo.md) · [Checksums](ANDND-0.11-SHA256.txt)

Tap **Explore** on Bell Lane to visit the [bakery](evidence/exploration/android-bakery.png) and its loft. **Follow trail** leads to the [gate](evidence/exploration/android-gate-turned.png), [mill yard](evidence/exploration/tactics-yard-390.png) or quiet route. Bring a companion or play solo. Both fights now use 3D models, movable cameras and individual turns. The tower merchant leaves at the bell. You can still finish the search afterward.

[Stage 4 Brain Tree](design/exploration-brain-tree.md) · [Test results](TESTING.md) · [Roadmap](ROADMAP.md)

## ANDND 0.10 · Party encounters

Historic artifact `ANDND-0.10.apk` · Historic artifact `ANDND-Play.html` · [Directions](Demo.md) · [Roadmap](ROADMAP.md) · [Checksums](ANDND-0.10-SHA256.txt)

Recruit a companion and take both turns at [the gate](evidence/encounters/tactics-gate-390.png) or in [the mill yard](evidence/encounters/tactics-yard-390.png). A wizard and a fighter have separate movement, equipment, class actions and recovery. An old solo encounter resumes at the saved decision. Enter a new fight to play the party.

[Stage 3 record](design/encounters-brain-tree.md) · [Supported encounter rules](design/encounter-rules.md) · [Phone update setup](Demo.md#get-the-update-banner-on-android)

## ANDND 0.9 · Bell Lane

Historic artifact `ANDND-0.9.apk` · [Stage 2 record](design/characters-brain-tree.md) · [Character options](design/character-rules.md)

## ANDND 0.8 · Local updates

Historic artifact `ANDND-0.8.apk` · [Installer recovery tests](evidence/inbox/android.log)

## ANDND 0.7 · Quest only

Historic artifact `ANDND-0.7.apk` · [Upgrade results](evidence/quest-only/android.log)

The standalone exercises, layout editor and extra movement modes were retired.

## ANDND 0.6 · The open gate

Historic artifact `ANDND-0.6.apk` · [Step 1 Brain Tree](design/bell-lane-brain-tree.md)

Start with **Talk** on Bell Lane. Accept Mara’s request and choose **Trail** to [fight or slip past the wolf](evidence/bell-lane/choice-390.png). Return when you’re ready to tell her what you saw. The quest saves your decisions, health, spell slots and unfinished encounters. **Practice** starts a separate duel.

The update keeps your previous street progress. If you already finished the search, choose **New quest** to replay it. The original Bell Lane scenario uses a limited 2014 5e ruleset and scripted replies. The separate chat campaign stays paused.

## ANDND 0.5 · Wolf duel

Historic artifact `ANDND-0.5.apk` · [Grid](evidence/wolf/grid.png) · [Spell list](evidence/wolf/spell-list.png) · [Fireball preview](evidence/wolf/blast.png)

Choose **Combat** on Bell Lane. Tap a hex to plan a move. Use **Spells** to choose a spell and preview its target, then confirm the cast. **End Turn** lets the wolf pursue you. Use **Log** to see rolls and **Actions** to stand, dash, dodge or disengage.

The duel uses a subset of the 2014 5e rules. It keeps the original board and a single customized wolf. For the original rules choose **Pause → Classic sparring**.

[Full game roadmap](ROADMAP.md) · [Phone and automated test results](TESTING.md)

## ANDND 0.4 · Spell practice

Historic artifact `ANDND-Spells.html` · Historic artifact `ANDND-0.4.apk` · [Instructions](Demo.md) · [Filter example](evidence/spells/filters.png)

From Bell Lane choose **Pause → Spell practice**. Try **Filters → Bonus action** to find Misty Step. Tap a spell to preview it. Only **Practice cast** updates usage and spends a slot where required. Switch from **Level ↑** to **Recently used** or **Most used** to see the order change.

This is an isolated 2014 5e menu exercise. Each cast assumes a valid situation with a suitable target or reaction trigger. It tracks slot costs and practice history only. The existing encounters and campaign keep their own rules and saves.

## ANDND 0.3 · Lantern trials

Historic artifact `ANDND-0.3.apk` · Historic artifact `ANDND-Play.html` · [Update instructions](Demo.md) · Historic artifact `ANDND-0.3-source.zip`

Historic artifact `ANDND-Trials.html` · [See the turn restored on Android](evidence/lantern/after-android.png) · [Run the tests](game/BUILD.md)

Create a scout, warden or mystic. Choose **Solo trial** for one wisp or **Pair trial** to bring a companion against two. Tap a teal hex to preview a move. Confirm it with **Move** or cancel without spending a step. Try **Guard**, then **End turn**. **Play next action** advances one other character's decision at a time. Close and reopen the file to return to the saved turn in the same browser.

Outside the arena you can promise Mara a signal, visit the market, follow the bell or explore a hidden route. **Character and pack** shows your gear. The journal records your choices. A full rest can recover health and spells, but the ferry leaves at minute 30.

On Android, choose **Pause → Lantern trials** from the street. The practice game uses original rules and stores its own character separately from the street save. It contains no private campaign files. The app and browser each keep their own saves.

[Independent testing checklist](TESTING.md) · Combat priorities, verified coverage and remaining playtests

[Combat UI design guide](design/combat-ui.md) · Research and proposed phone controls for the next D&D 5e (2014) prototype

[Compare three static combat layouts](Combat-Review.html) · [Side by side](renders/combat/compare.png) · [Fire Bolt preview](renders/combat/04-preview.png) · [Render notes](design/combat-art.md)

## Playable demo 0.2

Historic artifact `ANDND-0.2.apk` · Historic artifact `ANDND-0.2-Play.html` · [Controls and updates](Demo.md) · Historic artifact `ANDND-Preview.html` · Historic artifact `ANDND-0.2-source.zip`

Use the stick or plan an exploration route, try the wolf combat demo, or help Mara follow the trail. Open the first local update from KDE Connect. ANDND creates **Documents/ANDND** at first launch and offers the folder setup banner.

The earlier design review is preserved below.

---

# Briarwick · A street for testing phone controls

Open **Historic artifact `Briarwick.html`** by itself on a phone or computer. Swipe or use the arrow keys. Tap the picture to hide the viewer controls and tap again to bring them back. Rotate the phone to see the same scene in the other layout. On desktop, use the orientation switch and the comparison links.

The gallery displays **12 static renders**. The controls drawn inside each picture are design proposals. There is no live AI, audio, walking, combat or game save in this review. Briarwick, Mara and her missing son are original examples. No campaign documents are needed.

[Portrait overview](Overview.png) · [Movement comparisons](Movement.png) · [Touch controls](Controls.png)

| Scene | Portrait | Landscape | What to check |
|---|---|---|---|
| Tap to walk | [Open](renders/portrait/01-walk.png) | [Open](renders/landscape/01-walk.png) | Can you see where the character will walk while your thumb covers the destination? |
| Conversation | [Open](renders/portrait/02-talk.png) | [Open](renders/landscape/02-talk.png) | Is it easy to find a suggested response, typing and voice? |
| Square grid | [Open](renders/portrait/03-squares.png) | [Open](renders/landscape/03-squares.png) | Can you see the whole path and the remaining movement before pressing Move? |
| Hex grid | [Open](renders/portrait/04-hexes.png) | [Open](renders/landscape/04-hexes.png) | Is it easier to choose a route around the wolf? |
| Journal | [Open](renders/portrait/05-journal.png) | [Open](renders/landscape/05-journal.png) | Can you resume after an absence using only what your character knows? |
| Thumbstick | [Open](renders/portrait/06-stick.png) | [Open](renders/landscape/06-stick.png) | Would you prefer to steer continuously? |

## What the first playable test should settle

Start by the gate, approach Mara, choose to help her, pass the wolf, and check the promise in the journal. Try the two walking methods on the same street. Count wrong destinations and unintentional interactions. In combat, tapping changes the preview. Waypoint pins part of the route, Undo removes the last edit and only Move spends movement. Rotate while a path is pending to check that the destination stays selected. Try to reach every action one-handed.

The first comparison uses an illustrative budget of eight steps, one per shared edge. Both previews go from the same starting point to the same destination. The square route costs six steps and the selected hex route costs five. These are example paths, with no claim about the shortest path or a specific RPG rule. The rules module should decide legal moves, costs, reach, and whether a check is required. The UI should display the result.

## Building a larger world on the desktop

The [Blender file](Briarwick.blend) contains the editable exploration scene, two street cameras, the adventurer and Mara. The scripts also generate the wolf, conversation close-ups and battle positions. Geometry, placement, lighting and UI drawing are scripted. Rebuilding requires no AI inference or network service. The lane uses a fixed random seed of 72558.

For a full campaign, use one small district as a trial before building the rest.

1. Trace the real map once into scaled building footprints, doorway points, floors, streets and encounter boundaries. Check the scale, entrances and named landmarks manually. Keep character and story data in separate files keyed by stable location IDs.
2. Have Blender scripts place repeatable pieces, build roof and wall geometry, and scatter scenery from a fixed seed per location. Protect the travel lanes. Save special landmarks and placement corrections as explicit overrides so rebuilding a block preserves them.
3. Generate a lighter version for play. The sample exploration scene contains 176,637 triangles, including 65,286 for the paving and its extension. Replace most of the modeled paving with a tileable material on the phone, reuse recurring props, and build simple collision shapes and paths. Verify through a walk test before exporting the other districts.
4. Export districts and interiors separately so only changed areas need rebuilding. The phone can load the current area and nearby connections. Keep exploration, combat and NPC positions in the same coordinate system. Store changed doors, NPC relationships and story events separately from the generated scenery.

This set is a still-render study. The characters have no animation rigs. The scene has no gameplay collision or navigation data. No purchase or game-engine decision was needed for the study.

## Recreate the renders

The supplied pictures and gallery are ready to view without extra software. To rebuild, work in a copy of the folder. The commands replace the generated renders. The optional `--save` also writes the editable exploration scene.

- `bash art/render.sh --save` runs Blender in a fresh background process and renders views with Cycles on CPU. Tested with local Blender 5.3. Set `BLENDER` to the executable if it is outside PATH or the default Steam location. Use `--draft` for smaller previews.
- `bash design/draw.sh` paints the controls over those views, then writes the PNGs and comparison sheets. Requires Node.js, sharp, fontconfig, Cinzel, Liberation Serif and Adwaita Sans. Set `FONT_DIRECTORY` to a folder containing Cinzel if needed. No font files are distributed in this package.
- `node design/gallery.cjs` embeds all 12 screen images in the offline HTML file. Make sharp available through your Node package path.
- `node design/verify.cjs` checks the gallery offline using Playwright and Chromium. Set `CHROME` to the browser executable if needed. The browser check covered all views, touch input, orientation changes and image expansion. Physical phone comfort and game performance remain untested.
