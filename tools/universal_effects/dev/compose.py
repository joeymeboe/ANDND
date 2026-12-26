"""Separate #74 Android development candidate. Assemble, never execute, at proposal."""
from pathlib import Path
from hashlib import sha256
import json, re, runpy, sys

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
R1 = ROOT/'evidence/production/universal-effects/r1'
PROOF = R1.parent/'dev74'
OUT = ROOT/'private/universal-effects-dev74'
SOURCES = {}
PARTS = {}
PRODUCT = {}
OWNER = json.loads((R1/'1.4/owners.json').read_text())['source']
RETIRED = runpy.run_path(str(HERE.parent/'retired.py'))['inventory']()
REVIEW = 'separate offline #74 development only'
def need(test, why):
    if not test:
        raise ValueError(why)
def digest(raw):
    return sha256(raw).hexdigest()
def encode(value):
    return json.dumps(value, separators=(',',':'), sort_keys=True, allow_nan=False)
def take(path, job, pin=None):
    path = ROOT/path
    key = str(path.relative_to(ROOT))
    need(path.resolve(strict=True)==path and path.is_file(), 'unsafe input '+key)
    need(key not in RETIRED.removed and (key not in OWNER or OWNER[key]['action']=='isolate'), 'excluded owner '+key)
    raw = path.read_bytes()
    h = digest(raw)
    need(not RETIRED.review({key:h}) and (pin is None or h==pin), 'identity '+key)
    if key in OWNER:
        need(h==OWNER[key]['sha256'], 'unreviewed current source '+key)
    SOURCES[key]={'sha256':h,'purpose':job}
    return raw
def src(path, job='current character creation'):
    return take(path,job).decode()
def emit(name, parts):
    output=bytearray()
    ranges=[]
    for origin,text in parts:
        raw=text.encode() if isinstance(text,str) else text
        ranges.append([origin,len(output),len(raw),digest(raw)])
        output.extend(raw)
    need(name not in PRODUCT and digest(output) not in RETIRED.excluded, 'duplicate or retired product')
    PRODUCT[name]=bytes(output)
    PARTS[name]=dict(sha256=digest(output),size=len(output),ranges=ranges)
def creator():
    dm=src('game/dm-rules.js','2014 ability and proficiency primitives')
    yield 'DMRules.mod and proficiency',('const DMRules=(()=>{\n'+dm[dm.index('  const valid='):dm.index('  function field(')]+
        '\n'.join(line for line in dm.splitlines() if line.startswith(('  const mod=','  const proficiency=')))+
        '\nreturn Object.freeze({mod,proficiency})})();\n')
    names=('spell-data player-content characters creator-origins tarocchi-deck44 pugilist44 mastermind44 '
           'expanded-classes44 advancement44 creator-classes creator-gear carry-weight racial-feat10 '
           'mystic-orders10 mystic10 creator-rules creator-martial43 creator-caster43 creator-spells43 '
           'creator-growth43 house-choices43').split()
    parts=[('local document primitives',src('game/area.js','current canonical JSON and synchronous SHA-256').split(' /* outside-client */')[0]+
            '\nreturn {valid,keys,id,plain,integer,canonical,hash,freeze,copy,parse,size};})();\n')]
    for name in names:
        path='game/'+name+'.js'
        body=src(path)
        if name=='creator-gear':
            # Keep the accepted creator's choice and hand model, replacing its
            # three local price-free calculations at the single profile boundary.
            slots=[
                ("(fightingStyle==='defense'?1:0)",
                 "(Catalog74.equipment(fightingStyle,!!protection)['defense.armor']??0)"),
                ("const bonus=mod(ability)+(proficient?2:0)+(ranged&&fightingStyle==='archery'?2:0);",
                 "const adjustments=Catalog74.equipment(fightingStyle,!!protection,ranged,!bare&&!ranged,!bothHands);\n"
                 "      const bonus=mod(ability)+(proficient?2:0)+(adjustments['attack.bonus']??0);"),
                ("const dueling=!bare&&!ranged&&!bothHands&&fightingStyle==='dueling';\n"
                 "      const damage=mod(ability)+(dueling?2:0)+",
                 "const dueling=!!adjustments['damage.bonus'];\n"
                 "      const damage=mod(ability)+(adjustments['damage.bonus']??0)+")]
            for old,new in slots:
                need(body.count(old)==1,'unmapped profile contributor')
                body=body.replace(old,new)
            need('fightingStyle===' not in body,'shadow style')
        if name=='creator-rules':
            old='{...held,damage:held.damage-2,dueling:false}'
            need(body.count(old)==1,'changed hand owner')
            body=body.replace(old,'Catalog74.pairedWeapon(p,held)')
        if name=='mystic10':
            # Only current creator logic. Exclude earlier roster and ward interpreters.
            body=body[:body.index('  function validWard(')]+'  const description=id=>data.labels[id];\n'+body[body.index('  const names=p=>'):]
            body=body.replace('strengthOfMind,validWard,names','strengthOfMind,names').replace('description,boardProfile,titles','description,titles')
            grant="same(head,{level:step.level,cause:'fixture',actor:a.id})||"
            need(body.count(grant)==1,'changed advancement boundary')
            body=body.replace(grant,'')
            need('validWard' not in body and 'boardProfile' not in body,'unsafe creator selection')
        need(not re.search(r'\b(?:require|eval|import|Function)\s*\(',body),'external creator dependency '+path)
        parts.append((path,body+'\n;\n'))
    yield from parts
