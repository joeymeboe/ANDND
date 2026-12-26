# Maintaining ANDND on GitHub

Use the authoritative Bazzite checkout and the current [instructions](../../AGENTS.md). The only approved destination is private [joeymeboe/ANDND](https://github.com/joeymeboe/ANDND). This procedure coordinates cooperating contributors on one account. Local checks do not enforce rules on other clients. Never use a different account, force a ref, publish a draft, or use GitHub to trigger Android delivery.

## Normal pickup and handoff

1. On assignment or resume read the [submission guide](submissions.md), check user holds and the original assignment, and resume any claim first. Record the starting commit, intended outcome, actual reviewer, task IDs, checks and permitted paths there. Reserve file and interface ownership. Use a private stage for narrow work. A clean checkout for a runnable task must remain tied to the same assignment on Bazzite.
2. Checkpoint partial work in the original ledger. Questions, pauses, compaction, Stop hook returns, builds, report completion and local publication do not authorize transfers. Record a decision against exact reviewed bytes, modes, dependencies and evidence. Use only public material in paths, task IDs and the short commit summary. Check spelling, links and content manually when no automatic check applies.
3. On acceptance, the integrating owner runs one bounded integration for that change. Use the receipt from the actual reviewer or existing authorized policy. Respect owner limits on protected paths. Check current approval, eligibility, expiry and user scope before every send. Reject stale or withdrawn approvals. No new review agent is needed where the existing process already recorded the right decision.
4. Keep Git and release authority separate. The [release owner](../release/README.md) keeps all real publication decisions. Only after an authorized publication can the release owner [record a matching source tag](publication.md). No signing files, package, private approval, personal information or ledger belongs on GitHub.

### One accepted change

Run from the project root with Python 3 on Bazzite. The CLI uses the reviewed [local program](maintain.py). A stable operation ID and short status replace polling. Trust the installed tools, never programs supplied as evidence by a contributor. The checked-in tooling is for reviewed code on an operator-controlled machine. Do not execute untrusted patches here.

For a ledger acceptance use the original full base commit and key. This reads the current verdict and creates a private descriptor. It cannot claim or approve anything.

```sh
python3 -I -B tools/repository/maintain.py ledger --batch "$BATCH" --task "$TASK" --base "$BASE"
```

For work under direct ownership, the writer prepares the review request below. Use the actual assigned reviewer. Repeat `--file` for every changed path, including both sides of a move. Use `--input` for each unchanged dependency. Supply a passing proof as `--check NAME=private/...` and previously verified source receipts as `--dependency TASK=private/...`. The output includes the exact request path and pin. Use `--derive-index` for engine or catalog work. It generates the index from the isolated proposal for separate review without taking another writer's copy.

```sh
python3 -I -B tools/repository/maintain.py propose --batch "$BATCH" --task "$TASK" --revision "$REV" --owner "$WRITER" --reviewer "$REVIEWER" --outcome "$PUBLIC_SUMMARY" --file "$CHANGED" --input "$INPUT" --check "proof=$PROOF"
```

Only the designated reviewer records an approval after examining the actual inputs, outputs and evidence. No placeholder reviewer IDs. Keep the original verdict and review location. The command rechecks file and evidence pins. It does not establish independence on a shared account. Place a `revoked` file beside the private decision to withdraw it before a send. Resolve outstanding intents separately.

```sh
python3 -I -B tools/repository/maintain.py accept "$REQUEST" --reviewer "$REVIEWER" --pin "$PIN"
```

Keep one descriptor per independently useful change. For an inseparable group use `--coupled OTHER_TASK` in each direct request for each other member and combine the accepted source descriptors in a single private JSON document with the same `v`, `batch` and a single `sources` list. Keep each verdict intact. Do not infer membership from a folder scan.

### Bounded integration

At accepted handoff, use the first command for local-only work. When transfer and alignment are authorized use the second command instead. Never infer authorization from a descriptor alone. The owner checks for a pending operation first. Use `show OPERATION` on recovery. The one-shot command verifies the candidate and receipt before any network write. It never invokes a release, changes working files, sends another job or installs a background service.

```sh
python3 -I -B tools/repository/maintain.py integrate "$DESCRIPTOR"
python3 -I -B tools/repository/maintain.py integrate "$DESCRIPTOR" --send
```

The writer lock serializes cooperating integrators. Preserve other drafts. Never stage the shared folder, derive scope from an automation report, copy private data into a checkout or run Git operations concurrently with another integrator. The candidate starts from reviewed main and contains only the named file versions and any independently reviewed generated output. The [range check](outgoing.py) reads every outgoing commit and both trusted and candidate ignore policies. It also examines removed history. New unreviewed binaries are held. Review private or licensed content manually even when scanning passes.

The integration result lists each verified commit and tree. The local receipt under `private/repository/jobs/OPERATION/` holds precise check coverage, timing and the retrieval result. Use the [existing task record](../handoffs/README.md) for all ownership, active decisions and progress. The integration journal records Git operations only. No receipt in a second checkout grants authority. Keep authentication in the existing GitHub CLI. The [transport](destination.py) verifies the active account and exact private repository and uses only a full commit ID and explicit approved ref over HTTPS. [Windows proposals](../../WINDOWS.md) use short-lived branches and optional PRs for discussion. The normal Bazzite reviewer and integrator retain main.

### Recovery

Use `python3 -I -B tools/repository/maintain.py` with these subcommands.

- `status` and `show OPERATION` read local state. `prepare DESCRIPTOR` builds just the approved local candidate. A failed build retains the operation. Correct the specific issue and resume the original request if its input pins still match.
- `shadow OPERATION` sends a ready change to a disposable local receiver, compares a fresh retrieval and keeps the real operation ready. Use at rollout or for a changed recovery mechanism. An authorized coordinator uses `enable` only after reviewing the rehearsal, authority and current instructions. `disable` prevents new live sends. A new checkout starts disabled. A local `private/repository/PAUSE` or batch hold also prevents preparation and new sends. Never lift a hold without its original authority.
- `send OPERATION` covers just that live transfer when explicitly authorized. If the result is uncertain use `reconcile OPERATION` first. It cannot send. A matching commit or an observed descendant means the original change arrived. A remote still at the old base leaves the original operation ready for an explicitly authorized retry. An unexpected remote needs investigation. Never repeat a successful action.
- `align OPERATION` reconciles a verified exact tip to the local main and tracking refs and only those index entries. It preserves independent staged changes. If alignment was interrupted, resume this single step. Never use a reset. Keep unrelated current working files and the local generated index, which may reflect other ongoing changes.
- On a changed base inspect the incoming range privately. Resume preparation against the new accepted local main only after normal review. An unchanged, independent change can reuse prior evidence. Keep both versions of any conflict, notify its owner and renew the affected decisions. A broken shared change requires a new reviewed revert. Any installed package or save recovery remains separate.
- For the R1 instruction split, `python3 -I -B tools/repository/guidance.py` checks the active guides against the original Git revision. `--map` outputs the source occurrence map. The original installation owner may use `policy_set.py restore` with the saved private review at a controlled rollback. It refuses to overwrite newer instructions. Restore the original root before removing the exact added guides. For later policy revisions keep the same preservation and independent review standard. Keep the original baseline in Git.

## Offline selection review

From the project root run `python3 -B tools/repository/test.py` to exercise synthetic refusal cases. Use `python3 -B tools/repository/check.py` to review all staged blobs in an existing checkout. In PowerShell substitute `py -3` for `python3`. Keep the worktree ignore rules aligned with the index. Run in a full checkout, without sparse paths or external filters.

For the initial Linux import only, use a new temporary Git directory. This example leaves the source tree and publisher alone. Keep the index outside the checkout and use a trusted local temp directory.

```sh
(
  set -eu
  export GIT_WORK_TREE="$PWD"
  GIT_DIR=$(mktemp -d)
  export GIT_DIR
  echo "$GIT_DIR"
  git init -q --bare --initial-branch=main "$GIT_DIR"
  git -c core.excludesFile= add -A -- .
  git ls-files --stage
  python3 -B tools/repository/check.py
)
```

Review the staged file list, counts and differences before authorizing any transfer. The checker reports paths and line numbers without matching values. It checks Windows compatibility, common secret formats, local identities, ignored entries, links, wrapper bytes and a 50 MiB review threshold. A clean report cannot establish that arbitrary documents or binary assets contain no private or restricted material. Inspect additions manually. Keep the wrapper digest aligned with an independently verified Gradle distribution.

### Scope

The effects engine review pins are restricted to the four named stage pins and reviewed task paths in `tools/universal_effects/reviews/`. Each must contain one lowercase SHA-256 digest. The local chat dispatcher, three development scripts with workstation paths and the emulator harness that sources private phone settings stay on Bazzite. The ordinary credential checks apply to every staged text file.

The root allowlist keeps source, Android Studio configuration, tests, planning documents and shared assets. Only individual non-player character and spell inputs under evidence are selected. Old experiment snapshots, generated HTML, packages, screenshots, handoff duplicates, licensed inputs, developer settings, chat-linked notes, workstation-specific scripts and private runtime data stay on the original machine. Historical checks that depend on local evidence or private fixtures remain local. Paths to those materials in source and documentation do not imply their contents are included. Use the [Windows instructions](../../WINDOWS.md) for the standalone debug build.
