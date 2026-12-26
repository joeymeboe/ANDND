"""Read-only evidence audit for #74. --write mirrors the accepted count in TODO.md.

No runners, inferred approval or edits to decisions. --preflight reads inert
vectors before review. Negative probes intentionally exercising bad data are
left to their own comparison. Test data with other shapes is not certified.
"""
import argparse
from collections import Counter
from hashlib import sha256
import json
from pathlib import Path
import re
import runpy

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
EVIDENCE = ROOT / 'evidence/production/universal-effects/r1'
SUITES = EVIDENCE / 'suites'


def need(condition, message):
    if not condition:
        raise ValueError(message)


def read(path):
    need(path.resolve(strict=True) == path and path.is_relative_to(ROOT), 'Untrusted evidence path')
    return path.read_bytes()


def obj(path):
    return json.loads(read(path))


def digest(path):
    return sha256(read(path)).hexdigest()


def preflight(name):
    need(re.fullmatch('[a-z][a-z0-9-]*', name), 'Bad group')
    folder = SUITES / name
    records = obj(EVIDENCE/'1.6/contract.json')['records']
    checks = 0
    patterns = [(n, {k for k, t in row.items() if not t.startswith('?')},
                 {k for k, t in row.items() if t.startswith('?')})
                for n, row in records.items() if '?' in ''.join(row.values())]

    def inspect(data, location):
        nonlocal checks
        if isinstance(data, list):
            for i, row in enumerate(data):
                inspect(row, f'{location}.{i}')
        if isinstance(data, dict):
            for label, keys, extra in patterns:
                if keys <= data.keys() <= keys | extra:
                    for key in extra & data.keys():
                        checks += 1
                        need(data[key] is not None, f'{location} omit null {label}.{key}')
            for k, row in data.items():
                if k != 'contract':
                    inspect(row, f'{location}.{k}')

    for unit in obj(folder/'index.json')['units']:
        cases = obj(folder/(unit+'.json'))
        for case in cases:
            if 'expect' in case:
                inspect(case, unit + '.' + case['name'])
                step = case['input']
                wanted = case['expect']
                if not isinstance(wanted, dict):
                    continue
                if wanted.get('status') == 'conditional' and 'event' in step and step.get('pool'):
                    need(step['pool']['effect']['originEvent'] != step['event']['id'],
                         case['name'] + ' reused a committed origin')
                if wanted.get('status') != 'replay':
                    continue
                session = step.get('session', step)
                earlier = session.get('previous')
                if not isinstance(earlier, dict):
                    continue
                if 'receipt' in earlier and 'scope' in session:
                    scope, prior = session['scope'], earlier['receipt']
                    head = scope['head']
                    need(head['revision'] >= prior['revision'] and prior['command'] in scope['spent'] and
                         (head['revision'] > prior['revision'] or head['digest'] == prior['after']),
                         case['name'] + ' retry precedes the recorded commit')
                elif 'roster' in step and 'pool' in step:
                    paid = [r['expect'] for r in cases if isinstance(r.get('expect'),dict) and
                            r['expect'].get('receipt') == earlier]
                    need(paid and any(step['pool'] == row['pool'] and
                         any(a['remaining'] == row['remaining'] and a['owner'] == earlier['actor']
                             and a['id'] == step['definition']['currency'] for a in step['roster']['accounts'])
                         for row in paid), case['name'] + ' retry lacks post-payment state')
    return {'suite': name, 'optionalFieldsInspected': checks}


def verify(folder):
    proposed, review, checked, acceptance = [folder / name for name in
        ('proposal.json','review.json','checked.json','acceptance.json')]
    p, r, c, a = map(obj, (proposed, review, checked, acceptance))
    for v in (r, a):
        need(v.get('accepted') is True and v.get('reviewer') == 'chat4' and
             v.get('author') == 'chat1', 'Scope or independence changed')
    need(r['proposal'] == c['proposal'] == digest(proposed) and
         r['scope'] == p['scope'] == 'isolated synthetic comparison only' and r['gaps'] == [] and
         c['review'] == digest(review) == read(HERE/'reviews'/(folder.name+'.pin')).decode().strip()
         and a['checked'] == digest(checked) and c['gameplay'] is False and c['failed'] == 0,
         'Review chain changed')
    for path, pin in p['pins'].items():
        need(digest(ROOT/path) == pin, 'Changed input '+path)
    for key, pin in p['dependencies'].items():
        need(digest(SUITES/key/'acceptance.json') == pin, 'Dependency changed '+key)
    names = []
    for unit in sorted(p['tasks']):
        script = ROOT/'campaign/effect-steps'/folder.name/(unit+'.cjs')
        need(digest(script) == p['manifest']['files'][script.name]['sha256'], 'Source changed '+unit)
        names.extend((unit, v['name'], 'error' in v) for v in obj(folder/(unit+'.json')))
    need(c['cases'] == len(c['outcomes']) == len(names) and
         [(v['unit'], v['name'], v['refusal']) for v in c['outcomes'] if v['ok'] is True] == names and
         sorted(a['tasks']) == sorted(p['tasks'].values()), 'Coverage mismatch')
    return {'tasks': a['tasks'], 'cases': len(names), 'review': digest(acceptance),
            'partial': a.get('taskComplete') is False}


