"""Read-only comparison for the frozen first-session page and issued package."""
from base64 import b64encode
from pathlib import Path
import re
import runpy
import sys
from zipfile import ZipFile

tools = runpy.run_path(str(Path(__file__).with_name('world-isolation39.py')))
root, reports = tools['ROOT'], tools['REPORTS']
check, digest = tools['check'], tools['digest']
page = '38d5a3c7fcf65c0a518cc5d04dac926a6584a5ba2e59291049eb85687a8a6cdd'
source = 'd00b8c7d35abd8b0807c74346bcc38ab3cd330171bdb2f76c4f6722e2cdc5fa3'
protected = {
    'open40': '788b94aaf4eb1ece489d1442893469d21ac62b0c3ad20124ac8ea4bbf017b2cd',
    'occupancy_open40': '6136d56b1dc2b9e0567fbef50fbe1fd825582857446c4856c95b56c2616b2876',
    'extend40': '0efad8be35d1bc50018143ef01c928e2a314f16f93b248a82015fa883a006dcc',
    'onward40': 'c5d4992a2d01e1b5347f281efdb1bce4ca3553ab431316d524fc385be78c7cb3',
}


def restricted(public, hashes, printed):
    for name, pin in protected.items():
        data = tools['protected']('31/' + name + '.json', pin)
        check(pin not in hashes | printed and data not in public and b64encode(data) not in public)
    for name in ['room-session40', 'room-board40', 'room-observation40', 'dm-session40']:
        check((name + '.cjs').encode() not in public)
    print('PASS four additional private records and four desktop-only module names excluded.')


def compare(signed):
    manifest = (reports / '31/source40.sha256').read_bytes()
    check(digest(manifest) == source)
    lines = [row.split('  ', 1) for row in manifest.decode().splitlines()]
    files = {name: pin for pin, name in lines}
    check(len(files) == len(lines) and files['ANDND-Play.html'] == page)
    check(not any('private' in Path(name).parts for name in files))
    if signed:
        proof = (reports / '31/signed40.log').read_text()
        check('exact ZIP allowlist' in proof and 'Game SHA-256 ' + page in proof)
        pin, = re.findall(r'^Signed APK SHA-256 ([a-f0-9]{64})$', proof, re.M)
        package = root / 'ANDND-0.40.apk'
        check(not package.is_symlink() and digest(package.read_bytes()) == pin)
        with ZipFile(package) as z:
            members = [n for n in z.namelist() if not n.startswith('META-INF/')]
            check(len(members) == len(set(members)) == 7)
            html = z.read('assets/ANDND-Play.html')
            contents = [z.read(n) for n in members]
        print('PASS matched integration signature report and exact package', pin)
    else:
        html = (root / 'ANDND-Play.html').read_bytes()
        contents = [html]
    check(digest(html) == page)
    for name in ('game/minimap.js', 'game/minimap.css', 'game/session-ui.js'):
        data = (root / name).read_bytes()
        check(digest(data) == files[name] and data.strip() in html)
    print('PASS integrated minimap, styles and session controls match the frozen', len(files), 'entry manifest.')
    tools['compare_assets'](contents, html, 'signed 0.40' if signed else 'frozen 0.40 page only', restricted)


if __name__ == '__main__':
    try:
        check(sys.argv[1:] in (['--signed'], ['--page']))
        compare(sys.argv[1] == '--signed')
    except Exception as error:
        import traceback
        print('HOLD asset comparison', type(error).__name__, [f.lineno for f in traceback.extract_tb(error.__traceback__)])
        raise SystemExit(1)
