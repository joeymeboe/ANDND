"""Build a fresh private holdout. Freeze all inputs before invoking either reader."""
import hashlib
import json
import random
import secrets
from pathlib import Path

from PIL import Image, ImageDraw


def layout(seed):
    rng = random.Random(seed)
    # Jittered rooms, a random spanning tree, and an isolated annex.
    width, height = 48, 36
    tiles = [[' '] * width for _ in range(height)]
    centers = {}
    for j in range(3):
        for i in range(4):
            x, y = i * 12 + rng.randint(5, 6), j * 12 + rng.randint(5, 6)
            centers[i, j] = (x, y)
            dx, dy = rng.randint(2, 4), rng.randint(2, 4)
            for r in range(y-dy, y+dy+1):
                for c in range(x-dx, x+dx+1):
                    tiles[r][c] = '.'
    tree = {(0, 0)}
    while len(tree) < len(centers)-1:
        a, b = rng.choice([(a, b) for a in sorted(tree) for b in centers
                           if b not in tree and b != (3, 2)
                           and sum(abs(i-j) for i, j in zip(a, b)) == 1])
        tree.add(b)
        x, y = centers[a]
        tx, ty = centers[b]
        threshold = False
        while (x, y) != (tx, ty):
            if x != tx:
                x += 1 if x < tx else -1
            else:
                y += 1 if y < ty else -1
            if tiles[y][x] == ' ':
                tiles[y][x] = '.' if threshold else '+'
                threshold = True
    for y, row in enumerate(tiles):
        for x, tile in enumerate(row):
            if tile != ' ':
                continue
            if any(tiles[r][c] in '.+'
                   for r in range(max(0, y-1), min(height, y+2))
                   for c in range(max(0, x-1), min(width, x+2))):
                row[x] = '#'
    return [''.join(row) for row in tiles]


def freeze(out):
    out.mkdir(mode=0o700)
    seed = secrets.randbits(64)
    rows = layout(seed)
    pitch = 20
    palette = {' ': '#101820', '#': '#525e68', '.': '#dce8e8', '+': '#e68839'}
    image = Image.new('RGB', (len(rows[0])*pitch, len(rows)*pitch))
    draw = ImageDraw.Draw(image)
    crossings = []
    for y, row in enumerate(rows):
        for x, tile in enumerate(row):
            a, b = x*pitch, y*pitch
            draw.rectangle((a, b, a+pitch-1, b+pitch-1), palette[tile])
            if tile in '.+':
                for i, j in [(x+1, y), (x, y+1)]:
                    if rows[j][i] in '.+':
                        crossings.append([[x, y], [i, j]])
    image.save(out/'image.png')
    (out/'truth.json').write_text(json.dumps(dict(seed=str(seed), pitch=pitch, rows=rows, crossings=crossings)))
    sources = [out/'truth.json', out/'image.png', Path(__file__)]
    prior = Path('private/mapmaking/atlas63')
    for run in ('publishers', 'outlines-v2'):
        for name in ('dyson', 'dice'):
            sources.extend(prior/run/name/'first'/f for f in ('observations.json','journey.json','plan.json'))
    sources.extend(Path('evidence/production/map-geometry63/outlines-v2')/f for f in ('freeze.json','comparison.json'))
    hashes = {str(p): hashlib.sha256(p.read_bytes()).hexdigest() for p in sources}
    (out/'lock.json').write_text(json.dumps(hashes, indent=2))
    print(hashlib.sha256((out/'lock.json').read_bytes()).hexdigest())


if __name__ == '__main__':
    freeze(Path('private/priority-pipeline/69/measure69/frozen'))
