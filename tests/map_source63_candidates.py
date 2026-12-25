"""Original, offline controls for map marker proposals."""
from pathlib import Path
import sys
from tempfile import TemporaryDirectory

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from campaign.mapmaking.source63.candidates import find
from campaign.mapmaking.source63.detect import _overlap
import cv2
import numpy as np
from PIL import Image


def check(path):
    rgb = np.full((340, 540, 3), 230, np.uint8)
    panel = [40, 40, 500, 320]
    page = dict(image=str(path), panels=[dict(id='a', box=panel)], lines=[])
    def digit(x, y, label='3', color=0):
        ink = (color,)*3 if isinstance(color, int) else color
        cv2.putText(rgb, label, (x, y), cv2.FONT_HERSHEY_SIMPLEX, .9, ink, 2)
    digit(5, 35)
    digit(70, 100)
    digit(180, 100)
    digit(290, 100, '12')
    digit(411, 100, '7')
    cv2.circle(rgb, (420, 90), 24, (0, 0, 0), 2)
    digit(70, 200, '5', (220, 15, 20))
    rgb[150:230, 150:240] = 200
    digit(180, 200, '6', 170)
    rgb[150:230, 260:350] = 10
    digit(290, 200, '2', 255)
    digit(70, 290, '17')
    digit(300, 290, '9')
    page['lines'] = [dict(role='table', box=[50, 250, 130, 300]),
                     dict(role='prose', box=[260, 250, 400, 300])]
    Image.fromarray(rgb).save(path)
    rows = find(page)
    for x, y, style in [(79, 90, 'repeat'), (189, 90, 'repeat'), (309, 90, 'plain'),
                        (420, 90, 'ring'), (79, 190, 'hue'), (189, 190, 'local'),
                        (299, 190, 'light')]:
        assert any(style in row['style'] and l <= x < r and t <= y < b
                   for row in rows for l, t, r, b in [row['box']]), (x, y, rows)
    assert all(row['box'][1] < 250 for row in rows)
    assert any(row['box'][0] < 304 and row['box'][2] > 320 for row in rows)
    rgb.fill(255)
    for y in range(65, 318, 30):
        for x in range(45, 480, 25):
            digit(x, y)
    Image.fromarray(rgb).save(path)
    rows = find(page | dict(lines=[]))
    assert len(rows) == 160
    for i, row in enumerate(rows):
        l, t, r, b = row['box']
        assert row['panel'] == 'a' and 40 <= l < r <= 500 and 40 <= t < b <= 320
        assert 0 <= row['quality'] <= 1
        assert all(prev['quality'] >= row['quality'] and _overlap(prev['box'], row['box']) <= .5
                   for prev in rows[:i])


if __name__ == '__main__':
    with TemporaryDirectory() as directory:
        check(Path(directory) / 'control.png')
    print('Independent marker controls passed')
