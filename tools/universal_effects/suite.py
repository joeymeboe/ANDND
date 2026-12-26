"""Versioned independent source decisions and once-only isolated #74 comparisons."""
from hashlib import sha256
from pathlib import Path
import json
import re
import subprocess
import sys

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
BASE = ROOT / 'evidence/production/universal-effects/r1'
SUITES = BASE / 'suites'
ACCEPTED = '0f5aa987a1841269a2bb601e2324708b674b957f4538013409e9b3fae7ba9f99'
TOOL = '3bcb1247fddc423cc655823b90eb803933345196a91909613e2c894f17fe53bb'
SCOPE = 'isolated synthetic comparison only'


def need(ok, reason):
    if not ok:
        raise ValueError(reason)


def digest(data):
    return sha256(data).hexdigest()


def encode(value):
    return (json.dumps(value, indent=2, sort_keys=True, allow_nan=False) + '\n').encode()


def read(path, pin=None):
    need(path.is_relative_to(ROOT) and path.resolve(strict=True) == path and path.is_file()
         and path.stat().st_nlink == 1, 'Invalid evidence path')
    raw = path.read_bytes()
    need(pin is None or digest(raw) == pin, 'Changed '+path.name)
    return raw


def filename(name):
    need(isinstance(name, str) and re.fullmatch('[a-z][a-z0-9-]*', name), 'Invalid suite name')
    return name


def parent():
    """Recheck the exact accepted inputs and current isolated stage. No candidate calls."""
    anchor = json.loads(read(BASE/'altitude/acceptance.json', ACCEPTED))
    need(anchor['accepted'] is True and anchor['reviewer'] == 'chat4', 'Wrong parent')
    for name, pin in anchor['pins'].items():
        read(ROOT/name, pin)
    path = HERE/'operations_check.py'
    ctx = {'__file__': str(path), '__name__': 'approved_inspector'}
    exec(compile(read(path, TOOL), str(path), 'exec'), ctx)
    gate, early, fixtures = ctx['check_prior']()
    proposal = gate.decode(read(BASE/'solo/proposal.json'))
    for name, pin in proposal['pins'].items():
        read(ROOT/name, pin)
    forbidden, paths, fingerprints = gate.restrictions()
    def exclude(code):
        nonlocal forbidden
        forbidden = forbidden.union(map(digest, code.values()))
        index = gate.inspect({key: body.decode() for key, body in code.items()})
        fingerprints.update((mark, file) for file, row in index.items() for mark in row['fingerprints'])
    exclude({k+'.cjs': raw for k, raw in early.items()})
    later = gate.verify(ROOT/'campaign/effect-operations', proposal['manifest'],
                        (forbidden, paths, fingerprints))
    exclude(later)
    programs = {**early, **{k[:-4]: body for k, body in later.items()}}
    imports = {name: [] for name in early}
    imports.update({k[:-4]:[ref[:-4] for ref in v['imports']]
                    for k,v in proposal['manifest']['files'].items()})
    return gate, programs, imports, fixtures, (forbidden, paths, fingerprints)


def approval(folder, raw):
    pin = read(HERE/'reviews'/(folder.name+'.pin')).decode().strip()
    r = json.loads(read(folder/'review.json', pin))
    need(r['author'] == 'chat1' and r['reviewer'] == 'chat4' and r['accepted'] is True and
         r['scope'] == SCOPE and r['proposal'] == digest(raw) and r['gaps'] == [],
         'Missing or stale source decision')
    return pin


def build(group, checking):
    gate, programs, imports, data, denied = parent()
    testing, dependencies, seen = {}, {}, set()
    specs = {}
    def bundle(name):
        folder = SUITES / filename(name)
        need(name not in seen, 'Repeated suite or cycle')
        seen.add(name)
        pins = {}
        def capture(path):
            raw = read(path)
            pins[str(path.relative_to(ROOT))] = digest(raw)
            return raw
        capture(HERE/'suite.py')
        capture(folder/'receipt.md')
        spec = gate.decode(capture(folder/'index.json'))
        for item in spec['dependencies']:
            if item not in dependencies:
                bundle(item)
        files = {}
        subjects = {}
        for slug, unit in spec['units'].items():
            need(filename(slug) not in programs and re.fullmatch('[2-7](?:[.][1-7])?',unit['task']),
                 'Duplicate or unknown engine unit')
            need(len(set(unit['uses'])) == len(unit['uses']) and all(k in programs for k in unit['uses']),
                 'Unresolved dependency for '+slug)
            path = ROOT/'campaign/effect-steps'/name/(slug+'.cjs')
            raw = read(path)
            files[path.name] = dict(role='step.'+slug, imports=[], sha256=digest(raw))
            subjects[slug] = unit['task']
            cases = gate.decode(capture(folder/(slug+'.json')))
            need(cases and len(cases) == len(set(c['name'] for c in cases)) and
                 all(set(c) in ({'scope','name','input','expect'}, {'scope','name','input','error'})
                     and c['scope'] in [v['name'] for v in data['vocabularies']]
                     and isinstance(c['input'],dict) for c in cases), 'Invalid case set '+slug)
            if name == group:
                testing[slug] = cases
        manifest = dict(version=1, boundary=gate.REVIEW, entries=sorted(files), files=files)
        modules = gate.verify(ROOT/'campaign/effect-steps'/name, manifest, denied)
        for path, raw in modules.items():
            slug = path[:-4]
            programs[slug] = raw
            imports[slug] = []
            specs[slug] = spec['units'][slug]['uses']
        evidence = dict(v=1, name=name, author='chat1', tasks=subjects, scope=SCOPE, parent=ACCEPTED,
                        gate=digest(read(HERE/'gate.py')), parser=gate.PARSER, manifest=manifest,
                        dependencies={k:dependencies[k] for k in spec['dependencies']}, pins=pins)
        encoded = encode(evidence)
        if name == group and not checking:
            return encoded, None
        need(encoded == read(folder/'proposal.json'), 'Stale proposal for '+name)
        pin = approval(folder, encoded)
        if name != group:
            results = read(folder/'checked.json')
            decision = read(folder/'acceptance.json')
            a = gate.decode(decision)
            result = gate.decode(results)
            need(a['accepted'] is True and a['reviewer']=='chat4' and a['checked']==digest(results)
                 and result['proposal']==digest(encoded) and result['review']==pin
                 and result['failed']==0 and result['gameplay'] is False, 'Unaccepted dependency')
            dependencies[name] = digest(decision)
        return encoded, pin
    plan, pin = bundle(group)
    return plan, pin, programs, imports, specs, dict(contract=data['contract'],
                vocabularies=data['vocabularies'], tests=testing)


