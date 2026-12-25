"""Disposable combat records. The journal receives already adjudicated changes."""
from copy import deepcopy
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch
import json

from .local import Local
from .render import journal_text
from .session import commit, roll
from .test_session import set_up


def example():
    return dict(round=1, active="pc", order=["pc", "npc.host", "foe1"],
                positions={"pc": [-1, 0], "npc.host": [1, 0], "foe1": [0, 1]},
                action=True, bonus=False, reaction=True, steps=3,
                effects=["HIDDEN-EFFECT"], plan="HIDDEN-PLAN",
                engine=[{"rev": 1, "rng": 42, "old": "HIDDEN-RNG"}])


def begin():
    return dict(request="practice", inputs="Begin.", narration="The bell rings.",
                tick=1, changes={"combat": example()})


def handoff():
    return dict(request="pass", inputs="Take a step.", narration="Your host nods.",
                tick=5, rolls=["balance"],
                changes={"pc": {"hp": 6, "soloSafeguard": 0},
                         "combat": {"steps": 4, "active": "npc.host", "bonus": True,
                                    "positions": {"pc": [-1, 1]}, "effects": [],
                                    "engine": [{"rev": 2, "rng": 17}]}})


def write(db, turn, head):
    return db.operate(lambda j: commit(j, turn, head))[0]


class CombatTest(TestCase):
    def fresh(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        return set_up(Path(temp.name))

    def test_backwards_compatible_and_private_by_default(self):
        db = self.fresh()
        initial = db.load(db.db)
        self.assertNotIn("combat", initial.packet())
        self.assertNotIn("combat", initial.packet("pc"))
        self.assertNotIn("Combat", journal_text(initial))
        game = write(db, begin(), 2)
        self.assertEqual(game.packet()["combat"], example())
        player = game.packet("pc")
        self.assertEqual(player["combat"], dict(round=1, position=[-1, 0], yourTurn=True,
                                              steps=3, action=True, bonus=False, reaction=True))
        self.assertEqual(game.packet("npc.host")["combat"],
                         dict(round=1, position=[1, 0], yourTurn=False))
        self.assertNotIn("combat", game.packet("npc.absent"))
        page = journal_text(game)
        self.assertIn("3 movement steps", page)
        self.assertNotIn("bonus action", page)
        for output in [player, game.packet("npc.host"), game.packet("npc.absent"), page]:
            for key in ("HIDDEN", "npc.host", "foe1", "rng", "engine", "intent"):
                self.assertNotIn(key, json.dumps(output))
        player["combat"]["position"].clear()
        game.packet()["combat"]["engine"].clear()
        self.assertEqual(game.state["combat"], example())

    def test_invalid_saves_leave_head_and_recovery_copy_untouched(self):
        db = self.fresh()
        malformed = [
            [], {}, {"round": False}, {"round": 0}, {"active": "npc.absent"},
            {"order": []}, {"order": ["pc", "pc", "foe1"]},
            {"order": ["pc", "gm"]}, {"order": ["pc", []]},
            {"positions": {"pc": [0, 0]}},
            {"positions": dict(example()["positions"], pc=[True, 0])},
            {"positions": dict(example()["positions"], pc=[0, 1, 2])},
            {"steps": -1}, {"steps": 1.0}, {"action": 1}, {"bonus": "no"},
            {"reaction": {}}, {"effects": [{}]}, {"engine": {}}, {"engine": []},
            {"engine": [{}, {}]}, {"engine": ["not a state"]},
        ]
        for change in malformed:
            with self.subTest(case=change), self.assertRaises(ValueError):
                start = begin()
                if not change:
                    start["changes"]["combat"] = change
                else:
                    start["changes"]["combat"].update(change)
                write(db, start, 2)
        self.assertEqual(db.load(db.db).head, 2)
        self.assertEqual(db.load(db.mirror).head, 2)

    def test_restart_during_pending_roll_and_handoff_matches_uninterrupted_play(self):
        def play(db, interrupted):
            def draw(journal):
                return roll(journal, 3, "balance", "HIDDEN-CHECK", modifier=2)

            write(db, begin(), 2)
            with patch("campaign.memory.session.randbelow", return_value=7) as rng:
                _, receipt = db.operate(draw)
                if interrupted:
                    # A replacement process sees a durable roll even if the
                    # last primary database was lost before the turn committed.
                    db = Local(db.root)
                    self.assertEqual(db.load(db.mirror).packet()["pendingRolls"], [receipt])
                    self.assertEqual(db.operate(draw)[1], receipt)
                    with self.assertRaises(ValueError):
                        write(db, dict(handoff(), rolls=[]), 4)
                    with patch.object(db, "publish", side_effect=OSError("interrupted")):
                        with self.assertRaises(OSError):
                            write(db, handoff(), 4)
                    db = Local(db.root)
                    self.assertEqual(db.load(db.mirror).head, 4)
                    self.assertEqual(db.operate(rebuild_views=True)[0].head, 5)
                game = write(db, handoff(), 4)
                self.assertEqual(rng.call_count, 1)
            self.assertEqual(game.head, 5)
            self.assertEqual(game.packet()["pendingRolls"], [])
            self.assertEqual(game.packet()["combat"]["engine"], [{"rev": 2, "rng": 17}])
            self.assertEqual(game.packet()["pc"]["soloSafeguard"], 0)
            self.assertEqual(game.packet()["pc"]["hp"], 6)
            self.assertEqual(game.events, db.load(db.mirror).events)
            return game

        straight = play(self.fresh(), False)
        resumed = play(self.fresh(), True)
        self.assertEqual(straight.events, resumed.events)
        for viewer in ("gm", "pc", "npc.host", "npc.absent"):
            self.assertEqual(straight.packet(viewer), resumed.packet(viewer))

    def test_exit_and_witness_changes_are_atomic_for_each_outcome(self):
        outcomes = {"victory": 7, "defeat": 0, "withdrawal": 5, "negotiated": 8}
        for outcome, hp in outcomes.items():
            with self.subTest(outcome=outcome):
                db = self.fresh()
                write(db, begin(), 2)
                ending = dict(request="leave", inputs="Finish.", narration="The practice ends.",
                              tick=8, changes={"combat": {"$delete": True}, "pc": {"hp": hp},
                                               "pending": "Continue along the pier?",
                                               "places": {"place.pier": {"outcome": outcome}}},
                              memories=[dict(id="result", kind="observation", text=outcome,
                                             audience=["pc", "npc.host"])])
                done = write(db, ending, 3)
                self.assertEqual(write(Local(db.root), deepcopy(ending), 3).events, done.events)
                for invalid in (dict(ending, inputs="Changed."),
                                dict(ending, request="stale"), begin() | {"request": "stale-start"}):
                    with self.assertRaises(ValueError):
                        write(db, invalid, 3)
                game = db.load(db.mirror)
                self.assertEqual(game.head, 4)
                self.assertNotIn("combat", game.packet())
                self.assertNotIn("Combat", journal_text(game))
                self.assertEqual(game.packet()["places"]["place.pier"]["outcome"], outcome)
                self.assertEqual(game.state["pc"]["hp"], hp)
                self.assertEqual(game.state["scene"]["location"], "place.pier")
                for viewer, count in (("pc", 1), ("npc.host", 1), ("npc.absent", 0)):
                    view = game.packet(viewer)
                    self.assertNotIn("combat", view)
                    self.assertEqual([m["text"] for m in view["memories"]].count(outcome), count)
