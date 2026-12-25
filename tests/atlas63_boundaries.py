"""Offline generated controls for retained-neighbor inspection."""
import json
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from campaign.mapmaking.atlas63.boundaries import inspect
import numpy as np


def check():
    grid = dict(rows=2, cols=3, x=17.25, y=19.75, dx=42.5, dy=50.25)
    mask = np.ones((145, 170), bool)
    ink = np.zeros_like(mask)
    image = np.full((*mask.shape, 3), 245, np.uint8)
    image[:, 59:61] = 15
    image[70:72] = 25
    image[35:55, 99:105] = 0  # short symbol
    image[20:70, 64:69] = 0
    ink[:, 59:61] = True
    ink[20:70, 64:69] = True
    mask[74:81, 65:102] = False
    result = inspect(image, grid, mask, ink, ['...', '..#'])
    json.dumps(result)
    assert result['walls'] == [[[0,0],[0,1]], [[0,1],[1,1]]], result
    assert result['evidence']['checked'] == 5 and not result['holds']
    assert result['evidence']['disagreements'] == 1
    image[36:53, 64:69] = 245
    ink[36:53, 64:69] = False
    assert not inspect(image, grid, ~ink, ink, ['...', '...'])['walls']

    ink[70:121, 97:102] = True
    result = inspect(image, grid, np.ones_like(mask), ink, ["...", "..."])
    assert result["walls"] == [[[1,1],[1,2]]], result
    assert result["evidence"]["cuts"][0]["reasons"] == ["barrier"]

    rng = np.random.default_rng(63)
    image[:] = rng.integers(0, 32, image.shape) + [60, 49, 33]
    image[:, 59:61] = 190
    image[66:74, 17:60] = [208, 181, 140]
    image[70:72, 60:] = 20
    mask[:] = True
    result = inspect(image, grid, mask, None, ['...', '...'])
    assert result['walls'] == [[[0,0],[1,0]]], result
    assert result['evidence']['cuts'][0]['reasons'] == ['rgb']
    result = inspect(image, dict(grid, x=-37), mask, None, ['..#', '###'])
    assert result['holds'] and result['evidence']['outside'] == 1
    print('Offset cuts, closed cells, opening, thin rules, symbol, painted floor and bounds passed')


if __name__ == '__main__':
    check()
