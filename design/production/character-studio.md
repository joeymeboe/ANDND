# 3D character builder · Brain Tree XX

Revision 2. The fast track extends [the phone builder](phone-builder.md) and [eight models](shared-models.md) under #5 and #10. The tree has three branches at depth two, nine work items and four integrations. Art, editing and persistence can proceed independently against one contract. Chat 1 owns integration. Each chat uses its assigned private stage during the current Android candidate freeze.

## Player goal and choices

Build either adventurer from a real moving tabletop figure. Turn it, check the face, pick a silhouette and change its build, skin, features, hair and fabric. See the change immediately, compare it against the original, then keep it or back out. Walk the same figure into the campaign and see it in combat. Keep quick start, older characters, class defaults, independent portraits and saves intact. Everything runs locally. No change to inventory, ability scores, collision, initiative or the campaign journal.

The [original phone study](../../renders/character-builder/README.md) shows the intended close-up, hair choices and swatches. [The compact follow-up](../../renders/compact-builder/README.md) preserves optional appearance. The model extractor, eight accessories and walking rig already work in game. Reuse the art and the original faceted style. This pass targets discrete options and useful visible detail at play scale. Free sculpting, photo generation and simulating worn equipment have separate requirements.

[Black Desert Mobile](https://www.world.blackdesertm.com/Ocean/Wiki?wikiNo=34) starts with presets. [Final Fantasy XIV](https://na.finalfantasyxiv.com/game_manual/start/) provides a movable camera for inspection. [Hero Forge](https://heroforge.com/content/support-docs/color/) pairs preset colors with specific changes. [Diablo Immortal](https://news.blizzard.com/en-us/article/23891310/crash-into-hells-minions-in-terrors-tide) allows appearance changes after creation. Use quick outfits, a reversible turntable, named swatches and re-entry from the sheet. Keep the 3D figure visible as the player chooses. No gallery or online service.

## Shared contract

The [asset engine](character-assets.md) provides stable IDs for additional outfits and one optional accessory. A selected accessory stores version 2 of the following value with an additional item ID. Removing it restores version 1 or the original string when all details are defaults. The character sheet and creator use the same picker. New campaigns reserve both local choices before bookmarking and sending the creation command. A failed reservation preserves the draft, and a failed bookmark removes only the unchanged new appearance.

Use existing bundled files and local browser assets. No extra transport, worker, game protocol or model download. Keep previous string IDs for Auto and all eight unchanged models. For customized picks use an exact plain object with fields in this order.

```
{v:1,style:"auto",build:0,face:0,skin:0,hair:0,hairColor:0,cloth:0}
```

All details are bounded integer indices. Zero means original. Build 1 Lean and 2 Broad. Face 1 Angular and 2 Round. Skin 1–6 Porcelain, Sand, Bronze, Umber, Ebony and Olive. Hair 0 Outfit retains original headgear. Hair 1 Crop, 2 Bob, 3 Topknot and 4 Braids replace headgear. Hair color 1–6 Ebony, Chestnut, Copper, Gold, Silver and Plum. Cloth 1–8 Ruby, Saffron, Forest, Lagoon, Cobalt, Amethyst, Pearl and Onyx. Use hair color controls only with styled hair. Any art correction must be reflected in the palette and descriptions. No invisible choices. A fallback actor has the original adventurer shape.

Chat 3 supplies HeroAppearance.catalog (frozen object mapping each numeric field name to an array of labels starting with Original or Outfit), HeroAppearance.colors (skin, hairColor, cloth arrays of CSS hex, null at 0), HeroAppearance.describe(pick) returning a fresh normalized full object, value(pick) returning a safe string or customized object, resolve(cls,pick) returning the existing ID for simple picks or object with resolved style for the renderer. Keep normalization and keys deterministic. Chat 2 consumes model strings or these resolved plain objects inside RoomHero.draw without mutating callers. Shared swatch hex values go in the contract handoff. Chat 4 calls the exported methods at interaction time. Callbacks and existing automatic type defaults survive. Chat 3 owns all of hero-appearance.js except the picker function. Chat 4 replaces just that function via its own code block. Chat 3 and Chat 4 coordinate on creator-ui.js through Chat 1. The 3D preview uses only the real RoomHero. Visual differences must survive walking, HUD thumbnails and combat.

## Execution

Each leaf starts when its listed inputs are available and finishes at its stated handoff, before the enclosing review. Times are milestone based. No calendar deadline was supplied. Keep a clean checkpoint on a user pause or weekly reset. Track interventions and automation using windfall tasks prefixed studio. Independent acceptance remains with Chat 1.

| ID | Owner | Input, sequence and purpose | Required evidence before handoff | State |
| --- | --- | --- | --- | --- |
| 1.1 | Chat 2 | Inspect base mesh regions and silhouette extras. Separate head, clothing and uncovered body so colors do not bleed. | Render unchanged original and all eight original styles. Match old poses and base feet. | Complete |
| 1.2 | Chat 2 | After 1.1 build the original body and face variants and four hair meshes. Fit them to the animated head, suppress covered headgear. | Front and back, full and close views show distinct choices without clipping on a warrior and wizard. | Complete |
| 1.3 | Chat 2 | After 1.1 apply color slots to the actual actor path. Preserve original gait and restore graphics state. | Compare distinct same-class actors in motion. Cover every advertised choice, default and disposal. | Complete |
| 1 | Chat 1 | Join 1.1–1.3 in a single reusable actor. Reject substitution of a preview-only mesh. | Original and customized frames agree at game scale. | Complete |
| 2.1 | Chat 4 | From the picker and sketches build a full-body lit preview with turn, face zoom and return to front. | At 320 and 390 px inspect drag, turn buttons and overflow. Stop frame callbacks on exit. | Complete |
| 2.2 | Chat 4 | Using 2.1, group visible outfits, face, build, skin, hair and colors in thumb-sized controls. Keep active choice obvious. | Apply, revert, Back and failed write preserve intent. Automatic remains available. Verify one custom actor using branch 1. | Complete |
| 2.3 | Chat 4 | Connect the same editor to Build, Review and existing sheets through the current UI, retaining hero or ally, scroll and drafts. | Entry, cancel and save for both members without changing a rules selection. Full forms remain usable on small phones. | Complete |
| 2 | Chat 1 | Join 2.1–2.3 with the actor. Inspect narrow and wide game captures, contrast, alignment and tap targets. | One full edit and one cancel leave the correct figure visible. | Complete |
| 3.1 | Chat 3 | Implement the versioned cosmetic value, catalog, defaults and strict legacy round trips. | Bad inputs return safe defaults. All eight legacy choices and independent Auto survive. | Complete |
| 3.2 | Chat 3 | Using 3.1 carry both appearances through the existing draft, bookmark and map/turn actor paths. Bound temporary thumbnail memory. | Reopen a two-seat draft, exchange active characters, cold resume and compare choices. No new gameplay fields or portrait replacement. | Complete |
| 3.3 | Chat 3 | Exercise the shared runtime and HUD with identical class defaults and different edits. Compare history before and after a cosmetic change. | Prove equivalence in exploration and combat, and that a failed local write never clears the other member. | Complete |
| 3 | Chat 1 | Review 3.1–3.3 together. Preserve the same artwork across the builder and game. | Compare the actual resolved picks, gameplay output and cold reload. | Complete |
| root | Chat 1 | After 1, 2 and 3, combine a single playable build, inspect real phone-width captures, run the focused release path, and report evidence and gaps. | Both figures survive editing, first play, combat and restart. Supply the actual publication receipt or precise blocker. | Complete |

## Integrated in Android 0.171

All 13 tasks passed. See the [shared verification record](../../evidence/production/character-studio/receipt.md). The release client retained the two figures across cold resume and drew the chosen model in combat. A simulated storage failure returned to review without a partial campaign. The signed APK was published through the enrolled channel.
