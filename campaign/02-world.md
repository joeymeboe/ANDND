# 2 · World knowledge

Start with the whole-adventure index from [source processing](01-sources.md). Build one registry for the campaign. A person mentioned in six chapters needs one identity and six traceable mentions.

First collect mentions from prose, dialogue, tables, captions, room keys and appendices. Keep the original spelling, source unit, local context and candidate identity for each. Resolve identities across the whole book before writing profiles. Preserve the chosen IDs through renames. When identity is uncertain, keep the candidates separate and open an issue describing what evidence would settle it.

Mark each mention with a resolved ID, a pending issue or a reason for exclusion. Use the shared [record format](format.md). The fields below describe what to capture inside a record. Split claims into separate facts when their evidence, basis, audience or conditions differ. Reserve generated details for a clearly labeled layer. Leave missing information unknown.

## 2.1 Characters

Group mentions by distinctive evidence such as an explicit alias, shared history or a cross-reference. Check for simultaneous appearances, inherited titles, disguises and reused stat blocks. A shared name alone cannot establish identity.

For each `npc`, make a profile a GM can use during a conversation.

| Question | Capture |
|---|---|
| Who is present? | Identity, names known to each audience, role, initial location and any conditional appearances. |
| What are they trying to do? | Immediate goal, longer motive, loyalties, fears, limits and likely next action if ignored. |
| How do they respond? | Observable mannerisms, speech cues, what earns cooperation and what changes their attitude. Distinguish authored behavior from proposed improvisation. |
| What can they say? | Facts known, rumors heard, mistaken beliefs, deliberate deceptions, how each was learned and when each can be shared. |

Represent a mistaken belief as a claim about the believer. Keep the underlying truth separate. A witness may know something and refuse to tell it. Give the story pass a reference to the disclosure condition. Let any rules module supply the effect of social abilities.

For unnamed groups, keep a shared template and an occurrence count. When one member makes a promise or becomes recognizable, allocate a persistent playthrough ID, retain the template reference and record only that individual's changes. Count them among the original group. On return, retrieve their own memories. A promise by one of four porters must leave three uninvolved porters.

**Check** — Looking up Reed in the appendix of *The Last Ferry* must reach `npc.tess`. Her impatient finger tapping can inform portrayal. It never grants the player `fact.signal`. At the pier before tide tick 3, showing Tess the token reveals the pattern only to the player who showed it. If a gesture would give away a hidden answer, withhold that detail from automatic narration.

## 2.2 Factions

Create a `faction` for a group that acts collectively. Record public identity, aims, resources, territory, leadership, internal divisions and responses to named events where supported. Give each membership or command link its own direction and evidence. Preserve disagreements between members.

Separate public policy, restricted information and individual knowledge. Trace how news reaches each recipient through witnesses, reports or an explicit shared channel. Hand these conditions to the story pass.

**Check** — Tess belongs to `faction.guild`. Ask what another guild member knows about the signal. Membership supplies no evidence that they know it. If a hypothetical officer defects, end that officer's active membership in the play log. Do not change the entire guild's allegiance.

## 2.3 Locations

Create a `place` for each named or keyed destination, including places known only from a caption or later reference. Index local keys by map, floor and zone. Record the enclosing place, aliases, sensory cues, default occupants, services, hazards and conditional changes. Separate a place's existence from its discoverability.

Hand the [map pass](03-maps.md) a lookup from each scoped key to a stable place ID, along with every textual claim about a connection. Accept corrections from the map pass. Preserve disputed links as issues until reviewed. A region containing a building says nothing about how to enter it.

**Check** — Join A to `place.pier` and B to `place.loft`. Retain the ladder connection and the fog's sight restriction independently. If another floor also uses A, its key must resolve in that floor's scope. An ambiguous bare A must stop the affected route from being approved.

## 2.4 Objects

Distinguish an item type, an individual instance and a counted stack. For each `item`, capture identity, function, quantity or source expression, initial location, custodian, owner if stated, visibility, activation conditions and whether use consumes it. Keep system-specific costs and checks with their rules reference. Leave unresolved random quantities as expressions until the specified roll, then log the result once.

Give movable objects one current custody chain per playthrough. A transfer removes the original placement and adds the destination in one operation. Ownership may survive that move. For a stack, reconcile quantities before and after transfers, creation or use.

**Check** — Taking `item.token` leaves zero on the pier and one with the holder. A second pickup fails. Showing it changes no quantity. In a hypothetical sale of two from a stack of five, the seller keeps three. Reject the transfer if either inventory would disagree.

## 2.5 Relationships

Join entities after their IDs resolve. For each `relation`, identify subject, predicate, target, validity conditions and evidence. Include both endpoints in `refs`. Track whether either party knows of the connection. Derive reverse lookups from the original edge and record a reciprocal claim only with evidence.

**Check** — A lookup of the Lantern Guild's members should find Tess through her membership edge. A hypothetical debt from a keeper to a ferryman does not create a debt in reverse. If two accounts conflict, preserve both claims with their speakers and hold any consequential resolution for review.

**Branch handoff** — Trace one character from a late mention through their profile, affiliations, place, relevant object and disclosure condition. Repeat from the place back to the character. Check that every reference resolves, every source mention has a disposition and every unresolved identity or custody conflict has an issue. Block affected uses where ambiguity changes play or exposes hidden information. Pass stable IDs and conditions to [story processing](04-story.md). When a later pass changes a merge, revisit every dependent reference, profile, trigger and audience view before [review](05-review.md).
