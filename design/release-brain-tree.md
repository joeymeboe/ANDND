# Stage 9 · Private Android release

[Roadmap](../ROADMAP.md) · [Complete campaign](full-campaign-brain-tree.md) · [Android procedures](../android/README.md) · Brain Tree 4×2 · Revision 2 · Independent Android checks

**Stage prerequisite** — Stage 8 root

Start after the full campaign passes with fresh and upgraded plays. Receive a tested shell, compatible private content revision references, supported save versions, sanitized route cases, recovery inputs and representative long plays. Confirm their fingerprints before working. The prerequisite applies to all nodes. The Needs column lists only local completion dependencies.

**Goal** — Joey can install or upgrade ANDND privately, find the right campaign, play comfortably on the target phone, and restore a long play on a clean install at the exact pending choice. Keep ordinary exploration, 2014 5e combat and saving available offline. Confirm the final package contains only the current playable experience, recovery and updater.

**Scope** — All 16 SMART tasks and five integrations are expanded. The four branches cover player access, recovery, device reliability and safe delivery. This plan excludes store publication, public campaign distribution, new rulesets and automatic installation. It authorizes no test against the active chat campaign or deletion of real saves.

## Requirements and interfaces

| Requirement | Owner | Acceptance evidence |
| --- | --- | --- |
| R1 · Playable interface | 1 | A new player can start and resume. The same task works by object or label with a controllable party and readable feedback. |
| R2 · Recoverable history | 2 | Independent slots and a portable, verified play export restore a long run on a clean profile, including its pending action and private knowledge boundaries. |
| R3 · Reliable device behavior | 3 | Performance, battery, offline and low-storage checks meet the agreed device targets. Every interruption leaves a known next action. |
| R4 · Correct update | 4 and root | A clean install and in-place replacement pass. The signed release matches the tested game. Exactly one share goes to the configured peer with its observed outcome recorded. |

The [interaction rules](interaction-consistency.md), [save and DM design](interactive-dm-brain-tree.md), [build guide](../game/BUILD.md), [earlier playtests](../TESTING.md) and [project instructions](../AGENTS.md) are available references. Recheck tool versions, target support, Android policy and actual device access at implementation. The existing offline APK and two Bell Lane save generations are compatibility baselines. Keep the package ID, signing identity, WebView origin and existing storage keys stable.

Branch 1 uses a test list of Stage 8 plays with the slot ID, revision and last safe decision. Branch 2 connects the same selector to real storage and reruns the launch cases. W7 tests portable access with a stand-alone reader on clean storage. W8 adds full activation in the app. Neither early check requires its later consumer to be implemented.

**Evidence boundary** — Work on disposable Android profiles with a separate test signer and fabricated plays. Real content is provisioned independently through the approved loader. Keep private sources, GM data, conversation text, credentials, test keys and peer details out of APKs, screenshots and public diagnostics. Never archive `private/`. Use redacted reports indexed by task, device profile and candidate digest. Deployment uses the existing production identity and the one configured phone only after verification.

**First recovery check · W10** — On a separate clean test installation, restore a long play from a verified export and execute the pending decision exactly once. Confirm an unrelated slot remains intact after both a successful restore and a deliberately failed one.

## Execution schedule

**Provisional estimate** — For one implementer, active effort is **104–268 hours** including **16–41 hours** for integration. The first recovery check accounts for **55–135 hours**. These are low-confidence allowances for one release candidate with verification. Reestimate after the save format decision at W7 and hardware calibration at W11. No budget or deadline was supplied.

Use successive work windows for one shared device and signer. Record unattended soak time, physical device access, installer consent, player feedback and transfer waits separately. Elapsed time equals active work plus non-overlapping waits and any retest work. The named roles are proposed responsibilities. Tests that require physical measurements stay open until actual hardware is available.

