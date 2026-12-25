"""Bind the approved introductory review actors, never a production placement."""
from collections import Counter
from hashlib import sha256
from pathlib import Path
import json,re
from atlas import g,require,trusted
from atlas_ocr import seal

ROOT=Path(__file__).resolve().parents[2]
DEST='actor-cluster31.json'
FILES={
'cast':('production-source/actor-cast-v1.json','c4e7cb427f9c5db8f6d27919f7bcf5057672f85a9373a77f1dac75e9f4838487'),
'review':('production-source/intro.json','cc970d6a390f63f42f2b57f3b9b2d88df22a30f65011c7c126931c80877a2d5b'),
'raw':('production-source/introductory-review.json','96d041ec20bc8c91737a70ecd669a881e2c1a477daa203607ab0a689ec1d2a59'),
'extra':('production-source/introductory-boundaries.json','ff945bca178d51ab8c131e8e57f47a2c45f81d4ffef304e222a9ec88a2c000b5'),
'source':('stage7/interior/outcome.json','046f34b9045df75fdc67c74b44e1533a72939af1935896235164da1a81c2c452'),
'trials':('stage7/interior/consequence.json','cd5476f68aacf1fbc47e63b4807fabf470d91eaeb1b5a70789786e0d99dc35bf'),
'staged':('production-maps/intro.andnd','71708ff021b7e86f8613cea86a08163a9d6711ff83fc523b50bd7ad76dee8c8a'),
'manifest':('production-maps/intro.json','52ebb585fb1e2e5de053d6badd5b30901964ef67f85e7181714c065423bd41eb'),
'marks':('production-maps/landmarks.json','3dadc10b51796aacb3bd008f8ee33c926446a3c53a7efe01129c33c85f837058'),
'scene':('production-maps/31/scene.json','31a31ee54536da1817aa36e0f0de2fd4d6e922c9896a86c23b077135a879f59c'),
'exceptions':('production-maps/31/exceptions.json','71929158e14db9d136dc8479b9861a2949fa35dc3886ff42f718779130170ed9'),
}
EVIDENCE={
 '14/scene31.log':'d5cd29f05735283998debb02d3960e2425c9ccb5b765b806d8347b1cde704010',
 '14/exceptions31.log':'7654878291a877cbd288564527755cccf462b41844632ecc62dcf7f71facfa19',
 '15/introductory.log':'c72096b58677d88dfcbdbf34b595bdc163515745a240690cd00ba824dec322a9',
 '18/android-outcomes31.log':'c7cd4c52f9dca967a9360ca3ae877018b5242fda0530ce4356e3b2c96556a9a2',
}
ENGINES={'square-map':'e3256b74957e8efde4d30744c1a564a71f68d9423dd1fd8312665714938749dc',
         'square':'65bf8a524bf3cb7d46a3b21b721826e61aef47d78db930ab0748557710171c26',
         'tactics':'77da11cd65442b1611ca32c1bf59f1764de2f685fbcc2a1560813dca89ecd2d0'}
def data():
    result={}
    for k,(file,h) in FILES.items():
        path=g.P/file
        for parent in path.parents:
            g.src.ensure_private(parent,True)
            if parent==g.P:break
        g.src.ensure_private(path)
        require(g.digest(path)==h)
        result[k]=g.read(path)
    return result

