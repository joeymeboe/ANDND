# Private GitHub migration and Windows development

Brain Tree XX revision 1. Plan and execute. Four branches at two levels separate repository selection, Android Studio, shared game assets and delivery. All 16 SMART leaves and 5 integration nodes are specified. Root at depth 0 owns branches 1–4 at depth 1. Each dotted task is a leaf at depth 2 under its first number. The tables are the index, dependencies and execution record.

## Outcome and constraints

Joey can clone the private ANDND repository on Windows, open its root in Android Studio, edit code and build the actual ANDND client for a local emulator. A debug build is separate from the installed playtest and cannot publish or inherit its saves. Development requires no production device secrets. Keep the existing Linux project, identity, Android manifest, release engine, signing path, tests, recovery materials and ZeroTier delivery operational. No phone update, credential changes, live service tests, production data migration or deletions.

Use the present checkout and version 0.170 as the reference. No history is visible in this checkout. Verify that before import. Select reviewed source, assets, tests, automation, documentation and reusable data. Never send private directories, licensed source books, player content, local agents' models or running services, generated builds, developer credentials or a virtual device. Provisional remote owner pending identity resolution, private repository ANDND with main as the proposed default. Check write access and visibility before sending any material. Keep an independently recoverable local commit if remote authorization is missing.

## Interfaces and schedule

S prepares the portable Git selection and checks. G owns the root Gradle wrapper, Android app module and Windows steps. A owns the portable Node asset producer. Chat 1 owns this tree, acceptance, Git and delivery. G runs `node tools/studio/assets.cjs <output-directory>` and consumes exactly `ANDND-Play.html` and `house-worker.js` as generated assets. Use existing Java sources and resources, debug-only identity and an inert desktop target. Keep production authorization intact. Isolate optional licensed content from the clone. Use synthetic or published app evidence for comparison. Save private measurements under `private/github-migration/` and note repeated work against task IDs under `github-windows`.

Needs lists blocking completions. The interfaces above are available immediately. W1–W9 are ordered windows after the plan check. Different owners can overlap once needs are met. Within a window one owner works sequentially. All allowances are **uncorrected** active minutes, low confidence. External package downloads, account authorization and manual Windows hardware checks may add elapsed time. No deadline supplied. Keep tests focused on a fresh clone and release compatibility.

| ID | Needs | Specific | Measurable | Achievable | Relevant | Time-bound | Execution | Status |
|---|---|---|---|---|---|---|---|---|
| 1.1 | - | Inventory working source, Git state and required assets. | Record roots, sizes, history and exclusions without private contents. | S using Git and file metadata | Keep the game editable. | W1 3–7 min | Classify dependencies and report gaps. | complete |
| 1.2 | 1.1 | Supply repository ignores and byte policies. | Check ignored keys, saves, model, emulator, APK, caches and included source examples. | S with temporary Git index | Prevent accidental data disclosure. | W2 4–9 min | Verify explicit includes and exclusions. | complete |
| 1.3 | 1.2 | Check selected paths, blobs, credentials, links and Windows portability. | Report any suspect staged artifact by path, case collisions, invalid paths or oversize blobs. Resolve each before upload. | S using reusable offline checker | Safe, usable checkout. | W3 7–15 min | Exercise real and deliberately bad paths. | complete |
| 1.4 | 1.3 | Produce a reproducible selection and exclusions report. | Compare counts and surface exceptions for coordinator review. No private source payloads. | S using temporary index | Prepare first commit. | W4 4–10 min | Pass exact selection command to Chat 1. | complete |
| 2.1 | - | Resolve SDK 35, build tools and supported Gradle versions. | Record JDK, plugin, wrapper provenance and checksum evidence. | G using official sources and installed tools | Repeatable Windows setup. | W1 5–12 min | Inspect Java and SDK, pin compatible tools. | complete |
| 2.2 | 2.1 | Add Android Studio project, pinned wrapper and Windows entry point. | Wrapper loads the Android app module with a debug task. | G using cross-platform Gradle | Native Windows import. | W2 8–18 min | Configure portable source sets and generated assets. | complete |
| 2.3 | 2.2 | Isolate debug identifier, provider, network target and key. | Compare manifest, source and variants. Debug install cannot replace production or run its publisher. | G using Android tooling | Protect phones and saves. | W3 6–14 min | Inspect merged manifest and debug outputs. | complete |
| 2.4 | 2.3,3.3 | Document and exercise the actual IDE and CLI workflow. | Report build task, APK content and installer identity. Label unobserved Windows hardware separately. | G with local SDK and A outputs | Work from a new machine. | W5 7–18 min | Build debug and record Windows instructions. | complete |
| 3.1 | - | Trace existing HTML, worker, host and campaign inputs. | Identify required local files, licenses and release gates in the development path. | A using current builders | Avoid missing dependencies. | W1 4–9 min | Prove which sources are portable. | complete |
| 3.2 | 3.1 | Implement the Node debug producer using the shared game code. | Produce both required assets without external processes, keys or private checkout. | A using Node and shared code | Preserve the real game. | W2 8–20 min | Check both files and fail clearly on missing inputs. | complete |
| 3.3 | 3.2 | Verify source edits and clean asset generation. | Compare against current Android assets, document differences and show an isolated edit affects output. | A with disposable sources | Prevent stale or alternate game builds. | W3 5–12 min | Compare outputs and restore fixture. | complete |
| 3.4 | 3.3 | Check startup and separate content requirements. | Exercise local client startup and worker, document any restrictions and prove production guards unchanged. | A with offline synthetic browser if available | Playable development boundary. | W4 6–16 min | Record observed startup and content scope. | complete |
| 4.1 | - | Resolve authorized GitHub owner and inspect destination. | Confirm correct account, private visibility, no unrelated history or unexpected access before push. | Chat 1 via GitHub and CLI | Protect private project. | W1 3–8 min | Check credentials by account name only, create or reuse authorized empty destination. | blocked |
| 4.2 | 1,2,3 | Stage and commit portable source into Git with handoff instructions. | Compare staged list, licenses, expected exclusions and source fingerprints, scan final tree. | Chat 1 with S checks | One auditable import. | W6 5–14 min | Review manifest and record local commit. | in_progress |
| 4.3 | 4.2 | Validate clean checkout and preserve normal publication. | Compare clone to commit, run focused build and inspect real artifacts, verify release path and signed baseline. | Chat 1 with temporary clone and SDK | Preserve both workflows. | W7 6–18 min | Record results and reopen failed owners. | planned |
| 4.4 | 4.1,4.3 | Publish reviewed branch and confirm independent retrieval. | Remote private flag, branch commit and fresh clone tree must match. | Chat 1 via approved Git transport | Work across computers. | W8 3–9 min | Push without force and verify. On refusal retain local Git and document remedy. | blocked |

