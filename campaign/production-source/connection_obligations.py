"""Private continuity obligations. These are predictions, never reader grants."""
from collections import Counter
from hashlib import sha256
import json

from atlas import trusted, g
from atlas_branchbook import read, consequence, BRANCHBOOK, REGIONS
from connection_graph import BASE, private, seal, require
from connection_panels import ROUTES
from connection_records import load, program, PROGRAM, INTRO

DEFS='96d041ec20bc8c91737a70ecd669a881e2c1a477daa203607ab0a689ec1d2a59'
STAGED='71708ff021b7e86f8613cea86a08163a9d6711ff83fc523b50bd7ad76dee8c8a'
PROJECTION=['identity','party','resources','knowledge','clock','world','pending','grants','random']
# Policy names are references to the isolated test families, not menu entries.
SCRIPTS={'circuit','gate','threshold','withdraw','member','severe','missing-term',
         'predicate','event','condition','item','board','ending','refusal','milestone'}


def read_exact(path,pin):
    private(path.parent,True)
    private(path)
    raw=path.read_bytes()
    require(sha256(raw).hexdigest()==pin)
    return json.loads(raw)


def compare(source,compiled):
    """Differentiate a deliberate one-way edge from a broken inverse."""
    def index(rows):
        out={}
        for x in rows:
            require(x['from']!=x['to'] and type(x['back']) is bool and x['id'] not in out)
            out[x['id']]=x
        return out
    expected=index(source)
    observed=index(compiled)
    result={}
    for k,e in expected.items():
        r=observed.pop(k,None)
        for inverse in (False,True):
            if r is None:
                mode='missing'
            elif any(e[n]!=r[n] for n in ('from','to','needs')) or (inverse and e['back']!=r['back']):
                mode='contradictory'
            elif inverse and not e['back']:
                mode='forbidden'
            else:
                mode='required'
            result[k,inverse]=mode
    for k in observed:
        result[k,False]=result[k,True]='contradictory'
    return result


def circuits(intro):
    """Two bounded edge walks. Stop on a missed route rather than truncating."""
    plans=[]
    for reverse in (False,True):
        seen=set()
        steps=[]
        def walk(place):
            for r in (reversed(intro['routes']) if reverse else intro['routes']):
                if r['id'] in seen or place not in (r['from'],r['to']):
                    continue
                seen.add(r['id'])
                other=r['to'] if r['from']==place else r['from']
                steps.append([r['id'],place,other])
                walk(other)
                steps.append([r['id'],other,place])
        walk(intro['entry'])
        require(len(seen)==len(intro['routes']) and steps[-1][2]==intro['entry'])
        plans.append(dict(lead='ally' if reverse else 'hero',seed=19 if reverse else 0,steps=steps))
    require(plans[0]['steps']!=plans[1]['steps'])
    return plans


