# Mystic Expansion · desktop source preview through level 5

Run `node campaign/character-build/mystic/expansion/test.cjs` from the project root. This offline check passed with both source families available. The normalized expansion input has SHA-256 `08d1e22c85106853b6cebd510b88863da055028054d2f801d644078bfe3bcdb8`. The digest covers the source locator and ordered definitions in [index.cjs](index.cjs). It does not certify a complete remote document.

## Source boundary

The six Orders and 31 discipline headings in Xhevo’s [expansion article](https://www.nexusmods.com/baldursgate3/articles/390) match the indexed detail sections. The direct page was inaccessible as a single document. Section searches recovered the option headings, costs, focus text and auxiliary tables. The [author’s changelog](https://www.nexusmods.com/baldursgate3/articles/1925) supplies explicit corrections through 1.7.0.19. Neither the article overview nor the reviewed changelog identified a new standalone talent. General learning, character progression and discipline spending use the [2017 Mystic](https://media.wizards.com/2017/dnd/downloads/UAMystic3.pdf#page=3). No mod code, assets or source text are bundled.

The draft reconciles 136 priced headings. Four belong to Blade techniques. Intervene was removed in 1.6.0.12. Solar Flare retains Sunburst as its former name. The remaining 131 discipline modes have the following split.

| Family | Focuses | Through 5 | Above cap | Distinct mode and price pairs through 5 | Through 5 with a specific hold |
| --- | ---: | ---: | ---: | ---: | ---: |
| Avatar | 6 | 19 | 7 | 45 | 7 |
| Awakened | 6 | 16 | 7 | 24 | 7 |
| Immortal | 6 | 21 | 2 | 41 | 10 |
| Nomad | 6 | 20 | 5 | 31 | 8 |
| Wu Jen | 7 | 22 | 12 | 46 | 8 |
| Total | 31 | 98 | 33 | 187 | 40 |

Rows use the family and section of the heading in article 390. Each mode carries its title and cost set, plus the derived minimum level for an ordinary selection. Unspecified ranges stay absent. [Mental](mental.cjs), [physical](physical.cjs) and [elemental](elements.cjs) records attach specific gaps at the affected option. Syntax and pricing checks cover all 187 pairs, including Bestow Knowledge, which requires the active Elegy it transfers. The check resolves all 14 creature-dependent Elegy references against unique five-point modes across both sources. Restore Memory skips four points. Bestial Companion offers two or five.

## Decisions and open points

- [Orders](orders.cjs) use an empty `orderPicks` object. The shared builder owns bonus learning. The 1.5.0.0 creation presets fill the Ascetic bonus with Brute Force and the Unbound bonus with Mastery of Time. The overview describes a choice. Whether the game allows overriding a preset needs confirmation. The other three bonus Orders choose freely. Blade receives training instead.
- The Ascetic preview uses the better Strength or Dexterity modifier for unarmed attacks, as clarified in the changelog, and gates its alternate AC on both armor and shield. Blade gains heavy armor in 1.7.0.19. That version increases Introspection to a d8 and changes Transcendence. [Earlier player builds](https://www.reddit.com/r/BG3Builds/comments/1fup527/anyone_got_a_fun_mod_mystic_class_build/) describe older barrage behavior. The author’s revised projectile counts take precedence. The preview lists through-five prices and leaves eligibility of larger, non-discipline spends open.
- The [nested tables](tables.cjs) identify 50 surge branches, 20 cards, eight spirit roles, five forms with 14 action entries, and the Order definitions include four Blade techniques. Removing a surge makes the check fail. The same test covers level gates, changed armor, untrained versus trained social checks, spirit capacity, daily allowances, the d20 thresholds and a second actor’s independent form list.
- Source reconciliation stays open where exact targeting, duration, statistics, payment, nested spell behavior or roll precedence is missing. In particular, form prices and statistics, spirit actions and cross-effect exceptions need additional primary evidence. Success here means desktop definition and sheet checks. No battle engine, world actions, spell casting, journal, phone delivery or production acceptance was exercised.
