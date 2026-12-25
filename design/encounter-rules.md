# Bell Lane · 0.11 encounter rules

[Stage 3 record](encounters-brain-tree.md) · [Character sheets](character-rules.md) · [Encounter engine](../game/tactics.js) · [Grid](../game/tactics-map.js) · [Rule tests](../tests/tactics.cjs)

The original gate and the mill yard use a limited set of 2014 5e rules. Both approaches lead to the same quest. The adventure starts at level 5. A level 6 sheet remains available after the report. Completed quests do not start another battle automatically.

## From exploration to initiative

The gate and mill yard use the same occupied five-foot cells before, during and after combat. Choose starting cells within ten feet of each character’s landing. The 3D camera changes the view only. Starting combat rolls initiative once. Waiting party members keep their supplies on the lane. The [world record](exploration-brain-tree.md) documents route costs and the optional delivery. These scenario prices, route costs and starting positions belong to Bell Lane.

## What happens on a turn

| Situation | Rule in this build | Worked check |
| --- | --- | --- |
| Initiative | Separate Dexterity checks for the party. Identical wolves share one roll and act individually. Tied party members get a choice. Bell Lane puts players ahead of tied enemies and uses fixed IDs within a group. Neither side is surprised. | Both default heroes have Dexterity +2. Two rolls of 8 tie at 10, regardless of a wizard's protective cloak. The decision survives reopening. |
| Ownership | The player controls enrolled characters. Inspecting a character never changes whose action it is. The turn cursor pauses while another character can respond. | A fighter with a recruited wizard spends no slots when the wizard casts. A waiting character has no board turn. |
| Movement | A hex is five feet. Rough ground and moving through a friendly space add five feet once. Crawling adds another five. Occupied endpoints and enemy transit are blocked. Dash increases the budget, Dodge affects incoming rolls and Disengage permits safe departure. | A character with 30 feet who stands spends 15. Crossing a rough hex then leaves five feet. |
| Sight and cover | Sight runs between hex centers, using the clearer consistent edge on a seam. A wall blocks direct selection. Low barriers and intervening visible creatures provide +2, fence sections +5, taking the highest applicable bonus. | A 15 against AC 14 hits in the open and misses through half cover. Dexterity saves also use applicable cover. |
| Fighter | Two attempts per Attack action. Movement can separate them. Action Surge grants another action once per rest. Second Wind uses a bonus action and the owner's limited use. | At level 5, a 4 on Second Wind restores up to 9 HP. Spending it leaves the other character's healing potion intact. |
| Enemy turns | The custom one-hex wolf has 37 HP, AC 14 and speed 50 feet. A second wolf adjacent to the target enables group advantage. A visible target at or below half health that can be reached this turn takes priority. Otherwise choose the least costly approach, breaking ties by ID. | A wolf can leave a fighter's reach to approach an injured wizard. A saved fighter reaction can be followed by a separate wizard decision. If nobody is visible, investigate the last known space or pass. |
| Interrupts | One reaction per character until the start of that character's next turn. Movement out of visible reach can trigger a wolf or fighter reaction. The wizard has Shield but no supported melee opportunity action. | Accepting Shield after a roll of 16 against AC 12 changes AC to 17. The original hit is checked again with no new attack roll. |
| Downed party | At zero, play continues with the rest of the party. Growth of successes and failures follows the death-save rules. A stabilized actor skips turns. A defeated enemy stops acting immediately. | A natural 1 counts twice toward failure. A natural 20 returns the actor to 1 HP on that turn. Three successes stabilize. Damage beyond zero equal to the HP maximum kills outright. |
| Rescue | A potion costs its owner an action and restores 2d4 + 2 HP to self or an adjacent living member. Each new actor carries one dose. Each bag holds one. The tower cart stocks one replacement for 50 copper. An actor at full HP cannot use a dose on themselves. Stabilize uses an adjacent DC 10 Wisdom (Medicine) check. | Rolls of 3 and 4 restore 9 HP. A healed actor keeps the prone condition. A successful check alone leaves the recipient unconscious at zero. |

