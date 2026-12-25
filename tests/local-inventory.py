"""Offline regression checks for local agent V2 1.1, J01 and J02."""
import csv
import hashlib
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from tools.local_agents import inventory as inv


def full_index():
    report = inv.build(ROOT)
    assert not report["exceptions"], report["exceptions"]
    assert json.loads(json.dumps(report)) == report == inv.build(ROOT)
    assert not report["eligible"]
    counts = report["counts"]
    assert counts["ids"] == 479 and counts["groups"] == 157 and counts["operations"] == 98
    assert counts["unresolved"] == 320 and counts["cases"] == 12378
    assert counts["held"] == 1011 and counts["held_ids"] == 296 and counts["scene_and_held"] == 194
    assert counts["overlaps"] == 0
    groups = report["groups"]
    with (ROOT / inv.V3 / "review.csv").open(newline="") as f:
        sheet = {r["ID"]: r for r in csv.DictReader(f)}
    assert sorted(item for g in groups for item in g["ids"]) == sorted(sheet)
    for g in groups:
        assert not g["eligible"] and g["exclusions"] and g["source"] == report["revision"]
        assert g["consumer"] == sorted({f"spells/6.{int(sheet[i]['Level']) + 1}" for i in g["ids"]})
        assert all(node in report["schedule"] for node in g["consumer"])
        assert sum(int(sheet[i]["Scene and rank keys"]) for i in g["ids"]) == g["cases"]
        for item in g["ids"]:
            row = sheet[item]
            assert (g["next"], g["adapter"], g["decision"], g["blockers"]) == (
                row["Next review"], row["Adapter"], row["Private decision"] == "true", row["Scene review"].split())
    assert len(groups[0]["ids"]) == 80 and groups[0]["blockers"] == ["subject-review"]
    assert report["held_example"] == {"id": "acid-splash", "reason": "setting-option", "held": 2}
    rows = {r["id"]: r for r in report["reader"]}
    assert len(rows) == 22 and sum(r["cases"] for r in rows.values()) == 618
    assert set(rows) == {item for item, row in sheet.items()
                        if row["Adapter"] == "direct" and row["Next review"] == "reader and replay"}
    assert {k for k, v in rows.items() if v["disputed"]} == {
        "barkskin", "blur", "darkvision", "see-invisibility"}
    assert all(v["archive"] == "verified" and v["inputs"] == "stale" for v in rows.values())
    assert rows["stoneskin"]["reader"] == rows["stoneskin"]["replay"] == "stale"
    assert counts["reader_status"] == counts["replay_status"] == {"missing": 21, "stale": 1}
    assert {d["path"] for d in report["reader_changes"]} == {
        "campaign/session-desktop40.cjs", "campaign/session-journal40.cjs"}
    return report


def drift(report):
    original = inv._read
    csv_file = inv.V3 + "review.csv"
    changed = original(ROOT, csv_file).replace(b'"direct"', b'"wrong"', 1)
    assert changed != original(ROOT, csv_file)
    # An updated CSV and its own rewritten checksum sheet cannot re-pin the review.
    altered = {csv_file: changed, inv.PLAN: None}
    with patch.object(inv, "_read", lambda root, path: altered[path] if path in altered else original(root, path)):
        failed = inv.build(ROOT)
        assert "stale " + csv_file in failed["exceptions"] and not failed["groups"]
        assert any(inv.PLAN in err for err in failed["exceptions"])
        assert not failed["eligible"] and failed["revision"] != report["revision"]
        altered[inv.V3 + "SHA256SUMS"] = b"0" * 64 + b"  review.csv\n"
        assert "stale " + inv.V3 + "SHA256SUMS" in inv.build(ROOT)["exceptions"]
    with patch.object(inv.catalog, "scan", return_value={"units": []}):
        failed = inv.build(ROOT)
        assert "missing schedule spells/6.3" in failed["exceptions"]
        assert all(not group["eligible"] and "source conflict" in group["exclusions"]
                   for group in failed["groups"])
    # Check the structural join independently of the checksum rejection.
    s = inv.Snapshot(ROOT)
    raw = {name: s.read(inv.V3 + name) for name in
           ("handoff.json", "report.json", "access-v3.json", "catalog.ndjson")}
    s.sources[csv_file] = hashlib.sha256(changed).hexdigest()
    raw["review.csv"] = changed + changed.splitlines(keepends=True)[1]
    inv._join(s, raw)
    assert "duplicate CSV ID acid-splash" in s.errors and any(e.startswith("conflicting row ") for e in s.errors)


def proof_states():
    def sha(b):
        return hashlib.sha256(b).hexdigest()

    with TemporaryDirectory() as tmp:
        root = Path(tmp)
        reader = root / "reader"
        folder = root / inv.SPELLS / "8.2/r6-reader"
        folder.mkdir(parents=True)
        receipt = b"synthetic isolated observation"
        manifest = (sha(b"version A") + "  reader\n").encode()
        (folder / "receipt.md").write_bytes(receipt)
        (folder / "inputs.sha256").write_bytes(manifest)
        pins = {"8.2/r6-reader/receipt.md": sha(receipt), "8.2/r6-reader/inputs.sha256": sha(manifest)}
        prior = {"stoneskin": dict(refs=list(pins), status="partial", keys=[], node="6.5")}

        def check(expected):
            rows, _ = inv._reader(inv.Snapshot(root), list(prior), prior, pins, [])
            assert rows[0]["reader"] == rows[0]["replay"] == expected
            assert rows[0]["archive"] == "verified"

        check("missing")
        reader.write_bytes(b"version A")
        check("verified")
        reader.write_bytes(b"version B")
        check("stale")
        reader.unlink()
        reader.symlink_to(folder / "receipt.md")
        check("missing")


if __name__ == "__main__":
    result = full_index()
    drift(result)
    proof_states()
    print(json.dumps({"counts": result["counts"], "tests": "join, conflict, pins, schedule, proof and links passed"}))