| ID | Owner and window | Integration and expected output | Acceptance evidence | Status |
|---|---|---|---|---|
| 1 | Chat 1 W5 3–8 min | Join inventory, policies and scan into safe selection. | Review files, sizes, omissions and privacy findings. | complete |
| 2 | Chat 1 W6 3–8 min | Review wrapper, Android app and documented Windows setup. | Inspect debug package, launch path, key separation and known limitations. | complete |
| 3 | Chat 1 W5 3–7 min | Compare client, worker and content assumptions to the normal game. | Review portable asset proof, release fingerprint and observed startup. | complete |
| 4 | Chat 1 W8 3–6 min | Compare destination, local Git, fresh checkout and release status. | Require private GitHub retrieval and protected publisher. | in_progress |
| root | Chat 1 W9 3–8 min | Join all four results into a Windows handoff. | Confirm link, clone, documented build, unchanged phone and consolidated automation. | in_progress |

## Progress, decisions and continuation

The structural check covered all 21 nodes, ordered dependencies and 16 leaves. Three Astra Low agents implemented the independent branches. Chat 1 reviewed the results and owns delivery.

- 1.1–1.4. A temporary index selected 4,375 source, asset, tooling and project files including the nine reusable evidence inputs. Seven unsafe staged samples were rejected. Check the final staged content with `python3 -B tools/repository/check.py`. See [scope and exclusions](../../tools/repository/README.md). The local originals remain in place.
- 2.1–2.4. Verified Gradle 8.14.8 wrapper and distribution checksums, AGP 8.9.2, SDK 35, JDK 21 and Node 22. Linux assembled the debug APK, with the shared launcher, isolated provider and debug certificate. No release variant is enabled. Native Windows IDE and device execution have not been observed. See [Windows setup](../../WINDOWS.md).
- 3.1–3.4. The development producer and isolated checks traced 376 inputs. A client edit and a worker edit each reached the correct output. Both unedited files matched the installed 0.170 APK exactly. The 390 × 844 browser check opened hero creation and started the worker with no enrolled content. A full private campaign needs separate content. No production checks were modified.
- 4.1. The connector and CLI identify different accounts. Require owner confirmation and private visibility before transferring the source.
- 4.2. The original directory had no Git history. Initialized main in place. The publisher and locally stored files stay on the enrolled computer.
