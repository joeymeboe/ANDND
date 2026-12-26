"""#74 / 1.2. Reconcile *data*, never load an ANDND module, test or save.

The paths below are inert receipts or exact current declarations. No discovery,
imports of scripts from receipts, reconstruction of a character or execution of
a request. Fail on drift. Independent review is required for changes to pins.
"""
import argparse
import csv
import hashlib
import io
import json
import re
from collections import Counter, defaultdict
from pathlib import Path

from expectations_trip import one, reconcile, require

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
OUT = ROOT/'evidence/production/universal-effects/r1/1.2'
AUDIT = ROOT/'private/architecture-audit'
PROD = 'evidence/production/'
SHA = lambda b: hashlib.sha256(b).hexdigest()


def unique(pairs):
    obj=dict(pairs)
    require(len(obj)==len(pairs),'duplicate input property')
    return obj


def parse(b):
    return json.loads(b,object_pairs_hook=unique)


def pinned(path, digest, ref):
    require(path.resolve(strict=True)==path and path.is_file(),'unsafe input '+ref)
    b=path.read_bytes()
    require(SHA(b)==digest,'input changed '+ref)
    return b


def index(rows, field='id'):
    x={r[field]:r for r in rows}
    require(len(x)==len(rows),'duplicate '+field)
    return x


def select(row, fields):
    return {k:row[k] for k in fields.split() if k in row}


def read_inputs(cfg):
    pubs={}
    current=parse(pinned(OUT.parent/'1.1/inputs.json',cfg['sourceManifest11'],'1.1 snapshot'))
    for k,v in cfg['public'].items():
        if k.startswith(('game/','campaign/')):
            require(current.get(k)==v,'different snapshot '+k)
        else:
            require(k.startswith(PROD) and '..' not in k.split('/') and k.endswith(('.json','.ndjson','.md','.csv')),
                    'unscoped input')
        pubs[k]=pinned(ROOT/k,v,k).decode()
    docs={}
    pins={}
    def read(name,digest):
        require(re.fullmatch(r'[35]\.[1-4]/[\w\-/]+',name) and '//' not in name,'unscoped record')
        if name not in docs:
            docs[name]=parse(pinned(AUDIT/(name+'.json'),digest,name))
            pins[name]=digest
        require(pins[name]==digest,'conflicting receipt '+name)
        return docs[name]
    for name,digest in cfg['inert'].items():
        # Source profiles were identified by prefixes in the public report.
        # Compare the full independently frozen pins even in those two cases.
        ident=name.split('/')[0]
        ref=pubs[PROD+'architecture-audit/'+ident+'/receipt.md']
        require((digest[:16] if ident in ('3.1','3.2') else digest) in ref,'root provenance '+name)
        read(name,digest)
    p=docs['3.1/expected']
    require(docs['3.2/actions']['basis']==pins['3.1/expected'],'historical profile identity')
    for name in ('3.1/groups','3.2/comparison'):
        read(name,docs['5.1/contracts']['pins']['private/architecture-audit/'+name+'.json'])
    a=docs['5.3/example']
    require(a['accepted'] and a['reviewer']=='chat1','unapproved example')
    for name in ('ui/example','code/example'):
        read('5.3/'+name,a['pins'][name])
    b=docs['5.4/repairs']
    def current(label):
        name='5.4/'+label
        return read(name,b['pins']['private/architecture-audit/'+name+'.json'])
    registry=current('ui/registry')
    sources={'ui/earned','ui/remaining','code/inactive','code/spell-reach','ui/subjects',
             'ui/hand','ui/triggers','ui/injuries','code/recovery'}
    sources.update(w['name'] for claims in registry['claims'].values()
                   if isinstance(claims,list) for w in claims)
    for name in sorted(sources):
        current(name)
        require(pins['5.4/'+name]==registry['inputs'][name],'unlinked input '+name)
    read('5.4/ui/grants',docs['5.4/ui/earned']['grants'])
    remaining=docs['5.4/ui/remaining']
    read('5.4/ui/exposure',remaining['inputs']['ui/exposure'])
    require(remaining['inputs']['ui/earned']==pins['5.4/ui/earned'],'earned join')
    # This auxiliary artifact no longer matches the accepted leaf. Hash only.
    path=AUDIT/'5.4/code/activation.json'
    require(path.resolve()==path,'redirected diagnostic')
    lost={'record':'5.4/code/activation','expected':remaining['inputs']['code/activation'],
          'observed':SHA(path.read_bytes()) if path.is_file() else None,'used':False}
    for k,digest in cfg['public'].items():
        if k.startswith('campaign/dm-spell-') or k.endswith('/classes43-options.json'):
            require(p['pins'][k]==digest,'detached authority '+k)
    return pubs,docs,pins,read,lost


