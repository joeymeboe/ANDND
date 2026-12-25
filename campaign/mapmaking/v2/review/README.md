# Room review automation

[Plan](../../../../design/production/mapmaking-review.md) · [Integrated evidence](../../../../evidence/production/mapmaking/review/root/receipt.md) · [Visual job fields](visual/README.md)

The standard `node campaign/mapmaking/v2/index.cjs prepare` now runs this review after the ordinary build. Explicit input and output arguments keep experiments separate. To read the current assessment without fitting anything, run from the project root.

```sh
node campaign/mapmaking/v2/review/index.cjs
```

Read `private/mapmaking/v2/review/work.md` for the next action per room. The accompanying index.json retains the full list of open issues. Its captures.json lists missing widths, existing visits that can be rendered and rooms waiting for a scene. The program works on the local 64-room inventory. It does not run a model, generate a playthrough, edit a source, dismiss an approval or publish anything. It replaces a failed combined refresh with an incomplete status. Keep all measurements, captures, jobs and review outputs private.

## Promote reviewed studies

Refresh review before preparing a decision. The work list omits exact published records and keeps the original evidence in the branch indexes. Changing a digest or rolling back the catalog puts the affected study back on the list at the next refresh.

For a previously reviewed study with only author notes outstanding, use a separate private decision file. Start with the expected current catalog head and the exact approvals map in the [desktop guide](../README.md#update-reviewed-content). Add a `decisions` object keyed by the same room IDs. Each decision names `source` (original decision hash), `scope` (cleared runtime image scope hash), `capture` (visit directory name) and `sight` (reviewed mode). If the open-room study conflicts with the geometry table, review the actual actor rules, partitions and travel exclusions. Only for a confirmed furniture case include an explicit `sightReason`. The helper checks the overlaps. It cannot judge what the drawing means.

Run each step separately. Use the directory printed by the first command for DIR. Confirm workspace and live start at the same expected head. Check the comparison before publishing live. A failed check leaves the service untouched. If the workspace alone changed, roll it back using its current head before starting another batch.

```sh
node campaign/mapmaking/v2/review/accept.cjs DECISION.json
node campaign/mapmaking/v2/release/manage.cjs publish workspace DECISION.json DIR
node campaign/mapmaking/v2/release/compare.cjs DECISION.json DIR
node campaign/mapmaking/v2/release/manage.cjs publish live DECISION.json DIR
node campaign/mapmaking/v2/release/manage.cjs status live
node campaign/mapmaking/v2/review/index.cjs
node campaign/mapmaking/v2/release/rehearse.cjs --queue release53c
```

Use the deployed host name for the last command. The separate compiler input preserves each earlier decision and proof under `resolutions`. Comparison exercises the combined catalog on disposable journals, checks session-specific actions and compares the resulting views against reviewed captures. [First pair](../../../../evidence/production/mapmaking/review/pair/receipt.md)

## Source comparisons

The source index pairs the calibrated original plan on the left with a proposed perimeter on the right. Teal marks support in the drawing, blue marks a possible displaced wall, pink marks gaps and shifts, and amber indicates uncertainty. Double lines, doors, labels and thick strokes can be ambiguous. Check the indicated edge before changing a source. [Measurements and limitations](../../../../evidence/production/mapmaking/review/source/receipt.md)

## Reconcile prior work

Every archived decision, build and applicable pin is compared with the current assessment. A consistent sight table can cover the geometry calculation. The current actor still needs appropriate sight. Estimated widths cannot close a missing measurement. The author notes remain verbatim alongside their dispositions. A recognized note can be covered only by the required matching evidence. Unknown instructions stay open.

Use the [isolated rehearsal and capture commands](../README.md#rehearse-in-isolation) only where new evidence is needed. The rehearsal now writes a receipt carrying a digest of the host, harness, candidate and actual frames. A successful offline browser check binds both widths and turned images. Run review again after a change. The service definition selects the prior host by default. To review against a different staged host, pass its release directory name to the review command. Never use player data to create a receipt.

## Lightweight review

Only new or changed images need another visual judgment. The program prepares jobs and blank forms. An agent coordinator can assign different form files to available lightweight vision workers. The jobs are local files and do not trigger paid requests or background agents. In the absence of a current job the templates command reports zero.

```sh
node campaign/mapmaking/v2/review/replies.cjs templates
```

Each reviewer opens the exact sheet named on the form, then changes only the verdict for each row. Use `"clear"` for an inspected view without a concern. For an issue use an array such as `[{"tile":"V2","code":"clipping","note":"Top of the cabinet crosses the wall."}]`. Use the form's allowed codes. If uncertain, flag the image for closer review. A clear image never grants content or release permission. The program rejects unanswered forms. It binds verdicts to immutable job, image and room hashes. Selected comparison images can include an earlier revision. A different angle can legitimately obscure scenery.

```sh
answers=$(node campaign/mapmaking/v2/review/replies.cjs pack FORM_DIRECTORY) &&
python3 -B campaign/mapmaking/v2/review/visual/index.py import "$answers" &&
node campaign/mapmaking/v2/review/index.cjs
```

Use only a directory of completed forms for packing. The importer validates a whole batch before writing the result ledger. Stale or changed images require fresh review. The private followups.json records specific higher-review observations for escalations. It is keyed by scope digest and matches the room plus the digest of issues and findings. Replacing the evidence invalidates that follow-up. It can suggest checking a new angle or inventory and never clears the underlying visual finding.
