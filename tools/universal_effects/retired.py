"""Compare passive source manifests with the accepted removal fingerprints.

Never open a path from a journal row. The input to review() can come from a
clean-room build, an unpacked artifact, or a development snapshot. A negative
match does not establish current ownership or authorize a build.
"""

from dataclasses import dataclass
from hashlib import sha256
import json
from pathlib import Path
import re


ROOT = Path(__file__).resolve().parents[2]
AUDIT = ROOT / "private/architecture-audit/4.3"
# Chronological metadata only. Re-pin only after independent removal review.
JOURNALS = {
    "action-history.jsonl": "9e63c08a9f12921a68ad6f6b7ee901483223d840dddf564331ab6b9f4a4a7979",
    "inactive-delta.json": "113db27da1309702ce3e865587d908e7779045290f81e883ffe856fcea97cdc7",
    "defaults-delta.json": "31b47ae0ce3dc413c1ea4235ef9f7266ff1eaade86c8767a7ed5a4a5046c8d19",
    "final54-delta.json": "10200a310c651e76019ff5e2a6d5559b2d7a5de27db1c8b2b309d148b75c1535",
    "bell54-delta.json": "638f4f66605db153df0406b12023a96b7fb6f1520dae0afcbfc5a62a788a2f28",
    "pack54-delta.json": "720a246f0bfcb3d9394fe259dec5c291316d85bca825a1de2392af0ae1ec0a77",
    "factory54-delta.json": "1c2de26d7d4435e985682d9011910b6bca7d52d19413b7c71f7bd7724384832a",
}


def pinned(path, digest):
    if path.resolve(strict=True) != path or not path.is_file() or path.stat().st_nlink != 1:
        raise ValueError("Untrusted manifest location")
    data = path.read_bytes()
    if sha256(data).hexdigest() != digest:
        raise ValueError(f"Unverified metadata for {path.name}")
    return data


@dataclass(frozen=True)
class Retirements:
    operations: int
    paths: int
    removed: frozenset
    excluded: frozenset

    def review(self, sources):
        if not isinstance(sources, dict) or not sources:
            raise ValueError("No source inventory")
        findings = {}
        for name, digest in sorted(sources.items()):
            if (not name or Path(name).is_absolute() or str(Path(name)) != name
                    or ".." in Path(name).parts or "\\" in name or name == "."
                    or not isinstance(digest, str) or not re.fullmatch("[a-f0-9]{64}", digest)):
                raise ValueError("Invalid source record")
            if name in self.removed:
                findings[name] = "retired path"
            elif digest in self.excluded:
                findings[name] = "excluded bytes"
        return findings


def inventory():
    after = {}
    excluded = set()
    count = 0
    for filename, digest in JOURNALS.items():
        data = pinned(AUDIT / filename, digest)
        if filename.endswith(".jsonl"):
            rows = [(r["path"], r) for r in map(json.loads, data.splitlines())]
        else:
            delta = json.loads(data)
            rows = delta["changes"].items()
            if delta["actions"] != count + len(rows):
                raise ValueError("Discontinuous removal journal")
        for name, row in rows:
            excluded.add(row["before"])
            after[name] = row["after"]
            count += 1
    removed = frozenset(name for name, digest in after.items() if digest is None)
    if (count, len(after), len(removed)) != (6682, 6585, 6446):
        raise ValueError("Removal evidence no longer matches the reviewed checkpoint")
    return Retirements(count, len(after), removed, frozenset(excluded))


def opening(record=None):
    """Reconcile the immutable opening inventory. Report only public counts."""
    snapshot = ROOT / "private/universal-effects-r1/automation-checks/baseline.json"
    baseline = json.loads(pinned(snapshot, "f10ff812b1448e240cc353479baeed4e2b78c5b24a6cb307baea114e0fba4984"))
    if record is None:
        record = inventory()
    sources = baseline["sources"]
    collisions = record.review(sources)
    if collisions:
        raise ValueError(f"Stop for review of {len(collisions)} excluded inputs")
    return dict(task="1.1", baseline=baseline["digest"], inputs=len(sources),
                metadata=JOURNALS, operations=record.operations, paths=record.paths,
                removed=len(record.removed), excludedDigests=len(record.excluded),
                matches=len(collisions), authority="exact exclusion check only")


if __name__ == "__main__":
    print(json.dumps(opening(), sort_keys=True, indent=2))
