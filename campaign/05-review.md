# 5 · Integration and validation

Define expected outcomes before extracting the chosen area. Have a second reader count keys and trace high-risk facts directly from the source where possible. If one person does both jobs, count first, freeze the list and compare it with the output later. Keep disagreements visible.

## 5.1 Data contract

Use the [record format](format.md) to assemble a fresh revision. Freeze the list of enabled editions, variations, approved uses and omitted areas. Keep generated detail recognizable, rules bindings replaceable and saved state separate. Validate the envelope before testing behavior.

From the project root, `python3 campaign/check.py path/to/package.json` checks common structural requirements. The script reads local JSON only. A structural pass cannot establish source accuracy or roleplay quality. Running `python3 campaign/check.py` without an argument also exercises the supplied miniature, including its independent source inventory and faulty copies in memory.

**Pass** when all required fields, identifiers, citations, references and issue decisions validate for the chosen scope. A pending batch may be saved in draft form. Withhold approval for its uses.

## 5.2 Cross-references

For every record, list the records it uses, then build the reverse lookup. Check IDs inside domain fields as well as the reference list. Reject a link to the wrong kind even if the ID exists. Check that a location can find its occupants, a goal can find its terminal events and an NPC can find the condition that changes its attitude. Check the reverse direction for omissions.

Reconcile each doorway, route endpoint and map key with the text. Check that an alias leads to the same person without exposing the alias prematurely. Follow every mandatory reference out of the selected area until resolved or explicitly bounded. A future location can remain a named exit at the boundary of a preview. Stop before entering an unprepared area.

**Pass** when there are zero broken or mistyped links in active records. Record the affected IDs, the expected kind and the path taken. A cycle of references can describe a relationship. A cycle of prerequisites with no possible entry needs investigation.

## 5.3 Completeness

Use the independent inventory as the denominator. Never count only the records that were successfully created.

| Measure | Passing result for the declared scope |
| --- | --- |
| Source accounting | Every inventoried unit is reviewed or individually excluded with a reason. Report both counts, blocked units and exclusions separately. |
| Feature coverage | Every in-scope key, table row, named mention, required clue, conditional branch and ending links to an output or a reviewed explanation. No unresolved required feature. |
| Evidence | Every explicit or inferred record has an active citation. Every generated addition is labeled and justified. |
| Independent review | Reopen every high-impact number, secret, gate, cross-floor transition and ending. For each remaining section and layout type check at least one ordinary unit selected from the source. Record the sample IDs. |

Report counts as reviewed/expected for each type. Mark absence as “none observed” after inspection. A zero denominator conveys no accuracy estimate. If a sample fails, expand to the whole affected class or layout and rerun downstream checks. Use additional units when new material appears, preserving the old count and reason for the change.

## 5.4 Consistency

Test claims that are individually plausible but cannot all hold at once. Look for one person in simultaneous locations, a consumed object still unlocking a door, a return path through a one-way portal, a witness behind a wall, or clues revealed after their only use. Compare explicit exceptions, dates, edition and point of view before “fixing” the author.

Classify each finding. A **blocker** changes a material outcome, leaks a secret, breaks progress or invalidates the selected use. Reopen the earliest unsupported assumption and retest its dependents. A **review** issue can leave a narrower use available, such as travel between two named places without measured geometry. Document the restriction and enforce it at handoff. An intentional dead end is valid if the source supports it.

**Pass** when every issue has evidence and a decision, no blocker affects the proposed use and the restricted capabilities are excluded. Changing the release scope requires a new decision and rerun.

## 5.5 Gameplay simulation

Start from clean state for each trace. Use the operator's own expected outcomes from the source. Capture each request, state before and after, recipients of information, visible choices, final result and discrepancy.

- Follow a normal route, return, and then take a valid shortcut or arrive out of order. Verify required clues and intentional failure cases.
- Decline a quest or miss an event. Advance across a deadline without visiting the area. Resolve actions immediately before, at and after the boundary.
- Try an invalid action, duplicate a valid request, and repeat it as a new action. Check charges, inventory, unique rewards and once-only consequences.
- Compare the GM, an informed character, a bystander and a returning player. Inspect the complete serialized player view, including labels, filenames, journal and hints. Try to guess an answer manually.
- Save before and after each consequential change. Resume from the same revision and compare state with uninterrupted play. Start another playthrough and verify that neither secrets nor random setup carry over.

**Pass** when each applicable case matches the independently stated expectation, with no unauthorized disclosure or divergent replay. Explain any inapplicable case. Add tests for campaign-specific mechanics, variable setup and map style. A demo run does not establish performance across a full book.

## Review form

Copy this section to the private review file for a campaign. Keep the source reviewer's evidence separate from generated claims.

| Field | Record |
| --- | --- |
| Identity | Campaign, revision, edition choices, scope, reviewer, source fingerprints and baseline version |
| Counts | Expected / reviewed / excluded / blocked units, then keyed features by type and sample IDs |
| Trace | Case, source locator, preconditions, actions, expected result, actual result, views and replay comparison |
| Issue | ID, affected records, severity, competing evidence, disposition, repair owner and retest result |
| Decision | For each use choose ready, limited with explicit boundary, or blocked with next check |

**Final handoff** — Store the reviewed package, coverage counts, test evidence, decisions and open work together. A person resuming should be able to locate the evidence for a disputed claim, recreate a scene and explain exactly which uses remain unverified.