def engine():
    # Reapply the suite's pinned static closure before assembling. No runner, tests,
    # synthetic vocabularies or historical clients are part of the product.
    folder=R1/'suites/reopen'
    ok=json.loads(take(folder/'acceptance.json','accepted closure',
                       'dd5e1d6ef6012bd89232f2845d88c8f5b7063ec11beaf78b4438c99a7d63d7c3'))
    # Use the registered independent top-level decision as well as every parent.
    need(ok['reviewer']=='chat4' and ok['accepted'] is True,'reopen review')
    take(folder/'checked.json','verified reopen',ok['checked'])
    suite=runpy.run_path(str(HERE.parent/'suite.py'))
    plan,pin,programs,imports,specs,config=suite['build']('reopen',True)
    need(pin==ok['review'] and digest(plan)==ok['proposal'],'stale closure')
    nodes={}
    def include(k):
        if k in nodes:return
        for child in imports[k]+specs.get(k,[]):include(child)
        files=[p for directory in ('universal-effects','effect-operations','effect-steps')
               for p in (ROOT/'campaign'/directory).rglob(k+'.cjs') if p.read_bytes()==programs[k]]
        need(len(files)==1,'unclear origin '+k)
        nodes[k]=str(files[0].relative_to(ROOT))
    folder=R1/'suites/encounter'
    approved=json.loads(take(folder/'acceptance.json','approved encounter boundary',
            'f604bb6183bd755f6e0dfbd0e9d40b39cc3184d034931c9aca8c558b5b5cc0b8'))
    info=json.loads(take(folder/'proposal.json','encounter origin',approved['proposal']))
    need(approved['reviewer']=='chat4' and approved['accepted'] and not info['manifest']['files']['bridge.cjs']['imports'],'encounter')
    programs['bridge']=take('campaign/effect-steps/encounter/bridge.cjs','encounter projection',
        info['manifest']['files']['bridge.cjs']['sha256'])
    imports['bridge']=[]
    specs['bridge']=['inputs']
    api=['controls','journal','finishchoice','prefix','records','inputs','bridge','checks','values',
         'compiler','rules','lifecycle','measure']
    for k in api:include(k)
    yield 'closed operation table', "const Core74=(()=>{'use strict';const table=new Map(),hash=Area.hash;\n"
    for k,path in nodes.items():
        yield 'local module scope', '{const f=((module,require)=>{\n'
        yield path, take(path,'approved #74 operation '+k,digest(programs[k]))
        yield 'reviewed dependency edges','\nreturn module.exports})({},id=>table.get(id.slice(2,-4)));\n'
        if k in specs:
            yield 'sealed host '+k,'const h=Object.freeze({digestText:hash,...Object.fromEntries('+encode(specs[k])+'.map(key=>[key,table.get(key)]))});table.set('+encode(k)+',(r,i)=>f(r,i,h));}\n'
        else:
            yield 'operation '+k,'table.set('+encode(k)+',f);}\n'
    yield 'public session API','return Object.freeze(Object.fromEntries('+encode(api)+'.map(k=>[k,table.get(k)])));})();\n'
    d,r=[json.loads(take(R1/('5.5/'+x+'.json'),'accepted authoring facts')) for x in ('definition','registration')]
    need(digest(encode(d).encode())==r['terms'],'unmatched terms')
    path=HERE/'packs/instants.py'
    take(path,'static talent compiler')
    def read(key,purpose,pin=None):
        return json.loads(take((R1 if pin else HERE)/key,purpose,pin))
    instants=runpy.run_path(str(path))['compile_rows'](read,need)
    terms=dict(definition=d,registry=[r],instants=instants,contract=config['contract'],policies=dict(v=1,id='rules.srd-five-one',
        policies=[dict(id='change.protect',form='exclusive',choices=['pending','keep','replace']),
                  dict(id='roll.save',form='threshold',conflict='cancel',high='compare',low='compare',
                       max=20,min=1,opposed=False,tie='pass'),
                  dict(id='roll.attack',form='threshold',conflict='cancel',high='critical',low='fail',
                       max=20,min=1,opposed=False,tie='pass')]),
        content='0e76db15537d6b016ed69d1f6c62aa957782e179e62079287c4b3e09ce648cb3',
        generation=digest(encode([digest(plan),approved['proposal'],'dev74.journal.1']).encode()))
    yield 'definition and reviewed record schema','const Terms74='+encode(terms)+';\n'
    folder=PROOF/'enroll2'
    approval=json.loads(take(folder/'acceptance.json','reviewed catalog'))
    need(approval['reviewer']=='chat4' and approval['accepted'] and not approval['gaps'] and
         approval['catalog']=='3c0d6d77d90076893c74c2fb98c3a96f06c60204fe76bc1713da49c6148f3965','unreviewed definitions')
    cohort=json.loads(take(folder/'catalog.json','approved data entries',approval['catalog']))
    yield 'bound data only','\nconst Sources74='+encode(cohort)+';\n'
    yield 'current selection issuer',src(HERE/'grant.js','current selection issuer')
    yield 'contribution ledger host',take(HERE/'packs/contributions.js','approved contribution host',
                                       '82ca9323ffeeacd88abdb2ae31d443ab3e3fa8f45b65db23495500f0cd85e548')
    yield 'active focus projection',src(HERE/'focus.js','current choices and damage facts')
    yield 'current owners',src(HERE/'catalog.js','equipment and story owners')
    yield 'earned save actions',src(HERE/'instants.js','active talent and target offers')