def build():
    source=data()
    evidence={}
    for k,h in EVIDENCE.items():
        raw=(ROOT/'evidence/production'/k).read_bytes()
        require(sha256(raw).hexdigest()==h)
        evidence[k]=raw.decode()
    # ENGINES records the intake revision. Each independent compatibility
    # run also fingerprints the writer it actually loaded, which may advance.
    census=json.loads(evidence['15/introductory.log'])
    android=evidence['18/android-outcomes31.log']
    d=source['raw'];cast=source['cast'];review=source['review']
    area=source['staged'];pair=d['actors'];enc=area['encounter'];tactical=enc['map']['encounter']
    scene=source['scene'];exceptions=source['exceptions']
    require(not scene['permissions'] and not exceptions['permissions'] and not cast['permissions'])
    require(FILES['scene'][1] in evidence['14/scene31.log'] and FILES['exceptions'][1] in evidence['14/exceptions31.log'])
    require(census['speakers']==census['roles']==2 and census['tacticalEntries']==5)
    require(census['physicalCrossingsGranted']==census['runtimeApprovals']==0)
    require(enc==source['source']['encounter'])
    for k in ['people','facts','events','routes']:require(sorted(map(g.checksum,area[k]))==sorted(map(g.checksum,source['source'][k])))
    require(review['revision']==d['revision'] and d['area']==area['digest'])
    # The named exception can establish a scene transition only. A missing
    # distance cannot be substituted for sight, range or physical placement.
    frames=scene['frames'];named=exceptions['routes']
    edges={(row['from'],row['id']) for row in area['routes']}|{(row['to'],row['id']) for row in area['routes']}
    require(len(frames)==82 and {(q['place'],q['route']) for q in frames}==edges and len(edges)==32)
    require(len(named)==2 and sum(q['route'] in named for q in frames)==10)
    require(all(v['tactical'] is v['physicalClearance'] is False and v['feet'] is None for v in named.values()))
    index={z['id']:z for z in cast['actors']}
    claims={}
    for r in review['places']:
        for tag in ('roles','people','encounters'):
            for ident in r[tag]:
                key=(tag,ident)
                require(key not in claims)
                claims[key]=r['id']
    require(Counter(k for k,_ in claims)==dict(roles=2,people=2,encounters=1))
    tag=g.checksum
    def claim(kind,key,site):
        require(claims.pop((kind,key))==site)
        return tag([kind,key,site])
    initial=pair['initial'];waiting=pair['waiting']
    locations=[initial,waiting]
    require(initial==area['entry']!=waiting)
    roles=[claim('roles',pair[k],site) for k,site in zip(('entryRole','waitRole'),locations)]
    actors=[]
    def behavior(owner,code,trigger,target,rule,consequence,limit,expiry):
        return dict(owner=owner,phase=code,trigger=tag(trigger),target=target,rule=tag(rule),
                    consequence=tag(consequence),limit=limit,expiry=expiry,charge='none',writer='introductory')
    ops=[]
    for person in area['people']:
        key=person['id']
        voice,=[p for p in cast['speakers'] if p['reader']==tag(key)]
        row=index[voice['actor']];ident=row['id']
        require(voice['source']==tag(person) and voice['message']==tag(person['text']) and voice['at']==row['at'])
        require(row['links']['represents']==voice['other']!=ident and voice['other'] in index)
        require({'believes','conduct','creator','name','represents','role','stance','unknown'}==set(row['traits']))
        response,=[q for q in pair['responses'] if q['id']==key]
        event,=[q for q in area['events'] if q.get('person')==key and q['on']=='talk']
        require(event['id']==response['event'] and event['fact'] in response['known'])
        require(sorted(f['id'] for f in area['facts'] if key in f['knows'])==response['known'])
        require(pair['origin'] not in response['known'] and person['at']==initial and key in pair['members'])
        actors.append(dict(id=ident,owner='cast',declaration=row['source'],reader=voice['reader'],
            voice=tag(voice),traits=row['traits'],aliasExcluded=voice['other'],
            initial=claim('people',key,initial),roles=roles,states=['initial','waiting','removed'],
            knowledge=tag(response['known']),reply=voice['message'],trust='fixed',variant=None))
        for n,role in enumerate(roles):
            ops.append(behavior(ident,['talk','contact'][n],role,'current-traveler',response,
                               [event,voice['message']],'one-grant-per-recipient','unavailable-after-departure'))
    encounter=claim('encounters',tactical['template'],enc['at'])
    require(not claims and len(actors)==len({z['id'] for z in actors})==2)
    cohort=tag(['joint',[z['id'] for z in actors]])
    for case,mode,new in [(pair['wait'],'persuade','waiting'),(pair['leave'],'remove','removed')]:
        procedure,=[q for q in d['actions'] if q['id']==case]
        original,=[q for q in review['cases'] if q['id']==case]
        require(procedure['method']==mode and original['check'] is None and original['place']==initial)
        ops.append(behavior(cohort,mode,procedure,cohort,original,new,'host-attested','single-transition'))
    trigger,=[q for q in review['cases'] if q['id']==d['rules']['encounter']]
    supplement=source['extra']['encounter']
    require(supplement['procedure']==trigger['id'] and trigger['place']==enc['at'])
    require(trigger['check'] is None and supplement['range']>0 and tactical['objective']=='clear')
    template=tag(['reader-template',tag(enc['map']),tactical['template']])
    ops.append(behavior(template,'entry',trigger,'eligible-traveler',supplement,tactical,
                        'one-active-board','battle-outcome'))
    verdicts=[]
    counts=[int(n) for n in re.findall(r'^PASS case \d+ (\d+) reference commands,',android,re.M)]
    require(counts==[28,39,18,8,38] and len(source['trials'])==len(counts))
    for trial,length in zip(source['trials'],counts):
        slot=trial['snapshot'];board=slot['board'];outcome=trial['outcome']
        require(board['map']==enc['map']['id'] and board['mapVersion']==enc['map']['revision'])
        require(trial['seed']==board['startSeed'] and board['outcome']==outcome)
        require(length==board['revision']==len(board['history']))
        for name in ['people','events','encounter','facts','routes']:require(slot['area'][name]==area[name])
        require(len(board['effects'])==1 and outcome in tactical['effects'])
        credit=[h for h in slot['play']['history'] if h['action']['verb']=='victory']
        require(len(credit)==int(outcome=='victory'))
        require(all((enc['victoryFact'] in slot['play']['known'][k])==bool(credit and k in credit[0]['audience'])
                    for k in ('hero','ally')))
        verdicts.append(dict(template=template,reference=tag(trial),operations=length,
              board=tag(board),audience=tag(credit),status=outcome,uses=1))
    for status,effect in tactical['effects'].items():
        ops.append(behavior(template,'settle-'+status,status,'authorized-participants',effect,enc['victoryFact']
                     if status=='victory' else None,'one-per-completion','settled'))
    require(Counter(row['status'] for row in verdicts)==dict(victory=3,withdrawal=1,defeat=1))
    require(len(ops)==len({(row['owner'],row['phase']) for row in ops})==10)
    return dict(format=1,revision=review['revision'],authority='restricted-reader',files={k:v[1] for k,v in FILES.items()},
           evidence=EVIDENCE,engines=ENGINES,actors=actors,cohort=cohort,roles=roles,
           tactical=dict(id=template,owner='square',claim=encounter,map=tag(enc['map']),source=tag(enc),
                         scope='reader-only',persistent=True,guideEncounter=None),
           policies=ops,cases=verdicts,permissions=[],physicalPlacement=None,
           exclusions=['outside-group','free-dialogue','unattested-social-result','unnamed-combat-groups',
                       'physical-approach','campaign-approval'])

REGISTER='27fe207eb3ef8135b450173fffb56b99308cd329ade5410da8b9922921d6202d'

def verified():
    return trusted(DEST[:-5],REGISTER)
