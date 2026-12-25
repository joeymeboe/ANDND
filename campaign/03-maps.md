# 3 · The physical world

Start with the reviewed source units and [place registry](02-world.md). By the end, the GM should be able to answer three questions independently. Where can this actor go? What can they perceive? Which distances and travel costs can we justify?

Keep maps and routes in the [shared record format](format.md). Cite the units behind each decision, link endpoints and dependencies through `refs`, and store the following details in `data` as applicable. A campaign can support travel between named places even when exact measurements are unavailable.

## 3.1 Map interpretation

1. Register every atlas sheet, inset, floor, sketch, player handout and virtual tabletop scene. Give each map a stable ID. Record its source locator, version, audience, covered places, legend and parent map. Keep distinct versions aligned by landmarks. Never add a second town because it appears on two sheets.
2. Inspect the original image at readable resolution. Follow the legend, trace labels to their actual targets, and compare each with its keyed description. Log unlabeled features too. Preserve uncertain readings with the image region and competing interpretations. For prose-only areas, index named places and connections directly and leave geometry unknown.
3. Record the native origin, axes, north if stated, level, image dimensions, grid shape and orientation, units, and any crop or rotation. Record the conversion back to source coordinates. Keep a local frame for each inset until registration is verified.
4. Calibrate from a stated scale and check a separate known span, preferably across the other axis. Count intervals. Four 5-foot intervals across 120 pixels give 6 pixels per foot. A labeled 10-foot span should measure 60 pixels. If it measures 45, inspect stretching and perspective before using distances. Set the acceptable measurement error from the source resolution before checking.

**Pass** when every key resolves to a place, a documented non-place feature, or a tracked issue. Hold measured exports where scale checks fail. In [The Last Ferry](example/source.md), `u.plan` supports `map.tower`, A → `place.pier` and B → `place.loft`. The drawing gives no scale.

## 3.2 Spatial relationships

Build routes from confirmed passages, paths and transitions. Record endpoints, direction, mode, actor restrictions, availability conditions, discoverability and evidence. Expand a two-way route into two directed steps for testing. Record sight, sound and containment separately. A visible destination may be inaccessible, and a hidden exit may already be physically open.

Compare the map, room keys, adjacent descriptions and later event text. If prose describes a sealed gate at a drawn opening, model the opening and its initial state separately. If one source explicitly denies the passage, retain both claims, flag the disputed route and withhold it from automatic travel until resolved. A line crossing another path needs evidence of a junction.

**Pass** when every enabled route has resolved endpoints and each direction has been checked in allowed and denied states where applicable. A hypothetical one-way chute permits descent only. Give `route.ladder` a two-way flag and test A → B and B → A. Fog blocks sight in both directions. Seeing the ladder does not reveal the other room.

## 3.3 Terrain and travel

For each route or region, capture surface, elevation change, boundaries, hazards, required movement mode, weather or tide effects, time and encounter triggers. Preserve the native measure, whether days per crossing, hours per segment or distance per hex. Put rule-specific conversions in the chosen rules adapter. Distinguish unknown cost, an explicitly free action and an impassable route.

Test at least one trip in each relevant state. For a hypothetical ford closed at high tide, try dry passage, flooded passage and an alternate route. If the traveler can wait, advance the campaign clock and reevaluate pending events before retrying. A stated half-day crossing can stand even without a distance estimate.

**Pass** when each test returns an allowed, denied or unresolved result with a reason. Block guesses that would decide a deadline. Climbing the ferry ladder consumes no tide tick under the example's explicit clock rule. Its length remains unknown.

## 3.4 Architecture

For each building, link exterior approaches to interior entries. Identify traversable surfaces, solid boundaries, doors, stairs, shafts, sight barriers and elevation order. Pair both landings with floor and place IDs. A label like “up” proves direction but may leave the landing uncertain. Hold that transition if two upper rooms are equally plausible. Pair by destination evidence before relying on aligned coordinates.

For a measured export, preserve the original geometry, then transform verified landmarks into local world units. Record horizontal axes, vertical axis, origin, floor heights and units. For hex play, also record grid origin, orientation and center spacing. Test snapped paths against continuous walls and door openings, especially at corners and stacked floors. Log visual embellishments as generated. Never let them create shortcuts or obstruct confirmed passages.

**Pass** when every mapped entrance and level transition can be traced back to its source key and traversable routes agree before and after conversion. If a snapped step crosses a solid wall, reject that conversion and adjust the grid or collision model. The loft is above the pier. Hand off that ordering and the ladder while withholding measured heights, hex counts and 3D dimensions.

## 3.5 Environmental population

Place occupants, objects, light, cover, sensory cues and encounter zones by referenced ID. Record initial placement, quantity, visibility, activation conditions and movement or removal rules. Use a named area if the source gives no precise position. Resolve random occupants at the prescribed moment and persist the outcome in the play log. Check patrol schedules for impossible overlaps.

**Pass** when every placement resolves, required paths stay clear and a revisit preserves previous changes. A hypothetical wandering merchant listed in two rooms needs a schedule or an unresolved placement issue. On the pier, taking `item.token` transfers one unique object. Returning must leave zero copies on the pier while the traveler holds it.

**Branch review.** Hand the maps, routes, placement references, unresolved issues and permitted export modes to [story processing](04-story.md) and [review](05-review.md). Walk a start-to-goal path and its reverse, test a blocked path, then inspect a player view for leaked labels, hidden routes and map metadata. Use a separately approved view or a text description when the GM map exposes secrets. After a map correction, rerun affected travel, timing, placement and disclosure tests before releasing the revised area.
