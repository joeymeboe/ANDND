# Author a 3D adventurer

Use this kit to add cosmetic items and outfits or generate art for equipment that already exists in the game. A model is one reusable 3D part. A figure combines models into a selectable outfit. Cosmetics change the adventurer's appearance. The character sheet determines which equipment the adventurer wears. Art never grants an item or changes a rule.

## Generate equipment from the catalog

1. Use the real item type in [creator-gear.js](../../game/creator-gear.js). The desktop [catalog reader](catalog.cjs) takes the game's definitions from that file. It checks the definition boundary and runs the trusted, local definitions in a fresh context. It accepts no external source scripts. A changed catalog export needs review if the reader can no longer identify it.
2. Check the visual family. An attack gets a main-hand mesh, a shield gets an off-hand mesh and armor gets a body mesh. Weapon families come from type, ammunition, damage and reach. The [recipes](equipment.cjs) use properties such as handedness, armor category and reach to shape the piece. Carried supplies without one of these three roles go into `excluded`. This includes ordinary inventory that has no equipped visual. Registration of a special weapon such as a net says nothing about action availability.
3. For a visual exception, add a record keyed by the actual item type in [gear-art.json](gear-art.json). For example, `"rapier":{"length":0.92,"accent":"#f9cf69"}` overrides the blade size and trim. Optional fields are `family`, `base`, `accent` and `length`. Colors use opaque #rrggbb. Use a family recognized in [catalog.cjs](catalog.cjs). Length controls the tip height for ordinary blades, the half span for bows and the shaft top for adjustable spears and polearms. Fixed profiles reject a length. For an entirely new family, extend classification and the shared solid recipe together, and add a representative check.
4. Run `node tools/character-assets/build.cjs`. Review `unmapped` before accepting the result. A row without a recognized family has an explicit reason and no mesh. Invalid overrides, duplicate identities, conflicting slots, broken geometry and oversized shapes stop the build before replacement. Keep [hero-assets.js](../../game/hero-assets.js) with the source change. The generated registry is the only part the mobile game loads.
5. Run `node tests/character-equipment-v2.cjs` for independent catalog counts, reversed-order regeneration, real renderer ranges, legacy shape fingerprints, fit, slot conflicts and failure examples. It rejects a missing physical item. Use `node tools/character-assets/build.cjs --check` for just the stale-file check. Inspect worn gear in the actual editor and map at phone widths before release.

The registry exposes frozen `HeroAssets.gear[type]` records with label, default slot, kind and family. Weapons also have twoHanded and light flags. Each equipment range in `HeroStyles.build().styles` starts with `#`. The renderer can reuse a weapon at either grip or in the stowed pose. The grip origin is [0, 0, 0]. Shield faces project forward along −Y. Armor uses the original rest coordinates. A cosmetic range starts with `@`. Its ID has a label in `HeroAssets.items`, a socket in `HeroAssets.itemSlots` and a preview angle in `HeroAssets.yaw`.

## Build one asset

1. Add a UTF-8 JSON file in `tools/character-assets/library/`. Start from [Wayfarer](library/wayfarer.json) or the example below. Existing parts may be referenced across files.
2. From the project root, run `node tools/character-assets/build.cjs`. Read the asset list, point counts, triangle counts and total bytes. Save the generated `game/hero-assets.js` alongside the library change. The game's fixed build embeds this registry before the appearance reader. It has no runtime loader or server.
3. Run `node tests/character-assets.cjs` for validation, determinism, fallback on rejected changes and the data-only addition test. Run `node tools/character-assets/build.cjs --check` to refuse stale output in isolation. With the integrated client and the normal assembly gate available, `node tests/character-assets-runtime.cjs` checks the page, registry, draw calls and local preferences together.
4. Inspect the result in Appearance at 320 and 390 pixels. Rotate it, preview walking, try each build, wear it with a second style, apply, reopen and cancel a change. Check the actor and portrait in the room and combat. Review visual quality and preserve old IDs before publishing.

