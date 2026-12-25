"""Offline synthetic study for source63 branch 3."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from campaign.mapmaking.source63.match import match


def prose(doc, *lines, priority=0):
    return dict(doc=doc, page=2, priority=priority, lines=[
        dict(text=text, box=[0, i*20, 100, i*20+18], method="notes")
        for i, text in enumerate(lines)])


def study():
    page = dict(doc="atlas", page=1, panels=[], labels=[], lines=[])
    for i, (title, keys) in enumerate([
        ("Level 1 Variant A", ["1", "A2", "Blue Vault", "X9"]),
        ("Second Floor", ["1"]), ("", ["1"])
    ]):
        box = [0, i*100, 100, i*100+90]
        page["panels"].append(dict(id=i, title=title, box=box, kind="illustration" if i == 1 else "map"))
        for key in keys:
            page["labels"].append(dict(panel=i, text=key, box=box, method="ocr", confidence=.95))
            page["lines"].append(dict(text=key, box=box))
    original = prose("notes", "Level 1", "Variant A", "1. Court", "A well stands here.",
                     "A2: Chapel — A bell rings.", "Blue Vault", "A door opens.",
                     "7. Lost", "Unused text.", "Variant B", "1. Yard", "Ash drifts.",
                     "Level 2", "1. Tower", "Wind blows.")
    pages = [page, original]
    result = match(pages)
    assert [(x["title"], x["description"]["text"]) for x in result["locations"]] == [
        ("Court", "A well stands here."), ("Chapel", "A bell rings."),
        ("Blue Vault", "A door opens."), ("Tower", "Wind blows.")]
    assert result["locations"][0]["description"]["box"] == [0, 40, 100, 78]
    assert {"X9", "7", "1"} <= {x["key"] for x in result["unresolved"]}
    assert len(result["conflicts"]) == 1
    revision = prose("revision", "Level 1", "Variant A", "1. Court", "The well is dry.")
    pages.append(revision)
    assert not any(x["title"] == "Court" for x in match(pages)["locations"])
    revision["priority"] = 2
    revised = match(pages)
    assert len(revised["locations"]) == 4
    assert revised["locations"][0]["description"]["doc"] == "revision"
    assert revised["conflicts"][0]["reason"] == "explicit priority"
    correction = dict(doc="atlas", page=1, panel=0, key="1", reason="smudge")
    amended = match(pages, [correction])
    assert amended["locations"] == revised["locations"][1:]
    assert amended["unresolved"][0]["reason"] == "excluded: smudge"
    native = prose("pdf", "1. Court", "The carving shows", "Mature", "trees near area",
                   "3. The party went east.", "d8 #3: Overcast", "Atlas Title",
                   "The path continues.", "3. Tower", "The gate opens.",
                   "5. Unknown", "One more room.", "3. Chapel", "No bell.")
    for line in native["lines"]:
        line.update(method="native", size=16, bold=False)
    native["lines"][0]["size"] = 21
    native["lines"][6].update(size=30, box=[0, -50, 240, -22])
    native["lines"][8]["bold"] = True
    atlas = dict(page, labels=[dict(page["labels"][0], text=k) for k in ("1", "3")])
    checked = match([atlas, native])
    assert [x["title"] for x in checked["locations"]] == ["Court"]
    assert checked["locations"][0]["description"]["text"].splitlines() == [
        "The carving shows", "Mature", "trees near area", "3. The party went east.",
        "d8 #3: Overcast", "The path continues."]
    assert [s["title"] for s in checked["conflicts"][0]["alternatives"]] == ["Tower", "Chapel"]
    assert {x["key"] for x in checked["unresolved"]} == {"3", "5"}
    table = prose("notes", "Finds (d6):", "1. Rope", "A short line.")
    assert not match([page,table])["locations"]
    print("source63 matching 3.1–3.4 passed")


if __name__ == "__main__":
    study()
