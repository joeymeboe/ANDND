"""Run the roster continuity check against verified, local release writers."""
from hashlib import sha256
from pathlib import Path
import argparse
import subprocess
import tempfile
import zipfile


ROOT = Path(__file__).resolve().parents[1]
CURRENT = '0.23'


def writer(version):
    name = f'ANDND-{version}'
    manifest = (ROOT / f'{name}-SHA256.txt').read_text().splitlines()
    apk = ROOT / f'{name}.apk'
    if f'{sha256(apk.read_bytes()).hexdigest()}  {apk.name}' not in manifest:
        raise ValueError('APK digest mismatch')
    with zipfile.ZipFile(apk) as archive:
        html = archive.read('assets/ANDND-Play.html')
    digest = sha256(html).hexdigest()
    if f'{digest}  ANDND-Play.html' not in manifest:
        raise ValueError('Game digest mismatch')
    print(f'PASS {version} APK and embedded game verified, HTML SHA-256 {digest}', flush=True)
    return extract(html, version)


def extract(html, version):
    text = html.decode()
    start = text.index('const SpellData = [')
    end = text.index('const CharacterUI=' if version != '0.8'
                     else 'const el=id=>document.getElementById(id);', start)
    js = text[start:end]
    if version in (CURRENT, '0.24', 'candidate'):
        # The bounded importer is bundled later, after browser controls.
        first = text.index('const Area=(()=>{')
        last = 'module.exports=Area;'
        area = text[first:text.index(last, first)+len(last)]
        js += '\n;' + area
    return js


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--candidate', type=Path)
    parser.add_argument('--sha256')
    args = parser.parse_args()
    with tempfile.TemporaryDirectory(prefix='andnd-roster-') as target:
        versions = ['0.8', '0.9', '0.10', '0.16', CURRENT]
        if args.candidate:
            data = args.candidate.read_bytes()
            if sha256(data).hexdigest() != args.sha256:
                raise ValueError('Candidate digest mismatch')
            print('Candidate SHA-256', args.sha256, flush=True)
            (Path(target) / 'candidate.js').write_text(extract(data, 'candidate'))
            versions.append('0.24')
        for version in versions:
            (Path(target) / f'{version}.js').write_text(writer(version))
        subprocess.run(['node', 'tests/production-roster.cjs', target,
                        'candidate' if args.candidate else CURRENT], cwd=ROOT, check=True)