This small example adds an accessory from a shared clasp. It is an authoring exercise. Keep scratch examples out of the approved library.

```json
{
  "v": 1,
  "rig": "mini-1",
  "items": [
    {
      "id": "traveler-pin",
      "label": "Traveler Pin",
      "parts": [
        {"model":"journey-clasp","socket":"chest","offset":[0,0.075,0.013]}
      ]
    }
  ]
}
```

## Find the affected editor checks

Compare the current library with a saved directory of earlier source JSON files, or supply one or more model IDs directly. Run either command at the project root.

```sh
node tools/character-assets/impact.cjs --before /path/to/previous/library
node tools/character-assets/impact.cjs --model journey-clasp --model hide-strap
```

Both modes validate the library and follow references across files. In comparison mode, edits to figures and items themselves also count, including labels and placement. The JSON report includes each affected ID, file, reason and the matching model IDs. Rebuild the library before running the listed `checks` commands. The tool only prints commands. Run `node tests/character-assets-impact.cjs` for the disposable cross-file regression.

File moves and key reordering alone require no new views. Stable IDs retain their identity after a label change. An ID change is always a removal and an addition. A unique exact definition match except for the ID also appears in `possibleRenames` as a hint. Review removals for existing saved appearances. The tool never remaps a save or suggests capturing a missing ID.

## Capture the editor at phone widths

Run the following command at the project root after rebuilding the library. This developer tool needs Node, Playwright with its clock API, and Chromium. Use the Chromium supplied by Playwright or set the CHROME environment variable to a local executable. The check runs offline.

```sh
node tools/character-assets/check.cjs --figure wayfarer --item sun-satchel
```

Supply either flag or both. Pass a figure or cosmetic ID from the build summary. An item alone uses the editor's Auto outfit. The tool selects the socket from the registry and verifies the saved choice after Apply. Use `--item trail-pack` for a back piece or `--item wayfinder-belt` for a waist piece. A figure alone wears no accessory. Existing built-in outfit IDs work too. Optionally add `--out DIRECTORY` for a new directory. By default the command creates a temporary one and prints its location. Check equipment through a game character who actually has it equipped.

Inspect all six PNGs. At 320 × 640 and 390 × 844, the check captures the front, back and an angled walking pose. The walking angle follows the item's preview side. The accompanying `report.json` records the library and fixture hashes, triangle counts, gait, angle and number of pixels changed by each selected part's draw. A chest item can correctly have zero changed pixels from the back. A part that changes no pixels across all three views at either width fails the check.

The command loads the public screen shell, unmodified Appearance editor and real WebGL actor with a synthetic in-memory opener. It verifies the selected IDs on Apply. Unknown IDs and outdated generated data fail before launching Chromium. Inspect for clipping, legibility and visual quality. Continue checking saved choices, portraits, room movement and combat separately in the game.

## Source contract