def handoff(items):
    """Evidence of recorded intervals, not estimates of active human effort."""
    inbox = ROOT/'private/universal-effects-night/reviews'
    rows = {}
    phases = Counter()
    matched = Counter()
    absent = []
    touched = set()
    for path in sorted(inbox.glob('*.json')):
        row = obj(path)
        need(row['id'] == path.stem and set(row['tasks']) <= set(items), 'Unknown packet')
        active = not row.get('closed')
        phases['open' if active else 'closed'] += 1
        touched.update(row['tasks'])
        details = dict(phase=row['phase'], tasks=row['tasks'], created=row['created'],
                       updated=row.get('updated'), attempts=row['attempts'],
                       outstanding=active, outputs=row['outputs'], disposition=row.get('closed'))
        if not active:
            # A corrected proposal may have moved to first/. Never silently
            # count the replacement as the decision on this first submission.
            for category, key in (('inputs','movedInputs'),('observed','movedDecisions')):
                recorded = row.get(category,{})
                names = row['outputs'] if category=='observed' else recorded
                for name in names:
                    pin = recorded.get(name)
                    entry = EVIDENCE/name
                    need(entry.resolve()==entry and entry.is_relative_to(EVIDENCE), 'Bad review path')
                    if pin and entry.is_file() and digest(entry)==pin:
                        matched[category]+=1
                        continue
                    archives = [str(f.relative_to(EVIDENCE)) for f in entry.parent.glob('*/'+entry.name)
                                if pin and digest(f)==pin]
                    if archives:
                        matched[category+'Archived']+=1
                        details.setdefault(key,[]).append({'original':name,'pin':pin,'archived':archives})
                    else:
                        absent.append(dict(packet=row['id'],category=category,name=name))
        rows[path.stem] = details
    return dict(counts=phases, matched=matched, missing=absent, tasks=sorted(touched), packets=rows,
                limits='Packet creation to closure includes waits. Active effort unavailable.')


def storage_evidence(verified):
    """Join both independent decisions to the exact storage and session inputs."""
    result = {}
    for tag, script, suite, unit in (
            ('store', 'decision_store', 'continuity', 'journal'),
            ('reply', 'decision_race', 'reopen', 'finishchoice')):
        folder = EVIDENCE/'7.2'
        response = folder/(tag+'-result.json')
        if not response.exists() or obj(response).get('accepted') is not True:
            result[tag] = {'verified': False}
            continue
        cases = SUITES/suite
        probe = folder/(tag+'.json')
        first, last, output = obj(folder/(tag+'-review.json')), obj(response), obj(probe)
        for decision in (first, last):
            need(decision.get('accepted') is True and decision.get('reviewer')=='chat4'
                 and decision.get('author')=='chat1', 'Missing independent storage decision '+tag)
        need(suite in verified and first.get('gaps')==[] and
             first['proposal']==digest(cases/'proposal.json') and
             first['cases']==digest(cases/(unit+'.json')) and
             first['source']==output['source']==digest(HERE/(script+'.py')) and
             output['comparison']==digest(cases/'checked.json') and output['gameplay'] is False and
             last.get('result',last.get('sha256'))==digest(probe), 'Storage proof changed '+tag)
        for key, expected in (('source',first['source']), ('cases',first['cases']),
                              ('proposal',first['proposal']), ('comparison',output['comparison']),
                              ('review',digest(folder/(tag+'-review.json')))):
            need(key not in last or last[key]==expected, 'Different reviewed '+tag+' '+key)
        acceptance = obj(cases/'acceptance.json')
        reference = tag+'Result'
        need(reference not in acceptance or acceptance[reference]==digest(response),
             'Mismatched storage decision '+tag)
        result[tag] = dict(verified=True, review=digest(response), comparison=output['comparison'])
    return result


