"""Independent, aggregate-only #21 / #20 to #27 comparison. Never exports a join."""
from hashlib import sha256
from pathlib import Path
import json
import re
import sys

ROOT = Path(__file__).resolve().parents[2]
PROOF = ROOT / 'evidence/production'
PRIVATE = ROOT / 'private/campaigns'
MAPS = PRIVATE / 'production-maps/31'


def check(ok):
    if not ok:
        raise ValueError('incompatible evidence')


def pinned(path, expected):
    check(path.is_file() and not path.is_symlink())
    data = path.read_bytes()
    check(sha256(data).hexdigest() == expected)
    return data


def tag(data):
    raw = json.dumps(data, sort_keys=True, allow_nan=False, separators=(',', ':')) + '\n'
    return sha256(raw.encode()).hexdigest()


def roster(packet, review, area):
    check(packet['authority'] == 'restricted-reader' and packet['permissions'] == []
          and packet['physicalPlacement'] is None)
    check({'campaign-approval', 'outside-group', 'physical-approach'} <= set(packet['exclusions']))
    claims = {key: [(x, row['id']) for row in review['places'] for x in row[key]]
              for key in ('people', 'roles', 'encounters')}
    check([len(v) for v in claims.values()] == [2, 2, 1])
    places = {place for entries in claims.values() for _, place in entries}
    check(len(places) == 3)
    check(set(packet['roles']) == {tag(['roles', *c]) for c in claims['roles']})
    check(len(packet['roles']) == len(packet['actors']) == 2)
    people = {tag(p['id']): (p['id'], p['at']) for p in area['people']}
    check(len(people) == len(area['people']) == 2 and set(people.values()) == set(claims['people']))
    check({a['reader'] for a in packet['actors']} == set(people))
    for a in packet['actors']:
        check(a['initial'] == tag(['people', *people[a['reader']]]))
        check(a['roles'] == packet['roles'] and a['variant'] is None)
    t, enc = packet['tactical'], area['encounter']
    template = enc['map']['encounter']['template']
    check(claims['encounters'] == [(template, enc['at'])])
    check(t['scope'] == 'reader-only' and t['guideEncounter'] is None)
    check(t['map'] == tag(enc['map']) and t['source'] == tag(enc)
          and t['claim'] == tag(['encounters', template, enc['at']]))
    owners = {a['id'] for a in packet['actors']} | {packet['cohort'], t['id']}
    check(len(owners) == 4 and owners == {p['owner'] for p in packet['policies']})
    check(len({(p['owner'], p['phase']) for p in packet['policies']}) == len(packet['policies']) == 10)
    cases = packet['cases']
    check(len(cases) == len({c['reference'] for c in cases}) == 5)
    check({c['template'] for c in cases} == {t['id']} and sum(c['operations'] for c in cases) == 131)
    return places, template


def attachments(handoff, assets, sockets, occupied):
    for group, count in [('frames', 75), ('owners', 536)]:
        check(len(handoff[group]) == count and all(v['permissions'] == [] for v in handoff[group].values()))
    bindings = {b['asset']: b for b in handoff['attachments']}
    check(len(bindings) == len(handoff['attachments']) == 16)
    check(set(bindings) == {a['file'] for a in assets.values()} == {s['file'] for s in sockets.values()})
    check(len(sockets) == 16 and all(s['permissions'] == [] for s in sockets.values()))
    for b in bindings.values():
        check(b['frame'] in handoff['frames'])
        if b['identity'] is None:
            check(b['status'] == 'named only')
        else:
            check(b['status'] == 'survey only' and handoff['owners'][b['identity']]['frames'] == [b['frame']])
    named = {k for k, v in assets.items() if bindings[v['file']]['identity'] is None}
    check(len(named) == 2 and len(named & occupied) == 1)
    return len(named), len(named & occupied)


