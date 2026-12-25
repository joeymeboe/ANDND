# ANDND character rule builders

[Class engine v2](class-engine/README.md) adds continuous progression, learned power cases, measured targets and isolated turn replay. See the [current reader limits](../../evidence/production/character-engines/v2/receipt.md).

Build and inspect the reviewed 2014 creator rules on the desktop. The compiler projects choices and effects. It never writes a character, issues an award, unlocks content, starts an encounter or opens a provider connection.

The [Mystic extension](mystic/README.md) adds the 2017 class and twelve Orders through level 5. See the [combined run](../../evidence/production/mystic/v1/receipt.md) for the 253-record catalog and the limits of the previews.

## Run from the project root

```sh
node campaign/character-build/run.cjs
```

The default prints a summary. Append a fresh directory path for a sorted catalog, a report and SHA-256 checksums. To check a changed contract and produce evidence in one pass, use `node tests/character-build.cjs path/to/fresh-directory` instead. The latter includes the three data examples and a two-seat preview. Reuse [the v1 report](../../evidence/production/character-engines/v1/receipt.md) for unchanged behavior.

- `catalog.ndjson` contains one row per kind, ID and revision. Inspect `requires`, `choices`, `grants`, `data`, `handler`, `refs` and `holds`. Default class builds show examples. Different picks can change the available choices.
- `report.json` includes source hashes, totals by revision and level, ownership of spell pointers, missing source lists, partial results and reasons for holds. The counts include parents and children. A level count is a ceiling before actual character, path, book, seat and award checks.
- `checks.json` in the checked build records example results. `SHA256SUMS` covers the generated files. Timing covers loading through the inventory audit. Writing files, examples and human review are separate.

## Preview a real choice

From the project root, this example uses a disposable host context. It reads the same origin and spell permission readers used by the character adapters.

```js
const { open } = require('./campaign/character-build/index.cjs')
const { wood } = require('./campaign/character-build/feats/fixtures.cjs')
const { rows, evaluate } = open()
const row = rows.find(r => r.kind === 'race' && r.id === 'Wood')
const { kind, id, revision } = row
const origin = evaluate({ kind, id, revision }, {
  actor: 'hero', seat: 'hero', level: 1, pin: revision,
  approved: [row.source.digest], acquisition: 'start-hero', spent: []
})
if (!origin.eligible) throw Error(origin.reasons.join(', '))
const { type, ...lineage } = origin.grants.find(g => g.effect.type === 'lineage').effect
const { key, context, picks } = wood('hero')
const feat = evaluate(key, { ...context, lineage }, picks)
console.log(feat.eligible, feat.grants.map(g => g.effect))
```

Here the disposable award selects Wood Elf Magic. The result separates a cantrip from two limited uses. Switching the trusted lineage to High Elf, mixing actors, or recording the award ID in `spent` removes eligibility. A game host must derive these facts from its own history. Never accept a player's supplied approval, award, resource balance, verified lineage or level. The preview is pure. The host owns committing a choice and recording the spent acquisition.

For class creation use the complete reviewed draft with the correct seat. Advancement requires the preceding live sheet and a verified one-level award. The class builder distinguishes a supported rules level from the House award ceiling and from the history capacity. Read the [class](classes/receipt.md), [race](races/receipt.md) and [feat](feats/receipt.md) receipts for supported cases and holds.

## Add a reviewed definition

1. Pick the smallest matching example. [Class proficiency](classes/example.json) has a level threshold, [inherited trait](races/example.json) checks verified lineage, and [feat increase](feats/example.json) uses a scored prerequisite, a choice and an award. The test wrappers supply synthetic provenance and actors. The examples stay outside the approved roster.
2. Independently record the canonical key and approved source in [roster.json](roster.json). Use `{kind,id,revision,source:{edition:"2014",locator,digest}}` with a SHA-256 digest from the reviewed input. Preserve earlier revision keys. Give a replacement its own revision and explicitly pin it for previews.
3. Put the full rule in [reviewed.json](reviewed.json) with that same key and source. Use `route: "template"`, `handler: null` and the [contract](contract.md). Use a reviewed parent ID within the same kind and revision, or null. Parents establish source ownership. Use a prerequisite to require the matching character facts. Special inheritance and class progression stay with the native readers.
4. Use a template for a simple proficiency, trait, language, resistance or capped ability increase. Each referenced pick must exist, selections must be distinct and meet their counts, and all prerequisites must pass. A spell pointer is a zero-based index into a pinned provider. It can document a dependency but cannot grant a spell. For effects outside the vocabulary, use a held row with a reason and no handler until a reviewed reader exists.
5. Run the builder once and inspect the new row, its source, parent, grants and level restrictions. Use `evaluate` with a qualifying actor and the nearest denied case. Keep any new fixture separate from approved definitions. A special reader belongs in the owning branch's literal bindings, never in the data files.

The common [engine](engine.cjs) rejects duplicate, orphaned, cyclic, mismatched and executable input. The [audit](audit.cjs) compares registered spell routes against the relevant provider groups in the pinned [spell index](../dm-spell-grants.json). Existing spell, campaign and old-save readers continue to own their original decisions.
