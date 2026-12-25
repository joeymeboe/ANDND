# Bell Lane · Character rules and reference sheets

[Stage 2 plan](characters-brain-tree.md) · [Actor rules](../game/characters.js) · [Party commands](../game/party.js) · [Rule results](../evidence/characters/rules.log) · [Party results](../evidence/characters/party.log)

This playtest uses the 2014 Basic Rules. Both new heroes enter the same solo encounter at level 5. Their class, two skill choices, ability preset, background, gear and prepared spells determine the sheet used in play. An optional second actor can help in conversation. The existing wizard resumes in place on upgrade.

## Character choices

| Area | Implemented scope | Reference |
| --- | --- | --- |
| Origin and scores | Human, speed 30 feet. Use the standard array, add 1 to each score and apply one level 4 improvement. Choose one of two arrangements per class. | [Character creation](https://www.dndbeyond.com/sources/dnd/basic-rules-2014/step-by-step-characters) and [human traits](https://www.dndbeyond.com/sources/dnd/basic-rules-2014/races) |
| Background | Traveler grants Perception and Survival. Scholar grants Arcana and History. These are two custom skill packages for this adventure. | [Custom backgrounds](https://www.dndbeyond.com/sources/dnd/basic-rules-2014/personality-and-background) |
| Proficiencies | Pick two different class skills outside the background pair. Both levels grant +3 once per trained skill or save. Wizards train Intelligence and Wisdom saves. Fighters train Strength and Constitution saves. | [Class lists](https://www.dndbeyond.com/sources/dnd/basic-rules-2014/classes) and [checks and saves](https://www.dndbeyond.com/sources/dnd/basic-rules-2014/using-ability-scores) |
| Champion fighter | Defense style, two attacks per Attack action, critical hits on 19–20 and one use each of Second Wind and Action Surge per rest. Choose Strength or Constitution +2 at level 6. | [Fighter progression](https://www.dndbeyond.com/sources/dnd/basic-rules-2014/classes) |
| Fighter gear | Owned kits switch together. Chain mail and Defense provide AC 17. A shield raises AC to 19 with the one-handed option. The two-handed option uses AC 17. Street changes replace the whole kit and keep item IDs. | [Equipment tables](https://www.dndbeyond.com/sources/dnd/basic-rules-2014/equipment) |
| Evocation wizard | Four cantrips, Intelligence-based attacks and saves, Arcane Recovery and eight prepared spells at level 5. Level 6 adds one preparation and one 3rd-level slot. | [Wizard progression](https://www.dndbeyond.com/sources/dnd/basic-rules-2014/classes) |
| Wizard gear | The ordinary focus has no bonus. A Cloak of Protection adds 1 to AC and every save. A Wand of the War Mage +1 raises spell attacks by 1 and leaves the save DC unchanged. The scenario provides both items already attuned and allows one active magic kit. | [Magic items](https://www.dndbeyond.com/sources/dnd/basic-rules-2014/magic-items) |

## Four worked examples

Ability and save columns use Strength, Dexterity, Constitution, Intelligence, Wisdom and Charisma in that order. The modifier for each score is half the difference from 10, rounded down. The table uses both default Traveler builds, the ordinary focus, the shield kit and the fighter’s Strength increase.

| Build | Scores | Saves | HP | AC | Insight | Class action | Slots |
| --- | --- | --- | ---: | ---: | ---: | --- | --- |
| Wizard 5 | 9, 15, 14, 16, 14, 12 | −1, +2, +2, +6, +5, +1 | 32 | 12 | +5 | Spell attack +6, DC 14 | 4, 3, 2 |
| Wizard 6 | 9, 15, 14, 16, 14, 12 | −1, +2, +2, +6, +5, +1 | 38 | 12 | +5 | Spell attack +6, DC 14 | 4, 3, 3 |
| Fighter 5 | 18, 14, 15, 9, 13, 11 | +7, +2, +5, −1, +1, 0 | 44 | 19 | +1 | Attack +7, 1d8 + 4 | None |
| Fighter 6 | 20, 14, 15, 9, 13, 11 | +8, +2, +5, −1, +1, 0 | 52 | 19 | +1 | Attack +8, 1d8 + 5 | None |

- **Wizard.** The underlying array is 8, 14, 13, 15, 12, 10. The default improvement gives Wisdom and Charisma one point each. The alternate grants Constitution two points, yielding 37 HP and Insight +4. Default class skills are Insight and Investigation. Maximum HP at level 5 is 6 + 4 × 4 + 5 × 2. Each new level adds 4 plus the Constitution modifier.
- **Fighter.** The underlying array is 15, 13, 14, 8, 12, 10. The default improvement gives Strength two points. The alternate favors Constitution, yielding 49 HP and Strength 16. Default class skills are Athletics and Intimidation. Maximum HP at level 5 is 10 + 4 × 6 + 5 × 2. The level 6 Constitution option on the default build gives 58 HP because the modifier increases for [every level](https://www.dndbeyond.com/sources/dnd/basic-rules-2014/using-ability-scores). The alternate kit rolls 2d6 instead of 1d8.
- **Legacy wizard.** Preserve the previous build’s Strength 8, Dexterity 14, Constitution 14 and Intelligence 16. Fill previously unspecified Wisdom and Charisma with 14 and 12. Use the default wizard skills and ordinary focus. Preserve HP, slots, preparation, recorded draws and pending choices. This import can keep its previous scores even though the current character creator offers different arrays.

## Spells, rests and advancement

The [catalogue](../game/spell-data.js) models nine leveled entries from a wizard’s larger spellbook and four cantrips. A fifth-level wizard leaves one leveled spell unprepared. Scorching Ray is the initial omission. A sixth-level wizard prepares all nine supported spells, including the one previously omitted. Only the supported spells appear in the UI. Slot exhaustion leaves a spell prepared. A cantrip never consumes a slot. Feather Fall, Counterspell and Mage Hand require triggers or targets absent from the wolf encounter. See the [2014 spell descriptions](https://www.dndbeyond.com/sources/dnd/basic-rules-2014/spells).

| Event | Saved effect |
| --- | --- |
| Short rest | Spend an hour. Each active character may spend one Hit Die at a time, d6 for a wizard or d10 for a fighter. Add Constitution and cap at the HP maximum. Restore both fighter uses. A wizard may recover up to three total slot levels once per adventuring day. |
| Long rest | Spend eight hours, starting alive, with at least 24 hours between completed long rests. Restore HP, slots, fighter uses and Arcane Recovery. Restore up to two Hit Dice at level 5 or three at level 6. Allow wizard preparations to change. |
| Report to Mara | Record one milestone for the active roster. An imported completed quest grants its original hero the milestone. A withdrawal, defeat or finding the boy without reporting grants none. |
| Claim advancement | Add only the increase in HP capacity, Hit Dice and slot capacity. Preserve the amount of damage and existing spent uses. Every eligible actor can claim once, in either order. |

Rest lengths and recovery use the [rest rules](https://www.dndbeyond.com/sources/dnd/basic-rules-2014/adventuring) and [class features](https://www.dndbeyond.com/sources/dnd/basic-rules-2014/classes). Bell Lane treats an adventuring day as ending at a completed long rest. The player can advance the clock to the next eligible rest. Study time, interrupted rests and a continuous world clock are outside this test.

The companion uses the other class. Membership at the start of a rest determines who receives its effects. Membership at the report determines award eligibility, even if the roster changes before claiming. Insight is one shared attempt at DC 12 with the chosen active actor’s Wisdom and proficiency. A tie succeeds. Both outcomes allow progress. The companion stays outside combat.

This test omits other classes, ancestries, multiclassing, languages, tool uses, background features, item purchases, attunement changes, additional spellbook entries and party turns. No eligible ally or saving-throw cantrip in this encounter can trigger Sculpt Spells or Potent Cantrip. Their effects remain untested. Armor stealth penalties do not change the detour, which uses movement and no Stealth roll.

## Reproduction

Run `node tests/characters.cjs` for the four worked sheets, all 18 skill totals, legal build combinations, failed choices and resource boundaries. Run `node tests/party.cjs` to compare each accepted command with a fresh JavaScript environment and verify receipts, actor selection, roster snapshots, rest history and one-time milestone claims. The tests operate on synthetic storage.

The [optional archive checks](../evidence/characters/party-archives.log) use the recorded HTML hashes to verify the original releases before exercising their quest controllers. To reproduce from the project root, keep the three APKs and their checksum records available.

```sh
export ANDND_ARCHIVE_DIR="$(mktemp -d)"
for version in 0.6 0.7 0.8
do
  unzip -p "ANDND-$version.apk" assets/ANDND-Play.html > "$ANDND_ARCHIVE_DIR/$version.html"
done
node tests/party.cjs
```
