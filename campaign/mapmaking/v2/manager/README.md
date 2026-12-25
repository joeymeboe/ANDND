# Mapmaking V2.1 operator guide

[Plan](../../../../design/production/mapmaking-v21.md) · [Benchmark](../../../../evidence/production/mapmaking/v21/root/receipt.md) · [V2 inputs and rollback](../README.md) · [Visual review](../review/README.md)

Use the project root. All generated data, reviewer files, captures, decisions, replays and journals stay local under private/mapmaking/v2. The automation reads the release in the service definition. Verify it matches the active service before a deliberate release. This workflow leaves the Android client unchanged.

## Prepare and rehearse

The ordinary V2 assessment and the matching rehearsal queue are the inputs. Refresh those only after a source or catalog change. For another queue use its actual size for COUNT and a fresh private directory or an explicit --refresh. The benchmark uses the existing 12 in their original order.

```sh
export NODE_PATH="$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules"
export CHROME=/tmp/chromium
node campaign/mapmaking/v2/batch/index.cjs run --count 12
node campaign/mapmaking/v2/manager/index.cjs report
```

The batch checkpoints before every attempt. The first command stops a room on an unavailable offer, unconfirmed interaction, missing furnished view, failed restore or unavailable return and proceeds to the next room. It uses disposable journals and the offline WebGL viewer. The render command on the same manifest completes missing views independently. [Recovery and cache details](../../../../evidence/production/mapmaking/v21/batch/receipt.md)

The optional second pass takes a private, deterministic test fixture named by its SHA-256 under journeys. It must contain a test party, play identifier and seed under start, a commands array produced by actual gameplay, and the expected final head. Never use a player save. The runner validates creation and advancement with the released policy and replays choices in order. It forks the resulting closed test journal separately for each entry failure. Existing passes and return failures are skipped. The shorter walker only tries offered movement. The progressed walker can also take offered gate actions. Neither is a general puzzle or encounter solver.

```sh
node campaign/mapmaking/v2/batch/progressed.cjs JOURNEY_SHA256
node campaign/mapmaking/v2/manager/index.cjs report
```

The second pass prints its private output directory. After reviewing current images, import just the completed forms as described in the visual guide and repeat report. To count intervention, use a private JSON array of observations. Each has kind and description. Add id for a room-specific repair or visual judgment. Shared observations have no id. Use kind repair or visual for those two counts. The score command checks room identities and proof before writing score.json beside the ledger. Use a dash as the first argument for an unassisted batch.

```sh
node campaign/mapmaking/v2/batch/score.cjs FOLLOWUP_DIRECTORY EVENTS.json
```

## Decide and stage

The manager report matches the archived decisions, actual observer and control checks, architecture findings and image scope. Read manager/index.json for the specific remaining issues. A verified width-free marker stays conditional on an existing witnessed offer. A guessed width cannot open a wall. A conflicting opening, unseen content, unknown author note or missing interaction proof stays open. The report keeps published rows for comparison and omits them from new decision forms.

Copy the printed draft to a separate private decision file. Set approve to true only for the exact rows independently accepted. Leave the generated draft untouched. An empty approval, stale proof, changed head or different release is rejected. A successful stage only compares an isolated combined catalog.

```sh
node campaign/mapmaking/v2/manager/index.cjs stage DECISIONS.json
```

Only when authorized to deploy, use the separate publish command below. It requires explicit decisions and reuses the exact comparison on unchanged inputs. The two local catalog switches use expected heads. A detected write or readback failure restores the manager's own changed indexes. A competing writer requires inspection. A process interruption between switches can also require manual reconciliation. Check both heads before recovering.

```sh
node campaign/mapmaking/v2/manager/index.cjs publish DECISIONS.json
node campaign/mapmaking/v2/release/manage.cjs status live
node campaign/mapmaking/v2/manager/index.cjs report
node campaign/mapmaking/v2/release/rehearse.cjs --queue release53c
```

Substitute the actual active stage on the last line. Keep V2's original acceptance path for older decisions with its original proof format.

## Walkable floor coverage

Run `node campaign/mapmaking/v2/floor-audit.cjs` from the repository root. Aggregate counts are safe to share. Keep the per-layout JSON and SVG under `private/floor-coverage/r1/rooms/` local. Green marks floor, gray a solid, dark blue the exterior, amber a source question and red a mismatch or disconnected floor. Each JSON includes the effective survey, comparisons and entrance witnesses. Inspect the affected layout and adjacent approaches when a source changes.

Candidate preparation includes `floorCoverage`. Repair confirmed holds before promotion. Warnings flag ambiguous footprints for review. Never treat an unmeasured surface as permission to add movement. A rug is a covering and leaves the floor below it unchanged. The release writer independently checks the layout before switching the catalog head.
