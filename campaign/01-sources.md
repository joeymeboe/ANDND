# 1 · Source processing

The first deliverable is a reliable account of what was supplied. A smooth summary can hide a missing map, a column read out of order or a different printing of the same scene. Keep enough evidence to find each error later.

## 1.1 Intake

Work from a read-only copy or mount. Give each source an ID, role, edition, language, locator, content fingerprint and enabled decision. Hash the original bytes with SHA-256. Preserve the exact path or archive trail in the private manifest. Record identical hashes once as an authority with several locations. A similar title or matching page count alone cannot establish identity. Keep annotations, translations, revised scans and alternate layouts related but distinct.

Before extracting content, enumerate the physical sequence. For a PDF keep the one-based file page, printed page label and section separately. Include covers, blanks, inserts, maps, player handouts, boxed text, marginal notes, appendices and unnumbered foldouts. For websites or exports, preserve the supplied snapshot and use section paths or record keys. Track multicolumn page regions and tables as child units where reading order matters.

Build a list of expected keys, figures, numbered rooms, encounters and tables from the contents, visual thumbnails and indexes. Check the sequence for duplicates or gaps. A printed jump is a reason to investigate. Do not assume how many pages are missing.

**Check** — Every file and every inventoried unit needs an ID and a disposition. Compare counts with an independent enumeration. The miniature contains three book units and one disabled supplement unit. Only the three book units supply active evidence.

## 1.2 Reading quality

1. Keep the original image and extracted text aligned. Sample the first and last pages, each layout type and all pages with little text or poor recognition. A blank text layer can be an entire illustrated encounter.
2. Inspect at readable resolution. Read columns in order, follow continuing paragraphs across pages, join broken words carefully and preserve signs, ranges, symbols, rows, captions and footnotes. For a random table, record the die or selector, inclusive row bounds, weights and conditions. Check the domain for unintended gaps or overlaps.
3. If needed, run optical character recognition on a working image. Compare with the original. Preserve the raw reading, proposed correction, region, reviewer decision and reason. Names, negations, directions, time limits, statistics, conditional clauses and map labels merit direct comparison whenever they affect play.
4. Where a reading remains ambiguous, log alternatives and affected uses. For a missing diagram request a better copy or retain a prose-only result. Never let confidence in a neighboring page stand in for inspection.

**Check** — If a deadline could be 3 or 8, block timed outcomes until the numeral is verified. In the miniature, the map is represented by a diagram. Its ladder and direction labels need explicit review even though it has no narrative paragraph.

## 1.3 Whole-book interpretation

Read beginning to end, including scenes that appear mutually exclusive. For long sources, advance a saved cursor by reviewed units. At every section boundary update the following working notes.

| Note | What to capture |
| --- | --- |
| Situation | Premise, themes, tone, opening circumstances, constraints and likely consequences of doing nothing. |
| History and pressure | Past events versus future possibilities, faction goals, clocks and events happening elsewhere. |
| Progression | Entry points, prerequisites, optional detours, information paths, alternate endings and unresolved outcomes. |
| Mention index | As printed, local context, locator, candidate identity and any pointer to another section. |
| Visual index | Maps, insets, keys, floor names and media required later. |

Separate authored history, a character's account and a possible future. Record deliberate ambiguity. Keep clues distinct from their interpretation. A suggested sequence can help the GM plan without forbidding other approaches.

After the ending and appendices, revisit the opening. Trace every late alias, exception and retrospective explanation to earlier mentions. Recheck missed cross-references in both directions. Hand the overview and mention index to [world knowledge](02-world.md).

**Check** — A reader must be able to explain what is at stake, what can change, which transitions are optional and which claims still need evidence. The last page of the miniature resolves Reed's identity and explains two mutually exclusive outcomes.

## 1.4 Attribution

Attach evidence at the smallest useful level. For example, a table lookup needs the table name, row, column and applicable footnote. A map claim needs sheet, level and key or region. A source pointer should still be usable after the working notes are deleted.

| Basis | Treatment |
| --- | --- |
| `explicit` | Cite the source unit or units that directly support the assertion. Preserve conditions and exceptions. |
| `inferred` | Cite premises and record the reasoning and alternative interpretation. Block automation if a consequential inference remains unsettled. |
| `generated` | Mark the addition, reason and boundaries. Store separately. Keep it out of the base view and check that it does not alter published constraints. |

Split records where provenance changes. Unknown information can stay unknown. For example, an invented accent must not turn into a sourced personality trait. A chosen alternate rule belongs in an explicit variation.

**Check** — Pick a record and locate its supporting lines without using the generated summary. Then pick a line and find its records or exclusion. A missing or inactive citation fails the first check. An unaccounted clause fails the second.

## 1.5 Source disagreements

Fix the edition and variation policy for each run. Prefer the selected base for authored facts. Apply errata only when applicable to that edition and included in the policy. When a supplement deliberately overrides something, record the old value, new value, decision, scope and all affected consumers. Retain a clean base revision.

A previous session save describes one playthrough. Personal notes may be useful leads. A virtual tabletop export may contain alterations. Check each against the base. Keep any agreed modifications separately attributable. Within the same source, compare timing, speaker, perspective and scope before declaring a contradiction. A deceptive NPC or two different seasons can explain apparently incompatible accounts.

**Check** — Compare the deadlines in `u.end` and `u.alt`. The base run uses 3. An enabled variant must consistently change disclosure, arrival, diversion and boundary tests together. An undecided conflict that can change the ending blocks that release.

**Branch handoff** — Reconcile inventory counts, reading order, overview, evidence and conflict decisions. Pass the manifest, reviewed units, mention and map indexes, known gaps and edition choices forward. Reopen affected units after any changed fingerprint. The [format](format.md) describes how to carry those changes across the package.