def additions(verified):
    reports = {}
    for receipt in sorted((EVIDENCE/'addenda').glob('delta-*/acceptance.json')):
        folder = receipt.parent
        final = obj(receipt)
        if final.get('accepted') is not True:
            continue
        plan = obj(folder/'proposal.json')
        source = obj(folder/'review.json')
        result = obj(folder/'checked.json')
        changes = obj(folder/'changes.json')
        suite = plan['suite']
        need(suite in verified and digest(SUITES/suite/'acceptance.json')==plan['parent']
             and digest(HERE/'case_delta.py')==plan['script'] and digest(HERE/'suite.py')==plan['caller']
             and digest(folder/'receipt.md')==plan['receipt'] and digest(folder/'changes.json')==plan['changes'],
             'Changed comparison inputs '+folder.name)
        for decision in (source,final):
            need(decision.get('author')=='chat1' and decision.get('reviewer')=='chat4'
                 and decision.get('accepted') is True, 'Missing independent comparison review')
        need(source['gaps']==[] and source['scope']==plan['scope']=='isolated synthetic comparison only'
             and source['proposal']==result['proposal']==digest(folder/'proposal.json')
             and result['review']==digest(folder/'review.json')==read(HERE/'reviews'/(folder.name+'.pin')).decode().strip()
             and final['checked']==digest(folder/'checked.json') and result['gameplay'] is False
             and result['failed']==0 and len(changes['cases'])==result['cases']==len(result['outcomes'])
             and [(t['name'],t['unit']) for t in result['outcomes'] if t['ok'] is True]==
                 [(t['name'],plan['unit']) for t in changes['cases']], 'Changed comparison result '+folder.name)
        reports[folder.name] = dict(suite=suite, cases=result['cases'], review=digest(receipt))
    return reports


def summary(write, include_handoff=False):
    status = runpy.run_path(str(HERE/'next_work.py'))['inspect']()
    plan = read(ROOT/'design/production/universal-effects.md').decode()
    items = runpy.run_path(str(ROOT/'tools/automation_checks/tree.py'))['records'](plan)
    accepted, partial = {}, {}
    for path in sorted(SUITES.glob('*/acceptance.json')):
        if obj(path).get('accepted') is True:
            result = verify(path.parent)
            # Acceptance of the comparison is not necessarily acceptance of
            # the whole task. Some scoped decisions predate taskComplete.
            if result['partial'] or any(items[k]['Status']!='complete' for k in result['tasks']):
                result['partial'] = True
                partial[path.parent.name] = result
            else:
                accepted[path.parent.name] = result
    count, total = status['accepted'], status['nodes']
    if write:
        stop = ROOT/'private/universal-effects-night'
        need(not any((stop/k).exists() for k in ('PAUSE','RESERVE')), 'Hold')
        file = ROOT/'TODO.md'
        text = read(file).decode()
        updated, n = re.subn(
            r'(?m)^(- \[ \] \*\*Universal Effects Engine\*\* \(#74\)\n)  \*\*[\d.]+% of checks\*\* .*? · Author spells,',
            rf'\g<1>  **{count/total:.1%} of checks** · [Dedicated Brain Tree XX](design/production/universal-effects.md) · {count}/{total} accepted. [Isolated comparisons](evidence/production/universal-effects/r1/suites/) · Author spells,',
            text)
        need(n == 1, 'Review the changed to-do layout')
        if text != updated:
            file.write_text(updated)
    report = {'accepted': count, 'total': total, 'reviewedSuites': len(accepted),
            'isolatedComparisons': sum(v['cases'] for v in accepted.values()),
            'limitedComparisons': sum(v['cases'] for v in partial.values()),
            'limitedEvidence': sorted(partial),
            'awaiting': status['review'], 'ready': status['ready'], 'blocked': status['holds']}
    if include_handoff:
        verified = set(accepted) | set(partial)
        report.update(handoff=handoff(items), suites=accepted, partial=partial,
                      storage=storage_evidence(verified), additions=additions(verified))
    return report


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--write', action='store_true')
    mode.add_argument('--preflight')
    mode.add_argument('--handoff', action='store_true', help='Private packet audit, no schedule edits')
    args = parser.parse_args()
    print(json.dumps(preflight(args.preflight) if args.preflight else summary(args.write,args.handoff)))
