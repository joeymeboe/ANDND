"""Verify a signed release against the tested HTML and DEX without signing or sending.

Set JAVA_HOME, ANDROID_HOME and NODE_PATH as for the offline build.
python3 -B tests/release-audit.py --html-sha256 HEX --dex-sha256 HEX --self-test
Use the frozen emulator payload digests, never a digest read from the APK under test.
The default predecessor is the last versioned APK below the current manifest.
"""
import argparse
import hashlib
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory
from xml.etree import ElementTree as ET
from zipfile import BadZipFile, ZipFile

ROOT = Path(__file__).resolve().parents[1]
PKG = 'io.joey.briarwick'
PIN = 'df8f40ce2bde171c490678770c8053673cf619f7abb9bbfd3b87e5e294f89c26'
PERMISSION = 'android.permission.REQUEST_INSTALL_PACKAGES'
MANIFEST = Path('android/AndroidManifest.xml')
ORIGIN = b'https://appassets.androidplatform.net/ANDND-Play.html'
HTML = 'assets/ANDND-Play.html'
DEX = 'classes.dex'
RES = {'res/drawable-xxxhdpi-v4/hero.png', 'res/mipmap-xxxhdpi-v4/ic_launcher.png',
       'res/mipmap-anydpi-v26/ic_launcher.xml', 'resources.arsc'}
FILES = RES | {'AndroidManifest.xml', HTML, DEX, 'META-INF/BRIARWIC.SF',
               'META-INF/BRIARWIC.RSA', 'META-INF/MANIFEST.MF'}
# The isolated assembly has no player data, account config, archives, draft
# modules, build output, source books, or credentials to accidentally copy.
MODULES = """
area spell-data dm-rules player-content characters party-ledger dm-link zero-link44 dm-link-ui
minimap creator-ui session-ui campaign-app creator-origins creator-classes creator-gear creator-rules
tarocchi-deck44 pugilist44 mastermind44 expanded-classes44 advancement44
creator-martial43 creator-caster43 creator-spells43 creator-growth43 growth-ui house-choices43
""".split()
STYLES = 'campaign creator minimap growth'.split()
INPUTS = [MANIFEST, Path('tests/quest-bundle.cjs')]
INPUTS += [Path('game', name) for name in
           ('build.cjs', 'index.html', 'Cinzel.ttf', 'Cinzel-OFL.txt', 'campaign-sky.svg')]
INPUTS += [Path('game', name + '.js') for name in MODULES]
INPUTS += [Path('game', name + '.css') for name in STYLES]


class Rejected(Exception):
    pass


def require(ok, message):
    if not ok:
        raise Rejected(message)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def command(*args, cwd=ROOT):
    # Child output could include arbitrary untrusted APK strings. Keep it out of logs.
    env = dict(os.environ)
    if env.get('JAVA_HOME'):
        env['PATH'] = env['JAVA_HOME'] + '/bin:' + env['PATH']
    env.setdefault('NODE_PATH', str(Path.home() / '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules'))
    result = subprocess.run(args, cwd=cwd, env=env, capture_output=True, timeout=90)
    label = str(args[1]) if args[0] == 'node' else Path(args[0]).name
    require(result.returncode == 0, f'{label} failed its offline check')
    return result.stdout.decode('utf-8')


def rebuild(game_sha, inputs):
    with TemporaryDirectory(prefix='andnd-public-') as tmp:
        root = Path(tmp)
        for rel in inputs:
            src = ROOT / rel
            require(src.is_file() and src.resolve() == src, 'Missing or linked public input')
            (root / rel).parent.mkdir(exist_ok=True, parents=True)
            shutil.copyfile(src, root / rel)
        command('node', 'game/build.cjs', cwd=root)
        command('node', 'tests/quest-bundle.cjs', cwd=root)
        require(sha((root / 'ANDND-Play.html').read_bytes()) == game_sha, 'Public assembly mismatch')


def version(name):
    require(re.fullmatch(r'\d+(?:\.\d+){1,3}', name), 'Invalid version name')
    return tuple(map(int, name.split('.')))


def version_check(expected, previous, current):
    require(current == expected and current[0] > previous[0] and
            version(current[1]) > version(previous[1]), 'Manifest mismatch or version did not increase')


def filenames(names):
    require(len(names) == len(FILES) and set(names) == FILES, 'Unexpected, missing or duplicate APK member')


def payload(path):
    with ZipFile(path) as apk:
        filenames(apk.namelist())
        require(not apk.comment and sum(e.file_size for e in apk.infolist()) < 64 * 1024**2,
                'Unexpected archive comment or size')
        # read() verifies ZIP CRCs and checks that local names match the directory.
        return {name: apk.read(name) for name in FILES}