def static_declarations(pub):
    text=pub['game/spell-data.js']
    table,extra=text.split('const PlayableSpells43=')
    added,ritual=extra.split('const PlayableRituals43=')
    require('...SpellData.map(s=>s.id),...SpellData43.map(s=>s.id)' in added,'selector changed')
    keys=lambda t: re.findall("'([a-z0-9-]+)'",t)
    selections=re.findall(r"(?m)^\s*(?:id:\s*|\[)'([a-z0-9-]+)'",table)+keys(added)
    spell,rites=set(selections),set(keys(ritual))
    policy=pub['game/house-choices43.js']
    def hold(symbol):
        return set(keys(policy.split('const '+symbol+'=new Set([')[1].split(']);')[0]))
    inactive=hold('heldSpells')-spell | {'ritual-'+n for n in hold('heldRituals')-rites}
    rules=pub['campaign/mystic10/powers-rules.cjs']
    for subject,checks in (
        (policy,["'growth-spell-rituals'?rituals:spells","path==='assassin'&&id==='uncanny-dodge'",
                 'primeval-awareness','deflect-missiles','turn-the-unholy','class-terrain']),
        (pub['game/mastermind44.js'],['uncanny-dodge','u.profile.level>=5','Math.floor(amount/2)']),
        (pub['game/mystic10.js'],['"exp-mantle-of-pride"','"exp-exaltation"']),
        (rules,["'exp-mantle-of-pride':{mode:'exp-exaltation'",'temp:6*cost','prior.hp>=hp',
                'cost>budget||cost>sheet.limit','sheet.learning.disciplines.includes(id)']),
        (pub['campaign/mystic10/n89-board.cjs'],["'exp-exaltation':'exp-mantle-of-pride'"])):
        require(all(x in subject for x in checks),'current declaration not reconciled')
    return spell,rites,inactive,{v:n for v,n in Counter(selections).items() if n>1}


