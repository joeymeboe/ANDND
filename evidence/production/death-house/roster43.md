# Starting characters · 2014.core.2 · December 14, 2026

[Choice contract](../../../design/production/death-house/interface43.md) · [Two drafts and reference sheets](party43.json) · [Shared derivation](../../../game/creator-rules.js) · [Class choices](classes43.md) · [Composition tests](../../../tests/production-creator43.cjs)

## C.1.1 coverage index

Edition 1 remains the reader for Human Fighter, Wizard and Rogue openings with two original backgrounds and selected kits. The new reader uses explicit `creator:2` in both the area and each draft. Hero and ally can repeat a class. The editor may recompute dependent picks after changes. Submission requires exactly the current fields, legal values, counts and distinct names. Supplied totals, stale choices, unavailable alternatives and mixed revisions are rejected. Only an explicit roll produces dice.

The index is executable. `Characters.creator2.options(d).fields` enumerates the legal IDs, option labels, counts and groups for the given parent choices. `review(d,id)` partitions the grants by source and produces the resulting actor and profile. Use the catalog below and these calls together to inspect every branch. Coverage here means an implemented choice or sheet calculation. Combat and exploration actions need separate evidence at C.3.1.

| Class | Hit Die | Class skills | Required decisions and level 1 grants | Spell or resource target |
| --- | --- | --- | --- | --- |
| barbarian | 12 | 2 | Rage, unarmored defense | 2 rages |
| bard | 8 | 3 | Three instruments, inspiration | CHA, 2 cantrips and 4 known |
| cleric | 8 | 2 | Knowledge, Life, Light, Nature, Tempest, Trickery or War, domain choices and permanent spells | WIS, 3 cantrips plus grants |
| druid | 8 | 2 | Druidic, herbalism, nonmetal gear | WIS, 2 cantrips |
| fighter | 10 | 2 | One of six styles, Second Wind | 1 use |
| monk | 8 | 2 | One instrument or artisan tool, martial arts, unarmored defense | Conditional d4 |
| paladin | 10 | 2 | Divine Sense, Lay on Hands | CHA uses, pool 5 |
| ranger | 10 | 3 | Favored enemy, possible two humanoids, eligible language, terrain | Conditional bonuses |
| rogue | 8 | 4 | Two Expertise choices including eligible tools, Cant | Sneak Attack 1d6 |
| sorcerer | 6 | 2 | Draconic bloodline with ancestry or Wild Magic | CHA, 4 cantrips and 2 known |
| warlock | 8 | 2 | Archfey, Fiend or Great Old One, extended list | CHA, 2 cantrips and 2 known, 1 slot |
| wizard | 6 | 2 | Book of 6, preparation, rituals, recovery | INT, 3 cantrips |

The [class catalog](../../../game/creator-classes.js) gives individual training, spell, action, effect, save and resource IDs. [Choice checks](../../../tests/house-classes43.cjs) are owned by Chat 2. Standard casters start with two first-level slots except Warlock. Cleric, Druid and Wizard prepare at least one ordinary spell with the casting modifier plus level. Permanent grants are additional.

| Indexed family | Applicability and dependent controls | Test target |
| --- | --- | --- |
| [Origins](../../../game/creator-origins.js) | Dwarf Hill or Mountain and tool, Elf High with wizard cantrip and language or Wood or Drow, Halfling Lightfoot or Stout, Gnome Forest or Rock, Dragonborn ancestry, Half-Elf abilities and skills, Half-Orc, Human language, Tiefling | [Starting bonuses, subraces and innate grants](../../../tests/production-origins43.cjs) |
| Backgrounds | Acolyte, Charlatan, Criminal or Spy, Entertainer or Gladiator, FolkHero, GuildArtisan or GuildMerchant, Hermit, Noble or Knight, Outlander, Sage, Sailor or Pirate, Soldier, Urchin. Standard or custom replacement feature, skills and split between languages and tools. Equipment follows the chosen package. | Same origin test, duplicate or unavailable training, custom choices and source feature |
| Ability | Standard array, 27 point budget, manual or 6 sets of 4d6, ability bonuses applied afterwards | Composition test, invalid multiset and modified dice |
| [Starting gear](../../../game/creator-gear.js) | Eligible class and background packages or class-specific funds. Each purchase uses legal remaining money. Loadout depends on carried items, training and handedness. | [All kits, prices, funds, AC, speed and load](../../../tests/production-gear43.cjs) |
| Story | Optional alignment, personality, ideals, bonds and flaws | Plain text limits, omitted from shared DM summary |

**Rules references.** 2014 Player’s Handbook chapters 1–5 and 10–11. See [character steps](https://www.dndbeyond.com/sources/dnd/basic-rules-2014/step-by-step-characters), [races](https://www.dndbeyond.com/sources/dnd/basic-rules-2014/races), [classes](https://www.dndbeyond.com/sources/dnd/basic-rules-2014/classes), [backgrounds](https://www.dndbeyond.com/sources/dnd/basic-rules-2014/personality-and-background) and [equipment](https://www.dndbeyond.com/sources/dnd/basic-rules-2014/equipment). Optional feat-based variant Human has no approved feat policy in this campaign. Hold it separately. Core Human is included. No additional sourcebooks, model or portrait requirement.

## Checked examples and limits

- The public fixture fixes level 1 Rowan as Fighter with 12 HP and 19 AC, and Vale as Rogue with 10 HP and 14 AC. Each accepts an alternate language. Each rejects extra HP, changed inventory, forged skills, invalid language, stale fields and malformed notes. The test reads the fixed example, including the expected saves and trained skills.
- `node tests/production-creator43.cjs` passed all 144 ordered class pairs in two independent JS contexts, 1,404 class, race family and background default compositions, four score methods, worn-armor penalties, skill and tool Expertise, Knowledge domain training, separate spell resources and rests. Composition includes legal edits and weight checks. This total does not enumerate every combination of dependent choices.
- `node tests/production-desktop43.cjs` uses the actual encrypted transport and a disposable DM. It exercises both Wizards, rolled companion dice, cold reread of the pinned edition and lost replies. This leaves the actual house join open.
- The purchase editor permits 20 item types and 100 units per type. Unlisted weights remain unknown. A net can be carried but lacks a tactical binding. Spell and feature IDs describe choices only until verified in play. The real phone starts remain on the existing edition. The implementation must fit the encrypted file limit before activation.

**Reassessment.** Basic roster and sheet composition are working for all 12 classes. The large outstanding cost is executable actions and class-specific growth. Do not extrapolate that work from the number of defaults. Chat 2 may use the examples immediately. P.1.2 may use the stable actor IDs and roster.
