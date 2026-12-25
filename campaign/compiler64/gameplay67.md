# Gameplay records for #68

Write a JSON author pack and call `compile(JSON.stringify(draft,null,2), {source})` from [index.cjs](index.cjs). Omit revision and top-level sources. Supply actual line references in the original text (`raw:17`) or formatted draft (`notes:12`). Only use `survey:N` with a matching survey. Compilation pins each input, checks line existence and validates the resulting pack. An editor must still check that the cited line justifies the rule. Revalidate with `verify(pack)` before catalog admission. A content change requires a new revision and separate save handling.

Keep old packs on version 1. Version 2 requires both `rules.facts` and `gameplay` with version 1. Use [the control](control.json) for geometry and [the focused example](../../tests/rules67.cjs) for the version change. runtime64 refuses v2. Use the #66 reader with gameplay support.

## Write a choice

Add a normal item, NPC or event row with a unique ID, name, location, prerequisites, time cost, source and any required text. Use an NPC row per dialogue choice. For a choice with extra mechanics omit row effects, then add one matching gameplay action. For example, the following fragment assumes a row named by ID `ask` and a clue recorded earlier.

```json
{
  "rules": {
    "facts": {"clue":false,"tokens":1,"invited":false},
    "actors": {"guide":{}},
    "events": {"invite":{"once":true,"effects":[{"fact":"invited","value":true},{"witness":["guide"],"fact":"invited"}]}}
  },
  "gameplay": {
    "version":1,
    "inventory":{"tokens":"Token"},
    "sources":{"invite":"raw:17"},
    "actions":[{
      "id":"ask","actor":"active","repeat":"once",
      "visible":{"fact":"clue","eq":true},
      "cost":{"fact":"tokens","amount":1},
      "effects":[{"event":"invite","delay":1}]
    }]
  }
}
```

* Use `visible` to hide a choice entirely. Row `when` and `requires` lock an otherwise visible choice. A lock reveals its name and location. Keep hidden details out of all public labels, descriptions, logs and inventory.
* Require `actor` to be active, hero or ally. The latter two require that leader. The reader offers leader switches. Consequence actors such as guide are separate journal records, never party sheets.
* Require `repeat` to be once or repeat. Once consumes even a failed check. Success marks the row for ordinary prerequisites. For a retryable lock, choose repeat and hide it once unlocked.
* Row cost is elapsed seconds. Optional action cost spends a positive integer quantity from a fact or one active spell slot using e.g. `{"slots":[2,3],"classes":["wizard","bard","sorcerer"]}`. The first available listed level is charged. Only levels 1–3 and these classes are supported. Failed checks pay too.
* Choose either `{"stat":"dex","dc":15,"tool":"thieves"}` or `{"sides":10,"dc":2,"bonus":0}` for check. The six ability abbreviations are str, dex, con, int, wis and cha. Omit tool for an untrained check. Dice support d4, d6, d8, d10, d12 and d20. DC is 1–40, flat bonus −20 to 20. Meet or exceed DC to succeed. Supply effects for success and failure only if checked, e.g. `"effects":[], "failure":[{"fact":"alarm","value":true}]`. Always supply effects even without a check.
* Optional inventory maps boolean or nonnegative integer facts to public labels. A true flag displays a name and positive quantities display a count. For a consumable item, map its matching ID to avoid a second permanent pickup label.

## Conditions, effects and triggers

See the [core contract](../consequences/contract.md). The pack supports boolean conditions, fact equality, actor field equality, knowledge snapshots, elapsed thresholds, all, any and not. Core effects set typed facts, patch journal actors, snapshot facts for declared viewers or player, and schedule events with optional nonnegative delay in seconds. Pack rules omit relations and core goals. Use the pack objective and its conditions.

Define triggers in rules.events and cite each ID separately in gameplay.sources. Give explicit triggers a repeat policy with once true or false (default repeat). Automatic triggers require auto true and when, and are always one-shot. Effects run in list order. Due events settle before automatic events. A repeating immediate cycle is refused even when guarded. A one-shot event can cut a cycle. Positive delays advance the clock between firings. Core queue and settlement limits still apply. Geometry checks establish structural reachability only. Replay each intended route including failed checks and restores.

Only action effects and failure branches additionally support the following operations.

| Record | Meaning |
|---|---|
| `{"counter":"tokens","add":1}` | Add a nonzero integer to a quantity. Use a cost to require sufficient stock. |
| `{"pour":"large","into":"small","capacity":3}` | Transfer as much as fits between distinct nonnegative integer facts. Use consistent capacity per destination and guard impossible moves. |
| `{"ammo":2}` | Grant the active leader 1–100 rounds. |
| `{"damage":[8,6],"type":"fire","target":"party","save":{"stat":"dex","dc":15}}` | Roll 1–20 shared dice with one save per eligible party member for half, rounded down. |

## Reviewed mapping and remaining decisions

Compared [the original writer](../../game/expedition65/world.js) with [the rulings](../../design/production/expedition65-review.md). The previous pack had one-shot pickups, dialogue, inspection, combat, links, prerequisites, seconds, fact writes, player witness and scheduled events. Missing operations for these examples were repeatable and hidden choices, actor and resource gates, ability and die checks, explicit failure, party damage, ammunition, NPC witnesses, arithmetic and transfer.

| Situation | Data mapping | Outside this vocabulary |
|---|---|---|
| Vault | Key fact, thieves’ tools DEX 15, force STR 15, or a class-gated slot. Set method and unlocked facts. A loud method or failure can record an alarm. | Automatically entering guard combat and using the vault during a combat turn. |
| Powder | WIS 15 reveals the striker. DEX 15 with tools disables it. Split safe and risky moves by visibility. A d10 below 2 ignites. Gate the separate flame on unburnt stock regardless of disarm. Set spent before shared 8d6 fire with DEX 15 saves. Guard any first ammunition grant per keg. | Automatic firearm and projectile detection, nonparty damage, higher-level evasion and a full combat environment. |
| Cistern | Set two quantities to full or zero, pour either way and gate no-op choices. Test for four on placement. A wrong placement preserves quantities. A successful one sets drainage and enables a link. Author the reverse link too. | Dynamic jug labels, contact effects tied to movement and inferred geometry. |
| Dialogue | A witnessed clue controls visibility. Gate by resource or prior choice and record an ending fact with a one-shot reward. | Inferring NPC knowledge, prose interpretation or unrestricted scripts. |

Route unrepresented behavior to editorial review with the source line and smallest unresolved decision. Never infer authority from a model response, silently drop an effect or enable save migration on the strength of compilation alone.
