"""Synthetic campaign histories for actor-specific recall."""

import unittest

from campaign.memory.recall import Recall


def memory(key, kind="note", text="Bells rang.", audience=("pc",), **fields):
    return dict(id=key, kind=kind, text=text, audience=list(audience), **fields)


def event(seq, *rows):
    return dict(seq=seq, tick=seq * 2, memories=list(rows))


class RecallTests(unittest.TestCase):
    def test_retrieved_speech_keeps_order_without_hidden_lines(self):
        index = Recall([event(1,
            memory("a", "quote", "First.", speaker="npc.a"),
            memory("b", "quote", "Whisper.", [], speaker="npc.a"),
            memory("c", "quote", "Last.", speaker="npc.b"))])
        self.assertEqual([r["text"] for r in index.query("pc",focus=["Last"])],
                         ["First.", "Last."])
        self.assertEqual([r["id"] for r in index.query(focus=["npc.b"])], ["a", "b", "c"])
        self.assertEqual([r["text"] for r in index.recent("pc")], ["First.", "Last."])

    def test_quote_is_verbatim_and_only_explicit_witnesses_receive_it(self):
        words = "  Wait…\n“Straße 5.”  "
        quote = memory("m1", "quote", words, ["pc", "npc.listener"],
                       speaker="npc.speaker", tags=["npc.target", "place.cellar"])
        secret = memory("m2", "secret", "Hidden debt", [], tags=["pc"])
        index = Recall([event(1, quote, secret)])
        projected = [{"kind": "quote", "text": words}]
        self.assertEqual(index.query("pc", text="STRASSE"), projected)
        self.assertEqual(index.query("npc.listener"), projected)
        for viewer in ("npc.target", "npc.speaker", "place.cellar", "PC"):
            self.assertEqual(index.query(viewer, history=True), [])
        for term in ("m1", "debt", "cellar", "speaker", "listener"):
            self.assertEqual(index.query("pc", text=term), [])
        self.assertEqual(index.query(text="straße"), [dict(quote, seq=1, tick=2)])
        self.assertEqual(index.query(text="debt"), [dict(secret, seq=1, tick=2)])

    def test_focus_does_not_reveal_gm_only_tags_or_speakers(self):
        index = Recall([event(1, memory("m", "quote", "An old sound.", speaker="npc.b",
                                        tags=["place.attic"])),
                        event(2, memory("new", text="Now."))])
        for term in ("place.attic", "npc.b"):
            self.assertEqual(index.query(focus=[term], limit=1)[0]["id"], "m")
            self.assertEqual(index.query("pc", focus=[term], limit=1)[0]["text"], "Now.")
        self.assertEqual(index.query("pc", focus=["SOUND"], limit=1)[0]["text"], "An old sound.")

    def test_input_and_output_mutation_cannot_change_witnesses(self):
        row = memory("m", "belief", audience=["npc.a"], tags=["lamp"])
        index = Recall([event(1, row)])
        result = index.query()[0]
        for copy in (row, result):
            copy["audience"].append("pc")
            copy["tags"].clear()
            copy["text"] = "Rewritten."
        self.assertEqual(index.query("pc"), [])
        self.assertEqual(index.query(), [dict(memory("m", "belief", audience=["npc.a"],
                                                    tags=["lamp"]), seq=1, tick=2)])

    def test_false_belief_corrected_independently(self):
        witnesses = ["npc.a", "npc.b", "pc"]
        events = [
            event(1, memory("rumor", "belief", "The gate is sealed.", witnesses)),
            event(2, memory("first", "correction", "The gate opens.", ["npc.a"],
                            supersedes="rumor")),
        ]
        index = Recall(events)
        self.assertEqual(index.query("npc.a"), [{"kind": "correction", "text": "The gate opens."}])
        for viewer in ("npc.b", "pc"):
            self.assertEqual(index.query(viewer, history=True),
                             [{"kind": "belief", "text": "The gate is sealed."}])
        self.assertEqual(len(index.query("npc.a", history=True)), 2)
        self.assertEqual(index.query(text="sealed")[0]["audience"], ["npc.b", "pc"])
        self.assertEqual(index.query(text="sealed", history=True)[0]["audience"], witnesses)
        events.append(event(3, memory("second", "observation", "I walked through.",
                                     ["npc.b", "pc"], supersedes="rumor")))
        index = Recall(events)
        self.assertEqual(index.query(text="sealed"), [])
        self.assertEqual(index.query("npc.b", text="opens", history=True), [])
        self.assertEqual(index.query("npc.a", text="walked", history=True), [])
        self.assertEqual(len(index.query(history=True)), 3)

    def test_offscreen_changes_preserve_separate_histories(self):
        events = []
        for seq, kind in enumerate(("relationship", "emotion", "item", "world"), 1):
            events.append(event(seq, memory(kind, kind, "Before " + kind, ["npc.a"]),
                                memory(kind + ".new", kind, "After " + kind, ["npc.a"],
                                       supersedes=kind)))
        events.append(event(5, memory("hidden", "secret", "New truth", [], supersedes="world.new")))
        index = Recall(events)
        self.assertEqual(index.query("pc", history=True), [])
        self.assertEqual(len(index.query("npc.a", history=True)), 8)
        self.assertEqual(len(index.query("npc.a", text="after")), 4)
        self.assertEqual(index.query("npc.a", text="truth"), [])
        self.assertEqual(len(index.query()), 5)

    def test_open_promises_and_clocks_are_actor_specific(self):
        index = Recall([
            event(1, memory("p", "promise", "I will return.", ["pc", "npc.a"], due=7),
                  memory("clock", "clock", "Sunset", due=5, status="open"),
                  memory("secret", "clock", "Storm", [], due=4),
                  memory("note", "note", "A date", due=2)),
            event(4, memory("kept", "promise", "I am back.", status="kept", supersedes="p"),
                  memory("done", "clock", "Day's end", status="closed", supersedes="clock"),
                  memory("later", "promise", "See you.")),
        ])
        self.assertEqual([row["id"] for row in index.open()], ["secret", "p", "later"])
        self.assertEqual(index.open()[1]["audience"], ["npc.a"])
        self.assertEqual(index.open("pc"), [{"kind": "promise", "text": "See you."}])
        self.assertEqual(index.open("npc.a"), [{"kind": "promise", "text": "I will return."}])
        self.assertEqual(index.query("pc", text="Sunset"), [])
        self.assertEqual(len(index.query("pc", text="Sunset", history=True)), 1)

    def test_focus_and_obligations_survive_long_unrelated_history(self):
        events = [event(1,
                        memory("old", "callback", "Blue candle", tags=["npc.a", "place.street"]),
                        memory("item.ring", "item", "A copper ring", tags=["place.street", "npc.a"]),
                        memory("later", "promise", "Return the key.", due=9999,
                               tags=["place.street"]),
                        memory("now", "clock", "The tide turns.", due=2300))]
        events.extend(event(i,
                            memory(f"m{i}", text="Street chatter", tags=["place.street"]),
                            memory(f"c{i}", "clock", "Elsewhere", due=9900))
                      for i in range(2, 1502))
        index = Recall(events)
        focus = ["npc.a", "place.street"]
        top = index.query(focus=focus, limit=4)
        self.assertEqual([row["id"] for row in top], ["now", "old", "item.ring", "later"])
        self.assertEqual(index.query(focus=focus, text="candle"), [top[1]])
        self.assertEqual(len(index.query()), 12)
        self.assertEqual(len(index.query(limit=None)), 3004)
        self.assertEqual(index.query(limit=0), [])

    def test_recent_context_survives_many_pending_clocks(self):
        events = [event(i, memory(f"c{i}", "clock", due=i)) for i in range(100)]
        events.append(event(100, memory("last", "observation", "The bridge fell.")))
        index = Recall(events)
        self.assertEqual([row["id"] for row in index.query(limit=2)], ["c0", "last"])
        self.assertEqual(len(index.open()), 100)

    def test_invalid_event_shapes_and_order(self):
        for events in ([None], [{}], [event(1, None)], [event(1) | {"memories": {}}],
                       [event(1) | {"tick": True}], [event(1.2)], [event(1), event(1)],
                       [event(2), event(1)]):
            with self.subTest(events=events), self.assertRaises(ValueError):
                Recall(events)

    def test_invalid_records_fail_closed(self):
        bad_fields = [
            {"id": ""}, {"id": 7}, {"kind": []}, {"kind": "unknown"}, {"text": " "},
            {"audience": "pc"}, {"audience": ["pc", "pc"]}, {"audience": ["*"]},
            {"audience": ["gm"]}, {"audience": ["GM"]}, {"audience": ["pc "]},
            {"audience": [[]]}, {"tags": [""]}, {"tags": [1]}, {"tags": "npc.a"},
            {"kind": "quote"}, {"kind": "quote", "speaker": "gm"}, {"speaker": "pc"},
            {"due": False}, {"due": 3.2}, {"status": ""}, {"supersedes": None},
            {"supersedes": "missing"}, {"extra": True},
        ]
        for fields in bad_fields:
            with self.subTest(fields=fields), self.assertRaises(ValueError):
                Recall([event(1, memory("bad") | fields)])
        for name in ("id", "text", "kind", "audience"):
            row = memory("m")
            del row[name]
            with self.subTest(missing=name), self.assertRaises(ValueError):
                Recall([event(1, row)])

    def test_reject_duplicate_ids_dangling_or_stale_corrections(self):
        first = memory("m", audience=["npc.a", "pc"])
        update = memory("new", supersedes="m")
        for invalid in (memory("m"), memory("m2", supersedes="m"),
                        memory("m2", audience=["npc.a", "npc.b"], supersedes="m"),
                        memory("m2", audience=["npc.a"], supersedes="new")):
            with self.subTest(invalid=invalid), self.assertRaises(ValueError):
                Recall([event(1, first, update), event(2, invalid)])
        with self.assertRaises(ValueError):
            Recall([event(1, update, first)])

    def test_reject_invalid_viewers_and_query_options(self):
        class Impostor(str):
            pass

        index = Recall([event(1, memory("m", "clock", audience=[]))])
        for viewer in ("gm ", "GM", "pc,gm", "*", "npc.*", "pc\n", "", None, [], Impostor("gm")):
            for method in (index.query, index.open):
                with self.subTest(viewer=viewer, method=method), self.assertRaises(ValueError):
                    method(viewer)
        for options in (dict(limit=-1), dict(limit=True), dict(text=2), dict(focus=[None]),
                        dict(focus=None), dict(history="yes")):
            with self.subTest(options=options), self.assertRaises(ValueError):
                index.query(**options)


if __name__ == "__main__":
    unittest.main()
