"""Small offline #63.1 control using generated crops and the pinned V2 runtime."""
from pathlib import Path
import sys
from tempfile import TemporaryDirectory

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from campaign.mapmaking.source63.readers import ARTIFACTS, URLS, availability, recognize
from PIL import Image, ImageDraw, ImageFont, ImageOps


def tile(text):
    image = Image.new('L', (140, 64))
    ImageDraw.Draw(image).text((0, 0), text, font=ImageFont.load_default(size=42), fill=255)
    return ImageOps.invert(image.crop(image.getbbox()))


def main():
    assert ARTIFACTS.keys() == URLS.keys()
    assert availability() == dict(paddle=True, tesseract=True)
    assert recognize([]) == []
    samples = [tile('7'), Image.new('L', (32, 32)), tile('42'), ImageOps.invert(tile('22'))]
    groups = recognize(samples)
    assert len(groups) == 4 and groups[1] == []
    for group, expected in zip(groups, ('7', None, '42', '22'), strict=True):
        if expected:
            assert {v['method']: v['text'] for v in group} == dict(paddle=expected, tesseract=expected)
            assert all(0 <= v['confidence'] <= 1 for v in group)
    with TemporaryDirectory() as tmp:
        assert availability(tmp) == dict(paddle=False, tesseract=True)
        assert recognize(samples[:1], tmp) == [[v for v in groups[0] if v['method'] == 'tesseract']]
        for name in ARTIFACTS:
            path = Path(tmp) / name
            path.parent.mkdir(exist_ok=True)
            path.write_bytes(b'bad asset')
        assert availability(tmp) == dict(paddle=False, tesseract=True)
    print('Both OCR readers passed single, multiple, inverted repeated digits and blank, missing and corrupt controls.')


if __name__ == '__main__':
    main()
