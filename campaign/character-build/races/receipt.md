# Race and subrace builder · branch 2

Desktop preview for the 2014 creator, revision `creator2`. [Schedule](../../../design/production/character-engines.md) · [Source roster](../../../evidence/production/death-house/roster43.md) · [Shared contract](../contract.md)

**Result.** 92 keys. 18 native keys cover nine races and nine subraces, forming the same 14 playable combinations in the [original matrix](../../../tests/production-origins43.cjs). The other 74 keys return reasons and zero effects. The catalog does not enable any choices in play. No creator, previous reader, app, service, provider or save changes.

| Parent | Child keys |
| --- | --- |
| Human | Variant Human (held) |
| Dwarf | Hill, Mountain |
| Elf | High, Wood, Drow |
| Halfling | Lightfoot, Stout |
| Dragonborn | None. The ten draconic ancestries are choices. |
| Gnome | Forest, Rock |
| Half-Elf | None |
| Half-Orc | None |
| Tiefling | None in the creator |

[Grant index](../../dm-spell-grants.json) groups for PHB High Elf, Drow, Forest Gnome and Tiefling attach to their exact reader forms. The other 73 retain their source IDs and individual holds. An expansion spell reader alone supplies no creator traits. All 77 groups and 223 zero-based references appear exactly once. The three VGM Aasimar variants, MTF Asmodeus and MOT Triton retain their explicit spell inheritance links. Eight setting-material reviews and the NPC-only DMG Deep Gnome have additional restrictions. Expansion sources lack a full creator roster including noncasters. Approval and complete trait definitions are needed before any of these can open. Variant Human separately needs a starting feat policy and creator support.

## Evidence

Run `node campaign/character-build/races/check.cjs` from the project root. [Five focused tests](check.cjs) passed through the shared engine, zero failures or skips, TAP duration **60.654 ms**. This measures the focused checks only. The shared CLI owns the combined timings and hashes.

| IDs | State | Changed paths | Observed result |
| --- | --- | --- | --- |
| 2.1.1, 2.1.2, 2.1.3, 2.1 | Complete | [sources.cjs](sources.cjs), [index.cjs](index.cjs), [check.cjs](check.cjs) | Test 1 matched the independent keys and full route multiset. Rejected Dwarf with Wood, modified parent, unapproved Human variant and expansion. The shared graph validator checks cycles. |
| 2.2.1 | Complete | [traits.cjs](traits.cjs), [check.cjs](check.cjs) | Test 2 found one inherited Constitution bonus on each Dwarf, HP only on Hill, armor only on Mountain and one 120 ft Drow darkvision result. Green Dragonborn retained its resistance and short-rest resource. |
| 2.2.2 | Complete | [traits.cjs](traits.cjs), [index.cjs](index.cjs), [check.cjs](check.cjs) | Test 3 denied duplicate or excluded Half-Elf picks. Criminal replacements and the crowbar remained with the original background. |
| 2.2.3 | Complete | [traits.cjs](traits.cjs), [check.cjs](check.cjs) | Test 4 used the restricted creator cantrip list, Int Mage Hand and the native readers. A Tiefling Wizard gained one, two and three racial spells at levels 2, 3 and 5. Hellish Rebuke used rank 2 and one long-rest use. No class slot grant. |
| 2.2, 2.3.1, 2.3.2 | Complete | [index.cjs](index.cjs), [check.cjs](check.cjs) | Test 5 matched creator2 options, profile and trait ownership on a High Elf Sailor. Changing hero to High removed only hero's Wood eligibility. A stale draft and swapped seats failed. |
| 2.3.3, 2.3, 2 | Complete | [example.json](example.json), [example.cjs](example.cjs), [index.cjs](index.cjs) | The isolated example requires Wood Elf lineage and grants one trail-signs trait. Chat 1 confirmed the positive and changed-lineage checks in [combined evidence](../../../evidence/production/character-engines/v1/checks.json). No branch implementation blockers. |

## Use

Use one acquisition for either a base with its selector or a specific child. Supply only origin fields in picks. Host context may include a canonical `creator2` draft for the chosen class and background. Omission uses a disposable Fighter. The editor reconstructs dependent fields for that preview. No edits are saved. For feat checks, obtain facts from `lineage({actor,draft})` on the validated draft. Levels 1–20 describe ancestry previews under a trusted level, independent of campaign awards.

```js
const races = require('./campaign/character-build/races/index.cjs')
const engine = require('./campaign/character-build/engine.cjs').create([races])
const {kind,id,revision,source} = engine.rows.find(r => r.id === 'High')
const context = {actor:'hero',seat:'hero',level:1,pin:revision,
  approved:[source.digest],acquisition:'example-hero-origin',spent:[]}
const picks = {'origin-cantrip':['mage-hand'],'origin-language':['Giant']}
const preview = engine.evaluate({kind,id,revision},context,picks)
```

## Timing

December 15, 2026, Denver local time. Original **uncorrected** forecast for branch 2 was **45–96 active minutes**. Measured work from 12:11:51 a.m. to 12:18:17 a.m. totaled **6 minutes 26 seconds** through delivery of the final example. Including the receipt at 12:19:03 a.m. gives **7 minutes 12 seconds active and elapsed** with no idle wait. Shared readings, authoring and checks were timed in groups, without assigning the same interval to each task. Chat 1's combined review is separate.

| Work | Actual active time |
| --- | --- |
| 2.1.1–2.1.3, 2.1 · input review, crosswalk and holds | 158 seconds |
| 2.2.1–2.2.3, 2.2 · trait and innate projection | 54 seconds |
| 2.3.1–2.3.3, 2.3 · adapter, lineage, first example and integration edits | 85 seconds |
| 2 · focused branch checks | 39 seconds |
| 2.3.3 and 2 · review and separate JSON example | 50 seconds |
| 2 · receipt | 46 seconds |
