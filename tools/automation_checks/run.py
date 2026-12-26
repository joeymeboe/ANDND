"""Run the smallest matching set of disposable checks at an ANDND handoff."""
import json
import os
import platform
import shutil
import sys
import tempfile
import time
from uuid import uuid4

from automation_checks import guard, meter, parity, recent, scope, selection, triage
from automation_checks.scope import digest, encode, folder, load, store
from engine_registry import registry


def paused(run):
    return any(os.path.lexists(run / name) for name in ('PAUSE', 'TIMING'))


def gear_inputs(root):
    """Evidence changes matter even when all public files stayed the same."""
    base = root / 'private/recent-automation/gear/runs'
    if any(p.is_symlink() for p in (base, *base.parents)):
        raise ValueError('Linked equipment directory')
    names = sorted((d.name for d in base.glob('full-*')), reverse=True)
    if not names:
        return {}
    pins = {}
    for name in ('manifest.json', 'catalog.json', 'gear.json', 'gear.png'):
        path = base / names[0] / name
        if path.parent.is_symlink() or path.is_symlink():
            raise ValueError('Linked equipment proof')
        pins[name] = digest(path.read_bytes()) if path.is_file() else None
    return dict(latest=names[:2], files=pins)


def environment(check):
    tools = {check.argv[0]}
    if check.name == 'journey':
        tools.add('cmp')
    if check.name == 'staging':
        tools.add('patch')
    if check.name in ('runner','contracts'):
        tools.update(('git', 'node', 'patch'))
    versions = []
    for name in sorted(tools):
        exe = shutil.which(name)
        if not exe:
            raise FileNotFoundError(name)
        stat = os.stat(exe)
        versions.append((exe, stat.st_size, stat.st_mtime_ns))
    return [sys.version, platform.system(), platform.machine(), versions]


def check_key(check, files, gear, root):
    return digest(encode([check.name, check.argv, environment(check), check.inputs(files),check.revisions,
                          parity.environment(check,root),
                          gear if check.name == 'gear' else None]))


def validate(name, output):
    if name in parity.EXAMPLES:
        return parity.validate(name,output)
    if name.startswith('stage/'):
        data = json.loads(output)
        if data['state'] not in ('reconstructed','review-required'):
            raise ValueError('Staged evidence did not reconstruct')
        return dict(patch=data['patch'], protected=data['review'])
    if name.startswith('frames/'):
        data = json.loads(output)
        return {k:data[k] for k in ('added','changed','absent','dark','noRoute')}
    if name == 'gear':
        info = json.loads(output)
        if info['ok'] is not True or info['mode'] != 'pairs' or info['pairs'] < 2:
            raise ValueError('Missing paired gear results')
        prior = info['prior']
        if prior['state'] not in ('missing', 'current', 'stale', 'invalid'):
            raise ValueError('Unknown equipment evidence')
        return dict(pairs=info['pairs'], visual=info['visualReviewRequired'], prior=prior['state'],
                    flags=prior['review'], individual=prior['needsIndividualReview'], run=prior['run'],
                    image=prior['image'], stale=info['stale'])
    if name == 'schedule':
        return dict(nodes=json.loads(output)['nodes'])
    if name == 'registry':
        if json.loads(output)['unmapped'] != []:
            raise ValueError('Unmapped equipment')
    elif name in ('buffs', 'loadout'):
        if not json.loads(output):
            raise ValueError('Missing fixture results')
    elif name == 'focus':
        if b'# fail 0' not in output or b'# pass 0' in output or b'# pass ' not in output:
            raise ValueError('Missing spell results')
    elif b'PASS' not in output:
        raise ValueError('No fixture success marker')
    return {}


def execute(root, run, check):
    # Fixtures get neither the caller's account environment nor their home directory.
    if os.name != 'posix' or not hasattr(os, 'WNOWAIT') or not hasattr(os, 'waitid'):
        return dict(state='deferred', reason='POSIX process group supervision unavailable')
    with tempfile.TemporaryDirectory() as tmp, tempfile.TemporaryFile() as out, tempfile.TemporaryFile() as err:
        env = dict(PATH=os.environ.get('PATH', os.defpath), HOME=tmp, TMPDIR=tmp,
                   LANG='C.UTF-8', TZ='America/Denver', PYTHONDONTWRITEBYTECODE='1')
        if parity.needs_browser(check):
            env.update(parity.browser_env())
        if check.name in ('play-door','play-soul'):
            env['ANDND_TEST_OUTPUT'] = str(folder(run,'journeys'))
        code = guard.guard(run, check.argv, .04, cwd=root, env=env, stdout=out, stderr=err, timeout=90)
        out.seek(0)
        output = out.read()
        if code and not (check.name.startswith('stage/') and code == 3):
            if code in (75, 129, 130, 143):
                return dict(state='deferred', reason='pause, timing hold or interruption', code=code)
            why='active timeout' if code==124 else 'fixture failed'
            if code==77 and check.name in parity.REGISTERED:
                return dict(state='unavailable', reason='missing registered reader inputs')
            if check.name in ('play-door','play-soul') and b'PLAY-V2 ' in output:
                try:
                    info=parity.validate(check.name, output, failed=True)
                    return dict(state='failed', code=code, reason=why, detail=info)
                except (ValueError, KeyError, TypeError):
                    pass
            if check.name.startswith('stage/'):
                try:
                    blocked=json.loads(output)
                    conflicts=[k for k in ('drift','already','overlaps') if blocked.get(k)]
                    why='handoff blocked'+(' · '+', '.join(conflicts) if conflicts else '')
                except (ValueError, AttributeError):
                    pass
            return dict(state='failed', code=code, reason=why)
        try:
            info = validate(check.name, output)
            if '--controls' in check.argv and not info['playtest']['byLayer']['controls']:
                raise ValueError('Missing control evidence')
        except (ValueError, KeyError, TypeError):
            return dict(state='failed', reason='incomplete result')
        partial=info.get('playtest',{}).get('outcome')=='partial'
        return dict(state='partial' if partial else 'passed', code=code, output=digest(output), detail=info)


