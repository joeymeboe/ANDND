"""Play the prepared Last Ferry records. This is a fixture-specific check, for this miniature only.

Inputs to the scenarios and expected outcomes are transcribed independently
from source.md. Only the base edition and these action types are supported.
"""
import json
from copy import deepcopy
from pathlib import Path


def require(ok, message):
    if not ok:
        raise AssertionError(message)


def run(package):
    original = deepcopy(package)
    records = {r["id"]: r["data"] for r in package["records"]}
    quest, token = records["quest.ferry"], records["item.token"]
    clock, ladder = quest["clock"], records["route.ladder"]
    show, ring, divert = (records["event." + k] for k in ("show", "ring", "divert"))
    signal = records[show["fact"]]
    starts = [k for k, v in records.items() if v.get("start") is True]
    results = []
    checks = 0

    def check(ok, label):
        require(ok, label)
        results.append(label)

    check([s["id"] for s in package["sources"] if s["enabled"]] == ["book"]
          and starts == ["place.pier"] and quest["initial"] == "waiting"
          and clock == {"unit": "tide tick", "start": 0, "advance": "explicit",
                        "step": "positive integer", "otherActionsCost": 0, "deadline": 3, "priority": "deadline first"}, "Base edition and tide clock")
    check(all(e["clockOf"] == "quest.ferry" for e in (show, ring, divert))
          and [e["trigger"] for e in (show, ring, divert)] == ["show", "ring", "deadline"]
          and show["window"] == ring["window"] == "before" and divert["window"] == "at or crossing"
          and show["effect"] == "teach presenter" and signal["recipient"] == "presenter"
          and show["fact"] == ring["match"] == "fact.signal" and signal["reveal"] == "event.show"
          and show["requiresHeld"] == "item.token" and show["to"] == "npc.tess"
          and show["repeat"] == "idempotent per presenter" and ring["repeat"] == divert["repeat"] == "once",
          "Event links, windows, recipients and repetition")

    check(ladder["actors"] == "any" and ladder["fixed"] and token["visibility"] == "plain sight"
          and token["takeableBy"] == show["actor"] == "traveler", "Ladder and token permissions")

    def fresh():
        return dict(revision=package["revision"], places=dict.fromkeys(("A", "B"), starts[0]),
                    tick=clock["start"], ferry=quest["initial"], holder=token["at"],
                    knows=list(signal["initialKnowers"]), endings=[], receipts={})

    def view(state, actor):
        here = state["places"][actor]
        seen = [records[here]["name"]]
        if ladder["sight"]:
            seen.append(records[ladder["to"] if here == ladder["from"] else ladder["from"]]["name"])
        hints = ["Climb"] if ladder["visibleAtBothEnds"] else []
        journal = []
        if actor in state["knows"]:
            journal.append(" ".join(signal["pattern"]))
            if here == ring["at"] and state["ferry"] == ring["requires"]:
                hints.append("Use learned signal")
        return dict(seen=seen, hints=hints, journal=journal)

    def apply(state, request_id, action):
        if request_id in state["receipts"]:
            require(state["receipts"][request_id] == action, "Conflicting request ID")
            return
        actor, verb, *args = action.split()
        here = state["places"][actor]
        before = state["tick"] < clock["deadline"]
        outcome = None
        if verb == "advance":
            ticks = int(args[0])
            require(ticks > 0, "Advance needs a positive number of ticks")
            state["tick"] += ticks
            if before and state["tick"] >= clock["deadline"] and state["ferry"] == divert["requires"]:
                outcome = divert["effect"]
        elif verb == "take":
            if state["holder"] == here and token["takeable"]:
                state["holder"] = actor
        elif verb == ladder["mode"]:
            if here == ladder["from"]:
                state["places"][actor] = ladder["to"]
            elif here == ladder["to"] and ladder["twoWay"]:
                state["places"][actor] = ladder["from"]
            state["tick"] += ladder["ticks"]
        elif verb == show["trigger"]:
            if (before and here == show["at"] == records[show["to"]]["at"]
                    and state["holder"] == actor and actor not in state["knows"]):
                state["knows"].append(actor)
                if token["consumedOnShow"]:
                    state["holder"] = None
        elif verb == ring["trigger"]:
            if (before and here == ring["at"] and state["ferry"] == ring["requires"]
                    and (not ring["requiresKnowledge"] or actor in state["knows"])
                    and args == records[ring["match"]]["pattern"]):
                outcome = ring["effect"]
        else:
            raise AssertionError("Unsupported action " + action)
        if outcome:
            state["endings"].append(outcome)
            state["ferry"] = outcome
        state["receipts"][request_id] = action

    def play(*actions):
        """Advance two copies in parallel. Reload one after every action and retry its last request."""
        nonlocal checks
        live, resumed = fresh(), fresh()
        for i, action in enumerate(actions):
            apply(live, str(i), action)
            apply(resumed, str(i), action)
            resumed = json.loads(json.dumps(resumed))
            apply(resumed, str(i), action)
            require(live == resumed, f"Reload or duplicate changed {action} at step {i}")
            require(len(live["endings"]) <= 1, "Repeated ending")
            checks += 1
        return live

    def private(state, actor, room):
        # Exact serialized allowlist also rejects hidden fields, raw IDs and hint text.
        raw = json.dumps(view(state, actor), sort_keys=True)
        return raw == json.dumps({"seen": [room], "hints": ["Climb"], "journal": []}, sort_keys=True)

    collision = fresh()
    apply(collision, "req", "A take")
    snapshot = deepcopy(collision)
    try:
        apply(collision, "req", "B take")
    except AssertionError as exc:
        check(str(exc) == "Conflicting request ID" and collision == snapshot,
              "Reused request with another actor rejected without mutation")
    else:
        raise AssertionError("Unexpected request ID reuse")

    untouched = fresh()
    check(untouched["knows"] == ["npc.tess"] and private(untouched, "A", "Pier")
          and private(untouched, "B", "Pier"), "Only Tess starts informed")
    taken = play("A take", "A take", "B take", "B show")
    check(token["unique"] and token["quantity"] == 1 and taken["holder"] == "A"
          and taken["knows"] == ["npc.tess"], "Exclusive custody, no hint on pickup or empty-handed show")
    check(private(play("A take", "A climb", "A show"), "A", "Bell loft")
          and private(play("A take", "A advance 3", "A show"), "A", "Pier"),
          "No teaching at wrong place or expired deadline")
    pier = play("B take", "B advance 2", "B show")
    check(pier["knows"] == ["npc.tess", "B"] and private(pier, "A", "Pier")
          and view(pier, "B")["journal"] == ["short short"], "Only the presenter learns at tick 2")
    learned = ["A take", "A show", "A show", "A climb"]
    shared = play(*learned, "B climb")
    check(shared["holder"] == "A" and shared["knows"] == ["npc.tess", "A"]
          and view(shared, "A") == {"seen": ["Bell loft"], "hints": ["Climb", "Use learned signal"],
                                     "journal": ["short short"]}
          and private(shared, "B", "Bell loft"), "Private pattern and hints, no raw bystander leak")
    back = play(*learned, "A climb", "B take")
    check(back["places"]["A"] == "place.pier" and back["tick"] == 0 and back["holder"] == "A"
          and view(back, "A")["seen"] == ["Pier"], "Two-way ladder, fog both ways, no time or token reset")
    correct = "A ring short short"
    check(play(correct, "A climb", "A ring long")["ferry"] == "waiting", "Wrong site and rhythm fail")
    guess = play("A climb", correct)
    check(guess["ferry"] == "arrived" and guess["knows"] == ["npc.tess"], "Manual guess without teaching")
    after = play("B take", "A climb", correct, "B show")
    check(after["ferry"] == "arrived" and after["knows"] == ["npc.tess", "B"],
          "An early arrival does not shorten the teaching window")
    before = play(*learned, "A advance 2", correct)
    early = play(*learned, "A advance 2", correct, correct, "A advance 1")
    check(before["tick"] == 2 and before["ferry"] == "arrived" and early["endings"] == ["arrived"]
          and early["tick"] == 3 and early["ferry"] == "arrived",
          "Tick 2 succeeds once, fresh repeat and later deadline cannot change arrival")
    late = play(*learned, "A advance 3", correct)
    jump = play("B advance 2", "B advance 2", "B advance 1")
    check(late["endings"] == jump["endings"] == ["diverted"] and jump["tick"] == 5,
          "Deadline first at tick 3, crossing and inaction divert exactly once")
    check(untouched == fresh() and untouched["holder"] == "place.pier" and untouched["tick"] == 0
          and package == original, "Separate saves and immutable campaign input")
    results.append(f"{checks} action checkpoints matched after JSON reload and duplicate delivery")
    return results


if __name__ == "__main__":
    for result in run(json.loads(Path(__file__).with_name("package.json").read_text(encoding="utf-8"))):
        print("PASS", result)