def compile_index():
    branch=read()
    edition=branch['revision']
    intro=trusted('intro',INTRO)
    group=trusted('regions-v2',REGIONS)
    graph=load(ROUTES,edition)
    events=program(edition)
    staged=read_exact(BASE.parent/'production-maps'/'intro.andnd',STAGED)
    approved=read_exact(BASE.parent/'stage7'/'interior'/'outcome.json',intro['areaHash'])
    defs=read_exact(BASE/'introductory-review.json',DEFS)
    require(intro['authority']=='offline-review-only' and defs['authority']=='disposable-review-only'
            and defs['revision']==intro['revision'] and group['pins']['production-source/intro']==INTRO
            and REGIONS in branch['inputs'] and not branch['permissions']
            and group['authority']==branch['authority']=='rehearsal-only')
    rows={}
    def add(kind,key,source,expect,script,owner,reason=None):
        ident=seal([kind,key])
        require(ident not in rows and owner in (15,19,21,22,23,24,25))
        require((script in SCRIPTS and reason is None) or (script is None and reason))
        rows[ident]=dict(kind=kind,key=key,source=seal(source),expect=expect,script=script,
                         owner=owner,gap=reason)
    # Rejoin the approvals, consequences and guards before expanding any mode.
    scoped=[(name,sid,unit) for sid,d in branch['scopes'].items() for unit,u in d['units'].items()
            for name in u['decisions']]
    cases={q['id']:q for q in group['tests']}
    require(len(scoped)==len(cases)==len(group['tests'])==len(branch['rows'])==164)
    require(set(scoped)=={(k,q['region'],q['unit']) for k,q in cases.items()})
    for k,q in cases.items():
        b=branch['rows'][k]
        require(q['state']=='bounded' and all(q[f]==b[f] for f in ('record','region','unit')))
        require(b['requirements']==g.checksum(q['requires']) and b['guards']==g.checksum(q['options']))
        require(b['branches']==[consequence(q,q[n]) for n in ('failBranch','passBranch')])
        linked=q['scope']=='group-member'
        host=cases[q['options']['linked']] if linked else q
        require(not linked or (host['options']['kind']=='group' and host['region']==q['region']))
        if linked:
            add('standalone',k,q,'deny','refusal',21)
        for n,check in enumerate(host['checks']):
            opt=host['options']
            for mod in range(2 if opt.get('advantage') or opt.get('modifier') else 1):
                token=[k,n,mod]
                target=dict(at=host['region'],via=host['id'],dc=check['dc'],guard=b['guards'],
                            terms=b['requirements'],evidence=b['source'],context=b['conditions'])
                for success in (False,True):
                    add('attached' if linked else 'verdict',token+[success],q,
                        dict(target,branch=b['branches'][int(success)],total=check['dc']-int(not success)),
                        'member' if linked else 'threshold',21)
                if linked:
                    continue
                add('opt-out',token,q,dict(target,cost=0,applied=False),'withdraw',21)
                for j,term in enumerate(q['requires']):
                    add('missing-term',token+[j],q,dict(target,remove=seal(term),action='deny'),'missing-term',21)
                if opt.get('margin'):
                    threshold=check['dc']-opt['margin']
                    for delta in (0,1):
                        add('margin',token+[delta],q,dict(target,total=threshold+delta,severe=delta==0),
                            'severe',24)
    # Held source obligations remain addressable. A missing sentence does not
    # authorize a consequence, an inverse proposition, or a refusal in-game.
    for name,pair in branch['alternatives']['pairs'].items():
        for value,claim in ((False,pair['negative']['pin']),(True,pair['positive']),(None,None)):
            add('clause',[name,value],pair,dict(when=pair['proposition'],claim=claim),'predicate',19)
    for name,why in branch['alternatives']['held'].items():
        add('held-clause',name,why,None,None,19,why)
    for x in group['obligations']:
        require(x['authority']=='unassigned' and x['kind'] in ('outcome','delayed'))
        add('cue',x['id'],x,None,None,24 if x['kind']=='outcome' else 23,'unassigned')
    # An inferred pair is *always* hypothetical. Reader authority is joined
    # separately even if the two locations and gate happen to match.
    controls={r['id']:r for r in intro['routes']}
    keys={}
    for k,x in graph['links'].items():
        require(x['basis']=='inferred' and k not in events['records'])
        c=x['control']
        if c:
            t=controls[c['route']]
            require(c['source']==seal(t) and c['needs']==seal(t['needs']) and c['route'] not in keys)
            require(bool(t['needs'])==bool(x['gate']) and {t['from'],t['to']}==
                    {graph['places'][x[n]]['staged'] for n in ('a','b')})
            keys[c['route']]=k
        for inv in (False,True):
            a,b=('b','a') if inv else ('a','b')
            add('hypothesis',[k,inv],x,dict(start=x[a],end=x[b],gate=x['gate'],staged=bool(c)),
                None,22,'deferred-boundary' if k in graph['held'] else 'inferred')
    require(set(keys)==set(controls) and len(keys)==len(intro['routes'])==16)
    def routes(d):
        return [dict(id=r['id'],back=bool(r.get('back')),needs=r.get('needs',[]),
                     **{f:r[f] for f in ('from','to')}) for r in d['routes']]
    intent=[dict(id=k,back=True,needs=r['needs'],**{f:r[f] for f in ('from','to')})
            for k,r in controls.items()]
    check=compare(intent,routes(approved))
    require(check==compare(intent,routes(staged)) and set(check.values())=={'required'})
    plans=circuits(intro)
    for (k,inv),status in check.items():
        r=controls[k]
        a,b=(r['to'],r['from']) if inv else (r['from'],r['to'])
        step=[k,a,b]
        order=[x['steps'].index(step) for x in plans]
        hidden=k==defs['rules']['concealedRoute']
        require(hidden==bool(r['needs']))
        target=dict(start=a,end=b,gate=r['needs'],hidden=hidden,link=keys[k],steps=order)
        add('direction',[k,inv],r,target,'circuit',22)
        if hidden:
            # A return without the gate is unreachable. Entering together
            # earns shared passage even for a traveler who lacks the clue.
            if inv:
                require(all(x==r or r['to'] not in (x['from'],x['to']) for x in controls.values()))
                add('lack-gate',[k,inv],r,dict(target,cost=0,action='unreachable'),'gate',22)
            else:
                add('lack-gate',[k,inv],r,dict(target,cost=0,action='deny'),'gate',22)
    require(staged['entry']==approved['entry']==intro['entry'])
    require(approved['events']==intro['events'] and sorted(map(seal,staged['events']))==sorted(map(seal,intro['events'])))
    require(staged['items']==approved['items'] and staged['encounter']==approved['encounter'])
    people={p['id']:p['at'] for p in staged['people']}
    for e in intro['events']:
        k=e['id']
        at=e['at'] if 'at' in e else people[e['person']]
        expect=dict(at=at,requires=e.get('needs',[]),kind=e['on'])
        if e['on']=='finish':
            add('terminal',k,e,expect,'ending',24)
            add('cancel-stop',k,e,'unchanged','withdraw',24)
        elif e['on']=='check':
            q,=[q for q in cases.values() if q['scope']=='discovery' and q['options']['place']==at
                and q['passBranch']==e['fact']]
            require(q['checks'][0]['dc']==e['dc'])
            for value in (False,True):
                add('local-check',[k,value],e,dict(expect,join=q['id'],dc=e['dc'],
                    fact=e['fact'] if value else None),'event',15)
            add('cancel-check',k,e,'unchanged','withdraw',15)
        else:
            add('local-event',k,e,dict(expect,fact=e['fact']),'event',15)
        for j in range(len(expect['requires'])):
            add('missing-event',[k,j],e,dict(expect,exceptAt=j,action='deny'),'refusal',15)
    actions={x['id']:x for x in defs['actions']}
    require(len(actions)==len(intro['cases'])==len(defs['actions']))
    for c in intro['cases']:
        f=actions[c['id']]
        require(f['place']==c['place'])
        for value in ((False,True) if c['check'] else (True,)):
            add('condition',[c['id'],value],[c,f],dict(at=c['place'],method=f['method'],
                terms=c['all'],gain=c['fact'] if value else None,threshold=c['check']),'condition',15)
        for j in range(len(c['all'])):
            add('missing-condition',[c['id'],j],[c,f],dict(action='deny',method=f['method']),'refusal',15)
    for i in approved['items']:
        for action in ('take','skip','transfer','duplicate'):
            add('custody',[i['id'],action],i,dict(at=i['at'],action=action),'item',15)
    for v in ('win','withdraw','loss'):
        add('encounter',v,approved['encounter'],dict(at=approved['encounter']['at'],
            credit=v=='win',locked=v=='loss'),'board',24)
    for ref in intro['unsupported']:
        add('unsupported',ref,ref,None,None,15,'unsupported')
    spine=graph['quest']
    require(spine['choices']==events['decision']['branches'] and spine['items']==events['access']['anyOf'])
    for item in spine['items']:
        for choice in spine['choices']:
            add('quest',[item,choice],spine,dict(entry=spine['entry'],access=spine['access'],
                at=spine['branchAt'],complete=spine['complete'],destination=spine['finishAt'],
                scriptedOnly=True),'milestone',24)
    return dict(format='continuity.obligations.1',revision=edition,authority='authoring-only',permissions=[],
                parents=[INTRO,STAGED,DEFS,ROUTES,PROGRAM,REGIONS,BRANCHBOOK,intro['areaHash']],
                projection=PROJECTION,plans=plans,rows=rows)


def disposition(row,outcome):
    if seal(row['expect'])!=seal(outcome):return 'failed'
    denied=(row['kind'] in ('standalone','missing-condition','missing-term','missing-event') or
            (row['kind']=='lack-gate' and row['expect']['action']=='deny') or
            (row['kind']=='custody' and row['key'][1]=='duplicate'))
    return 'denied' if denied else 'passed'


def reconcile(matrix,receipts):
    """One adjudication per obligation. Silence, disagreement and holds differ."""
    counts=Counter()
    require(type(receipts) is list)
    seen=set()
    for ident,outcome in receipts:
        row=matrix['rows'][ident]
        require(ident not in seen and row['gap'] is None)
        seen.add(ident)
        counts[disposition(row,outcome)]+=1
    for key,row in matrix['rows'].items():
        if key not in seen:
            counts['unresolved' if row['gap'] else 'unvisited']+=1
    require(sum(counts.values())==len(matrix['rows']))
    return {k:counts[k] for k in ('passed','failed','unvisited','denied','unresolved')}
