# ANDND Stop hook

The [Brain Tree](../../design/production/stop-hook.md) covers project work only. Codex delivers a reference at the start of a turn. A reference identifies the turn and grants no permissions. The hook is a reminder at an attempted stop. Scope, supervision, saves and approval still belong to their existing owners.

## Pickup

When a project hook supplies an **ANDND turn reference**, bind once automatically during the existing authorized work pickup. Use the actual reference in place of `REF`, your stable actor and the current automation batch. Only use the one form matching the assignment. Do not put references into reports. Never bind a question, a plan request, another person's work, a pause or an unassigned queue.

```sh
python3 -I -B tools/stop_hook/main.py bind REF --agent writer --batch example --role writer --claims example/2.1
python3 -I -B tools/stop_hook/main.py bind REF --agent lead --batch example --role coordinator --plan design/production/example.md --all
python3 -I -B tools/stop_hook/main.py bind REF --agent writer --batch example --role writer --plan design/production/example.md --only 1.1 1.2
python3 -I -B tools/stop_hook/main.py bind REF --agent writer --batch example --role writer --jobs adapter:write package:check
python3 -I -B tools/stop_hook/main.py bind REF --agent reviewer --batch example --role reviewer --jobs sample:review
```

- Use `--claims` after ordinary [handoff pickup](../handoffs/README.md). Only explicit adopted keys qualify. The command cannot claim, approve, renew, publish or take over work. A pending operation stays with its owner.
- Use `--plan` only for direct work that the schedule owner has assigned outside adopted scopes. Use `--all` only for the whole tree. The reader expects ANDND ID, status and dependency tables. For nonstandard records, use the exact finite deliverables of the direct assignment. Never relabel an ineligible claim as a direct job.
- `--jobs` is for bounded direct operations. The roles are `writer`, `reviewer`, `operator` and `coordinator`. Use simple public IDs and the operations defined in [policy.py](policy.py). Only register genuinely authorized steps. Keep any preparation that can proceed independently separate from the held check.
- Set `--deadline` with a time zone offset for an existing deadline. Use `--limit N` for a tighter positive prompt limit. If no resumption is allowed, do not bind. For any required usage reserve, supply `--budgeted`. Record a current allowed verdict with `budget REF --allowed-until ISO_INSTANT` only after the prescribed usage check, expiring at the next required check. No current verdict means no automatic continuation. A reserve or stop marker takes precedence even after a reset.
- Without a fresh hook reference, use the original owner procedure. Never fabricate a reference, run the event handler manually against active project state or invoke a new agent to simulate a callback.

## Return

Keep claims, decisions and schedule evidence in their original systems. For a standalone operation, use a public, nonempty evidence file under `evidence/production/`, `tools/`, `design/` or `tests/`. The hook checks identity and existence. It cannot judge quality. An agent still owes any required independent review.

```sh
python3 -I -B tools/stop_hook/main.py mark REF adapter:write --done evidence/production/example/result.md
python3 -I -B tools/stop_hook/main.py mark REF package:check --hold permission --owner lead --clears approval
python3 -I -B tools/stop_hook/main.py check REF
```

Mark only the affected operation. Use short owner and clearance identifiers, never messages, player details or credentials. An established technical blocker uses `technical`. A suspected issue with no evidence uses `disputed` for one recheck inside the original authority. Other holds include `approval`, `permission`, `review`, `input`, `external`, `resource`, `transfer`, `limit`, `pause` and `stalled`. Do not retry ambiguous effects. Never use a hold to hide unimplemented work.

Run `check REF` before ending an execution turn. Do eligible work immediately. The hook can prompt once per operation and needs new verifiable progress before another prompt. It never actually runs the instruction. On a pause, mandatory stop, stalled Astra Low recovery, or reassignment use `close REF` after recording the authoritative stop. This closes the entire bound turn or the affected child. Apply the project's recovery or cancellation rule. No lease is released by closing a binding.

## Local controllers

For an already authorized offline V2 batch, run the following read-only comparison at its existing controller return point. Use the original manifest approval. No worker or new session is started.

```sh
python3 -B -m tools.stop_hook.controller NAME --approve APPROVAL
```

