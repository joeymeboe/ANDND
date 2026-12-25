# Offline visual triage

Run from the project root.

```sh
python3 -B campaign/mapmaking/v2/review/visual/index.py refresh
python3 -B campaign/mapmaking/v2/review/visual/index.py import /path/to/result.json
python3 -B campaign/mapmaking/v2/review/visual/index.py import /path/to/results-directory
python3 -B evidence/production/mapmaking/review/visual/check.py
```

The tool uses Pillow from the desktop runtime or the system Python. It reads the version 2 assessment, excludes rooms with existing release authority, and verifies the exact candidate for every room with a capture. It accepts rendered visit receipts and the pinned Room Builder app and author capture formats. A visit with frames alone lacks PNG evidence. The native runtime capture has the strongest evidence. Other ties favor two widths, a matching historical comparison, and the app renderer. Prior and current views must share capture format, width and angle. Native runtime frames at different widths can also reflect different interaction states, which the manifest labels per image.

Generated output lives under `private/mapmaking/v2/review/visual/`. Read `queue.json` for current work. Each job groups at most four rooms, with at most eight images per room. Use the immutable manifest path and its SHA-256 from the queue. The numbered links are convenient entry points and can be reused on later runs. The manifest records each contact sheet, the exact input images, the image roles and the provenance hashes. Each tile is labeled to match the manifest. Identical pixels can share a tile when their roles legitimately differ. An identical angle within the same state and width, or a current image shared by different rooms, requires investigation.

A reviewer should use the contact sheet and open the original PNG when detail or layout is unclear. Report visible clipping, obstructed content, awkward overlap, framing, scale, legibility, or a regression against a comparable baseline. Use `insufficient-evidence` if the supplied capture cannot support a finding. A clear result covers the supplied images only. The manifest's `unobservedWidths` records missing viewport coverage. Visual results carry no authority over room content, controls, restore, routes or release.

A result uses the following structure. Copy the SHA-256 strings and room ID from the job in use. Choose finding codes from `issueCodes`. A clear row has an empty `findings` array. An escalation needs at least one specific observation and the digest of the scoped image that supports it. A partial job submission may omit unreviewed rooms.

```json
{
  "version": 1,
  "jobSha256": "<digest of raw manifest bytes>",
  "rows": [
    {
      "id": "<manifest room ID>",
      "scopeSha256": "<manifest room scope digest>",
      "status": "escalate",
      "findings": [
        {
          "code": "clipping",
          "note": "The right edge of the cabinet clips through the wall.",
          "imageSha256": "<digest from one image in this row>"
        }
      ]
    }
  ]
}
```

A bulk import validates every result before replacing the local review ledger. Refresh reuses a result when its scope is unchanged. Changes to selected captures, required source pins or candidate bytes require fresh evidence. The index binds to the raw assessment SHA-256 and describes each row as `queued`, `clear`, `escalate` or `missing`. Preflight problems and reviewer findings are available in each row.
