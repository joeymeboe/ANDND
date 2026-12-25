# Desktop spell builder

Run `node campaign/spell-build/run.cjs` from the project root for a read-only report.
Append a fresh output directory to save `catalog.ndjson` and `report.json`. Each catalog line
is a JSON record for one canonical spell. Timings measure loading, compiling, binding to
the real decision engine and checking the independent inventory. They exclude writing
the files and do not measure the time to author, review or play a spell.

## How it works

1. [compile.cjs](compile.cjs) opens the pinned rulebook, joins options, modes, parameters
   and grant references, then attaches [world requirements](world.cjs). A grant reference
   is a group ID and zero-based route index. It confers no entitlement.
2. [bind.cjs](bind.cjs) assigns exactly one route. A **template** compiles reviewed data.
   A **custom** spell uses an existing module, including shared adapters for decisions,
   journeys, forms and other effects. A **native** spell uses the support engine. A **held**
   spell gets a non-executable draft for review. This classification concerns the shared
   engine only. A legacy reader may already implement some of the held cases.
3. The offline host registers the selected handlers together with closed scene lookups.
   An attempt to touch a scene fails. Ordinary descriptors are checked at their base
   rank. World decisions are recorded, never fabricated. [audit.cjs](audit.cjs) compares
   identity and level against the independent worklist and keeps historical evidence separate.
4. A game reader calls `bind(library, approvedIds, options)` with a host-owned list.
   Pass the resulting handlers to the decision engine. The caller still owns the
   session's rules pin, allowed spells, grants, observed geometry, materials and offers.
   The [isolated House reader](../spell-house.cjs) shows the narrow selection.
   No generated report is loaded from a player, phone or saved game.

## Adding a spell

Start with the catalog row. Check its source, exceptions and all modes before enabling it.
For a simple family, add a reviewed JSON row to `definitions` in [templates.cjs](templates.cjs).
Existing standard handlers accept those templates without a placeholder module. A template
that needs a local effect also requires a matching approved local decision in
[routes.cjs](routes.cjs). A bespoke spell keeps its level module and one literal import
in that table. The second group argument identifies the adapter. The third records whether
a local effect takes a private decision. A null value uses a separate protocol.

For a lookup-based effect, the host supplies a Map entry keyed by canonical ID with
`{lookup}` and any reviewed variant. A lookup is freshly evaluated for the current seat
and scene. Direct handlers retain their own host state requirements. Hooks listed in the
world index are reference strings, never executable paths. Keep form approvals and
other exceptional proofs with their existing owners.

Use one focused example for a new family or exception. Compare any migrated behavior with
the preserved original. Only promote work in the production plan once the applicable
gameplay, phone, cost and recovery evidence exists. Keep the existing session reader for
older rules pins.

## Reviewed families with private decisions

The [save cantrips](pilot/cantrips.cjs), [world effects](pilot/world.cjs),
[attacks](pilot/attacks.cjs) and [delayed effects](pilot/riders.cjs) each export
plain `definitions` and a `build(definition, lookup)` function. Register an ID at the
correct level in the literal `pilot` group in [routes.cjs](routes.cjs). The binder
checks both directions and passes the family's own reviewed definition to the builder.
Draft family names are hints. They cannot select an implementation or supply an offer.

The host must provide its own proofs for the current scene and turn. Read the
[four contracts and examples](../../evidence/production/spells/engine-v2/receipt.md)
before adopting a family. In particular, an initial cast is insufficient for a spell
that waits on a hit, a turn boundary or a creature moving. A reader that cannot
supply those events should keep the spell out of its approved selection.

## Full registration and access review

Run `node campaign/spell-build/batch.cjs` for a read-only combined report. Append a new directory to save the catalog, compiler report, access join, review CSV and grouped handoff in one pass. The [batch](batch.cjs) pins the original v2 catalog. It requires the [five reviewed groups](integration/roster.json) to cover exactly the prior holds and compares every other row without rewriting any prior receipt. The [v3 results](../../evidence/production/spells/engine-v3/receipt.md) describe coverage and limits.

A trusted host can use [admission](admission.cjs) to generate choices at affordable ranks. Supply explicit policies and observed labels. For an individual creature choice, `measured(library,ids,targetsFor)` uses the existing target specification for approved IDs and a host callback returning witnessed recipients as `{id,label}`. It does not choose alliances, resolve special targets or authorize a scene. A private policy can return `{target,targets,proof,measurement}`. The world adapter checks measurement when present and the spell's handler verifies the approval again. The approval stays on the host.

Use `admit(library,geometryFor,policies)` to obtain plans and handlers. To restrict a history-backed reader to the payable routes for a reviewed selection, include `eligibleIds` in its options and supply the original ledger to `connect`. The [public board example](../../tests/spell-build/admission.cjs) shows this combination. The House's opt-in [room](../spell-house-turns.cjs) and [field](../spell-house-field.cjs) adapters are separate. The [transfer](../spell-house-transfer.cjs) takes a confirmed journal, the trusted original House state and a stable host operation. It replays ordinary actions, checks both native receipts and can resume its own pending confirmation. No report or caller-supplied sheet is installed into a campaign.
