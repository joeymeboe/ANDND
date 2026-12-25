"""Refit the small visual classifier from explicit, local, reviewed examples only."""
from collections import defaultdict
from hashlib import sha256
import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image

from . import MODELS, semantic

FORMAT = 'andnd.map-region-profile.1'


def _hash(obj):
    return sha256(json.dumps(obj, sort_keys=True, separators=(',',':'), allow_nan=False).encode()).hexdigest()


def fit(path):
    """Each review pins a page raster and a rectangle. Never consume predictions as truth."""
    path = Path(path).resolve(strict=True)
    reviews = json.loads(path.read_bytes())
    samples = defaultdict(list)
    seen = set()
    for row in reviews:
        label = row['kind']
        if (label not in semantic.PROMPTS or row['verified'] is not True
                or not row['reviewer'].strip() or not row['reason'].strip()):
            raise ValueError('explicit verified label, reviewer and reason required')
        page = (path.parent / row['image']).resolve(strict=True)
        if not page.is_relative_to(path.parent) or sha256(page.read_bytes()).hexdigest() != row['raster']:
            raise ValueError('review image changed or outside the study')
        box = tuple(row['box'])
        ident = (row['raster'],box)
        if ident in seen:
            raise ValueError('duplicate or contradictory region review')
        seen.add(ident)
        with Image.open(page) as image:
            x,y,r,b = box
            if not all(type(i) is int for i in box) or not (0<=x<r<=image.width and 0<=y<b<=image.height):
                raise ValueError('invalid review box')
            v, _ = semantic.embed(image.crop(box), MODELS)
        samples[label].append(v)
    if len(samples) < 2:
        raise ValueError('at least two reviewed classes required')
    profile = dict(format=FORMAT, encoder=semantic.ARTIFACTS['vision_model_quantized.onnx'],
                   reviews=_hash(reviews), counts={k:len(v) for k,v in samples.items()},
                   centroids={k:semantic._unit(np.mean(v,axis=0)).tolist() for k,v in samples.items()})
    return dict(profile,digest=_hash(profile))


def load(path):
    if path is None:
        return None
    data = json.loads(Path(path).read_bytes())
    digest = data.pop('digest')
    centers = data['centroids']
    if (data['format'] != FORMAT or data['encoder'] != semantic.ARTIFACTS['vision_model_quantized.onnx']
            or _hash(data) != digest or len(centers)<2 or not set(centers)<=set(semantic.PROMPTS)):
        raise ValueError('incompatible or altered region profile')
    for center in centers.values():
        v = np.asarray(center,dtype=float)
        if v.shape != (512,) or not np.isclose(np.linalg.norm(v),1,atol=.001):
            raise ValueError('invalid region profile vector')
    return dict(data,digest=digest)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('reviews',type=Path)
    parser.add_argument('new_profile',type=Path)
    args = parser.parse_args()
    result = fit(args.reviews)
    with args.new_profile.open('x') as f:
        json.dump(result,f,sort_keys=True,allow_nan=False)
    print(json.dumps(dict(digest=result['digest'],counts=result['counts'])))


if __name__ == '__main__':
    main()
