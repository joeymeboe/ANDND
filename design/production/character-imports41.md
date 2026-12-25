# Importing characters from other apps

[Roadmap request](../../ROADMAP.md#low-priority) · [Campaign creator](creator41.md) · [Character coverage](01.md#continuation)

**Research only.** The first candidate is a local Foundry VTT character JSON file from the dnd5e 3.3.1 game system. It has a documented export action, published field definitions and a way to make disposable fixtures. The file would open a review in the ordinary creator. This research adds no importer to Android and leaves the roadmap item open.

## Export options

| Source | How to get the data | Proposed handling |
| --- | --- | --- |
| [Pathbuilder 2e](https://pathbuilder2e.com/) | Open the character, then **Menu → Export JSON → View JSON**. Copy the JSON itself. [Pathmuncher's walkthrough](https://docs.ddb.mrprimate.co.uk/docs/pathmuncher/getting-started) distinguishes the full payload from a numeric lookup ID. | Pathfinder 2e has a different ruleset. Identify it and explain the difference. Offer to copy the name into an empty 5e draft only on request. No network lookup. A direct mechanical conversion would need its own design. |
| [Foundry VTT](https://foundryvtt.com/article/actors/) | Right-click the character in the Actors directory and choose **Export Data** for a JSON file. | Start with [dnd5e 3.3.1](https://raw.githubusercontent.com/foundryvtt/dnd5e/release-3.3.1/system.json) on Foundry 12. The [4.0 release](https://github.com/foundryvtt/dnd5e/releases/tag/release-4.0.0) adds 2024 alongside 2014 rules. Treat mixed or unrecognized versions as unresolved. |
| [D&D Beyond](https://www.dndbeyond.com/posts/1059-how-to-create-your-first-dungeons-dragons) | In Character Builder, open **What's Next → Export to PDF**. The [community instructions](https://www.dndbeyond.com/forums/d-d-beyond-general/general-discussion/228735-looking-for-c-s-pdf-with-edit-fields-help) also describe exporting from the character's Manage menu. | Use the sheet for manual review first. Printed totals alone cannot establish the base array, class choices or edition. Do not depend on login cookies or hidden character endpoints. |
| [Borealis](https://borealisbuilder.com/) | Desktop **File → Export to bundle** or phone **More → Share as a file**. Its [transfer guide](https://borealisbuilder.com/guides/move-characters-between-devices) describes a `.borealis` file containing selected characters and optional content packs. | Both 2014 and 2024 characters exist. Check each character's edition independently. The guide does not establish the internal schema. Defer bundle decoding and exclude pack installation. |

### Pathbuilder example

The [published importer issue](https://github.com/MrPrimate/pathmuncher/issues/49) and [Fantasy Grounds importer thread](https://www.fantasygrounds.com/forums/archive/index.php/t-77652.html) show a `success` flag and a `build` object with class, level, ancestry, heritage, background, ability breakdown, proficiencies and feats. The forum also records a version dependency and equipment name differences. A familiar class name or six apparent ability scores are insufficient to prove compatibility.

An abbreviated synthetic example for the format detector follows. Even this human fighter must stop at a Pathfinder notice.

```json
{"success":true,"build":{"name":"Hazel","class":"Fighter","level":1,"ancestry":"Human","heritage":"Versatile Human","proficiencies":{"fortitude":4,"reflex":2,"will":2}}}
```

## First 5e mapping

Use the [Foundry document metadata](https://foundryvtt.com/api/v12/interfaces/foundry.data.fields.DocumentStats.html) to distinguish the host and game system versions. A [public 3.1.2 debugging example](https://github.com/foundryvtt/foundryvtt/issues/10864) illustrates the actor envelope and effects. It is a different version and an object inspection. No complete 3.3.1 Actor export was verified in this review. The following reduced fixture is original and illustrates the published 3.3.1 model.

```json
{
  "type": "character", "name": "Hazel",
  "_stats": {"coreVersion":"12.331","systemId":"dnd5e","systemVersion":"3.3.1"},
  "system": {
    "details": {"race":"Human","background":"Traveler"},
    "abilities": {"str":{"value":16},"dex":{"value":14},"con":{"value":15},
                  "int":{"value":9},"wis":{"value":13},"cha":{"value":11}},
    "skills": {"ath":{"value":1},"itm":{"value":1}}
  },
  "items": [{"type":"class","name":"Fighter","system":{"identifier":"fighter","levels":1}}]
}
```

| Source | Destination and review |
| --- | --- |
| Actor type, name and metadata | Require a character of an explicitly supported system and version. Confirm 2014 rules. Apply ordinary name validation. Missing or conflicting metadata blocks automatic mapping. |
| [Class item](https://raw.githubusercontent.com/foundryvtt/dnd5e/release-3.3.1/module/data/item/class.mjs) | Require one `items[]` entry of type `class`. Map its `system.identifier` to a supported class and check `system.levels` against the opening. Flag higher levels and multiple classes before offering a rebuild. |
| [Race](https://raw.githubusercontent.com/foundryvtt/dnd5e/release-3.3.1/module/data/actor/templates/details.mjs) and [background](https://raw.githubusercontent.com/foundryvtt/dnd5e/release-3.3.1/module/data/actor/character.mjs) | Resolve local item references within the file or review literal names. Match only supported rules identities. Distinguish standard Human from variants. Never assign a similarly named background automatically. |
| [Ability values](https://raw.githubusercontent.com/foundryvtt/dnd5e/release-3.3.1/module/data/actor/templates/common.mjs) | Compare six `system.abilities.*.value` scores to the rebuilt profile. For this example, if standard Human and the sole +1 per ability are confirmed, suggest bases 15, 13, 14, 8, 12, 10 in STR to CHA order. Ask which method applies. A matching array cannot prove its generation method. Never invent dice or apply bonuses twice. |
| [Skill values](https://raw.githubusercontent.com/foundryvtt/dnd5e/release-3.3.1/module/data/actor/templates/creature.mjs) and [keys](https://raw.githubusercontent.com/foundryvtt/dnd5e/release-3.3.1/module/config.mjs) | Suggest Athletics for `ath` and Intimidation for `itm`. Check background grants, class eligibility, language and expertise separately. Confirm their source when ambiguous. Preserve unsupported proficiency levels as review issues. |
| [Spell items](https://raw.githubusercontent.com/foundryvtt/dnd5e/release-3.3.1/module/data/item/spell.mjs) and equipment | Inspect spell preparation mode and prepared flag. Check against the opening spellbook, active actions and preparation limit. Map only complete, unambiguous starting kits. Discard current charges and carried treasure. |

Hazel still needs a language, kit and confirmation of the score history and proficiencies. Opening the example must leave every existing draft and save untouched.

## Before enabling import

1. Export disposable actors from the pinned release. Include a Human Fighter and Wizard, an actor with item references, and a case outside the target edition. Record the exact versions and verify the exported envelope before implementing the reader. Store only original, minimal fixtures. Keep source packs and real player files outside the build.
2. Parse bounded local JSON as data. Ignore HTML, scripts, active effects, image links, module flags and foreign IDs. Never apply imported formulas. Show which mechanics were skipped. Reject malformed or ambiguous structures. Never transmit the source document.
3. Display each choice as matched, needs review or unsupported. Feed explicit selections through the [creator contract](creator41.md). Compare every adjusted choice to the original selection. Block confirmation until the player has resolved all required choices. Derive health, armor, abilities and spell resources locally. Validate the party again on the desktop.
4. Test cancel, repeated selection, one unresolved field, incompatible versions, multiclass, duplicate bonuses, Pathfinder detection, a missing companion choice and resume after confirmation. Require explicit consent to save a new draft. Reopen [#01 W10](01.md#continuation) for the expanded catalog.
