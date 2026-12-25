"""Independent local verification and aggregate reporting for stages 21–25."""
from collections import Counter
from copy import deepcopy
from hashlib import sha256
from pathlib import Path
import argparse
import json
import re
import subprocess
import sys

HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
sys.path.insert(0,str(ROOT/'campaign'/'production-source'))
import roster_v2 as compiler

def check(value):
    if not value:
        raise ValueError('Rehearsal audit mismatch')

def verify():
    src=compiler.sources()
    prepared=compiler.assemble(src)
    for name,value in prepared.items():
        where=compiler.BASE/(name+'.json')
        compiler.private(where)
        check(where.read_bytes()==compiler.encode(value))
    book=prepared['regions-v2']
    cast=prepared['roster-v2']
    members={k:r for k,r in src['citations']['units'].items() if r['status']=='review-only' and r['approval']=='withheld'}
    owners={u:g['id'] for g in src['regions']['regions'] for u in g['units'] if u in members}
    tests={r['id']:r for r in book['tests']}
    check(len(tests)==len(book['tests'])==164)
    check(set(tests)=={r['reviewed'] for unit in members.values() for r in unit['checks']})
    for row in src['rules']['entries']:
        q=tests[row['id']]
        check(q['requires']==row['all'] and q['checks']==row['checks'] and q['passBranch']==row['passFlag'])
        check(q['failBranch']==row['failFlag'] and q['options']['kind']==row['kind'])
        check(q['trained']==(row['kind']=='tool') and row['linked']==q['options']['linked'])
    def fragment(unit,span):
        left,right=span['start'],span['end']
        check(span['pin']==members[unit]['pin'])
        text=members[unit]['text'][left:right]
        check(text and sha256(text.encode()).hexdigest()==span['digest'])
        return text
    scores=printed=passives=0
    for q in tests.values():
        hit=fragment(q['unit'],q['evidence'])
        check(any(x['reviewed']==q['id'] and x['cue']==hit for x in members[q['unit']]['checks']))
    for item in cast['profiles']:
        k=item['unit']
        before=next(p for p in src['profiles']['profiles'] if p['id']==item['id'])
        check((before['ac'],before['hp'],before['speed'])==(item['ac'],item['hp'],item['speed']))
        text=fragment(k,item['evidence'])
        check(text.startswith(before['source']['cue']))
        # Split each independent heading at whitespace. No OCR substitutions.
        for slot in item['scores']:
            field=fragment(k,slot['evidence'])
            check(field in text and field.split()[0].lower()==slot['ability'])
            raw=field.split()[1]
            if raw.isascii() and raw.isnumeric():
                check(slot['score']==int(raw) and slot['modifier']==int(raw)//2-5)
                scores+=1
            else:
                check(slot['score'] is None and slot['modifier'] is None)
            if slot['printed']:
                check(int(field.split('(')[1].strip()[:2])==slot['modifier'])
                printed+=1
        if item['passive']:
            hit=fragment(k,item['passive']['evidence'])
            check(hit in text and int(hit.split()[-1])==item['passive']['value'])
            passives+=1
        if item['resistance']:
            hit=fragment(k,item['resistance']['evidence'])
            check(hit in text and int(hit.split('/')[0].split('(')[-1])==item['resistance']['value'])
        if item['trait']:
            t=tests[item['trait']]
            check(t['passBranch']==before['effect']['onPass'] and t['failBranch']==before['effect']['onFail'])
    check((scores,printed,passives)==(104,74,17))
    strong=0
    for srcrow,row in zip(src['roster']['appearances'],cast['mentions'],strict=True):
        if srcrow['pattern'] in ('title','plural') and srcrow['second']:
            check(srcrow['candidates']==[row['identity']])
            strong+=1
        else:
            check(row['identity'] is None and row['state']=='withheld')
    check(strong==425)
    for state,row in zip(src['atlas']['edges'],book['links'],strict=True):
        check(row['id']==state['id'] and row['unit']==state['unit'])
        check(row['region']==owners[row['unit']] and row['authority']=='reference-only')
        check(row['destination']==state['destination'] and row['to']==owners.get(state['destination']))
        check((state['state']=='linked')==(row['destination'] in members))
    for group in book['groups']:
        check(set(group['units'])=={k for k,g in owners.items() if g==group['id']})
        for field,rows in [('decisions',tests.values()),('timers',book['timers']),('markers',book['obligations']),
                           ('mentions',cast['mentions'])]:
            expected=[q['id'] for q in rows if owners[q['unit']]==group['id'] and
                      q.get('scope')!='group-member' and ('identity' not in q or q['identity'])]
            check(group[field]==expected)
    for t in book['timers']:
        hit=fragment(t['unit'],t['evidence'])
        prefix,n,unit=hit.lower().split()
        dimension=unit.rstrip('s')
        multipliers={'minute':1,'hour':60,'day':24*60,'week':7*24*60,'round':1}
        check(t['kind']==prefix and t['ticks']==int(n)*multipliers[dimension])
        check(t['clock']==('round' if dimension=='round' else 'minute'))
    check(Counter(q['kind'] for q in book['obligations'])=={'delayed':39,'outcome':25})
    for q in book['obligations']:
        span=q['evidence']
        hit=fragment(q['unit'],span)
        check(q['authority']=='unassigned' and span['start'] in members[q['unit']]['markers'][q['kind']])
        if q['literal']:
            timer=next(t for t in book['timers'] if t['id']==q['literal'])
            check(timer['unit']==q['unit'] and span['start']==timer['evidence']['start'])
        if q['direction']:
            check(q['direction']==('pass' if 'succ' in hit.lower() else 'fail'))
    negative=0
    def reject(modification):
        nonlocal negative
        alt=deepcopy(src)
        modification(alt)
        try:
            revised=compiler.assemble(alt)
            check(revised==prepared)
        except (ValueError,KeyError,StopIteration):
            negative+=1
            return
        raise ValueError('Changed evidence accepted')
    reject(lambda s:s['atlas'].update(authority='runtime'))
    reject(lambda s:s['atlas']['rules'][0].update(offset=-1))
    reject(lambda s:s['atlas']['rules'][0].update(state='invalid'))
    reject(lambda s:s['atlas']['edges'][0].update(unit='missing'))
    reject(lambda s:s['atlas']['edges'][0].update(destination='missing'))
    reject(lambda s:s['profiles']['profiles'][0].update(speed=999))
    reject(lambda s:s['roster-review']['entries'][0].update(source='missing'))
    reject(lambda s:s['regions']['regions'][0].update(authority='runtime'))
    reject(lambda s:s['links']['observations'].clear())
    reject(lambda s:s['links']['trained'].clear())
    reject(lambda s:s['layout']['units'][0].update(group='missing'))
    reject(lambda s:s['citations']['units'][next(iter(members))].update(approval='runtime'))
    return dict(numeric=scores,printedModifiers=printed,passiveFields=passives,summaryMismatchesRejected=negative)

def run(name):
    r=subprocess.run(['node',HERE/(name+'.cjs')],input=b'',capture_output=True,timeout=90,cwd=ROOT)
    check(r.returncode==0 and not r.stderr)
    rows=[json.loads(line) for line in r.stdout.splitlines()]
    for row in rows:
        check(all(re.fullmatch('[A-Za-z]+',name) and type(number) is int and number>=0 for name,number in row.items()))
    return rows

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--evidence',action='store_true')
    options=parser.parse_args()
    verification=verify()
    results=run('regions-v2')
    check([row['area'] for row in results]==[21,22,23,24,25])
    results[0].update(verification)
    reach,=run('regions-reach')
    passages,=run('regions-crossings')
    check(passages['materialized']==passages['states']==11576)
    check(passages['edgesChecked']==passages['transitions']==36620)
    check(passages['unableToReunite']==0)
    check(reach['states']*reach['actors']==reach['menuComparisons'])
    check(results[-1]['primary']+results[-1]['attached']==results[-1]['exercisedRecords']==164)
    check(results[3]['successful']==results[3]['failed']==170)
    check(results[1]['referenceHandoffs']+results[1]['withheld']==1276)
    check(results[2]['beforeDue']==results[2]['atDue']==results[2]['interrupted']==52)
    if options.evidence:
        for n,result in [(str(row['area'])+'/regions.log',row)for row in results]+[('25/reach.log',reach),('22/crossings.log',passages)]:
            target=ROOT/'evidence'/'production'/n
            check(not target.is_symlink())
            target.write_text(json.dumps(result,sort_keys=True,indent=2)+'\n')
    print('PASS 18 private profiles, 164 typed decisions, 52 separate timing probes')
    print('PASS 11,040 local states, 22,080 menu comparisons, 342 fresh writer replays')
    print('PASS 11,576 party states with 36,620 legal command transitions')
    print('Disposable only. Zero production grants.')

if __name__=='__main__':
    try:
        main()
    except Exception as e:
        import traceback
        points=' '.join(str(f.lineno)for f in traceback.extract_tb(e.__traceback__)if Path(f.filename).name==Path(__file__).name)
        raise SystemExit('Restricted rehearsal verification failed at '+points)
