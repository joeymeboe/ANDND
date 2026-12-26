"""Issue only the definition rows bound to current session producers."""
import json, re, runpy, sys
from pathlib import Path

here=Path(__file__).resolve().parent
v=runpy.run_path(str(here.parent/'verify.py'))
evidence,work,root,get,read,digest,encode,check=[v[k] for k in
    ('evidence','work','root','get','read','digest','encode','check')]


def propose(tag):
    check(re.fullmatch('enroll[0-9]+',tag),'tag')
    inputs={}
    def take(p,purpose,h=None):
        data=get(p,h)
        inputs[str(p.relative_to(root))]=dict(sha256=digest(data),purpose=purpose)
        return data
    for p in [here/'enroll.py',here/'author.py',here.parent/'verify.py',here/'owners.json',here/'cohort.json']:
        take(p,'authoring')
    for f,h in [('packs3/acceptance','4b382c00c88ee041a83238867343167ae19469d810045531c2e9662c39459224'),
                ('blind1/acceptance','98836c37815dfa1c78cd9423e7fc50f974cc10a16a862f71e37ada3877a9129e')]:
        d=json.loads(take(evidence/(f+'.json'),'approval',h))
        check(d['reviewer']=='chat4' and d['accepted'] and not d['gaps'],'review')
    take(evidence/'packs3/full.json','original definitions',
         'fbdf941256372d14f8956f15a17070e8ce3a41ae58cd3739a2fb7f47d43d4c82')
    d=json.loads(take(evidence/'phone10/acceptance.json','accepted pilot'))
    check(d['accepted'] and d['reviewer']=='chat4','pilot')
    parent=json.loads(take(evidence/'phone10/proposal.json','pilot origin',d['pins']['phone10/proposal.json']))
    take(root/'game/creator-gear.js','current creator formulas',parent['inputs']['game/creator-gear.js']['sha256'])
    take(work/'phone10/map.json','authorized story data',parent['outputs']['map.json']['sha256'])
    take(evidence.parent/'r1/5.2/coverage.json','selection ledger',
         '74e1ff616fce0aed61374b3df8b53991337aa674bf96828fd9cf18a2b68b4c82')
    previous=json.loads(take(evidence/'enroll1/acceptance.json','approved owner set',
                            '7fff9fd7421896f2ec7b978733edeb127d41e9cdc83d941d148797c0fe72be5e'))
    check(previous['reviewer']=='chat4' and previous['accepted'] and not previous['gaps'],'owner scope')
    take(evidence/'enroll1/catalog.json','pinned prior clauses',previous['catalog'])
    take(evidence.parent/'r1/1.2/sources.json','source rows',
         'f3d7debcdeed28362b089358ef8c29ce4ac8bde90f1aa81268a2974f6aed65a4')
    take(here/'focus.json','focus effects')
    take(here/'focus.md','scope and rule sources')
    folder=evidence/tag
    folder.mkdir()
    plan=encode(dict(phase='owners',author='chat1',inputs=inputs,outputs={},excluded=parent['excluded'],
                     scope='data only for the isolated development package'))
    with (folder/'proposal.json').open('xb') as f:f.write(plan)
    print(tag,digest(plan))


def focus_rows(ledger):
    prices=json.loads(get(evidence.parent/'r1/1.2/sources.json'))['prices']
    kinds={'acid','poison','psychic','fire','cold'}
    choices=[]
    for power in json.loads(get(here/'focus.json')):
        check(set(power) in ({'id','label','page','row',*extra} for extra in
              [('protection',),('bonus',),('protection','bonus')]),'unknown focus fields')
        key,n=power['id'],power['row']
        mode=ledger['powerModes'][key+'/focus']
        check(mode['table']=='prices' and mode['rows']==[n] and mode['earned'] and not mode['holds'] and
              ledger['priceIndex'][n]==['prices',n,key,'focus',0,'witness'],'unsupported price')
        check(prices[n]==dict(concentration=False,cost=0,duration='focus',min=1,mode='focus',
              page=power['page'],power=key,source='UA',timing='bonus',
              target=dict(affectedSubjects='review separately',kind='focus-holder')),'wrong grant')
        meta=dict(power=key,label=power['label'],row=n,clauses=[])
        def add(channel,criteria,value):
            suffix='ward' if value is True else 'boost'
            role=key+'.'+suffix
            meta['clauses'].append(dict(id='focus.'+role,clause='ua.'+role,grant='grant.focus',
                                        trigger='event.damage',when=['focus.active',*criteria],
                                        changes={channel:value}))
        if 'protection' in power:
            resist=power['protection']
            check(resist and set(resist)<=kinds and len(set(resist))==len(resist),'resistance')
            meta['resists']=resist
            add('damage.resisted',['hit.incoming','type.resisted'],True)
        if 'bonus' in power:
            b=power['bonus']
            check(set(b)=={'type','amount','talent'} and b['type'] in kinds and
                  type(b['talent']) is bool and type(b['amount']) is int and b['amount']>0,'roll bonus')
            meta['boost']=b
            criteria=['hit.outgoing','type.boosted','damage.rolled']
            if b['talent']:criteria.append('source.talent')
            add('damage.bonus',criteria,b['amount'])
        choices.append(meta)
    check(choices and len({r['power'] for r in choices})==len(choices),'repeated power')
    return choices


