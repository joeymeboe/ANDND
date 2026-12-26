# Author a conditional contribution

Use this workflow for a known event with a verified source. A contribution changes a derived value in an isolated content generation. It cannot spend a resource, award an entitlement, schedule a cast or select targets. Use the [paid authoring workflow](../../author.md) for its supported shape and request a new capability where necessary.

## Enter one data row

| Field | Meaning |
|---|---|
| `id`, `clause` | Distinct definition and source references. Use lowercase dotted names such as `feature.example`. |
| `grant`, `trigger` | The grant the current owner must possess and the event being resolved. The reader compares both with the current event. |
| `when` | A nonempty list of current boolean facts about this source, subject and event. Every answer must be true. Unknown, missing or stale evidence refuses the change. |
| `changes` | One or more entries from the table below. Use a JSON object with channels as keys. |
| `seconds` | Optional positive whole seconds from the original start. An event or lost source can end earlier. Omit for an effect that ends only with its source. |

| Channels | Input | Combination |
|---|---|---|
| `defense.armor`, `defense.saves` | Nonzero whole number | Sum contributions from distinct eligible sources. |
| `sight.obscured`, `attack.advantage` | `true` | At least one active source. |
| `quest.heard`, `witness.host`, `sense.ping` | `true` | Project one condition for the relevant event. The story and delivery owners decide durable consequences. |

Use [the source register](sources.md) to check meaning, duration, overlap and exclusions. Keep data and instructions separate. Leave independent review of sources, grants, available ports and signing trust outside the content packet. A signature does not give a definition a new operation. A changed rule needs a fresh source review. Do not replace issued terms under a reused identity.

## Test the first new composition

Use the armor bonus from Shield of Faith in [SRD 5.1](https://media.wizards.com/2023/downloads/dnd/SRD_CC_v5.1.pdf). The effect starts at the paid cast. An authorized spell grant (`grant.spell`) and an armor calculation (`event.armor`) require a committed cast (`cast.committed`), a matching recipient (`cast.recipient`) and continued concentration (`cast.concentrating`). Express the bonus and its maximum lifetime. Use `spell.shield-of-faith` and `srd.shield-of-faith`. The comparison provides the owner's evidence. Do not write a spell handler.

Supply the valid row and a variant that tries to change the unsupported channel `defense.unknown` instead of armor class. Describe which input needs correction. Record the expected armor bonus before expiry, at expiry and after losing concentration. Only the designated coordinator runs the separately reviewed isolated check. The recorded exercise grants no gameplay permission.
