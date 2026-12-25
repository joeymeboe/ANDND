"""Synthetic playthroughs with no campaign or storage dependencies."""

from copy import deepcopy
import json
import unittest

from campaign.memory.recall import Recall
from campaign.memory.state import deadlines, rebuild, sheet


def event(seq, changes, tick=0):
    return {"seq": seq, "tick": tick, "changes": changes, "result": "ignored"}


def start():
    return event(2, {
        "pc": {"name": None, "hp": 8, "maxHp": 10, "supplies": {"gp": 5, "ropeFeet": 20}},
        "scene": {"location": "mill", "present": ["baker"], "party": ["pc"]},
        "pending": "Choose a route",
        "places": {"mill": {"doors": {"east": "locked", "west": "open"}}},
        "npcs": {"baker": {"location": "mill", "trust": {"pc": 1, "rival": 0}}},
        "items": {"key": {"holder": "baker"}, "loaves": {"holder": "pc", "count": 2}},
        "quests": {"delivery": {"status": "accepted", "reward": 2}},
        "knowledge": {"baker": ["recipe"]},
        "disclosures": {},
    })


class ReplayTests(unittest.TestCase):
    def test_travel_trade_and_offscreen_changes(self):
        events = [
            start(),
            event(3, {
                "scene": {"location": "hill", "present": []},
                "items": {"key": {"holder": "pc"}, "loaves": {"count": 1}},
                "pc": {"hp": 5, "supplies": {"gp": 4}},
                "pending": "",
            }, 10),
            event(4, {
                "npcs": {"baker": {"location": "dock", "trust": {"pc": 2}}},
                "places": {"mill": {"doors": {"east": "open"}}},
                "items": {"loaves": {"holder": None, "status": "consumed", "count": 0}},
                "quests": {"delivery": {"status": "done"}},
                "knowledge": {"pc": ["route"]},
                "disclosures": {"pc": ["route"]},
            }, 10),
            event(5, {"scene": {"location": "mill"}, "pc": {"hp": 0}}, 20),
        ]
        original = deepcopy(events)
        state = rebuild(events)
        self.assertEqual(state["scene"], {"location": "mill", "present": [], "party": ["pc"]})
        self.assertEqual(state["pc"]["hp"], 0)
        self.assertEqual(state["pc"]["supplies"], {"gp": 4, "ropeFeet": 20})
        self.assertEqual(state["npcs"]["baker"], {"location": "dock", "trust": {"pc": 2, "rival": 0}})
        self.assertEqual(state["places"]["mill"]["doors"], {"east": "open", "west": "open"})
        self.assertEqual(state["items"]["key"], {"holder": "pc"})
        self.assertEqual(state["items"]["loaves"], {"holder": None, "status": "consumed", "count": 0})
        self.assertEqual(state["quests"]["delivery"], {"status": "done", "reward": 2})
        self.assertEqual(state["knowledge"], {"baker": ["recipe"], "pc": ["route"]})
        self.assertEqual(state["disclosures"], {"pc": ["route"]})
        self.assertEqual(state["pending"], "")
        self.assertNotIn("result", state)
        state["scene"]["party"].append("baker")
        state["knowledge"]["pc"].clear()
        self.assertEqual(events, original)

    def test_nullable_values_and_explicit_deletion(self):
        state = rebuild([start(), event(3, {
            "pc": {"name": "Ash", "supplies": {"gp": {"$delete": True}}},
            "quests": {"$delete": True}, "extra": [{"nested": True}],
        }), event(4, {"pc": {"name": None}, "extra": {"note": None}})])
        self.assertIsNone(state["pc"]["name"])
        self.assertEqual(state["pc"]["supplies"], {"ropeFeet": 20})
        self.assertNotIn("quests", state)
        self.assertEqual(state["extra"], {"note": None})

    def test_replay_long_run_and_resume_independent_earlier_save(self):
        events = [start()]
        for i in range(1, 1001):
            events.append(event(i + 2, {"npcs": {"baker": {"trust": {"pc": i}}}}, i))
        prior = rebuild(events[:501])
        current = rebuild(events)
        self.assertEqual(current["npcs"]["baker"]["trust"], {"pc": 1000, "rival": 0})
        self.assertEqual(prior["npcs"]["baker"]["trust"], {"pc": 500, "rival": 0})
        self.assertEqual(current, rebuild([event(502, prior, 500), *events[501:]]))
        alternate = rebuild(events[:501] + [event(503, {"items": {"key": {"holder": "pc"}}}, 501)])
        self.assertEqual(alternate["items"]["key"]["holder"], "pc")
        self.assertEqual(prior["items"]["key"]["holder"], "baker")
        self.assertEqual(rebuild(events), current)
        self.assertEqual(rebuild([events[0]]), start()["changes"])

    def test_reject_malformed_events_and_invalid_intermediate_state(self):
        for events in (
            [], [None], [event(1, {})], [event(1, [])], [start(), event(3, None)],
            [start(), event(2, {})], [start(), event(4, {})], [start(), event(3, {}, -1)],
            [start(), event(3, {}, True)], [start(), event(3, {}, 5), event(4, {}, 4)],
            [start(), event(3, {"pc": {"hp": -1}}), event(4, {"pc": {"hp": 4}})],
        ):
            with self.subTest(events=events), self.assertRaises(ValueError):
                rebuild(events)

    def test_reject_malformed_patches(self):
        delete = {"$delete": True}
        for changes in (
            delete, {"pc": delete}, {"pending": delete}, {"scene": {"party": delete}},
            {"pc": {"hp": delete}}, {"missing": delete}, {"new": {"unknown": delete}},
            {"items": {"$delete": False}}, {"items": {"$delete": 1}},
            {"items": {"$delete": True, "other": 1}}, {"other": [delete]},
            {"other": float("nan")}, {"other": {1: "bad key"}}, {"other": (1, 2)},
            {"pc": {"hp": True}}, {"pc": {"maxHp": 0}}, {"pc": {"hp": 11}},
            {"pc": {"hp": 1.0}}, {"pending": None}, {"scene": {"location": " "}},
            {"scene": {"present": [1]}}, {"scene": {"party": ["pc", "pc"]}},
            {"scene": {"present": ["a", "a"]}}, {"scene": {"party": {}}},
            {"places": []}, {"npcs": {"": {}}}, {"quests": {"delivery": None}},
            {"items": {"new": {}}}, {"items": {"key": {"holder": ["pc", "baker"]}}},
            {"items": {"key": {"holder": None}}}, {"items": {"key": {"holder": ""}}},
            {"items": {"loaves": {"count": -1}}}, {"items": {"loaves": {"count": True}}},
            {"clocks": {"rain": {"due": True}}}, {"clocks": {"rain": {"due": -1}}},
            {"clocks": {"rain": {"due": 5, "status": "unknown"}}},
        ):
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                rebuild([start(), event(3, changes)])