def run(tag):
    _,plan,proposal,review=read(tag)
    check(plan['phase']=='owners' and not (evidence/tag/'result.json').exists(),'scope')
    author=runpy.run_path(str(here/'author.py'))
    rows=json.loads(get(here/'cohort.json'))
    bindings=json.loads(get(here/'owners.json'))
    initial=author['issue'](rows)
    check(encode(initial)==get(evidence/'packs3/full.json'),'previous shape changed')
    handles=bindings['features']
    owners=bindings['story']
    chosen=[*handles.values(),*[o['definition'] for o in owners]]
    approved={**author['CHANNELS'],'attack.bonus':author['SCORE'],'damage.bonus':author['SCORE'],
              'quest.alarm':author['FLAG']}
    rows=[r for r in rows+bindings['additional'] if r['id'] in chosen]
    check(len(rows)==len(set(chosen))==len(chosen) and set(r['id'] for r in rows)==set(chosen),'definition join')
    packet=author['issue'](rows,approved)
    source={d['id']:d for d in initial['packet']['definitions']}
    reused=[d['id'] for d in packet['packet']['definitions'] if source.get(d['id'])==d]
    check(sorted(reused)==['quest.tale','style.defense'],'reused definition changed')
    ledger=json.loads(get(evidence.parent/'r1/5.2/coverage.json'))
    links={name:ledger['identities']['style-'+name]['links'] for name in handles}
    scene=json.loads(get(work/'phone10/map.json'))
    verified=[]
    for event in scene['events']:
        actions=[a for a in scene['actions'] if a['id']==event['id']]
        effects=event.get('effects',[])+[e for a in actions for e in a['effects']]
        if not effects:continue
        binding,=[o for o in owners if o['id']==event['id']]
        check(binding['clause']==event['source'] and all(a['actor']=='active' and a['repeat']=='once' for a in actions)
              and sorted(map(encode,effects))==sorted(map(encode,binding['channels'].values())),'mismatched event')
        verified.append(binding['definition'])
    check(len(verified)==len(owners),'unbound story')
    check(encode(dict(package=packet,features=handles,story=owners))==get(evidence/'enroll1/catalog.json'),
          'previous generation changed')
    modes=focus_rows(ledger)
    for mode in modes:
        clauses=mode.pop('clauses')
        mode['handles']=[r['id'] for r in clauses]
        chosen.extend(mode['handles'])
        rows.extend(clauses)
    issued=author['issue'](rows,{**approved,'damage.resisted':author['FLAG']})
    current={r['id']:r for r in issued['packet']['definitions']}
    check(len(current)==len(chosen) and set(chosen)==set(current) and
          all(current[r['id']]==r for r in packet['packet']['definitions']),'altered prior member')
    reused=[r['id'] for r in packet['packet']['definitions']]
    blob=encode(dict(package=issued,features=handles,story=owners,focus=modes))
    with (evidence/tag/'catalog.json').open('xb') as f:f.write(blob)
    result=dict(proposal=proposal,review=review,catalog=digest(blob),reused=reused,story=verified,
                profiles=links,definitions=chosen,scope='data enrollment only')
    with (evidence/tag/'result.json').open('xb') as f:f.write(encode(result))
    print(result['catalog'],chosen)


if __name__=='__main__':
    {'propose':propose,'run':run}[sys.argv[1]](sys.argv[2])
