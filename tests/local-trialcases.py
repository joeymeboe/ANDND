"""Offline reviewer proof. No model, shared ledger, worker bundle or trial results."""
import csv
from hashlib import sha256
from inspect import getsource
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from tools.local_agents import dispatch, isolate, trialcases
from tools.local_agents.proposals import digest


# Independent control implementations. Expected outputs are literal fixtures.
def subject_packet(data):
    for row in data["rows"]:
        if row.get("spell") != data["spell"] or row.get("status") != "failed":
            continue
        keys = ("spell", "subject", "evidence")
        if all(isinstance(row.get(k), str) and row[k] for k in keys):
            return {k: row[k] for k in keys}


def cancel_repro(data):
    for i, (ticket, event) in enumerate(data):
        if event == "debit":
            history = [e for t, e in data[:i] if t == ticket and e != "preview"]
            if history[-3:] == ["open", "cancel", "apply"]:
                return [[ticket, e] for e in history[-3:]]


def preview_delta(data):
    for i, row in enumerate(data):
        if row["phase"] == "outcome":
            previous = next((r for r in reversed(data[:i]) if r["cast"] == row["cast"]), None)
            if previous and previous["phase"] == "preview" and previous["cost"] != row["cost"]:
                return dict(cast=row["cast"], preview=previous["cost"], outcome=row["cost"])


def focus_fixture(data):
    seen = []
    for event in data["events"]:
        if event in ("cancel", "cast"):
            confirmed = "prompt" in seen and "confirm" in seen
            missing = event == "cast" and data["old"] is not None and not confirmed
            changed = event == "cast" and not missing
            return dict(focus=data["new"] if changed else data["old"],
                        slots=data["slots"] - int(changed), missing=missing)
        if event == "prompt":
            seen = []
        seen.append(event)


def evidence_pair(data):
    rows = [r for r in data["rows"] if r[1] == data["revision"]]
    for i, (run, rev, kind, ref) in enumerate(rows):
        for prev_run, _, prev_kind, prev_ref in reversed(rows[:i]):
            if prev_run == run and prev_kind != kind:
                return [ref, prev_ref] if kind == "reader" else [prev_ref, ref]


def replay_diff(data):
    want, got = data["expected"], data["actual"]
    return dict(missing=[x for i, x in enumerate(want) if want[:i].count(x) >= got.count(x)],
                extra=[x for i, x in enumerate(got) if got[:i].count(x) >= want.count(x)])


def replay(commands, corrected):
    active = set()
    debits = []
    for ticket, event in commands:
        if event == "open":
            active.add(ticket)
        if event == "cancel" and corrected:
            active.discard(ticket)
        if event == "apply" and ticket in active:
            debits.append(ticket)
    return debits


def main():
    specs, held = trialcases.build(), trialcases.holdouts()
    assert list(specs) == list(held) == [f"J{i:02}" for i in range(3, 9)]
    assert len({spec["task"] for spec in specs.values()}) == 6
    assert digest(specs) == digest(trialcases.build()) and digest(held) == digest(trialcases.holdouts())
    with (ROOT / "evidence/production/spells/engine-v3/review.csv").open(newline="") as index:
        direct = {r["ID"] for r in csv.DictReader(index)
                  if r["Adapter"] == "direct" and r["Private decision"] == "true"
                  and r["Scene review"] == "subject-review" and r["Next review"] == "scene rules"}
    assert len(direct) == 80
    for case, _ in specs["J03"]["cases"] + held["J03"]:
        assert case["spell"] in direct and all(r["spell"] in direct for r in case["rows"] if "spell" in r)

    seen = set()
    proof = {}
    references = (subject_packet, cancel_repro, preview_delta, focus_fixture, evidence_pair, replay_diff)
    for (key, spec), reference in zip(specs.items(), references, strict=True):
        dispatch.validate(spec)
        name = spec["function"]
        size = len((spec["brief"] + spec["source"]).encode())
        assert name == reference.__name__ and size <= 1250
        assert spec["model"] == "30b" and spec["task"].startswith("v2-")
        assert held[key] and digest(spec) == digest(json.loads(json.dumps(spec)))
        pairs = spec["cases"] + held[key]
        args = []
        for pair in pairs:
            assert isinstance(pair, list) and len(pair) == 2 and digest(pair[0]) not in seen
            seen.add(digest(pair[0]))
            args.append(pair[0])
        expected = [pair[1] for pair in pairs]
        actual = isolate.evaluate(getsource(reference), name, args)
        assert digest(actual) == digest(expected), key
        if key == "J04":
            for commands in filter(bool, actual):
                assert replay(commands, False) == [commands[0][0]] and replay(commands, True) == []
        row = dict(bytes=size, checks=len(spec["cases"]), held=len(held[key]),
                   spec=digest(spec), withheld=digest(held[key]))
        if key in ("J07", "J08"):
            original = isolate.evaluate(spec["source"], name, args)
            failures = [digest(a) != digest(b) for a, b in zip(original, expected, strict=True)]
            assert failures[:2] == [True, False] and any(failures[2:]) and not all(failures[2:])
            row.update(seeded=True, failed_original=sum(failures), original=digest(original))
        proof[key] = row
    print(json.dumps(dict(cases=proof, specs=digest(specs), holdouts=digest(held),
                          combined=digest([specs, held]), reference_count=len(seen),
                          test=sha256(Path(__file__).read_bytes()).hexdigest(),
                          source=sha256(Path(trialcases.__file__).read_bytes()).hexdigest()), sort_keys=True))


if __name__ == "__main__":
    main()
