"""Offline coverage check for #75.1.1. Inspect reviewed source as text only."""
from collections import Counter
from hashlib import sha256
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[2]
BASE = ROOT / 'evidence/production/universal-effects/r1'
REPORT = ROOT / 'evidence/production/background75/r1/1.1/coverage.json'
WAIT = re.compile(r"""…|<progress|\(['"]progress['"]\)|progressbar|aria-busy|\b(?:awaiting|waiting for|verifying |checking |loading |saving |restoring |preparing |syncing |uploading |downloading )""", re.I)


def read(path, expected):
    content = path.read_bytes()
    if sha256(content).hexdigest() != expected:
        raise SystemExit(f'Review changed source or approved record before remapping {path.name}')
    return content.decode('utf-8')


def compare(label, actual, expected):
    a, b = Counter(iter(actual)), Counter(iter(expected))
    if a != b:
        raise SystemExit(f'{label} missing {dict(b-a)} / extra {dict(a-b)}')


def main():
    data = json.loads(REPORT.read_text(encoding='utf-8'))
    edges = json.loads(read(BASE/'1.1/edges.json', data['edges']))['edges']
    approved = json.loads(read(BASE/'1.4/owners.json', data['owners']))['source']
    files = {e['to'] for e in edges if (e['from'], e['kind']) in (
        ('game/build.cjs', 'client-order'), ('android/build.sh', 'native-source-pool'))}
    files.update(('campaign/offline/worker.js', 'campaign/offline/loading.js'))
    for file in ('game/build.cjs', 'android/build.sh', 'app/build.gradle', 'tools/studio/assets.cjs',
                 'android/AndroidManifest.xml', 'campaign/offline/build-worker.cjs'):
        read(ROOT/file, approved[file]['sha256'])
    sources = {}
    markers = set()
    for file in sorted(files):
        if not file.endswith(('.java', '.js', '.cjs')):
            continue
        if approved[file]['action'] != 'isolate':
            raise SystemExit('Source decision changed. Review the wait boundary.')
        name = Path(file).name
        if name in sources:
            raise SystemExit(f'Ambiguous source name {name}')
        sources[name] = read(ROOT/file, approved[file]['sha256'])
        for line, text in enumerate(sources[name].splitlines(), 1):
            if not text.strip().startswith(('//', '/*', '*')) and WAIT.search(text):
                markers.add(f'{name}:{line}')

    phases = data['phases']
    fields = {'entry', 'owner', 'data', 'pause', 'completion', 'restart', 'disposition'}
    for key, phase in phases.items():
        if set(phase) != fields or not all(phase.values()) or phase['disposition'] not in (
                'local', 'authorized-network', 'foreground', 'input'):
            raise SystemExit(f'Incomplete phase {key}')
        for loc in phase['owner'].split():
            file, line = loc.split(':')
            if not 0 < int(line) <= len(sources[file].splitlines()):
                raise SystemExit(f'Missing source anchor {loc}')
    labels = re.search(r'const labels=\[(.*?)\];', sources['walk-debug.js'], re.S)[1]
    compare('stages', data['stages'], map(str, range(1, len(re.findall(r"'[^']*'", labels)))))
    cover = re.search(r'const resumeSteps=\{(.*?)\};', sources['session-ui.js'], re.S)[1]
    compare('cover', data['coverStages'], re.findall(r'(\d+):', cover))
    ops = set(re.findall(r"(?:case |(?:data\??\.op|(?<![.\w])op)===)'([^']+)'", sources['worker.js']))
    compare('worker', data['worker'], ops)
    hits = []
    used = set(data['stages'].values()) | set(data['related'])
    for group in data['worker'].values():
        used.update(group)
    for key, rows in data['waitSites'].items():
        used.add(key)
        for row in rows:
            name, lines = row.split(':')
            hits.extend(f'{name}:{n}' for n in lines.split(','))
    compare('visible candidates', hits, markers)
    compare('disposition', used, set(phases) | set(data['excluded']))
    print(json.dumps(dict(sources=len(sources), markers=len(markers), phases=len(phases),
                          disposition=Counter(x['disposition'] for x in phases.values()),
                          stages=len(data['stages']), cover=len(data['coverStages']),
                          operations=len(ops), exclusions=len(data['excluded']))))


if __name__ == '__main__':
    main()
