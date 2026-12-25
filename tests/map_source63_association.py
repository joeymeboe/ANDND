"""Document-level association checks, no renderer or model required."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from campaign.mapmaking.source63.match import match, _sections


def sheet(number, *rows, method="native"):
    return dict(doc="sample", page=number, lines=[
        dict(text=text, box=[10, i*16, 210, i*16+14], method=method, role="prose", size=14)
        for i, text in enumerate(rows)])


def study():
    atlas = sheet(1)
    atlas["panels"] = [dict(id="map", title="Level 2", box=[0, 0, 200, 200])]
    mark = dict(text="1", panel="map", confidence=.97, method="ocr", box=[5, 5, 15, 15])
    atlas["labels"] = [mark]
    lists = sheet(2, "1 in 2 chance each hour", "1. Dogs — Two hounds.",
                  "2. Storm — Cold rain.", "1. Lantern", "Level 1", "1. Yard – Fog.", "3. West gate – Locked.")
    lists["lines"][3]["role"] = "table"
    rooms = sheet(3, "Level 2", "1. Lower vault– Cold air.", "Stone walls.",
                  "2. Outer gate A bronze key.", method="ocr")
    rooms["lines"][3].update(method="native", boldPrefix="2. Outer gate")
    pages = [atlas, lists, rooms]
    sections = list(_sections(pages, set()))
    assert [s["title"] for s in sections] == ["Yard", "West gate", "Lower vault", "Outer gate"]
    assert sections[-1]["description"]["text"] == "A bronze key."
    chosen, = match(pages)["locations"]
    assert chosen["description"]["text"] == "Cold air.\nStone walls."
    atlas["labels"].append(dict(mark, confidence=.8))
    assert len(match(pages)["locations"]) == 1
    atlas["labels"][1].update(text="Lower vault", box=[30, 5, 40, 15])
    result = match(pages)
    assert not result["locations"] and result["conflicts"][0]["reason"] == "multiple marker positions"
    feedback = [dict(doc="sample", page=1, panel="map", key="Lower vault", reason="false label")]
    assert len(match(pages, feedback)["locations"]) == 1
    atlas["captions"] = [dict(panel="map", text="First Floor", box=[0, 201, 150, 210])]
    assert not match(pages, feedback)["locations"]
    print("Association controls passed")


if __name__ == "__main__":
    study()
