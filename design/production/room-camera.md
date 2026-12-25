# Free room camera · Brain Tree XX

**Revision 1 · December 15, 2026 · Planning and implementation.** Three branches at two levels give one independent owner per interface and three testable deliveries per owner. Nine SMART leaves, three branch integrations and one root integration make 13 nodes. All expanded. Follow the shared-runtime owner procedure in [handoffs](../../tools/handoffs/README.md). This assignment leaves the [Room Builder](room-builder.md) and [Mapmaking Engine](mapmaking.md) acceptance records intact.

## Brief

Joey wants to orbit freely on a phone, tilt, pan, zoom, and recenter in the current Death House room. The frame must stay steady during walks. Input should preserve taps, labels, interrupted walks, actors and magical effects. The desktop retains discovery and action authority. Only witnessed geometry travels to the phone. Moving the camera needs no server calls, model calls or changes to game state. Existing two-view phones and old rooms must keep working. Keep player data, private fixtures and unapproved room studies out of the build.

Inputs include the observed House surface in room-house43 and room-surface43, the filtered Room Builder geometry, existing RoomView and MagicPlayer, Board3D gesture ideas, the signed 0.52 client and the standard release channel. Camera work does not approve a single new piece of scenery or route. Current House frames use tiles. Newly furnished interiors require the separate authorization work in Room Builder. Test one representative furnished slice as well as the current play path. Uncertain factors are mesh size, GPU availability and the prior reader. Measure bytes, keep the existing fallback, and inspect the staged desktop before release.

## Frozen interface

An optional frame.orbit supplements both PNG views. Use {v:1, xyz, rgb, tri, cuts, points, lights}. xyz and points contain [x,y,z] in squares, x right, y down, z up. Points retain the original actor, approach, route and marker indices. rgb contains byte triples. Triangle rows are [i,j,k,colorIndex,cutIndex] with zero-based indices. Cut -1 is permanent. Other cuts refer to unit inward [nx,ny] wall normals and disappear when viewed from outside. Lights are [x,y,z,radius,warm] with 1 amber or 0 moon. Absolute coordinates at most 512, limits 12000 vertices, 20000 triangles, 256 colors, 1024 cuts, 4096 points, 32 lights. Use the [active transport limits](../../campaign/reply-limits.cjs). [Desktop 0.53a](../../evidence/production/room-camera/v1/zero/receipt.md) allows 8 MiB including the ZeroTier reply wrapper. No new action IDs or hidden models. Fall back before dropping text or existing room controls.

RoomOrbit.create(orbit,width,height) returns a synchronous renderer or fails closed. draw(pen) paints into the 2D board, project([x,y,z]) returns [x,y] in board pixels. rotate(dx,dy), pan(dx,dy), zoom(factor,x,y), recenter([x,y,z]) update projection immediately. dispose() releases resources. RoomView owns repaint, input, fallback and projection of controls. RoomOrbit owns WebGL. Chat 1 owns the runtime seam, bundle and release. The contract above is an available reference to all three branches.

## Tree and execution order

| ID | Parent | Depth | Owner | Outcome | Blocked by | Window | Status |
|---|---|---|---|---|---|---|---|
| 1.1 | 1 | 2 | Chat 1 | Public geometry encoder | — | W1 | complete |
| 2.1 | 2 | 2 | Chat 2 | Camera math | — | W1 | complete |
| 3.1 | 3 | 2 | Chat 3 | Gesture classification | — | W1 | complete |
| 1.2 | 1 | 2 | Chat 1 | Approved room sources | 1.1 | W2 | complete |
| 2.2 | 2 | 2 | Chat 2 | WebGL cutaway | 2.1 | W2 | complete |
| 3.2 | 3 | 2 | Chat 3 | Shared projection | 3.1 | W2 | complete |
| 1.3 | 1 | 2 | Chat 1 | Bounded session transport | 1.2 | W3 | complete |
| 2.3 | 2 | 2 | Chat 2 | Resilient lifecycle | 2.2 | W3 | complete |
| 3.3 | 3 | 2 | Chat 3 | Recovery and movement | 3.2 | W3 | complete |
| 1 | root | 1 | Chat 1 | Desktop delivery | 1.1 1.2 1.3 | W4 | complete |
| 2 | root | 1 | Chat 2 | Phone renderer | 2.1 2.2 2.3 | W4 | complete |
| 3 | root | 1 | Chat 3 | Room controls | 3.1 3.2 3.3 | W4 | complete |
| root | — | 0 | Chat 1 | Playable Android and desktop | 1 2 3 | W5 | complete |

## SMART leaves

All windows below are proposed **uncorrected active minutes** with moderate to low confidence. Start each when its listed prerequisites clear. Windows order work inside a lane, with no barrier across lanes until W5. Use local fixtures until the real join. Save the named observations under evidence/production/room-camera/v1/ by owner. Status above and evidence below together form the execution record.

