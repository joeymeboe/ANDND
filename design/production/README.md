# ANDND · Production plan

**First in Priority 1 · [#74 Universal Effects Engine](universal-effects.md)** · Implementation started. One system-agnostic engine for all gameplay effects, with mandatory checks for retired code and a Death House–Barovia round trip. Use [the new campaign baseline](universal-effects.md#supported-campaigns) for #74. The architecture review and release hold remain in force.

**[Engine registry](../engines.md)** · [Automation and Playtesting V2](engine-parity-v2.md) · [Original assessment](automation-parity.md) · [Registry Brain Tree](engine-registry.md) · [Source and dependency lookup](../../tools/engine_registry/README.md)

**[ANDND agent Stop hook](stop-hook.md)** · 13/13 verified. Main and child routes enabled. [Operator guide](../../tools/stop_hook/README.md#installation-and-pilot). [Results and limits](../../evidence/production/stop-hook/r1/receipt.md).

**[GitHub maintenance and instruction preservation](github-maintenance.md#execution-results)** · Active on Bazzite. [Hand off an accepted change or recover a transfer](../../tools/repository/README.md). [Windows contributions](../../WINDOWS.md#contribute-a-change-from-windows). Android delivery stays separate.

**3D characters in Android 0.171** · [Builder](character-studio.md) · [Models, outfits and items](character-assets.md) · [Add a model](../../tools/character-assets/README.md) · [Checks and limits](../../evidence/production/character-studio/receipt.md)

**Architecture review pending** · [Project-wide audit, removal and rebuild Brain Tree](architecture-audit.md). Recheck earlier design decisions against [AGENTS.md](../../AGENTS.md) before reuse. Treat the completion claims for upgrades 7 and 11 as historical test results only. Shared gameplay across campaigns and access from the unresolved threshold still require independent verification.

**Travel review open** · [Upgrade 11](world75.md) · [Historical evidence](../../evidence/production/world75/receipt.md). The earlier test required a resolved ending, projected a subset of powers and omitted return travel. Verify lawful crossings in both directions independently of story completion.

**Building and interior generation** · [Upgrade 9 Brain Tree XX](world74.md) · [0.154 results and limits](../../evidence/production/world74/receipt.md) · [25 in-game views](../../evidence/production/world74/art/sweep.json). Four additional Village entrances, five furnished floors and paired stairs. All 13 nodes accepted within the existing preview.

**Barovia in the production game** · [Brain Trees XX for upgrades 5–8](world73.md) · [0.153 integration and limits](../../evidence/production/world73/receipt.md) · [Village captures](../../evidence/production/world73/land/views.json) · [Automated run](../../evidence/production/world73/land/suite.json). The checks run alongside outdoor generation, object binding and party integration.

**Production 3D campaign integration** · [Four Brain Trees XX](world72.md) · [Reconstruction, in-game comparison and render distance](../../evidence/production/world72/receipt.md) · [0.152 release](../../evidence/production/world72/release.json).

**Five campaign authoring upgrades** · [Brain Tree XX](forge63.md) · [Three exams, interventions and release](../../evidence/production/forge63/receipt.md). Branch implementation is complete. Full automation remains open. The standalone three-map preview is part of Android 0.151.

**Table, conditional event and encounter interpretation** · [Brain Tree XX](interpretation68x.md) · [Integrated comparisons](../../evidence/production/interpretation68x/receipt.md). Three branches accepted, publisher obligations still open under #63.

**Campaign import upgrades under #63** · [Geometry](geometry63-upgrade.md) → [Prose](prose68-upgrade.md) → [Joint review and playtesting](integration63-upgrade.md). All three scoped Brain Trees accepted. The [paired comparison](../../evidence/production/campaign-import-comparison/receipt.md) separates automatic runs, corrections, review and token costs. Independent publisher imports remain held.

**Desktop campaign tools** · [Combined acceptance and usage](../../evidence/production/campaign-pipeline68-71/receipt.md) · [#70](automatic-playtesting70.md), [#68](adventure-interpretation68.md), [#69](map-reconciliation69.md), [#71](exception-management71.md) accepted in execution order. The supported controls passed. Independent publisher material and unverified crossings remain held under #63.

**Android 0.150 · [Declarative gameplay engine](declarative-gameplay67.md)** · [Acceptance and phone verification](../../evidence/production/declarative-gameplay67/receipt.md) · 13/13 accepted. [Supported rules](../../campaign/compiler64/gameplay67.md) feed [#68](adventure-interpretation68.md).

**Android 0.149 · [Campaign loader](campaign-loader66.md)** · [Acceptance and ZeroTier receipt](../../evidence/production/campaign-loader66/receipt.md) · 13/13 nodes accepted. [How to add a campaign](../../campaign/catalog66/README.md).

**Priority 1 · Adding campaigns** · [66 Universal campaign loader](campaign-loader66.md) · [67 Declarative gameplay engine](declarative-gameplay67.md) · [68 Automatic adventure interpretation](adventure-interpretation68.md) · [69 Automatic map reconciliation](map-reconciliation69.md) · [70 Automatic playtesting](automatic-playtesting70.md) · [71 Automatic exception management](exception-management71.md)

**Android 0.148 · [Gunpowder & Goblins](expedition65.md)** · [Second campaign and engine upgrades](../../evidence/production/expedition65/receipt.md) · All 21 nodes accepted. Published over ZeroTier. Six-area mine uses separate offline saves and 2014 rules profiles.

**Desktop · [Campaign compiler and unified runtime](campaign-runtime64.md)** · [Assisted six-area benchmark](../../evidence/production/campaign-runtime64/receipt.md) · Complete for the scoped desktop run. Automatic source conversion remains open.

**Priority 1 · [#63 Offline mapmaking](autonomous-mapmaking63.md)** · [Measured results](../../evidence/production/autonomous63/r1/receipt.md) · Controlled staging passed, publisher acceptance open

**Android 0.143 · [#61 Delete the old movement system](single-movement.md)** · Brain Tree XX · Revision 1 · 21/21 accepted · [Round trip and release](../../evidence/production/single-movement/r1/receipt.md)

**Android 0.142 · [#60 Unified dungeon simulation](unified-dungeon.md)** · Brain Tree XX · Revision 3 · 21/21 original checks · [Same-floor timing and release](../../evidence/production/unified-dungeon/r3/receipt.md) · Cross-floor bypass removed in #61

**Android 0.140 · [#54 Continuous rooms and floors](continuous-space.md)** · Brain Tree XX · 21/21 for Death House · [Evidence and limits](../../evidence/production/continuous-space/r1/receipt.md)

**Android 0.139 · Both complete for Death House** · [#52 Walkable floor coverage](floor-coverage.md) · [#53 Creature visibility independent of movement](creature-visibility.md)

[Combat engine · Brain Tree XX](combat-engine.md) · Android 0.123 · Placement on the exploration map, individual targets, connected group turns and offline recovery. [Evidence and limits](../../evidence/production/combat-engine/receipt.md)

[Seamless combat · Brain Tree XX](seamless-combat.md) · Android 0.122 · Shared exploration map, connected armor fight, roll details and Game Log. [Release evidence](../../evidence/production/seamless-combat/receipt.md)

[Option B combat · Brain Tree XX](combat-hud.md) · Android 0.120 · Initiative, tactical landing, grouped encounters and contextual controls. [Release evidence](../../evidence/production/combat-hud/r1/receipt.md)

[Offline engine batches](engine-batch.md) · [Operator guide](../../campaign/engine-batch/README.md) · [Results](../../evidence/production/engine-batch/receipt.md). Reuse public character, spell, animation, rule preference and quest checks across changes.

[Visual continuity and walking 0.56](continuity56.md) · Persistent creator tabs and smooth waypoint movement.

[Playable 3D adventurer](player-on-map.md) · [Connected Death House floors](connected-floors.md) · [0.55 integration and delivery](../../evidence/production/player-on-map/release55.md) · Main hall and Hunting Den round trip checked in the packaged client at both phone widths.

[Local agent administration · Brain Tree XX](local-agents-admin.md) · [Eight-job comparison and automation report](../../evidence/production/local-agents/admin/spells-boundaries-02/receipt.md)

[Death House rooms · 65/65 live](death-house-finish.md) · [Desktop release and automation report](../../evidence/production/mapmaking/finish/receipt.md) · [Current handoff](map-handoff.md)

[Agent handoffs](../../tools/handoffs/README.md) · [Universal handoff Brain Tree and checks](universal-handoff.md) · Resume adopted work in the shared workspace. Each plan keeps its existing review gates.

[Full-screen exploration · Option B](object-menu.md) · Android 0.114 · Right-side controls, persistent hints, overhead camera and both party sheets. [Release evidence](../../evidence/production/object-menu/r2/receipt.md)

[Optional follow camera · #44](follow-camera.md) · Android 0.112, selected adventurer, same-floor walking and foreground cutaway.

[Free room camera · Brain Tree XX](room-camera.md) · Released 0.53 with optional WebGL room controls. [Integration and receipt](../../evidence/production/room-camera/v1/root/receipt.md)

[Automated map review · Integrated](mapmaking-review.md) · [Results and exceptions](../../evidence/production/mapmaking/review/root/receipt.md)

[Two measured interiors deployed](../../evidence/production/mapmaking/pair/receipt.md) · [Six-room desktop handoff](map-handoff.md)

[Mapmaking V2.2 · Integrated](mapmaking-v22.md) · [18 previously unbuilt rooms](../../evidence/production/mapmaking/v22/root/receipt.md) · [Generator workflow](../../campaign/mapmaking/v2/generate/README.md)

[Mapmaking V2.1 · Integrated](mapmaking-v21.md) · [12-room benchmark](../../evidence/production/mapmaking/v21/root/receipt.md) · [Operator guide](../../campaign/mapmaking/v2/manager/README.md)

[Mapmaking Engine 2 · Integrated](mapmaking-v2.md) · [Desktop workflow](../../campaign/mapmaking/v2/README.md) · [Automation findings](../../evidence/production/mapmaking/v2/root/automation.md)

[Mapmaking Engine 1 · Brain Tree XX](mapmaking.md) · Four work assignments for desktop generation, bounded repairs and review by exception. [3D Room Builder](room-builder.md) retains the approved Hunting Den, the 64 other interior records and the playable release requirements.

[Magical effects and animation infrastructure](animation-engine.md) · Android 0.52 and the matching desktop host. [Coverage, gallery and delivery](../../evidence/production/animation-engine/v1/receipt.md).

**[Backlog priorities](../../TODO.md)** · Open items in priority order. These are [roadmap numbers](../../ROADMAP.md#backlog), separate from the production schedules below. The plans describe future work. Preserve existing holds and signed-off evidence.

1. **Priority 1** · [Death House playthrough and fixes #41](death-house-playthrough.md) · [Offline play and automatic sync #42](death-house-offline.md) · [Local play and batched uploads](local-first.md) · [Local development agents #39](local-agents-v2.md) remain paused. [Spells #1](spells.md#schedule) includes [previews #2](spells.md#75--preview-likely-outcomes-safely) and [concentration #3](spells.md#76--confirm-concentration-replacement). [Spell assignments](spells.md#four-chat-execution) · [Handoff](spells-integration.md) · `python3 -B tests/spells-tree.py` · [Instant room transitions and dimmed room memory #43](room-memory.md) · [0.105 · 21/21](../../evidence/production/room-memory/r1/result.md) · [0.106 movement redesign · 21/21](movement-architecture.md)
2. **Priority 2** · [3D magic #35](magic-on-map.md) · [Mystic #4](mystic.md) · [DM reasoning #32](dm-reasoning.md) · [Downloadable content #36](downloadable-content.md) · `python3 -B tests/mystic-tree.py`
3. **Priority 3** · [Routine actions #37](routine-actions.md) · [Phone creator #5](death-house/creator.md) · [Progression #7](death-house/progression.md) · [Shared models #10](shared-models.md) · [Animated dice #26](animated-dice.md) · [Background loading and save checks #75](background75.md)
4. **Priority 4** · [Nieb revisions #20](nieb-feats.md) · [Portraits #9](local-portraits.md) · [Carry weight #13](carry-weight.md) · [Fast run #14](fast-run.md) · [Racial feats #15](racial-feat-choice.md) · [Quick attunement #16](quick-attunement.md) · [Diagonals #17](five-foot-diagonals.md) · [Countercharm #18](expanded-countercharm.md) · [XP #19](increased-xp.md) · [Rituals #33](quick-rituals.md) · [Extended buffs #34](extended-buffs.md) · [Xanathar #21](xanathars-guide.md) · [Tasha #22](tashas-cauldron.md) · [Other books #23](expansion-gaps.md) · [Adaptive sound #25](adaptive-sound.md)
5. **Priority 5** · [NPC voices #28](npc-voices.md) · [Onward travel #11](post-house-travel.md) · [Skill suggestions #24](skill-check-suggestions.md) · [Narration #27](narrator-voice.md) · [Build imports #29](build-imports.md)

**Shared inputs.** [Supervised agent pilot](local-agents.md) · [Character engines](character-engines.md) and [first run](../../evidence/production/character-engines/v1/receipt.md) · [Optional rules menu](optional-rules.md) and [two-campaign check](../../evidence/production/optional-rules/v2/root/receipt.md). The nine optional effects reuse that menu. [Xanathar](xanathars-guide.md) supplies reviewed feats to [creation](racial-feat-choice.md). [Ritual timing](quick-rituals.md) precedes [buff lifetime](extended-buffs.md) when both apply. [NPC voices](npc-voices.md) owns shared speech playback used by narration. [Regional connections](22.md) remain subject to scope review.

**[Awaiting verification](../../ROADMAP.md#awaiting-verification)** · Item 30 needs a successful Ask the DM reply during normal phone play. [Ask the DM with a ChatGPT subscription](chatgpt-plan.md) · [Setup and use](../../campaign/chatgpt47.md) · 0.50 published over ZeroTier · [Phone receipt](../../evidence/production/31/delivery50.log)

**Current playtest scope** · The [Death House assignments and dependencies](death-house/README.md) cover the current dungeon. The four local plans supplement the original 32 schedules. Regional work stays parked until the scope review.

[Project log and account handoff](../../PROJECT_LOG.md) · [Test history](../../TESTING.md) · [Earlier campaign pause record](dm-work-ledger.md#paused-at-joeys-request)

[0.41 signed test](../../evidence/production/31/signed41.log) · [Private campaign opening](../../evidence/production/18/session40.md) · [Delivery status](../../evidence/production/31/delivery41.log) · [Open checks](../../evidence/production/31/remaining41.log) · [Character coverage](creator41.md)

[Full roadmap](../../ROADMAP.md) · Revision 2 · 32 items across five phases · three developers

**Goal** — Play a private 2014 5e campaign from character creation to an ending on Android. Return to the same decision after an interruption or long absence. Keep player knowledge separate from private campaign preparation. Verify a complete route, an alternative and recovery before release.

**Ownership** — [Three developer assignments and prompts](developers.md) divide the work by file. DM chat handles campaign and DM logic. World chat handles maps, the minimap and presentation. Game chat owns systems, integration, testing and Android releases. Keep #32 in Phase 1. Mod ideas are deferred.

**Status** — The 32 Brain Trees are fully expanded. Each has three branches at two levels, nine SMART tasks and four integration checks. That gives 288 tasks and 128 integrations. The schedule in each linked file owns its progress and evidence. The [work ledger](../../evidence/production/31/work31.md) and [earlier 0.32 check](../../evidence/production/31/backlog.log) record the release and outstanding handoffs. Run `python3 -B tests/production-trees.py --next all` for the current state. The [0.39 signed build](../../evidence/production/31/signed39.log) and [phone copy](../../evidence/production/31/delivery39.log) match. See [integration](integration-handoff.md) for room interruptions, measured save and rendering changes, and the protected campaign comparisons. The [0.32 test release](../../evidence/production/31/defects.md) includes [update recovery](../../evidence/production/29/stage31.md), [two protected Android starts](../../evidence/production/18/acceptance31.md), [the expanded class trial](../../evidence/production/32/trial31.md), [smoother stops](../../evidence/production/27/stride30.md), [grid and label improvements](../../evidence/production/27/light29.md), [action feedback](../../evidence/production/27/feedback29.md), [consistent encounter doors](../../evidence/production/31/doors28.log), [seven distinct figures](../../evidence/production/27/actors27.png), [furnished interiors](../../evidence/production/27/furnishings.log), [regional time and interrupted rests](../../evidence/production/06/run.md), [linked parties](../../evidence/production/32/story27.log), [reaction and elevation controls](../../evidence/production/26/board27.log), the [Pugilist trial](../../evidence/production/32/source.md) and [password-free saves](../../evidence/production/28/portable-ui.log), including [spell recovery on another profile](../../evidence/production/16/portable24.log). See the [world](map-handoff.md) and [DM](dm-handoff.md) handoffs for the other integrations. [API cost controls](13.md) passed for the supported offline test modes. Full-campaign acceptance is still open. A passing local check does not establish a physical phone result.

[0.26 handoff](../../evidence/production/31/handoff26.md) records the verified public scope for items 01–07. Other campaign data, new player options and physical Android measurements retain their own gates.

## Checking what can continue

Run `python3 -B tests/production-trees.py --next all` after a release and after a handoff. The [historical 0.32 backlog report](../../evidence/production/31/backlog.log) separates checks whose recorded prerequisites are satisfied, checks waiting for earlier work, explicit blocks and pending verification. A blocked row that also needs an earlier step counts once. A listed prerequisite determines when a result can be accepted. Other parts of the same task may still be feasible.

A release finishes the delivery step. Review each open branch independently, continue the parts that can run locally and revisit any newly available inputs. Record the exact missing input or verification for the rest. The 0.29 snapshot remains a historical record.

## Phase 1 · Foundations and player options

| Item | Owner | Needs at acceptance | Handoff |
| --- | --- | --- | --- |
| [01 · Complete character creation and party management](01.md) | Game chat | 02 | Character builds, party roster and stable actor IDs |
| [02 · Expand the shared 2014 5e rules engine and checks](02.md) | DM chat | — | Shared 2014 rules, eligibility, costs and reproducible checks |
| [03 · Complete spells, abilities, conditions and combat mechanics](03.md) | Game chat | 01 02 | Legal actions, targets, turn costs and effects |
| [04 · Implement inventory, equipment, currency and trading](04.md) | Game chat | 01 03 | Ownership, equipment, prices and transaction records |
| [05 · Implement resting, leveling, death and recovery](05.md) | Game chat | 03 04 | Resource recovery, progression and defeat transitions |
| [06 · Complete the connected-world and travel system](06.md) | Game chat | 04 05 | Area graph, travel time and persistent world state |
| [07 · Standardize movement, camera and interaction controls](07.md) | World chat | 06 | Consistent gestures, stable framing and return journeys |
| [32 · Custom player content from PDFs supplied in chat](32.md) | Game chat | 01 02 03 04 05 | Reviewed content packs, eligibility, effects and versioned saves |

## Phase 2 · AI Dungeon Master

| Item | Owner | Needs at acceptance | Handoff |
| --- | --- | --- | --- |
| [08 · Desktop-to-phone Ask DM transport](08.md) | DM chat | 13 | Phone and desktop transport, pairing and recovery |
| [09 · Dynamic narration and free-form conversation](09.md) | DM chat | 08 10 11 13 | Player-safe narration, free text and proposed choices |
| [10 · Validate AI decisions against the 2014 rules](10.md) | DM chat | 02 03 04 05 | Validate proposals against the current game before commitment |
| [11 · NPC personalities, knowledge and persistent memory](11.md) | DM chat | 02 | Per-NPC knowledge, personality and durable witness records |
| [12 · Dynamic quests and lasting world consequences](12.md) | DM chat | 06 09 10 11 | Quest decisions and exactly-once consequences |
| [13 · API cost controls and offline fallback](13.md) | DM chat | — | Usage limits, explicit spending, cancellation and offline alternatives |

## Phase 3 · First connected area

| Item | Owner | Needs at acceptance | Handoff |
| --- | --- | --- | --- |
| [14 · Build all 16 prototype locations in 3D](14.md) | World chat | 06 07 | Measured spaces, square movement and crossing anchors |
| [15 · Populate all 16 introductory locations](15.md) | DM chat | 14 | Approved occupants, encounters, items and discovery conditions |
| [16 · Connect exploration, dialogue, combat and quest progression](16.md) | Game chat | 07 12 14 15 | Connected play across the introduction and its return paths |
| [17 · Initialize campaigns and preserve concealed randomization](17.md) | DM chat | 15 | Reproducible, private starting state for a separate play |
| [18 · Playtest the complete introductory area](18.md) | Game chat | 16 17 | Full introductory round trip and alternate approach |

## Phase 4 · Complete campaign

| Item | Owner | Needs at acceptance | Handoff |
| --- | --- | --- | --- |
| [19 · Extract and interpret the remaining campaign guide](19.md) | DM chat | — | Source coverage and regional manifests with exceptions |
| [20 · Convert all maps into navigable 3D environments](20.md) | World chat | 14 19 | Walkable 3D scenes and verified transitions per region |
| [21 · Implement required NPCs, creatures and unique mechanics](21.md) | DM chat | 03 11 19 | Required actors, behaviors and special rules |
| [22 · Connect regions, quests and storylines](22.md) | DM chat | 06 12 20 21 | Linked regional routes and narrative dependencies |
| [23 · World events, factions and delayed consequences](23.md) | DM chat | 12 22 | Faction state, delayed effects and event order |
| [24 · Endings and failure states](24.md) | DM chat | 05 22 23 | Reachable conclusions and recoverable failure paths |
| [25 · Verify alternate routes and campaign continuity](25.md) | Game chat | 18 24 | Route coverage, continuity and campaign-wide reconciliation |

## Phase 5 · Finish and release

| Item | Owner | Needs at acceptance | Handoff |
| --- | --- | --- | --- |
| [26 · Finalize the mobile interface and accessibility](26.md) | World chat | 07 16 | Phone navigation, readability, touch and accessibility |
| [27 · Improve models, animations, lighting, sound and music](27.md) | World chat | 20 21 | Models, motion and sound integrated with scene cues |
| [28 · Complete long-term saves, backups and recovery](28.md) | Game chat | 05 12 17 | Long-term play identity, backups, restoration and migrations |
| [29 · Optimize performance, battery consumption and storage](29.md) | World chat | 26 27 28 | Measured device, battery, storage and latency results |
| [30 · Run automated and human end-to-end playtests](30.md) | Game chat | 25 29 32 | End-to-end evidence and prioritized reproducible findings |
| [31 · Fix remaining bugs and release the finished app](31.md) | Game chat | 30 | Repairs, final validation, signed delivery and release record |

## How the three chats work together

The numbers in **Needs at acceptance** refer to completed upstream roots. They gate final acceptance of that item. Start preparation with existing interfaces, public fixtures and isolated saves. Use the same rule for repeated batches, validating actual producer outputs before accepting a consumer. A sample region or one rules family cannot establish full coverage. Keep per-region or per-family progress and require a reconciled inventory before closing its overall item.

A possible completion order, with one active work window per owner, is shown below. The owner of each number is listed above. Where one owner is waiting for a dependency, advance the next independent window. The order does not require serializing the chats.

`02 01 03 04 05 06 07 13 08 10 11 09 12 14 15 17 16 18 19 20 21 22 23 24 25 26 27 28 29 32 30 31`

Start #01 and #02 together using the [current character contract](../character-rules.md). #13 and #19 can also start independently. #32 now has a verified PDF. Its source inventory defines the remaining rule work.

- **Rules and DM** — Exchange stable option, actor and action IDs, a rules revision, legal choices, costs and the current decision ID. #02 supplies shared arithmetic. #03 supplies tactical resolution. #10 screens proposed actions. The game alone commits. #09 and #12 can supply sample proposals before the real transport is finished. #13 governs requests, including failures, without depending on a working #08 connection.
- **Story and maps** — #14 publishes geometry and anchors for #15. #16 uses a fixture until #17 supplies the authorized start. #19 publishes approved region manifests. #20 and #21 can work against them in parallel. #22 joins them. Keep private sources, setup and play traces outside public builds, evidence and archives.
- **Release** — #26 and #27 agree on accessible media preferences early. #28 consumes the save contract, including version-pinned option fixtures from #32. #30 checks a frozen candidate and hands defects to #31. Fixes reopen affected checks on the new build. Handle normal test releases under [project instructions](../../AGENTS.md), including one KDE submission per finished update.
- **Reporting** — Every handoff identifies the input revision, expected result, evidence, exceptions and next owner. If a prerequisite changes, reopen affected records and recheck the dependent integration. A pending physical check or source review is recorded separately from successful simulations.

## Prior work and limits

The older [character](../characters-brain-tree.md), [combat](../encounters-brain-tree.md), [exploration](../exploration-brain-tree.md) and [campaign loading](../campaign-loading-brain-tree.md) records describe narrower test milestones. Preserve their evidence. The [0.19 host report](../../evidence/interactive-dm/host-019.md) establishes an offline foundation for Phase 2. The [phone pairing and disconnect](../../evidence/production/08/pair34.md) worked. Successful live responses remain unverified. Do not repeat updater checks or ask for routine installation confirmation.

For shared final signoffs, reconcile #08–13 with [Stage 6](../interactive-dm-brain-tree.md), #18 with [Stage 7](../first-area-brain-tree.md), #25 with [Stage 8](../full-campaign-brain-tree.md) and #31 with [Stage 9](../release-brain-tree.md). Respect their sequence. The numbered plans govern new scope. Keep independent exercises distinct from those signoffs.

Use local fixtures for development. No paid tests while an offline path remains. Do not look up keys for reassurance. No background generation, live benchmarks, automatic retries or hidden test data sent to providers. Use the [limited-use instructions](../../AGENTS.md) if genuine implementation work has no other way forward. Keep the current chat campaign paused. Preserve existing concealed setup.

## Effort and continuation

| Owner | Plans | Active hours | Integration hours included |
| --- | --- | --- | --- |
| DM chat | 14 | 786–1742 | 184–408 |
| World chat | 6 | 343–887 | 67–164 |
| Game chat | 12 | 738–1834 | 142–334 |

These estimates sum the described windows, including sample work already performed. Several cover only one region, rule family or device batch. They exclude unknown repetitions, external waits and parallel overlap. No deadline or elapsed release estimate is implied. Reconcile scope and update the schedule when the inventories are known.

Run `python3 -B tests/production-trees.py --next all` from the project root to verify ownership, links, schedules and dependencies, then print the current work for each owner. Use `--next dm`, `--next world` or `--next game` for one developer. The earlier `--next both` command lists all three. A partially tested later window stays separate from its upstream acceptance checks. Review the next window in the relevant item against actual files before implementation. A successful plan check certifies the records only.