A returned ID is for the original coordinator to reconcile under the [V2 procedure](../local_agents/V2.md). Only the supervisor can dispatch within the previously approved list. Uncertain effects, missing receipts, drained or deferred runs, expired grants and changed input pins do not trigger automated retries. For clients without native callbacks the coordinator performs the return check directly. There is no background watcher.

## Installation and pilot

The project-only definitions in `.codex/hooks.json` use absolute paths and content pins. Codex requires review of non-managed definitions under **Settings → Hooks** or **Review hooks**. [Codex hook behavior](https://learn.chatgpt.com/docs/hooks) covers trust and event scope. Project trust alone is insufficient. Changes to the definitions also require review.

```sh
python3 -I -B tools/stop_hook/config.py --check
python3 -I -B tools/stop_hook/main.py status
```

Each route starts in observation mode. Use the next authorized execution in an already running chat. The counters are local and specific to `Stop` or `SubagentStop`.

1. Bind the actual scope. A normal end increments `observed` on the corresponding route without sending anything. Check the counter on the next pickup. Do not ask Joey for a game test.
2. On an eligible, disposable assignment with a real output, the installation owner may add `--pilot` to that route's bind. Keep its scope to one safe operation. Only one automatic continuation can be issued. If an unfinished return occurs, verify the next ID, produce the result and record the evidence as above. The final matching stop must see the completed result. A normal finish without an attempted continuation leaves the pilot pending. Never force a false completion or expand an assignment to obtain evidence.
3. Verify the observed counter change, output and final stop before enabling that route with `python3 -I -B tools/stop_hook/main.py enable Stop` or the corresponding `SubagentStop` command. The switch rejects a missing pilot. Check each distinct client path before claiming coverage. Record redacted evidence under the original plan. A child uses its own assignment. Real use consumes ordinary agent usage.
4. To return to observation use `python3 -I -B tools/stop_hook/main.py disable Stop` and the same command for `SubagentStop`. This closes previous bindings for those routes. For a hard project stop create `private/stop-hook/DISABLED` or disable the project hooks in Codex settings. For a direct scope use a marker at `private/stop-hook/holds/PLAN_STEM` or `private/stop-hook/holds/BATCH` alongside the existing owner hold. Only the authorized coordinator may clear a user hold. Preserve all pending decisions.
5. After a script change, stage `python3 -I -B tools/stop_hook/config.py` output privately and compare before replacing project entries. Preserve unrelated hooks. If the existing handlers overlap, review them first. To uninstall, disable first and remove only the six reviewed project registrations. Never edit user settings, bypass trust or remove another project's hooks.

### First installation on this desktop

Joey trusted all six project entries. Each normal chat uses `Stop` and each native child uses `SubagentStop`. Both need their own evidence. Scheduled work that arrives as an authorized normal turn follows the same pickup. Other clients and local controllers keep their existing return checks.

For the two registered `stop-hook-live-r1` checks only, the installation owner uses [activate.py](activate.py). The child can finish first. The main chat must arrange the bounded wait before its final answer because the second callback happens after that answer.

```sh
python3 -I -B tools/stop_hook/activate.py SubagentStop
python3 -I -B tools/stop_hook/activate.py Stop --wait 90
```

The installer reads the existing session under its lock. It needs the exact assignment, unchanged definitions and evidence, one real continuation and one matching finished return. It records public counts and file hashes under [r1](../../evidence/production/stop-hook/r1/) before enabling the corresponding route. It does not create events. Exit 75 leaves verification pending and exit 1 refuses inconsistent input. Check the current status before any recovery. A new prompt can replace a still-pending turn. In that case reconcile the original evidence before using the normal pilot procedure. Never reconstruct an event or clear a hold to finish setup.

For an immediate stop during installation set `private/stop-hook/DISABLED`. After installation a deliberate disable sticks. Only an explicit, authorized `main.py enable` restores an already verified route. There is no recurring task or client to keep open.

A missing callback, unknown identity, stale reference or failed local decision leaves the turn free to end. A killed process cannot receive a continuation. Logs contain aggregate counts only. Private state retains scoped references, progress pins and stop reasons until the next prompt or session end.