| ID | Parent | Depth | Outcome | Needs | Window | Hours | Status | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1.1 | 1 | 2 | Start and resume without replacing a play | — | W1 | 4–9 | blocked | [Shelf, legacy slots and two endings](../evidence/campaign-loading/areatouch.log). Repeat with complete Stage 8 content. |
| 1.2 | 1 | 2 | Make core decisions readable | 1.1 | W2 | 6–14 | planned | [Text scaling, orientation and focus](../evidence/campaign-loading/android.log). Spoken usability remains unverified. |
| 1.3 | 1 | 2 | Verify matching interactions across scenes | 1.1 1.2 | W3 | 6–14 | planned | [Movement](../evidence/interactive-dm/rooms.log), [map checks](../evidence/interactive-dm/map-final.log) and [retargeted touches](../evidence/interactive-dm/lift.log). |
| 1.4 | 1 | 2 | Keep cues usable with sound or motion reduced | 1.2 | W4 | 4–10 | planned | Reduced motion and visual status cues exercised. Final audio and campaign timing remain open. |
| 1 | root | 1 | Approve the player journey | 1.1 1.2 1.3 1.4 | W5 | 3–8 | planned | Verify final content and player comfort on the target phone. |
| 2.1 | 2 | 2 | Isolate slots and import prior saves | 1 | W6 | 7–16 | planned | [Twelve slots, denied writes, isolation and divergent saves](../evidence/release/storage.log). |
| 2.2 | 2 | 2 | Define a portable play export | 2.1 | W7 | 8–20 | planned | [Encrypted transfer, history and tactical receipts](../evidence/interactive-dm/dm-tactics-storage.log). |
| 2.3 | 2 | 2 | Restore on a clean installation | 2.1 2.2 | W8 | 7–18 | planned | [Clean profile and 101 decisions](../evidence/campaign-loading/android.log). Matching content required. |
| 2.4 | 2 | 2 | Survive interruption and competing resumes | 2.2 2.3 | W9 | 6–16 | planned | [Interrupted selection and restart](../evidence/release/storage.log). Hosted conflicts remain open. |
| 2 | root | 1 | Prove recovery of a long campaign | 2.1 2.2 2.3 2.4 | W10 | 4–10 | planned | Repeat backup and subsequent action on a full campaign history. |
| 3.1 | 3 | 2 | Set measurable device budgets | 1 2 | W11 | 5–12 | planned | [Provisional emulator timings](../evidence/release/android-0.16.log). Target hardware budgets remain open. |
| 3.2 | 3 | 2 | Keep play available through disconnection | 2 3.1 | W12 | 6–15 | planned | [Delayed adapter, cancellation, local move and retry](../evidence/interactive-dm/dm-host.log). Repeat with approved provider. |
| 3.3 | 3 | 2 | Control battery use and frame stalls | 3.1 | W13 | 8–24 | planned | Requires a sustained test on physical hardware with stable brightness and power. |
| 3.4 | 3 | 2 | Recover under storage and process pressure | 2 3.1 3.2 | W14 | 5–14 | planned | [Storage failures](../evidence/release/storage.log) and [Android denial and retry](../evidence/release/android-0.16.log). Disk exhaustion untested. |
| 3 | root | 1 | Accept the supported device matrix | 3.1 3.2 3.3 3.4 | W15 | 4–10 | planned | Physical battery, heat, performance budgets and real provider interruptions required. |
| 4.1 | 4 | 2 | Exercise the update inbox safely | 2 3 | W16 | 4–10 | planned | [In-box checks and signed update](../evidence/campaign-loading/android.log). |
| 4.2 | 4 | 2 | Freeze the release payload and identity | 1 2 3 4.1 | W17 | 3–9 | planned | [Independent public builds](../evidence/interactive-dm/clean.log) and [payload audit](../tests/release-audit.py). |
| 4.3 | 4 | 2 | Prove replacement and cleanup | 4.1 4.2 | W18 | 5–14 | planned | [Installer and recovery on test profiles](../evidence/release/android-0.16.log). |
| 4.4 | 4 | 2 | Rehearse release and recovery | 4.2 4.3 | W19 | 4–12 | planned | [Offline checks and mock sender suite](../evidence/interactive-dm/engine.log). |
| 4 | root | 1 | Approve the release candidate | 4.1 4.2 4.3 4.4 | W20 | 3–7 | planned | Repeat with definitive full-game assets and accepted performance limits. |
| root | — | 0 | Deliver the private Android release | 1 2 3 4 | W21 | 2–6 | blocked | Requires Stage 8 completion and physical device evidence. A playable test update is a separate milestone. |