def signer(report):
    certs = re.findall(r'^Signer #\d+ certificate SHA-256 digest: ([0-9a-f]+)$', report, re.M)
    require(certs == [PIN] and 'Verified using v2 scheme (APK Signature Scheme v2): true' in report,
            'Release signature or signer mismatch')


def package(badging, xml):
    match = re.search(r"^package: name='([^']+)' versionCode='(\d+)' versionName='([^']+)'", badging, re.M)
    require(match and match[1] == PKG and f"launchable-activity: name='{PKG}.MainActivity'" in badging,
            'Wrong package or launcher')
    require("minSdkVersion:'26'" in badging and "targetSdkVersion:'35'" in badging,
            'Unexpected SDK versions')
    expected = [PERMISSION] + (['android.permission.INTERNET'] if int(match[2]) >= 44 else [])
    require(re.findall(r"^uses-permission[^:]*: name='([^']+)'", badging, re.M) == expected and
            len(re.findall(r'E: uses-permission\S* ', xml)) == len(expected), 'Unexpected Android permissions')
    require('application-debuggable' not in badging and ':debuggable(' not in xml and
            all(re.search(':' + key + r'\([^)]+\)=false', xml)
                for key in ['allowBackup', 'usesCleartextTraffic']), 'Expected private release with cleartext disabled')
    require(re.findall(r'E: (activity|activity-alias|receiver|provider|service) ', xml) ==
            ['activity', 'provider', 'receiver'] and
            re.findall(r':exported\([^)]+\)=(true|false)', xml) == ['true', 'false', 'false']
            and f'"{PKG}.updates"' in xml, 'Android components changed')
    return int(match[2]), match[3]


def inspect(path, tools):
    require(path.is_file(), 'Missing signed APK')
    signer(command(tools / 'apksigner', 'verify', '--verbose', '--print-certs', path))
    command(tools / 'zipalign', '-c', '4', path)
    result = package(command(tools / 'aapt2', 'dump', 'badging', path),
                     command(tools / 'aapt2', 'dump', 'xmltree', '--file', 'AndroidManifest.xml', path))
    require(path.name == f'ANDND-{result[1]}.apk', 'APK filename and internal version differ')
    return result


def check_game(files, game_sha, dex_sha, name):
    game, dex = files[HTML], files[DEX]
    require(sha(game) == game_sha and sha(dex) == dex_sha, 'Emulator HTML or Android bytecode mismatch')
    require(ORIGIN in dex and all(s in dex for s in (b'bell-lane-', b'campaign-v1', b'andnd://updates')),
            'Changed offline origin or native storage')
    required = (b'andnd.campaign.bookmarks.1', b'andnd.player.build.bell.1', b'areaUpdate',
                b'andnd://updates', b'DMFolder', b'CampaignApp', b'CampaignCreator', b'window.briarBack')
    require(all(s in game for s in required) and ('ANDND · ' + name).encode() in game,
            'Missing campaign, recovery or update controls')
    require(all(s not in game for s in (b'andnd.area.v1', b'andnd.bell.v1', b'worldGeometry(',
            b'const AreaUI=', b'const SquareUI=', b'const BellQuest', b'const LockhouseMap')),
            'Retired game module in release')
    forbidden = (b'private/', b'private\\', b'-----BEGIN PRIVATE KEY', b'-----BEGIN RSA PRIVATE KEY',
                 b'api.openai.com', b'ANDND_DM_API_KEY', b'/usr/bin/secret-tool',
                 b'__APP_VERSION__', b'__AREA_VERSION__', b'andnd.lantern.v1', b'andnd.spell-practice.v1')
    for data in (game, dex):
        require(not any(token in data for token in forbidden), 'Disallowed private or retired payload marker')