def catalog(pub,docs,spell,rites):
    previous=docs['3.1/expected']['catalog']
    def table(name,key='rows'):
        return parse(pub['campaign/dm-spell-'+name+'.json'])[key]
    src=index(table('sources','spells'))
    modes=index(table('modes'))
    options=index(table('options'))
    parameters=index(table('parameters'))
    require(src.keys()==modes.keys()==options.keys() and parameters.keys()<=src.keys(),'spell keys')
    require(len(src)==479 and spell|rites<=src.keys(),'unlinked playable spelling')
    require(table('grants','groups')==previous['grants'] and table('conditions')==previous['conditions'],
            'changed source conditions')
    grants=index(previous['grants'])
    conditions=index(previous['conditions'])
    require(conditions.keys()<=grants.keys(),'detached conditions')
    refs=defaultdict(list)
    conditional=[]
    for i,g in enumerate(grants.values()):
        identity=g['id']
        conditional.append(dict(id=identity,row=i,kind=g['kind'],routes=len(g['routes']),
            condition=conditions.get(identity,{}).get('disposition'),source=g.get('source')))
        for j,grant in enumerate(g['routes']):
            for k in set(grant['spells']):
                require(k in src,'missing source '+k)
                refs[k].append([i,j])
    spells={}
    for k,row in src.items():
        opt=options[k]
        spells[k]=dict(**select(row,'source page level casting range components duration saves damageTypes'),
          modes={f:v for f,v in modes[k].items() if f!='id'},clauses=opt['clauses'],parameters=k in parameters,
          grantRoutes=refs[k],menu=k in spell,ritual=k in rites)
    prices=previous['mrows']
    index(prices,'key')
    require(len({(d['power'],d['mode'],d['cost']) for d in prices})==len(prices)==592,'price identity')
    definitions=next(r['data'] for r in map(parse,pub[PROD+'mystic/v1/catalog.ndjson'].splitlines())
                     if r['id']=='mystic')
    powerTerms={}
    for t in definitions['psiPowers']['talents']:
        powerTerms[t['id'],t['id']]=t
    for d in definitions['psiPowers']['disciplines']:
        for m in d['modes']:
            powerTerms[d['id'],m['id']]=m
        powerTerms[d['id'],'focus']=d['focus']
    review=index(list(csv.DictReader(io.StringIO(pub[PROD+'mystic/v1/review.csv']))),'ID')
    priceList=[]
    for j,p in enumerate(prices):
        row=select(p,'power mode cost min timing target source page')
        srcRule=powerTerms.get((p['power'],p['mode']))
        if srcRule:
            row.update(select(srcRule,'duration concentration holds'))
        if p['mode']=='focus':
            # The separate reviewed summary supplies this timing. No automatic debit.
            row['timing']=review[p['power']+'/focus']['Activation']
            require(row['timing']=='bonus' and p['cost']==0,'focus price')
            row['target']={'kind':'focus-holder','affectedSubjects':'review separately'}
        priceList.append(row)
    lineage={name:[select(row,'id kind parent level revision') for row in previous[name]]
             for name in ('classes','races','feats','orders')}
    return definitions,dict(spells=spells,grants=conditional,prices=priceList,lineage=lineage,
        aboveCap=[select(x,'power mode min') for x in previous['above']],
        description={'grantRoutes':'[group index, route index] in dm-spell-grants. Check each route for its own cost or usage, class, election and prerequisites. Match group id to dm-spell-conditions.',
            'spells':'Keyed to the same id in dm-spell-sources, modes, options and parameters. Rank is not an automatic slot debit. Check card, ritual, innate, item, alternate cost and preparation separately.',
            'prices':'Indices in reviewed 3.1 mrows. Match power AND mode AND cost. Focus timing follows the preview table. Holds and cost ceilings never confer a grant.',
            'menu':'Direct literal selector membership. No implication of access, payment or current execution.'})


def creator(pub,spells,rites):
    mat=parse(pub[PROD+'death-house/creator5/matrix.json'])
    start=parse(pub[PROD+'death-house/classes43-options.json'])
    old=index(parse(pub[PROD+'death-house/class-coverage43.json'])['effects'])
    effects=index(mat['rows'])
    require(effects.keys()==old.keys()==set(sum(start['effectIds'].values(),[])),'missing original effect')
    keys={f'{c}/{field}/{value}' for c,items in start['coverage'].items()
          for field,options in items.items() for value in options}
    denied=index(mat['denied'],'key')
    require(len(keys)==start['selections']==521 and denied.keys()<=keys and len(denied)==55,
            'selection evidence')
    staged=sorted(k for k in keys if k.endswith('/color-spray'))
    require(len(staged)==3 and 'color-spray' not in spells and not set(staged)&denied.keys(),
            'reconcile Color Spray before changing the result')
    cases=[]
    for key in sorted(keys):
        cls,field,value=key.split('/')
        state='reconstruction'
        if key in denied:
            state='terrain-hold' if field=='class-terrain' else 'spell-hold'
        elif key in staged:
            state='proposal-only'
        cases.append([key,state])
    missing=[]
    for k,row in effects.items():
        require(row['archive']==old[k]['status'],'creator scope changed')
        row['originalOwners']=old[k]['classes']
        row['kind']='action' if old[k]['action'] else 'effect'
        row['clause']=old[k]['context']
        row['observations']=[select(x,'cls scope evidence') for x in old[k].get('checks',[])]
        if row.get('routes') and not (k in spells or k.startswith('ritual-') and k[7:] in rites):
            missing.append(k)
    require(missing==['color-spray'],'unexplained menu change')
    return dict(selections=cases,automaticInactive=mat['automaticInactive'],packages=mat['packages'],
        effects=effects,seatScope=['hero','ally'],matrixReportedRoutes=mat['results']['routes'],
        description='Original selection key and candidate reconstruction by both seats. A listing or an archived assertion is not a live use. Class selections, effect IDs, variants and grants have different denominators.')


