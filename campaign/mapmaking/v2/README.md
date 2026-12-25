# Mapmaking Engine 2

[Run original art and notes through the offline authoring stages](../autonomous63/README.md) · [Controlled checks and first publisher attempts](../../../evidence/production/autonomous63/r1/receipt.md)

[Trace original floor plans into 3D walking drafts](../atlas63/README.md) · [Frozen attempts and intervention counts](../../../evidence/production/map-geometry63/r1/receipt.md)

[Read original maps and notes with `interpret`](../source63/README.md) · [Source reader V3 comparison](../../../evidence/production/map-source63/r3/receipt.md)

[V2.2 source-to-room generator](generate/README.md) · [18-room trial](../../../evidence/production/mapmaking/v22/root/receipt.md)

[V2.1 release manager and batch playtester](manager/README.md) · [12-room benchmark](../../../evidence/production/mapmaking/v21/root/receipt.md)

[Plan and accepted checks](../../../design/production/mapmaking-v2.md) · [Evidence](../../../evidence/production/mapmaking/v2/root/receipt.md)

Run the desktop tools from the project root with Node 22. Keep the build directory, scene records and visual captures private. The desktop service needs only its pinned runtime and reviewed catalog. There is no phone-side change.

## Prepare

The default preparation also runs [source, blocker and image reviews](review/README.md). See the private work list under `private/mapmaking/v2/review/work.md`. Custom preparation inputs remain separate.

```sh
node campaign/mapmaking/v2/index.cjs prepare
node campaign/mapmaking/v2/release/rehearse.cjs --queue release53c
```

The default is the frozen 65-room authoring input at `private/mapmaking/v1/root/inputs.json`. Supply `prepare INPUT.json PRIVATE_BUILD_DIR` for a new inventory. Use a separate build directory for test-only briefs. Input has a v1 register and inputs array. Supply the updated register, routes and any updated room records together. Source corrections stay proposals until independently checked. An entry can contain an explicit `review` on its input row. Existing archived pins are reused for matching studies. A new scene with no review gets a draft with proposed bindings and a sight mode. Resolve the reported issues in the underlying source, submit the checked review on the corresponding row and prepare again. Never edit generated holds to approve a room.

The preparation result in `private/mapmaking/v2/build/assessment.json` contains one decision per room, grouped survey issues and candidate digests. Files under `candidates/` contain geometry, registration and review only. Reused inputs retain the earlier placements. For a refit use `refit: true` and supply the earlier model identities when a semantic match matters. Only opt in to `policy.flexibleDecor` for explicitly flexible decorative briefs. No inferred opening or furnishing change can modify a campaign action. The compiler rechecks geometry and reuses fitting results with matching dependencies. See [furnishing inputs](../../../evidence/production/mapmaking/v2/dress/receipt.md).

## Rehearse in isolation

The queue command writes `visits.json` in the build directory. It excludes unchanged, empty, unpinned and disconnected candidates. It ranks remaining studies by number of open findings and then estimated steps from the initial actor's offered routes. A route beyond that first choice may be locked. The visit confirms actual access one step at a time. An unresolved study may be rehearsed in a disposable copy. It stays out of live delivery.

```sh
node campaign/mapmaking/v2/release/rehearse.cjs ROOM_ID release53c PRIVATE_BUILD_DIR
NODE_PATH="$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules" node campaign/mapmaking/v2/release/render.cjs render-XXXXXX release53c
```

Omit the build directory for the default. Use the capture name printed by the first command. Set CHROME if Chromium is elsewhere than /tmp/chromium. The offline browser uses the released mobile page and no network. For a host upgrade run `node campaign/mapmaking/v2/release/visit.cjs ROOM_ID OLD_RELEASE NEW_RELEASE`. Include `--unchanged` to require an identical entry frame. The walker explores a direct offered approach, a reversible departure and one-use inspections. Scripted puzzles, irreversible paths and rooms without an available return may need a specific saved test scenario. No forced travel or access to a player's journal.

## Update reviewed content

```sh
node campaign/mapmaking/v2/release/manage.cjs status live
node campaign/mapmaking/v2/release/manage.cjs publish live PRIVATE_APPROVAL.json PRIVATE_BUILD_DIR
node campaign/mapmaking/v2/release/manage.cjs rollback live CURRENT_HEAD
```

These are separate operations. Use `workspace` in place of `live` to rehearse an approved change. A desktop reviewer supplies the current head and only the exact approved digests. The approval is independent of the build report. Example shape with placeholders follows.

```json
{"expected":"CURRENT_HEAD","approvals":{"ROOM_ID":"APPROVED_RECORD_DIGEST"}}
```

An explicit null in the approvals map withdraws that room. Omission keeps its previous version. Do not withdraw a room as a routine update. `publish` checks outstanding holds, review fingerprints, approval digests and the expected current head. Only after all referenced files validate does it rename the new current index. The next eligible observation reads that index. Missing or unusable observations retain the ordinary surface and existing actions. Rollback exchanges the current index with its immediate predecessor. A clean repeat leaves the head and rollback point untouched. In case of interruption confirm there is no active writer before removing an abandoned empty .publishing directory.

The original migration used `manage.cjs stage release53b release53c` to create a fresh sibling before systemd activation. It seeds only the original reviewed reference. For a later runtime upgrade carry forward the approved catalog from the previous release and repeat the affected checks. No staging, unit change or Android package is needed for an ordinary reviewed room revision. Keep private directories outside archives.