### 1.1 · Start and resume without replacing a play

- **Specific** — Build a first-run path from the campaign selector to character creation or a clearly identified continuation. Include missing-content recovery and safe cancellation.
- **Measurable** — Try empty, ongoing, completed and incompatible plays. Require each route to reach the intended state or a recovery option with the old bytes intact. Capture the decision paths and save hashes.
- **Achievable** — Proposed interface developer using the Stage 8 launch fixtures and current creation flow. No prerequisites.
- **Relevant** — R1 prevents accidental resets at the first decision.
- **Time-bound** — W1, at implementation start. Allow 4–9 active hours through verification.
- **Execution** — Inventory entry points, identify the active slot and revision, separate New from Continue and replay all four launch states.

### 1.2 · Make core decisions readable

- **Specific** — Adapt exploration, dialogue, character sheets, combat and recovery panels to small and large supported displays. Give controls accessible names and meaningful focus order.
- **Measurable** — Exercise portrait, landscape, enlarged text, screen reader and non-color cues. Require readable costs, reachable focused buttons and no hidden facts in spoken labels or offscreen controls. Capture focus traces and safe frames.
- **Achievable** — Proposed accessibility developer using phone-sized browser fixtures, Android accessibility tools and test scenes. Requires 1.1.
- **Relevant** — R1 makes every decision understandable across visual and spoken presentation.
- **Time-bound** — W2, after prerequisites clear. Allow 6–14 active hours through verification.
- **Execution** — Build a screen inventory, inspect focus order and clipping, correct failures, then repeat with the keyboard open and during rotation.

### 1.3 · Verify matching interactions across scenes

- **Specific** — Unify model and label commands, selected actor, Back behavior and confirmations. Keep tap movement alongside the optional joystick and preserve the square grid through 3D combat.
- **Measurable** — Try a round trip from far away and beside each passage type. Test Stop, drag, adjacent cells and waiting companions. Require one crossing per valid tap, matching costs and visible party on return. Save a gesture matrix.
- **Achievable** — Proposed gameplay tester using the existing transition tests and measured Stage 8 layouts. Requires 1.1, 1.2.
- **Relevant** — R1 lets a player infer how to leave a place and whose action will resolve.
- **Time-bound** — W3, after prerequisites clear. Allow 6–14 active hours through verification.
- **Execution** — Repeat on both screen sizes, swap active characters, rotate around a tapped square, interrupt a walk and compare state before and after each control.

### 1.4 · Keep cues usable with sound or motion reduced

- **Specific** — Provide visual or textual versions of essential audio cues, separate preferences for sound and motion, and a way to replay a disclosed result.
- **Measurable** — Mute audio, reduce movement and restart mid-animation. Require the same visible outcome, one roll and charge, unchanged turn order and retained preferences. Record the cue inventory and event comparisons.
- **Achievable** — Proposed presentation developer using Stage 8 asset metadata and recorded encounters. Requires 1.2.
- **Relevant** — R1 keeps information available when a player skips an effect or cannot hear it.
- **Time-bound** — W4, after prerequisites clear. Allow 4–10 active hours through verification.
- **Execution** — Map essential cues to committed facts, bind preferences, restore them on launch and compare muted and standard routes.

## 1 · Approve the player journey

**Integration** — Proposed UX reviewer in W5. Allow 3–8 active hours including checks. Requires 1.1, 1.2, 1.3, 1.4.