class ProjectionTests(unittest.TestCase):
    def test_shared_log_preserves_witness_beliefs_when_custody_changes(self):
        opening = dict(start(), memories=[
            {"id": "belief", "kind": "belief", "text": "The baker has the key.",
             "audience": ["pc", "baker"]},
            {"id": "task", "kind": "promise", "text": "Check the lock.",
             "audience": ["pc"], "due": 5, "tags": ["private.mark"]},
        ])
        change = event(3, {
            "items": {"key": {"holder": "private.courier"}},
            "clocks": {"private.bell": {"due": 5}},
            "pc": {"gm": "private.note"},
        }, 5)
        change["memories"] = [
            {"id": "transfer", "kind": "correction", "text": "The courier took it.",
             "audience": ["baker"], "supersedes": "belief"},
        ]
        events = [opening, change]
        state = rebuild(events)
        recall = Recall(events)
        self.assertEqual(state["items"]["key"]["holder"], "private.courier")
        self.assertEqual(deadlines(state, 5)[0]["phase"], "due")
        self.assertEqual(recall.open("pc"), [{"kind": "promise", "text": "Check the lock."}])
        self.assertEqual(recall.query("baker"), [{"kind": "correction", "text": "The courier took it."}])
        player = json.dumps([sheet(state), recall.query("pc")])
        self.assertIn("The baker has the key.", player)
        self.assertNotIn("courier", player)
        self.assertNotIn("private", player)

    def test_deadlines_do_not_trigger_or_repeat_consequences(self):
        events = [start(), event(3, {"clocks": {
            "rain": {"due": 4, "details": ["clouds"]},
            "tide": {"due": 8, "status": "active"},
            "bell": {"due": 8}, "dusk": {"due": 12},
            "trip": {"due": 1, "status": "cancelled"},
        }})]
        state = rebuild(events)
        rows = deadlines(state, 8)
        self.assertEqual([(r["id"], r["due"], r["phase"]) for r in rows], [
            ("rain", 4, "overdue"), ("bell", 8, "due"), ("tide", 8, "due"), ("dusk", 12, "future"),
        ])
        rows[0]["details"].clear()
        self.assertEqual(state, rebuild(events))
        effects = {"clocks": {"rain": {"status": "completed"}}, "places": {"mill": {"wet": True}}}
        after = rebuild(events + [event(4, effects, 9)])
        self.assertEqual([r["id"] for r in deadlines(after, 20)], ["bell", "tide", "dusk"])
        self.assertTrue(after["places"]["mill"]["wet"])
        self.assertNotIn("wet", state["places"]["mill"])
        with self.assertRaises(ValueError):
            deadlines(state, False)

    def test_sheet_copies_only_reviewed_fields_and_leaf_types(self):
        public = {
            "name": None, "level": 3, "ancestry": "human", "role": "courier", "provisional": True,
            "hp": 8, "maxHp": 10, "ac": 13, "speed": 30, "passive": 12, "hitDice": ["d6"],
            "proficiency": 2, "stats": {"str": 12}, "skills": {"perception": 2},
            "saves": {"wis": 1, "cha": -1}, "darkvision": 0, "conditions": [],
            "lanternLit": True, "gear": ["bag"], "supplies": {"gp": 5, "ropeFeet": 20},
            "soloSafeguard": 1,
        }
        state = rebuild([start(), event(3, {"pc": public}), event(4, {"pc": {
            "id": "private", "stats": {"secret": 1}, "skills": {"secret": 2},
            "saves": {"secret": 3, "dex": {"gm": "private"}},
            "supplies": {"hidden": 4, "oilFlasks": ["private"]},
            "gear": ["bag", {"id": "private"}], "conditions": [{"hidden": True}],
        }})])
        projection = sheet(state)
        self.assertEqual(projection, public)
        projection["gear"].append("apple")
        projection["stats"]["str"] = 20
        self.assertEqual(sheet(state), public)
        state["pc"]["role"] = {"secret": "private"}
        self.assertNotIn("role", sheet(state))
