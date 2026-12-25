"""Verify pinned public CPU model files. Download only on explicit setup request."""
import argparse
from hashlib import sha256
import os
from pathlib import Path
import sys
import tempfile
from urllib.request import urlopen

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from campaign.mapmaking.source63 import layout, semantic, readers, MODELS


def verify(download=False):
    base = f'https://huggingface.co/Xenova/clip-vit-base-patch32/resolve/{semantic.REV}/'
    targets = [(layout.MODEL, layout.MODEL_URL, layout.SHA256)]
    targets.extend((name, readers.URLS[name], digest) for name,digest in readers.ARTIFACTS.items())
    for name, digest in semantic.ARTIFACTS.items():
        url = base + ('onnx/' if name.endswith('.onnx') else '') + name
        targets.append(('semantic/'+name,url,digest))
    for name,url,digest in targets:
        path = MODELS / name
        if path.is_file() and sha256(path.read_bytes()).hexdigest()==digest:
            print('verified',name)
            continue
        if not download or path.exists():
            raise SystemExit('Missing or changed model '+name+'. Keep earlier versions separate.')
        path.parent.mkdir(parents=True,exist_ok=True,mode=0o700)
        with urlopen(url, timeout=90) as response:
            data=response.read(100000001)
        if sha256(data).hexdigest() != digest:
            raise SystemExit('Incorrect model bytes for '+name)
        with tempfile.NamedTemporaryFile(dir=path.parent) as f:
            f.write(data)
            f.flush()
            os.link(f.name,path)
        print('installed',name)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--download',action='store_true')
    verify(parser.parse_args().download)
