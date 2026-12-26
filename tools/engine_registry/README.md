# ANDND engine registry

[Browse the current index](../../design/engines.md) · [Implementation plan and checks](../../design/production/engine-registry.md)

Start with the existing system when changing a feature. For example, an edit to `game/room-hero.js` can affect both the renderer and the character rig. The impact query distinguishes those direct matches from systems that use them.

## Look up a system

From the checkout root, use Python 3.10+ and Git. On Windows substitute `py -3` for `python3`. Ordinary lookups are read-only and rebuild from current public inputs in memory. They work between batches and see uncommitted changes.

```sh
python3 -B tools/engines.py
python3 -B tools/engines.py character-builder
python3 -B tools/engines.py --path game/room-hero.js
python3 -B tools/engines.py saves --json
python3 -B tools/engines.py --json
python3 -B tools/engines.py --check
```

- Use `--path` repeatedly for multiple project-relative files. The result lists direct matches and transitive consumers once each. Shared plan, to-do and catalog edits can affect several rows. Paths that disappeared can still match the current patterns.
- Full JSON contains the schema version, engines and candidates. Each entry includes resolved files, a SHA-256 source revision, the effective revision including dependencies, direct dependencies, direct consumers (`used_by`), progress with provenance and lines to review. A revision compares local source contents across checkouts. The short code on the page is the first ten digits. A release or named edition has its own label.
- `--check` verifies the saved page byte for byte and exits nonzero on drift. `--write` explicitly regenerates the page from stable sources outside an ordinary batch.

## Automatic refresh

Every successful [development report](../automation_checks/README.md) prepares this page from the same Git-visible snapshot as the checks. It rechecks the snapshot before writing and replaces the page atomically only when bytes differ. Passing checks reused from cache also trigger the refresh. A pause, failed check, invalid definition or input drift preserves the previous page. Fix the cause and repeat the report. The historical `--notes-only` command never writes the registry. No background process or Git hook is required.

The registry flags unassigned engine-like source and design filenames for review. It also links the first explicit JavaScript error in each indexed game or campaign file that declares a retired path, packaging hold or historical replay restriction. These limited patterns can miss other forms of retirement or new systems with unrelated names. Check the linked code before drawing conclusions about a whole feature. The ordinary development report maps source impact to [reviewed offline examples](../automation_checks/parity.py). The catalog cannot define commands or grant release authority.

## Register or change an engine

The [catalog](catalog/) contains the reviewed facts. Edit one record or add a JSON list in this directory's `catalog/` subdirectory. The next normal report picks up new files. Do not edit the generated page, copy percentages into a record, or include private inputs.

```json
[
  {
    "id": "example-lighting",
    "group": "world",
    "name": "Example lighting",
    "capability": "Light the active game scene.",
    "limit": "The example covers indoor lights only.",
    "sources": ["game/example/light.js", "game/example/*.js"],
    "depends": ["renderer"],
    "plans": ["design/production/example-lighting.md"],
    "coverage": "dedicated"
  }
]
```

- Use a stable unique lowercase ID with hyphens. Choose `world`, `campaign`, `characters`, `gameplay`, `infrastructure` or `development`. Include the implementation's entry file first. Source patterns use case-sensitive Python fnmatch on slash-separated repository paths. A star can span folders. Each pattern must match at least one public file. Overlapping matches are counted once per engine.
- `depends` lists direct inputs by ID. Give dependencies the same direction as “uses”. Exclude callbacks that would create cycles. Only a reviewer can establish the meaning of a relationship or capability. Update these descriptions, any named `version` and limitations when their meaning changes.
- List the primary plan first, followed by references. A dedicated schedule with explicit states can supply counts. Optional `section` selects a unique heading inside the primary document when editions share a file. `shared` and `related` links do not claim the other plan's percentage. Use `none` with an empty plan list if there is no plan.
- When a numbered to-do item directly tracks the intended scope, specify its integer `todo` instead of a section. The item summary takes precedence over a schedule tally. Old continuation lines, benchmark scores and nested items do not supply progress.
- Use a short reviewed `state` only when structured evidence would be misleading, for example after a binding has been retired. It takes precedence until the owner removes or revises it. Otherwise an explicit hold, conflicting evidence or an incomplete table produces a status without an invented percentage. Plan completion describes the recorded checks, which may be narrower than the overall engine.
