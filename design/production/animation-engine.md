# Animation engine · Magical spells and abilities

[Roadmap](../../ROADMAP.md#all-spells-through-7th-level) · [Production index](README.md) · [Presentation work](27.md) · [Spell handoff](spells-integration.md) · [Schedule](#execution-schedule) · [Resume](#decisions-and-continuation)

**Brain Tree XX · 5 × 2 · Revision 2 · December 15, 2026 · Android 0.52 installed.** Five branches separate outcomes, playback, directed effects, areas and delivery. Two levels give 25 SMART tasks and six integration stages including the root. All 31 records are expanded. The [release record](../../evidence/production/animation-engine/v1/receipt.md) distinguishes the current live subset, the [local gallery](../../examples/magic/index.html) and future spatial work. Delivery is confirmed. The original design goals below guide later expansion.

## What the player should see

A successful spell should make it easy to see where it went, what it did and what is still active. A ray of frost travels to a visible target and crystallizes there on contact. A wall rises along its actual segments. An aura follows its owner. If the player switches adventurers or reopens the game, ongoing effects are already in place and no earlier hit plays again.

**Build the simplest effect that reads correctly.** First look for the same geometry and motion. Try a palette swap. If needed, add a small accent layer. Then try combining existing motions. Create a new primitive only when the effect requires movement, shape or timing that those parts cannot express. Keep a record of the missing behavior. Reuse one drawing across many spells and magical abilities.

### First design comparison · one wall, several materials

Use one segmented wall with shared joints, rise, hold, break and removal. Both earth and ice use the same block geometry and timing for equivalent panels. Keep the footprint and any missing section the host supplied. The earth example maps to [Wall of Stone](../../campaign/spell-levels/5/wall-of-stone.cjs). It adds no new spell.

| Appearance | Shared pieces | Smallest useful difference | Reduced motion |
| --- | --- | --- | --- |
| Earth or stone | Block panels, seams, rise | Umber faces, ochre bevels, optional dust at the base | Brown stepped silhouette with dark seams |
| [Ice](../../campaign/spell-levels/6/wall-of-ice.cjs) | Same block panels, seams and rise | Pale blue faces, white edges, optional frost drifting from the crest | White fracture marks and a bright rim |
| Water | Same approved path, height and joins | Replace the face with a rippling translucent sheet and foam | Scalloped crest and wave bands |
| Fire | Same approved path and segment anchors | Rising tongues with a narrow ember layer | Serrated amber edge and dark base |

A tint-only comparison is the first wall proof. The frost layer must be individually switchable. Curved ice, domes, moving water and breached sections use the actual geometry for that mode. The renderer has no authority over collision, cover, damage, visibility or duration.

### Effect vocabulary to validate against the rules

| Outcome | Possible composition | Examples and safeguards |
| --- | --- | --- |
| Directed magic | Origin flash, short ray or sustained beam, optional contact | Ray of Frost and Witch Bolt can share a path. Only a continuing link follows later movement. |
| Projectiles | Curved paths, repetitions, impact groups | Magic Missile preserves repeated targets and simultaneous resolution. An intercepted dart can end at a visible ward. |
| Arcs, cones, waves | Ordered forks, spreading front, falling fragments | Chain Lightning, a magical breath and Tidal Wave need different paths even if they share a material. |
| Burst and residue | Projectile, detonation, secondary area or delayed pulse | Fireball, Ice Knife and Acid Splash. Separate a missed projectile from any area effect that still resolves. Melf’s Acid Arrow needs a fresh cue for later damage. |
| Auras and marks | Attached ring, fixed glyph, shield, healing pulse | Shield of Faith, Lay on Hands and a revealed Glyph of Warding. A hidden trap gets no art. |
| Terrain and volumes | Growing branches, clipped fill, ground pattern or drifting edge | Entangle, Fog Cloud, ice, acid pools and water. Never imply a lasting hazard after an instantaneous splash. |
| Other magic | Compose existing shapes first, then extend by observed need | Teleport departure and arrival, illusions, summoning, concealment, transformation or a magical class feature. Show only witnessed phases. A private or imperceptible result may need no visual. |

**The list stays open.** Inventory the full baseline, every selected mode and the magical abilities exposed by the current readers. Complete the visuals for all visible, supported magical outcomes in the agreed playtest. Include additional families discovered in the inventory. A missing visual for an eligible outcome is an open task, even if a generic flash exists. Unsupported gameplay stays gated. Prove its required visual family with a disposable example where possible and record live adoption separately. Neither this plan nor a visual unlocks additional spells, levels, powers or rooms.

**Later capabilities.** Reserve independent tracks for character poses, physical attacks, scenery, lighting, cameras, sound, narration and dice. Provide shared time, attachment, ordering, stop, cleanup and preference interfaces and a harmless test consumer. Actual playback now covers magical visuals only. Defer skeletons, locomotion, camera moves, music, narration, dice simulation, a full visual editor and a renderer replacement.

## Research behind the design

| Resource reviewed | What it demonstrates | ANDND decision |
| --- | --- | --- |
| [Universal Animations](https://foundryvtt.com/packages/universal-animations) and its [color transformation source](https://github.com/Autumn225/universal-animations/blob/master/scripts/animations/colorMatrix.js) | Calibrates a starting appearance and adjusts it toward a requested palette. | Author neutral masks with independent fill, edge and highlight channels. Reuse the silhouette and preserve white detail. |
| [Automated Animations guide](https://wiki.theripper93.com/free/autoanimations) | Separate ranged, aura, area, projectile-to-area and two-anchor presets. Automatic name matching can select a different entry. | Bind by canonical origin, mode and resolved phase. Give approved exceptions priority over generated defaults. |
| [Sequencer effects](https://github.com/fantasycalendar/FoundryVTT-Sequencer/blob/master/docs/api/effect.md), [implementation](https://github.com/fantasycalendar/FoundryVTT-Sequencer/blob/master/src/sections/effect.js) and [visual examples](https://github.com/fantasycalendar/FoundryVTT-Sequencer/blob/master/docs/sample-macros.md) | Anchors, stretching or tiling, repeated missiles, persistent effects and ordered timing. | Keep endpoints as references. Tile long patterns. Bind a loop to a visible effect instance with a definite end. |
| [Token Magic FX](https://github.com/Feu-Secret/Tokenmagic) and [Animater](https://github.com/roileaf/animater/blob/main/README.md) | Stack tint and filters on reusable shapes. Browse and preview layered sequences for spells and features. | Keep accents optional and build a developer gallery with a controlled clock. Use validated local data only. |
| [Aztec’s Template Wizard](https://foundryvtt.com/packages/pf2e-aztecs-template-wizard) | A single action can select among different area shapes. | Preserve the chosen shape and section updates from ANDND rules. Never import another system’s mechanics. |
| [PixiJS particle configuration](https://particle-emitter.pixijs.io/docs/interfaces/EmitterConfigV3.html) and [emitter source](https://github.com/pixijs-userland/particle-emitter/blob/master/src/Emitter.ts) | Configurable emission, lifetimes, particle limits and reuse of expired particles. | Pool small accents, set hard caps and reserve the main silhouette even at minimum detail. |
| [Effekseer](https://github.com/effekseer/Effekseer) and [web playback](https://github.com/effekseer/EffekseerForWeb/blob/main/PackageData/README_en.md) | Standalone particle authoring and GPU playback, including a WebGL runtime. | Keep a backend boundary for later evaluation. First use the existing Canvas 2D phone surface. |
| [JB2A searchable gallery](https://library.jb2a.com/) and [free collection license](https://github.com/Jules-Bens-Aa/JB2A_DnD5e/blob/main/License.txt) | The free asset collection names CC BY-NC-SA 4.0. | Use it for visual study. Create original art and local procedural effects. No JB2A media, Foundry macros, remote dependencies or assumed rights to paid assets. |

Code and artwork have separate terms. The reviewed [Sequencer](https://github.com/fantasycalendar/FoundryVTT-Sequencer/blob/master/LICENSE), [Universal Animations](https://github.com/Autumn225/universal-animations/blob/master/LICENSE) and [PixiJS emitter](https://github.com/pixijs-userland/particle-emitter/blob/master/LICENSE) repositories identify MIT licenses. [Token Magic FX](https://github.com/Feu-Secret/Tokenmagic/blob/master/LICENSE) and [Animater](https://github.com/roileaf/animater/blob/main/LICENSE) carry GPL terms. Use these projects as references. Any later proposed import needs a separate record of source, version, license, attribution and distribution terms for each dependency and asset.

## Evidence and open questions

- **Spell data.** The [v3 catalog](../../evidence/production/spells/engine-v3/catalog.ndjson) contains 479 desktop registrations. A read-only count of the `book.damageTypes` arrays found 306 with no damage type and 22 with more than one. The tags include 212 concentration spells and 177 with higher-slot behavior. These groups overlap. Ice and water can shape the scene without causing damage. Use the [existing review](../../evidence/production/spells/engine-v3/review.csv), actual handlers and approved outcomes. Do not infer visuals from damage, class or school alone.
- **Ability data.** Use [character sources](../../campaign/character-build/README.md), [Mystic scope](mystic.md), [field powers](../../campaign/session-powers43.cjs) and [board actions](../../game/creator-combat43.js). Start with [Lay on Hands](../../tests/production-powers43.cjs) and [Radiance of the Dawn](../../tests/production-combat43.cjs). A class entry, preview or magic-sounding name does not establish a usable action. Task 1.1 must establish the ability denominator and any ambiguous classifications.
- **Phone reality.** [Release assembly](../../game/build.cjs) includes [RoomView](../../game/minimap.js) and [session controls](../../game/session-ui.js). The [room surface](../../campaign/room-surface43.cjs) currently gives two fixed images, projected points and one actor. [House projection](../../campaign/room-house43.cjs) suppresses the room during combat. New visual anchors need explicit, visible host data. Use a compact, nonspatial combat presentation where no board is authorized. Never invent enemy positions. [Older motion evidence](../../evidence/production/27/feedback29.md) informs behavior only.
- **Environment.** Use public disposable fixtures, the existing offline JavaScript toolchain, browser checks and the standard Android path. No provider calls, secrets, campaign source exports or editing player saves. No deadline, asset budget or change to campaign progression was supplied. Physical device performance and the number of exceptional shapes are unknown. Resolve those in 5.4 and 1.1 respectively.

## Agreements between branches

These are proposed inputs to the first tasks. The schedule’s Needs column lists the actual completion dependencies.

1. **Public cues.** The desktop maps a witnessed event to a compact record containing version, actor-view stamp, opaque occurrence key, sequence position, family, variant, phase, approved anchors, appearance and outcome. Derive any decorative seed from the public occurrence only. No hidden names, target indices, rolls, secret count gaps, full coordinates, private catalog, asset paths or code. Expose visible effects in two lists, transient events and current persistent instances. Unavailable fields stay absent.
2. **Local recipes.** A recipe pairs a reusable shape and motion with a palette, optional accent emitters, visual layers and an end policy. A single origin may have several phases. Resolve exact reviewed overrides first, then reviewed family bindings. Unknown data drops the visual and keeps normal text and inputs. Choose the minimum visible cue if only part of a sequence is witnessed. Preserve case distinctions such as saved, reduced, missed, absorbed and countered only if public.
3. **Placement and timing.** Actor, point, path, segment and area anchors use view-local identifiers. The host supplies visible extents and permitted clips. Where only a text view exists, use separate named source and recipient positions in a compact strip without tactical range or direction. Draw below labels and action affordances. A pending choice can show only its permitted preview. Gameplay decisions and dice finish on their ordinary path. Elapsed animation time may never move a unit, end concentration, unlock a tile or cause a payment.
4. **Lifetime and recovery.** The phone plays new transients once on a matching accepted choice response. Resume shows the latest visible state, including currently active effects without their entrances. Reconcile by instance and actor view. Clear or replace dropped, expired, suppressed and no-longer-visible instances. An old reply, remount or replay never repeats a blast. Skipping settles visuals to the host state. Keep the system independent of the gameplay random stream and save schema.
5. **Visual language.** Structure shows what happened, material shows what it was made of and accents communicate motion. Color should be sufficient to author a cheap variant. A stable edge, symbol, texture or existing label must distinguish gameplay-relevant alternatives in reduced motion and without color. Emitters are optional. Accessible cues, targets and controls have priority.
6. **Coverage.** Index by source kind, canonical ID, rules revision, mode, phase and relevant outcome. Track playable, fixture-only and held separately from visual disposition. Dispositions are shared, variant, composite, bespoke, intentionally imperceptible, outside magic, or unresolved. Every exception gets a reason and owner. The review reports total mapped outcomes, unique shapes and motions, material variants and outstanding cases separately. Additional needed forms attach to 3.5 or 4 according to their behavior. Reopen the owning task and dependent reviews if needed.

### Work split at release

| Role | Single owner of | Uncorrected active hours |
| --- | --- | ---: |
| Host · Chat 1 | Shared format, privacy, abilities, bursts, session integration and release | 19–42 |
| Player · Chat 2 | Phone playback, projection, motion settings and browser measurement | 16–34 |
| Rules · Chat 3 | Source inventory, spell adapters, directed effects and mapping review | 19–43 |
| Effects · Chat 4 | Material library, walls, areas, gallery and ongoing visuals | 15–32 |

The four chats finished their handoffs. The role hours retain the original uncorrected task allowances under the final assignments. Only Host changes shared transport and release files. Player owns room drawing and keeps hit areas independent. Rules and Effects deliver separate registered modules and fixtures. After the contract lands they can prepare work in parallel against the same examples. Hand off one reviewed version and an evidence path per task. Reuse a passing sample when its inputs and consumer are unchanged. The schedule remains executable by one person.

### Acceptance and recordkeeping

Each node has one row in the schedule. Its title and work record describe the output. Use the row as the status ledger. At execution, link the actual output and evidence under `evidence/production/animation-engine/<revision>/<ID>/` or reference an existing matching receipt. Record failures, dependencies, elapsed time, active effort and external waits separately. An integration consumes the named child outputs and stays open until its own acceptance passes. Planning checks certify this record only.

## Execution schedule

**Uncorrected estimates.** The original forecast for active effort is **69–151 hours**, including **9–21 hours** for integration. Work through the first offline playback demonstration at W14 accounts for **34–71 hours**. These are provisional engineering allowances through review for the baseline scope. The earlier spell registration run offers no calibrated comparison for graphics work. W1 sets the initial exception list. Revisit scope and effort there and after the first shared wall comparison. Record extra batches for newly discovered families without silently removing them from coverage. Windows are a single-executor order. For parallel work, start only after the listed blockers pass and the owner is free. Finish each item in its proposed window. Device and delivery waits are additional. No calendar deadline or elapsed forecast is assumed.

| ID | Parent | Depth | Outcome | Needs | Window | Hours | Status | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1.1 | 1 | 2 | Inventory visible magical outcomes | — | W1 | 3–6 | complete | [chat3](../../evidence/production/animation-engine/v1/chat3.md) |
| 1.2 | 1 | 2 | Define the animation contract | — | W2 | 2–4 | complete | [receipt](../../evidence/production/animation-engine/v1/receipt.md) |
| 2.1 | 2 | 2 | Build a clock for independent tracks | 1.2 | W3 | 2–4 | complete | [chat2](../../evidence/production/animation-engine/v1/chat2.md) |
| 1.3 | 1 | 2 | Read resolved spell events | 1.1 1.2 | W4 | 3–7 | complete | [chat3](../../evidence/production/animation-engine/v1/chat3.md) |
| 1.4 | 1 | 2 | Read resolved magical abilities | 1.1 1.2 | W5 | 3–6 | complete | [receipt](../../evidence/production/animation-engine/v1/receipt.md) |
| 1.5 | 1 | 2 | Limit cues to witnessed facts | 1.3 1.4 | W6 | 3–6 | complete | [receipt](../../evidence/production/animation-engine/v1/receipt.md) |
| 1 | root | 1 | Deliver a safe event stream | 1.1 1.2 1.3 1.4 1.5 | W7 | 1–3 | complete | [receipt](../../evidence/production/animation-engine/v1/receipt.md) |
| 2.2 | 2 | 2 | Project actors, paths and areas | 1.2 | W8 | 3–6 | complete | [chat2](../../evidence/production/animation-engine/v1/chat2.md) |
| 2.3 | 2 | 2 | Compose reusable graphical layers | 2.1 2.2 | W9 | 3–6 | complete | [chat2](../../evidence/production/animation-engine/v1/chat2.md) |
| 3.1 | 3 | 2 | Separate shape, movement and material | 1.1 1.2 | W10 | 3–6 | complete | [chat4](../../evidence/production/animation-engine/v1/chat4.md) |
| 5.1 | 5 | 2 | Build a small offline preview gallery | 2.3 3.1 | W11 | 2–4 | complete | [chat4](../../evidence/production/animation-engine/v1/chat4.md) |
| 2.4 | 2 | 2 | Restore ongoing magic without replaying hits | 1.2 2.1 | W12 | 2–5 | complete | [chat2](../../evidence/production/animation-engine/v1/chat2.md) |
| 2.5 | 2 | 2 | Respect motion settings and phone controls | 2.3 2.4 | W13 | 2–4 | complete | [chat2](../../evidence/production/animation-engine/v1/chat2.md) |
| 2 | root | 1 | Demonstrate one complete playback cycle | 2.1 2.2 2.3 2.4 2.5 1 5.1 | W14 | 2–4 | complete | [chat2](../../evidence/production/animation-engine/v1/chat2.md) |
| 4.5 | 4 | 2 | Share one wall across material variants | 2.3 3.1 5.1 | W15 | 2–5 | complete | [chat4](../../evidence/production/animation-engine/v1/chat4.md) |
| 3.2 | 3 | 2 | Aim rays at witnessed endpoints | 2.3 3.1 5.1 | W16 | 1–3 | complete | [chat3](../../evidence/production/animation-engine/v1/chat3.md) |
| 3.3 | 3 | 2 | Draw beams along a line or tether | 3.2 2.4 | W17 | 2–4 | complete | [chat3](../../evidence/production/animation-engine/v1/chat3.md) |
| 3.4 | 3 | 2 | Route individual magic missiles | 3.2 2.1 | W18 | 2–4 | complete | [chat3](../../evidence/production/animation-engine/v1/chat3.md) |
| 3.5 | 3 | 2 | Compose arcs, sprays and moving fronts | 3.2 2.2 | W19 | 3–6 | complete | [chat3](../../evidence/production/animation-engine/v1/chat3.md) |
| 4.1 | 4 | 2 | Keep auras attached to their owners | 2.4 3.1 5.1 | W20 | 2–4 | complete | [chat4](../../evidence/production/animation-engine/v1/chat4.md) |
| 4.2 | 4 | 2 | Grow vines across the affected ground | 2.4 3.1 5.1 | W21 | 2–5 | complete | [chat4](../../evidence/production/animation-engine/v1/chat4.md) |
| 4.3 | 4 | 2 | Build impact bursts and explosions | 2.3 3.1 5.1 | W22 | 2–4 | complete | [receipt](../../evidence/production/animation-engine/v1/receipt.md) |
| 4.4 | 4 | 2 | Draw glyphs and other anchored marks | 2.4 3.1 5.1 | W23 | 2–4 | complete | [chat4](../../evidence/production/animation-engine/v1/chat4.md) |
| 3 | root | 1 | Compose directed and multi-stage effects | 3.1 3.2 3.3 3.4 3.5 2 | W24 | 1–3 | complete | [chat3](../../evidence/production/animation-engine/v1/chat3.md) |
| 4 | root | 1 | Combine barriers, fields and persistent effects | 4.1 4.2 4.3 4.4 4.5 2 | W25 | 2–4 | complete | [chat4](../../evidence/production/animation-engine/v1/chat4.md) |
| 5.2 | 5 | 2 | Generate bindings and resolve exceptions | 1 3 4 5.1 | W26 | 4–10 | complete | [chat3](../../evidence/production/animation-engine/v1/chat3.md) |
| 5.3 | 5 | 2 | Connect the phone and desktop readers | 1 2 5.1 | W27 | 3–7 | complete | [receipt](../../evidence/production/animation-engine/v1/receipt.md) |
| 5.4 | 5 | 2 | Check the busiest scene on a phone layout | 5.2 5.3 | W28 | 2–5 | complete | [receipt](../../evidence/production/animation-engine/v1/receipt.md) |
| 5.5 | 5 | 2 | Verify game state, interruptions and compatibility | 5.2 5.3 | W29 | 2–5 | complete | [receipt](../../evidence/production/animation-engine/v1/receipt.md) |
| 5 | root | 1 | Prove coverage in the release candidate | 5.1 5.2 5.3 5.4 5.5 | W30 | 2–4 | complete | [receipt](../../evidence/production/animation-engine/v1/receipt.md) |
| root | — | 0 | Deliver the reusable engine and current magical effects | 1 2 3 4 5 | W31 | 1–3 | complete | [receipt](../../evidence/production/animation-engine/v1/receipt.md) |

## Work records

Branch records group the tasks by responsibility. Follow the schedule above for execution order.

## 1 · Deliver a safe event stream

**Integration** — Host lead · W7 · 1–3 active hours (uncorrected). Requires 1.1, 1.2, 1.3, 1.4, 1.5. Join both adapters to the same public projection. Compare two synthetic scenes with identical witnessed events and different hidden occupants. Repeat after the viewing character changes.

**Acceptance** — Pass when each observer receives only its own allowed anchors and phases, both hidden variants produce identical public payloads, a visible hit that deals zero damage remains distinguishable from a miss when disclosed, and a cancelled or duplicate action creates no additional occurrence. Save the redacted comparisons and the coverage key list.

### 1.1 · Inventory visible magical outcomes

- **Specific** — Reconcile the 479 spell IDs, mode and parameter tables, active class, race, feat, item and creature powers, plus the held preview lists. Supply a versioned outcome inventory and a list of missing motions.
- **Measurable** — Compare independently enumerated IDs and action routes. Require one disposition per source and mode, no duplicate keys and explicit reasons for unknowns. Record counts, including non-damaging, mixed and ability-only cases.
- **Achievable** — Rules lead using the v3 catalog, current action readers and character indexes. No prerequisites.
- **Relevant** — Sets the real scope for magical effects and exposes missing art before estimates harden.
- **Time-bound** — W1, at implementation start. Allow 3–6 active hours through verification (uncorrected, provisional).
- **Execution** — Pin inputs, enumerate options, identify perceptible phases and group by shape and motion. Check disputed cases against local rules. Mark unresolved cases for review and resize the work.

### 1.2 · Define the animation contract

- **Specific** — Define a versioned cue and local recipe format. Include anchor types, ordering, material slots, quality limits and start, update, end, skip and dispose operations.
- **Measurable** — Round-trip a public cast, a maintained effect and a harmless future track. Reject an invalid anchor, executable field and unknown recipe safely. Save the schema and examples.
- **Achievable** — Host lead using the agreements above and existing session views. No prerequisites.
- **Relevant** — Gives later animation categories a shared interface and keeps logic on the desktop.
- **Time-bound** — W2, at implementation start. Allow 2–4 active hours through verification (uncorrected, provisional).
- **Execution** — Draft two event lists, define allowed fields and caps, supply small fixtures, then freeze the first compatible revision.

### 1.3 · Read resolved spell events

- **Specific** — Turn resolved spell steps into ordered visual candidates keyed by actual mode, result, phase and instance. Carry explicit choices for upcasting and selected elements.
- **Measurable** — Trace Fire Bolt, Magic Missile and one delayed effect through confirmation, cancellation and interruption. Record ordered events. Require zero impacts for an uncommitted action and distinct authorized phases for later damage.
- **Achievable** — Rules lead using the decision reader, world handlers and existing spell receipts. Requires 1.1, 1.2.
- **Relevant** — Provides reliable spell events even when HP does not change.
- **Time-bound** — W4, after prerequisites clear. Allow 3–7 active hours through verification (uncorrected, provisional).
- **Execution** — Read the committed resolution, normalize outcomes, tag public candidates and compare against the fixture events without drawing new dice.

### 1.4 · Read resolved magical abilities

- **Specific** — Map explicitly magical features to the same candidates. Preserve provider, target and resolved action internally, including amount-specific ability IDs.
- **Measurable** — Compare Lay on Hands, Radiance of the Dawn, an ordinary attack and a feature with no resolver. Capture the mapping. Only resolved magical components produce candidates, with no duplicate cue for a delegated spell.
- **Achievable** — Host lead using the reviewed powers, class rules and public combat fixtures. Requires 1.1, 1.2.
- **Relevant** — Covers abilities as well as spells while keeping ordinary actions out of scope.
- **Time-bound** — W5, after prerequisites clear. Allow 3–6 active hours through verification (uncorrected, provisional).
- **Execution** — Trace each resolver to its actual recipient, classify mixed actions by phase and collapse delegated spell identities under one occurrence.

### 1.5 · Limit cues to witnessed facts

- **Specific** — Emit per-view transient and persistent lists. Remove private facts and replace approved locations with compact view anchors or nonspatial cues.
- **Measurable** — Vary an unseen target, trap and hidden branch while holding public facts fixed. Compare decoded public events for equal content and counts. Switch seats and require no carried-over markers. Save redacted comparisons.
- **Achievable** — Host lead using House personal observations, combat rows and the public schema. Requires 1.3, 1.4.
- **Relevant** — Prevents effects from revealing creatures, areas or outcomes the player has not witnessed.
- **Time-bound** — W6, after prerequisites clear. Allow 3–6 active hours through verification (uncorrected, provisional).
- **Execution** — Filter before numbering, derive public-only identifiers, clip footprints, suppress private endpoints and compare both seats.

## 2 · Demonstrate one complete playback cycle

**Integration** — Player lead · W14 · 2–4 active hours (uncorrected). Requires 2.1, 2.2, 2.3, 2.4, 2.5, 1, 5.1. Drive the preview with one resolved public event from branch 1. Play a simple pulse, change view, skip, restore a maintained ring and remove it. Put a harmless marker on a second track to exercise future consumers.

**Acceptance** — Pass when the pulse appears once, the ring follows its approved anchor through projection changes and clears on expiry, the marker can stop independently, animation leaves costs and decisions unchanged, and motion preferences and input remain usable. Record a phone-sized capture and the event trace.

### 2.1 · Build a clock for independent tracks

- **Specific** — Provide one monotonic timeline with ordered groups, parallel layers, pause, skip, cancellation, removal and a separate decorative seed.
- **Measurable** — Advance a controlled clock at two sampling rates and skip halfway through a volley. Require identical endpoints, ordering and game state, no extra rule calls and zero remaining transient callbacks. Record the traces.
- **Achievable** — Player lead using the versioned examples, browser frame callbacks and a manual clock. Requires 1.2.
- **Relevant** — Supports the entire future suite without tying game turns to display speed.
- **Time-bound** — W3, after prerequisites clear. Allow 2–4 active hours through verification (uncorrected, provisional).
- **Execution** — Schedule relative keyframes, test parallel and serial tracks, settle skipped actions and dispose a hidden or replaced view.

### 2.2 · Project actors, paths and areas

- **Specific** — Translate visible point, actor, path and footprint references to both room projections. Provide a compact source and recipient strip for combat or text-only views.
- **Measurable** — Rotate and resize a public room at 320 and 390 CSS pixels. Require endpoints within one CSS pixel of each projected point and correct clipping. A missing frame must yield no invented map location. Capture overlays.
- **Achievable** — Player lead using RoomView point tables, the House projector and fixed room images. Requires 1.2.
- **Relevant** — Lets one effect run in exploration and combat while preserving spatial truth.
- **Time-bound** — W8, after prerequisites clear. Allow 3–6 active hours through verification (uncorrected, provisional).
- **Execution** — Define a projection adapter, map coordinates after layout, bind only observed anchors, test a clipped path and remove the frame.

### 2.3 · Compose reusable graphical layers

- **Specific** — Create a Canvas 2D layer for paths, clipped fills, segments, masks, highlights and pooled particles. Expose the same draw commands to future renderers.
- **Measurable** — Place crossing effects above the floor and below controls. Cap particles at the configured maximum and release all temporary objects on disposal. Save one layer capture and allocation counters.
- **Achievable** — Player lead using the canvas client, reusable rendering patterns and projected fixtures. Requires 2.1, 2.2.
- **Relevant** — Provides a common surface for every magical family without making a renderer migration mandatory.
- **Time-bound** — W9, after prerequisites clear. Allow 3–6 active hours through verification (uncorrected, provisional).
- **Execution** — Separate draw order from hit testing, build reusable shapes and buffers, exercise overlap and release the surface.

### 2.4 · Restore ongoing magic without replaying hits

- **Specific** — Manage instance lifetimes per seat, scene and occurrence. Restore ongoing visuals from the latest authorized state and consume only fresh one-shot events.
- **Measurable** — Replay a reply, lose one, reopen, change seats and remove one of two identical auras. Require no duplicate burst, exactly the visible surviving instance and no stale loop. Record instance histories.
- **Achievable** — Player lead using the controlled clock, session lifecycle and synthetic event lists. Requires 1.2, 2.1.
- **Relevant** — Maintains contact, concentration and expiry through reconnection.
- **Time-bound** — W12, after prerequisites clear. Allow 2–5 active hours through verification (uncorrected, provisional).
- **Execution** — Track consumed events in session memory, reconcile full snapshots, cancel stale callbacks and check replacement and suppression.

### 2.5 · Respect motion settings and phone controls

- **Specific** — Support reduced motion, bounded detail and immediate settlement on interruption. Keep movement, Stop, Back, minimap and labels usable.
- **Measurable** — Toggle motion mid-effect and use Stop, Back and map rotation. Require the same settled outcome, no delayed input, no movement of fixed landmarks beyond 0.5 CSS pixels at unchanged angle and no restart on preference change. Record before and after views.
- **Achievable** — Player lead using existing motion preferences, interaction guidance and touch fixtures. Requires 2.3, 2.4.
- **Relevant** — Makes effects optional while preserving the controls players rely on.
- **Time-bound** — W13, after prerequisites clear. Allow 2–4 active hours through verification (uncorrected, provisional).
- **Execution** — Respect both settings, remove flashing and repeated motion in still mode, settle on disposal and check the next normal interaction.

## 3 · Compose directed and multi-stage effects

**Integration** — Rules lead · W24 · 1–3 active hours (uncorrected). Requires 3.1, 3.2, 3.3, 3.4, 3.5, 2. Run distinct directed recipes on the same player. Compare cold and acid appearances on the same path, a maintained link, simultaneous missiles and a moving front. Include a spell and magical ability that share a component.

**Acceptance** — Pass when all approved endpoints and phases agree with the event list, repeated recipients remain correct, no hidden continuation is implied, and changing a material leaves path and timing intact. Save a side-by-side gallery strip and the component IDs.

### 3.1 · Separate shape, movement and material

- **Specific** — Publish reusable shape, motion, palette and optional accent definitions. Include earth, ice, water and acid controls and additional materials identified in the inventory.
- **Measurable** — Swap palettes on one neutral test shape. Require identical vertices and timing, visible edge contrast and a removable accent layer. Save the recipe differences and a grayscale comparison.
- **Achievable** — Effects lead using the outcome inventory, neutral masks and the wall comparison. Requires 1.1, 1.2.
- **Relevant** — Makes a new color variant a data change instead of another model.
- **Time-bound** — W10, after prerequisites clear. Allow 3–6 active hours through verification (uncorrected, provisional).
- **Execution** — Assign stable IDs, choose fill and highlight channels, add frost, droplets or dust independently and reject invalid combinations.

### 3.2 · Aim rays at witnessed endpoints

- **Specific** — Provide a finite ray with an origin pulse, traveling tip, trail and optional end contact. Reuse the approved path for cold and other ray appearances.
- **Measurable** — Compare Ray of Frost on short and long paths with a public miss and hit. Require contact on the hit only, correct endpoint and no trace past a hidden boundary. Capture launch, contact and cleared frames.
- **Achievable** — Rules lead using the gallery, measured endpoints and material library. Requires 2.3, 3.1, 5.1.
- **Relevant** — Establishes reusable directed motion and contact timing.
- **Time-bound** — W16, after prerequisites clear. Allow 1–3 active hours through verification (uncorrected, provisional).
- **Execution** — Build a path sampler, apply a material, clip the visible portion and emit contact according to the result.

### 3.3 · Draw beams along a line or tether

- **Specific** — Extend directed paths into a line burst or a persistent two-anchor beam. Tile the middle and keep endpoints stable as length changes.
- **Measurable** — Compare a line spell and a maintained Witch Bolt link. Move an endpoint, lose visibility and end the link. Require constant width, correct visible ends and no residual beam or invented pulse. Save frames and instance counts.
- **Achievable** — Rules lead using the ray sampler, clock and active-instance reader. Requires 3.2, 2.4.
- **Relevant** — Separates ongoing links from one-shot travel without duplicating path code.
- **Time-bound** — W17, after prerequisites clear. Allow 2–4 active hours through verification (uncorrected, provisional).
- **Execution** — Bind both ends, repeat interior texture, process only approved pulses and remove or hide the link on state change.

### 3.4 · Route individual magic missiles

- **Specific** — Generate individual curved missiles from one projectile definition, the approved dart count, ordered visible recipients and impact group.
- **Measurable** — Compare a base volley, a four-dart split of three and one, and a shielded recipient. Require matching counts, correct endpoints and simultaneous group settlement with no extra damage events. Record paths and settlement.
- **Achievable** — Rules lead using the sampler, sequencing clock and Magic Missile combat examples. Requires 3.2, 2.1.
- **Relevant** — Supports repeated and split projectiles from a single recipe.
- **Time-bound** — W18, after prerequisites clear. Allow 2–4 active hours through verification (uncorrected, provisional).
- **Execution** — Give each dart a deterministic lane, vary arc height, converge on the declared impact, then settle blocked or clipped paths safely.

### 3.5 · Compose arcs, sprays and moving fronts

- **Specific** — Add reusable branching paths, sprays, cones and traveling fronts for directed magical outcomes. Include direction changes or new directed motion uncovered by the inventory.
- **Measurable** — Use a witnessed lightning fork, cone and Tidal Wave. Require the approved branch order, affected footprint and endpoint for each. Record an overlay and rejected hidden-branch sample.
- **Achievable** — Rules lead using existing area masks, observed paths and the ray library. Requires 3.2, 2.2.
- **Relevant** — Covers directional behavior that color or a straight beam cannot express.
- **Time-bound** — W19, after prerequisites clear. Allow 3–6 active hours through verification (uncorrected, provisional).
- **Execution** — Group by movement, compose paths and clipped fronts, compare to approved geometry and record why any new primitive was necessary.

## 4 · Combine barriers, fields and persistent effects

**Integration** — Effects lead · W25 · 2–4 active hours (uncorrected). Requires 4.1, 4.2, 4.3, 4.4, 4.5, 2. Layer a moving aura and ground vines across an interrupted wall, then trigger a disclosed glyph and a burst. Compare the stone and ice recipes with accents disabled and enabled. Include additional shapes discovered in the inventory.

**Acceptance** — Pass when the panel layout and breach agree across materials, static mode preserves the important differences, the compact view introduces no geometry, and each layer ends independently with no stale visuals after a view change. Capture normal, reduced and restored states and record shared geometry IDs.

### 4.1 · Keep auras attached to their owners

- **Specific** — Attach halos, brief healing pulses and ward outlines to approved subjects. Support moving origins and stationary zones with independent lifetimes.
- **Measurable** — Replay Lay on Hands and a maintained protection effect. Move the owner and remove one of two overlapping instances. Require a single short heal, no drift and exactly one surviving ward. Save the instance trace.
- **Achievable** — Effects lead using the placement and lifecycle adapters, feature outcomes and palette library. Requires 2.4, 3.1, 5.1.
- **Relevant** — Gives spells and magical abilities the same readable buff and healing language.
- **Time-bound** — W20, after prerequisites clear. Allow 2–4 active hours through verification (uncorrected, provisional).
- **Execution** — Choose the fixed or following anchor, draw a quiet contour, distinguish a one-shot pulse and reconcile suppression and expiry.

### 4.2 · Grow vines across the affected ground

- **Specific** — Grow branching vines over an authorized mask. Reuse tendrils for a lash or a visible restraint, independently of the terrain.
- **Measurable** — Compare Entangle with one restrained and one unaffected visible creature. Release the first while leaving terrain active. Require no wrap on the second, no growth outside the mask and full cleanup at expiry. Capture each state.
- **Achievable** — Effects lead using the active-instance manager, terrain fixtures and layered paths. Requires 2.4, 3.1, 5.1.
- **Relevant** — Keeps area danger visually distinct from a condition applied to one creature.
- **Time-bound** — W21, after prerequisites clear. Allow 2–5 active hours through verification (uncorrected, provisional).
- **Execution** — Seed root paths, clip growth, attach wraps on explicit outcomes and separate escape from terrain cleanup.

### 4.3 · Build impact bursts and explosions

- **Specific** — Build bursts, expanding rings, splash particles, frost shards and optional residue as composable impact layers. Include magical class bursts.
- **Measurable** — Compare Fireball, an Ice Knife miss followed by its burst, Acid Splash and Radiance of the Dawn. Require exactly the reported phases, footprint and affected subjects. Save contact sheets and verify no stale hazard remains.
- **Achievable** — Host lead using the effect gallery, real attack examples and host area masks. Requires 2.3, 3.1, 5.1.
- **Relevant** — Reuses blast timing while conveying distinct elements and ability origins.
- **Time-bound** — W22, after prerequisites clear. Allow 2–4 active hours through verification (uncorrected, provisional).
- **Execution** — Stage arrival, radial motion and fade, substitute material and accent layers, and schedule delayed phases only on a fresh outcome.

### 4.4 · Draw glyphs and other anchored marks

- **Specific** — Create original glyph strokes, activation rings and stationary ground marks. Support disclosed, armed, triggered and removed states when the observer knows them.
- **Measurable** — Compare an unseen glyph to an empty scene and an observed glyph across trigger and removal. Require no private difference, a single visible activation and no remaining mark after removal. Capture per-seat views.
- **Achievable** — Effects lead using the visible anchor contract, stroke masks and instance reader. Requires 2.4, 3.1, 5.1.
- **Relevant** — Supports magical symbols without hinting at secret objects or wards.
- **Time-bound** — W23, after prerequisites clear. Allow 2–4 active hours through verification (uncorrected, provisional).
- **Execution** — Draw reusable stroke masks, bind the visible surface, animate a revealed trigger and clear the instance on removal or view loss.

### 4.5 · Share one wall across material variants

- **Specific** — Create one segmented wall with material slots, optional crest effects and independent section removal. Reuse its path for liquid or flame and its clipped fills for remaining ground or volume effects.
- **Measurable** — Show earth and ice side by side on identical panels. Require equal geometry and timing, a color-only variant with zero extra meshes, optional frost, a water surface, and the same gap after one breach. Save geometry hashes and captures in both views.
- **Achievable** — Effects lead using the shared material library, gallery, wall handlers and surface examples. Requires 2.3, 3.1, 5.1.
- **Relevant** — Proves the requested reuse strategy and keeps material appearance separate from mechanical boundaries.
- **Time-bound** — W15, after prerequisites clear. Allow 2–5 active hours through verification (uncorrected, provisional).
- **Execution** — Start with the block variant pair. Toggle frost separately, swap the surface motion, exercise a bend and breach, then compare remaining approved shapes to the masks.

## 5 · Prove coverage in the release candidate

**Integration** — Host lead · W30 · 2–4 active hours (uncorrected). Requires 5.1, 5.2, 5.3, 5.4, 5.5. Combine the final manifest with the candidate game and desktop session. Compare the gallery with the playable paths, compatibility checks and device profile. Enforce the existing UTF-8 limits. Use the [active connection limits](../../campaign/reply-limits.cjs) for room, House and session. The 192,000-byte session limit applies to the older file connection. Drop optional visual details and then the extension before displacing a normal frame or controls.

**Acceptance** — Pass when every supported visible outcome has a reviewed presentation, no placeholder stands in for missing art, held entries remain separate, the busy scene meets the recorded budgets and ordinary actions survive every fallback. Save the coverage table, byte counts, performance results and recovery comparison with the exact candidate revision.

### 5.1 · Build a small offline preview gallery

- **Specific** — Deliver a small offline gallery with a fixed clock, scrub, normal and reduced motion, palette swaps and side-by-side comparison. Keep it outside the APK.
- **Measurable** — Render a neutral effect twice from the same fixture and sample matching times. Require identical shape and positions, isolated palette changes and no session or provider access. Record the paired frames.
- **Achievable** — Effects lead using public fixtures, the local drawing layer and browser controls. Requires 2.3, 3.1.
- **Relevant** — Lets authors inspect reusable art without replaying a campaign or testing every spell manually.
- **Time-bound** — W11, after prerequisites clear. Allow 2–4 active hours through verification (uncorrected, provisional).
- **Execution** — Prepare synthetic sources and targets, bind the real renderer, expose keyframe stepping and export small contact sheets by recipe.

### 5.2 · Generate bindings and resolve exceptions

- **Specific** — Compile reviewed bindings for all inventoried spells and magical ability modes. Resolve exceptions using the reuse order. Produce a versioned manifest and coverage report.
- **Measurable** — Join expected and actual keys. Require all 479 baseline IDs accounted for, all ability origins reconciled and zero unresolved visible playable outcomes. Capture duplicate, unsupported and unseen examples plus reuse counts and reasons for exceptions.
- **Achievable** — Rules lead using the independent inventory, generator pattern from the spell builder, approved families and gallery. Requires 1, 3, 4, 5.1.
- **Relevant** — Makes coverage follow actual effects and keeps extra materials or motions in scope.
- **Time-bound** — W26, after prerequisites clear. Allow 4–10 active hours through verification (uncorrected, provisional).
- **Execution** — Generate candidates from resolved structure, apply explicit overrides, inspect one example per distinct behavior and every exception. Return missing art to its owner, then compile the final allowlist.

### 5.3 · Connect the phone and desktop readers

- **Specific** — Connect a compatible cue reader and local playback to the phone session. Support normal room visuals and a compact view in combat. Keep older sessions on their original behavior.
- **Measurable** — Exercise a current and prior client with a missing, malformed and oversized visual extension. Require intact actions and text, no new network exchange and no hidden metadata. Record byte counts and fallback views.
- **Achievable** — Host lead using the desktop session, actual release assembly, ZeroTier exchange and gallery fixtures. Requires 1, 2, 5.1.
- **Relevant** — Makes magic visible in the shipping presentation even when the room frame is unavailable.
- **Time-bound** — W27, after prerequisites clear. Allow 3–7 active hours through verification (uncorrected, provisional).
- **Execution** — Check version negotiation, attach optional public data within existing limits, render once on receipt and detach on remount. Use fixture bindings until 5.2 supplies the final manifest.

### 5.4 · Check the busiest scene on a phone layout

- **Specific** — Profile the busiest permitted overlap in the release layout. Lock frame, touch, memory and idle budgets before tuning and supply a lower-detail preset.
- **Measurable** — Measure the same empty and busy views on each available profile. Require recorded bounds to pass, no hidden-frame activity, no growing live instance count after repeated teardown and no missed Stop tap. Save timings and device class.
- **Achievable** — Player lead using the performance plan, candidate build, browser profiling and available Android hardware. Requires 5.2, 5.3.
- **Relevant** — Prevents expensive accents from interfering with play.
- **Time-bound** — W28, after prerequisites clear. Allow 2–5 active hours through verification (uncorrected, provisional).
- **Execution** — Provisional physical limits depend on available hardware. Measure the current baseline, freeze comparison limits, reduce optional accents first and retain any unmeasured physical result as open.

### 5.5 · Verify game state, interruptions and compatibility

- **Specific** — Compare one representative spell and one magical ability through review, cancellation, confirmation, interruption, lost reply and cold restore with visuals enabled and disabled.
- **Measurable** — Require identical actions, payments, dice, HP, conditions, journal heads and visibility across paired runs. Save equivalent state digests and a trace showing no duplicate impact or hidden glyph.
- **Achievable** — Host lead using public spell journals, disposable House sessions and native action examples. Requires 5.2, 5.3.
- **Relevant** — Proves that presentation cannot alter the game or other players’ knowledge.
- **Time-bound** — W29, after prerequisites clear. Allow 2–5 active hours through verification (uncorrected, provisional).
- **Execution** — Reuse existing rule receipts, vary only the presentation boundary, inject a late response, resume a maintained effect and compare the resulting session state.

## root · Deliver the reusable engine and current magical effects

**Integration** — Host lead · W31 · 1–3 active hours (uncorrected). Requires 1, 2, 3, 4, 5. Review the five branch receipts against the scope and demonstrate a new material without changing the clock, geometry or rules. At each playable release follow [the project procedure](../../AGENTS.md). Increment both manifest version fields to the next available release before the candidate check. Preserve signing identity and saves. After acceptance publish those inputs once over ZeroTier with `bash android/release.sh` and check `python3 -B android/publish.py --status`.

**Acceptance** — Pass when the shared player supports independent tracks, supported magic is covered, and the publication receipt identifies the matching version and bytes. Record the actual state. PUBLISHED means waiting, VERIFIED means staged and INSTALLED means the phone reported matching installed bytes. Keep delivery open while pending, check status before any further action and never resend just to check.

## Decisions and continuation

- **Revision 1.** Research informed the design before scheduling. Reuse geometry and motion first, then swap materials and add optional accents. Start with the current Canvas 2D surface. Keep the clock and recipe interfaces independent of the drawing backend. Prototype the shared earth and ice wall before expanding the art library.
- **Current state.** The [phone confirmed installation](../../evidence/production/31/delivery52.log). V1 covers reviewed current magical outcomes using an approved self attachment or a compact visual. 479 spell IDs reviewed, 66 on ordinary House paths and 52 with visible recipes. Do not count gallery geometry, quiet modes or unsupported spells as in-game visuals. The final browser profiles passed. Physical performance remains unmeasured.
- **On resumption.** Before adding world-space enemy paths, walls, vines or fields, obtain explicit witnessed screen projections from the owning reader. Preserve the compact fallback. Refresh the inventory on changed spell and ability inputs. A held rule needs independent admission evidence before its visual counts. Keep gallery and campaign results distinct.
- **Plan verification.** From the project root run the existing document checks below. They check the tree, schedule and local file links. See the release record for measured results and limits.

```sh
python3 -B - <<'PY'
from pathlib import Path
from runpy import run_path
p = Path('design/production/animation-engine.md')
checks = run_path('tests/production-trees.py')
doc = p.read_text(encoding='utf-8')
validate = checks['validate']
links = checks['links']
print(validate(doc, branches=5))
links(p, doc)
PY
```
