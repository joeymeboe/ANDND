# Tarocchi pack · 0.44

The card reducer owns a single adventurer’s deck. The paired host owns the character, time, targets, spell effects, trigger eligibility and action economy. Its input is a normalized, authorized command. Never accept raw reducer commands or seeds from a remote player. Use the usual decision and replay checks.

## Interface for integration

The classic script [game/tarocchi-deck44.js](../../game/tarocchi-deck44.js) exports `TarocchiDeck44`. Use independent saved states per actor. Supply a trusted profile `p={level,subclass,mod}` with a numerical casting modifier and a lowercase game ID from level 3 onward. Pass `charisma` for the actual Charisma modifier when using Intelligence. Optional `owner` enforces a matching actor.

- `create(seed,owner='hero')` returns a fresh shuffled pack and an empty hand. Use a stable campaign seed. The same seed and seat replay the same choices.
- `validate(state,p)` checks structure, ownership when supplied, resources, held powers and all card locations. Full command replay establishes provenance.
- `view(state,p)` returns independent hand, pile, discard, latest and choice arrays of card IDs, remaining and discarded counts, handSize, force and ace uses left, stack and equivocation availability, blackjack seconds and any kitty card. Do not send the state or RNG in projections.
- `available(state)` lists searchable card IDs in numeric order. Only expose for Force a Card and Ace in the Hole. `label(id)` names a card. `slot(id,level)` reports its highest unlocked rank. IDs run from 0 to 51 in ascending rank, diamonds, hearts, clubs, spades, then jokers 52 and 53.
- `step(state,p,command)` returns `{state,cost,effect}` without mutating input. Rejected choices throw. Use the same call for previews and commit the returned state only with a successful host decision. No card is consumed on cancellation or rejected targeting.

| Command kind | Other fields | Host contract |
|---|---|---|
| draw | Optional count | Bonus. Fill to limit by default. Draw two jokers if the deck and hand are empty. |
| force | card | Action. Choose a remaining card with room in hand. |
| discard | card | Free. Discard a held card without triggering its magic. |
| cast | card, slot, optional time | Pass the spell’s **base** slot or 0 for a cantrip. The result supplies slot after upcasting, cantripLevel for damage scaling and exhaustion to apply. Check known spells, targets, timing and payment first. Optional `ace:true` searches the deck as an action for an action or bonus spell. |
| misdirect | skill | Bonus. A legal Deception or Sleight of Hand check only. The creator owns skill and gaming set expertise. |
| equivocate | card | Free. Select a just-drawn card in latest. The choice pauses card actions until resolved. |
| choose | card | Free. Keep one of the two offered cards. The other goes back at a random position. |
| short | Optional cards array | End a short rest. Return the Poker Pile and optionally recover a single eligible rank from discard. |
| long | Optional ranks array | End a long rest. Euchre may exclude chosen ranks 2–8. Apply effect.tempHp by normal temporary HP rules. |
| hit | turn, source, optional high | Trigger once per attacking creature per turn after a confirmed hit. High selects an ace as 11. |
| blackjack | — | Spend an active Blackjack before rolling. Use effect.nat and effect.bonus. |
| tick | seconds | Advance the duration by actual elapsed time. This preserves a draw awaiting Equivocation. |
| close | — | End the immediate draw window. A pending comparison keeps the first card and returns the alternative. |
| luck | — | Spend Equivocation on a separately authorized game or magic item result. Host supplies and resolves the additional result. |
| day | — | Reset Stack when the host explicitly opens a new day. A full long rest also resets it. |
| destroy, replace | — | Only use for authorized pack damage or repair. Debit the returned gold and seconds together. A repaired pack still needs a long rest. |
| transfer | holder | Host confirms physical reach before moving a stored kitty card. |
| activate | holder | Action. Use the current kitty card with its stored caster stats and the holder’s location, targeting and concentration. |

