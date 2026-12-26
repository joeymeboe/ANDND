# Eight shared 3D character models

The eight original silhouettes now support the [3D character builder](character-studio.md). For new models, outfits and accessories, see [character assets](character-assets.md).

[Priority 3 · #10](../../TODO.md#priority-3) · [Requirements](../../ROADMAP.md#priority-3) · Brain Tree XX · Revision 1 · Accepted

Assign an adventurer by class and let the player switch among eight silhouettes. The chosen model must survive actor changes, exploration, combat and restart. Keep portraits independent. Leave face, hair, build and outfit editing outside this work.

**Existing inputs.** [Proposed mapping](phone-builder.md#eight-models), [art schedule](27.md), [hero extractor](../../game/hero-pack.cjs), [orbit draw](../../game/room-hero.js), [pose checks](../../tests/room-hero.cjs) and [combat presentation](../../game/board3d.js). The single generic hero supplies the movement baseline.

**Proposed contract.** Use stable cosmetic IDs. Rogue, Cleric, Ranger, Barbarian, Monk and Bard default to their namesakes. Fighter and Paladin use Warrior, Druid uses Ranger, and Wizard, Sorcerer and Warlock use Wizard. Missing or unknown class mappings use the current generic hero. A manual choice survives later class changes until reset to automatic. Store only the selection per character, never mesh bytes or mechanical grants. Use original or approved assets only.

**First acceptance case.** Start a Fighter and Paladin. Both resolve to Warrior. Override only the Paladin with Cleric, enter combat, switch the selected actor, restore and reset to automatic. The Paladin keeps Paladin rules throughout. The Fighter never changes appearance.

## Schedule

N = 2 and M = 2. The first branch delivers a verified model library and the second delivers consistent party appearance. Each separates two independently checkable outputs. All four leaves and three integrations are expanded. Needs lists blocking completions. Linked references are available inputs.

| ID | Parent | Depth | Output | Needs | Window | Hours | Status |
|---|---|---|---|---|---|---|---|
| 1.1 | 1 | 2 | Class resolution | — | W01 | 2–4 | checked |
| 1.2 | 1 | 2 | Model set | 1.1 | W02 | 24–56 | checked |
| 1 | root | 1 | A verified model library | 1.1, 1.2 | W03 | 3–6 | checked |
| 2.1 | 2 | 2 | Choice and persistence | 1 | W04 | 5–10 | checked |
| 2.2 | 2 | 2 | Scene adapters | 2.1 | W05 | 8–16 | checked |
| 2 | root | 1 | Consistent party appearance | 2.1, 2.2 | W06 | 3–5 | checked |
| root | — | 0 | Accepted model choices | 1, 2 | W07 | 2–4 | checked |

**Uncorrected estimate** of 47–101 active person-hours including integration and verification. Low confidence. Proposed roles share one serial schedule. Each window starts when its dependencies and owner are available and closes within its listed active hours. No deadline or budget supplied. Track access, review and environment waits separately. Elapsed duration depends on those waits and staffing.

## SMART tasks

| ID | Specific | Measurable | Achievable | Relevant | Time-bound | Execution |
|---|---|---|---|---|---|---|
| 1.1 | Give both renderers one class-to-model resolver and explicit override. | Enumerate 12 defaults, eight overrides, reset and an unknown class. Save a mapping diff with zero wrong matches. | Rules owner uses the phone table and creator class keys. | Keeps identity stable across scenes. | W01 after kickoff | Normalize IDs, choose override or default, compare each output. |
| 1.2 | Deliver eight distinct silhouettes with compatible local axes, gait and palettes to the packer. | Capture each idle and walking from four headings. Require grounded feet, intact colors, recognizable silhouettes and asset provenance. Save contact sheet and bounds. | Art owner uses 1.1 and the original hero. Provisional missing art requires approved source or original work before inclusion. | Makes the class cues visible at map scale. | W02 after 1.1 | Inventory assets, prove one variant, finish the other seven and check poses. |
| 2.1 | Expose automatic selection, override and reset for each actor with backward-compatible storage. | Change both builds, cancel one change and reopen an older party. Save a comparison showing independent choices and identical rules data. | Creator owner uses branch 1 and [creator](../../game/creator-ui.js). | Keeps overrides independent from class mechanics. | W04 after 1 | Bind choice to stable actor, stage changes, restore after Back and commit. |
| 2.2 | Resolve the same ID in exploration and active combat, including context recreation. | Exercise all eight in both views at 320 and 390 px. Require actor agreement, correct facing and selection, no duplicate mesh and safe missing-asset fallback. Save frames. | World owner uses 2.1 and existing orbit and combat paths. Identify the active combat renderer before editing. | Prevents a character changing appearance at encounter boundaries. | W05 after 2.1 | Bind approved slots, reuse buffers, switch actors and recreate the context. |

## Integration checks

Each owner combines the scheduled children after their evidence passes. Record the revision, comparison and exceptions before acceptance. Root review is independent.

| ID | Proposed owner | Window | Method and output | Pass condition and evidence |
|---|---|---|---|---|
| 1 | Art lead | W03 | Join the mapping and mesh inventory into a versioned pack with bounds and license manifest. | Resolve every supported ID to exactly one model and reject unrelated scene content. Save size and hashes. |
| 2 | Client lead | W06 | Carry the two chosen IDs through switch, encounter entry, exit and cold restore. | Both slots match their selections in every capture and camera anchors remain within one CSS pixel. Save the route sheet. |
| root | Reviewer | W07 | Compare assembled pack, creator choices and both scene adapters against the class table. | All eight have matched visual evidence, old parties load and outcomes are unchanged. Record coverage and exceptions. |

## Automation opportunities

- **1.1** Generate the resolver matrix from the approved table.
- **1.2** Batch bounds and pose captures. Leave silhouette review independent.
- **1** Compare packed ranges to the manifest.
- **2.1** Compare mechanical fields before and after all cosmetic changes.
- **2.2** Reuse the turntable harness across model IDs.
- **2** Replay the same route with swapped slots.
- **root** Join screenshots and resolver results by model ID.

**Planning check.** The coordinator uses the Brain Tree shape helper and a shared check of SMART fields, dependencies, integration windows and local links.

## Handoff

[0.62 review](../../evidence/production/spells/overnight/release62.md). 7/7 accepted. Both roles and the current combat crop were checked. Model choices remain local.
