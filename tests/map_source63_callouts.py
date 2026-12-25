"""Small synthetic leader-to-prose regression."""
from pathlib import Path
import sys
from tempfile import TemporaryDirectory

from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from campaign.mapmaking.source63.callouts import annotate
from campaign.mapmaking.source63.match import match


def study():
    page = dict(doc="sample", page=1, labels=[], lines=[],
                panels=[dict(id="p1", kind="illustration", box=[100, 10, 300, 200])],
                segments=[[140, 62, 92, 25], [92, 25, 74, 25], [75, 85, 155, 122],
                          [73, 145, 298, 145], [74, 145, 74, 178]])
    for i, text in enumerate(["A3. Gallery", "Two arches.", "East Hall", "A door swings.",
                              "False Rule", "No leader."]):
        top = 20 + 30*i
        page["lines"].append(dict(text=text, method="native", box=[5, top, 70, top+10]))
    annotate(page)
    assert len(page["labels"]) == 2
    assert [140, 62] in [item["leader"]["points"][-1] for item in page["labels"]]
    assert {loc["key"]: loc["description"]["text"] for loc in match([page])["locations"]} == {
        "A3": "Two arches.", "East Hall": "A door swings."}
    pair = dict(doc="test",page=1,panels=page["panels"],labels=[],
                segments=[[75, 27, 150, 35],[76, 28, 151, 36]],
                lines=[dict(text="Old Pier. Two", boldPrefix="Old Pier.", method="native", box=[5,20,70,30]),
                       dict(text="boats drift.", method="native", box=[5,34,65,44])])
    annotate(pair)
    loc, = match([pair])["locations"]
    assert loc["title"] == "Old Pier" and loc["description"]["text"].split() == ["Two","boats","drift."]
    ruled = dict(doc="test",page=1,panels=page["panels"],labels=[],
                 segments=[[5,17,132,17],[5,77,132,77],[132,77,185,126]],
                 lines=[dict(text=text, method="native", box=[5,20+i*20,70,30+i*20])
                        for i,text in enumerate(["Goods", "Ropes.", "Lamps.", "the Market", "Twelve stalls."])])
    annotate(ruled)
    assert [(l['text'],l['leader']['points'][-1]) for l in ruled['labels']]==[('the Market',[185,126])]
    with TemporaryDirectory() as tmp:
        image = Image.new("L", (320, 220), 255)
        ImageDraw.Draw(image).line((75, 85, 155, 122), fill=0, width=2)
        page.update(labels=[], segments=[], image=str(Path(tmp)/"test.png"))
        image.save(page["image"])
        annotate(page)
        assert [label["text"] for label in page["labels"]] == ["East Hall"]
        assert page["labels"][0]["leader"]["source"] == "raster"
    print("Leader fixture passed with two vector links, two rejected rules, one raster link")


if __name__ == "__main__":
    study()