def commitments(docs,features,inactive):
    """Reconcile independent records without promoting an offer into a debit."""
    reg=docs['5.4/ui/registry']
    head=docs['5.4/repairs']['grants']
    remaining=docs['5.4/ui/remaining']
    exposure=docs['5.4/ui/exposure']
    initial=set(exposure['completed'])
    matches=set(remaining['matches'])
    detailed=set(reg['claims'])
    proven=initial|matches|detailed
    held=set(reg['held'])
    narrow=set(reg['ownerOnly'])
    buckets=remaining['groups']
    actions={i:k for k,v in buckets.items() for i in v}
    require(sum(map(len,buckets.values()))==len(actions)==head['unique']==112,'overlapping sample groups')
    require(set(exposure['actions'])|set(exposure['modes'])==actions.keys(),'sample coverage')
    require(initial|matches==set(buckets['executed sample']),'unaccounted positives')
    require(len(proven)==reg['measured']==head['confirmed']==91 and
            narrow==set(head['ownerOnly']) and held==set(head['heldAtSample'])
            and proven|narrow|held==actions.keys() and len(proven)+len(narrow)+len(held)==112,
            'sample dispositions')
    require(held==inactive|{'uncanny-dodge','turn-the-unholy','primeval-awareness','deflect-missiles'}
            and set(docs['5.4/code/inactive']['held'])==inactive, 'inactive route drift')
    spell_ids={q['id'] for q in docs['3.1/expected']['catalog']['spells']}
    require({k for k in actions if k not in exposure['modes'] and k.removeprefix('ritual-') not in spell_ids}
            ==features['rows'].keys(),'missing feature contract')
    result={}
    for key in sorted(actions):
        row={'audit54':'committed-example' if key in proven else 'limited-example' if key in narrow else 'held',
             'initialContext':actions[key],'witnesses':[]}
        result[key]=row
        if key in features['rows']:
            row.update(dict(zip(features['fields'],features['rows'][key])))
        if key in initial:
            row['witnesses'].append({'source':'ui/exposure#completed'})
        if key in matches:
            row['witnesses'].append({'source':'ui/remaining#matches/'+key,
                'scope':'Dash only' if key=='cunning-action' else 'audit summary, underlying activation pin differs'})
        if key in reg['claims']:
            claims=reg['claims'][key]
            if isinstance(claims,list):
                for c in claims:
                    ref=c['name']
                    file=docs['5.4/'+ref]
                    r=(file if isinstance(file,list) else file['runs'])[c['i']]
                    if ref=='code/cards':
                        require(c['variant']=='Queen' and 'card' in r and r['restored'],'card authorization')
                        expectedId=key
                    else:
                        expectedId=c['variant']
                        require(key==expectedId or (key=='open-hand-technique' and
                                expectedId in ('flurry-topple','flurry-disrupt')),'unexpected alias')
                    require(r.get('id',r.get('option'))==expectedId and r['head']==c['head']
                            and r['after']==c['result'] and r['head']!=r['after'],'changed evidence '+key)
                    w=dict(source=ref,position=c['i'],variant=c['variant'])
                    if 'before' in r:
                        w.update(cls=r['cls'],before=select(r['before'],'k slots res time used bonus surge'),
                            after=select(r['result'],'k slots res time used bonus surge'))
                    if 'card' in r:
                        w.update(cost='selected card',restored=r['restored'])
                    if 'option' in r:
                        w.update(cls=r['cls'],restored=r['restored'])
                    row['witnesses'].append(w)
            else:
                src=claims['evidence']
                file=docs['5.4/'+src]
                r=one((v for v in (file['rows'] if isinstance(file,dict) else file) if v['id']==key),key)
                require(file['head']==claims['head'] if src=='code/recovery' else (r['choice']==claims['choice'] and r['result']==claims['head']),
                        'grant evidence '+key)
                row['witnesses'].append(dict(source=src,**select(r,'cost clock level remaining after')))
        if key in held:
            examples=docs['5.4/code/inactive']['results']
            if key in inactive:
                require({e['width'] for e in examples if e['id']==key}=={320,390},'denial widths')
                row['witnesses'].append(dict(source='code/inactive',widths=[320,390]))
            else:
                row['witnesses'].append(dict(source='ui/earned#held',
                     owner={'uncanny-dodge':'rogue/assassin','primeval-awareness':'ranger',
                            'deflect-missiles':'monk','turn-the-unholy':'paladin'}[key]))
        if key in narrow:
            for name in ['ui/triggers','ui/injuries','ui/hand']:
                entries=docs['5.4/'+name]
                if isinstance(entries,dict):
                    entries=entries.get('out',[entries])
                for j,r in enumerate(entries):
                    if r['id']==key:
                        w=dict(source=name,position=j,**select(r,'cls level rank seconds eligible staleRejected'))
                        if 'cmd' in r:
                            w.update(select(r['cmd'],'cost slot condition'))
                        row['witnesses'].append(w)
        require(row['witnesses'],'unlinked disposition '+key)
    supplemental=one((r for r in docs['5.4/code/recovery']['rows'] if r['id']=='natural-recovery'),'supplement')
    overlaps={k:[s for s,g in [('exposure',initial),('remaining',matches),('claims',detailed)] if k in g]
        for k in sorted(proven) if sum(k in v for v in (initial,matches,detailed))>1}
    return dict(grants=result, repeatedPositiveSources=overlaps,
        summaryOnlyAfterActivationDrift=sorted(matches-initial-detailed),
        supplemental=select(supplemental,'id level remaining after staleRefused'),
        qualifiedIndependently=['uncanny-dodge/rogue/mastermind'],
        initialInactiveReconciled=['arcane-recovery','natural-recovery'],
        warning='Action IDs are aggregate audit scopes. A single committed sample never certifies both seats or all variants. Separate fields name the supporting source, owner and context when attested.')


