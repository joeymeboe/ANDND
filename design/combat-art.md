# The bridge encounter · Phone render study

[Open the offline viewer](../Combat-Review.html) · [Side by side](../renders/combat/compare.png) · [Shared cast preview](../renders/combat/04-preview.png)

Which control helps you find a spell without losing track of the wolf? These are static screens. Select a tab or swipe in the viewer to switch views. Tap an individual render to zoom.

| Layout | What it favors | What to check |
| --- | --- | --- |
| [Radial wheel](../renders/combat/01-wheel.png) | Large sectors, fixed directions, close in the center | Can you still tell where your character is? |
| [Action bar](../renders/combat/02-bar.png) | All four shortcuts in one row with both characters in view | Do you recognize which spell moves you? |
| [Slide-up list](../renders/combat/03-sheet.png) | Read each effect and its action cost before choosing | How much of the battlefield do you need while deciding? |

## Shared turn

Elara is a level 3 wizard facing a wolf on an original village bridge. The four spells are shortcuts. **All spells** leads to the full set. This pass puts spells on the main bar and ordinary attacks under **Actions**. **End turn** is separate. The fourth view assumes the player has picked Fire Bolt and selected the wolf. Only **Cast Fire Bolt** would spend the action.

The example follows the [2014 wizard table](https://www.dndbeyond.com/sources/dnd/basic-rules-2014/classes), [spell descriptions](https://www.dndbeyond.com/sources/dnd/basic-rules-2014/spells) and [casting rules](https://www.dndbeyond.com/sources/dnd/basic-rules-2014/spellcasting). Magic Missile shows its base level. Misty Step needs a bonus action and an available second-level slot. The list summarizes effects. A full preview would also show conditions, valid targets, and remaining slots where applicable.

## Rebuild

From the project root run `bash design/combat-renders.sh` with the same Node, sharp and font setup as `design/draw.sh`. This writes the four PNGs at 1236 × 2676, the comparison sheets and the standalone offline viewer. Pass `--draft` for small proof images under `draft/minis` only.

The built-in image generation tool produced the three source illustrations. The project renderer draws the HUD and typography. Here are the final art prompts.

### [Battlefield](../views/combat/bridge.png)

```text
Use case: stylized-concept
Create one exceptionally polished, immersive original fantasy RPG BATTLEFIELD environment game art plate, a portrait 2:3 image, edge to edge art. No interface or captions. It will be behind mobile game UI. 
Composition: An elevated, slightly isometric tactical view, looking DOWN from quite high up onto a moonlit cobblestone bridge leading into an old gothic village. NO horizon. TWO subjects in a stand-off, diagonally across a broad open cobbled central space; frame full bodies and visible ground contact for each. At x=32%, y=56% of picture is a single female adult spellcaster with long silver-white hair loosely bound, billowing rich teal hoodless cloak with bright gold embroidery and leather boots. Three-quarter view from behind looking toward the upper right; casting hand raised with a small luminous cyan magical light and wisps of sparks. She takes up about 21% of the image height. At x=66%, y=30% a single large menacing charcoal grey wolf with a silver mane and red ember eyes, looking down-left toward the mage in a bristling stance. Wolf takes up about 24% image width. A few meters of EMPTY street separating them. Nothing else in the center. No other people, no other animals. The far top goes into atmospheric blue mist. Lower quarter is quiet dark cobblestone ground, fading into shadow, with a few scattered autumn leaves. Keep generous room around characters, both must be silhouetted clearly against the illuminated road and feel in scale.
Art direction: exquisite hand-painted dark fairy tale, premium stylized 3D RPG environment with thick painterly shapes, atmospheric perspective, crisp focal points, expressive gesture, subtle brush texture, clear materials. Cold slate indigo and blue moonlight, contrasting pools of honey amber from two antique iron street lanterns along the outer edges reflecting in wet paving. Stone parapets on both sides with vines, fine ironwork railings, hints of crooked timber houses glowing warmly and distant misty rooftops at the margins. Dramatic rim light on the characters. Clearly readable when small. Mysterious, romantic, vivid, rich. No text whatsoever, no letters, no logos, no UI, no rings or circles, no symbols, no borders, no grid, no progress bars, no HUD. A finished game art background only.
```

### [Spell sheet](../views/combat/spells.png)

```text
Use case: stylized-concept
Make a square, edge-to-edge 2 by 2 sprite sheet of exactly four sumptuous, high-end hand-painted fantasy roleplaying video game ability icon illustrations for an original game. No lettering. The four equal square tiles meet cleanly at the exact center without any gutters or borders. Each is a standalone masterfully simplified, vividly luminous symbol on its own very dark painterly colored background. Art goes to the edges. Single centered massive bold silhouette per tile, easily distinguishable at 36px. Dynamic sweeping painterly strokes, saturated jewel colors, bright hot cores, deep darks, high contrast, AAA fantasy spellbook art. Distinct palettes.
TOP LEFT: a brilliant blazing yellow-orange fireball with a sweeping twisting flame tail, arcing up toward the right, on deep crimson-black. 
TOP RIGHT: one bright ice-blue many-faceted, sharp icicle streaking diagonally toward the upper right with a spray of frost crystals, on dark marine blue.
BOTTOM LEFT: three distinct glowing lavender magic comets with elegant parallel curved pink-purple sparkling trails flying together, on deep violet.
BOTTOM RIGHT: a mysterious teal robed hooded figure walking through a curling cloud of illuminated pale mint-green mist, dissolving into swirling smoke wisps, on dark emerald green.
Exact even 2x2 grid. No titles, no numbers, no frames or circles, no UI, no logos or watermark, no lettering, no parchment, no spaces between squares.
```

### [Character portrait](../views/combat/elara.png)

The battlefield was the portrait reference.

```text
Create one new square in-game character portrait illustration for the player character from this reference, for use as a tiny round status portrait. Use the reference only for the design of her hair, clothes, and the painterly art style. Show a close-up, centered, three-quarter view from the front of the same original adult female human wizard. Her gaze is fixed intently to our right. Striking, self-assured, realistic bone structure, warm olive complexion, dark brows, bright grey eyes, long silver-white hair half tied back with gold, a few loose strands blown to the left, teal cloak with raised embroidered gold collar. Warm gold rim light and crisp cold moon highlights, painterly high contrast dark fantasy RPG illustration, a very deep navy teal atmospheric background. Fill the square with her face and hair, visible collar, frame her face in center to read well at small thumbnail scale. Single character only. No typography, no border, no rings, no UI, no symbols.
```
