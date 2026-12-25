"""Independent provenance, overlap and turn budget checks. Aggregate output only."""
from collections import Counter
from hashlib import sha256
from pathlib import Path
from subprocess import run
import json,re,sys,traceback

ROOT=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(ROOT),str(ROOT/'campaign'/'production-source')]
import actor_review31 as A
from actor_review31 import require,g
from atlas_identities import inputs,key


def verify():
    packet=A.verified()
    require(packet==A.build() and not packet['permissions'])
    sources=A.source.sources()
    roster=A.trusted('roster-v2',A.ROSTER)
    old=A.bound('actor-variants',A.VARIANTS)['rows']
    originals=sources['roster']['appearances']
    profiles={q['id']:q for q in roster['profiles']}
    rows={t['id']:z for t,z in zip(roster['mentions'],originals,strict=True)}
    units,layout,_=A.L.inputs()
    directory=A.Directory('editor',layout['revision'])
    def deny(fn):
        try:fn()
        except ValueError:return 1
        raise AssertionError()
    refusals=deny(lambda:A.Directory('traveler',layout['revision']))+deny(lambda:A.Directory('editor','stale'))
    require(set(rows)==set(old))
    report=Counter()
    for i,x in rows.items():
        if old[i]['reference']:
            require(i not in packet['references'] and i not in packet['duplicate'])
            report['prior']+=1
        elif old[i]['scope']=='subspan':report['priorSubspans']+=1
        elif i in packet['duplicate']:
            ref=packet['duplicate'][i];outer=rows[ref['parent']]
            require(x['pattern']=='nested' and old[ref['parent']]['reference'])
            require(outer['unit']==x['unit'] and outer['start']<=x['start']<x['end']<=outer['end'])
            require(ref['evidence']['proof']['allOptical'])
            refusals+=deny(lambda:directory.offer(i,x['unit']))
            report['additionalSubspans']+=1
        elif i in packet['references']:
            ref=packet['references'][i];outer=rows[ref['parent']];owner=ref['reference']
            p=profiles[owner];u=units[x['unit']]
            require(ref['profile']==g.checksum(p) and p['category']=='individual')
            require(outer['unit']==x['unit']==p['unit'] and outer['pattern']=='title')
            require(old[ref['parent']]['reference']==owner==x['candidates'][0])
            require(outer['end']<=p['evidence']['start']<=x['start']<x['end']<=p['evidence']['end'])
            require(u['text'][outer['start']:outer['end']].split()[0].casefold()==u['text'][x['start']:x['end']].casefold())
            require(ref['title']['proof']['allOptical'] and ref['proof']['proof']['allOptical'])
            request=directory.offer(i,x['unit'])
            reply=directory.compare(request,owner)
            require(reply['placement'] is None and not reply['permissions'] and reply['parent']==ref['parent'])
            refusals+=deny(lambda:directory.compare(request,'foreign'))
            refusals+=deny(lambda:directory.compare(dict(request,proof='changed'),owner))
            refusals+=deny(lambda:directory.offer(i,'elsewhere'))
            report['directSubjects']+=1
        else:report['held']+=1
    require(sum(report.values())==len(rows)==1452 and report['held']==832)
    budget=packet['budget'];k=budget['unit'];body=units[k]['text']
    index=A.lexicon(units,layout)[k]['spans']
    primary=A.readings(units,layout)[k]['layers'][0]['words']
    terms=[]
    for element in budget['clauses']:
        q=element['text'];text=body[q['start']:q['end']]
        require(sha256(text.encode()).hexdigest()==q['digest'])
        l,r=element['position']['proof']['indices']
        words=[primary[j[6]] for j in index[l:r]]
        require(all(t[4]>=80 for t in words))
        require(' '.join(t[5] for t in words).replace('’',"'")==text.replace('’',"'"))
        terms.append(text)
    require(list(map(int,re.findall(r'\b\d+\b',' '.join(terms))))==[budget['maximum'],budget['price']])
    require(terms[0].split()[0]==terms[2].split()[0])
    require('Only one' in terms[1] and 'at the end of another' in terms[1] and 'start of' in terms[2])
    for n,mid in enumerate(budget['anchors']):
        require(rows[mid]['start']==budget['clauses'][n*2]['text']['start'])
        require(packet['references'][mid]['reference']==budget['owner'])
    require(len(budget['unpriced'])==2 and not budget['permissions'])
    raw,*_=inputs()
    declarations=[x for x in raw if x['kind']=='faction']
    require(len(declarations)==1)
    f=declarations[0];require(set(f['data'])=={'name','actual','knowledge','goal'})
    assignments=packet['group']
    service=[key('npc',x['id']) for x in raw if x['kind']=='npc' and x['data'].get('advancesAimsOf')==f['id']]
    require(service==assignments['service'] and not set(service).intersection(assignments['membership']))
    entry,=[q for q in raw if q['kind']=='encounter' and key('encounter',q['id'])==assignments['together']]
    require(sorted(key('npc',k) for k in entry['data']['participants'])==assignments['membership'])
    return dict(references=report,sourceRefusals=refusals,clauses=len(terms),unpricedHeld=len(budget['unpriced']),
        knownGroups=len(declarations),separateServices=len(service),declaredMembers=len(assignments['membership']))

if __name__=='__main__':
    try:
        report=verify()
        result=run(['node',str(Path(__file__).with_suffix('.cjs'))],capture_output=True,timeout=15)
        require(result.returncode==0 and not result.stderr)
        counts=json.loads(result.stdout)
        require(all(type(n) is int and 0<=n<1000 for n in counts.values()))
        require(counts['charges']==3 and counts['memberReceipts']==4 and counts['collectiveGrants']==counts['actionsApplied']==0)
        report['comparison']=counts
        text=json.dumps(report,indent=2,sort_keys=True)+'\n'
        if '--evidence' in sys.argv:
            path=ROOT/'evidence/production/21/review31.log'
            if path.exists():require(path.read_text()==text)
            else:path.write_text(text)
        print(text,end='')
    except Exception as err:
        frames=[(f.name,f.lineno) for f in traceback.extract_tb(err.__traceback__)]
        raise SystemExit('Review check failed. '+type(err).__name__+' '+str(frames)) from None
