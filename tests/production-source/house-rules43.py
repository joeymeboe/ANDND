"""Reverse coverage check. Report only categories and counts."""
from pathlib import Path
from collections import Counter
import sys,traceback
sys.path.insert(0,str(Path(__file__).resolve().parents[2]/'campaign/production-source'))
import house_rules43 as R
from atlas import require
H=R.H
PIN='4b8ebe939e99eb5face763184969398ce29ef8b165db1f731f9f56389e7117c7'
def compare(x):
    inv=H.verified()
    require(x['edition']==inv['edition']and not x['permissions'])
    rooms=x['rooms']
    require(rooms.keys()==inv['places'].keys() and x['reviewed'].keys()==inv['records'].keys())
    categories=Counter()
    attached=[]
    for p,t in rooms.items():
        require(t['reference']==inv['places'][p]['place'])
        require(t['visitable']==inv['places'][p]['traversable'])
        require(set(R.CATEGORIES)==t['category'].keys())
        for cat,arr in t['category'].items():
            require(len(arr)==len(set(arr))and bool(arr)==(cat not in t['absent']))
            if not arr:require(t['absent'][cat]['source']==t['reference'])
            categories[cat]+=bool(arr)
        for k in t['rules']:
            require(x['actions'][k]['at']==p)
            attached.append(k)
    require(Counter(attached)==Counter(x['actions'].keys()))
    for k,a in x['actions'].items():
        require(a['source'] in inv['records']and rooms[a['at']]['visitable'])
        require(a['label'] and a['line'] and a['once'] in ('actor','world','repeat'))
        if a['person']:require(a['person'] in x['actors'] and inv['records'][a['person']]['kind']=='npc')
        if a['op']=='take':require(a['grant'] in x['items'] and a['once']=='world')
        for need in a['needs'].split('+'):
            if need.startswith('owns:'):require(need[5:] in x['items'])
            elif need.startswith('won:'):require(need[4:] in x['fights'])
            else:require(not need or need in x['actions'] or any(t['grant']==need for t in x['actions'].values()))
    require(set(x['items'])=={a['grant']for a in x['actions'].values() if a['op']=='take'})
    require(inv['routes'].keys()==x['gates'].keys())
    for edge,v in inv['routes'].items():
        gate=x['gates'][edge]
        require(gate['source']==v['edge'] and gate['rule']==v['gate'])
        require((v['a'],v['b'])==(gate['fromSide'],gate['toSide']))
    for k,v in inv['records'].items():
        require(x['reviewed'][k]['kind']==v['kind'] and v['citations'])
        if v['kind']=='encounter':
            matched,=[t for t in x['fights'].values() if t['source']==k]
            require(matched['count']==x['reviewed'][k]['conditions']['count'] and matched['avoid'])
    old=H.A.read(H.A.BASE/'introductory-review.json',x['sources'][-1])
    rows=[(r['place'],group+'/'+r['id']) for group in ('events','actions','items','secrets','objects')for r in old[group]]
    require(len(rows)==len(set(rows)) and set(rows)=={(p,k)for p,r in rooms.items()for k in r['legacy']})
    return dict(categories),len(rows)

def run():
    x=H.A.read(R.OUT,PIN)
    require(R.build()==x)
    cats,old=compare(x)
    k=next(iter(x['actions']))
    place=x['rooms'][x['actions'][k]['at']]
    for change in (lambda:place['rules'].append(k),lambda:place['rules'].remove(k),
                   lambda:x['reviewed'].pop(x['actions'][k]['source'])):
        change()
        try:compare(x)
        except Exception:pass
        else:raise AssertionError()
        x=H.A.read(R.OUT,PIN)
        place=x['rooms'][x['actions'][k]['at']]
    print('PASS H.1 |',len(x['reviewed']),'records |',len(x['rooms'])*len(cats),'category dispositions |',old,'prior definitions | 3 negative joins')
    print('Counts of locations with at least one applicable case',cats)
    print('Definitions', {k:len(x[k]) for k in ('actions','items','fights','gates','special')})
if __name__=='__main__':
    try:run()
    except Exception as exc:
        print('Failed local definition check',type(exc).__name__,[s.lineno for s in traceback.extract_tb(exc.__traceback__)])
        sys.exit(1)
