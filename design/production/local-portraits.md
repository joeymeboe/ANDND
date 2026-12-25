# Local character portraits

[Priority 4 · #9](../../TODO.md#priority-4) · [Requirements](../../ROADMAP.md#priority-4) · Brain Tree XX · Revision 1 · Accepted

Choose, preview, replace and remove a square portrait on Android. Reopening the same party restores each thumbnail. A missing image must leave the creator and campaign usable with initials.

**Existing inputs.** [Deferred portrait checklist](phone-builder.md#deferred-visual-options), [creator UI](../../game/creator-ui.js), [activity](../../android/src/io/joey/briarwick/MainActivity.java) and [document picker example](../../android/src/io/joey/briarwick/AreaDocuments.java). Reuse lifecycle handling only.

**Proposed contract.** The native picker returns one image for a pending draft or saved actor. Propose a 256 px square re-encoded thumbnail in app-private storage excluded from backups. Bind by play plus stable actor identity, with a temporary draft token before save. No originals, EXIF, paths, gallery access, external URLs or image bytes in logs, rules, exports, pairing or DM requests. Keep [model selection](shared-models.md) separate. [Build import](build-imports.md) cannot supply a portrait URL or cross-character image key.

**First acceptance case.** Give two identically named characters different images. While replacing the first image, switch to the second character before the picker returns. Discard that late result. Reopen the first character, remove its image and restart. Only the first character should show initials.

## Schedule

N = 2 and M = 2. The first branch delivers private thumbnails and the second delivers recoverable portrait controls. Each separates two independently checkable outputs. All four leaves and three integrations are expanded. Needs lists blocking completions. Linked references are available inputs.

| ID | Parent | Depth | Output | Needs | Window | Hours | Status |
|---|---|---|---|---|---|---|---|
| 1.1 | 1 | 2 | Safe import | — | W01 | 4–8 | checked |
| 1.2 | 1 | 2 | Actor storage | 1.1 | W02 | 3–6 | checked |
| 1 | root | 1 | Private thumbnails | 1.1, 1.2 | W03 | 2–3 | checked |
| 2.1 | 2 | 2 | Editor controls | 1 | W04 | 3–6 | checked |
| 2.2 | 2 | 2 | Restore and privacy | 2.1 | W05 | 3–5 | checked |
| 2 | root | 1 | Recoverable portrait controls | 2.1, 2.2 | W06 | 2–3 | checked |
| root | — | 0 | Local portraits accepted | 1, 2 | W07 | 1–3 | checked |

**Uncorrected estimate** of 18–34 active person-hours including integration and verification. Low confidence. Proposed roles share one serial schedule. Each window starts when its dependencies and owner are available and closes within its listed active hours. No deadline or budget supplied. Track access, review and environment waits separately. Elapsed duration depends on those waits and staffing.

## SMART tasks

| ID | Specific | Measurable | Achievable | Relevant | Time-bound | Execution |
|---|---|---|---|---|---|---|
| 1.1 | Provide a single Photos or Files selection and a bounded oriented square preview for the editor. | Use rotated, huge, malformed and canceled fixtures. Only valid selections yield a metadata-free square thumbnail. Record size, orientation and denial codes. | Android owner uses the existing activity and document result flow. | Protects photos and avoids hanging the editor. | W01 after kickoff | Check MIME and decode bounds, subsample, orient, crop and encode locally. |
| 1.2 | Bind staged thumbnails to the correct saved character with atomic replacement and removal. | Use identical names across two saves and two members. Simulate a failed write, stale result and missing file. Require isolation, prior-image retention on failure and fallback on absence. Record key-free outcomes. | Storage owner uses 1.1 and local play identity. Provisional actor identity must be confirmed before persisting. | Prevents one actor inheriting another photo. | W02 after 1.1 | Check identity across restore, issue a draft token, commit once and clean abandoned copies. |
| 2.1 | Add equivalent portrait and label taps, preview, crop acceptance, replace, remove and Back. | On narrow and large-text layouts one tap opens one picker, cancel keeps the prior portrait and Back preserves all unrelated draft fields. Save a control trace. | Client owner uses branch 1 through a restricted native callback. | Makes corrections predictable. | W04 after 1 | Bind pending actor and request ID, display preview, resolve once and return focus. |
| 2.2 | Render the thumbnail or initials after cold start and clean up when its owner is deleted. | Reopen, replace and remove offline. Verify no stale result and no sentinel image data, URI or metadata in outbound payloads or exported saves. Record redacted scan results. | Client owner uses 2.1 and disposable save fixtures. | Retains local privacy after restart. | W05 after 2.1 | Invalidate cached URLs, restore by actor, delete orphaned images and scan outputs. |

## Integration checks

Each owner combines the scheduled children after their evidence passes. Record the revision, comparison and exceptions before acceptance. Root review is independent.

| ID | Proposed owner | Window | Method and output | Pass condition and evidence |
|---|---|---|---|---|
| 1 | Android lead | W03 | Join picker and storage via one-use draft tokens. | A delayed callback after an actor switch writes nothing to either saved actor. Record storage diff. |
| 2 | Client lead | W06 | Join editor and reload paths on a disposable party. | A replacement persists, removal survives restart and the second member is untouched. Record a before and after sheet. |
| root | Reviewer | W07 | Exercise both Android entry points and fallback without a picker in the assembled creator. | Two same-name saves remain distinct and the privacy scan is clean. Save acceptance by operation. |

## Automation opportunities

- **1.1** Generate image fixtures and inspect output dimensions and metadata.
- **1.2** Compare synthetic thumbnail hashes across lifecycle cases.
- **1** Inject delayed callbacks automatically.
- **2.1** Replay identical input paths for both actor slots.
- **2.2** Scan fixtures for synthetic identifiers and encoded thumbnail fragments.
- **2** Capture the portrait state matrix.
- **root** Collect picker, storage and privacy receipts by revision.

**Planning check.** The coordinator uses the Brain Tree shape helper and a shared check of SMART fields, dependencies, integration windows and local links.

## Handoff

[Overnight review](../../evidence/production/spells/overnight/portraits/receipt.md). 7/7 checks accepted. Local draft and party portraits passed editor, privacy and recovery checks. The physical picker has not been tried.
