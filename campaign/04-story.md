# 4 · Narrative logic

Read the overview, keyed scenes, [map notes](03-maps.md) and endings together. Work from the enabled sources. Use the [shared record format](format.md), cite the unit supporting each condition or effect, and link the people, places, routes, items and facts involved. Keep the initial situation in the campaign package. Record what actually happens in a separate playthrough.

## 4.1 Quests

Find each goal and ask **whose goal is it?** An NPC's request can exist even if the player never hears it. For each `quest`, record the interested actors, stakes, ways to discover it, starting conditions, possible actions, outcomes and continuing changes if ignored. Give mutually exclusive outcomes a common state field. Allow independent goals to resolve together.

Trace backward from each ending to the conditions that make it possible. Then trace forward from each entry point, including arrival out of order. Mark each connection as necessary, sufficient by itself, one of several options, or a suggestion. Distinguish optional detours from required steps. For a sandbox, record faction agendas, locations and opportunities even where no formal quest exists.

**Check.** In [The Last Ferry](example/source.md), Tess wants the ferry to arrive (`quest.ferry`). Leave the player uncommitted and test both a timely signal and inaction. A separate hypothetical rescue with two entrances must remain possible when one entrance closes. Investigate a stranded ending against the source before adding a workaround.

## 4.2 Conditional events

Split each passage at decisions and changes of state. For each `event`, put the following in its data.

| Question | What to capture |
|---|---|
| What prompts evaluation? | An action, arrival, time boundary or state change, including the actor and target. |
| What must hold? | Exact all, any and exclusion conditions, location, ownership, earlier outcomes and active window. |
| How is uncertainty resolved? | The published procedure, inputs, possible results and citation. Keep system-specific mechanics in a rules binding. |
| What happens next? | Effects for each result, witnesses, follow-up events, repeat limits and missed opportunities. |

For an encounter, link the participants and site, how it starts, the goals on each side, available responses, escalation, retreat, rewards and changes on return. Preserve the author's encounter size and any stated scaling rules. Keep a proposed solo adjustment in a separate variation. Tie every change such as removing a participant to its consequences for clues, dialogue, travel and later events.

For example, a hypothetical keeper may let a visitor pass if they present a permit **or** convince the keeper. Record the alternatives separately. Refer the persuasion attempt to the selected rules binding. If that binding is unavailable, the permit can still work. An agent can describe the keeper’s response after the outcome is known.

Preserve the difference between an unmet condition and missing evidence. If an unresolved rule could change the result, log a blocker for that transition and defer adjudication. Never treat missing guidance as automatic success or invent a difficulty.

**Check.** Showing the token to Tess at the pier before tick 3 (`event.show`) grants the presenting player the pattern. Simply taking the token does not. For `event.ring`, check the actor's presence in the loft, the waiting ferry, the deadline and the actual pattern. A correct manual attempt succeeds even without prior disclosure. For the hypothetical permit scene, test passage by permit, successful persuasion, and neither. Deny the third case.

## 4.3 Timelines

Name each clock's unit, origin, advancement trigger and scope. Translate phrases such as “before dawn” and “through dawn” into exclusive and inclusive boundaries. Track recurrence, cancellation, expiry and offscreen activity. Specify which effects happen first when actions and deadlines coincide. Flag an outcome-changing tie if the text supplies no ordering.

For variable setup, preserve each draw's eligible pool, weights, replacement rules, dependencies and any fixed alternatives. Save the actual results once per playthrough, with their evidence and resulting assignments. Check that each assignment points to an existing entity or location. Resume from the recorded draw.

**Check.** The ferry clock advances explicitly. Resolve `event.divert` at tick 3 before a request at that tick. Jumping from tick 2 to 4 still diverts a waiting ferry exactly once. The disabled variant cannot silently extend the deadline. For a hypothetical two-card draw without replacement, reject duplicate cards and verify that loading a save preserves the original order.

## 4.4 Consequences

Store changes as one committed occurrence. Include playthrough ID, campaign revision, sequence, request ID, event ID, actor, clock, inputs, resolved choices or rolls, and changes to locations, possession, relationships, objectives and knowledge as applicable. A rejected attempt can be recorded for diagnosis without applying any unsupported change.

On retry, look up the request ID within the same playthrough. Verify the actor and inputs before returning the original result to that actor. A mismatch is a conflict. Reveal nothing and leave the state unchanged. For a fresh request, test the current conditions and the event's repeat limit. Distinguish a one-time world event from a once-per-actor reward. Apply linked changes together, then evaluate newly eligible events. Stop a chain that repeats the same event and unchanged state. Flag it for review.

Rebuild from the starting state or a revision-matched snapshot and subsequent committed entries in sequence. Retain the original package if a replacement breaks an ID until a migration maps or retires it explicitly.

**Check.** A successful signal changes a waiting ferry to arrived once. A retry, a new ring and a later deadline must yield no second arrival or diversion. In a hypothetical trade, interrupt the transfer and reload. Exactly one actor must hold the unique item.

## 4.5 Knowledge and secrets

Give each independently disclosable claim a `fact` record. Record its truth or uncertainty, initial knowers, mistaken beliefs, evidence, reveal conditions and authorized recipients. Track each actor's discoveries, sources and corrections separately. Seeing an event, knowing why it happened and being willing to explain it are different permissions.

For an NPC turn, supply only that actor's perceptions, beliefs, memories and permitted disclosures. For a player turn, build an allowlist from observed changes and learned facts. Project approved wording, visible geometry and available actions. Inspect the journal, labels, tooltips, dialogue suggestions, map layers, media names and identifiers. Keep hidden triggers and source text out of every player-facing payload.

**Check.** Tess knows the signal initially. After a valid exchange, the presenter knows it and a second player still does not. Both can climb. Offer “use the learned signal” only to the informed player while allowing either to choose a rhythm manually. A hypothetical listener who hears a false rumor learns the rumor with its attribution. The listener gains no automatic correction from the GM's records.

**Branch integration check.** From a fresh state, trace token pickup, disclosure, ladder travel and a timely signal. Replay with a missed deadline, then repeat both from saves. Hand the ordered actions, changed fields, actor-specific views and final outcomes to [review](05-review.md). Pass when each result follows enabled evidence, replay agrees with uninterrupted play, and neither route leaks an undisclosed fact. Route any failure to the earliest incorrect record and rerun affected paths.
