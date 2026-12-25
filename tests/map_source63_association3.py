"""Small, synthetic controls. No document files, model weights or answer keys."""
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from campaign.mapmaking.source63.match import _sections, match


def page(*rows, doc="a"):
    return dict(doc=doc, page=2, lines=[
        dict(text=text, box=[5, i*16, 250, i*16+14], method="native", role="prose", size=12)
        for i, text in enumerate(rows)])


def atlas(*keys, doc="a", panel="plan"):
    return dict(page(doc=doc), page=1,
                panels=[dict(id=panel, box=[0, 0, 300, 300], kind="map")],
                labels=[dict(panel=panel, text=k, box=[i*12, 0, i*12+10, 10],
                             method="native", confidence=1) for i, k in enumerate(keys)])


def check():
    prose = page("10 Temple of the moon", "An arch crumbles.", "11", "North Gate",
                 "Wind blows.", "3.a. Lab. Glass shatters.", "1. Battlements . Rain falls.",
                 "4: Dust covers the ground. 5: A cat sleeps.")
    rows = list(_sections([prose], set()))
    keys = ["10", "11", "3a", "1", "4", "5"]
    assert [r["key"] for r in rows] == keys, rows
    assert [r["description"]["text"] for r in rows] == [
        "An arch crumbles.", "Wind blows.", "Glass shatters.", "Rain falls.",
        "Dust covers the ground.", "A cat sleeps."], rows
    assert rows[1]["title"] == "North Gate"
    assert rows[1]["description"]["box"] == [5, 32, 250, 78]
    assert len(match([atlas(*keys), prose])["locations"]) == 6
    for title in ["Legend", "Table 4: Loot", "d20", "Roll Result", "1–3. Fog"]:
        assert not match([atlas("1"), page(title, "1. North. Wind blows.")])["locations"]
    assert not list(_sections([page("Go to room", "7", "before the sun sets.")], set()))
    assert not list(_sections([page("3. The party went east. Nothing happens.")], set()))
    assert list(_sections([page("7: A door swings.")], set()))[0]["description"]["text"] == "A door swings."
    table = page("1. North. Wind blows.")
    table["layout"] = [dict(box=[0, 0, 300, 50], kind="table")]
    assert not match([atlas("1"), table])["locations"]
    one = page("1. Hall. Rain falls.")
    two = page("1. Yard. Birds call.", doc="b")
    first, second = atlas("1"), atlas("1", doc="b")
    assert [l["title"] for l in match([first, second, one, two])["locations"]] == ["Hall", "Yard"]
    conflict = match([first, atlas("1", panel="other"), one])
    assert not conflict["locations"] and conflict["conflicts"][0]["reason"] == "multiple map panels"
    print("V3 association controls passed")


if __name__ == "__main__":
    check()