For Spades, pass `kitty:true,spell,holder` with cast. The host must withhold the spell until activation. For Poker, pass a legal `poker` ID listed by `winning(hand)` with cast. The host applies the corresponding rider only after all spell and trigger checks. The game data and paid decisions remain separate from the original PDF.

| Poker ID | Additional cast fields | Host application |
|---|---|---|
| two-pair | second and secondSlot, both action spells | Two separate spell effects, the second in effect.second, one payment. |
| three-of-a-kind | reaction true after an eligible damage trigger | Spend the reaction for an action or bonus spell. |
| straight | — | Apply firstSaveDisadvantage per target. |
| flush | mode haste or slow | Apply untilNextTurn only to chosen spell targets through the end of the next turn. |
| full-house | concentration true | Skip damage-induced concentration checks only. |
| four-of-a-kind | singleTarget true for eligible non-self spells | Up to extraTargets additional distinct legal targets. |
| straight-flush | — | Maximize nonattack spell dice. Still roll attacks. |

## Interpretation and boundaries

- The 52 ordinary cards are conserved across all locations including the pending comparison. The two jokers exist only while held and vanish on play or discard. They cannot be stored as physical kitty cards. A joker counts as wild for Mau and does not change the last physical rank or suit.
- A Blackjack ace defaults to 11 only when that would make 21. Callers can explicitly choose with `high`. A single Blackjack replaces one d20. The same enemy generating repeated hits on one turn grants one card. The room reader uses this default and offers the replacement on the next attack. The reducer itself supports other d20s.
- The actor’s maximum slot gates face cards. A locked card can fund a cantrip. The hand reaches six at level 7 and seven at 13, and ace ranks unlock through level 17. Future subclass features still need their own mechanics. This reducer grants no levels.
- The variant casting modifier changes spell statistics. Force uses actual Charisma when supplied. Stack resets at long rest unless a host also passes a day transition. The replacement quote scales both hours and gold by maximum spell rank. These are implementation choices for timing and ambiguous cases.

## Room encounter handoff

The [room reducer](../../campaign/dm-house-battle43.cjs) acts only for the current authorized participant. Every expanded command is compared with the current offer before payment. Search uses reversible rank and suit menus. Room casts consume a specific eligible card for Ray of Frost, Magic Missile and the Shield reaction. Aiming, navigating backward and refusing reactions preserve payment. Taking an attack with an already stored kitty uses the holder’s target and the caster’s original attack or slot. The regular 2014 spell slots stay separate.

The same room reader handles Hit Me, an attack Blackjack, Euchre temporary HP, Mau cost and damage scaling, and Spades storage or activation for its two attack spells. Two Pair selects an action spell from each pair. Four of a Kind uses Ray of Frost against up to four distinct existing opponents. Straight Flush maximizes damage. The four other hands require a different authorized timing, ongoing effect, concentration or save path. No new room spell or target permission follows from the pure reducer.

Mastermind Help uses a measured reciprocal step to a printed opponent position, an active companion present in the same encounter, and existing sight checks. It ends after one attack or at the helper’s next turn. No assumption of longer-range hearing, creature coordinates on pursuit, or recorded speech. Uncanny Dodge consumes one visible-hit reaction. Pugilist room hooks cover Fisticuffs, Brace Up, One-Two, persona payment, Bloodied but Unbowed, Bloodhound initiative, Dread Hand activation and damage reroll, Dig Deep, Extra Attack and Haymaker. No invented companion position, movement, shove, pin or grapple permissions. Board and exploration consumers have separate authority.

## Status

- `node tests/tarocchi-deck44.cjs` passed 174 replayed public commands and 56 refusals. Checked all five games, seven poker outcomes, owner and input guards, JSON restoration, 20 rank boundaries and recovery.
- `node tests/room-classes44.cjs` passed 83 replayed public decisions and 17 refusals. Each decision also passed the independent session effect ledger append and restore check. The multi-attack check caught the need for a distinct event cause on each hit. The only measured-edge comparison uses a synthetic two-cell fixture. No claim of private coverage, release or device acceptance.
