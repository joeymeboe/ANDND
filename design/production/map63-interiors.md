# #63 · Counted interiors in the shared world

This is a continuation of [the #63 source, fitting and verification branches](autonomous-mapmaking63.md) and [building generation](world74.md). The source reader and the model library exist. The old V2 training journeys cannot certify an adventure in the [current game](architecture-audit.md).

## Player outcome

Walk through an existing surveyed door with a companion into an authored room. See the specified furniture and number of seats at their measured scale in 3D. Approach the named object, inspect it, resume with the same result, then leave by the matching door. A failed fit must keep the existing campaign and saved game intact.

## Work in order

| Original work | Check before handoff | Status |
| --- | --- | --- |
| 1.3–1.5, 2.2 | Reuse the local inventory reader for quantities, negation, support and exact inspection targets. Halt on missing or contradictory text, ambiguous grants and unsupported requirements. Keep notes out of the session. | Verified on the controlled case |
| 3.4–3.5 | Place real catalog meshes using their measured footprints and mounting surfaces. Reserve landings and approaches, keep all floor cells connected, reject impossible requirements, then replay one layout from identical inputs. | Verified on the controlled case |
| 4.2–4.5 | Compare a generated inventory to independent expected counts. Run the registered shared session with synthetic characters, inspect actual phone-sized game views at both widths, save, reload and return. Compare the unchanged production snapshot to its previously released checksum. | Verified on the controlled case |

Chat 2 owns build-time generation and its checks. Chat 1 reviews the result. A disposable host registry can select a test revision before opening a session. The Android pack remains pinned to the released revision. No APK, publication, new gameplay handler, playtest change, external call or real save is part of this work. The input is a prepared room in an already reviewed building. Count that preparation separately. Unfamiliar raw maps and unrestricted prose remain open.

[Implementation and controls](../../evidence/production/map63-interiors/receipt.md) · [Using counted inventory](../../campaign/mapmaking/autonomous63/interiors/README.md). The original commitments remain open for unseen sources. The current rehearsal awaits independent acceptance.