def compare(docs,terms,claims,creator):
    p=docs['3.1/expected']
    groups=docs['3.1/groups']['groups']
    old=docs['5.1/contracts']['capability']
    baseline=index(docs['3.2/comparison']['results'])
    ownership=index([x for g in groups.values() for x in g])
    require(old.keys()==ownership.keys()==baseline.keys() and len(old)==2049,'catalog boundary')
    index_by_id={}
    for k in sorted(old):
        group=ownership[k]
        require(old[k]['baseline']==baseline[k]['disposition'] and
                old[k]['group']==baseline[k]['group'],'changed historical decision')
        index_by_id[k]=dict(group=old[k]['group'],roles=group['roles'],baseline=old[k]['baseline'])
        if group['earned']:
            raw=defaultdict(list)
            for i,field in group['earned']:
                require(k in p['cases'][i]['earned'][field],'detached profile reference '+k)
                raw[field].append(i)
            require(set(baseline[k]['profiles'])=={i for i,_ in group['earned']},'profile join '+k)
            index_by_id[k]['earnedByField']=dict(raw)
        if group['fields']:
            index_by_id[k]['choiceFields']=group['fields']
        if group.get('historical'):
            index_by_id[k]['historicalClass']=group['historical']
    for k in creator['effects'].keys()-old.keys():
        index_by_id[k]=dict(group='creator-only',roles=['feature'],baseline=None)
    for k in index_by_id:
        item=index_by_id[k]
        spell=k.removeprefix('ritual-')
        if spell in terms['spells']:
            item['spell']=spell
            item['cast']='ritual' if spell!=k else 'conditional'
        if k in creator['effects']:
            item['creator']=k
        if k in claims['grants']:
            item['sample54']=claims['grants'][k]['audit54']
        elif k=='natural-recovery':
            item['sample54']='recovery-supplement'
    for j,row in enumerate(terms['prices']):
        require(row['mode'] in old,'unmapped power mode')
        index_by_id[row['mode']].setdefault('priceRows',[]).append(j)
        qualified=row['power']+'/'+row['mode']
        if qualified in old:
            index_by_id[qualified].setdefault('priceRows',[]).append(j)
    for kind,rows in terms['lineage'].items():
        for i,row in enumerate(rows):
            index_by_id[row['id']].setdefault('lineage',[]).append([kind,i])
    for j,row in enumerate(terms['grants']):
        index_by_id[row['id']]['sourceGroup']=j
    profiles=[]
    profilesByKey={}
    def add(k,field,n):
        require(k in index_by_id,'unknown '+field+' identity '+k)
        index_by_id[k].setdefault(field,[]).append(n)
    def references(values):
        # A display-key index is useful for discovery, but the source-qualified
        # form alone can establish which discipline supplies a particular mode.
        return values|{s.rsplit('/',1)[-1] for s in values}
    def earned(row):
        return set(row['actions'])|set(row['features'])|set(row.get('modes',[]))
    for i,c in enumerate(p['cases']):
        ident=(c['slot'],c['cls'],c['level'],c['variant'])
        require(ident not in profilesByKey,'duplicate actor context')
        profilesByKey[ident]=i
        profiles.append({**select(c,'slot cls level variant resources slots inactive limits'),
                         'earned':{k:v for k,v in c['earned'].items() if v}})
        for k in references(earned(c['earned'])):
            add(k,'profiles31',i)
    earned54=docs['5.4/ui/earned']['rows']
    runs=docs['5.4/ui/grants']['runs']
    require(len(earned54)==len(runs)==75 and len(profiles)==436,'actor counts')
    samples=[]
    missingFromSheet=[]
    for i,(r,grant) in enumerate(zip(earned54,runs)):
        require(r['head']==grant['before'] and r['slot']==grant['seat'] and
                all(r[f]==grant[f] for f in ('cls','phase','level')),'role join')
        idx=profilesByKey[r['slot'],r['cls'],r['level'],'default']
        then=earned(p['cases'][idx]['earned'])
        now=earned(r)|{d['id']+'/'+m for d in r['psi'] for m in d['supported']}
        # Keep discipline/focus as a pair. Never coalesce unrelated focus choices.
        offered=sorted({x['id'] for x in r['offers'] if x['id'] and x['control']})
        offeredPrices=defaultdict(set)
        for m in grant['matches']:
            if m.get('id') and m.get('cost') is not None:
                offeredPrices[m['id']].add(m['cost'])
        row=dict(**select(r,'slot cls level phase actions features psi rituals held'),
                 priorDefault=idx,controls=offered,additional=sorted(now-then),
                 notResampled=sorted(then-now),quoted={k:sorted(v) for k,v in offeredPrices.items()})
        samples.append(row)
        if then-now:
            missingFromSheet.append(i)
        for k in references(now):
            add(k,'profiles54',i)
    for key in claims['grants']:
        require(index_by_id[key].get('profiles54'),'absent sampled grant '+key)
    return dict(identities=index_by_id,profiles31=profiles,samples54=samples,changedDefaults=missingFromSheet,
        contexts=p['contexts'],reservations=[select(x,'slot id levels') for x in p['exclusions']],
        unsupportedInputs=['3.1 historical class input changed','3.1 historical Mystic writer changed'],
        legend={'earnedByField':'Original 3.1 field-by-field references to profiles31. Distinguish known, prepared, automatic, feature, ritual, action and power/mode. Neither a name nor a grant proves a legal target.',
        'profiles31':'0-based actor-level-variant references for actions, features and power modes, including display aliases. Verify the qualified power ID. Never infer a grant from an inactive flag.',
        'profiles54':'0-based actor-class-level-phase. Compare the default snapshot only, not the same save. A missing field is a review lead, never a demonstrated loss. No level 1 encounter or level 5 ally encounter is supplied by these 75 rows.',
        'controls':'Only offered controls on that specific snapshot. A reaction, trigger, rider or an alias need not have a matching button. No new execution credit.',
        'sourceGroup':'0-based index into sources.grants, preserving additional conditions. The same string may have more than one role.',
        'scope':'Use compound actor, class, variant, source, access, mode, cost, legal context and timing. No catalog entry or baseline hold grants or refuses play.'})


