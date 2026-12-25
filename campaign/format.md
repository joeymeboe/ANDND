# Record format · version 1

Use one private JSON package per reviewed campaign revision. Start from [the empty draft](starter.json). Blank fields are intentional and fail release checks. [The Last Ferry](example/package.json) is a filled example. This is an interchange convention for preparation. A runtime can store the same records in tables.

## What to save

| File | Owner and lifetime |
| --- | --- |
| `inventory.tsv` | Independent source counts, map keys, table ranges, named mentions and unresolved references, created before conversion. Retain the original baseline when adding discoveries. |
| `package.json` | Reviewed material for one selection of sources. Freeze the revision after approval. |
| `review.md` | Evidence for decisions, exclusions, risk samples, play traces and the scope allowed. See the [review form](05-review.md#review-form). |
| `checkpoint.json` | Progress of the preparation job. Replace only after saving the work it describes. |
| `plays/<play-id>/` | Separate session log, snapshots, actor memories and actual draws. Never feed changes back into the book as facts. |

For large projects keep working records in separate batches by source or region. Join by ID at review, preserving a common version and a global ID index. Only the assembled JSON envelope is needed by the example checker. The demonstration embeds its small independent inventory in [the tests](check.py) and records the walkthrough [here](example/results.md).

## Package envelope

Use UTF-8, ordinary JSON and stable, unique string IDs across the whole package. Begin an ID with a lowercase letter, then use lowercase letters, digits, dots, hyphens or underscores. Avoid page numbers, mutable names and array positions as identity. Once assigned, keep an ID through renames and page shifts. Never reuse a retired ID.

- `format` is the integer 1. `campaign` identifies this world. `revision` identifies a fixed combination of evidence, decisions and corrections. `scope` lists intended uses in plain language.
- Each **source** needs `id`, `layer` (`base`, `supplement`, `notes`, `save`), `enabled`, `locator` and `fingerprint` (64 lowercase SHA-256 hex digits). Identify edition, language and archive chain in the locator or in additional fields. At least one base source must be enabled. A save remains separate from published evidence. For a bundled source, store the whole-file hash as `containerFingerprint` plus the member path or exact byte boundaries. Set `fingerprint` to the hash of the isolated member bytes. See the [example boundaries](example/results.md#from-source-to-records).
- Each **unit** needs `id`, `source`, `locator`, `status` and `reason`. Use `indexed` before review, `reviewed` after checking content, `excluded` with a rationale or `blocked` for an unresolved reading. Keep disabled sources represented by excluded units. For a limited release, explicitly exclude deferred areas and test all boundary links.
- Each **record** needs `id`, `kind`, `basis`, `evidence` (array of unit IDs), `refs` (array of every other record ID used), `access` set to `gm`, and `data` (object). Set `basis` to `explicit`, `inferred` or `generated`. Explicit and inferred records require reviewed evidence. Add a `rationale` to inferred or generated records. Keep generated proposals in a separate draft or a specifically approved variation. Empty evidence is allowed only for generated detail.
- Each **issue** needs `id`, `severity` (`blocker` or `review`), `targets` (IDs of affected sources, units or records), `disposition` and `reason`. During work use `open`. For review record `resolved`, `excluded` or `limited`, with evidence for the resolution or exact restriction. A blocker must be resolved or the affected use removed, reclassified and retested. No open issue can pass the release check.

An observation that changes source, certainty, audience or condition deserves its own record. Use one principal record for tightly related facts with shared access and a short set of supporting units. If the units are long, attach a field-to-locator map so a reviewer can reproduce each claim. Keep appearance, screen name and true identity separately disclosable.

## Recommended data by kind

These fields guide extraction. Different game systems can extend `data`. Keep references in `refs` as well so a reader can trace dependencies without understanding every custom field. Document each extension’s fields, value types, units, legal states and required links before the next batch uses it.

| Kind | Capture when present |
| --- | --- |
| `overview` | Premise, history, pressures, entry points, optional paths, possible endings. |
| `npc`, `faction` | Identity, aliases, motive, behavior, role, resources and initial place. Link beliefs and affiliations. |
| `place`, `item` | Names, containment, placement, ownership, quantity, access and activation or consumption. |
| `relation`, `fact` | Directed claim, validity, belief versus truth, initial knowers, discoverability and disclosure. |
| `map`, `route` | Scoped key lookup, frame, scale, endpoints, direction, movement, sensory restrictions, states and costs. |
| `quest`, `event` | Goal, trigger, eligible actors, guards, clock, decisions, effect, recurrence, misses and ending states. |
| `table`, `encounter`, `rule` | Eligible rows, selection, participants, goals, reactions, checks, stakes, source system and edition, result branches, links to published mechanics. |

Use `null` for a checked but unknown value. Zero, false and an empty list have explicit meanings. For important missing data, attach an issue. Bind game-specific checks by reference. For example, a door can require a test with consequences for passing and failing. The chosen rules binding specifies the ability, target, modifiers and roll method. If those are unknown, return “needs adjudication” and keep the test pending. Store predicates as data. Do not execute expressions supplied by external sources.

## Working forms

**Inventory row** — Use a tab-separated row for each independently counted feature. Preserve each appearance of a recurring character.

```text
source	unit	locator	kind	observed	disposition	target
book	u.plan	Page 2, upper landing	map-key	B	linked	place.loft
book	u.end	Page 3, first sentence	alias	Reed	linked	npc.tess
```

**Checkpoint example** — This partial job is about to verify the map. The completion list records actual review status, independent of the reading cursor.

```json
{
  "campaign":"last-ferry", "revision":"draft-1", "pass":"trace-space",
  "inventoryVersion":"baseline-1", "reviewed":["u.open","u.end"],
  "next":"u.plan", "changed":["npc.tess"], "aliases":[{"name":"Reed","unit":"u.end","candidates":["npc.tess"]}],
  "open":["confirm ladder direction"], "recheck":["route return","visibility"]
}
```

For repeated titles or ambiguous aliases, keep the surrounding passage, speaker and candidate IDs for each occurrence. Restore the full mention index before merging batches. A single spelling can refer to different people.

**Play log** — Pin the campaign, revision and play ID. Begin with the accepted starting state. Commit one ordered entry per request, with actor, clock, inputs, event or action, resolved draws, state changes, observations by recipient and result. For example, after traveler A has taken the token at the pier, the next committed action could be

```json
{
  "campaign":"last-ferry","revision":"r1","play":"trial-a",
  "seq":2,"request":"req-2","actor":"traveler.a","tick":0,
  "event":"event.show","inputs":["item.token","npc.tess"],"draws":[],
  "changes":[{"learn":"fact.signal","who":"traveler.a"}],
  "observations":[{"recipient":"traveler.a","fact":"fact.signal"}],
  "result":"taught"
}
```

On recovery, verify the revision, sequence and last committed request before replay. A repeated ID with different inputs is a conflict. Save a summary for convenience while retaining the underlying evidence and event log.

## Change a source safely

Compare fingerprints, recheck altered units, then follow evidence links and the reverse of `refs` to mark dependent records and tests stale. Traverse each ID once, including cycles such as a quest referencing its closing event. Preserve both revisions. For a merge or split, record old ID, replacement IDs, effective revision and a rule for each existing save. If a save cannot be mapped unambiguously, keep it on its original revision. Rebuild audience views and repeat the affected tests before enabling the change.