Combine the launch path, accessible layouts, interaction matrix and cue settings. Run a new hero through a conversation, a return trip and a companion turn, then close and resume.

**Acceptance** — Pass when the intended actor and decision remain reachable with each supported interaction and presentation setting. Record the journey, observed accessibility gaps and resolved regressions.

### 2.1 · Isolate slots and import prior saves

- **Specific** — Create a versioned slot index keyed by play and campaign, with per-slot verified generations and an atomic active-slot switch. Preserve existing campaign and Bell Lane keys.
- **Measurable** — Load a historical save beside two different plays. Interrupt a switch, corrupt one newest generation and retry a stale command. Require correct fallback within its own slot and unchanged neighbors. Save per-slot hashes.
- **Achievable** — Proposed storage engineer using the existing two-generation writer and isolated legacy fixtures. Requires 1.
- **Relevant** — R2 prevents cross-campaign writes and accidental loss of a prior quest.
- **Time-bound** — W6, after prerequisites clear. Allow 7–16 active hours through verification.
- **Execution** — Define stable identifiers and ownership, stage index migration, check readback and repeat migration to prove it cannot duplicate a slot.

### 2.2 · Define a portable play export

- **Specific** — Implement a versioned logical export for one selected play. Include the verified history, pending receipts, witness data, current head and content references needed by the chosen DM host. Exclude book assets, other plays and signing material.
- **Measurable** — Export during a pending roll, inspect the allowed fields and test a modified copy. Require a consistent snapshot readable on a clean profile with the intended recovery material, no unrelated data and rejection of altered input or incorrect recovery material. Record the schema and redacted inspection.
- **Achievable** — Proposed persistence engineer using the one-writer handoff and Android document picker. Portable protection is provisional until clean-device recovery is demonstrated. Requires 2.1.
- **Relevant** — R2 separates recovery of the player’s history from distribution of campaign files.
- **Time-bound** — W7, after prerequisites clear. Allow 8–20 active hours through verification.
- **Execution** — Specify access and recovery requirements, test a portable protection method without device-only dependencies, freeze a consistent head, export to the chosen destination and verify readback.

### 2.3 · Restore on a clean installation

- **Specific** — Build a staged restore that verifies format, protection, content availability and writer ownership before activating a new slot. Present a safe choice when identifiers collide.
- **Measurable** — Try absent content, a truncated file, unsupported revisions and a valid long play. Require refusal without writes for invalid input and matching state, knowledge, pending choice and receipts for valid input. Save a restore report.
- **Achievable** — Proposed Android developer using a second isolated installation and separately provisioned matching content. Requires 2.1, 2.2.
- **Relevant** — R2 allows device replacement while keeping the original play recoverable.
- **Time-bound** — W8, after prerequisites clear. Allow 7–18 active hours through verification.
- **Execution** — Read into temporary storage, validate dependencies, compare preview and destination IDs, commit atomically and confirm readback before switching writers.

### 2.4 · Survive interruption and competing resumes

- **Specific** — Exercise failures during export, restore, activation and return to a different DM host. Keep conflict recovery understandable and preserve both coherent histories.
- **Measurable** — Interrupt each write boundary, revoke access, replay an old request and open the same play from a stale client. Require one active writer, no partial slot and at most one effect per decision. Record the fault matrix.
- **Achievable** — Proposed QA engineer using test-only failure injection and two isolated clients. Requires 2.2, 2.3.
- **Relevant** — R2 protects a long play at the moment ownership changes.
- **Time-bound** — W9, after prerequisites clear. Allow 6–16 active hours through verification.
- **Execution** — Clone a fixture, interrupt each stage, restart without edits, retry the valid action and compare receipts and all neighboring slots.

## 2 · Prove recovery of a long campaign

**Integration** — Proposed recovery lead in W10. Allow 4–10 active hours including checks. Requires 2.1, 2.2, 2.3, 2.4.