def dispositions(docs,info,terms,claims,creator,trip,repeated,lost):
    previous=docs['3.1/expected']
    effects=creator['effects']
    original=docs['3.2/comparison']['results']
    byId=info['identities']
    earlier={i['id'] for i in original if i['profiles']}
    current={k for k,v in byId.items() if v.get('profiles54')}
    sample=set(claims['grants'])
    slots=set(docs['3.1/expected']['slots'])
    def seats(key):
        return {info['samples54'][i]['slot'] for i in byId[key].get('profiles54',[])}
    controls=docs['5.3/code/example']['controls']
    require(controls['pendingRestore'] and controls['cancel'] and controls['exactResume'] and
            controls['staleConfirmRejected'] and controls['remoteCrossingRejected'],'negative controls')
    rejection=[
        {'source':'5.3/code/example#controls','reason':n,'observations':1}
        for n in ('staleConfirmRejected','remoteCrossingRejected')]
    for r in docs['5.4/code/recovery']['rows']:
        require(r['staleRefused'],'spent recovery replay')
        rejection.append({'source':'5.4/code/recovery#rows','reason':'stale-'+r['id'],'observations':1})
    require(docs['5.4/ui/hand']['staleRejected'],'stale subject')
    rejection.append({'source':'5.4/ui/hand','reason':'stale-mage-hand','observations':1})
    rejection.append({'source':'3.2/actions#house','reason':'over-psi-limit','observations':len(trip['historicalControlLevels'])})
    original_effects={r['id'] for r in original}
    result={
      'kind':'player-expectations','task':'1.2','version':1,'approval':False,
      'denominators':{
        'catalog31':len(original),'groupCounts':Counter(r['group'] for r in original),
        'profileReferences':sum(len(i['profiles']) for i in original),'referencedKeys':len(earlier),
        'fieldReferences':sum(len(v) for r in byId.values() for v in r.get('earnedByField',{}).values()),
        'profiles31':len(info['profiles31']),'classes':len(previous['classes']),
        'defaultProfiles54':len(info['samples54']),'sample54ByRoleAndPhase':Counter(
          i['slot']+'/'+i['phase'] for i in info['samples54']),
        'creatorAdditional':sorted(set(effects)-original_effects),'spells':len(terms['spells']),
        'conditionalGrants':len(terms['grants']),'grantRoutes':sum(r['routes'] for r in terms['grants']),
        'conditionDispositions':Counter(r['condition'] for r in terms['grants'] if r['condition']),
        'historicalModePrices':len(terms['prices']),'aboveCap':len(terms['aboveCap']),
        'spellSelector':sum(x['menu'] for x in terms['spells'].values()),
        'ritualSelector':sum(x['ritual'] for x in terms['spells'].values()),
        'catalogLimits':'Includes presentation, choices, conditional grants and historical price examples. No inferred active class, spell or feat.'},
      'audit54':dict(Counter(r['audit54'] for r in claims['grants'].values())),
      'duplicates':{
          'exactCatalogKeys':len(original)-len(original_effects),
          'exactQualifiedPrices':0,'exactActorSnapshots':0,
          'multipleRoles':sum(len(byId[r['id']]['roles'])>1 for r in original),
          'repeatedCommittedKeys':len(claims['repeatedPositiveSources']),
          'duplicateCreditsRemoved':sum(len(x)-1 for x in claims['repeatedPositiveSources'].values()),
          'selectorLiterals':repeated,
          'featRevisions':{k:[x['revision'] for x in previous['catalog']['feats'] if x['id']==k]
              for k,n in Counter(x['id'] for x in previous['catalog']['feats']).items() if n>1}},
      'omissions':{
          'historicalConfirmed':{'grant':'exp-mantle-of-pride/exp-exaltation','distinct':1,
             'roleModeDestinationCells':len(trip['historicalOmissions']),'laterProof':'See exaltation.json. No current parity claim.'},
          'candidateOnly':'color-spray','candidateOnlySelections':[k for k,d in creator['selections'] if d=='proposal-only'],
          'creatorUnwitnessedOwnerPairs':sum(len(r.get('unwitnessedClasses',[])) for r in effects.values()),
          'creatorUnwitnessedOwnerIDs':sum(bool(r.get('unwitnessedClasses')) for r in effects.values()),
          'openEffectForms':{k:r['gap'] for k,r in effects.items() if 'gap' in r}},
      'legitimateRefusals':{'examples':rejection,'observations':sum(x['observations'] for x in rejection),
          'scope':'Observed rejections in distinct fixtures. Inactivity and missing handlers are not legitimate refusals.'},
      'unverified':{
          'currentRuntime':'All records need current joined evidence. No gameplay authorized at this stage.',
          'catalogOutside112':len(original_effects-sample),
          'held':sorted(k for k,v in claims['grants'].items() if v['audit54']=='held'),
          'limited':sorted(k for k,v in claims['grants'].items() if v['audit54']=='limited-example'),
          'activationLink':lost,'summaryOnlyKeys':claims['summaryOnlyAfterActivationDrift'],
          'missingDirectActivationEvidence':len(claims['summaryOnlyAfterActivationDrift']),
          'sourcePinsAlreadyFailedIn31':len(previous['catalog']['pinsFailed']),
          'withoutBothSeatsIn54':sorted(k for k in sample if seats(k)!=slots),
          'defaultComparisonsWithMissingFields':len(info['changedDefaults']),
          'notSampledIn54ActionsOrFeatures':sorted(earlier-current),
          'additionalNote':'Earlier includes more levels, alternate builds, preparation, choices and storage fields. Do not classify the difference as loss. No claim that every skill is an action.'},
      'creator5':{
          'candidateSelections':Counter(d for _,d in creator['selections']),
          'candidateEffects':len(effects),'earlierScope':Counter(r['archive'] for r in effects.values()),
          'automaticInactive':creator['automaticInactive'],'matrixReportedRoutes':creator['matrixReportedRoutes'],
          'routesActuallyNamed':sum(len(r.get('routes',[])) for r in effects.values()),
          'check':'The table gives no per-row lineage for its complete heading total. Use only named references here.'},
      'binding':'All indices are zero-based. Read inventory, samples, creator, sources and exaltation together. Aggregates are independent denominators.'}
    require(len(result['omissions']['openEffectForms'])==22 and
            result['creator5']['candidateSelections']=={'reconstruction':463,'spell-hold':47,
            'terrain-hold':8,'proposal-only':3},'creator dispositions')
    return result


