# Class expansion verification · December 14, 2026

[Brain Tree](../../../design/production/classes44.md) · [Pack contract](../../../design/production/cards44.md) · [Pugilist and Mastermind](../../../design/production/classes44-dm.md) · [Checked inputs](inputs.sha256)

This receipt covers the offline class implementation in the shared working tree. The suffix 44 is a development identifier. The current phone and desktop release is a separate frozen snapshot. Verify this input list from the project root with `sha256sum --check --quiet evidence/production/classes44/inputs.sha256`. Version, signing and deployment are separate operations owned by Chat 1.

## Checks performed

Each file below runs under Node from the project root. These are scoped comparisons, with overlapping cases. Counts refer to the check named on that line.

| Script under tests/ | Observed result |
|---|---|
| gear44.cjs | 5 checks passed, including new equipment and earlier class kits |
| advancement44.cjs | 9 checks passed. Both actors, 20-level boundaries, unsupported advancement denied, level 4 scores, level 5 proficiency, paid balances and fatigue |
| pugilist44-growth.cjs | Seven fight clubs across two seats and five levels. Recomputed gear, scores and invalid choices |
| pugilist44.cjs and pugilist44-hound.cjs | Club actions, reactions, both seats, five hound commands and three delegation orders |
| hound44.cjs | 10 checks passed for measured squares, party roles, blocked placements, threats, assists, HP, replay and tampering |
| mastermind44.cjs | Both roles, levels 1–5, training, speech threshold, Help range and expiry, Uncanny Dodge, joint hound test and hostile input |
| tarocchi-deck44.cjs | 174 replayed commands and 56 refusals. Five games, seven Poker outcomes, all 20 level boundaries |
| classes-board44.cjs | 10 checks passed. Square replay, wrong actor, forged pack, Force, Ace, Spades transfer and concentration, Poker, Blackjack, class checks, Quick Pin, Dread Hand and weapon selection |
| poker44.cjs | 74 replayed steps and 25 refusals. Three of a Kind, Flush, distance, silence, movement, timing and saving throws |
| room-classes44.cjs | 83 replayed decisions and 17 refusals in the separate room encounter reducer |
| session-cards44.cjs | 13 exploration checks passed, including utility payment, adjacent transfer, activation by another party member and exhaustion |
| session-rest44.cjs | 8 checks passed, including canceled intervals, Stack the Deck, Euchre, both seats and maximum HP when Dig Deep ends |
| classes-host44.cjs | Actual local reader. New mixed party, cancel, paid Light, stale choice refusal, party switch, cold restores and unchanged action lists from disposable 0.44 and 0.45 campaigns |
| classes-ui44.cjs | Offline Chromium at 320 × 568 and 390 × 844. 12 approved advances at each size in a disposable receiver, cancellation, Back, dimensions and desktop replay |
| classes-client44.cjs | The assembled campaign client passed quest-bundle.cjs and ran with the actual local reader over an in-process transport at 320 × 568. Created the two classes together, opened a hand, canceled selection, paid for Light, switched seats and checked private pack fields stay off the wire |
| production-combat43.cjs, production-casting43.cjs, production-two-casters43.cjs | 35, 23 and 8 checks passed respectively for shared mechanics |

## Play boundaries

- Level 1 offers Tarocchi or Pugilist for either adventurer. Mastermind is an earned Rogue selection at level 3. The schedule and character history can represent 20 levels. Only the first five grants are implemented for these paths. No new campaign awards were added. The House currently authorizes levels 2 and 3. The later levels use explicit synthetic offers.
- Supported lists follow the existing 2014 release policy. Unimplemented spells remain visible as unavailable. The Tarocchi catalog includes the source choices through spell rank 3. The Pugilist uses the supplied v3.5 kit because this source gives no alternative class wealth roll.
- Exploration, local encounters and the measured tactical board have distinct eligible actions. The board supports all seven Poker hand types in scoped cases. Two Pair targets one opponent, Four of a Kind uses eligible single-target cantrips, Three of a Kind responds to an incoming tactical weapon hit, and the Flush variants cover the supported Haste actions and noncasting Slow targets. Deferred casting, a second nested damage reaction, spell-hit timing and carrying Flush outside the board remain unsupported. Room fights support a smaller subset. Spades uses the implemented spell handlers and verifies the holder, card and caster. A card is never a general permission to cast an unimplemented spell.
- Gathering information, social mimicry, carousing, replacing a lost pack or hound, and reacting to an actual escape roll require a corresponding authorized event. The current rooms do not supply all of these. A hound needs a legal measured square. Ordinary navigation and other characters' histories cannot invent those events. The rest reducer supports the new decisions, but the House supplies no approved rest window.
- No player save, account key, live provider, phone, APK or deployed service was used in these checks. The older reader is selected only by persisted campaign edition. New characters do not migrate older parties. A signed phone build and its matching desktop snapshot still require the release owner.
