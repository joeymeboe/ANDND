"""Exercise the journal using only synthetic events."""

from copy import deepcopy
from html import unescape
import unittest

from campaign.memory.render import journal_text
from campaign.memory.session import Story, entry


def story(pc=None, memories=(), changes=None):
    state = {
        "pc": {"hp": 7, "maxHp": 11, **(pc or {})},
        "scene": {"location": "private.mill", "party": ["pc"], "present": ["private.miller"]},
        "pending": "private instructions",
    }
    opening = entry(kind="opening", tick=0, request="private.start", inputs="private input",
                    narration="private narration", changes=state, memories=list(memories))
    events = [dict(opening, seq=1)]
    if changes:
        turn = entry(tick=8, request="private.turn", inputs="private action",
                     narration="private description", changes=changes)
        events.append(dict(turn, seq=2))
    return Story(events)


class JournalTests(unittest.TestCase):
    def test_latest_public_sheet(self):
        game = story({
            "name": None, "ancestry": "Human", "role": "Scout", "level": 2,
            "provisional": True, "ac": 12, "speed": 30, "passive": 13,
            "stats": {"dex": 14}, "saves": {"dex": 4, "wis": -1},
            "skills": {"animalHandling": 1}, "supplies": {"gp": 7, "oilFlasks": 2},
            "proficiency": 2, "darkvision": 60, "lanternLit": False, "gear": ["Cape"],
            "hitDice": ["1d8"], "soloSafeguard": 1, "conditions": ["Tired"],
        }, changes={"pc": {"hp": 3, "lanternLit": True, "supplies": {"gp": 0}}})
        before = deepcopy(game.state)
        page = journal_text(game)
        for public in ("Human", "Scout", "Level 2", "replace", "**HP** 3 / 11",
                       "| Dexterity | 14 | +2 | +4 |", "| Wisdom | — | — | -1 |", "Animal handling +1",
                       "**Gold pieces** 0", "**Oil flasks** 2", "1d8", "Cape", "Tired",
                       "**Lantern** Lit", "Darkvision", "Solo safeguard"):
            self.assertIn(public, page)
        self.assertNotIn("private", page)
        self.assertEqual(before, game.state)
        self.assertEqual(page, journal_text(game))

    def test_traits_languages_and_ability_modifiers(self):
        game = story({
            "traits": ["Fast learner", {"private": "role"}], "languages": ["Trade speech"],
            "expertise": ["Navigation"], "soloSafeguardRule": "Rest once <then> recover.",
            "stats": {"str": 9, "int": 10, "cha": 15}, "private": "hidden",
        })
        page = journal_text(game)
        for public in ("Fast learner", "Trade speech", "Navigation", "Rest once",
                       "| Strength | 9 | -1 | — |", "| Intelligence | 10 | +0 | — |",
                       "| Charisma | 15 | +2 | — |"):
            self.assertIn(public, page)
        self.assertNotIn("private", page)
        self.assertNotIn("<then>", page)

    def test_no_unsupported_assumptions(self):
        page = journal_text(story())
        self.assertEqual(page, "# My journal\n\n## Character sheet\n\n**HP** 7 / 11\n")
        page = journal_text(story({"provisional": False, "name": "Mina", "lanternLit": False}))
        self.assertIn("Mina", page)
        self.assertIn("Unlit", page)
        self.assertNotIn("starter", page)

    def test_private_data_closed_promises_and_replaced_memories_stay_out(self):
        game = story({"private": 42, "skills": {"private": -2}, "gear": [{"private": "note"}]}, [
            dict(id="private.a", audience=["pc"], kind="quote", speaker="private.miller",
                 text="À demain.", tags=["private"]),
            dict(id="private.b", audience=["pc"], kind="observation", text="Old detail"),
            dict(id="private.c", audience=["pc"], kind="correction", text="New detail",
                 supersedes="private.b"),
            dict(id="private.d", audience=["pc"], kind="callback", text="Blue scarf"),
            dict(id="private.e", audience=["pc"], kind="promise", text="Bring tea"),
            dict(id="private.f", audience=["pc"], kind="promise", text="Paid", status="kept"),
            dict(id="private.g", audience=["private.miller"], kind="promise", text="private debt"),
            dict(id="private.h", audience=[], kind="secret", text="private door"),
        ])
        page = journal_text(game)
        for text in ("À demain.", "New detail", "Blue scarf"):
            self.assertIn(text, page)
        self.assertEqual(page.count("Bring tea"), 1)
        for text in ("private", "Old detail", "Paid"):
            self.assertNotIn(text, page)

    def test_untrusted_fields_cannot_create_markup_or_links(self):
        attack = "![pixel](https://example.test)\n# Oops\n<img src=x> `code` | **bold** \u202e"
        game = story({"name": attack, "gear": ["www.example.test", "[open](file:///tmp)"]}, [
            dict(id="a", audience=["pc"], kind="quote", text=attack, speaker="b"),
            dict(id="b", audience=["pc"], kind="clock", text="<script>alert(1)</script>"),
        ])
        page = journal_text(game)
        for unsafe in ("![", "](file", "https:", "www.", "\n# Oops", "<", "`", "|", "**bold**", "\u202e"):
            self.assertNotIn(unsafe, page)
        self.assertEqual(unescape(page).count("![pixel](https://example.test)"), 2)
        for value in ("---", "- list", "1. list"):
            page = journal_text(story({"ancestry": value}))
            self.assertNotIn("\n" + value, page)
            self.assertIn(value, unescape(page))

    def test_memories_are_bounded_without_dropping_open_promises(self):
        game = story(memories=[
            dict(id=f"memo{i}", audience=["pc"], kind=kind, text=f"{kind} number {i}")
            for i, kind in enumerate(["observation"] * 30 + ["promise"] * 25)
        ])
        page = journal_text(game)
        self.assertEqual(page.count("promise number"), 25)
        self.assertEqual(page.count("observation number"), 16)
