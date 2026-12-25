# Brain Tree 5 × 2 · Campaign processing guide

## Brief and scope

**Revision 1** · N = 5 · M = 2 · 25 SMART leaves · 6 integrations · 31 nodes · fully expanded. This is the authoritative work record. [Open the practical guide](README.md) to process a campaign.

Joey requested planning **and execution** of a reusable, rules-independent guide. R1 preserves source authority, R2 builds world knowledge, R3 interprets space, R4 models branching play and actor knowledge, and R5 validates the assembled result. Each requirement has the correspondingly numbered branch below. Success requires an operator to follow the procedure end to end on an original example, trace its claims, reproduce two endings and identify defects. It does not require a new app build, an automated book reader or a commercial campaign trial.

The reference inputs for drafting were the agreed five outcomes, the existing offline demo constraints, a common record envelope and the original Last Ferry scenario brief. Their stable forms appear in [the format](format.md) and [the miniature](example/source.md). They are specifications, so independent authors could draft before integration. The dependency column lists **blocking completion** edges only. It schedules development of the guide. The operator’s reading and extraction order is in [the guide](README.md).

## Work and schedule

The full tree was enumerated with the Brain Tree helper, using the [skill](https://github.com/joeymeboe/Agent-Skills/blob/main/brain-tree/SKILL.md) at file revision `d4fa9826cd143528accbd095c95a0aad47f5c8fa`. Each row owns one outcome. The table order is a valid serial schedule. Source, world, map and story authors can draft concurrently from the reference agreement. A single lead can cover source and integration duties with three parallel contributors. Finish each child review before integrating its parent. Allow one shared lead for the cross-branch test run.

No outside deadline or budget was supplied. Suggested human reproduction windows below have moderate uncertainty, with **740 active minutes** in series including **130 integration minutes**. Actual agent time was not measured. In each dedicated slot, elapsed time equals active time with no external wait assumed. Parallel drafting can shorten the schedule. Reserve up to two working days for a single editor at these estimates. Unavailable inputs pause the relevant slot until restored. A full campaign requires separate estimates after sampling.

ID | Parent | Depth | Outcome | Kind | Prerequisites | Status | Output
--- | --- | --- | --- | --- | --- | --- | ---
5.1 | 5 | 2 | Data contract | leaf | none | complete | [05-review.md §5.1](05-review.md#51-data-contract)
1.1 | 1 | 2 | Intake | leaf | none | complete | [01-sources.md §1.1](01-sources.md#11-intake)
1.2 | 1 | 2 | Reading quality | leaf | 1.1 | complete | [01-sources.md §1.2](01-sources.md#12-reading-quality)
1.3 | 1 | 2 | Whole-book interpretation | leaf | 1.2 | complete | [01-sources.md §1.3](01-sources.md#13-whole-book-interpretation)
1.4 | 1 | 2 | Attribution | leaf | 1.2 | complete | [01-sources.md §1.4](01-sources.md#14-attribution)
1.5 | 1 | 2 | Source disagreements | leaf | 1.3, 1.4 | complete | [01-sources.md §1.5](01-sources.md#15-source-disagreements)
2.1 | 2 | 2 | Characters | leaf | none | complete | [02-world.md §2.1](02-world.md#21-characters)
2.2 | 2 | 2 | Factions | leaf | none | complete | [02-world.md §2.2](02-world.md#22-factions)
2.3 | 2 | 2 | Locations | leaf | none | complete | [02-world.md §2.3](02-world.md#23-locations)
2.4 | 2 | 2 | Objects | leaf | none | complete | [02-world.md §2.4](02-world.md#24-objects)
2.5 | 2 | 2 | Relationships | leaf | 2.1, 2.2, 2.3, 2.4 | complete | [02-world.md §2.5](02-world.md#25-relationships)
3.1 | 3 | 2 | Map interpretation | leaf | none | complete | [03-maps.md §3.1](03-maps.md#31-map-interpretation)
3.2 | 3 | 2 | Spatial relationships | leaf | 3.1 | complete | [03-maps.md §3.2](03-maps.md#32-spatial-relationships)
3.3 | 3 | 2 | Terrain and travel | leaf | 3.2 | complete | [03-maps.md §3.3](03-maps.md#33-terrain-and-travel)
3.4 | 3 | 2 | Architecture | leaf | 3.2 | complete | [03-maps.md §3.4](03-maps.md#34-architecture)
3.5 | 3 | 2 | Environmental population | leaf | 3.3, 3.4 | complete | [03-maps.md §3.5](03-maps.md#35-environmental-population)
4.1 | 4 | 2 | Quests | leaf | none | complete | [04-story.md §4.1](04-story.md#41-quests)
4.2 | 4 | 2 | Conditional events | leaf | 4.1 | complete | [04-story.md §4.2](04-story.md#42-conditional-events)
4.3 | 4 | 2 | Timelines | leaf | 4.2 | complete | [04-story.md §4.3](04-story.md#43-timelines)
4.4 | 4 | 2 | Consequences | leaf | 4.2, 4.3 | complete | [04-story.md §4.4](04-story.md#44-consequences)
4.5 | 4 | 2 | Knowledge and secrets | leaf | 4.2 | complete | [04-story.md §4.5](04-story.md#45-knowledge-and-secrets)
1 | root | 1 | Source processing | integration | 1.1, 1.2, 1.3, 1.4, 1.5 | complete | [01-sources.md](01-sources.md)
2 | root | 1 | World knowledge | integration | 2.1, 2.2, 2.3, 2.4, 2.5 | complete | [02-world.md](02-world.md)
3 | root | 1 | Physical world | integration | 3.1, 3.2, 3.3, 3.4, 3.5 | complete | [03-maps.md](03-maps.md)
4 | root | 1 | Narrative logic | integration | 4.1, 4.2, 4.3, 4.4, 4.5 | complete | [04-story.md](04-story.md)
5.2 | 5 | 2 | Cross-references | leaf | 1, 2, 3, 4, 5.1 | complete | [05-review.md §5.2](05-review.md#52-cross-references)
5.3 | 5 | 2 | Completeness | leaf | 1, 2, 3, 4, 5.1 | complete | [05-review.md §5.3](05-review.md#53-completeness)
5.4 | 5 | 2 | Consistency | leaf | 5.2, 5.3 | complete | [05-review.md §5.4](05-review.md#54-consistency)
5.5 | 5 | 2 | Gameplay simulation | leaf | 5.4 | complete | [05-review.md §5.5](05-review.md#55-gameplay-simulation)
5 | root | 1 | Integration and validation | integration | 5.1, 5.2, 5.3, 5.4, 5.5 | complete | [05-review.md](05-review.md)
root | — | 0 | General campaign processing guide | integration | 1, 2, 3, 4, 5 | complete | [README.md](README.md)

## Leaf records

All checks use the original scenario and the indicated edge cases. The specific field gives the handoff to the matching parent. The execution line records the method and finding. [Example evidence](example/results.md) separates executed checks from manual design reviews.

### 1.1 Intake

- **Specific** — Define source boundaries, IDs and a repeatable inventory from a book and supplement. Deliver [01-sources.md §1.1](01-sources.md#11-intake).
- **Measurable** — Rehash both fixture inputs and account for every inventoried unit once. Record the result here.
- **Achievable** — The source editor uses the shared brief, Markdown and local Python checks. Can begin from the shared brief.
- **Relevant** — R1. Prevents silent omissions and double imports.
- **Time-bound** — Start once the shared brief is available. Finish within a proposed 20 active minutes.
- **Execution** — complete. Register editions, segment and reconcile counts. One active and one disabled source, four unique units and two matching content digests.

### 1.2 Reading quality

- **Specific** — Design a text and image review queue from the unit list, including columns and tables. Deliver [01-sources.md §1.2](01-sources.md#12-reading-quality).
- **Measurable** — Simulate a suspect deadline digit and an image-only page. Require human-visible comparison or a recorded block. Record the result here.
- **Achievable** — The source editor uses the shared brief, Markdown and local Python checks. Requires 1.1.
- **Relevant** — R1. Numbers and diagram labels can change play.
- **Time-bound** — Start after 1.1. Finish within a proposed 25 active minutes.
- **Execution** — complete. Compare candidate readings, preserve originals and route uncertain text. A simulated unreadable map blocks release. Rechecking the hypothetical 3 or 8 against page 3 selects 3. Real OCR remains untested.

### 1.3 Whole-book interpretation

- **Specific** — Derive a first-read outline, alternatives and outstanding references from reviewed units. Deliver [01-sources.md §1.3](01-sources.md#13-whole-book-interpretation).
- **Measurable** — Compare the mini outline to opening and appendix. Both outcomes and late identity evidence must survive. Record the result here.
- **Achievable** — The source editor uses the shared brief, Markdown and local Python checks. Requires 1.2.
- **Relevant** — R1. Avoids freezing the story at the opening.
- **Time-bound** — Start after 1.2. Finish within a proposed 30 active minutes.
- **Execution** — complete. Read end to end, summarize dependencies and reconcile the index. The overview has two outcomes and the appendix resolves Reed.

### 1.4 Attribution

- **Specific** — Specify claim-level evidence, locator granularity and recovery for a changed source. Deliver [01-sources.md §1.4](01-sources.md#14-attribution).
- **Measurable** — Remove a record’s only evidence and confirm rejection. Trace the secret back to its exact section. Record the result here.
- **Achievable** — The source editor uses the shared brief, Markdown and local Python checks. Requires 1.2.
- **Relevant** — R1. Makes disputed claims independently checkable.
- **Time-bound** — Start after 1.2. Finish within a proposed 20 active minutes.
- **Execution** — complete. Split claims, attach locators and reverse lookup one fact. The signal cites u.end. The missing-evidence mutation is rejected.

### 1.5 Source disagreements

- **Specific** — Resolve edition, note and save conflicts without replacing base assertions. Deliver [01-sources.md §1.5](01-sources.md#15-source-disagreements).
- **Measurable** — Enable the alternate deadline without a decision and require a stop. With it off, tick three must control. Record the result here.
- **Achievable** — The source editor uses the shared brief, Markdown and local Python checks. Requires 1.3, 1.4.
- **Relevant** — R1. Protects the chosen campaign from accidental mixing.
- **Time-bound** — Start after 1.3, 1.4. Finish within a proposed 20 active minutes.
- **Execution** — complete. Compare claims, record precedence and run the variant case. The alternate stays excluded with an issue. The conflict check fails closed.

### 2.1 Characters

- **Specific** — Specify an NPC profile from varied mentions, including aliases, motives, boundaries and a generic person. Deliver [02-world.md §2.1](02-world.md#21-characters).
- **Measurable** — Follow Tess and Reed into one profile with behavior and a goal. Reject alias-only merges of namesakes. Record the result here.
- **Achievable** — The world editor uses the shared brief, Markdown and local Python checks. Can begin from the shared brief.
- **Relevant** — R2. Supports consistent portrayal across sessions.
- **Time-bound** — Start once the shared brief is available. Finish within a proposed 35 active minutes.
- **Execution** — complete. Cluster mentions, review identities, then test a scene and a namesake. One profile for two names. The namesake case requires independent identity evidence.

### 2.2 Factions

- **Specific** — Define group interests, roles and membership from organizational claims. Deliver [02-world.md §2.2](02-world.md#22-factions).
- **Measurable** — Inspect the guild case. Tess must be linked without granting her knowledge to all members. Record the result here.
- **Achievable** — The world editor uses the shared brief, Markdown and local Python checks. Can begin from the shared brief.
- **Relevant** — R2. Keeps group policy distinct from personal secrets.
- **Time-bound** — Start once the shared brief is available. Finish within a proposed 15 active minutes.
- **Execution** — complete. Model the group, check effective membership and test a disclosure. Guild membership resolves. The second actor receives no disclosure.

### 2.3 Locations

- **Specific** — Define place IDs and scoped map keys from prose, labels and nested areas. Deliver [02-world.md §2.3](02-world.md#23-locations).
- **Measurable** — Resolve both A and B. Test the same label on a different map and prohibit global label joins. Record the result here.
- **Achievable** — The world editor uses the shared brief, Markdown and local Python checks. Can begin from the shared brief.
- **Relevant** — R2. Gives locations a stable identity across media.
- **Time-bound** — Start once the shared brief is available. Finish within a proposed 20 active minutes.
- **Execution** — complete. Build the gazetteer, namespace labels and resolve ambiguous keys. Two distinct places resolve. A repeated key requires map and level context.

### 2.4 Objects

- **Specific** — Separate item definitions, unique instances, quantities and custody from rules. Deliver [02-world.md §2.4](02-world.md#24-objects).
- **Measurable** — Try taking the same token twice. Pass if only one actor can hold it and no copy appears. Record the result here.
- **Achievable** — The world editor uses the shared brief, Markdown and local Python checks. Can begin from the shared brief.
- **Relevant** — R2. Prevents duplicate rewards and phantom ownership.
- **Time-bound** — Start once the shared brief is available. Finish within a proposed 20 active minutes.
- **Execution** — complete. Record identity, transfer custody and retry from another actor. The token has one starting location and one holder after two attempts.

### 2.5 Relationships

- **Specific** — Model typed, directional links between registry entries with their own evidence. Deliver [02-world.md §2.5](02-world.md#25-relationships).
- **Measurable** — Resolve the member and guild. Reversing the endpoint kinds must fail, with no assumed reciprocity. Record the result here.
- **Achievable** — The world editor uses the shared brief, Markdown and local Python checks. Requires 2.1, 2.2, 2.3, 2.4.
- **Relevant** — R2. Lets the DM follow supported connections.
- **Time-bound** — Start after 2.1, 2.2, 2.3, 2.4. Finish within a proposed 20 active minutes.
- **Execution** — complete. Check relation direction, endpoint kinds and change tracking. Member points to guild. Swapped endpoints fail validation.

### 3.1 Map interpretation

- **Specific** — Specify a visual register, calibration and confidence from a keyed map or partial image. Deliver [03-maps.md §3.1](03-maps.md#31-map-interpretation).
- **Measurable** — Check a numeric calibration example and the unscaled diagram. A distance must never appear without support. Record the result here.
- **Achievable** — The map editor uses the shared brief, Markdown and local Python checks. Can begin from the shared brief.
- **Relevant** — R3. Preserves original measurements and limits.
- **Time-bound** — Start once the shared brief is available. Finish within a proposed 30 active minutes.
- **Execution** — complete. Register keys, compare calibration and inspect a scale-free case. The diagram keeps null scale and the worked calibration retains its units.

### 3.2 Spatial relationships

- **Specific** — Turn labeled connectors into directed travel and visibility relations. Deliver [03-maps.md §3.2](03-maps.md#32-spatial-relationships).
- **Measurable** — Trace both ladder directions and check sight independently. A one-way change must remove the reverse route. Record the result here.
- **Achievable** — The map editor uses the shared brief, Markdown and local Python checks. Requires 3.1.
- **Relevant** — R3. Prevents impossible travel and sight.
- **Time-bound** — Start after 3.1. Finish within a proposed 25 active minutes.
- **Execution** — complete. Trace endpoints, test return and compare sight lines. Both directions are usable. Neither offers sight. Removing return travel fails the fixture.

### 3.3 Terrain and travel

- **Specific** — Define terrain, modality and effort handoff without committing to a game system. Deliver [03-maps.md §3.3](03-maps.md#33-terrain-and-travel).
- **Measurable** — Run a fog example. Sight must fail while travel succeeds, with unknown distance conserved. Record the result here.
- **Achievable** — The map editor uses the shared brief, Markdown and local Python checks. Requires 3.2.
- **Relevant** — R3. Keeps movement and conditions consistent across rulesets.
- **Time-bound** — Start after 3.2. Finish within a proposed 20 active minutes.
- **Execution** — complete. Separate travel, perception and time policy. Check the two outcomes. Fog permits climbing and blocks vision. Only explicit advances cost time here.

### 3.4 Architecture

- **Specific** — Specify floors, doors, stairs and limits on 3D and hex conversion from native geometry. Deliver [03-maps.md §3.4](03-maps.md#34-architecture).
- **Measurable** — Check vertical order versus measured elevation. The loft may sit above A, but no height can be emitted. Record the result here.
- **Achievable** — The map editor uses the shared brief, Markdown and local Python checks. Requires 3.2.
- **Relevant** — R3. Enables later rendering without invented dimensions.
- **Time-bound** — Start after 3.2. Finish within a proposed 25 active minutes.
- **Execution** — complete. Trace vertical connections and inspect the render readiness decision. The loft is above the pier. Metric output is withheld.

### 3.5 Environmental population

- **Specific** — Place actors and props, respecting conditions, occupancy and generated detail. Deliver [03-maps.md §3.5](03-maps.md#35-environmental-population).
- **Measurable** — Inspect the pier at start and after pickup. The unique token cannot remain on the ground once held. Record the result here.
- **Achievable** — The map editor uses the shared brief, Markdown and local Python checks. Requires 3.3, 3.4.
- **Relevant** — R3. Binds physical objects to the world registry.
- **Time-bound** — Start after 3.3, 3.4. Finish within a proposed 20 active minutes.
- **Execution** — complete. Place by reference, check conditions and revisit after a transfer. The actor and token resolve. Pickup clears ground custody.

### 4.1 Quests

- **Specific** — Derive goals, alternatives and terminal outcomes from a scenario with a deadline. Deliver [04-story.md §4.1](04-story.md#41-quests).
- **Measurable** — Test active intervention and deliberate inaction. Both paths need defined and distinct endings. Record the result here.
- **Achievable** — The story editor uses the shared brief, Markdown and local Python checks. Can begin from the shared brief.
- **Relevant** — R4. Keeps more than one outcome available when players decline a hook.
- **Time-bound** — Start once the shared brief is available. Finish within a proposed 20 active minutes.
- **Execution** — complete. Model the objective, identify entry conditions and walk opposite paths. Successful arrival and diversion both terminate the quest.

### 4.2 Conditional events

- **Specific** — Specify guards, triggers and recurrence for interaction and setup choices. Deliver [04-story.md §4.2](04-story.md#42-conditional-events).
- **Measurable** — Try a missing token, a valid showing and a repeated signal. Only eligible effects may be applied. Record the result here.
- **Achievable** — The story editor uses the shared brief, Markdown and local Python checks. Requires 4.1.
- **Relevant** — R4. Turns conditional prose into testable behavior.
- **Time-bound** — Start after 4.1. Finish within a proposed 25 active minutes.
- **Execution** — complete. Write guards, execute boundary inputs and replay duplicates. Invalid requests do nothing. Valid signal resolves once.

### 4.3 Timelines

- **Specific** — Define clock domains, deadlines and ordering for simultaneous requests. Deliver [04-story.md §4.3](04-story.md#43-timelines).
- **Measurable** — Test a signal just before and exactly at the deadline. The latter must lose to the deadline. Record the result here.
- **Achievable** — The story editor uses the shared brief, Markdown and local Python checks. Requires 4.2.
- **Relevant** — R4. Avoids timing disputes on return to play.
- **Time-bound** — Start after 4.2. Finish within a proposed 20 active minutes.
- **Execution** — complete. Advance the clock, resolve due events first and exercise a skipped interval. Tick two succeeds. Tick three diverts, including when crossed in a jump.

### 4.4 Consequences

- **Specific** — Specify durable deltas and replay from an immutable base and a play log. Deliver [04-story.md §4.4](04-story.md#44-consequences).
- **Measurable** — Serialize halfway, resume and retry. Final state must equal uninterrupted play with no second reward. Record the result here.
- **Achievable** — The story editor uses the shared brief, Markdown and local Python checks. Requires 4.2, 4.3.
- **Relevant** — R4. Protects long-running campaigns and independent saves.
- **Time-bound** — Start after 4.2, 4.3. Finish within a proposed 25 active minutes.
- **Execution** — complete. Checkpoint, replay, compare and check the original input. Resumed state matches. A fresh session remains untouched.

### 4.5 Knowledge and secrets

- **Specific** — Define separate GM, actor and player views for hidden facts, maps and journals. Deliver [04-story.md §4.5](04-story.md#45-knowledge-and-secrets).
- **Measurable** — Compare the informed actor to a bystander. A private pattern cannot enter the other view or its hints. Record the result here.
- **Achievable** — The story editor uses the shared brief, Markdown and local Python checks. Requires 4.2.
- **Relevant** — R4. Keeps retrieval from revealing future information.
- **Time-bound** — Start after 4.2. Finish within a proposed 30 active minutes.
- **Execution** — complete. Filter before narration, compare projections and test a correct guess. Only the recipient learns the clue. A manually entered correct pattern still works.

### 5.1 Data contract

- **Specific** — Turn the interface brief into a portable record contract and a fresh-run template. Deliver [05-review.md §5.1](05-review.md#51-data-contract).
- **Measurable** — Parse the example and check required keys, authority and separate mutable state. Reject a malformed record. Record the result here.
- **Achievable** — The lead editor uses the shared brief, Markdown and local Python checks. Can begin from the shared brief.
- **Relevant** — R5. Makes the five contributions compatible.
- **Time-bound** — Start once the shared brief is available. Finish within a proposed 30 active minutes.
- **Execution** — complete. Specify envelope, link rules and small examples, then load the fixture. The fixture parses. An invalid envelope and a public raw record fail.

### 5.2 Cross-references

- **Specific** — Specify typed joins between claims, routes, roles, events and evidence. Deliver [05-review.md §5.2](05-review.md#52-cross-references).
- **Measurable** — Break an endpoint and remove a required citation independently. Each must identify the affected record. Record the result here.
- **Achievable** — The lead editor uses the shared brief, Markdown and local Python checks. Requires 1, 2, 3, 4, 5.1.
- **Relevant** — R5. Catches failures local reviews cannot see.
- **Time-bound** — Start after 1, 2, 3, 4, 5.1. Finish within a proposed 25 active minutes.
- **Execution** — complete. Resolve targets, inspect kinds and inject two broken references. Both the dangling route and the missing citation are rejected.

### 5.3 Completeness

- **Specific** — Define source-to-output and output-to-source coverage with explicit exclusions. Deliver [05-review.md §5.3](05-review.md#53-completeness).
- **Measurable** — Remove the map unit and compare against a fixed source inventory. A shortened denominator must fail. Record the result here.
- **Achievable** — The lead editor uses the shared brief, Markdown and local Python checks. Requires 1, 2, 3, 4, 5.1.
- **Relevant** — R5. Finds omissions even when the remaining records agree.
- **Time-bound** — Start after 1, 2, 3, 4, 5.1. Finish within a proposed 25 active minutes.
- **Execution** — complete. Recount source units independently and compare keyed places and outcomes. The missing-unit check fails even after removing its evidence links.

### 5.4 Consistency

- **Specific** — Specify contradiction review, impact analysis and release decisions. Deliver [05-review.md §5.4](05-review.md#54-consistency).
- **Measurable** — Check incompatible deadlines, unsupported dimensions and an unresolved blocker. All must prevent the affected release. Record the result here.
- **Achievable** — The lead editor uses the shared brief, Markdown and local Python checks. Requires 5.2, 5.3.
- **Relevant** — R5. Prevents publishing contradictory state or overstated readiness.
- **Time-bound** — Start after 5.2, 5.3. Finish within a proposed 25 active minutes.
- **Execution** — complete. Classify issues, quarantine bad data and retest dependent checks. The three negative cases fail. Unscaled travel stays usable.

### 5.5 Gameplay simulation

- **Specific** — Produce reproducible play probes with positive, negative and restart paths using the original case. Deliver [05-review.md §5.5](05-review.md#55-gameplay-simulation).
- **Measurable** — Run all fixture checks, including selective reveal, diversion, bypass, retry and save restoration. Require zero unexpected results. Record the result here.
- **Achievable** — The lead editor uses the shared brief, Markdown and local Python checks. Requires 5.4.
- **Relevant** — R5. Verifies that the instructions can support a complete scene.
- **Time-bound** — Start after 5.4. Finish within a proposed 40 active minutes.
- **Execution** — complete. Start fresh, run both endings, replay and record limits. The repeatable test suite passes on the original example only.

## Integration records

### 1 · Source processing

The source editor combines 1.1, 1.2, 1.3, 1.4, 1.5 into [01-sources.md](01-sources.md) in a proposed 15-minute review slot once these inputs pass. Reconcile inventory, text checks, first read, citations and conflicts. Walk from the disputed deadline back to both versions.

**Pass condition** — Every source unit has a decision. Only the active edition supplies the deadline. **Status** — complete. See [the review log](example/results.md) and the child findings above.

### 2 · World knowledge

The world editor combines 2.1, 2.2, 2.3, 2.4, 2.5 into [02-world.md](02-world.md) in a proposed 15-minute review slot once these inputs pass. Join profiles, places, groups, possessions and directed links. Follow the keeper to the guild and back via the same relation.

**Pass condition** — Exactly one keeper and one token resolve. No inference grants the guild a secret. **Status** — complete. See [the review log](example/results.md) and the child findings above.

### 3 · Physical world

The map editor combines 3.1, 3.2, 3.3, 3.4, 3.5 into [03-maps.md](03-maps.md) in a proposed 20-minute review slot once these inputs pass. Join map keys to native connectors and occupancy. Trace the ladder in both directions with the sight and metric limits applied.

**Pass condition** — The route works without sight or a numeric height. Each endpoint resolves once. **Status** — complete. See [the review log](example/results.md) and the child findings above.

### 4 · Narrative logic

The story editor combines 4.1, 4.2, 4.3, 4.4, 4.5 into [04-story.md](04-story.md) in a proposed 20-minute review slot once these inputs pass. Compose triggers, agenda, transitions and filters. Run the deadline and the successful path with a second observer.

**Pass condition** — The two outcomes remain exclusive and private disclosure stays local to its recipient. **Status** — complete. See [the review log](example/results.md) and the child findings above.

### 5 · Integration and validation

The lead editor combines 5.1, 5.2, 5.3, 5.4, 5.5 into [05-review.md](05-review.md) in a proposed 25-minute review slot once these inputs pass. Combine the contract, join checks, independent counts, issue decisions and simulations. Re-run the fault injections.

**Pass condition** — Valid input passes and all selected defects fail for their intended reasons. Record the remaining limitations. **Status** — complete. See [the review log](example/results.md) and the child findings above.

### root · General campaign processing guide

The lead editor combines 1, 2, 3, 4, 5 into [README.md](README.md) in a proposed 35-minute review slot once these inputs pass. Integrate R1–R5 into the reading order and run instructions. Check Markdown links and record structure, then repeat the example from untouched inputs.

**Pass condition** — All five branch gates pass. The guide distinguishes verified behavior from future campaign and app work. **Status** — complete. See [the review log](example/results.md) and the child findings above.

## Decisions and continuation

Revision 1 keeps the five agreed branches. The record format comes early so authors can work in parallel. The operator still starts by reading the full source. Spatial and character discoveries can reopen each other through logged issues. Playthrough changes are kept outside the package. No earlier task IDs were replaced.

All 25 guide tasks and all six integrations were checked. No unresolved guide blockers or unexpanded leaves remain. The demonstration is a hand-authored reference conversion. Its checks do not establish OCR accuracy, full-book coverage, live DM reliability, geometric rendering, or generalization to a real campaign.

The separate Curse of Strahd trial is **pending**. Start with an edition decision and an independent inventory of the whole book. Use the private source inventory and keep supplementary material and previous saves isolated. Compare a bounded pilot to independently reviewed pages before scaling. On any revision, retain unchanged IDs, record replacements, invalidate affected descendants of the dependency links and repeat the relevant integrations.
