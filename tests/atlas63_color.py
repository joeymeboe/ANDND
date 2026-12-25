"""Synthetic painted rooms with an enclosed stone island and cross-map print."""
import json
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from campaign.mapmaking.atlas63.color_regions import propose
import cv2
import numpy as np


def test_painted():
    y, x = np.mgrid[:400, :600]
    room = ((x > 60) & (x < 350) & (y > 50) & (y < 350))
    bridge = (x >= 350) & (x < 500) & (abs(y - 200) < 19)
    island = (x - 165)**2 + (y - 160)**2 < 48**2
    floor = (room | bridge | ((x - 500)**2 + (y - 200)**2 < 78**2)) & ~island
    rng = np.random.default_rng(63)
    marble = cv2.resize(rng.normal(size=(55, 80)), (600, 400))
    base = np.where(floor[..., None], [108, 91, 71], [51, 53, 57])
    shade = np.where(floor & (x > 235) & (x < 310), .39, 1)
    glow = np.exp(-((x - 485)**2 + (y - 190)**2) / 1400)
    art = base * shade[..., None] + glow[..., None] * [130, 70, 10]
    art += (marble * 8 + rng.normal(size=floor.shape) * 6)[..., None]
    art[(x % 40 < 2) | (y % 40 < 2)] *= .48
    result = propose(art.clip(0, 255).astype('uint8'))
    mask = result['mask']
    assert mask.shape == floor.shape and mask.dtype == bool
    assert 0 <= result['quality'] <= 1
    assert not mask[160, 165] and mask[220, 265] and mask[200, 400]
    iou = (mask & floor).sum() / (mask | floor).sum()
    assert iou > .9 and not mask[:20].any(), iou
    assert propose(np.zeros_like(base, dtype='uint8')) is None
    assert propose(base.astype('uint8')) is None
    print(round(iou, 4), json.dumps(result['evidence'], allow_nan=False))


if __name__ == '__main__':
    test_painted()
