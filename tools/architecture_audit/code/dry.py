"""Propose deletion ranges against the immutable baseline. Never apply to checkout or runnable trees."""
from index import p,out
import json,collections,zlib,os,stat,re,tempfile,subprocess
from pathlib import Path
dst=p.base/'4.1'
src=p.base/'1.5/recovery.json'
doc=json.loads(src.read_text())
blob=(p.base/'recovery/baseline.bin').read_bytes()
assert doc['verified'] and p.sha(blob)==doc['seal']
backups={r['path']:r for r in doc['items']}
entries={r['path']:r for r in p.read(p.entries) if r['path'] in backups}
spec={}
def add(group,path,defs='',lines=(),tokens=(),keep=''):
    assert path not in spec
    spec[path]=(group,defs,lines,tokens,keep)
# Preserve passive compatibility, old storage formats, authored facts and registration-independent checks.
for path in ['game/content-packs/play.js','campaign/content-packs/play-session.cjs','campaign/content-packs/play-map.cjs']:
    add('field',path,'*')
add('field','campaign/content-packs/field.cjs',lines=[(22,24),(26,42),(45,54)],tokens=[(25,',host(actor){'),(43,' }'),(55,',open')],keep='Permit validation, revision, rules digest. No alternate host.')
add('field','campaign/content-packs/host.cjs','project request',[(55,73),(151,153)],tokens=[(74,'seat,')],keep='Retain storage identity, ownership and pinned session checks. Host cannot open a play.')
add('field','campaign/content-packs/play.cjs','profile preview start',tokens=[(6,"const {join}=require('./play-session.cjs');"),(62,',preview,start')],keep='Definition checks, library and grant data. Review combat handlers before reuse.')
add('field','campaign/content-packs/transfer.cjs','authorize',tokens=[(156,',authorize')],keep='Browse, transfer, checks, legacy permit reader and receipt history.')
add('field','campaign/content-packs/publish.cjs',lines=[(24,27)],tokens=[(36,'authorize PERMIT, ')],keep='Data publication and rollback CLI.')
add('field','game/content-packs/panel.js',lines=[(85,87)],tokens=[(76,' and play'),(113,' Reconnect it to resume play.')],keep='Data browsing, install, verification, rollback and saved references.')
add('field','game/zero-link44.js',lines=[(109,109)],tokens=[(13,',contentPlay=false'),(96,',contentPlay:1'),(124,"q?.op==='content-play'&&!contentPlay||"),(124,"'content-play',"),(204,'get contentPlay(){return contentPlay&&linked()},')],keep='All remaining transport, account, backup and sync controls.')
add('field','campaign/session-zero44.cjs',lines=[(87,87),(160,160)],tokens=[(51,',fields=null'),(134,"||fields&&q.op==='content-play'"),(135,"q.op==='content-play'?fields:"),(178,',fields'),(185,'fields.close();')],keep='Preserve service identity, other protocols and transfer. Review positional test callers.')
add('field','campaign/mapmaking/v2/release/manage.cjs',tokens=[(82,",'game/content-packs/play.js','game/content-packs/play.css'"),(89,",'content-packs/host','content-packs/field','content-packs/play'"),(90,"'content-packs/play-map','content-packs/play-session',"),(102,"'content-packs/field','content-packs/host',")],keep='No activation. Retain staged deployment protections.')
add('desktop','tools/campaign64/play.js','*')
add('desktop','tools/campaign64/serve.cjs','*',keep='Keep compiler and original pack files separate.')
add('desktop','campaign/runtime64/index.cjs','routes locate menu commit',[(122,130)],tokens=[(118,',commit')],keep='Preserve pack/seed, history format, objective facts, compatibility and checksum requirements. Replay now blocked.')
add('desktop','campaign/runtime64/battle.cjs','start choices advance',[(33,34)],keep='Preserve explicit foe profile, feedback and imports for migration review.')
add('dispatch','game/build.cjs',lines=[(12,17),(58,61)],tokens=[(47,",'content-packs/play'"),(53,",'content-packs/play'")],keep='Keep shared renderer, declarations and editor. Bundle intentionally loses catalog and dependent scripts, block delivery.')
add('dispatch','game/session-ui.js','escaped depart',[(133,136),(853,854),(862,862),(884,884),(1127,1131),(1163,1168),(1191,1191)],[(868,'leveling?'),(869,"note('Finish the party’s level-ups to continue into the Village of Barovia.'):"),(1169,'         }')],keep='Keep actual House ending and other prompts. Disconnected installed content remains browsable.')
add('dispatch','game/campaign-catalog.js','select depart act',[(48,49)],keep='Title, stable keys, bookmark and mirror lookup. Catalog input remains content.')
add('dispatch','game/expedition65/client.js','menu sheet review levels open act',[(136,138),(148,149),(180,180)],keep='Do not expose writer. Keep mirror, readback, stale guards and linked source consistency. Review orphaned setup.')
add('threshold','campaign/offline/runtime/entry.cjs',lines=[(286,286)],tokens=[(288,',departure')],keep='Preserve pending, conflict, fresh source checks. No crossing until canonical reader.')
add('threshold','campaign/offline/worker.js',lines=[(327,327)],tokens=[(319,"||op==='departure'")],keep='Keep resume, journal, pending operations.')
add('threshold','campaign/offline/runtime/bundle.cjs',tokens=[(11,"'departure75',"),(203,"'campaign/offline/departure75.cjs',")],keep='Other worker modules and pins.')
add('threshold','game/house-offline.js','departure',tokens=[(454,',departure')],keep='Retain local gameplay and conflict recovery.')
add('threshold','campaign/offline/departure75.cjs',lines=[(20,29),(30,51)],tokens=[(52,'departure,')],keep='Preserve traveler field list, profile and archived spent state projection specification. Never relax conflict/actor checks independently.')
add('threshold','game/party73-house.js','project',[(143,143)],keep='Preserve inventory, wounds, effects, resources and member import library for analysis, no playable import.')
add('mine','game/expedition65/world.js','clock routes approach march arrive touch flame deploy engage checkVictory cross shortRest spendDie menu start commit act',[(481,484),(486,486)],keep='Preserve underlying data.js, license, measure puzzle, props, inventory and text, v1 format, revision and save checks. Embedded content in removed choices must be extracted before any destructive decision.')
add('standard','game/pack-adventure66.js','routes arrive start fromHouse partyMenu choices fight commit',[(281,291),(293,293)],keep='Preserve layout integrity, versions, pack parsing, validation, saved fields. Save replay and compiled pack admission blocked.')
add('standard','game/gameplay67-engine.js','offer settle',keep='Retain source-level predicates, authored consequences and lawful costs for review.')
add('standard','game/world72.js','perform apply submitRoute',keep='Preserve shared HUD, RoomView, camera, actor models, scenery and presentation. No new world owner.')
add('expedition','game/expedition65/combat.js',lines=[(4,1026)],keep='Keep credits, source tables and licensed campaign data separately. Pin and review unique monster, event and status behavior before removal.')
add('expedition','game/party73.js','profiles advance gear recover',[(159,159)],keep='Keep data projection and description fields, separate save contracts, inventory and earned history.')
add('expedition','game/party73-cards.js',lines=[(15,140)],keep='Preserve deck validation, view and shared original Tarocchi engine.')
add('expedition','game/party73-pugilist.js',lines=[(18,213)],keep='Preserve public sheet assumptions, independent Pugilist engine, grant data and saved state.')
legacy={
 'area-play':'create request options step applyEntry','area-store':'startBoard advanceBoard','area-ui':'launch board choose act',
 'world':'create advance routes choices encounter execute apply actions','wolf-duel':'play walk actions handle','bell-quest':'create choices sceneChoices settle encounterStep step',
 'bell-ui':'send boot resume start saveBattle enter handle','trials':'start step','trials-ui':'resume open commit','main':'act',
 'square':'transition startCombat advance resolve walk apply execute applyTracked create','square-ui':'send commit activate',
 'explore':'advance enterBoard apply act sync','explore-ui':'send','party':'act sync'}
