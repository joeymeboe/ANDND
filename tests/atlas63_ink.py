"""Generated pen-and-paper controls. No reference art or labels."""
import json
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from campaign.mapmaking.atlas63.ink_regions import propose
import cv2
import numpy as np


def drawing():
    gray = np.full((510, 760), 251, np.uint8)
    for x in range(70, 690, 37):
        cv2.line(gray, (x, 85), (x + 2, 410), 90, 1)
    for y in range(90, 420, 41):
        cv2.line(gray, (70, y), (690, y - 3), 90, 1)
    for x in range(80, 327, 6):
        cv2.line(gray, (x, 80), (x + 16, 112), 10, 2)
        cv2.line(gray, (x, 112), (x + 16, 80), 10, 1)
    # Narrow neck to a cave, with an open entry onto the lower margin.
    points = [(148, 390), (90, 390), (90, 110), (340, 110), (340, 237),
              (440, 237), (472, 145), (536, 80), (655, 147), (687, 302),
              (575, 401), (503, 380), (440, 262), (340, 262), (340, 390), (181, 390)]
    cv2.polylines(gray, [np.array(points)], False, 9, 6, cv2.LINE_AA)
    cv2.line(gray, (255, 110), (255, 300), 10, 7)
    cv2.rectangle(gray, (135, 180), (186, 210), 20, 2)
    cv2.circle(gray, (568, 241), 32, 12, -1)
    return cv2.cvtColor(gray, cv2.COLOR_GRAY2RGB)


if __name__ == '__main__':
    image = drawing()
    assert propose(np.full_like(image, 255)) is None
    assert propose(np.full_like(image, (185, 120, 85))) is None
    for scale in (1, 2):
        result = propose(cv2.resize(image, None, fx=scale, fy=scale))
        floor, walls = result['mask'], result['barriers']
        assert floor.dtype == walls.dtype == bool and not (floor & walls).any()
        assert 0 < result['quality'] <= 1
        for x, y in [(120, 155), (170, 325), (390, 250), (505, 200), (620, 260)]:
            assert floor[y * scale, x * scale], (scale, x, y)
        for x, y in [(45, 250), (190, 92), (163, 462), (390, 165), (568, 241)]:
            assert not floor[y * scale, x * scale], (scale, x, y)
        assert floor[250 * scale, 310 * scale:470 * scale].all()
        assert walls[240 * scale, 255 * scale]
        print(json.dumps(result['evidence'], allow_nan=False))
