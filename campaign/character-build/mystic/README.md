# Mystic desktop previews

[Level 1–5 receipt](../../../evidence/production/mystic/v1/receipt.md) · [Review sheet](../../../evidence/production/mystic/v1/review.csv) · [Work record](../../../design/production/mystic.md)

The [character registry](../index.cjs) loads one class and twelve Orders under revision `mystic.2017.1`. Shared starting choices use the existing creator origin and equipment readers. Psi is its own resource. Only explicit spell dependencies go to the spell builder. There is no new feat, ancestry, spell slot or player save format.

## Inspect one build

From the project root, run this example in Node. It buys no equipment outside the disposable fixture and creates no files.

```js
const registry = require('./campaign/character-build/index.cjs').open();
const m = require('./campaign/character-build/mystic/index.cjs');
const {key, context, picks} = m.sample('soul-knife', 'hero');
picks.disciplines = ['psychic-assault'];
const result = registry.evaluate(key, context, picks);
if (!result.eligible) throw Error(result.reasons.join(', '));
const {history} = result.grants[0].effect;
const sheet = m.rebuild({...context, history});
console.log(m.powers.preview(sheet, {
  id: 'psychic-assault', mode: 'psionic-blast', cost: 2
}));
const second = m.sample('soul-knife', 'hero', history);
console.log(registry.evaluate(second.key, second.context, second.picks));
```

Use `m.orderIds` to list the paths. [Learning](learning.cjs) reconstructs prior choices in order. A trusted host supplies the actor, seat, source approvals, prior history, consumed awards, starting rolls and the current acquisition. The example helper fabricates those permissions for tests only. The caller supplies only picks in a real decision. Original bonus choices use the Order family at creation. The [2017 rule on page 3](https://media.wizards.com/2017/dnd/downloads/UAMystic3.pdf#page=3) and [rules discussion](https://rpg.stackexchange.com/questions/158773/on-level-up-can-a-ua-mystic-swap-out-their-bonus-disciplines-for-disciplines-th/158817) support one later replacement from any family. Fixed expansion grants stay locked.

[Power previews](powers.cjs) check the learned ID, mode, level and price. Inspect reasons, dependencies and prerequisites before offering an effect. [Ledger](ledger.cjs) accepts host-approved decisions and replayable commands. Each command contains only actor, request, revision and offer. Discard a quote to cancel. Confirm by calling `send` on the original state and retain the returned state. Keep checkpoint heads separately. The host must still validate scene conditions and establish legal recipients, timing, rolls and expiration. The [joined check](../../../tests/mystic-build.cjs) gives complete examples.

## Reproduce after a rule change

Use a fresh directory for the combined run. To regenerate a spreadsheet from existing results, run just the second command against their directory.

```sh
node tests/mystic-build.cjs path/to/new-run
node campaign/character-build/mystic/review.cjs path/to/new-run > path/to/new-run/review.csv
```

See [original class](ua-class/receipt.md), [original powers](ua-powers/receipt.md) and [expansion](expansion/receipt.md) for the separate checks, unresolved rules and source pins.