Run the W10 restore on clean storage with a separate unrelated slot. Compare actor views, party positions, resources, clock, pending request and the next resolved turn to an uninterrupted control.

**Acceptance** — Pass when a valid import continues identically, a failed import leaves prior data readable and a stale writer cannot advance the restored play. Save a redacted before-and-after ledger and recovery directions.

### 3.1 · Set measurable device budgets

- **Specific** — Define support tiers for OS, WebView, display, storage and graphics. Establish candidate limits for startup, input latency, frame pacing, memory, package size, battery and thermal load.
- **Measurable** — Repeat a cold start and the same exploration, battle and save route three times per profile. Require a reproducible baseline, measurement method and explicit pass limits before tuning. Record device conditions and uncertainty.
- **Achievable** — Proposed performance engineer using the accepted Stage 8 build, disposable emulators and a representative physical device. Hardware access remains to be verified. Requires 1, 2.
- **Relevant** — R3 gives the release a testable definition of acceptable performance.
- **Time-bound** — W11, after prerequisites clear. Allow 5–12 active hours through verification.
- **Execution** — Confirm available devices, choose the busiest approved scenes, measure the previous build under controlled conditions and freeze justified budgets. Provisional limits require physical calibration.

### 3.2 · Keep play available through disconnection

- **Specific** — Keep movement, checks, 5e turns and saving local. Explain the chosen DM host’s availability and preserve an unresolved request across a disconnect or restart.
- **Measurable** — Disconnect before resolution, after commit and during response delivery. Require legal local actions where independent, an explicit pending state where needed and no duplicate roll, charge or reply on reconnect. Save request and receipt counts.
- **Achievable** — Proposed runtime engineer using the Stage 6 host adapter, local rules and controlled offline profiles. Requires 2, 3.1.
- **Relevant** — R3 preserves play on an unreliable connection without inventing an answer.
- **Time-bound** — W12, after prerequisites clear. Allow 6–15 active hours through verification.
- **Execution** — Start offline, interrupt each handoff, restart, reconnect with the same ID and compare the final play with the connected control.

### 3.3 · Control battery use and frame stalls

- **Specific** — Profile and tune scene loading, rendering, idle work and memory release. Include repeated floor changes, party movement and long tactical encounters.
- **Measurable** — Repeat the baseline route and a proposed hour-long physical soak under matching brightness and power conditions. Require results within W11 limits, no crash, no runaway retained resources and no game-time advance in the background. Capture profiles and battery readings.
- **Achievable** — Proposed renderer engineer using frame timing, memory traces and a physical device in the approved tier. Requires 3.1.
- **Relevant** — R3 keeps extended play responsive without losing state during thermal stress.
- **Time-bound** — W13, after prerequisites clear. Allow 8–24 active hours through verification.
- **Execution** — Rank hot paths, adjust caching and idle behavior, repeat warm and cold runs and compare latency percentiles and energy per unit time.

### 3.4 · Recover under storage and process pressure

- **Specific** — Add explicit low-space and recovery behavior for saving, importing, staging content and waiting for the DM. Keep the last coherent generation and a clear retry path.
- **Measurable** — On disposable storage, deny writes, fill the staging allocation and force-stop during each operation. Require no false success, no lost verified turn and a single commit after freeing space. Record free-space readings and state hashes.
- **Achievable** — Proposed reliability tester using isolated Android storage and fault injection. Requires 2, 3.1, 3.2.
- **Relevant** — R3 prevents a storage fault from silently resetting a campaign.
- **Time-bound** — W14, after prerequisites clear. Allow 5–14 active hours through verification.
- **Execution** — Use bounded test allocations, hit each write boundary, reclaim the test allocation, relaunch, retry and compare the current decision.

## 3 · Accept the supported device matrix

**Integration** — Proposed device QA lead in W15. Allow 4–10 active hours including checks. Requires 3.1, 3.2, 3.3, 3.4.