def scene_join(packet, review, area, occupied, public):
    scene = json.loads(pinned(MAPS/'scene.json', packet['files']['scene']))
    exceptions = json.loads(pinned(MAPS/'exceptions.json', packet['files']['exceptions']))
    models, boundaries, sockets, handoff = [
        json.loads(pinned(MAPS/name, scene['pins'][name]))
        for name in ('models.json', 'boundaries.json', 'sockets.json', 'handoff.json')]
    check(all(d['permissions'] == [] for d in (scene, exceptions, models, boundaries, sockets, handoff)))
    check(handoff['pins']['models'] == scene['pins']['models.json'])
    index = pinned(PROOF/'20/handoff31.log',
        '94619deab4b8b5588afb6dae601af45af026323e9421c43b1498281fd9e708c3').decode().splitlines()
    check(index[1].endswith('digest ' + scene['pins']['handoff.json']) and index[2].startswith('HOLD '))
    check(exceptions['scene'] == scene['revision'])
    assets = {a['place']: a for a in models['models']}
    check(len(assets) == len(models['models']) == len({a['id'] for a in assets.values()}) == 16)
    check(set(assets) == {p['id'] for p in review['places']} == {r['place'] for r in area['rooms']})
    check(len(models['files']) == 18 and public.isdisjoint(models['files'].values()))
    for name, pin in models['files'].items():
        pinned(MAPS/name, pin)
    check(all(v['file'] in models['files'] for v in assets.values()))
    named, active_named = attachments(handoff, assets, sockets['locations'], occupied)
    counts = json.loads(index[0].removeprefix('PASS '))
    check(counts['assets'] == len(assets) and counts['keyed'] == len(assets) - named
          and counts['missing'] == named and counts['owners'] == len(handoff['owners'])
          and counts['frames'] == len(handoff['frames']))
    frames = scene['frames']
    check(len(frames) == len({f['receipt'] for f in frames}) == 82)
    check(all(f['asset'] == assets[f['place']]['id'] for f in frames))
    edges = {(r[k], r['id']) for r in area['routes'] for k in ('from', 'to')}
    check(len(edges) == 32 and edges == {(f['place'], f['route']) for f in frames})
    limited = exceptions['routes']
    check(len(limited) == 2 and sum(f['route'] in limited for f in frames) == 10)
    check(all(v['physicalClearance'] is v['tactical'] is False and v['feet'] is None
              and v['permits'] == [] for v in limited.values()))
    return dict(places=len(assets), surveyOnly=len(assets)-named, namedOnly=named,
                placesWithClaims=len(occupied), claimSurveyOnly=len(occupied)-active_named,
                claimNamedOnly=active_named, sceneReceipts=len(frames), endpoints=len(edges),
                restrictedTransitions=len(limited), indexedFiles=len(models['files']))


def samples_checked(samples):
    classes = {'fighter', 'wizard', 'pugilist', 'baker', 'armor', 'rune-armor', 'wolf'}
    expected = {(c, z, a) for c in classes for z in (1.95, .76) for a in (0, 90, 180, 270)}
    check(len(samples) == len(expected) == len({s['sha'] for s in samples}))
    check({(s['cls'], s['zoom'], s['angle']) for s in samples} == expected)
    check(all(s['pixels'] >= 350 and s['margin'] >= 17 and 0 < s['minZ'] <= .031
              and s['pxError'] == 0 and s['error'] <= .000057 for s in samples))
    return classes