for f,names in legacy.items():add('legacy','game/'+f+'.js',names,[(298,345)] if f=='area-store' else [(541,542)] if f=='square' else (),keep='Retain data, area references, upgrade/validation and reader contracts, looks, visuals, test evidence. Old restores depending on removed functions will not replay.')
add('legacy','campaign/expedition.cjs','create travel scout engage tactic apply request step',[(213,220)],keep='Keep compiler and data, digest checks and history format.')
add('legacy','campaign/expedition-demo.cjs','*',keep='Retain campaign example records and clock data.')
add('legacy','campaign/player37-play.cjs','advance demo play',[(1,1),(11,14),(24,25),(182,200)],keep='Preserve envelope, receipts, storage and verification, block obsolete restore.')
add('legacy','campaign/player37.cjs','start roll reserve award choices outcome settle resolve rests rest send',[(282,286)],[(325,'start,send,')],keep='Preserve authored campaign, definition data, character templates, checkpoint and portable format. Block replay until independently migrated.')
add('dispatch','game/creator-ui.js',tokens=[(1055,'expedition||'),(1056,"expedition?button(ui.expeditionAction+'-start','Review level '+(ui.expeditionLevel||5)+' party','ar-main'):"),(1061,"expedition?hint('Review both adventurers and their expedition abilities before you enter.'):")],keep='Remove launch override only. Keep creation, optional rules, capacity checks, drafts and reader.')
# V3 leaves the complete historical validation and replay expressions intact.
import sys
revision='v4' if '--strict' in sys.argv else 'v3' if '--recovery' in sys.argv else 'v2'
if revision=='v3':
    for f in ('field.cjs','play-session.cjs','play-map.cjs','play.cjs'):
        del spec['campaign/content-packs/'+f]
    spec.pop('campaign/content-packs/host.cjs')
    add('field','campaign/content-packs/host.cjs',lines=[(83,84),(94,102),(126,129),(132,133),(136,139),(142,148)],tokens=[
        (12,"options:['set'],new:['play','set','draft'],"),(12,",choose:['play','stamp','choice','operation']"),
        (140,'fresh?writer.start():')],keep='Only resume admitted by exact request keys. Keep intact replay ownership, permit, configuration, legacy validators, projected evidence and checks. No create, submit, commit or new encounter.')