| ID | Specific | Measurable | Achievable | Relevant | Time-bound | Execution |
|---|---|---|---|---|---|---|
| 1.1 | Build a compact indexed mesh encoder for permitted triangles and point anchors | Check valid indices, finite bounds and omission of model identifiers on a fixture. Save counts | Chat 1 uses room-art31, Node and the v1 contract immediately | Supplies renderable geometry without source records | W1 · 18–32 | Deduplicate and bound numbers, inspect wire shape |
| 1.2 | Project current witnessed floor cells and provide an adapter for authorized furnished geometry | Confirm both produce renderable cutaways with matching point order and no hidden extras. Save fixture observations | Chat 1 uses surface43 and filtered shell after 1.1 | Allows rotation of the correct slice | W2 · 30–60 | Build relative geometry, attach cut normals, compare authorized outputs |
| 1.3 | Attach optional data within the existing frame and session byte ceilings | Overflow strips the optional enhancement first, unchanged fallback IDs and PNGs. Record sizes | Chat 1 uses session-desktop40 after 1.2 | Protects current and prior clients | W3 · 20–40 | Wire and bound transport, check fallback |
| 2.1 | Implement orbit, tilt, pan, focal zoom and recenter in game/room-orbit.js | Sweep yaw, tilt limits, focal changes and reset on fixed points. Record finite projected offsets | Chat 2 uses browser math and the v1 contract immediately | Gives the player continuous camera control | W1 · 24–45 | Derive shared transform then check anchors |
| 2.2 | Render indexed faces, lights and conditional walls in WebGL | Draw representative geometry from opposing angles and check visible change, wall reversal and a steady repeat. Save observations | Chat 2 uses WebGL and local fixtures after 2.1 | Makes geometry readable from any side | W2 · 45–90 | Upload geometry, shade and draw with projection |
| 2.3 | Validate untrusted dimensions, handle GPU loss and release resources | Refuse malformed inputs, signal loss, dispose cleanly. Record focused result | Chat 2 uses the renderer after 2.2 | Keeps a missing GPU from breaking play | W3 · 20–40 | Exercise failure and teardown |
| 3.1 | Distinguish drags, pinches, two-finger pan, empty double tap and ordinary taps | Gesture sequence changes camera without choosing. Record callbacks | Chat 3 uses RoomView and a mock immediately | Preserves intentional touch input | W1 · 20–40 | Track touches, thresholds and cancellations |
| 3.2 | Project actor, route, portal and spell points after every change | Tap a reprojected marker and matching label. Verify identical action with aligned effects and no stale hit. Record results | Chat 3 uses RoomView and MagicPlayer after 3.1 | Keeps decisions aligned to the scene | W2 · 28–55 | Reproject overlays and hit tests together |
| 3.3 | Keep walks steady, cancel safely, recover old two-view behavior and dispose listeners | Interrupted walk or rotation never crosses twice. Legacy frame still switches, fallback retains choices. Save observations | Chat 3 uses existing phone fixtures after 3.2 | Preserves play and recovery | W3 · 20–40 | Check Stop, remount, fallback and labels |

## Integration and acceptance

- **1 · W4 · Chat 1 · 12–25 uncorrected active minutes.** Join 1.1–1.3 at the desktop session, compare the admitted action and anchor lists with the original and verify a constrained payload. Record desktop results in 1/.
- **2 · W4 · Chat 2 · 14–28 uncorrected active minutes.** Join 2.1–2.3 in the standalone RoomOrbit module. Exercise one renderer lifecycle from projection through cutaway and disposal. Record 2/.
- **3 · W4 · Chat 3 · 12–25 uncorrected active minutes.** Join 3.1–3.3 in RoomView. Run a focused touch and fallback sequence with a controlled renderer. Record 3/.
- **root · W5 · Chat 1 · 40–90 uncorrected active minutes.** After all three joins, bundle in dependency order, verify one real renderer and RoomView path on phone-sized screens, preserve magic and prior controls, check the standard release inputs, stage matching host and publish once over ZeroTier. Record actual publication status separately from installation. Only a verified join closes the root. Keep unresolved issues with their first recovery action.

## Schedule and decisions

No supplied deadline. Prior elapsed forecast for three chats was 5–9 hours uncorrected, 1.5–3 hours corrected. The correction used the Room Builder 4.2 and 4.5 comparison of 8m18s and 8m elapsed against uncorrected active midpoint forecasts of 23.5 and 20 minutes. This is a rough proxy, not a measured active-effort rate. New Android integration may vary. Track review, external waits and receipt separately. No repeat playtest or provider requests.

The plan check confirmed nine complete SMART records, four integrations, exactly three children per parent, and an earlier window for each blocking dependency. Both chats received assignments and finished independently. The first projection review corrected the handedness of the floor. The controls review added separated numbered markers and matching hit centers. Chat 1 verified the joined result. No active assignment remains.

| Scope | Acceptance evidence |
|---|---|
| 1.1–1.3 and 1 | [Desktop](../../evidence/production/room-camera/v1/1/receipt.md) · Two bounded frame types, observation guard, cold resume and capability negotiation |
| 2.1–2.3 and 2 | [Renderer](../../evidence/production/room-camera/v1/2/receipt.md) · Camera, shader, GPU lifecycle and cutaways |
| 3.1–3.3 and 3 | [Controls](../../evidence/production/room-camera/v1/3/receipt.md) · Gestures, labels, markers, Stop and fallback |
| Root | [Release](../../evidence/production/room-camera/v1/root/receipt.md) · Integrated browser check at 320 and 390, live host and one signed 0.53 publication |

Actual elapsed time from the 1:03 PM MST pickup to publication at 1:14 PM MST was about 11 minutes on December 15, 2026. Active effort was not metered separately. Installation and physical performance are unconfirmed. The new camera can ship independently of content approvals. Resume further furnishing work from [Room Builder](room-builder.md).
