"""Compare the exact signed release's public assets against restricted review files.

No source strings, paths, positions or model pixels may enter a failure report.
Restricted inputs are the prepared area, model assets, rasters and projection receipts.
"""
from base64 import b64decode, b64encode
from hashlib import sha256
import json
import os
from pathlib import Path
import re
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
PRIVATE = ROOT / 'private/campaigns/production-maps'
REPORTS = ROOT / 'evidence/production'
APK = '96f6ae26a2c49be8abf9e5b670d2e10c60cb6d0aa5321fa3862afc7128908fcf'
PAGE = '7345555884c00c750f1c2a7841dc14c16faf66c13014c0a525c70bef1d1d4b9f'


def check(v):
    if not v:
        raise ValueError('Unverified package or restricted match')


def digest(raw):
    return sha256(raw).hexdigest()


def protected(name, expected=None):
    p = PRIVATE / name
    info = p.lstat()
    check(p.resolve() == p and p.is_file() and info.st_nlink == 1)
    check(info.st_uid == os.getuid() and not info.st_mode & 0o077)
    raw = p.read_bytes()
    check(not expected or digest(raw) == expected)
    return raw


def run():
    package = ROOT / 'ANDND-0.39.apk'
    check(digest(package.read_bytes()) == APK)
    proof = (REPORTS / '31/signed39.log').read_text()
    check(APK in proof and PAGE in proof and 'exact ZIP allowlist' in proof)
    with ZipFile(package) as apk:
        members = [p for p in apk.namelist() if not p.startswith('META-INF/')]
        check(len(members) == len(set(members)) == 7)
        contents = [apk.read(name) for name in members]
        html = apk.read('assets/ANDND-Play.html')
    check(digest(html) == PAGE)
    compare_assets(contents, html, 'signed release')


def compare_assets(contents, html, scope, extra=None):
    """Apply the same content checks after each owner verifies its own inputs."""
    # The projected room decoder checks an eight-byte PNG signature. It
    # is a string literal, not an embedded image. Keep it in the raw scan.
    signature = b"v.image.startsWith('data:image/png;base64,iVBORw0KGgo')"
    check(html.count(signature) == int(extra is not None))
    embeds = re.findall(rb'data:[^;,\s]+;base64,([a-zA-Z0-9+/=]+)', html.replace(signature, b''))
    scene = re.findall(rb'function worldGeometry\(\)\{return "([a-zA-Z0-9+/=]+)"', html)
    check(len(scene) == 1 and len(embeds) == 6)
    decoded = [b64decode(raw, validate=True) for raw in embeds + scene]
    check(decoded[-1] == (ROOT / 'game/scene.bin').read_bytes())
    public = b'\0'.join(contents + decoded)
    hashes = set(map(digest, contents + decoded))
    area = json.loads(protected('intro.andnd', '71708ff021b7e86f8613cea86a08163a9d6711ff83fc523b50bd7ad76dee8c8a'))
    phrases = {obj[k].strip() for key in ('events', 'facts', 'people', 'places') for obj in area[key]
               for k in ('text', 'words', 'line') if isinstance(obj.get(k), str) and len(obj[k].strip()) >= 12}
    check(len(phrases) == 42 and all(f['text'].strip() in phrases for f in area['facts']))
    for text in phrases | {area['digest'], 'canary_'}:
        for encoded in {text.encode(), json.dumps(text)[1:-1].encode(), json.dumps(text, ensure_ascii=False)[1:-1].encode()}:
            check(encoded not in public)
    models = json.loads(protected('31/models.json', '17c03d216bf61e93792ea04c04da882febefb9253f8c1557b7b9086d525a0553'))
    inventory = json.loads(protected('pressure38.json', 'e87224ffc8003d057a90060e6a299771745a41663e906a72497016daeefd2654'))
    render = inventory['projections']
    pictures = {v['sha'] for row in render for v in row['views']}
    check(len(render) == 71 and len(models['files']) == 18)
    files = set(models['files'])
    files.update(p.name for p in (PRIVATE/'31').iterdir() if p.suffix in ('.obj', '.mtl', '.png'))
    withheld = pictures | {row['projection'] for row in render}
    for name in files:
        check(Path(name).name == name)
        raw = protected('31/' + name, models['files'].get(name))
        withheld.add(digest(raw))
        check(raw not in public and b64encode(raw) not in public)
    check(not hashes & withheld)
    printed_hashes = set(h.decode() for h in re.findall(rb'(?<![a-f0-9])[a-f0-9]{64}(?![a-f0-9])', public))
    check(not printed_hashes & withheld)
    if extra:
        extra(public, hashes, printed_hashes)
    print('PASS', scope, digest(html), len(contents), 'payload members,', len(decoded), 'decoded embeds including the exact public mesh.')
    print('PASS', len(phrases), 'protected phrases, all fact text, review digest and canary prefix excluded.')
    print('PASS', len(files), 'raw and base64 files including 18 model inputs,', len(render), 'frame hashes and', len(pictures), 'projected image hashes absent.')
    print('HOLD exact encodings and digests only. No semantic review of future transformations or new permissions.')


if __name__ == '__main__':
    try:
        run()
    except Exception as error:
        import traceback
        print('HOLD isolation comparison', type(error).__name__, [f.lineno for f in traceback.extract_tb(error.__traceback__)])
        raise SystemExit(1)
