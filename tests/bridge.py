"""Round-trip the JS practice encounter through a disposable chat journal.

Run from the project root with python3 -B tests/bridge.py. Requires Node.js.
"""
import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from campaign.memory.local import Local
from campaign.memory.practice import encounter_changes
from campaign.memory.session import commit, roll
from campaign.memory.test_session import set_up


# This driver runs either one uninterrupted trace or a single decision in a
# fresh runtime. Only test commands and JSON data cross the process boundary.
DRIVER = """
const {readFileSync} = require('node:fs');
const assert = require('node:assert/strict');
const rules = require('./game/encounter.js');
const {snapshot, commands} = JSON.parse(readFileSync(0,'utf8'));
let state = snapshot ? rules.restore(snapshot)
                     : rules.create({seed:1, pcMaxHp:8, pcHp:6, draws:[18,2]});
const decision = () => ({state, legal: rules.choices(state), next: rules.ai(state)});
const trace = [decision()];
for (const {type, dice} of commands) {
  const chosen = type === 'ai' ? rules.ai(state) : rules.choices(state).find(c =>
      c.type === type && (type !== 'move' || (c.path.length === 1 &&
          c.path[0].q === 0 && c.path[0].r === -1)));
  assert(chosen, 'Missing legal command ' + type);
  if (dice) {
    assert.equal(state.draws.length, 0);
    state = {...state, draws:dice};
  }
  state = rules.step(state, chosen);
  assert.equal(state.draws.length, 0);
  assert.strictEqual(rules.step(state, chosen), state, 'duplicate command changed state');
  trace.push(decision());
}
process.stdout.write(JSON.stringify(trace));
"""


def run_js(commands, snapshot=None):
    result = subprocess.run(["node", "-e", DRIVER], cwd=ROOT, text=True,
                            input=json.dumps(dict(snapshot=snapshot, commands=commands)),
                            capture_output=True, timeout=15)
    if result.returncode:
        raise AssertionError(result.stderr)
    return json.loads(result.stdout)


def changes_for(state):
    changes = encounter_changes(state)
    if state["outcome"]:
        changes.update(scene={"present": ["npc.host"]},
                       places={"place.pier": {"result": state["outcome"]}}, pending="Explore?")
    else:
        changes.update(scene={"present": ["npc.host", "foe1"]}, pending="Continue practice?")
        changes["combat"]["intent"] = "SECRET-PLAN"
    return changes


class BridgeTest(unittest.TestCase):
    def test_interrupted_encounter_matches_reference(self):
        # Two checks take their dice from sealed journal receipts. The foe's
        # turn uses the engine generator to test its continuity across restarts.
        commands = [dict(type="move"), dict(type="spark", dice=[16]), dict(type="end"),
                    dict(type="ai"), dict(type="ai"), dict(type="mend"),
                    dict(type="negotiate", dice=[18])]
        reference = run_js(commands)
        self.assertEqual(reference[3]["state"]["active"], "foe1")
        self.assertEqual(reference[4]["state"]["rolls"][-1]["actor"], "foe1")
        self.assertEqual(reference[5]["state"]["round"], 2)
        self.assertEqual(reference[-1]["state"]["outcome"], "negotiated")
        self.assertEqual(reference[-1]["legal"], [])

        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        root = Path(temp.name)
        db = set_up(root)
        state = run_js([])[0]["state"]
        self.assertEqual(state, reference[0]["state"])
        head = db.load(db.db).head
        for i in range(len(reference)):
            linked = []
            if i:
                instruction = commands[i-1].copy()
                if "dice" in instruction:
                    linked = [f"check-{i}"]
                    modifier = 3 if instruction["type"] == "spark" else 2

                    def draw(journal):
                        return roll(journal, head, linked[0], "SECRET-CHECK", modifier=modifier)

                    with patch("campaign.memory.session.randbelow",
                               return_value=instruction["dice"][0]-1) as random:
                        _, original = Local(root).operate(draw)
                        _, retry = Local(root).operate(draw)
                        self.assertEqual(original, retry)
                        self.assertEqual(random.call_count, 1)
                    head += 1
                packet = Local(root).load(db.db).packet()
                self.assertEqual([r["request"] for r in packet["pendingRolls"]], linked)
                if linked:
                    receipt = packet["pendingRolls"][0]["draws"][0]
                    instruction["dice"] = receipt["dice"]
                snapshot = packet["combat"]["engine"][0]
                before, after = run_js([instruction], snapshot)
                self.assertEqual(before, reference[i-1])
                self.assertEqual(after, reference[i])
                state = after["state"]
                if linked:
                    last = state["rolls"][-1]
                    self.assertEqual((last["dice"], last["total"]), (receipt["dice"], receipt["total"]))

            result = state["outcome"]
            chosen = state["history"][-1] if i else None
            body = dict(request=f"practice-{i}", tick=i, actor=chosen["actor"] if chosen else "gm",
                        inputs=json.dumps(chosen, sort_keys=True) if chosen else "Begin practice.",
                        narration="Practice ends in peace." if result else "Practice continues.",
                        changes=changes_for(state), rolls=linked)
            if result:
                body["memories"] = [dict(id="accord", kind="observation",
                                         text="We reached a truce.", audience=["pc", "foe1"])]
            saved = db.operate(lambda j: commit(j, body, head))[1]
            self.assertEqual(Local(root).operate(lambda j: commit(j, body, head))[1], saved)
            with self.assertRaises(ValueError):
                db.operate(lambda j: commit(j, dict(body, inputs="Changed."), head))
            head += 1
            restored = Local(root).load(db.mirror)
            self.assertEqual(restored.head, head)
            self.assertEqual(restored.packet()["pendingRolls"], [])
            pc = next(a for a in state["actors"] if a["id"] == "pc")
            self.assertEqual(restored.packet("pc")["character"]["hp"], pc["hp"])
            self.assertEqual(restored.state["pc"]["mends"], pc["mends"])
            self.assertNotIn("combat", restored.packet("npc.host"))
            public_views = [db.player.read_text()]
            for viewer in ("pc", "foe1", "npc.host"):
                public = restored.packet(viewer)
                public_views.append(public)
                if result:
                    self.assertNotIn("combat", public)
                elif viewer != "npc.host":
                    self.assertEqual(public["combat"]["yourTurn"], viewer == state["active"])
            for private in ("SECRET", "foe1", "rng", "engine", "rolls", "history"):
                self.assertNotIn(private, json.dumps(public_views))
            if not result:
                self.assertEqual(restored.packet()["combat"], body["changes"]["combat"])

        self.assertNotIn("combat", restored.packet())
        self.assertEqual(restored.state["scene"]["location"], "place.pier")
        self.assertEqual(restored.state["places"]["place.pier"]["result"], "negotiated")
        for viewer in ("pc", "foe1", "npc.host"):
            self.assertEqual([m["text"] for m in restored.packet(viewer)["memories"]]
                             .count("We reached a truce."), int(viewer != "npc.host"))


if __name__ == "__main__":
    unittest.main(verbosity=2)