if revision=='v4':
    g,d,ls,ts,k=spec['campaign/content-packs/play.cjs']
    spec['campaign/content-packs/play.cjs']=(g,d,[(25,28)],ts,k+' Remove field spell callbacks.')
    spec.pop('campaign/content-packs/host.cjs')
    add('field','campaign/content-packs/host.cjs','project context request',lines=[(12,12),(43,43)],keep='No request resolver remains. handle fails closed through existing catch. Explicit 4.4 owner recovery break. No activation.')
    spec.pop('campaign/content-packs/field.cjs')
    add('field','campaign/content-packs/field.cjs',lines=[(22,24),(26,42)],tokens=[(25,',host(actor){'),(43,' }')],keep='Permit validator, revision, digest and mandatory backup dependency. No gameplay.')
if revision in ('v3','v4'):
    for path,omit in {'campaign/player37-play.cjs':24,'campaign/player37.cjs':282,'campaign/expedition.cjs':213,'game/pack-adventure66.js':281,'game/expedition65/world.js':481,'campaign/runtime64/index.cjs':122}.items():
        g,d,ls,ts,k=spec[path];assert any(a==omit for a,b in ls)
        spec[path]=(g,d,[(a,b) for a,b in ls if a!=omit],ts,k+' Original replay validation and return stay. Missing gameplay dependencies are explicit 4.4 breaks.')
    path='game/expedition65/client.js'
    g,d,ls,ts,k=spec[path]
    spec[path]=(g,d+' commit',[(5,5),(55,58),(62,62),(136,138),(147,149),(180,180)],[(182,',profiles')],k+' Preserve saved branch checks without writes or launch.')
symbols=collections.defaultdict(list)
for s in p.read(out/'symbols.jsonl'):
    if s['path'] in spec and s['kind']=='FunctionDeclaration':symbols[s['path'],s['name']].append(s)
aliases=collections.defaultdict(list)
for a in p.read(out/'aliases.jsonl'):
    if any(a['path'].endswith('/'+path) for path in spec):aliases[a['path']].append(a)
imports=collections.defaultdict(set)
for r in p.read(out/'imports.jsonl'):
    for f in r['candidates']:
        if f in spec:imports[f].add(r['path'])
