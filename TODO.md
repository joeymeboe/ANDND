# ANDND to-do list

**Default view for Joey** — Whenever Joey asks to open, show or reproduce this list, show only open items, grouped by priority from 1 to 5 in roadmap order. Include the original item number, name, Brain Tree coverage (dedicated, shared, related only or none) and completion percentage for each row. Keep numbered subtasks under their parent and put pending verification and separately tracked work last. Use the latest signed-off checks. Where there is no reliable percentage, give the recorded status instead of inventing one. Keep this view concise and leave the detailed notes below intact unless Joey requests changes.

**35 open priority items**, **2 completed spell subtasks** and **1 awaiting verification** · [Easiest to hardest](#easiest-to-hardest) · [Full requirements](ROADMAP.md#backlog)

[Priority 1](#priority-1) · [Priority 2](#priority-2) · [Priority 3](#priority-3) · [Priority 4](#priority-4) · [Priority 5](#priority-5) · [Awaiting verification](#awaiting-verification) · [Separate work](#open-work-tracked-separately)

Percentages count signed-off checks in the named plan. Where a percentage would be misleading, the list gives the current status. Each item keeps its original roadmap number for reference.

**Class progression** · Every included class should be playable through level 5, including Pugilist, Tarocchi and Mystic. Check each supported path and both party roles. Finish #4 at playable level 5. Once the priority list is clear, close any remaining level 5 gaps, then take every class to 12 before any class moves on to 20. Preserve campaign award limits. [Offline class coverage](campaign/engine-batch/README.md#class-progression)

## Priority 1

- [x] **Universal campaign loader** (#66)  
  **100%** · [Dedicated Brain Tree XX](design/production/campaign-loader66.md) · 13/13 accepted · [Loader and signed update](evidence/production/campaign-loader66/receipt.md). Load a supported adventure from data files, with its own menu entry and saves, without app edits.

- [x] **Declarative gameplay engine** (#67)  
  **100%** · [Dedicated Brain Tree XX](design/production/declarative-gameplay67.md) · 13/13 accepted · [Engine and signed update](evidence/production/declarative-gameplay67/receipt.md). Describe traps, puzzles, conversations and effects in campaign data using shared rules.

- [x] **Automatic adventure interpretation** (#68)  
  **100% of the scoped checks** · 13/13 accepted · [Results](evidence/production/adventure-interpretation68/receipt.md) · [Dedicated Brain Tree XX](design/production/adventure-interpretation68.md) · Structured records compile. Both publisher samples still require review of all 53 scored facts. Broader autonomy remains open under #63.

- [x] **Automatic map reconciliation** (#69)  
  **100%** · 13/13 accepted · [Results](evidence/production/map-reconciliation69/receipt.md) · [Dedicated Brain Tree XX](design/production/map-reconciliation69.md) · Resolve conflicting outlines, travel squares, walls, stairs and blocked approaches from measured evidence.

- [x] **Automatic playtesting** (#70)  
  **100%** · 13/13 accepted · [Results](evidence/production/automatic-playtesting70/receipt.md) · [Dedicated Brain Tree XX](design/production/automatic-playtesting70.md) · Generate legal journeys, check alternate outcomes and catch softlocks and broken saves.

- [x] **Automatic exception management** (#71)  
  **100%** · 13/13 accepted · [Results](evidence/production/exception-management71/receipt.md) · [Dedicated Brain Tree XX](design/production/exception-management71.md) · Group failures, attempt safe repairs, verify each change and escalate only unresolved cases.

- [ ] **Make the mapmaking engine completely autonomous** (#63)  
  **Latest** · [Building and interior generation](design/production/world74.md) in 0.154, 13/13 accepted. Four newly accessible Village buildings add five furnished floors to the three-site Road to the Pool preview. [Results, limits and remaining work](evidence/production/world74/receipt.md).  
  [Barovia upgrades 5–8](design/production/world73.md) shipped in 0.153 with 3D outdoor scenery, interactive surfaces, shared party systems and [automated gameplay acceptance](evidence/production/world73/receipt.md). The church was the first connected Village interior. Further work includes richer survey coverage and [unsupported spell and class actions](evidence/production/world73/party/receipt.md), [Pugilist companions and grappling](evidence/production/world73/land/receipt.md), and [card mechanics](evidence/production/world73/objects/receipt.md).
  [Four 3D upgrades](design/production/world72.md) integrated in 0.152. [Reconstruction and render evidence](evidence/production/world72/receipt.md) covers 65 existing House scenes and two in-game comparisons. Preserve authored fidelity and carry forward the shared renderer, survey compiler, distance settings and model tools. Fresh map interpretation and custom placement decisions remain open.
  [Five-branch Brain Tree](design/production/forge63.md) implemented. [Three exams](evidence/production/forge63/receipt.md) reached 31/53 against the 95% target. Both adventure trials required adaptations. Road to the Pool is a playable standalone preview in 0.151. Remaining work includes source-bound quantity, route and condition resolution, group encounters, environmental effects, site consequences and reducing operator decisions. Earlier measurements below are historical.
  [Grouped interpretation](design/production/interpretation68x.md) implemented. [Verification](evidence/production/interpretation68x/receipt.md) supersedes the earlier text counts. 82 review packets remain on two samples with 36/53 obligations held. Extend supported condition and encounter outcomes, then measure a fresh passage.
  [Geometry](design/production/geometry63-upgrade.md), [prose](design/production/prose68-upgrade.md) and [integration](design/production/integration63-upgrade.md) upgrades implemented. [Comparison](evidence/production/campaign-import-comparison/receipt.md) recovered all ten procedural thresholds. Publisher work remains open with 147 false floor proposals and 36/53 text obligations unresolved. Group repeated table disputes and resolve conditional mechanics before promotion.
  **In progress** · [Brain Tree XX](design/production/autonomous-mapmaking63.md) · [Offline run](evidence/production/autonomous63/r1/receipt.md). Two controlled examples staged. All three publisher samples held. Ground map panels, legend and room keys, then verify the actual geometry and interactions on independent references.  
  [#63.3 V2 Brain Tree XX](design/production/map-outlines63.md) implemented. [Paired benchmark](evidence/production/map-geometry63/outlines-v2/receipt.md) found 483/488 labeled floor squares, with 151 false floors. Both maps still require independent region and crossing checks.  
  [#63.2–63.4 Brain Tree XX](design/production/map-geometry63.md) implemented for offline drafts. [Benchmark](evidence/production/map-geometry63/r1/receipt.md) recorded one initial grid failure and three engine repairs. The next unseen drawing from the same generator matched 1,743 squares, 2,698 connections and 30 door tiles without intervention. Broader automatic acceptance remains open.  
  **In progress** · [#63.1 V3 Brain Tree XX](design/production/map-source63-v3.md) implemented · [Same ten maps](evidence/production/map-source63/r3/receipt.md) scored 89/197 with 12 wrong or extra links and zero interventions during processing. Unattended use remains open. · [Remaining agent work](ROADMAP.md#autonomous-mapmaking)  
  Turn supplied maps and notes into a verified, playable dungeon without agent preparation, per-room fixes or routine review. Measure every intervention from source intake through release preparation.

- [x] **Delete the old movement system and use one continuous dungeon route** (#61)  
  **100%** · 21/21 accepted · [Dedicated Brain Tree XX](design/production/single-movement.md) · [0.143 results](evidence/production/single-movement/r1/receipt.md)  
  One tap each way between the entrance and third floor. Both party members crossed two flights with no measured jumps. The signed package passed the movement ownership check.

- [x] **Unified dungeon simulation** (#60)  
  **21/21 original checks** · [Dedicated Brain Tree XX](design/production/unified-dungeon.md) · Cross-floor failure resolved under [#61](design/production/single-movement.md)  
  **0.142** · All 192 drawn positions matched on the tested same-floor journeys. That release still used a separate path for upstairs destinations. [Timing and release](evidence/production/unified-dungeon/r3/receipt.md)

  Turn supported floor plans into a validated unified dungeon in one offline run. Report exceptions by cause. Prove it on Death House and an unfamiliar two-floor map. Keep movement, combat, sight and pursuit independent of room boundaries.

- [x] **Instant room transitions and dimmed room memory** (#43)  
  **100%** · 21/21 for Death House · Dedicated [Brain Tree XX](design/production/room-memory.md) · [0.105 results](evidence/production/room-memory/r1/result.md)  
  [Movement redesign · 0.106 · 21/21](design/production/movement-architecture.md) · [Results](evidence/production/movement-architecture/r1/result.md) · One installed route per tap, reached-square saves, continuous poses and immediate doorway controls. Frozen last-seen furnishings and background sync retained. Physical phone timing remains unmeasured.

- [x] **Verify walkable floor coverage in the map-making engine** (#52)  
  **100%** · 21/21 for Death House · [Dedicated Brain Tree XX](design/production/floor-coverage.md) · [0.139 evidence](evidence/production/floor-coverage/r1/receipt.md)  
  Automatically compare visible floor with reachable squares from each entrance in exploration and combat. Flag missing, disconnected or wrongly blocked tiles and explain exclusions. Check the Bedroom floor in front of the bed and carpets throughout the house. Rugs alone never block movement. Distinguish permanent obstacles from occupied cells and turn movement limits.

- [x] **Separate creature visibility from movement** (#53)  
  **100%** · 21/21 for Death House · [Dedicated Brain Tree XX](design/production/creature-visibility.md) · [0.139 evidence](evidence/production/creature-visibility/r1/receipt.md)  
  Everyone sees everyone by default, regardless of reachability, allies, obstacles or room boundaries. Apply explicit exceptions such as hiding and invisibility separately. Keep attack range and movement legality independent. Check the Bedroom ghast with an ally between it and the observer.

## Priority 2

- [x] **Expand debug data collection across the entire app** (#73)  
  **100%** · 21/21 · 0.167 published · [Dedicated Brain Tree XX](design/production/app-diagnostics.md) · [Existing recorder](design/production/debug-mode.md)  
  Start with Resume campaign. Show the current loading stage and elapsed time in Debug mode, with a breakdown through the first usable controls in Settings. Trace delays, failures and unresponsive input throughout the app. Capture incidents automatically or on demand, show acknowledged report upload progress separately from campaign sync and summarize causes on the desktop. Keep diagnostics private, lightweight and available offline.

- [x] **Connect rooms and floors into one continuous play space** (#54)  
  **100%** · 21/21 for Death House · [Dedicated Brain Tree XX](design/production/continuous-space.md) · [0.140 evidence](evidence/production/continuous-space/r1/receipt.md)  
  Use shared positions across exploration and combat. Preserve visible actors across doorways and turn changes, including the Den and Bedroom. Align floors and show creatures up and down stairways before crossing. Keep room identifiers for content and saves.

- [ ] **Make Mystic and Mystic Expansion playable through level 5** (#4)  
  **48.8%** signed off · 21/43 · Dedicated Brain Tree · [Mystic](design/production/mystic.md#execution-schedule)  
  [All 12 Orders can start](evidence/production/spells/overnight/mystic-orders/receipt.md). [Class engine v2](evidence/production/character-engines/mystic5/receipt.md) passed 110/110 level checks through 5 in both roles excluding Clairvoyant, using test awards. [Power inventory](evidence/production/character-engines/mystic5/powers.json) covers 69/71 focuses and 396/509 psi costs offline. Finish the remaining effects, Order features, gameplay menus and recovery. [Clairvoyant cards](evidence/production/spells/overnight/mystic-omens-more/receipt.md) remain outside the current pass.

- [ ] **Download new spells, maps and classes without an app update** (#36)  
  **85.7%** · [Dedicated Brain Tree XX](design/production/downloadable-content.md) · 18/21 checks · [Player content packs](design/production/32.md)  
  [0.62](evidence/production/spells/overnight/release62.md) supports a separate playable field campaign. [Recovery passed](evidence/production/spells/overnight/packs-joined/receipt.md). [Android comparison](evidence/production/spells/overnight/packs-native/receipt.md) still needs a disposable emulator and system image.

- [ ] **Level up from the character portrait and simplify the character sheet** (#48)  
  **0%** · No dedicated Brain Tree  
  Put Level up in the portrait menu and on the sheet when eligible. Open the full sheet directly without a second Character sheet button.

- [ ] **Rework combat action selection** (#55)  
  **0%** · No dedicated Brain Tree  
  List each action once without target names. Choose a mode or cost only when needed, then tap targets on the map once per strike. Allow repeat or split targets for Old One-Two without listing permutations. Avoid redundant confirmations. Check Energy Burst, Solar Flare, basic attacks and optional bonus healing.

- [ ] **Restore missing interaction markers across rooms** (#56)  
  **0%** · No dedicated Brain Tree  
  Reproduce the Level E Bedroom chest available in All actions but missing with the eye on. Trace object links, distance, visibility and marker placement. Automatically compare nearby visible interactive objects with tappable markers across rooms. Ensure object, marker and menu invoke the same action without exposing secrets.

- [ ] **Redesign character sheet inventory and party transfers** (#57)  
  **0%** · No dedicated Brain Tree  
  Coordinate with #48 on navigation. Use compact item rows, clear ownership and a Give action with recipient selection. Show recipient load once and flag relevant limits without repeating weight notices. Check the cloak of protection in a long inventory.

- [ ] **Play through Death House and fix gameplay issues** (#41)  
  **42.9%** · 9/21 · Dedicated [Brain Tree XX](design/production/death-house-playthrough.md) · [Evidence and remaining checks](evidence/production/death-house-playthrough/r1/result.md)  
  Use the Android controls from party creation to both local endings. Capture screenshots and delays, fix blockers and serious friction, and verify saves after closing and reopening the app.

- [ ] **Play the same Death House campaign offline and sync automatically** (#42)  
  **52.4%** · 11/21 · Dedicated [Brain Tree XX](design/production/death-house-offline.md) · [Evidence and remaining checks](evidence/production/death-house-offline/r2/result.md)  
  [Local play and background backup · 0.107 · 21/21](design/production/local-first.md) covers the older campaign, phone-first resume and batched uploads.
  [1. Recover pending phone saves](design/production/sync-recovery.md) · [2. Background snapshot sync](design/production/snapshot-sync.md) · [0.146 installed, both backups restored](evidence/production/snapshot-sync/r1/receipt.md) · [0.147 local loading checkpoints](design/production/loading-checkpoints.md).
  Keep full online functionality. When the desktop drops out, continue the same game with only Ask the DM unavailable. Save progress and pending reports on the phone. Sync automatically over ZeroTier when the desktop returns, then restore Ask the DM with current context.

- [ ] **Manage local development agents** (#39)  
  **Paused at Joey’s request** · V2 supervised batches · [Brain Tree XX](design/production/local-agents-v2.md) · [Ten-job trial](evidence/production/local-agents/v2/receipt.md) · [Operator guide](tools/local_agents/V2.md)  
  Keep the plain coding prompt. Extra coaching lost one accepted fix and used more local tokens. Require fresh benefit evidence before live assignments.

## Priority 3

- [ ] **Add a loading bar to the campaign resume screen** (#62)  
  **0%** · No dedicated Brain Tree · Related [loading checkpoints](design/production/loading-checkpoints.md) and [#73 resume stages](design/production/app-diagnostics.md#1--resume-campaign-first) · [Requirements](ROADMAP.md#campaign-resume-loading-bar)  
  Show progress on the “Checking the current decision…” screen during checkpoint loading and full save replay.

- [ ] **Finish every spell through 7th level** (#1)  
  **80.8%** · 59/73 · Dedicated Brain Tree · [Spells](design/production/spells.md#schedule)  
  [479 registered](evidence/production/spells/engine-v3/receipt.md). [109 House routes](evidence/production/spells/overnight/access95/access.md) across builds. [0.88](evidence/production/spells/overnight/release88.md) adds two room reactions. [0.93](evidence/production/spells/overnight/release93.md) adds Bless Water for clerics. [0.94](evidence/production/spells/overnight/release94.md) adds Jim’s Magic Missile. [0.95](evidence/production/spells/overnight/release95.md) extends Bless Water to Paladins at level 2. 88 have options at creation, seven first appear at level 2 and 14 are ending or deferred choices. [Offline cantrips](evidence/production/spells/overnight/initiative/receipt.md) have 276/276 examples. [Paid slots and rituals](evidence/production/spells/overnight/common/receipt.md) have 12,102/12,102 offline examples. [1,734 class paths](evidence/production/spells/overnight/common-access/receipt.md) and [1,095 additional background paths](evidence/production/spells/overnight/common-origins/receipt.md) have both-seat examples. [Recovery checks](evidence/production/spells/overnight/common-compare-next/receipt.md) cover 470/479 spells. [Five automatic Cleric grants](evidence/production/spells/overnight/house-234/receipt.md) still need usable House interactions. Finish ordinary play and remaining common checks.

  - [x] **Improve spell previews** (#2)  
    Complete for current House routes · Shared Brain Tree · [Spells 7.5](design/production/spells.md#75--preview-likely-outcomes-safely)  
    [0.74 previews](evidence/production/spells/overnight/preview-close/receipt.md) cover 14 source-specific options and the newer attacks. [0.76](evidence/production/spells/overnight/focus-joined/receipt.md) covers five Poker hands. [0.89](evidence/production/spells/overnight/release89.md) adds reaction and investigation previews, storage, discards and Flush. [0.90](evidence/production/spells/overnight/release90.md) adds draft gear and projected balances. [Reconnects](evidence/production/spells/overnight/preview-closure/receipt.md) passed for 12 decisions. [0.94](evidence/production/spells/overnight/blade-213/receipt.md) adds blade damage ranges. [0.97](evidence/production/spells/overnight/release97.md) adds eleven tactical projections and Goodberry healing. [0.98](evidence/production/spells/overnight/release98.md) adds Armor of Agathys retaliation and Absorb Elements damage ranges. Require previews with new routes under #1.
  - [x] **Warn before replacing concentration** (#3)  
    Complete for current House routes · Shared Brain Tree · [Spells 7.6](design/production/spells.md#76--confirm-concentration-replacement)  
    [0.74 focus checks](evidence/production/spells/overnight/preview-close/receipt.md) restored True Strike warnings. [0.76](evidence/production/spells/overnight/focus-joined/receipt.md) adds both blade spells. [0.77](evidence/production/spells/overnight/field-quote/receipt.md) checks field glow and stored spell swaps. [0.80](evidence/production/spells/overnight/room-quote/receipt.md) distinguishes full and quick rituals. [0.81](evidence/production/spells/overnight/ward-quote/receipt.md) preserves holy water costs. [0.89](evidence/production/spells/overnight/preview-89/receipt.md) adds focus choices on inscription and card actions. [0.92](evidence/production/spells/overnight/release92.md) lets the caster end carried concentration in room combat. [Joined recovery](evidence/production/spells/overnight/preview-closure/receipt.md) covers retained offers, cancellation, expiry, and stale replacements. Apply the same checks to new routes.

- [ ] **Render floors by depth with a soft cutaway around characters** (#59)  
  **0%** · No dedicated Brain Tree  
  Use per-pixel depth testing across floors so the nearest surface wins regardless of the active floor. Fade intervening geometry on every layer between the camera and party characters with a soft, foggy edge. Keep surrounding floors opaque. Check stacked rooms and stairs while rotating, zooming and moving. Coordinate with #54.

- [ ] **Track granted actions and show remaining actions** (#58)  
  **0%** · No dedicated Brain Tree  
  Use one system for actions granted by abilities, spells and items, including timing, restrictions and expiry. Show remaining actions on the combat HUD and update on grant and spend. Track bonus actions and Extra Attack separately. Reproduce the Shrine Mystic grant to a level 5 Pugilist. Verify a valid extra action survives the normal attack, bonus action and Extra Attack, including across turn changes as allowed.

- [x] **Optional trailing camera** (#44)  
  **100%** · 13/13 · [Dedicated Brain Tree XX · 0.145 controls](design/production/follow-camera.md) · Tap the camera icon to cycle Free, Follow and Sticky Follow. Sticky Follow is the default.

- [ ] **Finish the phone character builder** (#5)  
  **69.2%** · 9/13 · Dedicated Brain Tree · [Character creation](design/production/death-house/creator.md)  
  [0.74](evidence/production/spells/overnight/release74.md) adds ordinary maneuvers, Warding Flare and eligible secondary attacks. Finish missing effects and the combined restart matrix.

- [ ] **Preserve progression and lasting consequences** (#7)  
  **76.9%** · 10/13 · Dedicated Brain Tree · [Progression](design/production/death-house/progression.md)  
  [Both seats reached level 3 in two endings](evidence/production/spells/overnight/progression/receipt.md). Compare resumed and uninterrupted play with the completed creator.

- [ ] **Fix the party death screen** (#45)  
  **0%** · No dedicated Brain Tree · Related [House outcomes](design/production/death-house/house.md) · [Requirements](ROADMAP.md#priority-3)  
  Explain why the run ended, what happened to each adventurer and what Resume will reopen. Put the available next steps ahead of load, settings and other routine controls.

- [ ] **Share party exploration knowledge** (#49)  
  **0%** · No dedicated Brain Tree  
  Share visited areas, map memory and unlocked access across the party while keeping individual positions and current sight separate.

## Priority 4

- [ ] **Turn-based exploration** (#50)  
  **0%** · No dedicated Brain Tree  
  Allow voluntary turn-based play on the exploration map outside combat and return to real time without changing the view.

- [ ] **Replace listed feats with Nieb’s revisions** (#20)  
  **30.8%** · 4/13 · [Dedicated Brain Tree XX](design/production/nieb-feats.md)  
  [First acquisitions](evidence/production/spells/overnight/nieb-picks/receipt.md) cover 38 of 42 comparisons. Four casting gates and the effect adapters remain.

- [ ] **Offer a racial feat at creation** (#15)  
  **28.6%** · 2/7 · [Dedicated Brain Tree XX](design/production/racial-feat-choice.md)  
  [Evidence](evidence/production/spells/overnight/racial/receipt.md). Wood Elf Magic is optional at creation. Finish the other source options and remaining spell effects.

- [ ] **Add quick attunement** (#16)  
  **61.5%** · 8/13 · [Dedicated Brain Tree XX](design/production/quick-attunement.md)  
  [Two copies](evidence/production/spells/overnight/attune-check/receipt.md), [action costs and interruptions](evidence/production/spells/overnight/attune-combat/receipt.md) passed in a disposable encounter. No eligible House issuer yet.

- [ ] **Expand Countercharm** (#18)  
  **57.1%** · 4/7 · [Dedicated Brain Tree XX](design/production/expanded-countercharm.md)  
  [Evidence](evidence/production/spells/overnight/countercharm/receipt.md). The optional level 6 action passed in isolation. Finish the encounter transition and controls in an eligible campaign.

- [ ] **Increase XP gain** (#19)  
  **38.5%** · 5/13 · [Dedicated Brain Tree XX](design/production/increased-xp.md)  
  [Evidence](evidence/production/spells/overnight/xp/receipt.md). The adapter doubles new numeric shares after division. No active paired campaign issues XP. Death House keeps its milestones.

- [ ] **Add Xanathar’s Guide to Everything** (#21)  
  Partial · [Dedicated Brain Tree XX](design/production/xanathars-guide.md) · 0/21 new checks · [Spells](design/production/spells.md) and [feats](design/production/character-engines.md#3--feat-builder)  
  Spell inventory and [three feat previews](campaign/character-build/feats/receipt.md) exist. Start the remaining coverage with racial feats.

- [ ] **Add Tasha’s Cauldron of Everything** (#22)  
  Partial · [Dedicated Brain Tree XX](design/production/tashas-cauldron.md) · 0/21 new checks · [Spells](design/production/spells.md) and [feats](design/production/character-engines.md#3--feat-builder)  
  Spell inventory and [five feat previews](campaign/character-build/feats/receipt.md) exist. Track optional features individually under the 2014 rules.

- [ ] **Review other expansion books for gaps** (#23)  
  **14.3%** · [Dedicated Brain Tree XX](design/production/expansion-gaps.md) · 1/7 new checks · [Spell sources](design/production/spells.md#11--map-the-source-books)  
  The [spell source review](evidence/production/spells/1.1/register.md) covers spells. Review broader gaps, including Fizban’s and Monsters of the Multiverse.

- [ ] **Adapt music and ambient sound to each scene** (#25)  
  **76.9%** · 10/13 · [Dedicated Brain Tree XX](design/production/adaptive-sound.md)  
  [Evidence](evidence/production/spells/overnight/sound/receipt.md). Opt-in music and ambience passed automated transitions. Actual listening and device focus remain open.

- [ ] **Color enemy health bars by remaining health** (#46)  
  **0%** · No dedicated Brain Tree · Related [combat UI](design/production/combat-hud.md#pending-combat-feedback) · [Requirements](ROADMAP.md#priority-4)  
  Always show the bar shifting from green at full health toward red as health falls. Keep the fill length meaningful with numbers hidden.

- [ ] **Optional rule · Show enemy HP numbers** (#47)  
  **0%** · No dedicated Brain Tree · Related [optional rules menu](design/production/optional-rules.md) · [Requirements](ROADMAP.md#priority-4)  
  Default off. When enabled, show current and maximum HP alongside enemy health bars. Keep HP totals out of combat messages.

- [ ] **Reveal new text one character at a time** (#72)  
  **0%** · No dedicated Brain Tree · Related [Optional Rules menu](design/production/optional-rules.md) · [Requirements](ROADMAP.md#priority-4)  
  First research Pokémon’s text speeds. Use similar timing for all new player-facing messages, including dialogue, combat rules, attacks and damage. Add Slow, Medium and Fast to Optional Rules and tune them through phone playtesting.

## Priority 5

- [ ] **Voice NPC dialogue** (#28)  
  **23.1%** · 3/13 · [Dedicated Brain Tree XX](design/production/npc-voices.md)  
  [Evidence](evidence/production/spells/overnight/voices/receipt.md). The speech channel accepts only approved witnessed lines. No campaign performances are active.

- [ ] **Enable travel and progression beyond Death House** (#11)  
  **Reopened for travel and capability review** · Prior limited checks 13/13 · [Upgrade 11 Brain Tree XX](design/production/world75.md) · [Evidence](evidence/production/world75/receipt.md). Historical result only. The one-way preview after ending and advancement did not verify lawful exit, return or shared capabilities. See [architecture review](design/production/architecture-audit.md).

- [ ] **Voice every narrator line** (#27)  
  **28.6%** · 2/7 · [Dedicated Brain Tree XX](design/production/narrator-voice.md)  
  [Evidence](evidence/production/spells/overnight/voices/receipt.md). Approved cues can follow visible text and stop on navigation. Prepared campaign recordings remain open.

- [ ] **AR mode** (#51)  
  **0%** · No Brain Tree. Add an augmented reality mode.

## Awaiting verification

- [ ] **Verify a live Ask the DM description** (#30)  
  **92.3%** of Ask the DM · 12/13 · Shared Brain Tree · [W13](design/production/chatgpt-plan.md#root--verify-personal-chatgpt-plan-play)  
  The [emulator received a grounded answer](evidence/production/dm50-format/checks.md). The remaining check is a successful reply during normal play on the enrolled phone.

## Open work tracked separately

[Room Builder](design/production/room-builder.md#tree-index) has **80.6%** of its original checks complete (25/31). The [desktop catalog](evidence/production/mapmaking/finish/receipt.md) now serves all 65 spaces with 431 placed pieces. [Player movement and connected floors](evidence/production/player-on-map/release55.md) shipped together in 0.55. [#41](design/production/death-house-playthrough.md) tracks the outstanding full phone playthrough.

## Recently delivered outside the priority list

[Full-screen exploration · Option B](design/production/object-menu.md) · Dedicated Brain Tree XX · **100%** · 21/21 · [Android 0.114 follow-up](evidence/production/object-menu/r2/receipt.md)

## Easiest to hardest

This ranking retains earlier entries for reference. Completed work is marked inline. It shows the two spell subtasks and the verification check individually. The numbers here are ranks. **P3** means Priority 3. [Priority order](#priority-1) is tracked above.

The ranking includes implementation, integration and verification. Waiting for player input adds no development effort. The [shared menu](design/production/optional-rules.md) now saves preferences. Each optional rule below still needs its gameplay effect. Items close together could swap as the scope becomes clearer.

### Small changes and checks

1. **Verify a live Ask the DM description** · Awaiting verification — The emulator passed. Only a deliberate question on the enrolled phone remains, assuming it succeeds.
2. **Five-foot diagonals** · P4 · [Completed in 0.63](evidence/production/spells/overnight/diagonals/receipt.md).
3. **Increased XP gain** · P4 — Apply one multiplier to XP awards. Death House uses milestones, so this setting will have no effect there.
4. **Exploration speed** · P4 · [Fast run in 0.63](evidence/production/spells/overnight/fast-run/receipt.md) · [1×, 2× and 3× in 0.105](design/production/continuity56.md#0105--december-16--exploration-speed).
5. **One-action rituals outside combat** · P4 · [Completed in 0.64](evidence/production/spells/overnight/rules-phone/receipt.md).
6. **Increased and unlimited carry weight** · P4 · [Completed in 0.64](evidence/production/spells/overnight/carry-final/receipt.md).

### Focused changes across a few screens or rules

7. **Remove routine action confirmations** · P3 · [Completed for reader 8](evidence/production/spells/overnight/release61.md).
8. **Review other expansion books for gaps** · P4 — Compare the candidate books with existing inventories. Implementing their contents is separate.
9. **Best party member for skill checks** · P5 · [Completed in 0.66](evidence/production/spells/overnight/suggestions-final/receipt.md).
10. **Concentration failsafe** · Spell subtask · [Completed on current House routes](evidence/production/spells/overnight/preview-closure/receipt.md).
11. **Custom character portraits** · P4 · [Completed in 0.63](evidence/production/spells/overnight/portraits/receipt.md).
12. **Free racial feat at creation** · P4 — Connect the [existing eligibility filter](campaign/character-build/feats/index.cjs) to both editors and grant exactly one qualifying choice where available.
13. **Expanded Countercharm** · P4 — Add a shared action for two classes and resolve range, eligible creatures and condition removal.
14. **Quick attunement and unattunement** · P4 — Enforce item eligibility, an action to attune and ten minutes to remove the bond. Handle interruptions.

### Multiple systems or substantial verification

15. **Optional trailing camera #44** · P3 · [Completed in 0.112](design/production/follow-camera.md#integrated-result).
16. **Character progression and lasting consequences** · P3 — Most checks passed. The remaining comparisons need the expanded creator and interrupted play.
17. **Adaptive music and ambient sound** · P4 — Connect existing audio transitions to room changes, fights and returns to exploration.
18. **Improved spell previews** · Spell subtask · [Completed for current House offers in 0.98](evidence/production/spells/overnight/release98.md).
19. **Extended buffs outside combat** · P4 · [Completed in 0.65](evidence/production/spells/overnight/buffs-final/receipt.md).
20. **Animated 3D dice and shake-to-roll** · P3 · [Completed for eligible prompts in 0.62](evidence/production/spells/overnight/roll-final/receipt.md).
21. **Phone character builder** · P3 — Finish playable class features for both characters and compare party combinations across restart.
22. **AI DM reasoning and answers** · P2 · [Offline checks complete](evidence/production/spells/overnight/release61.md). See #30 for the separate live check.
23. **Magic effects on the 3D map** · P2 · Completed in [0.62](evidence/production/spells/overnight/release62.md).
24. **Import character builds from other apps** · P5 · [Completed in 0.66](evidence/production/spells/overnight/import-source/receipt.md).
25. **Eight shared 3D character models** · P3 · Completed in [0.62](evidence/production/spells/overnight/release62.md).
26. **Downloadable game content without an app update** · P2 — Build on [existing content packs](design/production/32.md). Spells, maps and classes all need compatible loading, recovery from failed downloads and save support.
27. **Manage local development agents** · P1, paused — Connect the [local supervisor](design/production/local-agents.md) to staged tasks, coordinate shared GPU access and measure the review work left per accepted change.

### Large content and campaign projects

28. **[Death House playthrough and fixes #41](design/production/death-house-playthrough.md)** · P1 — Two phone journeys with targeted repairs. Rank depends on what the first run uncovers.
29. **Voice every narrator line** · P5 — Produce, index and synchronize recordings for every passage. Scope depends on script length.
30. **Voice NPC dialogue** · P5 — Add distinct, consistent voices across speakers, branches and repeat encounters.
31. **Nieb’s feat replacements** · P4 — Compare every listed revision, implement its specific effects and retain older character choices.
32. **3D Room Builder** · Tracked separately — Reconcile remaining original geometry, visibility and interaction checks with the [complete desktop catalog](#open-work-tracked-separately).
33. **[Offline Death House and automatic sync #42](design/production/death-house-offline.md)** · P1 — Run the rules on Android and reconcile existing and new campaigns across interruptions without lost or duplicate progress.
34. **Mystic and Mystic Expansion through level 5** · P2 — Complete powers for twelve Orders, verify both party roles and test recovery through level 5.
35. **Xanathar’s Guide to Everything** · P4 — Extend existing spell and feat work across the remaining book content.
36. **Tasha’s Cauldron of Everything** · P4 — Full coverage also means integrating optional class features with existing 2014 choices. The order of the two books is provisional.
37. **All spells through 7th level** · P1 — All 479 entries are registered. Playable targeting, costs, effects and recovery across the full set drive the remaining effort.
38. **[Travel and progression beyond Death House](design/production/world75.md)** · P5 · Open for lawful exit, return and capability parity. The 0.155 evidence covered one-way travel.
39. **[Universal campaign loader #66](design/production/campaign-loader66.md)** · P1 · completed in 0.149 — Load a supported adventure from data files, with its own menu entry and saves, without app edits.
40. **[Automatic exception management #71](design/production/exception-management71.md)** · P1 complete · Group failures, attempt safe repairs, verify each change and escalate only unresolved cases.
41. **[Automatic playtesting #70](design/production/automatic-playtesting70.md)** · P1 complete · Generate legal journeys, check alternate outcomes and catch softlocks and broken saves.
42. **[Declarative gameplay engine #67](design/production/declarative-gameplay67.md)** · P1 complete · Describe traps, puzzles, conversations and effects in campaign data using shared rules.
43. **[Automatic map reconciliation #69](design/production/map-reconciliation69.md)** · P1 complete · Resolve conflicting outlines, travel squares, walls, stairs and blocked approaches from measured evidence.
44. **[Automatic adventure interpretation #68](design/production/adventure-interpretation68.md)** · P1 complete · Turn source material into cited campaign records and ask an agent only about unresolved passages.
