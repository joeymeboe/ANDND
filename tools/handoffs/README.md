# ANDND handoffs

## Starting and stopping

Use the current instructions and assigned scope. All agents work from the same desktop checkout. Set a stable, unique agent name for this chat. Run each command from the project root as `python3 -B tools/handoff.py --agent NAME COMMAND …`. Put `--op UNIQUE_ID` **before** COMMAND on mutations. Save the ID before sending the request. An identical retry with that ID returns the previous receipt. Check current status before using a returned claim. Keep receipts, claim tokens and staging paths private.

1. Start with `mine`. If you own a claim, run `resume KEY` to get its checkpoint, current claim, outstanding edits and next action. Read holds first. For a new assignment, use `next` to see eligible work. `next --all` also shows exclusions. Inspect `status KEY` for paths, source and dependencies. Read that record and any specialist agreement.
2. If authorized to work the queue, take `claim-next`. For a specific assignment use `claim KEY --head N`. Claims are exclusive. If no key is returned, inspect blockers. Never take over an active writer. Record only approved changes in the returned **stage**. Work in that directory, never directly in the checkout. Use the recorded next action and keep matching checks. Put temporary test output elsewhere.
3. After edits, decisions and required checks use `checkpoint --claim TOKEN --head N --done "Result" --next "First unfinished action"`. Use the **new** head on every subsequent command. Use `--note` for decisions, tradeoffs and missing coverage. `renew --claim TOKEN --head N` keeps ownership for another two hours.
4. Before switching tasks or ending a turn, save and release with `pause --offer --claim TOKEN --head N --next "…"`. If only a portion is blocked, use `pause --blocked "What is missing" --condition "Exactly what clears it" --claim TOKEN --head N --next "…"` for that unit. Continue with independent authorized work. For a user stop, first set `hold KEY --reason "…"` or `hold '*' --reason "…"` for the project. Save and park any active work. A hold supersedes every offer. Only the coordinator may release a hold, with recorded authority. Silence never clears one.
5. If a process disappears, the isolated directory is retained. After expiry use `recover KEY` or let `claim-next` recover eligible abandoned drafts. Review recovered changes before trusting them. For a failed checkpoint, keep the original draft and read `resume KEY`. A different generation gets a different directory. Never copy a token between chats.


Keep the same token after a checkpoint and advance the head. A new claim changes both. On restart, `uncheckpointed` in the resume result lists unsaved edits. A timed lease limits an abandoned reservation. The two-hour default is a conservative operating choice, not evidence that someone stopped. Safe takeover depends on isolated folders and generation checks. Renew before long work. The tool cannot launch agents, observe conversations, see unrecorded decisions or run your tests for you.

## Access and transitions

| Who | May do | What stays protected |
| --- | --- | --- |
| Any participant | Read the queue, inspect history, record an instructed hold | Only the coordinator can lift a hold with authorization |
| Assigned writer | Claim eligible work, save, renew, offer, submit allowed files | Needs current role, claim token, head, unexpired generation and approved scope. No self-approval |
| Successor | Claim an open offer or recover expired isolated work | New folder and token. Existing reservations, named consent and user holds still apply |
| Named reviewer | Adopt an assigned source, accept or return evidence, reopen a verdict | Schedule and delivery gates stay separate. A writer cannot approve their own submission |
| Project coordinator | Initialize, sync, grant roles, confirm scopes, settle recovery and maintain backups | Cannot displace a live lease, silently release holds or override designated review |
| Assigned publisher | Claim and merge an offered patch with fresh inputs | Must also have a writing role. This permission covers project files only |

IDs represent cooperating agents on one local account. The ledger serializes participating processes. OS access to the checkout remains unchanged. Direct editors, copied checkouts and actors impersonating other agents are outside this boundary. A changed base blocks submission. Avoid all concurrent direct writes, including during a multi-file merge. One file replacement is atomic. A whole set is recoverable via its durable intent.

### Accepting an assignment

`pause --offer --to AGENT` limits the recipient. The offer and the receiving claim each record the same ID, head and source version. For a dual acknowledgment, read both specialist notes, confirm the offered revision and use `claim KEY --head N --version HASH --ack OFFER_ID`. The offer ID is in `status KEY`. A generic queue pickup skips these offers. `revoke KEY --head N --reason "…"` withdraws a pending offer. It remains blocked until the coordinator runs `unblock KEY --head N --reason "…"` with evidence the condition is satisfied. Use `history KEY` to verify the two sides. The spell agreements still require their two owner notes and explicit permission for any started work. An imported historical agreement never transfers a current claim.

### Evidence and submission

Append one `--check` per newly necessary observation to a checkpoint, pause or publication. The following example uses disposable data.

```json
{"name":"first-angle","version":"1","command":"python3 -B projection.py","environment":"offline-v1","paths":["projection.py","angle.txt"],"expected":"7 3","observed":"7 3","passed":true}
```

Include every file that could affect the result, including the check itself when applicable. Use exact paths. Include an optional `evidence` reference and a `needs` array of relevant prerequisite keys. Omission binds every direct dependency. Only use an empty array for an independent check. Source version, files, command, observation version, environment and relevant dependency revisions determine reuse. Supply `--environment NAME` on pickup or resume when checking the environment. If the procedure, environment or other unrecorded requirement changes, submit fresh evidence for affected checks. The tool stores observations and verifies fingerprints. Reviewers judge adequacy. Always record unknown gaps. No live tests, deployments, external messages, pairing, credentials or real player data are authorized by a claim.

