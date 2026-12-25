# Class and subclass builder · Chat 2

Branch 1 passed the focused offline checks on December 15, 2026. The measured interval from first timed source inspection at 12:11:48 a.m. to the independent inventory export at 12:20:49 a.m. MST was **9 minutes 1 second active and elapsed**. It includes the branch review and fixes, excludes writing this handoff and excludes the coordinator's combined run. No waits. Work within a single edit was timed together. The original [schedule](../../../design/production/character-engines.md) had **uncorrected** allowances of 3–6 active minutes per 1.1 leaf, 5–12 per 1.2 leaf, 4–8 per 1.3 leaf, 2–4 per intermediate integration and 3–6 for branch 1. No comparable prior measured implementation.

All changed paths are in this directory. Run `node campaign/character-build/classes/check.cjs` from the root. The check uses public fixture patterns from [level-one coverage](../../../tests/house-class-coverage43.cjs), [advancement](../../../tests/advancement44.cjs) and [the mixed-party reader](../../../tests/classes-host44.cjs). It imports no session, campaign, phone or private fixture. No provider calls or gameplay changes. No branch blockers. The combined audit belongs to Chat 1.

| IDs | State | Active time by work interval | Paths and observed evidence |
|---|---|---:|---|
| 1.1.1, 1.1.2, 1.1.3, 1.1 | Complete | 3m 06s together | [sources.cjs](sources.cjs) extracted 12 core IDs from [classes43-options](../../../evidence/production/death-house/classes43-options.json), the two reviewed additions from [verified.md](../../../evidence/production/classes44/verified.md) and the grant-only keys. [expected.csv](expected.csv) saves all 119 independent identities. Every reader path matched one parent and entry level. |
| 1.2.1, 1.2.2, 1.2.3, 1.2 | Complete | 1m 51s together | [reader.cjs](reader.cjs) checks resolved House menus against exact picks. Public default drafts for all 14 passed. The first Wizard had 6 book entries, 4 prepared spells and 2 slots. Spent resources, scheduled preparation and fixed HP use the existing growth reader. |
| 1.3.1, 1.3.2 | Complete | 50s together | [index.cjs](index.cjs) and [reader.cjs](reader.cjs) connected creator2 and growth to the registry. The first shared Fighter preview matched the reader. TarocchiDeck44, Pugilist44 and Mastermind44 retain their own resource and state checks. |
| 1.3.3 | Complete | 15s | [example.json](example.json) and [example.cjs](example.cjs) supply only a synthetic proficiency and its isolated test context. No registration in the source roster. |
| 1.3 | Complete | 1m 14s | [check.cjs](check.cjs) compared the full creation record and reconstructed Fighter level 3 actor and profile field by field. No Action Surge at creation. An extra pick, duplicate, foreign owner, level leap and reused opportunity all gave zero effects. Template granted once at level 3 and nothing earlier. |
| 1 | Complete | 1m 45s | Final review, parent guard, focused rerun and inventory export. A historical Illusion Wizard still rebuilt, but a new advance through the Wizard parent failed. All five check lines passed including both seats, synthetic level 4 Constitution increases, level 5 proficiency and refusal of level 6. |

## Coverage

The 119 keys at revision `2014.creator2.44` comprise **37 native, 15 custom and 67 held**. Of the 53 reader paths, the House allows 38 and disables 15 for new choices. The remaining 52 holds are Artificer and 51 subclass references absent from creator2. No additional complete supplement rosters are assumed. The historical class index is used for IDs only. Its pre-expansion module digest is superseded for current previews by the [reviewed 44 hashes](../../../evidence/production/classes44/inputs.sha256).

| Class | Entry | Paths eligible / indexed | Last implemented level | Disabled path choices |
|---|---:|---:|---:|---|
| Barbarian | 3 | 1 / 2 | 3 | Berserker |
| Bard | 3 | 1 / 2 | 3 | Valor |
| Cleric | 1 | 7 / 7 | 3 | None |
| Druid | 2 | 1 / 2 | 3 | Moon |
| Fighter | 3 | 3 / 3 | 3 | None |
| Monk | 3 | 2 / 3 | 3 | Shadow |
| Paladin | 3 | 2 / 3 | 3 | Ancients |
| Ranger | 3 | 1 / 2 | 3 | Beast Master |
| Rogue | 3 | 2 / 4 | 3, Mastermind 5 | Thief and Arcane Trickster |
| Sorcerer | 1 | 2 / 2 | 3 | None |
| Warlock | 1 | 3 / 3 | 3 | None |
| Wizard | 2 | 1 / 8 | 3 | All schools except Evocation |
| Tarocchi | 3 | 5 / 5 | 5 | None |
| Pugilist | 3 | 7 / 7 | 5 | None |

Counting both parents and paths, the branch permits previews for 26 keys at level 1, 28 at level 2, 52 at level 3 and 16 at each of levels 4 and 5. The latter two levels require explicit synthetic offers. Death House supplies awards only for levels 2 and 3. All 119 keys hold levels 6–20. Every row has a complete supported and held level partition. A saved history has capacity for the original character and 19 increases.

The compiler traced **149 class-linked groups and all 723 routes** from [the spell grant index](../../dm-spell-grants.json) exactly once. Each pointer retains its group and zero-based route. The metadata records access, source, gates and minimum levels. Optional lists, conditional abilities, pending reviews and special expenditures are never inferred from a reference. The approved reader determines actual sheet choices and ordinary payments. Card use and Hand of Dread remain separately owned. Combat, recovery and live campaign acceptance remain outside these previews.

## Reproduce a preview

From this directory, the following Node example returns the Fighter's level, training and starting equipment. The actor's background items remain with the background. Changing a class option requires the complete matching class and gear picks from the updated menu.

```js
const rules = require('../engine.cjs').create([require('./index.cjs')])
const C = require('../../game-runtime.cjs').Characters
const draft = C.house43.creator.defaults('fighter')
const {kind,id,revision,source} = rules.rows.find(r => r.id === 'fighter')
const context = {actor:'hero', seat:'hero', level:1, draft, pin:revision,
  approved:[source.digest], acquisition:'start-hero', spent:[]}
console.log(rules.evaluate({kind,id,revision}, context, draft.picks))
```

For growth replace the draft with a trusted preceding `sheet` and a verified `award` with the same actor, level and acquisition ID. The award kind is `level`. Its source is `house` for the existing milestones or `fixture` for a synthetic example only. Use the approved parent and selected path digests, and the complete growth picks. See [check.cjs](check.cjs) for replay and denial controls.
