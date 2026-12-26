# Offline selection review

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

## Scope

The effects engine review pins are restricted to the four named stage pins and reviewed task paths in `tools/universal_effects/reviews/`. Each must contain one lowercase SHA-256 digest. The local chat dispatcher, three development scripts with workstation paths and the emulator harness that sources private phone settings stay on Bazzite. The ordinary credential checks apply to every staged text file.

The root allowlist keeps source, Android Studio configuration, tests, planning documents and shared assets. Only individual non-player character and spell inputs under evidence are selected. Old experiment snapshots, generated HTML, packages, screenshots, handoff duplicates, licensed inputs, developer settings, chat-linked notes, workstation-specific scripts and private runtime data stay on the original machine. Historical checks that depend on local evidence or private fixtures remain local. Paths to those materials in source and documentation do not imply their contents are included. Use the [Windows instructions](../../WINDOWS.md) for the standalone debug build.