def emit(data):
    return (json.dumps(data,ensure_ascii=False,sort_keys=True,separators=(',',':'))+'\n').encode()


def build(cfg):
    pub,docs,pins,read,lost=read_inputs(cfg)
    spell,rites,inactive,repeated=static_declarations(pub)
    book,terms=catalog(pub,docs,spell,rites)
    creatorRows=creator(pub,spell,rites)
    features=parse((HERE/'expectations_features.json').read_bytes())
    claims=commitments(docs,features,inactive)
    info=compare(docs,terms,claims,creatorRows)
    trip=reconcile(cfg,book,docs['3.1/expected'],docs['3.2/actions'],docs['5.4/ui/earned']['rows'],
                   docs['5.4/ui/grants'],docs['5.3/ui/example'],docs['5.4/journey-current/comparison'],read)
    summary=dispositions(docs,info,terms,claims,creatorRows,trip,repeated,lost)
    require(len(info['profiles31'])==cfg['originalCases'] and len(creatorRows['selections'])==cfg['originalSelections']
            and summary['denominators']['catalog31']==cfg['originalCatalog'],'changed evidence scope')
    products={'inventory':info,'samples':claims,'creator':creatorRows,'sources':terms,
              'exaltation':trip,'summary':summary}
    pretty=lambda obj:(json.dumps(obj,indent=2,sort_keys=True,ensure_ascii=False)+'\n').encode()
    outputs={name+'.json':(pretty if name in ('summary','exaltation') else emit)(v) for name,v in products.items()}
    sources=[HERE/'expectations.py', HERE/'expectations_trip.py', HERE/'expectations_features.json', OUT/'inputs.json']
    outputs['pins.json']=pretty(dict(version=1,task='1.2',inert=pins,
        inputs={str(f.relative_to(ROOT)):SHA(f.read_bytes()) for f in sources},
        outputs={f:SHA(b) for f,b in outputs.items()}))
    return outputs,summary


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    mode=parser.add_mutually_exclusive_group(required=True)
    mode.add_argument('--write',action='store_true',help='emit analysis only after successful checks')
    mode.add_argument('--check',action='store_true',help='read-only replay of pinned evidence comparisons')
    args=parser.parse_args()
    cfg=parse((OUT/'inputs.json').read_bytes())
    outputs,summary=build(cfg)
    for name,b in outputs.items():
        f=OUT/name
        require(f.resolve()==f and not f.is_symlink(),'invalid output')
        if args.write:
            f.write_bytes(b)
        else:
            require(f.read_bytes()==b,'stale output '+name)
    print('1.2 static evidence only',summary['audit54'],'3 journey traces,',
          len(outputs),'artifacts',SHA(outputs['pins.json']))


if __name__=='__main__':
    main()