RUNNER = r"""
const payload = freeze(JSON.parse(require('node:fs').readFileSync(0,'utf8')));
const scopes = new Map(payload.vocabularies.map(v => [v.name,table.get('records')(payload.contract,v.scope)]));
const outcomes = [];
for(const [unit, cases] of Object.entries(payload.tests)) {
  for(const row of cases) {
    const result = {unit, name:row.name, refusal:Object.hasOwn(row,'error')};
    try {
      const invoke = () => table.get(unit)(scopes.get(row.scope),row.input);
      if(result.refusal) assert.throws(invoke, e => e instanceof TypeError && e.message===row.error);
      else {
        const observed = invoke();
        assert.deepStrictEqual(observed,row.expect);
        assert.deepStrictEqual(JSON.parse(JSON.stringify(observed)),observed);
      }
      result.ok = true;
    } catch(e) {result.ok=false; result.failure=String(e.message).slice(0,360);}
    outcomes.push(result);
  }
}
process.stdout.write(JSON.stringify(outcomes));
"""


def compare(programs, imports, specs, data):
    names = set()
    lines = ["""'use strict';
const assert=require('node:assert/strict');
const hash=text=>require('node:crypto').createHash('sha256').update(text,'utf8').digest('hex');
const table=new Map();
function freeze(x){if(x && typeof x==='object'){for(const v of Object.values(x))freeze(v);Object.freeze(x);}return x;}
"""]
    def add(key):
        if key in names:
            return
        for dep in imports[key] + specs.get(key, []):
            add(dep)
        name = json.dumps(key)
        src = programs[key].decode()
        # The only lookup available to an imported module is its checked relative edge.
        lines.append('{\nconst impl=((module,require)=>{\n'+src+'\nreturn module.exports;\n})({},id=>table.get(id.slice(2,-4)));')
        if key in specs:
            lines.append('const api=Object.freeze({digestText:hash,...Object.fromEntries('+
                         json.dumps(specs[key])+'.map(k=>[k,table.get(k)]))});')
            lines.append('table.set('+name+',(records,input)=>impl(records,input,api));')
        else:
            lines.append('table.set('+name+',impl);')
        lines.append('}')
        names.add(key)
    add('records')
    for key in data['tests']:
        add(key)
    result = subprocess.run(['/usr/bin/node','--disallow-code-generation-from-strings','-e',
                             '\n'.join(lines)+RUNNER], input=encode(data), capture_output=True,
                            cwd='/', env={}, timeout=30)
    need(result.returncode==0,'Comparison refused '+result.stderr.decode()[:300])
    rows = json.loads(result.stdout)
    need([(x['unit'],x['name']) for x in rows] ==
         [(k,c['name']) for k in sorted(data['tests']) for c in data['tests'][k]],'Partial comparison')
    return rows


def main():
    need(sys.flags.isolated and sys.flags.no_site and sys.flags.dont_write_bytecode and
         len(sys.argv)==3 and sys.argv[1] in ('--propose','--inspect','--check'), 'Isolated suite only')
    mode, group = sys.argv[1:]
    folder = SUITES / filename(group)
    stop = ROOT/'private/universal-effects-night'
    need(not any((stop/f).exists() for f in ('RESERVE','PAUSE')), 'Paused')
    if mode=='--check':
        need(not (folder/'checked.json').exists(), 'Inspect existing results first')
    raw, pin, programs, imports, specs, data = build(group, mode=='--check')
    if mode=='--propose':
        with (folder/'proposal.json').open('xb') as f:
            f.write(raw)
    need(read(folder/'proposal.json')==raw, 'Changed proposal')
    report = dict(proposal=digest(raw), gameplay=False, cases=sum(map(len, data['tests'].values())))
    if mode=='--check':
        need(not any((stop/f).exists() for f in ('RESERVE','PAUSE')), 'Paused before comparison')
        rows = compare(programs, imports, specs, data)
        report.update(review=pin, failed=sum(x['ok'] is not True for x in rows))
        with (folder/'checked.json').open('xb') as f:
            f.write(encode(dict(report, outcomes=rows)))
    print(json.dumps(report))
    return int(report.get('failed',0) != 0)


if __name__ == '__main__':
    raise SystemExit(main())