Sources for adjudication include [2014 combat](https://www.dndbeyond.com/sources/dnd/basic-rules-2014/combat), [classes](https://www.dndbeyond.com/sources/dnd/basic-rules-2014/classes), [conditions](https://www.dndbeyond.com/sources/dnd/basic-rules-2014/appendix-a-conditions) and [equipment](https://www.dndbeyond.com/sources/dnd/basic-rules-2014/equipment). Geometry, automatic targeting, tie defaults, potion supply and opponent size are local scenario choices.

## Spell coverage

The [spell list](../game/spell-data.js) contains four cantrips and nine leveled spells. Use [2014 casting rules](https://www.dndbeyond.com/sources/dnd/basic-rules-2014/spellcasting) and [individual spell descriptions](https://www.dndbeyond.com/sources/dnd/basic-rules-2014/spells). Only prepared spells appear. Some entries explain why no valid trigger exists.

| Spell | Implemented scope and limits |
| --- | --- |
| Fire Bolt | One opposing creature. Uses a ranged spell attack and 2d10 at these levels. No object ignition. |
| Ray of Frost | One opposing creature. A hit deals 2d8 and reduces speed by 10 feet through the start of the caster's next turn. |
| Light | Illuminates the caster's gear. Both maps are lit, so sight distances stay unchanged. |
| Mage Hand | In 0.21 a prepared wizard can retrieve the loose lens in Beacon Watch from up to 30 feet with clear sight, outside combat. |
| Magic Missile | Allocate three darts or more by slot. Unassigned darts go to the last selected target. One shared damage roll. At level 2, a 3 on the die gives 16 total damage before allocation. |
| Shield | Offered on a qualifying hit. Automatically selects the lowest available slot. Persists until the recipient's next turn starts. |
| Feather Fall | Unavailable. No elevation or falling model. |
| Invisibility | Self or one adjacent ally. From 0.21 a level 3 slot can cover both, with independent reveals. Requires concentration. Attacking or casting ends the recipient's invisibility. Bell Lane uses sight and last-known position without a separate hiding or hearing system. |
| Misty Step | A visible empty destination within 30 feet. Costs a bonus action and allows only an action cantrip as other casting on that turn. |
| Scorching Ray | Allocate three rays at level 2 or four at level 3. Each has its own hit and damage roll. |
| Counterspell | Unavailable. The wolves never cast. |
| Fireball | Center on a visible hex. A 20-foot hex radius uses one 8d6 roll and individual Dexterity saves. Sculpt Spells automatically protects the other visible party member. The caster remains at risk. The flat map approximates spread around corners by radius. |
| Fly | One willing party member gains 60-foot flight and can ignore rough ground. The flat board retains blocking walls, occupied endpoints and ground-level reach. |

The two concentration spells replace each other. Check Constitution on damage to the caster, separately per source. Losing concentration removes the recipient's effect. A spell with multiple projectiles or recipients still spends only one slot. The simplified board omits material components, vertical distance, manual subclass toggles and effects between encounters.

## Endings and upgrades

Withdrawal leaves enemies wounded on the chosen approach. The party may rest on the street, return to new initiative or use the quiet detour. Both fallen and waiting companions are excluded from active-member awards. If all party members are down, mandatory saves continue without a loop of enemy turns. With enemies still present and no one able to act or recover, the party loses. Permanent hero death ends the quest. After victory, a stable survivor recovers 1 HP in 1d4 game hours. A victory in a new game leaves the party on the map. Choosing the tower exit advances the search. The report to Mara grants the milestone once.

Old duels and detours retain their saved controllers until settlement. A 0.9 player who withdrew from a wounded wolf returns to the same gate. The next fresh fight uses the enrolled party. The in-game log is bounded. The separate [recorded test routes](../evidence/encounters/routes.json) retain full input and roll histories for verification.
