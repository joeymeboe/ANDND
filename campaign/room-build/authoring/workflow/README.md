# Room indicator review · v1

[Author prompt](prompt.md) · [Compare records](review.cjs) · [Review overlay](overlay.cjs) · [2.2 contract](../../../../evidence/production/room-builder/v1/2.2/receipt.md) · [Two synthetic cases](../../../../evidence/production/room-builder/v1/2.3/receipt.md)

The author marks broad search areas. A separate inventory describes what the local sources support. Compare the two before handing a room to placement. A valid marker file alone cannot establish completeness.

## Prepare the evidence

1. Open the assigned room's registered 2.1 source record, local illustration, description, selected adaptation and existing action references together. Check the stable room ID and input pins. Preserve measured edges, internal partitions, known exclusions and distinct action identities. Keep raw sources, source keys, local notes, proposed objects, reports and SVGs under the assigned private evidence directory. Only the synthetic cases belong in the public examples.
2. Build the trusted 2.2 context from the registration, reviewed outline, local type list, source aliases and exact action bindings. Register the frame using 3.1. Use X east, Y south, Z up. The source is north-left. The origin is the northwest of the registered box. Ten half-foot units make a square. A point or a box alone cannot establish a wall. If a mask or binding is missing, record the precise hold for the source or rules owner. Never trace an imagined boundary to continue.
3. Before drafting, inventory the obligations in a separate v1 brief. Keep that baseline independent of the proposed file. Compare claims in the same frame. A mention with no footprint supports presence only. Keep disagreements between the description, plan and selected adaptation even if one looks more plausible. A difference in precision still deserves review. Record the active source selection and retain the prior brief and resolution privately.
4. Give the author the local references, context and [prompt](prompt.md). Keep the reference inventory outside the author's editable output. A hand-authored response or an offline fixture can be reviewed without contacting a service. The author never chooses models, exact transforms, legal actions, clearance success or sight.

## Independent brief

Use ordinary parsed JSON. See [the example producer](../../../../evidence/production/room-builder/v1/2.3/examples.cjs) for a complete pair. The independent preparer supplies the following fields.

| Field | Record |
| --- | --- |
| `version`, `room` | Integer 1 and the stable local room ID. |
| `sources` | Distinct `{id,role,digest}` rows. Match context source aliases. Include roles `map`, `description`, `adaptation`, and `style` when an artistic choice has supporting evidence. Use the SHA-256 of the referenced local bytes. Preserve the alias-to-record index privately. |
| `items` | One `{id,kind,required,claims}` per expected marker. Keep two interactable objects separate even when they share a category. Record group-generated decoration separately at expansion. Do not hide a mandatory feature in optional clutter. |
| `claims` | One row per contributing source, with `source` and any stated `region`, `wall`, `facing` or `support`. Omit unavailable fields. Use normalized 2.2 values. A claim may consist of a source alone. Compare the local evidence first and cite disagreements. No inferred action keys. |
| `contacts` | Optional `{id,source,edge}` rows join the map to exact loop segments in either direction. Each segment is two endpoints. Preserve narrower apertures and named or offset transfers separately in the register. A highlighted segment has no travel authority. |

Check byte digests at source pickup. The comparison validates digest format and joins the supplied aliases. It does not read, certify or rediscover the original material. `pin()` hashes the JSON serialization of the specified record. Keep original key order when reproducing a record pin.

## Review one proposal

```js
const {review} = require('./campaign/room-build/authoring/workflow/review.cjs');
const {overlay} = require('./campaign/room-build/authoring/workflow/overlay.cjs');
const report = review(file, context, brief);
const svg = overlay(report, context.outline);
```

Pass the 2.2 marker document alone as `file`. A malformed document, invalid reference, unsupported binding or survey mismatch fails before authoring can proceed. Record the structural error path privately. Resolve missing binding data with the rules owner. Never suppress an action, swap IDs or supply a guessed replacement to get a diagram.

Save the brief, proposed file, report, independent notes and overlay together. Review red rows against their cited sources. Solid rectangles mark search areas. Dashed amber marks creative choices. Red dashes show alternative regions. Numbers index the adjacent ledger. The SVG omits action values but can reveal the whole footprint. Keep real diagrams private.

- **Held** means at least one discrepancy remains. The queue identifies the marker, reason, field, cited aliases and alternate regions where available. Resolve an omission against the independent inventory. Label unsupported choices artistic, then seek a reviewed visual basis or remove an optional guess. Never edit the baseline just to match the proposal. Escalate unresolved gameplay or source authority to its owner.
- **Candidate** means the scoped comparison found no open issue. Review required count, orientation, contact edges, wall sides, clearance, visibility, material choices and any project-specific exceptions independently. Verify actual mandatory controls against the existing reader. Art direction is separate from gameplay. The tool compares structured facts and cannot judge an illustration by itself.
- Keep the decision, previous pin, new source evidence and affected marker IDs together when resolving an item. Recompare only changed inputs. A reviewer can then pass the selected version to group expansion, solver and observer filtering. Keep the Hunting Den pilot gate before further room assignments.