Run the frozen route under normal load, reconnect, background recovery and reduced free space. Compare settings and resource use against W11 on each supported tier.

**Acceptance** — Pass when every supported tier meets its recorded limits, offline decisions remain recoverable and physical measurements support the battery claim. Save the matrix with any unsupported profiles and reasons.

### 4.1 · Exercise the update inbox safely

- **Specific** — Verify folder selection, foreground detection, manual scan, single-file fallback, candidate ordering and the explicit installation prompt in an isolated Android inbox.
- **Measurable** — Try revoked access, partial files, wrong signers, older versions and two valid updates. Require an actionable status, selection of the highest eligible update and no installation without a tap. Record the inbox cases.
- **Achievable** — Proposed Android tester using the current updater and disposable fixture packages. Requires 2, 3.
- **Relevant** — R4 ensures a received installer is discoverable without broad storage access.
- **Time-bound** — W16, after prerequisites clear. Allow 4–10 active hours through verification.
- **Execution** — Change grants, vary file arrival order, resume the app, try the file picker and compare the offered version with each expected result.

### 4.2 · Freeze the release payload and identity

- **Specific** — Prepare a release manifest with both Android version fields raised, the unchanged package identity, signer fingerprint, WebView origin, storage keys and expected offline game digest.
- **Measurable** — Rebuild from the same inputs twice and inspect the embedded assets. Require identical game bytes, the expected certificate and IDs, no private material or retired controls, and only required permissions. Save an allowlist and digest report.
- **Achievable** — Proposed build maintainer using the existing manifest, local signing setup and package inspection tools. Confirm key availability without exposing it. Requires 1, 2, 3, 4.1.
- **Relevant** — R4 makes upgrade compatibility and the exact tested game verifiable.
- **Time-bound** — W17, after prerequisites clear. Allow 3–9 active hours through verification.
- **Execution** — Compare with the last delivered version, rebuild the HTML, run `bash private/android/build.sh` locally, inspect package contents and freeze the candidate. Reopen affected checks after changes.

### 4.3 · Prove replacement and cleanup

- **Specific** — Exercise clean installation, cancellation, replacement and interrupted cleanup on test-signed copies of the frozen HTML. Include an old Bell Lane save and a long private-test fixture.
- **Measurable** — Cancel once and approve once. Require the cancelled candidate to remain, the installed version to match and the same decisions and preferences to resume. Verify cleanup removes only eligible files and leaves unrelated or read-only files alone. Capture hashes and the file list.
- **Achievable** — Proposed Android QA engineer using two isolated profiles, matching disposable signers and the documented installer checks. Requires 4.1, 4.2.
- **Relevant** — R4 keeps progress intact while removing eligible old installers.
- **Time-bound** — W18, after prerequisites clear. Allow 5–14 active hours through verification.
- **Execution** — Stage old, new and unrelated files, compare before and after each installer result, force-stop during cleanup and verify the next scan is safe.

### 4.4 · Rehearse release and recovery

- **Specific** — Prepare a final verification report and recovery guide for a failed delivery, incompatible install, interrupted restore or rejected content revision. Include the exact test commands and candidate digests.
- **Measurable** — Run the offline suite, the supported Android checks and mock sender failures. Require every blocking check to pass against the frozen bytes, a usable prior play after each rejected operation and no live share during rehearsal. Record logs and any remaining limitations.
- **Achievable** — Proposed release tester using the staged APK, `bash tests/independent.sh --browser`, `python3 -B tests/push.py` and the Stage 8 rehearsal routes. Requires 4.2, 4.3.
- **Relevant** — R4 allows a controlled retry without a duplicate transfer or a destructive reinstall.
- **Time-bound** — W19, after prerequisites clear. Allow 4–12 active hours through verification.
- **Execution** — Repeat both complete-play checks on isolated content, verify restoration, simulate ambiguous submission and compare the recovery steps to the observed sender behavior.