def cached(path, key):
    if not path.exists() and not path.is_symlink():
        return None
    try:
        item = load(path)
        row = item['result']
        if (item['digest'] == digest(encode(row)) and row['key'] == key and
                row['state']=='passed' and row['code']==0 and len(row['output'])==64):
            return {**row, 'state':'reused'}
    except (KeyError, TypeError, ValueError, OSError):
        pass
    return None  # Never rely on damaged evidence.


def run_checks(root, run, files, checks):
    cache = folder(folder(root/'private', 'automation-evidence'), 'success')
    results = []
    gear = gear_inputs(root) if any(c.name=='gear' for c in checks) else None
    for check in checks:
        if paused(run):
            return results, 'PAUSE or TIMING'
        try:
            # Private handoffs are reverified at each integration, never reused by path.
            key = None if '/' in check.name else check_key(check, files, gear, root)
            result = cached(cache / (key+'.json'), key) if key else None
            if result and not parity.proof_present(root,result):
                result=None
            if not result:
                result = dict(execute(root, run, check), key=key)
                try:
                    parity.bind_proof(root, run, result)
                except (ValueError, KeyError, OSError, TypeError):
                    result = dict(state='failed',reason='invalid evidence directory',key=key)
        except parity.Unavailable as error:
            result = dict(state='unavailable', reason=str(error))
        except FileNotFoundError:
            result = dict(state='failed', reason='required local dependency missing')
        results.append(dict(result, name=check.name, command=list(check.argv)))
        if result['state'] == 'deferred':
            return results, result['reason']
    # A source edit during a check invalidates this batch. Never let it seed the cache.
    if paused(run):
        return results, 'PAUSE or TIMING'
    if files != scope.snapshot(root) or (gear is not None and gear != gear_inputs(root)):
        return results, 'sources or equipment evidence changed during execution'
    for check, row in zip(checks, results):
        if row['state'] != 'passed' or not row['key'] or row.get('detail',{}).get('playtest',{}).get('outcome')=='partial':
            continue
        try:
            same=row['key']==check_key(check, files, gear, root)
        except parity.Unavailable:
            same=False
        if not same:
            return results, 'execution environment changed during checks'
        path = cache / (row['key']+'.json')
        try:
            store(path, dict(result=row, digest=digest(encode(row))))
        except FileExistsError:
            if not cached(path, row['key']):
                row['warning'] = 'Damaged prior receipt. Check ran again, prior evidence retained.'
    return results, None


def usage(run, contributors, agent):
    if agent:
        scope.mark(run, 'finish', agent)
        contributors.add(agent)
    readings = meter.summary(run)
    for who in contributors:
        readings.setdefault(who, meter.unavailable())
    return readings