def self_test(files, html_sha, dex_sha, name, tools, path):
    tests = 0

    def reject(function, *args):
        nonlocal tests
        try:
            function(*args)
        except Rejected:
            tests += 1
        else:
            raise Rejected('A negative audit fixture passed')
    for names in [list(FILES) + [HTML], list(FILES) + ['private/test.json'], FILES - {DEX},
                  FILES - {HTML} | {'assets/../game.html'}]:
        reject(filenames, names)
    for current in [(9, '0.10'), (10, '0.9'), (8, '0.11')]:
        reject(version_check, current, (9, '0.9'), current)
    reject(version_check, (10, '0.10'), (9, '0.9'), (11, '0.11'))
    reject(signer, 'Verified using v2 scheme (APK Signature Scheme v2): true\nSigner #1 certificate SHA-256 digest: ' + '0'*64)
    badging = command(tools / 'aapt2', 'dump', 'badging', path)
    xml = command(tools / 'aapt2', 'dump', 'xmltree', '--file', 'AndroidManifest.xml', path)
    reject(package, badging.replace(PKG, 'example.changed'), xml)
    reject(package, badging + "\nuses-permission: name='android.permission.INTERNET'", xml)
    reject(package, badging.replace(PERMISSION, 'android.permission.READ_EXTERNAL_STORAGE'), xml)
    reject(package, badging + '\napplication-debuggable', xml)
    reject(package, badging, xml.replace('allowBackup', 'unexpectedBackup'))
    reject(package, badging, xml + '\nE: service (line=42)')
    for field in (DEX, HTML):
        reject(check_game, dict(files, **{field: b'changed'}), html_sha, dex_sha, name)
    marked = files[HTML] + b'private/synthetic-only'
    reject(check_game, dict(files, **{HTML: marked}), sha(marked), dex_sha, name)
    for marker in [b'const BellQuest', b'worldGeometry(', b'andnd.area.v1']:
        marked = files[HTML] + marker
        reject(check_game, dict(files, **{HTML: marked}), sha(marked), dex_sha, name)
    for marker in [b'andnd.campaign.bookmarks.1', b'areaUpdate', b'andnd.player.build.bell.1']:
        changed = files[HTML].replace(marker, b'changed')
        reject(check_game, dict(files, **{HTML: changed}), sha(changed), dex_sha, name)
    print('PASS', tests, 'negative checks for identity, permissions, components, package members, versions, signer, game, bytecode and private markers')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('apk', nargs='?', type=Path)
    parser.add_argument('--previous', type=Path)
    parser.add_argument('--html-sha256', required=True)
    parser.add_argument('--dex-sha256', required=True)
    parser.add_argument('--self-test', action='store_true')
    args = parser.parse_args()
    sdk = os.getenv('ANDROID_HOME') or os.getenv('ANDROID_SDK_ROOT')
    require(sdk, 'Set ANDROID_HOME to the installed SDK')
    tools = Path(sdk) / 'build-tools/35.0.0'
    source = ET.parse(ROOT / MANIFEST).getroot()
    android = '{http://schemas.android.com/apk/res/android}'
    expected = int(source.attrib[android + 'versionCode']), source.attrib[android + 'versionName']
    require(source.attrib['package'] == PKG, 'Wrong package in source manifest')
    path = args.apk or ROOT / f'ANDND-{expected[1]}.apk'
    earlier = [p for p in ROOT.glob('ANDND-*.apk') if re.fullmatch(r'ANDND-\d+(?:\.\d+){1,3}\.apk', p.name)
               and version(p.stem[6:]) < version(expected[1])]
    require(earlier or args.previous, 'Supply --previous for a signed predecessor')
    prior = args.previous or max(earlier, key=lambda p: version(p.stem[6:]))
    frozen = sha(path.read_bytes())
    previous, current = inspect(prior, tools), inspect(path, tools)
    version_check(expected, previous, current)
    files, old = payload(path), payload(prior)
    require(all(files[n] == old[n] for n in RES), 'Compiled public resources differ from previous release')
    check_game(files, args.html_sha256, args.dex_sha256, current[1])
    require(sha((ROOT / 'ANDND-Play.html').read_bytes()) == args.html_sha256, 'Workspace game differs')
    inputs = INPUTS.copy()
    for _ in range(2):
        rebuild(args.html_sha256, inputs)
    require(frozen == sha(path.read_bytes()), 'APK changed during verification')
    print('PASS', PKG, previous, 'to', current, 'min 26, target 35, local installer and network permissions only')
    print('PASS aligned package, same single pinned signer SHA-256', PIN)
    print('PASS exact ZIP allowlist and unchanged resources', *sorted(FILES))
    print('PASS offline origin', ORIGIN.decode(), 'and unchanged campaign bookmarks, saved drafts, native storage and update hooks')
    print('PASS two isolated assemblies from', len(inputs), 'public files and retired-mode checks')
    print('Game SHA-256', args.html_sha256)
    print('DEX SHA-256', args.dex_sha256)
    print('Signed APK SHA-256', frozen)
    if args.self_test:
        self_test(files, args.html_sha256, args.dex_sha256, current[1], tools, path)


if __name__ == '__main__':
    try:
        main()
    except (Rejected, OSError, ValueError, KeyError, BadZipFile, ET.ParseError, subprocess.TimeoutExpired) as exc:
        print('FAIL', str(exc) if isinstance(exc, Rejected) else type(exc).__name__, file=sys.stderr)
        sys.exit(1)