## 4 · Approve the release candidate

**Integration** — Proposed release reviewer in W20. Allow 3–7 active hours including checks. Requires 4.1, 4.2, 4.3, 4.4.

Match the inbox, package, installer lifecycle and recovery reports to one candidate. Cross-check hashes, supported profiles, version progression, backup instructions and the private-content boundary.

**Acceptance** — Pass when the tested game matches the signed local package, all mandatory checks pass and the release checklist identifies the one configured destination. Save the go or hold decision and its evidence before delivery.

## root · Deliver the private Android release

**Integration** — Proposed release maintainer in W21. Allow 2–6 active hours including checks. Requires 1, 2, 3, 4.

Reconcile onboarding, restore, device and update acceptance. Check prior transfer status. For the finished version, run `bash android/release.sh` once under the standing phone-delivery instruction. Verify the resulting signer and embedded game again. Save final APK and HTML hashes and concise player directions.

**Acceptance** — Pass when all four integrations pass, the final build matches the tested bytes and KDE Connect reports VERIFIED or SUBMITTED. Record the exact outcome and any independent phone receipt or installation evidence separately. If blocked, retain the signed APK and investigate before retrying.

## Decisions and continuation

- **Revision 1** — The original schedule covers a full-campaign release. The local test release has independent evidence below. The Stage 8 handoff gates implementation. Start with 1.1 once it passes. Use `python3 -B tests/remaining-trees.py` to recheck dependencies when updating the record.
- **Unresolved inputs** — Confirm portable save protection at W7, support tiers, physical hardware and performance limits at W11, and the current production identity at W17. Preserve valid independent results while a device or decision is unavailable. Record the condition that will unblock each affected check.
- **Delivery semantics** — VERIFIED requires a matching destination hash. SUBMITTED records only acceptance of the share. Check for receipt before considering a retry. Leave Android installation to the player. A transfer outcome does not establish that a player installed or enjoyed the build.

## Independent work · 0.16

The release mechanics are independently exercised on the public app while the full campaign remains unavailable. The encrypted export includes only one play with its checkpoint and history. There is no content payload or remembered passphrase in the export. Restore requires an exact content revision. In 0.16 a conflicting backup is explicitly restored to a new identity after replay, preserving both copies. Twelve slots per shelf and 2 MiB per generation are bounded test limits.

The [public reader](../evidence/campaign-loading/android.log) and [tactical DM](../evidence/release/android-0.16.log) Android checks use disposable identities on offline API 35 emulators. Keep preflight measurements separate from the final asset comparison. In particular, software graphics cannot establish phone battery life or sustained frame rate. Release signatures are verified separately against the preceding signed APK.

**Delivery record** — The [issued 0.16 APK](../evidence/release/signed.log) has the same signing certificate as 0.15 and the frozen game and bytecode used in the final emulator run. [KDE Connect accepted one submission](../evidence/release/delivery.log). The earlier 0.15 release was [submitted once](../evidence/campaign-loading/delivery.log). Neither receipt nor installation was observed on the paired phone. No duplicate transfer was initiated.

## Independent work · 0.18

The [full shelf](../evidence/autoplay-next/slots.log) held twelve mixed plays, including older saves and a targeted spell. After denied, torn and unacknowledged writes, the vault recovered one active play. A stale backup could neither replace its advanced original nor create a thirteenth slot. The largest generation was 99,219 bytes against a 2,097,152-byte application limit. This measures the example data and application limits. Actual device quota and storage pressure remain unmeasured.

The [Android 35 emulator](../evidence/linked-campaign/android.log) upgraded an older board, completed the linked adventure offline and recovered the exact state after force-stops. A [clean assembly](../evidence/linked-campaign/clean.log) matched the [issued payload](../evidence/linked-campaign/signed.log). [KDE Connect](../evidence/linked-campaign/delivery.log) accepted one submission. This was a public test release. The full private campaign and device performance gates remain open.