def public_review(packet, template):
    path = PROOF/'27'
    samples = json.loads(pinned(path/'actors27.json',
        '307c69560b943702658cf997a35d5fb3eba071745226d642bef0faa1fdebe885'))['samples']
    pinned(path/'actors27.png', '82a76e551be3b83f47815476c6c35a7b5c4fa0c3174e64692059ab3335e27014')
    classes = samples_checked(samples)
    table = pinned(ROOT/'game/square-map.js', packet['engines']['square-map']).decode()
    profiles = re.findall(r"^\s*'([a-z-]+)':\{name:'[^']*',cls:'([a-z-]+)',([^}]+)\}", table, re.M)
    (base, fields), = [(c, f) for key, c, f in profiles if key == template]
    check(('rune-armor' if base == 'armor' and 'missile:true' in fields else base) in classes)
    manifest = pinned(path/'models.log',
        '123e5b3a5858fac58193da72d52048ee3a6d1965c1fd2b793a64d0e41d6d4740').decode()
    files = {name: digest for digest, name in re.findall(r'^([0-9a-f]{64}) +([^\s]+)$', manifest, re.M)
             if not name.endswith('.js')}
    check(len(files) == 12)
    for name, pin in files.items():
        pinned(ROOT/name, pin)
    meshes = json.loads((ROOT/'game/scene.json').read_bytes())['meshes']
    cursor = 0
    for mesh in meshes:
        check(mesh['first'] == cursor and mesh['count'] > 0 and mesh['count'] % 3 == 0)
        cursor += mesh['count']
    check(len(meshes) == 22 and cursor * 16 == (ROOT/'game/scene.bin').stat().st_size)
    scripts = pinned(path/'sources31.log',
        'f702666207f53fb77627f28f8b7d1f1e1883f9af1ff2395c135f94e672ebbfb5').decode().splitlines()
    check(len(scripts) == 5)
    changed = sorted(n for pin, n in map(str.split, scripts) if sha256((ROOT/n).read_bytes()).hexdigest() != pin)
    return set(files.values()), dict(classes=len(classes), samples=len(samples), files=len(files),
                                     meshes=len(meshes), triangles=cursor//3, changedScripts=changed,
                                     compatibleTemplateTypes=1), samples


def main():
    packet = json.loads(pinned(PRIVATE/'production-source/actor-cluster31.json',
        '27fe207eb3ef8135b450173fffb56b99308cd329ade5410da8b9922921d6202d'))
    accepted = json.loads(pinned(PROOF/'21/actor-cluster31.log',
        'e7a05a00c6704dc42a51280335d0f9204dfbb078d7b6703b62250982c75b5134'))
    for name, pin in packet['evidence'].items():
        pinned(PROOF/name, pin)
    check(accepted['manifest']['productionPermissions'] == accepted['writer']['physicalGrants'] == 0)
    check(accepted['manifest']['widerCombatAssignments'] == 0)
    review = json.loads(pinned(PRIVATE/'production-source/intro.json', packet['files']['review']))
    area = json.loads(pinned(PRIVATE/'production-maps/intro.andnd', packet['files']['staged']))
    occupied, template = roster(packet, review, area)
    public, results, samples = public_review(packet, template)
    scene = scene_join(packet, review, area, occupied, public)
    # Mutate in memory only. Test the semantic guards independently of file pins.
    invalid = [(roster, (dict(packet, **change), review, area)) for change in (
        dict(permissions=[True]), dict(physicalPlacement=True), dict(roles=packet['roles'][:1]),
        dict(tactical=dict(packet['tactical'], guideEncounter=True)),
        dict(actors=packet['actors'][:1]*2))]
    invalid.append((samples_checked, ([dict(samples[0], cls='unreviewed'), *samples[1:]],)))
    for fn, args in invalid:
        try:
            fn(*args)
        except ValueError:
            continue
        raise RuntimeError('negative control accepted')
    print(json.dumps(dict(offlineRoster=dict(people=len(packet['actors']), roleSlots=len(packet['roles']),
                         templates=1, cases=len(packet['cases'])), scene=scene, publicReview=results,
                         productionGrants=0, physicalGrants=0, rejectedControls=len(invalid)), sort_keys=True, indent=2))


if __name__ == '__main__':
    try:
        main()
    except Exception as error:
        # Exception messages may contain source text or private file names.
        tb = error.__traceback__
        lines = []
        while tb:
            if tb.tb_frame.f_code.co_filename == __file__:
                lines.append(tb.tb_lineno)
            tb = tb.tb_next
        print('Comparison failed', type(error).__name__, lines, file=sys.stderr)
        sys.exit(1)