report=[];fail=[];checks=[]
def proposal(path):
    group,defs,lines,tokens,keep=spec[path]
    m=entries[path];b=backups[path]
    assert m['kind']=='file' and m['nlink']==1 and m['root']=='checkout' and not path.startswith('private/') and '..' not in Path(path).parts
    data=p.content(m);assert p.sha(data)==b['sha256'] and b['id']==m['id']
    assert zlib.decompress(blob[b['offset']:b['offset']+b['length']])==data
    text=data.decode();raw=text.splitlines(keepends=True);spans=[]
    def mark(i,j,label):
        a=len(text[:i].encode());end=len(text[:j].encode())
        assert 0<=a<end<=len(data)
        spans.append(dict(start=a,end=end,unit='byte',line=text.count('\n',0,i)+1,endLine=text.count('\n',0,j-1)+1,sha256=p.sha(data[a:end]),symbol=label))
    if defs=='*':mark(0,len(text),'whole file')
    else:
        for name in defs.split():
            rows=symbols[path,name];assert len(rows)==1,(name,len(rows))
            x=rows[0]
            def pos(n):return len(text.encode('utf-16-le')[:n*2].decode('utf-16-le'))
            i,j=pos(x['start']),pos(x['end'])
            assert p.sha(text[i:j].encode())[:24]==x['exact']
            mark(i,j,name)
        for a,z in lines:
            assert 1<=a<=z<=len(raw)
            mark(len(''.join(raw[:a-1])),len(''.join(raw[:z])),f'L{a}-{z}')
        for line,t in tokens:
            assert raw[line-1].count(t)==1,(line,t)
            i=len(''.join(raw[:line-1]))+raw[line-1].index(t);mark(i,i+len(t),f'L{line} fragment')
    after=data
    prev=len(data)
    for s in sorted(spans,key=lambda s:-s['start']):
        assert s['end']<=prev,s
        prev=s['start'];after=after[:prev]+after[s['end']:]
    if after: checks.append([path,after.decode()])
    related=[a for f,rows in aliases.items() if f.endswith('/'+path) for a in rows]
    return dict(path=path,id=m['id'],dev=m['dev'],ino=m['ino'],mode=b['mode'],before=b['sha256'],after=p.sha(after) if after else None,
        group=group,kind='whole' if defs=='*' else 'partial',ranges=spans,backup=b,preserve=keep,callers=sorted(imports[path]),
        aliases=[a['id'] for a in related if a['sha256']==b['sha256']],variants=[a['id'] for a in related if a['sha256']!=b['sha256']],
        rule=[3,7,8,13,17,32],approval=False,expected='Entry, restore, editor or generated output depending on this owner must be considered broken until independently rebuilt and verified.')
for path in spec:
    try:report.append(proposal(path))
    except Exception as exc:fail.append([path,str(exc)])
syntax=json.loads(subprocess.check_output(['node','--expose-internals','-e',"""const a=require('internal/deps/acorn/acorn/dist/acorn'),v=JSON.parse(require('fs').readFileSync(0,'utf8'));let bad=[];for(const [path,s] of v)try{a.parse(s,{ecmaVersion:'latest',allowReturnOutsideFunction:true,allowHashBang:true})}catch(e){bad.push([path,e.loc])}console.log(JSON.stringify(bad))"""],input=json.dumps(checks).encode()))
print('proposals',len(report),'missing',fail,'syntax',syntax)
if not fail and not syntax:
    result=dst/f'gameplay-{revision}.jsonl'
    result.write_text(''.join(map(p.row,report)))
    p.save(dst/f'gameplay-{revision}-proof.json',dict(recovery=doc['seal'],sha256=p.sha(result.read_bytes()),count=len(report),ranges=sum(len(r['ranges']) for r in report),freshRead=True,restore='verified from sealed bytes',syntaxOnly=len(checks),applied=False,review=False,
      blockedDependencies=['campaign/content-packs/owner-backup.cjs:36,84-86 retains mandatory legacy replay check, V4 host resolver absent, recovery must fail closed.','campaign/catalog66/index.cjs:48 retains pre-signing constraints, broken without pack owner.','campaign/forge63/compile.cjs:149 and campaign/playtesting70/model.cjs:4 retain independent verification dependencies.','game/house-members.js:2 AreaPlay adapter is distinct from game/area-play.js. Retain House adapter.'],notes=['Deletion-only in isolated memory. Preserve credentials, user data, live service, installed binaries, exact replay contracts and all data sources.','Review content embedded in behavior and archived aliases before destructive approval. All remaining dependent functions including replay must fail closed. No operational use of this preview.','Dispositions and branch completeness pending independent review. The verification covers exact spans and grammar, never viable behavior.']))
