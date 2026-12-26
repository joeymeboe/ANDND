"""Isolated inputs for the central engine registry, without app or player data."""
import json
from pathlib import Path
import sys
import tempfile

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'tools'))
from engine_registry import registry as er


def reject(call, expected):
    try:
        call()
    except ValueError as exc:
        assert expected in str(exc), exc
    else:
        raise AssertionError(expected)


with tempfile.TemporaryDirectory() as tmp:
    root = Path(tmp)
    files = {}

    def put(name, text):
        path = root / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(text.encode())
        files[name] = er.digest(path.read_bytes())

    plan = 'design/production/lighting-engine.md'
    catalog = er.CATALOG + 'fixture.json'
    light = dict(id='light', name='Light', group='world', capability='Light | shadow', limit='Demo',
                 sources=['game/lights/*.js'], plans=[plan], depends=[], todo=12)
    camera = dict(light, id='view', name='View', depends=['light'], sources=['game/view.js'])
    ui = dict(camera, id='controls', name='Controls', depends=['view'], sources=['game/controls.js'])
    records = [light, camera, ui]
    put(catalog, json.dumps(records))
    put(plan, '# Lighting')
    put('TODO.md', '- [ ] **Light** (#12)\n  **50%** · 1/2 checks\n')
    source = 'game/lights/light.js'
    for k in (source, 'game/view.js', 'game/controls.js'):
        put(k, 'first')
    first = er.build(root, files)
    a, b, c = first['engines']
    assert b['used_by'] == ['controls'] and c['used_by'] == []
    assert er.affected(first, {source}) == dict(direct=['light'], downstream=['controls','view'])
    assert er.affected(first, {'TODO.md'})['direct'] == ['controls', 'light', 'view']
    assert not first['candidates']
    assert 'Light &#124; shadow' in er.markdown(first)
    assert '50% (1/2)' in er.markdown(first)
    page, summary = er.prepare(root, files, {source})
    assert summary['direct']==['light'] and er.write(root, files, page) == 'updated'
    index = root / er.OUTPUT
    files[er.OUTPUT] = er.digest(index.read_bytes())
    assert er.write(root, files, page) == 'current'
    put('TODO.md', '- [x] **Light** (#12)\n  **100%** · 2/2 checks\n')
    assert '100% (2/2)' in er.markdown(er.build(root, files))
    # A new file matching a glob participates without changing the registration.
    second = 'game/lights/new.js'
    put(second, 'more')
    data = er.build(root, files)
    x, y, z = data['engines']
    assert a['revision'] != x['revision'] and b['revision'] == y['revision']
    assert z['effective_revision'] != c['effective_revision']
    reject(lambda: er.write(root, files, er.markdown(data).encode(), check=True), 'stale')
    del files[second]
    assert er.build(root, files)['engines'][0]['revision'] == a['revision']
    put(source, "// throw Error('Retired example')\n  throw new Error('Retired rendering path')")
    page, summary = er.prepare(root, files, {source})
    assert summary['review']==[source] and b'light.js#L2' in page
    assert er.build(root, files)['engines'][0]['progress']['percent']==100
    put(source, "// throw Error('Retired example')")
    assert not er.prepare(root, files, {source})[1]['review']
    put('game/particle-engine.js', 'new')
    assert er.build(root, files)['candidates'] == ['game/particle-engine.js']
    put(er.CATALOG + 'extra.json', json.dumps([
        dict(light, id='particles', name='Particles', sources=['game/particle-engine.js'])]))
    assert len(er.build(root, files)['engines']) == 4 and not er.build(root, files)['candidates']
    for invalid, error in [
        (records + [light], 'Duplicate engine'),
        ([dict(light, depends=['ghost'])], 'unknown engine'),
        ([dict(light, depends=['view']), camera], 'Circular'),
        ([dict(light, sources=['private/engine.js'])], 'public source'),
        ([dict(light, sources=['game/../private/*.js'])], 'public source'),
        ([dict(light, sources=['game/gone.js'])], 'no public matches'),
        ([dict(light, plans=['design/missing.md'])], 'Missing public input'),
        ([dict(light, plans=[er.OUTPUT])], 'design document'),
        ([dict(light, todo=True)], 'to-do number'),
        ([dict(light, sources=[])], 'no sources'),
    ]:
        put(catalog, json.dumps(invalid))
        reject(lambda: er.prepare(root, files, set()), error)
        assert er.digest(index.read_bytes()) == files[er.OUTPUT]
    put(catalog, '[{"id":"a","id":"b"}]')
    reject(lambda: er.build(root, files), 'Duplicate catalog field')
    put(catalog, json.dumps(records))
    (root / catalog).write_text('[]')
    reject(lambda: er.build(root, files), 'Input changed')
    index.write_text('Unrelated document')
    reject(lambda: er.write(root, files, b'no'), 'unrecognized')
    assert index.read_text() == 'Unrelated document'
print('PASS engine catalog, live status, source and dependency impact, registration, drift and write protection')
