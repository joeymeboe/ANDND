# Offline gameplay samples

These version 2 JSON packs are inputs to the standard reader only in disposable test catalogs. Each uses gameplay version 1. No custom handler is needed.

Vault, powder and cistern adapt **Gunpowder & Goblins** by Louis Lucien (2021), under [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). These three adaptations use the same license. They replace the maps, narration and surrounding adventure with short decision studies drawn from [the existing 2014 writer](../../../game/expedition65/world.js). Its file digest and line numbers are the notes references. The vault starts with a choice of two previous histories. See the [comparison scope](../../../evidence/production/declarative-gameplay67/fixtures/receipt.md) before interpreting the results.

Reed Crossing is an original example. Its notes references point to [reed.notes](reed.notes). The item in the tool chest lets the player bind the trip wire. The ferryman requires prior knowledge of the signal.

Run `node tests/gameplay67.cjs` for path comparisons and `node tests/gameplay67-ui.cjs` with Playwright and Chromium for the assembled save check. Use CHROME to override the default Chromium path.
