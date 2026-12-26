# Accepted changes for local integration

Use [submission.py](submission.py) from the authoritative Bazzite checkout. It reads the existing [handoff ledger](../handoffs/README.md) or a current direct-owner receipt. It never decides an approval, operates a remote or authorizes delivery. Keep private receipts, identities, paths and file contents on the local machine. Only a redacted task ID and summary belong in a commit.

## Assign and resume

1. Record the full starting commit alongside the existing assignment. Record the useful outcome, owner, named reviewer or authorized policy, intended scope and exact checks in that assignment. Use the plan revision and qualified task ID. Submit each independently useful change once. Never infer assignment from a working tree diff.
2. Reserve each write and read with the current owner. Use `reservation(task, owner, write, reads, provides=..., consumes=...)` for the comparison. List both paths of a rename and any generated outputs. Include shared interface names from the owning agreement and the [engine registry](../../design/engines.md). Compare against other active reservations with `conflicts(first, second)`. A result identifies the writer and affected consumer. Resolve that overlap before pickup. Keep one writer per shared file. Let independent scopes proceed. These helpers are comparisons. The original assignment or claim holds the reservation.
3. Use the assigned stage by default. A writer with a current adopted claim may call `workspace(root, task, base, owner=writer, claim=token, head=head)` for its private workspace receipt. If the assignment specifically needs an isolated whole app, also pass `whole=True` and `destination=new_path` outside the authoritative checkout. The new detached checkout has a shallow copy of only the named local Git history. It omits uncommitted changes, private data, hooks and the ledger. It cannot confer hook trust, credentials or authority. Apply any held draft separately after checking its checkpoint. Keep all claim and review commands at the authoritative root.
4. To bring back a whole-app edit, call `handback(root, receipt, claim=token, destination=new_path)`. The result describes all tracked changes and new files, including ignored ones. Unassigned outputs refuse the handback. Reconcile those outputs outside the source set. Copy only matched bytes and modes to the assigned stage and compare with the returned manifest. The helper never changes a stage or cleans the workspace. Retain it until the original ledger has checkpointed all useful work.
5. On pause or transfer, use the [existing offer and recovery procedure](../handoffs/README.md#starting-and-stopping). Keep the original task, exact next action and dependency pins. A successor claims a new generation and verifies the prior draft and checks. The earlier receipt or token cannot authorize new work. Respect holds and the stalled Astra Low cancellation rule. For a lost local response, `operation_state(root, task, actor, original_operation)` returns `recorded`, `pending` or `unknown`. Reconcile with the original receipt and current head. An ambiguous result never authorizes a retry.

## Materialize a request

Call `handoff(root, task, base)` only for an accepted ledger publication. Supply the base saved at pickup. The original ledger predates the Git commit field. The adapter checks the recorded before images and all declared unchanged files against that commit. It reads the snapshot and verdict, checks reviewer and writer eligibility, review head, source, current prerequisites, holds and evidence, and requires the matching schedule sync for imported units. An old transcript or successful local publication cannot substitute for acceptance.

For a direct-owner assignment, generate `manifest(root, base, paths, inputs)` for review, using exact paths in a stable order. Include both file names for renames. Inputs are unchanged files separate from outputs. Fill out the private record below using the existing owner procedure. The reviewer must decide the exact `pin(record)` after reviewing the evidence. The writer cannot assign a reviewer, self-approve or turn an unavailable decision into an approval.

| Field | Meaning |
|---|---|
| `task`, `revision`, `owner`, `outcome` | Qualified task ID, nonempty source revision, actual writer ID and private outcome |
| `base` | Full original Git commit ID |
| `files` | Manifest list of `path`, `before`, `before_mode`, `after`, `mode` |
| `inputs` | Unchanged path to SHA-256 from the manifest |
| `checks` | Nonempty mapping of required passing checks to exact evidence fingerprints |
| `dependencies` | Qualified prerequisite IDs to current accepted revision fingerprints, empty when independent |
| `provides`, `consumes`, `coupled` | Optional lists of reserved contract IDs and the other task IDs required in the same change |
| `decision` | Exactly `by`, `accepted` and `pin`, from a fresh independent decision. Only boolean true qualifies |

File hashes are lowercase SHA-256 of raw bytes. File modes are Git strings `100644` or `100755` from the owner execute bit. A missing side uses null for both hash and mode. Legacy snapshots encode permission bits in the blob. Read those bits for every file, including unchanged text. A missing or corrupt blob requires reconciliation. Never guess a mode. The payload fingerprint uses the handoff ledger's sorted compact JSON digest, excluding `decision`, `source` and `id`. It detects changed bytes and does not prove who issued a decision.

## Integrate under the single writer lock

- For direct work load the current receipt independently of the submission, then call `direct(root, record, reviewer=designated_id)`. Get the expected reviewer from the governing assignment, never from an untrusted proposal. The original owner procedure must verify permission, review independence, protected paths, holds, expiry, current scope, dependency acceptance, check sufficiency, check inputs and environment. Missing, revoked, disputed or stale decisions must stay local. The function verifies the supplied identity and fingerprint, current file contents and modes and any existing ledger reservations. It cannot discover decisions made outside those records.
- Both sources return the same request fields, with `source` and a stable `id`. A ledger request additionally binds its original private snapshot and verdict through a `receipt` digest. Keep the normalized request private. It is a local candidate only.
- Re-read authority every time a request is consumed, immediately before commit or dispatch and after any interruption. Use `revalidate(root, request)` for ledger work or `revalidate(root, request, record=fresh_record, reviewer=current_designated_id)` for direct work. Repeat the owner checks above on the fresh record. Reject differences, preserve unaffected work and return only changed inputs for review.
- Call `candidates(requests, consumed=recorded_ids)` on those current results, under the integration lock. Keep consumed IDs in the existing durable integration journal across restarts. The function returns one list per coherent change, suppresses exact duplicates and rejects missing, inconsistent or partially consumed coupled groups. For inseparable direct work, each task names every other task in the group and retains its own decision. Ledger dependencies still require the original per-task decisions. Group only after those decisions. Validate the combined candidate before transferring it under the separate [repository procedure](README.md).

Run `python3 -I -B tools/repository/test_submission.py` for the disposable handoff fixture. It creates its own local ledger and Git repositories and prints synthetic evidence only.
