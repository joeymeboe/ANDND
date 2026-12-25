# Original Mystic powers through level 5

The desktop builder uses the [2017 Mystic playtest](https://media.wizards.com/2017/dnd/downloads/UAMystic3.pdf#page=9) with 2014 rules. The reviewed PDF has SHA-256 `b079101671f5712836eedd14198a10631730c40bd29c8f070dc3e05d644ab302`. Pages 3–4 set the limits, focus and ability modifiers. Pages 9–10 give the shared rules and index. Pages 10–28 give the powers. The source stays outside the project.

## Coverage

The check matched the [family index](https://media.wizards.com/2017/dnd/downloads/UAMystic3.pdf#page=10), all 12 talent headings and all 178 printed psi prices to the page-separated source. It compared the page, name, minimum, price range and concentration tag for reachable entries. The 40 focus records cover [8 Avatar](avatar.cjs), [9 Awakened](awakened.cjs), [10 Immortal](immortal.cjs), [5 Nomad](nomad.cjs) and [8 Wu Jen](wu-jen.cjs) disciplines. [Talents](talents.cjs) cost zero and cannot supply a focus.

Of 178 named options with a printed cost, 32 start above five. The remaining 146 include the seven individual Bestial Transformation traits and both paid actions while maintaining Grasp. The builder adds the 15 affordable two-trait combinations and one paid escape-contest modifier. This yields 162 modes with 322 price choices inside the cap. Sixteen derived entries explain the difference between 178 printed options and 194 total records.

| Level | Limit | Priced options within limit |
| --- | --- | --- |
| 1 | 2 | 123 |
| 2 | 2 | 123 |
| 3 | 3 | 189 |
| 4 | 3 | 189 |
| 5 | 5 | 322 |

These counts measure the catalog before learning, balance, event, timing and target requirements. The 322 choices include unresolved actions. A price preview alone gives no permission to spend.

- The [object weight table](https://media.wizards.com/2017/dnd/downloads/UAMystic3.pdf#page=18) supports 2, 3 and 5 through this ceiling. The separate Move action on a grasped creature uses every tier from 1 through 5. All three Grasp follow-ups require the original grapple.
- Wandering Mind uses the printed range and grants one skill per full pair of points. Three and five points give the same number of skills as two and four. Darkness has no printed duration, so the default on page 9 gives an instantaneous effect.
- The price of a combined transformation is the sum of its distinct traits. Each combination has one activation and ends together. All other tiers use the selected price from the start, including extra damage and extra targets where explicitly allowed.

## Check and calculation boundary

Run `node campaign/character-build/mystic/ua-powers/check.cjs` from the project root. The recorded pass also used the optional argument `/tmp/andnd-ua-mystic.txt` for the independent source checks. This extraction is temporary. Without it the offline fixtures still check price previews at every level, level 6 refusal, scaling, exceptional prices, focus separation and immediate calculations.

[The builder](index.cjs) exports `preview({id, mode, cost, level, intelligence})`. Use the raw Intelligence score, a discipline ID and a mode ID or `focus`. Talents take their own ID with a null mode. Distances use feet and numerical durations use seconds. The shared scaler materializes tier fields and uses the [cantrip dice count](../../../spell-engine/cantrips.cjs) at the level-five breakpoint.

`resolve(input, target, draw, options)` uses the [roll engine](../../../spell-engine/rolls.cjs) for a single host-measured recipient. The fixtures exercised save success and failure, half damage before resistance, immunities, damage-dependent movement and prone, focus bonuses, capped healing and temporary HP. The supplied target remains unchanged. The host must establish visibility, range, ownership, legal actions, effective defenses and any focus. It supplies ordered dice, the damage choice for Energy Beam and a measured size for Mind Slam or Psychic Hammer. No calculation writes a session or reveals a creature's private knowledge.

## Holds

The source omits an activation action for Bestial Claws, Breath of the Black Dragon, Wandering Mind, Find Creature, Item Lore and Ransack Mind. Their entries retain the stated prices and effects with an explicit hold. Shadow Beasts requires a reviewed shadow profile and placement. Item Lore also needs the held [Identify effect](../../../../evidence/production/spells/engine-v2/review.csv) after a full hour of uninterrupted concentration within five feet of the item. Its dependency carries no learned spell, slot or component charge.

This pass covers desktop authoring and direct calculations. Scene measurements, responses to future events, ongoing effects, shared area rolls, knowledge decisions, controlled creatures, equipment changes, recovery and phone behavior still require the [Mystic runtime and play checks](../../../../design/production/mystic.md).
