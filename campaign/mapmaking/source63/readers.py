"""Offline number votes. Scores are engine confidences, not calibrated probabilities."""
from functools import lru_cache
from hashlib import sha256
from pathlib import Path

import numpy as np
from PIL import ImageOps

from . import MODELS
from .extract import _engine, _rgb, ocr

_MODEL = 'ocr/en_PP-OCRv4_rec_infer.onnx'
_DICT = 'ocr/en_dict.txt'
ARTIFACTS = {
    _MODEL: '5ca59a096cf493d5fd5044b9ccc1bdea9229fbcf656bd76040ff80a00201ee16',
    _DICT: '5662df9d2d03f0e8ca0d3b0649d6acbab904b6a14b3d3521463c71c37c668ce3',
}
URLS = {
    _MODEL: 'https://huggingface.co/breezedeus/cnocr-ppocr-en_PP-OCRv4/resolve/main/en_PP-OCRv4_rec_infer.onnx',
    _DICT: 'https://raw.githubusercontent.com/PaddlePaddle/PaddleOCR/release/2.7/ppocr/utils/en_dict.txt',
}


@lru_cache(maxsize=1)
def _load(root, stamps):
    import onnxruntime as ort
    files = {}
    for name, digest in ARTIFACTS.items():
        data = (root / name).read_bytes()
        if sha256(data).hexdigest() != digest:
            return None
        files[name] = data
    alphabet = [''] + files[_DICT].decode().splitlines() + [' ']
    opts = ort.SessionOptions()
    opts.intra_op_num_threads = opts.inter_op_num_threads = 1
    session = ort.InferenceSession(files[_MODEL], opts, providers=['CPUExecutionProvider'])
    if session.get_outputs()[0].shape[-1] != len(alphabet):
        raise ValueError('PP-OCRv4 dictionary mismatch')
    return session, alphabet


def _paddle(model_dir):
    root = Path(model_dir).resolve()
    try:
        stamps = tuple((root / name).stat().st_ctime_ns for name in ARTIFACTS)
        return _load(root, stamps)
    except (ImportError, OSError):
        return None


def _tesseract_available():
    try:
        _engine()
        return True
    except (OSError, RuntimeError):
        return False


def availability(model_dir=MODELS):
    return dict(paddle=_paddle(model_dir) is not None, tesseract=_tesseract_available())


def _decode(row, alphabet):
    # CTC collapses repeats before removing blanks. Reject mixed labels intact.
    chars, scores = [], []
    previous = 0
    for t, k in enumerate(row.argmax(axis=1)):
        if k and k != previous:
            chars.append(alphabet[k])
            scores.append(float(row[t, k]))
        previous = k
    text = ''.join(chars).strip()
    if text.isascii() and text.isdecimal():
        return dict(text=text, confidence=min(1., max(0., sum(scores)/len(scores))), method='paddle')


def recognize(crops, model_dir=MODELS):
    """One ordered vote list per tight PIL crop. Missing readers abstain."""
    if not crops:
        return []
    tess = _tesseract_available()
    paddle = _paddle(model_dir)
    groups = [[] for _ in crops]
    tiles = []
    for i, crop in enumerate(crops):
        if not min(crop.size):
            continue
        gray = _rgb(crop).convert('L')
        lo, hi = gray.getextrema()
        if lo == hi:
            continue
        gray = ImageOps.autocontrast(gray)
        corners = [gray.getpixel((x, y)) for x in (0, gray.width-1) for y in (0, gray.height-1)]
        if sum(corners) < 510:
            gray = ImageOps.invert(gray)
        width = max(1, min(304, round(gray.width*36/gray.height)))
        tile = ImageOps.expand(gray.resize((width, 36)), (8, 6), fill=255)
        if tess:
            words = ocr(tile, psm=7, whitelist='0123456789')
            if len(words) == 1 and words[0]['text'].isdecimal():
                groups[i].append(dict(text=words[0]['text'], confidence=words[0]['confidence'],
                                      method='tesseract'))
        tiles.append((i, tile))

    if paddle:
        session, alphabet = paddle
        name = session.get_inputs()[0].name
        for start in range(0, len(tiles), 16):
            batch = tiles[start:start+16]
            inputs = np.zeros((len(batch), 3, 48, 320), dtype=np.float32)
            for j, (_, tile) in enumerate(batch):
                inputs[j, :, :, :tile.width] = np.asarray(tile, dtype=np.float32)/127.5 - 1
            rows, = session.run(None, {name: inputs})
            for (i, _), row in zip(batch, rows, strict=True):
                vote = _decode(row, alphabet)
                if vote:
                    groups[i].append(vote)
    return groups