def run_batch(root, tree, observations, *, agent=None, plans=(), also=(), includes=(), incidents=()):
    if set(incidents)-parity.INCIDENTS.keys():
        raise ValueError('Expected an incident kind from '+', '.join(parity.INCIDENTS))
    run, state = scope.locations(root, tree)
    files = scope.snapshot(root)
    changed, source = scope.changes(root, state, files)
    for path in also:
        if path not in files:
            raise ValueError('Expected an existing public source for --also')
        changed.add(path)
    checks, uncovered = selection.select(root, files, changed, plans)
    prepared, registry_error, impact = None, None, None
    if not paused(run):
        try:
            data = registry.build(root, files)
            prepared = registry.prepare(root, files, changed, data=data)
            checks, uncovered, impact = parity.expand(data, changed, checks, uncovered,
                                                      browser=bool(parity.browser_env()),incidents=incidents)
        except (OSError, ValueError) as exc:
            registry_error = str(exc)
    checks.extend(selection.handoffs(root, run, includes))
    rows, stopped = run_checks(root, run, files, checks)
    issues = []
    if stopped:
        issues.append('Incomplete checks · ' + stopped)
    for row in rows:
        if row['state'] in ('deferred', 'failed','unavailable'):
            issues.append(row['name']+' · '+row['reason']+' · '+' '.join(row['command']))
        if 'warning' in row:
            issues.append(row['warning'])
        info = row.get('detail', {})
        if info.get('playtest',{}).get('outcome')=='partial':
            issues.append(row['name']+' · partial evidence, see the grouped findings')
        if info.get('protected'):
            issues.append(row['name']+' · separate review of '+', '.join(info['protected']))
        if row['name'].startswith('frames/') and any(info.values()):
            issues.append(row['name']+' · '+', '.join(f'{k} {len(v)}' for k,v in info.items() if v))
        if info.get('visual'):
            flags = [f"{x['role']} {x['id']}" for x in info['flags']]
            reasons = flags + info['individual'] + info['stale']
            issues.append('Gear · full capture '+info['prior']+' · review '+
                          (', '.join(reasons[:5]) or 'the affected views'))
    count = lambda state: sum(r['state']==state for r in rows)
    if impact:
        if impact['unavailableControls']:
            issues.append('Browser unavailable · session only for '+', '.join(impact['unavailableControls']))
        if impact['gaps']:
            issues.append('No automatic example · '+', '.join(impact['gaps']))
        impact['findings'] = parity.findings(rows,impact)
    # The final source comparison in run_checks covers both rendering and tests.
    engines = None
    if not stopped and not count('failed'):
        try:
            if registry_error:
                raise ValueError(registry_error)
            if prepared is None or paused(run):
                raise ValueError('PAUSE or TIMING')
            page, summary = prepared
            engines = dict(summary, state=registry.write(root, files, page))
            if registry.OUTPUT in uncovered:
                uncovered.remove(registry.OUTPUT)
        except (OSError, ValueError) as exc:
            stopped = f'Engine registry incomplete · {exc}'
            issues.append(stopped)
    if uncovered:
        issues.append('No matching fixture · '+', '.join(uncovered[:4])+
                      (f' and {len(uncovered)-4} more in the report' if len(uncovered)>4 else ''))
    contributors = {r['agent'] for r in observations}
    contributors.update(p.stem for p in folder(state,'roles').glob('*.json'))
    readings = usage(run, contributors, agent if not stopped and not count('failed') else None)
    inventory = recent.summarize(tree, observations, readings)
    path = folder(state, 'reports') / (str(time.time_ns())+'-'+uuid4().hex+'.json')
    result = dict(v=1, batch=tree, scope=source, sources=digest(encode(files)), changed=sorted(changed),
                  selected=[c.name for c in checks], checks=rows, ran=count('passed')+count('failed')+count('partial'),
                  partial=count('partial'),unavailable=count('unavailable'),
                  reused=count('reused'), failed=count('failed'), incomplete=stopped, uncovered=uncovered,
                  usage=readings, trees={tree:inventory}, exceptions=issues)
    if engines:
        result['engines'] = engines
    if impact:
        result['automation'] = impact
    if inventory['actions'].get('proposed'):
        draft = folder(state, 'drafts') / path.name
        result['draft'] = draft.relative_to(root).as_posix()
    store(path, result)
    if 'draft' in result:
        store(draft, triage.prepare(path.read_bytes()))
    return result, path.relative_to(root)


def lines(result, path):
    inventory=result['trees'][result['batch']]
    yield (f"Automation · notes {inventory['notes']} · repeated activities {inventory['groups']} · "
           f"open proposals {inventory['actions'].get('proposed',0)}")
    yield (f"Checks · {result['scope']} · {result['ran']} run · {result['reused']} reused · "
           f"{result['failed']} failed · {result.get('partial',0)} partial · "
           f"{result.get('unavailable',0)} unavailable · changed files {len(result['changed'])}")
    if result.get('engines'):
        index = result['engines']
        yield (f"Engines · {index['count']} · {index['path']} {index['state']} · "
               f"{len(index['direct'])} direct · {len(index['downstream'])} downstream")
        if index['candidates']:
            yield f"Review unassigned engine files · {len(index['candidates'])} · " + ', '.join(index['candidates'][:3])
        if index['review']:
            yield 'Check disabled paths in changed sources · ' + ', '.join(index['review'])
    if result.get('automation'):
        impact=result['automation']
        yield (f"Engine examples · {len(impact['reasons'])} selected · "
               f"{len(impact['findings'])} grouped findings · {len(impact['gaps'])} uncovered systems affected")
    for message in result['exceptions']:
        yield '- '+message
    if 'draft' in result:
        yield 'Open proposals · '+result['draft']
    measured = {k:v for k,v in result['usage'].items() if v.get('status')!='unavailable'}
    missing = sorted(result['usage'].keys() - measured.keys())
    if measured:
        for who, row in sorted(measured.items()):
            yield ('Provisional tokens · '+who+' · {fresh:,} uncached · {cached:,} cached · {out:,} output').format(**row)
    if missing or not measured:
        yield 'Usage unavailable · '+(', '.join(missing) or 'no contributor counters')
    yield 'Private report · '+str(path)
