# 2017 Mystic class preview through level 5

[Class and Orders](index.cjs) · [Starting equipment](starter.cjs) · [Feature previews](features.cjs) · [Focused check](check.cjs)

The desktop reader uses [Unearthed Arcana, The Mystic Class](https://media.wizards.com/2017/dnd/downloads/UAMystic3.pdf#page=2) under the 2014 rules. The PDF SHA-256 is `b079101671f5712836eedd14198a10631730c40bd29c8f070dc3e05d644ab302`. Page 2 supplies the starter, pages 3–4 the class progression and common features, and pages 5–8 the six Orders. The reader stops at 5. It grants no spell slots or campaign awards.

## Result

`node campaign/character-build/mystic/ua-class/check.cjs` passed. The check compared 60 profiles across six original Orders, both seats and five levels, and compared each with a fresh build after JSON serialization. Six further level-5 builds confirmed that the shared class reader grants no original Order benefits to expansion Orders. The combined builder owns the ordered advancement history, learned powers, resource balances and expansion choices.

| Level | Proficiency | Talents | Base disciplines | Psi | Limit | Default HP | Immortal HP | Attack | DC |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | +2 | 1 | 1 | 4 | 2 | 10 | 11 | +5 | 13 |
| 2 | +2 | 1 | 1 | 6 | 2 | 17 | 19 | +5 | 13 |
| 3 | +2 | 2 | 2 | 14 | 3 | 24 | 27 | +5 | 13 |
| 4 | +2 | 2 | 2 | 17 | 3 | 31 | 35 | +6 | 14 |
| 5 | +3 | 2 | 3 | 27 | 5 | 38 | 43 | +7 | 15 |

The example is a Human Hermit with Intelligence 16 and Constitution 14 at creation. Two level-4 points raise Intelligence to 18. Fixed health uses 8 at first level and 5 thereafter, plus Constitution and eligible per-level bonuses. Constitution increases apply to earlier levels. The check includes Hill Dwarf, armor, overlapping skills, the score cap and both ability increase patterns.

## Authoring choices

Call `defaults(order, level)` for a fresh legal example. Supply it as `picks` to `profile({actor, level, order, picks})`. The actor is `hero` or `ally`. Keep the original choices on later levels. Only levels 4 and 5 have `asi`, a list of two ability keys recorded at 4.

- `origin`, `background`, `ability` and `originPicks` use Creator 2. When changing origin, background or funding route, inspect `originOptions(picks).fields` and its `picks`. Submit exact choices. The reader rejects stale fields.
- `skills` contains two class skills. `orderSkills` is empty except for two additional choices for Awakened and Wu Jen. All training selections must be distinct.
- For `gear.mode` of `kit`, use `primary` of `spear` or `mace`, `armor` of `leather` or `studded`, `simple` of `crossbow-set` or a simple item ID, `pack` of `scholar` or `explorer`, and a Boolean `wear`. Only the set supplies 20 bolts. Background goods and coins stay with this route.
- For `gear.mode` of `funds`, provide five d4 results in `dice`, a `purchases` list of `{type,quantity}`, and `wear` and `guard` item IDs or `none`. This replaces both starter bundles. The host verifies the roll record. The focused fixture bought two items for 2,000 copper with 3,000 remaining. It refused bad dice, excess cost, untrained armor or shields and mixed funding.

[CreatorGear](../../../../game/creator-gear.js) has no registered Mystic. The isolated adapter reads its catalog and shop through the existing Tarocchi funds route because it has the same five dice, multiplier, light armor and simple training. A disposable shop fixture supplies the item definitions. Its purse is discarded. The reader calls no Tarocchi class, cards or kit logic. It pins the gear and [origin](../../../../game/creator-origins.js) files and uses the shared ability, modifier and proficiency readers.

## Feature boundaries

The [event cases](check.cjs) call `previewFeature(build, event)` with synthetic owner, timing, sight, rest and position facts. The function returns a proposed result and does not change state.

| Order | Restricted extra disciplines | Checks |
| --- | --- | --- |
| Avatar | 2 | Medium armor, shields and a visible ally at the 30-foot initiative boundary |
| Awakened | 2 | Skill choices and investigation duration, viewpoint, time windows, radius and optional sensor |
| Immortal | 2 | Additional HP, unarmored defense and temporary HP without stacking |
| Nomad | 2 | Two temporary training choices at a long rest and a reaction to return to a previously occupied cell |
| Soul Knife | 0 | Martial training, free hands, manifestation, parry and all three enhancement prices |
| Wu Jen | 2 | Study choices and a resistance bypass scoped to the owner's discipline, target, balance and price limit |

Telepathy checks recipient sight, range and comprehension. Strength of Mind checks a completed rest and the replacement or restoration of Wisdom proficiency. Mystical Recovery belongs to the combined resource reader.

The [page 4 limit](https://media.wizards.com/2017/dnd/downloads/UAMystic3.pdf#page=4) applies to discipline activation. The [page 8 features](https://media.wizards.com/2017/dnd/downloads/UAMystic3.pdf#page=8) apply it explicitly to Wu Jen's surcharge. This preview treats Hone the Blade as a separate Order expense. Prices of 2, 5 and 7 are available from level 3 with sufficient points. The source omits action timing, so activation remains open.

These checks cover desktop authoring and calculations. Awakened produces search boundaries only. The host still owns authorized observations, action and resource commits, movement, combat, rest, expiry and replay. No player save, live provider, phone, Android build or installed reader participated.
