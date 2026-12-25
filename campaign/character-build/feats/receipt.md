# Feat builder · branch 3

**Offline branch checks passed.** The shared engine compared the independent inventory against 29 compiled keys. All 24 active spell adapters returned an earned preview. Five rows returned holds. The [focused check](check.cjs) recorded 48 denials with no grants and checked an altered prerequisite separately. Run `node campaign/character-build/feats/check.cjs` from the project root.

## Coverage and exclusions

The [reverse lookup](../../../evidence/production/spells/1.6/r3/lists.json) supplies 27 independent names. The [grant index](../../dm-spell-grants.json) supplies the same 27 providers with 99 routes plus six conditional Ritual Caster study routes. [Earlier review](../../../evidence/production/spells/1.6/r3/receipt.md) accounts for four excluded spell candidates. No unmatched provider, inferred permission or unreviewed alternative remains in the join. The builder records each exclusion on its own row.

| Source | Native | Custom | Held |
| --- | ---: | ---: | ---: |
| PHB including Durable and its listed revision | 3 | 0 | 2 |
| BGG | 0 | 1 | 0 |
| BMT | 0 | 1 | 0 |
| DSotDQ | 0 | 5 | 0 |
| ERLW | 0 | 1 | 0 |
| FTD | 0 | 1 | 0 |
| MTF | 0 | 1 | 0 |
| PSK | 0 | 0 | 2 |
| SATO | 0 | 2 | 0 |
| SCC | 0 | 1 | 1 |
| TCE | 2 | 3 | 0 |
| XGE | 0 | 3 | 0 |
| **Total** | **5** | **19** | **5** |

[Roadmap items 20 and 15](../../../ROADMAP.md#priority-4) supply the sole named noncaster match and the creation policy. Durable has separate held keys for the original 2014 pin and the Nieb pin. The item 20 digest covers that line alone. Original keys stay intact. Choosing an undocumented revision fails. The reviewed local public indexes lack complete PHB and expansion feat lists, including noncasters, and lack the Nieb comparison roster and definitions. Membership of the three other named PHB feats in that revision remains unresolved. The Lantern sample is an excluded homebrew example. A complete count and any further replacements require approved lists and reviewed effects.

Quicksmithing and Servo Crafting need PSK review. Strixhaven Mascot has an existing conditional ritual preflight and no ongoing spell right. Ritual copying, inscribed runes and other unapproved effects remain with the relevant owners. Reused spell evidence covers [the seven additional acquisitions](../../../evidence/production/spells/2.6/r28/receipt.md), [setting-specific requirements](../../../evidence/production/spells/2.6/r46/receipt.md) and [conditional rituals and equipment](../../../evidence/production/spells/2.6/r50/receipt.md). This work changes no campaign approvals or installed reader.

## Reproduction and trusted inputs

```js
const branch=require('./campaign/character-build/feats/index.cjs')
const {evaluate}=require('./campaign/character-build/engine.cjs').create([branch])
const {key,context,picks}=require('./campaign/character-build/feats/fixtures.cjs').wood('hero')
const preview=evaluate(key,context,picks)
```

The preview returns Produce Flame and distinct long-rest uses of Longstrider and Pass without Trace. Set the lineage to High or spend the acquisition ID and the same call returns no grants. The host supplies the pre-choice casting record, approved books, owned feat IDs, award, switch and any verified origin or supporting facts. Only the declared selection fields come from picks. An ability increase or a feat consumes the same host opportunity ID. The host retains the spent IDs and owns every commit.

For the optional creation offer, call `branch.racialOptions(context)` with the trusted level-one award of kind `racial-feat`, ID `racial-feat-<actor>` and `switches.racialFeat` enabled. The fixed ID allows a single choice per actor. Missing eligibility, a spent award or the default off state gives an empty list. The ordinary feat switch and budget remain independent. The isolated [ability template](example.json) and [fixture](example.cjs) raise Intelligence from 19 to 20 for the ally. A forged receipt, wrong actor, insufficient Wisdom or spent award gives no effect.

## Execution record

All IDs below passed branch review. The common integration is owned by Chat 1. The active intervals cover shared work across these IDs and are counted once. No per-ID timer was used.

| IDs | Changed files and evidence | Observed gate |
| --- | --- | --- |
| 3.1.1, 3.1.2, 3.1.3, 3.1 | [Catalog](catalog.cjs), source counts above | All known keys matched, at most one default per pin, 105 unique pointers. Source gaps recorded. |
| 3.2.1, 3.2.2, 3.2.3, 3.2 | [Award and lineage gates](index.cjs), [fixtures](fixtures.cjs) | Reject low scores, duplicates, foreign lineage, ability awards, forged claims and empty approvals. Optional off and unmatched lists empty. One legal ally offer. |
| 3.3.1, 3.3.2, 3.3.3, 3.3 | [Adapters](index.cjs), [template](example.json), [example](example.cjs), [check](check.cjs) | Capped ability and modifier projected once. Tool training qualified only the selected tool in the modifier check and supplied no equipment. Free and slot payments stayed separate. |
| 3 | [Module](index.cjs), [check](check.cjs), this receipt | 24 earned samples across five binding families, five held rows, 48 refusals. The [joined check](../../../tests/character-build.cjs) passed for the template switch and prior ownership. |

The **uncorrected** branch forecast was 45–96 active minutes including integrations. Measured December 15, 2026 in Denver. From 12:12:23 a.m. to 12:14:53 a.m. MST, source review took 2 minutes 30 seconds. Implementation through the first earned preview took 2 minutes 39 seconds to 12:17:32 a.m. The focused review and tests took 2 minutes 8 seconds to 12:19:40 a.m. Shared time includes local tool execution and coordination. No provider, private play, device, save or service activity.

The shared template fixture update and handoff ended at 12:21:12 AM MST. Measured active effort and elapsed time were both 8 minutes 49 seconds, including the final 92 seconds of coordination and documentation.