- An object has `v: 1`, `rig: "mini-1"` and at least one nonempty list among `models`, `figures`, `items`. Each entry has a stable ID. Start with a lowercase ASCII letter and use lowercase letters, digits and single joining hyphens. Keep it within 48 characters. IDs must be unique across all three lists and the built-in choices. Preserve IDs across renames. Save restoration uses IDs even when labels or file order change.
- A model has an ID and a nonempty list of `shapes`. A figure or item has an ID, display label and nonempty list of `parts`. Labels start with an ASCII letter, use letters or digits with spaces or hyphens between words, and fit within 36 characters. Keep labels unique within each list. A figure also has a `cloth` base color for the actor. The optional item field `view` selects front, back, left or right as the first preview. By default the first part's back socket shows the back and all others face forward.
- Use the item's optional `slot` to identify chest, waist or back. All parts must use that socket or the shared torso. Omitted slots default to the first part's socket, with torso mapped to chest. Two accessories in the same slot are alternatives. For instance, the Sun Satchel or Star Brooch can share a look with both the Wayfinder Belt and Trail Pack. See [ornaments.json](library/ornaments.json) for shared clasps, a rolled blanket and straps. Keep cosmetic and equipment IDs distinct.
- A part names a model and a socket. Optional `mirror: true` reflects local X and corrects winding. `yaw` turns it in degrees around +Z. Positive `scale` is uniform. `offset` is a final XYZ translation relative to the socket. Defaults are no reflection, zero yaw, unit scale and zero offset.
- Each shape has an opaque `color` in hex #rrggbb. Use `fabric: true` for cloth that accepts dye. Metals, trim and leather retain their own color by default. For smooth color bands use separate adjoining shapes. Avoid coplanar faces.
- For a procedural shape, give `sides` and `loft`. Each ring is [height, X radius, Y radius] or [height, X radius, Y radius, X center, Y center]. Use at least three sides and two rings with increasing heights and positive radii. The program joins rings and caps both ends. The optional `axis` maps the height along up (+Z), front (−Y) or side (+X). Front uses the X and Z radii. Side uses Y and Z.
- For an indexed shape, give `mesh` containing `vertices` as XYZ triples and `triangles` as zero-based index triples. Use one outward-wound closed shell per shape. Share vertices at seams. Multiple solids belong in separate shapes. See the hand-authored jewel in `sun-mark`. Arbitrary skeletons, joint weights, transparent surfaces, imported scenes and executable content have no representation in this schema.

## Binding and fit

Use the hero's original coordinates, with +Z up from the soles, −Y forward and +X to the side. These precede the map's 0.83 / 1.18 scaling. The rig deforms the generated surfaces together with the actor. The compiler quantizes the bind pose to 0.0001 local units, validates transformed faces and fits the complete assembly to the trunk or the existing backpack through intersecting bounding boxes. A contact box is a coarse guard. It cannot establish that surfaces meet correctly during motion or detect all clipping and self-intersections.

| Socket | Origin | Minimum XYZ | Maximum XYZ |
| --- | --- | --- | --- |
| torso | 0, 0, 1.16 | −0.57, −0.43, 0.87 | 0.57, 0.42, 1.38 |
| chest | 0, −0.30, 0.95 | −0.285, −0.535, 0.67 | 0.285, −0.16, 1.32 |
| back | 0, 0.45, 1 | −0.38, 0.17, 0.69 | 0.38, 0.68, 1.35 |
| waist | 0, 0, 0.86 | −0.36, −0.36, 0.63 | 0.36, 0.33, 1.01 |
| main equipment | 0, 0, 0 | −0.35, −0.58, −0.67 | 0.35, 0.34, 1.2 |
| off equipment | 0, 0, 0 | −0.33, −0.26, −0.33 | 0.33, 0.1, 0.33 |
| body equipment | 0, 0, 0 | −0.435, −0.305, 0.65 | 0.435, 0.27, 1.29 |

A single assembly cannot exceed the base actor's 9,632 triangles. Aim well below that. The first figure and accessory use 392 and 340. Each triangle adds three 16-byte vertices to the shared opaque buffer. The compiler sorts by ID and stores identical position lists and index lists once across the entire library. The geometry counts describe that storage. Each chosen figure or item keeps its own draw range. Keep an eye on total bytes as the library grows.

## Verification and recovery

Bad fields, duplicate keys, unknown IDs, missing models, conflicting labels, unused models, malformed mesh topology, unsafe transforms and detached components halt generation before replacing the last valid file. Correct the source and rebuild. The generated registry exposes frozen styles, item names and preview angles plus an installation callback. Only this output enters the page.

The local appearance reader preserves old style strings, v1 body settings and the v2 single-item format. The v3 preferences hold cosmetic IDs and hidden slots. Equipped gear is composed for display from the character sheet and stays out of the saved look. Keep rollback copies of library data and generated output together. Never reuse an old ID for a different meaning.
