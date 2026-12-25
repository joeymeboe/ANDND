# #44 · Optional follow camera · Brain Tree XX

Revision 1 · December 16, 2026 · Plan and execute. N = 3, M = 2. Separate frame tracking, readable foreground and player control. All nine leaves and four integrations are expanded (13 nodes). Tree counts checked with the skill’s tree_shape.py. Use the existing shared runtime procedure. Chat 1 owns integration, controls and release. The renderer owner has the independent shader branch.

**Android 0.112 · 13/13 complete** · Published over ZeroTier. [Result and automation](#integrated-result)

## 0.145 camera controls

This replaces the original menu and default below. Exploration and combat share one camera button. Each tap changes mode and briefly names it. The app remembers the mode on this device, and uses Sticky Follow until a mode is chosen.

- Free keeps the view where the player leaves it.
- Follow centers the active adventurer. A manual pan switches to Free.
- Sticky Follow lets the player look away until the next movement command. It then eases back without resetting the lens. Rotation and pinch zoom remain independent.

The exploration game menu retains Find me, Floor and available All floors controls. The separate projection button still switches between overhead and angled views.

The focused check in `tests/follow-camera.cjs` covers the walking camera, pan and return, saving the mode, both HUDs, and comparison with the three approved SVG paths in `design/camera-icons/`.

## Original 0.112 brief and contract

Offer a phone-local Follow toggle for the Death House 3D map. Keep steady by default. Follow the selected adventurer with a gently delayed glide and look ahead on the path. Preserve orientation, zoom and tap accuracy across doors. Let players look away without stopping and rejoin with Find me. Fade obstructions selectively. Reuse RoomView, RoomTravel, RoomOrbit, their existing floor coordinates and isolated test fixtures. A change of viewpoint must never affect a move, exploration rights, room memory, saves or networking. Keep legacy imagery and reduced motion usable. No provider calls or changes to the desktop reader. Publish one signed Android update on passing focused checks. Receipt is separate from installation.

Reference for parallel work · The fifth argument to orbit.draw is optional world-space [x,y,z] at the selected actor’s feet, absent outside tracking. Only projected appearance changes. Keep projection, effects, marker hits and drawing on one camera per frame. Hold temporary camera state in the session. Save only the preference on this device. No campaign or actor coordinates in preferences.

## Execution plan

Leaf IDs give their depth-one parent before the dot. The table lists blocking prerequisites within each execution step. Windows start at availability and end before the branch join in this run. Active minutes below are **uncorrected**, low confidence. No supplied deadline. Owner 2 can work in parallel with 1 and 3. Use one combined phone fixture after 1 and 3 are wired to avoid redundant runs. No planned external wait. Track release receipt separately.

| ID | Parent | Depth | Needs | Status | Specific | Measurable | Achievable | Relevant | Time-bound | Execution |
|---|---|---|---|---|---|---|---|---|---|---|
| 1.1 | 1 | 2 | — | complete | Select the rendered party pose and upcoming path | Fixture switches to ally and camera follows that slot only. Record focus | Chat 1, RoomView and RoomTravel | Track the controlled walker | Start now, 2–4 min | Read selected pose and project a bounded point on its route |
| 1.2 | 1 | 2 | 1.1 | complete | Smooth the aim in world coordinates | Trace shows intermediate targets, forward framing and no rotation or scale change | Chat 1 with orbit camera data | Smooth turns without gait shake | After 1.1, 3–7 min | Advance by elapsed frame time, constrain lead and finish cleanly |
| 1.3 | 1 | 2 | 1.2 | complete | Carry tracking over same-floor remounts | Compare outgoing and arriving view, including a changed origin. No reset or queued move | Chat 1 with existing camera cache | Seamless doors and stops | After 1.2, 2–5 min | Keep world focus, handle interrupted or reduced motion and dispose |
| 2.1 | 2 | 2 | — | complete | Identify foreground in front of the actor | Synthetic depth case retains rear surfaces. Record pixels | Renderer owner with current view basis | Protect unrelated furniture | Start now, 2–4 min | Use the draw contract to project a bounded actor region |
| 2.2 | 2 | 2 | 2.1 | complete | Fade only intervening surfaces | Blocked actor becomes visible and distant pixels match. Record differences | Renderer owner with WebGL | Readable hero behind scenery | After 2.1, 3–6 min | Apply feathering and compare covered and ordinary views |
| 2.3 | 2 | 2 | 2.2 | complete | Preserve default and fallback drawing | Compare disabled output after tracking to baseline and review remembered depth and effect recovery | Renderer owner with isolated canvas | Protect steady view and memory | After 2.2, 2–4 min | Clear optional input each draw and exercise toggling |
| 3.1 | 3 | 2 | — | complete | Fit Follow next to Floor and Find me | Fresh state off, pressed state survives remount. Record board size before and after | Chat 1 with minimap toolbar | Opt in without layout changes | Start now, 2–4 min | Store local choice and expose accessible state |
| 3.2 | 3 | 2 | 3.1 1.1 | complete | Pause tracking for pan and Floor, resume with Find me | Pointer sequence during travel changes aim without cancelling, Find me reacquires. Record actions | Chat 1 with gesture handler and 1.1 | Free inspection while walking | After 3.1 and 1.1, 3–5 min | Differentiate pan, rotate and pinch, preserve paused state |
| 3.3 | 3 | 2 | 3.2 1.3 | complete | Integrate input and camera lifecycle | Phone fixture checks projected tap, Stop and no idle drift. Record outcomes | Chat 1 with Chromium and 1.3 | Avoid stuck controls or extra actions | After 3.2 and 1.3, 3–7 min | Exercise fallback and interruptions with the combined fixture |

## Integration order and results

| ID | Parent | Depth | Needs | Owner and window | Outcome | Status |
|---|---|---|---|---|---|---|
| 1 | root | 1 | 1.1 1.2 1.3 | Chat 1, 1–3 min | Joined pose and camera trace passes over a doorway with preserved zoom and angles | complete |
| 2 | root | 1 | 2.1 2.2 2.3 | Renderer owner with Chat 1 review, 1–3 min | Pixel comparison demonstrates selective fading and unchanged default | complete |
| 3 | root | 1 | 3.1 3.2 3.3 | Chat 1, 1–3 min | Phone controls pass together in the same fixture | complete |
| root | — | 0 | 1 2 3 | Chat 1, 2–6 min | Check release client, sign once, record ZeroTier status and update backlog | complete |

Schedule check · Each parent has three children. Complete the independent 2 chain alongside 1.1–1.3 and 3.1–3.3, join the branches then package. There is no dependency on a future test result to begin implementation. Tests may share the same evidence. All observations and remaining limits go here.

## Integrated result

The [view](../../game/minimap.js) reads the selected pose and walks up to 1.1 squares along the already offered path, bounded by zoom, screen size and progress. The [renderer](../../game/room-orbit.js) keeps the same lens and world target through a floor handoff. The [toolbar](../../game/minimap.css) adds Follow alongside Floor and Find me. A check means active, pause bars mean inspecting. Follow starts off. Only this preference persists in device storage. Panning and Floor suspend tracking until Find me. Rotation and a centered pinch stay attached. Reduced motion skips the glide.

- **1.1, 1.2, 1.3 and 1** · The [camera journey](../../tests/follow-camera.cjs) ran on the assembled release client at 320 pixels with a disposable two-room floor, a controlled clock and stubbed receipts. The first camera displacement was 0.120 squares at 50 ms. At 550 ms the aim led by 0.539 squares. The exit and entrance shared the same focus, scale, tilt and yaw despite a change of local origin. The arrival glided into place with no idle frames left. Switching to the second character moved focus to that character.
- **2.1, 2.2, 2.3 and 2** · [Pixel comparison](../../tests/follow-occlusion.cjs) in offline Chromium at 320 and 390 pixels. The covered actor changed zero pixels with Follow off and 4,080 / 6,026 with Follow on. Zero changed outer or rear pixels, zero differences after disabling and in the effects fallback. Remembered furniture faded without becoming a live target. Chat 1 reviewed the foreground test, shader and recovery path. The localized dither softens the edge in the existing pass. No new geometry, inputs or actions are granted.
- **3.1, 3.2, 3.3 and 3** · The same camera journey checked a steady initial walk, fixed board bounds on enable, rotation, pinch, projected tap and Stop, manual pan while walking, Find me, Floor, remount and reduced motion. Pinching initially pulled the focus down to bare floor height and missed a tap. The corrected gestures preserve the focal plane. One destination and one passage submitted, no extra commands. The unchanged retired 0.41 grid and interior controls use their [prior evidence](../../evidence/production/death-house-playthrough/r1/review/receipt.md).
- **Root** · The release bundle check, APK signing and asset comparisons passed. Published [0.112](../../ANDND-0.112.apk) once via android/release.sh. SHA-256 `9ffc760ffb8258258df7e9ba7317da9ea7adc449bdbd255258a4e11db6301f5f`. Receipt PUBLISHED, awaiting phone. Prior 0.111 reported installed. Desktop and gameplay reader unchanged. No provider requests or player data. Physical device performance and installation unverified. Work through publication took about eight minutes elapsed, including the renderer branch and browser startup. Active effort was not separately metered.

Automation · The follow-camera report combines the camera trace and foreground pixel comparison. Future checks could reuse the comparison over a sweep of tilt and rotation. No further implementation steps pending.
