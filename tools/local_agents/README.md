# ANDND local development pilot

For bounded batches, read the [V2 operator guide](V2.md) and [recorded decision](../../evidence/production/local-agents/v2/receipt.md). The original direct workflow remains available below.

Run commands from the ANDND root. The local model proposes a pure Python function in a disposable workspace. The reviewer chooses whether to use the draft. No command here publishes a file to the project, uses a remote model, starts at login, or changes the trading service.

## One job

1. Read the live headroom with `python3 -B -m tools.local_agents.measure`. The last job sample is historical. Each memory check assumes that model would be the only worker. See [30B performance](../../evidence/production/local-agents/v1/performance.md) for the automatic placement settings. The models share a single exclusive slot.
2. In a foreground terminal run `python3 -B -m tools.local_agents.runtime 30b`. Wait for `Private socket ready`. If training has reclaimed the GPU, defer the job. The worker exits on low headroom or after 600 seconds of inactivity.
3. Use [example.json](example.json) as a template. Supply a public brief, function name, initial source and independent input/output pairs. Only the brief and starting source go to the model. Keep secrets, player data and campaign material out. Prepare and run a job in a second terminal.

```bash
rev=$(python3 -B -m tools.local_agents.dispatch --prepare tools/local_agents/example.json) &&
python3 -B -m tools.local_agents.dispatch --run "$rev"
```

4. Inspect `private/local-agents/v1/jobs/direct/<revision>/result.json`, the matching ledger history under `workspace` and the draft under `private/local-agents/v1/attempts/job-<revision>/`. An offer awaits review. A blocked draft requires investigation. The controller allows one correction. A pending request after a crash requires reconciliation before a new request. A completed revision can be read again without a model. Changing the task, selected helper bundle or extractor creates a different revision.
5. Use `python3 -B -m tools.local_agents.runtime stop` to release the slot. This only signals ANDND's own worker.

## Optional local board

The installed private Paperclip rehearsal lives under `private/local-agents/paperclip/`. Start it with `bash tools/local_agents/board.sh` in a foreground terminal. Its board uses loopback port 41719, its own embedded database, a clean environment and manual wake-ups. Wait for the board to finish starting. Keep this trusted local instance private. Stop it with Ctrl+C when finished.

```bash
rev=$(python3 -B -m tools.local_agents.dispatch --entry paperclip --prepare tools/local_agents/example.json) &&
python3 -B -m tools.local_agents.paperclip "$rev"
```

The board receives a fixed command and a revision. The process adapter verifies the saved configuration and company, checks for an earlier submission and records a compact receipt. If a hire needs approval, review it on the local board. An uncertain invocation stays pending. The direct and board workspaces are separate. Both use the same local inference receipt for a given revision. Direct mode is the default.

## Dependencies and recovery

This installation uses the existing sibling `Infinite Money/.local-evolution/runtime` binaries, private GGUF files, Python 3.14, Linux libseccomp and NVIDIA CUDA. See [runtime.py](runtime.py) for checksums, locations and memory thresholds. No keyring or external endpoint is needed. Private owner-only ANDND weights reuse a successful SHA-256 check when the expected digest, device, inode, byte size and nanosecond change and modification times still match. Delete the corresponding verified-*.json receipt to force a fresh check. Shared training files always get a full check. The classifier cases in [bench.py](bench.py) are limited benchmark examples. They do not operate a live task queue.

Reviewed helper bytes are in `private/local-agents/v1/objects/`. Bundles bind them to their dependencies. Switch between reviewed sets with `python3 -B -m tools.local_agents.versions --use <bundle-digest>` or restore the previous one with `python3 -B -m tools.local_agents.versions --rollback`. A bundle without all dispatch helpers cannot start a new job. Preserve the private job, bundle and ledger directories in place. Never ship them.

For targeted offline checks use `python3 -B tests/local-agents.py` for isolation and `python3 -B tests/local-queue.py` for interrupted jobs. The latter uses this installation’s reviewed bundle and first direct reply. [Pilot results](../../evidence/production/local-agents/v1/receipt.md) distinguish measured outcomes from remaining adoption work.
