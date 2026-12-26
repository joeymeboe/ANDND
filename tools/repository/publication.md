# Android source tags

Only Chat 1, acting as the authorized release owner, can use this optional procedure. The owner flag records the existing role agreement on the shared desktop. It cannot confer permission. Respect holds, review and release restrictions. Run from the trusted Bazzite checkout. The [release runner](../release/README.md) remains the only authority on delivery. A source tag cannot publish, install, roll back or activate the app.

1. After a genuine enrolled publication, while its evidence is current, reserve the receipt locally. Replace CODE with the published Android version code. GitHub can be offline.

   ```sh
   python3 -I -B tools/repository/publication.py reserve CODE --owner chat1
   ```

   The adapter reads the runner's verified status and repeats the read-only signed review against the enrolled build and package pins. It binds the submitted APK digest, release fingerprint, versioned source inventory and previous manifest. PUBLISHED means waiting for pickup, VERIFIED means staged and INSTALLED confirms installation. The label reflects the observation at reservation. A later source transfer does not change that observation.

2. Use the normal reviewed source process for the commit that introduced the versioned manifest. Obtain its verified main operation ID. Capture can also perform the initial reservation when the original publication is still current.

   ```sh
   python3 -I -B tools/repository/publication.py capture CODE OPERATION --owner chat1
   ```

   The commit must contain the serving package ID, exact version bump, approved inputs and trust pins. The service file must match the approved pre-activation or selected bytes. The release fingerprint uses its original pre-activation form. A newer documentation commit, omitted source, development package or different APK cannot substitute. Preserve the source job and the local receipts under `private/repository/publications/CODE/`. Never commit the snapshot, package digest or approval records.

3. Review the exact source, published receipt, tag and approval digest. Only with separate authorization to send that tag, substitute the displayed digest for DIGEST. This command requires the enabled source transfer policy and a fresh destination check.

   ```sh
   python3 -I -B tools/repository/publication.py send CODE --owner chat1 --approve DIGEST
   ```

   The adapter verifies that remote main contains the source. It scans the annotated tag and target, journals a single intent, and retrieves the tag separately. Only the matching tag object and source tree can close that intent. The tag name is `android-v0.CODE`. The annotation contains the version, with no package data. A verified tag receipt describes GitHub only.

4. If the reply was lost, reconcile the same digest. This operation cannot send.

   ```sh
   python3 -I -B tools/repository/publication.py reconcile CODE --owner chat1 --approve DIGEST
   ```

   A matching tag is reused. A conflict remains held. If a pending send is confirmed absent, review the new approval digest before any separately authorized retry. When the destination is unavailable, leave the intent pending. Never change an existing tag or repeat the Android submission to resolve a Git problem.

The [offline check](test_publication.py) uses synthetic release records, a disposable bare remote and a later Windows contribution on the same history. A real adoption requires the next authorized publication. There is no background delivery action.
