"""Find differences between the reviewed source and the effective payload.

Inspection only. Never materialize a patch, build a worker or open a save.
The public output contains neither patch text nor archived source.
"""

import argparse
from hashlib import sha256
import json
import runpy

from retired import ROOT, inventory, opening, pinned


REVIEW = {
    "tools/automation_checks/effect.py": "77a8455cbc0ee6ecfe3a3588db73b995e8ea8d5092f780cd3cae0f43af5dddd2",
    "campaign/offline/runtime/bundle.cjs": "473d28b44600057cd5d8fc7e18697c1b2e6a362afc5bbcc091096bce1cc856b0",
    "campaign/offline/runtime/reader41.json": "2c30b3a51b8c652f63eae430895d4f069c2c4daf46afbd7311afefbaa7bcbfc1",
    "campaign/offline/runtime/reader53.json": "a0f20c99eedb3725b5dbf936d9d1d085d695bd0197b5995bead7e431d77418aa",
    "campaign/offline/release/candidate.cjs": "b81252815b09bd08c5a277e444d6d4c04526590d4865ef44e93e36311d98fe05",
    "campaign/offline/release/stage.cjs": "09cf63a5aca07fbcace63fd1caae21c40bec3a9624b06c45bbd069cf55df9a12",
    "tools/release/delta.cjs": "cda245a715a718afaffa4c5dfac6a177ec46dcba39d2b67423e402570811dc18",
    "tools/architecture_audit/guidance/gate.cjs": "bae2c4b05d5b88b546e3edc1e89ecec998b4f66735f9398676491b0b14f36a07",
}
SIGNED = "787a943d690931851f6f4a2bee574e0825d642b0b0450dfc20c83aa13150899d"
MANIFEST = "647ebf8ee14e243b32b2b2004f2945c311421978c67ac60a9929c1c60d6d78ea"


def assess(sources, outputs, original, changes):
    """Compare identities only. An override does not remove a dormant edit recipe."""
    alterations = {}
    for name, rule in sorted(original.items()):
        if isinstance(rule, str):
            continue
        if set(rule) != {"edits", "source", "sha256"} or not rule["edits"]:
            raise ValueError("Unknown generation policy for " + name)
        active = (name not in changes and sources.get(name) == rule["source"]
                  and outputs.get(name) == rule["sha256"] and rule["sha256"] != rule["source"])
        alterations[name] = dict(source=rule["source"], emitted=rule["sha256"],
                                 edits=len(rule["edits"]), witnessed=active)
    differences = {name: outputs.get(name) for name, digest in sources.items()
                   if name not in alterations and outputs.get(name) != digest}
    generated = sorted(set(outputs) - set(sources))
    return dict(excludedRecipes=alterations, otherTransforms=differences, generated=generated)


def compare():
    # Validate inert receipts with the project's metadata checker. Do not use
    # any controller, assembler, signing key or deployed directory.
    data = {k: pinned(ROOT / k, v) for k, v in REVIEW.items()}
    trust = json.loads((ROOT / "tools/architecture_audit/guidance/trust.json").read_bytes())
    if trust.get("enrolledSigned") != SIGNED:
        raise ValueError("Enrolled candidate changed. Refresh independent review.")
    review = ROOT / "private/release174"
    pinned(review / "review/signed.json", SIGNED)
    receipt = json.loads(pinned(review / "desktop/candidate.json", MANIFEST))
    digest, sources = runpy.run_path(str(ROOT / "tools/automation_checks/effect.py"))["candidate"](174)
    outputs = receipt["inventory"]
    if sha256(json.dumps(outputs, separators=(",", ":")).encode()).hexdigest() != digest:
        raise ValueError("Unbound effective inventory")
    denied = inventory()
    if denied.review(sources) or denied.review(outputs):
        raise ValueError("Retired source or output in candidate")
    for name, expected in sources.items():
        if not name.startswith(("campaign/", "game/")):
            raise ValueError("Unexpected input root")
        pinned(ROOT / name, expected)
    rules = [json.loads(data["campaign/offline/runtime/reader" + n + ".json"]) for n in ("41", "53")]
    comparison = assess(sources, outputs, *rules)
    return dict(task="1.1", snapshot=opening(denied), version=174, manifest=MANIFEST, signedReceipt=SIGNED,
                reviewedInputs=REVIEW, sources=len(sources), outputs=len(outputs), desktopDigest=digest,
                **comparison)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--report-only", action="store_true", help="inventory without an eligibility decision")
    args = parser.parse_args()
    result = compare()
    print(json.dumps(result, sort_keys=True, indent=2))
    if not args.report_only and any(result[k] for k in ("excludedRecipes", "otherTransforms", "generated")):
        raise SystemExit("HELD: independent producer review and clean assembly required")
