# Optional campaign downloads

> **Superseded for implementation and approval.** The pilot used an independent host and limited party. Retain grant checks and existing data without reactivating pilot gameplay. Follow the [current architecture audit](../../design/production/architecture-audit.md). Preserve historical observations and save compatibility.

Use the project checkout on the paired desktop. Publishing data and allowing a playable campaign are separate actions. New installations start with no active content. Preserve the identities, permissions, data and class awards of existing saves.

1. Review the bundle and the independent host policy. Store each input as its own owner-only JSON file. The client cannot supply approval. From the project root run `node campaign/content-packs/publish.cjs publish BUNDLE POLICY`. Record the returned set digest.
2. Keep the existing approved sets and separate grant history available for recovery. Never enroll a phone with a test identity. Hold activation until the shared game reads approved data and verifies the exact set before switching.
4. To return the default to a retained set, activate its digest. Use `node campaign/content-packs/publish.cjs withdraw SET` only for an intentional withdrawal. Retain data and authorization for existing saves. A journal backup alone omits separate content objects.

Historical pilot coverage was limited to an open area and sample party. Its grant cannot authorize imports into the House or a separate gameplay runtime.
