# Offline campaign compiler v1

Use Node 22 from the project root. All inputs are UTF-8. Keep source material, scan results, draft notes, packs and game saves under the assigned private directory. The pack includes undiscovered material. Only the trusted runtime opens it. Keep the first result separate from corrections.

```sh
node campaign/compiler64/index.cjs campaign/compiler64/control.notes | cmp - campaign/compiler64/control.json
node tests/compiler64.cjs
node campaign/compiler64/index.cjs --scan raw.txt --survey plan.json > first.json
node -p "require('./first.json').draft" > edited.notes
node campaign/compiler64/index.cjs edited.notes --source raw.txt --survey plan.json > candidate.json
```

Omit both survey options for inline grids. On a scan, complete inputs return a pack in `pack` and exit 0. An interpretation hold exits 2 and writes a JSON review sheet to stdout. Other errors exit 1 with JSON on stderr. Check exit status before using any redirected output. The scan first tries the actual compiler. For prose, it retains the attempted errors, original lines, likely numbered or Room headings, #63 brief obligations, survey crossings and counts. `linesNeedingReview` includes every nonblank prose line because the brief cannot authorize story facts or player disclosure. Review each held source record. Log omissions, manual edits and source preparation separately. The draft is editable text. Replace angle brackets and choose public descriptions and actions. An author-approved subset can compile while other source obligations remain open. The compiler checks citations and structure, leaving fidelity to source review.

## Writing notes

[Last Light](control.notes) is a complete example. Keep directives on separate lines. Use simple lowercase ASCII IDs beginning with a letter and continuing with letters, numbers, underscores or hyphens, at most 64 characters total. Reserve `goal` for the final interaction. Within the pack, room and action IDs are globally unique. Coordinates are zero-based x,y, right then down from top left. Use one rectangular grid per Room with periods for floor and # for blocked. Walking uses cardinal neighbors. Actions attach to a floor cell. Use explicit Door rows in both rooms for round trips.

```text
Adventure id | title
Start room
Room room x,y | name | player description
...
...
Take id x,y | item
Talk id x,y | speaker | reply
Inspect id x,y | subject | result
Fight id x,y hp ac attack dice | foe | opening
Door id x,y otherRoom arrivalX,arrivalY | destination
Goal x,y | objective
```

For any action including Goal, append an optional final field like ` | key,guard` to require both. Eligible prerequisites are collected items, conversations, inspections and victories. Links are repeatable and cannot be prerequisites. Take, Talk, Inspect and Fight persist once resolved. A room, action or goal may end with ` @12` to cite line 12 in the file passed to --source. Otherwise it cites its notes line. No pipe characters in text. Notes actions cost one second before any battle time. Fight represents a single foe with 1–5000 HP, AC 1–40 and attack modifier −20 to 40. Damage accepts one to twenty dice with 4, 6, 8, 10, 12 or 20 sides and an optional signed one- or two-digit modifier, such as 1d6+1. Check that the runtime combat profile fits the intended foe.

## Survey and pack

The optional [#63 V2 survey](../mapmaking/v2/unified/README.md) uses source addresses in sheet,row,column order. Supply geometry only, with no actions, inventory, occupants or sealed cells. The importer uses the V2 compiler for registration and topology, then projects each named region and unassigned floor remainder into a separate mask with original sheet extent, orientation and numbering. Each cross-region edge becomes one directed door. The draft uses lowercase region or floor IDs and prefixes numeric keys with r-. Split regions along internal walls and gates so a rectangular grid cannot bypass them. Review route labels, requirements and elapsed costs. Distances, rotation for display, furniture, automatic encounters and locks are outside this conversion. Recompiling with --survey checks masks, entry and all directed crossings including arrival coordinates. A manually simplified diagram should be recorded as an intervention and verified separately.

[control.json](control.json) defines the exact emitted fields. For structured authoring use this JSON shape without `revision` and `sources`, with valid source lines in each record, such as `notes:1` for a single-line JSON input. Optional separate source and survey files work as for notes. Set integer costs in seconds from 0 to 86400. The CLI pins input text and computes a SHA-256 revision of recursively sorted object keys and ordered arrays excluding the revision field. Recompiling a changed source produces a different revision. This detects accidental changes and cannot authenticate a publisher.

Use `require('./index.cjs').compile(text,{source,survey})` with optional raw strings, or `scan(text,survey)` for triage. `require('./verify.cjs').verify(pack)` returns the validated pack or throws. The structural solver checks available records and goals across connected components, explicit one-way links and monotone action prerequisites. It stops on a search budget of 50,000 enqueued states. This assumes successful combat and does not establish that every path can win.

## Optional rules

[alternate.notes](alternate.notes) is a single-line JSON author record. [alternate.json](alternate.json) shows its formatted compiled fields. The keeper can send a signal, or the party can clear the lamp room and tend the wick. Both routes need the key to get inside. The campaign goal accepts either fact.

JSON authors can add `rules` with `facts` and `events` using the [consequence core](../consequences/contract.md). Choose simple slug fact names, excluding awarded and prototype. Only these declared facts are in scope for custom conditions and effects. Each action can supply an additional core `when` condition and an `effects` array. For example, separate Talk records for the same person can use complementary conditions. Keep each ID distinct. A successful first action can schedule a delayed event to change which follow-up is available. Only links repeat under the same ID. The compiler validates core declarations, initial settlement and references. The structural reachability check ignores these extra conditions. Exercise state-dependent outcomes, time gates and possible dead ends in the runtime.

Post-benchmark scan triage keeps the first heading per normalized key. Deeper indentation, a preceding colon or consecutive numbering after an ambiguous entry can suggest a nested list. Explicit Room and Markdown headings bypass list detection. Duplicate and suspected list lines retain their raw line ID, candidate key, provisional surrounding key and review reason. Review these before editing the draft. Unmarked lists and adjacent genuine headings can look identical.
