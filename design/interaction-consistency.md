# Interaction consistency

**The player should be able to predict how to get back from how they got there.** If tapping a doorway takes the party inside, tapping the matching doorway takes them outside. Apply the same rule to stairs, ladders and other passages.

## Movement and framing

Tap a square or hex to choose a grid destination. The joystick is available on the free-roaming street only. A stored preference must never activate directional controls on a grid. Keep the board bounds and projection of stationary objects fixed throughout each walk, cancellation and arrival. Preserve the tapped pivot for the next camera gesture. The moving figure and highlighted path show progress. Keep Stop within the existing panel and omit movement announcements.

## When adding an interaction

1. Find a similar action that players already know. Reuse its gesture, name, feedback and confirmation. Give a visible interactive object and its accessible label one command with the same eligibility checks.
2. For ordinary passages, allow a tap from a distance or after walking up manually. Approach the reachable side, finish the walk, then cross once. Place the party beside the corresponding opening. Stepping on a landing alone does not activate it.
3. Check the reverse action. Respect story conditions, one-way travel, locks and actual movement costs. Explain a visible obstruction when the player tries to use it. Do not expose an undiscovered exit or create a target for an absent object.
4. Stop, cancel and Back should have predictable results. Stop a pending walk before applying the interaction. Return to the previous panel and character on Back. Keep transactions explicit. A tap should never also press something on the next screen.

## Adventure checks

The [Ferry](../tests/area-isolation.cjs) pairs a label with each interactive object in the artwork. Tapping either end of the ladder performs the matching trip once. The [square maps](../tests/square-ui.cjs) use a matching pair of openings, a distinct place for each active traveler and a cancelable approach. Preserve ground targets when offsetting name labels in [dense 3D scenes](../tests/square-handoff-ui.cjs).

[Typed actions and suggestions](../tests/dm-tactics.cjs) must reach the same rules, costs and outcomes as the visible action. A question cannot spend a turn. Preserve the selected actor and the exact draft through Back, rotation and reopen. [Interrupted confirmations](../tests/dm-tactics-storage.cjs) must resume or cancel without applying a second charge.

## Bell Lane review

| Interaction | What to verify |
| --- | --- |
| Bakery doorway | Tap the door or the destination marker from either side. Check an open door, a closed door and a save made through the older Explore menu. Both entry methods return to the front steps. |
| Stairs | Tap the wooden treads from either floor. Tap a floor square to walk to the landing, then use the same target. Both party members arrive on distinct cells. |
| Counter, shutters and chest | The object and label trigger the same inspection, open or close action. Opening the chest takes nothing. The same discovery is recorded once. |
| Cart and Mara | The visible cart and merchant open Trade. No target remains after departure. Talking to Mara offers the same eligible tally actions as Explore. Cancelling a handover keeps the tally. |
| Bags and navigation | Open Bags from a companion’s sheet. Check the selected member, quantities and recipient. From Bags, open Trade. Back returns to Bags. From Explore, Back through nested choices one level at a time. |
| Party on the street | Tap a companion or their name to open their sheet. A companion who waits stays at the bakery while you walk away. After rejoining, they follow again. Check both directions after a reload. An absent companion has no street marker or touch target. |
| Combat approach | Highlight the onward exit only when travel is legal. Keep the existing turn and confirmation rules in combat. |

**Verification** — Exercise portrait and landscape, including a rotated camera. Tap the model itself, its label and an adjacent walkable cell separately. Drag across the target. Stop and reload during the approach, resume after arrival and compare costs, witnesses and object state. [Touch tests](../tests/transitions-ui.cjs), [full journeys](../tests/explore-ui.cjs), [Mara’s dialogue](../tests/mara-delivery.cjs) and [upgrade checks](../tests/android-transitions.cjs) cover the current examples.

**Party visibility** — Show the people who are present at the saved location. Use their class models across scenes. Keep companions clear of the leader, door and other characters on arrival. Move the name label to a free spot or hide it if space is tight. Keep the model and the companion tab on Sheet usable. Test [waiting and movement](../tests/street-party.cjs), [touches](../tests/street-party-ui.cjs) and [earlier saves](../tests/android-follow.cjs).