def build(phase):
    take(HERE/'compose.py','deterministic manifest and assembly')
    take(R1/'1.4/owners.json','current ownership','f6c4bd19e2f8da61b94d0df131a005bcfef94db11a28215d5bbff7825cfdface')
    take(PROOF/'boundary.json','Chat 4 separation decision')
    take(HERE/'verify.py','reviewed evidence preflight')
    emit('creator.js',creator())
    emit('effects.js',engine())
    emit('check.cjs', [('strict',"'use strict';\n"),('creator.js',PRODUCT['creator.js']),('effects.js',PRODUCT['effects.js']),
                        ('assertions',src(HERE/'check.js','disposable creator and owner comparison'))])
    if phase!='creator':
        import_scene=runpy.run_path(str(HERE/'scene.py'))
        import_scene['assemble'](globals(),phase)
    return dict(author='chat1',scope=REVIEW,phase=phase,inputs=SOURCES,outputs=PARTS,
                excluded=sorted(k for k,v in OWNER.items() if v['action']=='replace'))
def proposal(name,phase):
    body=(json.dumps(build(phase),indent=2,sort_keys=True)+'\n').encode()
    import subprocess
    for path,raw in PRODUCT.items():
        if path.endswith(('.js','.cjs')):
            subprocess.run(['/usr/bin/node','--check','-'],input=raw,cwd='/',env={},check=True)
    dst=PROOF/name
    dst.mkdir(exist_ok=True)
    with (dst/'proposal.json').open('xb') as f:f.write(body)
    for path,raw in PRODUCT.items():
        out=OUT/name/path
        out.parent.mkdir(exist_ok=True,parents=True)
        with out.open('xb') as f:f.write(raw)
    print(name,digest(body),len(SOURCES),'sources',len(PRODUCT),'outputs')
if __name__=='__main__':
    name,phase=sys.argv[1:]
    need(re.fullmatch(r'[a-z]+[0-9]+',name),'proposal identity')
    proposal(name,phase)
