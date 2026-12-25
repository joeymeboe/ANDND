# A shop for The Lantern Watch

[The historical desktop writer](production-market.cjs) combined the [original public scenario](production-world-fixture.js) with an [editable catalog](production-market.json). It uses the existing world clock, route gates, actors and quest purse. Only this desktop example has Ison's shop. The Android playtest and browser story keep their existing content and saves.

## Historical authoring exercise

The shop exercised purchases, equipping and binding boots, ticket use, salvage, resale and quest rewards. The separate desktop writer is retired. Preserve the catalog and expected results as authoring fixtures.

The opening purse holds 60 cp. Boots cost 35 cp, the ticket costs 8 cp and Ison pays 18 cp for the returned boots. The party has 35 cp after resale. The quest pays 3 cp and the ferry takes 1 cp, leaving **37 cp**. The ticket is gone. The returned boots have zero charges. Binding, descending and releasing the boots each take one watch. The ticket, equipped climbing bonus and charged return save one watch each.

## Author another offer

Copy the JSON file and pass the copy through `--catalog`. Keep `format` at 1. Match the campaign ID and revision to the approved story. Supply the class and positive HP of each living wearer by story actor ID. The original story supplies skill checks and actor membership. This example supports hero and ally, a shared purse, one stationary trader and up to 16 individually tracked goods.

- **Money and stock**. `startingCopper` applies only to new plays. The merchant's `sell` price is the player's purchase cost. The merchant's `buy` price is the resale offer. Prices are integer copper from 1 to 1,000. Every stock row represents one unique object. Give another copy its own ID. `bagCapacity` counts market objects per wearer. Original quest cargo stays in the world writer.
- **Availability**. Reference an existing stationary person. The shop opens at `opens` inclusive and closes at `closes` exclusive. This example defines one watch as one hour and 24 watches as a day. Travel and scheduled interruptions use that same clock.
- **Consumables**. Empty `slots`, one charge and `bind` false define a single-use ticket. `passage` names an existing directed journey with positive cost. Confirming the shortcut spends one charge and travels for one watch less. All original travel requirements still apply.
- **Equipment**. Specify the occupied slots and eligible classes. Set `bind` true for one hour of attunement or release. A worn and, if required, attuned item grants an optional one-watch `discount` on a different route. Discounts do not stack. A charged passage also requires that setup. Carried equipment replenishes at dawn. Shop and ground stock keep their existing charges. A worn or bound object cannot be transferred.
- **Presentation**. Use a short public name and description. Keep hidden material out of both. The writer exposes bags only for the current actor, stock at the open shop, objects on the current floor and receipts involving the actor. Internal operations and raw state stay with the host.

## Historical checkpoint contract

The retired writer combined a trusted story and catalog. Preserve the original checkpoints and source documents. The outer revision binds a quote to the world and the inventory. Replaying an identical command charges once. The saved basis pins both documents. Keep the expected head in separate trusted storage. Checkpoints include typed speech and must stay private.

The historical upgrade read a checkpoint from the same scenario up to 1 MiB, replayed decisions and compared original facts. It skipped the opening purse and initialized only shop stock and cash. Preserve original saves separately. A changed catalog requires independent migration review. The old limits were 4,095 outer commands, 4,096 total and an 8 MiB checkpoint.

The [focused checks](../tests/production-market.cjs) exercise a journaled delivery after the shopping loop, two leaders, lost acknowledgements, an interrupted clock, migration and replay in an independent JavaScript runtime. [Recorded balances](../evidence/production/04/market.log) use only invented public events.