- `publish --claim TOKEN --head N --next "Review …"` checkpoints the stage, checks the shared base, journals the intended changes and applies them under lock. Full submission requires passing evidence. `--partial` explicitly publishes incomplete work for review and **cannot** be accepted. Use an offer to keep unfinished work off the live tree. When a file is reserved to an owner, use `pause --offer --to OWNER`. The owner can `export KEY --snapshot N` for a private comparison copy, a patch manifest and explicit deletions. Only a new claim authorizes edits.
- `review KEY --head N --return --reason "Smallest failing case" --name CHECK` reopens work and invalidates named observations. Repeat `--name` as needed. `review KEY --head N --accept --reason "Observed result"` returns the verdict, check names, source and manifest. For imported work the owner records evidence in the existing row and validates the schedule. The coordinator runs `sync`. Only a matching complete row unlocks dependents. A parent still requires its own integration evidence. `reopen KEY --head N --name CHECK --reason "…"` reopens one check and affected dependents. First reopen a completed imported row in its source and sync. Preserve source authority.
- `intent --claim TOKEN --head N --name EFFECT --fingerprint DIGEST` records an unresolved operation before a separately authorized action. It never dispatches anything. On interruption inspect the status or original receipt, never repeat the action. Record a verified outcome with `resolve KEY --name EFFECT --outcome done --reason "Receipt reference"` as coordinator or with the current writer's claim and head. Use `failed` only for a definite failure. Unknown outcomes stay unresolved. A subsequent request with a different operation ID cannot reserve the same effect or fingerprint again.

## Coordinator migration

1. Read the current [project log](../../PROJECT_LOG.md), [plans](../../design/production/README.md) and applicable handoff notes. Check `catalog --limit 0` for import issues without creating any ledger. For the first local setup only, use the reserved management identity `--agent coordinator init`, then `--agent coordinator sync`. ANDND already has this ledger. Do not reinitialize to work around a missing store. Run `report` for outstanding dispositions. Use `sync` after schedule edits. Sync never rewrites source documents. Complete rows are excluded. Unadopted records stay read-only. Confirm existing writers and old release conditions before activating a unit.
2. Use `status KEY` and read the source at the returned revision. Keep backlog and production identities distinct, including `roadmap/26` and `production/26/root`. Explicit mappings can be supplied in `design/production/handoff-map.json` using `aliases` for retired alternative IDs to live keys, `successors` for replacements as arrays, and `links` for additional hold scopes. Conflicting mappings fail. Scope adoption never revives a user pause.
3. As coordinator use `grant WHO --role world` or an equivalent confirmed role. The command replaces the role list, so repeat `--role` for each grant. No listed roles clears special grants. The coordinating identity remains reserved. Ordinary participants have the worker role. Use `@AGENT` for an individual writer, reviewer or publisher. Example for a synthetic row only, after the owner authorizes its transfer

```sh
python3 -B tools/handoff.py --agent coordinator --op scope-17 adopt production/26/1.1 \
  --version HASH --role world --publisher @owner --resource projection \
  --input fixtures/input.json --write example/adapter.py \
  --reason "Owner released the prior attempt" --next "Check the second angle"
```

4. Specify every input and output. Repeat `--input`, `--write`, `--resource` and `--restriction` as needed. Use trailing slashes for directories. Paths must stay within the public project and avoid links, private files and credentials. Plan owner and coordinator may adopt a task. Omitting a writing role opens the adopted unit to all authorized workers. Omit the publisher only if every writer may publish. Use `--dual` to require explicit acknowledgment. It is mandatory on spell imports. For tasks without a schedule row, the coordinator can `add KEY --title TITLE --write PATH --next STEP --priority N --order N` with optional `--parent`, repeated `--needs`, and `--reviewer`. Use this for a disjoint substep when a separate blocker needs to be isolated. Never duplicate an imported item. Unclear backlog items get a scoped planning step first.
5. A changed active source requires review. Save and offer the previous work, then adopt the exact new version with the original paths. Confirm the complete restrictions and writers again. When changing file boundaries, use a separate explicitly linked assignment and retain the previous checkpoint. Keep shared runtime, private campaign and release work under existing owner procedures where isolation cannot be enforced.

## Recovery and rollback

- Retry a lost mutation reply using the same operation ID and arguments. Old receipts do not revive an expired claim. To finish an interrupted publication use exactly the original request or `finish-publish KEY --head N` as coordinator. If files conflict, use `abort-publish KEY --head N --reason "…"` to quarantine the set. Already replaced files remain visible. Inspect originals and current files before reconciling.
- Use `status KEY` and `history KEY`. Check the last verified sequence and any unverified paths. Use `inspect KEY --snapshot N` and `export KEY --snapshot N` for earlier verified bytes. To recover a quarantined or divergent draft as coordinator use `reconcile KEY --head CURRENT --snapshot VERIFIED --base CURRENT_DIGEST --reason "…" --next "Compare conflicting files"`. Take the current base digest from inspect. Recovery keeps the current shared file on conflicts and lists affected paths in the brief. Compare the archived draft before completing the merge. Never discard the earlier stage. Unsupported file-to-directory transitions need a separately reviewed change.
- `integrity` checks the SQLite ledger, manifests and checkpoint bytes offline. Coordinator `backup` verifies and stores a local copy of the ledger and its referenced blobs. Record the digest privately. `restore --digest HASH --reason "…"` only accepts the latest matching backup when the live ledger is missing or identical. It refuses pending publication and divergent data. It retains the backup, revokes leases, quarantines former writers and sets a project hold. It never overwrites project files. Preserve any divergent store for offline comparison. Restore no credentials or player data through this tool.
- For rollback set a project hold, park writers, inspect pending publications, quarantine conflicts, export outstanding checkpoints and back up the ledger. Reconcile any operations with unknown results before proceeding. Return responsibility to the prior written handoff procedure with exact versions and file scopes. Keep the ledger held until authorized reactivation. Do not run a second coordinator or remove the original data.

