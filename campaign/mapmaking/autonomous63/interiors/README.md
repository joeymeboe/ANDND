# Furnish a registered building from counted notes

Use the ordinary [building annex](../../../interiors74/index.cjs). Supply `inventory` instead of `furnish` or `recipe` on a site or its matching upper level in `interiors.json`. Existing recipes and packs stay unchanged. Keep the source anchor, survey, encounter decisions and entry requirements with the campaign. The following fragment replaces the author’s furniture coordinates for a site that already has one street action.

```json
{
  "inspect": {"name":"Inspect the chest","text":"A blue seal marks the brass latch."},
  "inventory": {
    "host":"desk",
    "notes":"A table. Four chairs around the table. A lamp on the table.\nA desk. Two candles on the desk. A chest. A wardrobe. Two shelves.\nInspect the chest. Keep the aisle clear."
  }
}
```

Use one room per record, plain count statements and one unambiguous floor target for the existing inspection. The author supplies its visible label and result separately. Check these against the target and source. The optional `host` names a unique separate piece carrying an existing street action or upstairs conversation. Omit it if there is no such action. A table or desk can support measured pieces. Use `on` for surface details and `near` or `around` for seats. A clear aisle reserves a full five-foot column from the center of the threshold.

The build runs the [cited note reader](../brief.cjs), the existing model resolver, mounting-surface checks and a deterministic search over measured variants, orientations and free footprints. It checks connected movement, landings and separate interactions through the regular planner. Unsupported mounts, modifiers, structural changes, conflicting counts, missing targets, unsupported actions and failed fits stop the affected build. A search limit signals an unresolved layout. It cannot prove that no arrangement exists.

For diagnosis, call `plan(site, measuredFootprint)` in `campaign/interiors74/index.cjs`. Its optional `report` identifies source lines, instances, models, digest, trial and backtrack counts. Keep the notes in authoring data. Ordinary catalog compilation carries the measured groups and the existing action identifiers into the standard 3D presentation. No new handler or release authority is added.

Run `node tests/map63-interiors.cjs` for placement, stairs, imported actions, holds and a tight refit. Run `node tests/map63-interiors-play.cjs` for the registered synthetic campaign and save journey. With the local 0.170 APK, Playwright and Chromium, `node tests/map63-interiors-phone.cjs` captures actual signed-client views at both widths using only disposable local transport. See the [review record](../../../../evidence/production/map63-interiors/receipt.md).

## Several actions on the same object

An array in `inspect` allows multiple explicitly authored one-time inspections. Keep one inspection sentence per distinct target in `inventory.notes`, regardless of how many choices it carries. Use the unambiguous singular noun as `target`. Each row has a short room-local `key`, a visible `name`, a result in `text`, an optional `cost` in seconds (default 1), and optional `after` keys. All prerequisites must have succeeded. Rows can be written in any order.

```json
{
  "inventory":{"notes":"A chest. A wardrobe. Inspect the chest. Inspect the wardrobe."},
  "inspect":[
    {"key":"marks","target":"chest","name":"Inspect the chest","text":"The lid and lining both bear marks."},
    {"key":"lid","target":"chest","name":"Trace the carving","text":"A crescent.","after":["marks"]},
    {"key":"lining","target":"chest","name":"Study the lining","text":"A pine tree.","after":["marks"]},
    {"key":"crest","target":"wardrobe","name":"Compare the crest","text":"The two marks match.","after":["lid","lining"]}
  ]
}
```

The existing menu groups choices at the same interaction square. Consuming one choice preserves the others. The compiler keeps future choices and results out of static drawing data. Duplicate labels, mismatched targets, circular dependencies, unknown fields, unsupported actions and layouts without clear approaches stop the build. These records describe inspections only. They cannot transfer items, change doors, run scripts, grant new powers or introduce cross-room dependencies. Use the campaign’s own handlers for those effects.

Run the three `tests/map63-actions*.cjs` checks as in the [verification notes](../../../../evidence/production/map63-actions/receipt.md).

## Furnish a measured ground floor

Add an `outline` to a site in the same `interiors.json`. This example gives the previously counted room an L-shaped floor with an off-center entrance. The author supplies the measured cells and door, leaving furniture positions to the planner.

```json
{
  "outline": {
    "rows": [
      "#####......",
      "#####......",
      "#####......",
      "#####......",
      "...........",
      "...........",
      "...........",
      "..........."
    ],
    "door": [7, 7]
  }
}
```

Each dot is one measured five-foot square, including floor under furniture. Each hash excludes a square completely. Use equal-length rows from north to south and count columns from the west starting at zero. Supply the interior door as `[column, row]`. By default it needs the south edge and one clear square directly inside for the companion. The registered street anchor still controls crossing. An explicit size must match the rows. An omitted size uses their dimensions. Omitting the outline keeps the existing rectangular planner.

The search reserves the two landing squares, checks every object and approach, and requires the entire remaining floor to be reachable. A requested straight aisle must extend from the door to the opposite edge. Excluded cells cannot become shortcuts, furniture supports or additional doors. Both outer recesses and interior holes get walls. The entrance rug narrows or shortens when the floor does. A room with disconnected islands, an inconsistent entrance or a measured stair pair needs separate review. The current measured format handles one ground floor.

Run `node tests/map63-outline.cjs` for plans and access, `node tests/map63-outline-art.cjs` for real mesh comparisons, and `node tests/map63-outline-play.cjs` for the shared session. The local `node tests/map63-outline-phone.cjs` rehearsal needs the same 0.170 APK and browser as above and substitutes only the checked geometry module. See [evidence and boundaries](../../../../evidence/production/map63-outline/receipt.md).

### Choose the measured doorway side

To place a door on another outer wall, set `outline.face` to its outward cardinal direction. Use `N` for the first row, `E` for the last column, `S` for the last row and `W` for the first column. Keep the door and any authored positions in the original grid. A missing face still means south. The doorway and next square directly inward must both be floor. A cutout inside the rectangle cannot substitute for a declared exterior opening.

```json
{
  "outline": {
    "face": "W",
    "door": [0, 7],
    "rows": [
      "....####",
      "....####",
      "....####",
      "....####",
      "....####",
      "........",
      "........",
      "........",
      "........",
      "........",
      "........"
    ]
  }
}
```

Here the aisle runs east from the door. The automatic layout is fitted in a temporary frame aligned with that aisle. All objects, model faces and action squares are returned to their measured addresses before play. The scanner never guesses the direction. Run `node tests/map63-orientation.cjs` for all four directions or `node tests/map63-orientation-play.cjs` for the west journey. The [orientation evidence](../../../../evidence/production/map63-orientation/receipt.md) records the client check.
