# Character builder for the next phone playtest

December 14, 2026 · [Roadmap](../../ROADMAP.md#high-priority) · [Character work](01.md) · [World and models](27.md) · [Phone renders](../../renders/compact-builder/README.md)

**Decision.** Prioritize complete starting characters. Keep the current ANDND midnight blue, gold headings and buttons, teal selections and readable text. The [current assignments](death-house/creator.md) cover the nonvisual starting decisions for both actors. Portrait and model choices in the mockups are deferred for this batch. Defer the full-body preview, custom faces, body shapes, hairstyles, outfit design and bespoke art. Leave those controls out of the creation path until they work. No appearance step is required.

**Starting point.** The [current editor](../../game/creator-ui.js) already supports dropdowns, skill choices and editable companions. The [rules](../../game/characters.js) currently limit new campaign starts to Human Fighter, Rogue or Wizard at level 1, with one Wizard per party. Seven background skill pairs and four ability methods work. Fixed kits and the opening spell list still limit the choices. The [earlier acceptance results](../../evidence/production/01/campaign41.md) do not cover the expanded scope. This document and its mockups record requested work.

## Immediate checklist

- [ ] **Build.** Offer the same compact editor for the lead and companion. Set name, race, eligible subrace or variant, class, background, languages, and any starting subclass or class feature choice. Allow personality, ideals, bonds, flaws and alignment without making cosmetic decisions mandatory. Track all twelve 2014 core classes and the core races individually. Distinguish choices that are enabled from ones awaiting their mechanics. Preserve unrelated choices when changing a field.
- [ ] **Scores.** Support standard array, point buy, rolled and manual entry. Show base, racial adjustment, total and modifier together. Preserve dice when revisiting. Recalculate dependent fields immediately and flag invalidated choices.
- [ ] **Skills and spells.** Separate granted and selected skills, tools and languages. Resolve duplicates, Expertise and any other level 1 choices. Show counts and only the applicable spellcasting steps. Distinguish cantrips, learned spells, preparation and slots. Track independent spellcasters before lifting the one-Wizard restriction.
- [ ] **Gear.** Support each legal class choice, equipment from the background, any applicable starting funds alternative, tool replacements, packs and currency. Show what is included once. Recompute armor class, speed, carrying load and available actions after edits.
- [ ] **Review.** Show remaining decisions and link back to the exact field. Confirm HP, armor class, speed, initiative, saves, attack and spell summaries, skills, equipment and party identity. Reopen each build after a decision and after interruption. Preserve older parties and bookmarks.

## Deferred visual options

- [ ] **Local thumbnail.** Tap the portrait or its label to choose an image through Android Photos or Files. Preview the square crop, replace or remove it. Cancel or a failed decode keeps the previous image. Downsize the image on the phone and persist only the thumbnail, keyed to the play and stable actor identity. Use initials when absent. Test separate images for both members, a cold restart, two same-name characters in different saves and a missing file. Keep photos, file paths and image metadata out of the desktop rules draft, pairing folder, logs and provider traffic.
- [ ] **Eight models.** Connect the mapping below to both exploration and combat. Confirm each appearance at normal phone zoom, after a party switch and after reopening an older save. Distinguish two actors who share a model with their name, portrait and selection marker. Model choice must not affect mechanics, equipment, movement, size or collision.

## Eight models

These are proposed visual defaults. Use the chosen class automatically. Players can override the default with any of the eight models. Keep the phone picture independent of that choice.

| Generic model | 2014 core default | Readable silhouette |
| --- | --- | --- |
| Rogue | Rogue | Short cloak, light leathers |
| Warrior | Fighter, Paladin | Broad armored shoulders |
| Cleric | Cleric | Vestments and prominent holy symbol |
| Wizard | Wizard, Sorcerer, Warlock | Long robes and a high collar |
| Ranger | Ranger, Druid | Traveling cloak and natural materials |
| Barbarian | Barbarian | Heavy build and fur mantle |
| Monk | Monk | Wrapped forearms and a sash |
| Bard | Bard | Lute slung across the back and a colorful sash |

A devotional Paladin could use Cleric. These are art choices only. They confer no abilities. Future custom classes can use the same eight choices. Preserve the separate historical class trials.

## Ownership and evidence

Integration owns the class and race coverage matrix, validation, shared rules, Android picker bridge and save compatibility. World owns phone layout, portrait presentation, the eight model assets and their visual checks. Use [the current split](death-house/README.md#assignments) for this batch. The editor owner also supplies the separate class choice catalog. Campaign remains paused. No live provider call is needed to work on these items. Verify the editor on narrow and large-text screens using disposable parties. Keep checks for the previous release separate.

## Design references

The [Pathbuilder 2e mobile screenshots](https://play.google.com/store/apps/details?id=com.redrazors.pathbuilder2e) informed the tabbed layout and counts for remaining choices. [Fifth Edition Character Sheet](https://play.google.com/store/apps/details?id=com.wgkammerer.testgui.basiccharactersheet.app) shows compact character selections and derived values. ANDND retains its own [theme](../../game/area.css) and [form controls](../../game/creator.css).

Use the 2014 rules for [character creation](https://www.dndbeyond.com/sources/dnd/basic-rules-2014/step-by-step-characters), [classes](https://www.dndbeyond.com/sources/dnd/basic-rules-2014/classes) and [backgrounds](https://www.dndbeyond.com/sources/dnd/basic-rules-2014/personality-and-background). The [generic miniatures discussion](https://www.reddit.com/r/DnDminiatures/comments/1izpprk/) illustrates the idea of representing several classes with a small set of silhouettes. The exact assignment above is a proposal for this game.
