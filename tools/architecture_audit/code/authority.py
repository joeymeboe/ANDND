"""Produce review candidates only. No deletion or authority to change code."""
from index import p,out
from collections import defaultdict,Counter
from pathlib import Path
import re
dst=p.base/'2.4'
alias=defaultdict(list);units={};symbols=defaultdict(list)
for r in p.read(out/'aliases.jsonl'):
    alias[r['unit']].append(r);units[r['path']]=r['unit']
paths={r['path']:r for r in p.read(p.entries) if r['path'] in units}
for r in p.read(out/'symbols.jsonl'):
    if r['path'].startswith(('game/','campaign/','tools/campaign64/','android/')) and r['kind'] in ('FunctionDeclaration','FunctionExpression','ArrowFunctionExpression','binding','method-header'):
        symbols[r['path'],r['name']].append(r)
def refs(file,names):
    sel=[]
    for name in names.split():
        rows=symbols[file,name]
        if not rows:raise ValueError((file,name))
        for s in rows:
            if s['kind']=='binding' and len(rows)>1:continue
            sel.append({k:s[k] for k in ('name','id','start','end','line','endLine','exact','shape')})
    return sel
def owner(file,names):return dict(path=file,unit=units[file],symbols=refs(file,names))
house='campaign/dm-house43.cjs'
client='game/expedition65/client.js'
combat='game/expedition65/combat.js'
mine='game/expedition65/world.js'
standard='game/pack-adventure66.js'
party='game/party73.js'
session='game/session-ui.js'
catalog='game/campaign-catalog.js'
board='game/world72.js'
host='campaign/content-packs/host.cjs'
local='campaign/runtime64/index.cjs'
field='campaign/content-packs/play-session.cjs'
branches={}
def route(name,modes,owners,issue):
    branches[name]=dict(modes=modes,trace={k:[owner(f,n) for f,n in v] for k,v in owners.items()},issue=issue)
shared={'entry':[(catalog,'select act'),(client,'act open')],'input':[(board,'perform submitRoute apply')],'renderer':[(board,'project display'),('game/room-orbit.js','create draw')],
'character':[(party,'profiles sheetFrom advance'),(client,'review sheet')],'combat':[(combat,'begin choices move damage act')],'inventory':[(party,'gear inventory recover')],
'save':[(client,'commit read')],'sync':[('game/party73-sync.js','observe upload'),('campaign/party73-sync.cjs','handle')]}
route('mine-2014',['creator','ready party','resume','previous mirror'],dict(shared,world=[(mine,'routes march arrive cross menu inventory shortRest start commit act view save restore')]),'Owns path, encounter, rewards, doors and rests. Shares combat with standard only.')
route('standard-2014',['creator','ready party','imported v1','v2','House departure','resume','previous mirror'],dict(shared,
    world=[(standard,'routes arrive start fromHouse partyMenu choices fight commit view save restore'),('game/gameplay67-engine.js','offer settle')],
    transfer=[(session,'escaped depart'),('game/house-offline.js','departure'),('campaign/offline/departure75.cjs','departure'),('game/party73-house.js','member project'),(client,'depart')]),'Projection requires final ending. Fresh command log and world. Retained source is not a writable two-way connection.')
route('house',['new','resume','offline worker','desktop','pending','replay'],{
'input':[(session,'act request resume'),('campaign/offline/worker.js','dispatch command')],'world':[(house,'start options choose perform view walkGraph scene'),('campaign/dm-house-incidents43.cjs','allows arrive complete')],
'combat':[('campaign/dm-house-battle43.cjs','options attack advance'),('game/tactics.js','actions perform run')],
'character_inventory':[(house,'member memberLoad carried psiState'),('game/creator-growth43.js','apply')],
'renderer':[('game/room-orbit.js','create draw')],'save_sync':[('campaign/offline/sync/phone.cjs','load save commit sync'),('campaign/offline/sync/engine.cjs','apply'),('campaign/session-desktop40.cjs','reader openCampaigns'),(house,'restore')]},
'Separate House options and resolution. Grouped and spatial combat both require parity review. Death House is a baseline, not automatic approval.')
route('open-field.1',['permit','new','resume','choose'],{
'input_renderer':[('game/content-packs/play.js','begin edit board turn send')],'sync':[('game/zero-link44.js','content'),('campaign/session-zero44.cjs','serve')],
'world_character':[('campaign/content-packs/field.cjs','configure'),('campaign/content-packs/play.cjs','profile start'),('campaign/content-packs/play-map.cjs','inspect offer')],
'combat_save':[(host,'project request'),(field,'transitions menu execute view')]},'Desktop per turn, separate grid, martial and wizard assumptions. Preserve transfer, checks, history.')
route('LocalAdventure',['desktop server','resume','grid fallback'],{'input_renderer':[('tools/campaign64/play.js','draw paint send')],'sync':[('tools/campaign64/serve.cjs','client serve commit')],'world_save':[(local,'routes open menu commit save restore')],'character_combat':[('campaign/runtime64/battle.cjs','start choices advance')]},'Five level-one martial classes and seven-command list. Separate tester server injects into client.')
route('older players',['legacy','demo','test','generated HTML'],{'area':[('game/area-ui.js','launch board choose act'),('game/area-play.js','options execute step reconstruct'),('game/area-store.js','startBoard advanceBoard decode restore')],'street':[('game/main.js','load act'),('game/bell-quest.js','choices step'),('game/wolf-duel.js','walk actions play')],'trials':[('game/trials.js','start restore')],'world':[('game/world.js','execute restore apply actions')],'expedition':[('campaign/expedition-demo.cjs','journey send'),('campaign/expedition.cjs','travel scout engage tactic apply step load')]},'Alternate writers. Do not infer current shipping from presence. Separate legacy decoders and unique evidence.')
batches=[]
def batch(group,path,remove='',keep='',ranges=(),reason=''):
    u=units[path];d=alias[u][0]['sha256'];data=p.content(paths[path]);assert p.sha(data)==d
    lines=data.splitlines(keepends=True)
    spans=[]
    for start,end in ranges:
        assert 0<start<=end<=len(lines)
        spans.append(dict(line=start,endLine=end,sha256=p.sha(b''.join(lines[start-1:end]))))
    variants=[x for x in units if x.endswith('/'+path) and units[x]!=u]
    batches.append(dict(group=group,path=path,sha256=d,unit=u,action='whole candidate' if remove=='*' else 'partial review',symbols=[] if remove=='*' else refs(path,remove),retain=refs(path,keep),reviewLines=spans,
          sameBytes=[r['id'] for r in alias[u]],variantIDs=[paths[x]['id'] for x in variants],reason=reason,approval=False))
for path in ('game/content-packs/play.js','game/content-packs/play.css','campaign/content-packs/play-session.cjs','campaign/content-packs/play-map.cjs'):
    if path.endswith('.css'):continue
    batch('field',path,'*')
batch('field','campaign/content-packs/field.cjs','configure open',reason='Preserve old permit identity and binding digest contract separately.')
batch('field',host,'project request','context',reason='Preserve historical journal and compatibility, no online turns.')
batch('field','campaign/content-packs/play.cjs','profile start','get',reason='Keep validation, descriptions and data compatibility.')
batch('field','campaign/content-packs/transfer.cjs','authorize','permit approve load handle')
for path,rr in [('game/zero-link44.js',[(13,13),(96,96),(109,109),(124,124),(204,204)]),('campaign/session-zero44.cjs',[(51,51),(87,87),(134,135),(160,160),(178,178),(185,185)]),('game/content-packs/panel.js',[(76,76),(85,87),(113,113)]),('campaign/content-packs/owner-backup.cjs',[(10,10),(36,36),(58,58),(84,84)]),('campaign/content-packs/publish.cjs',[(24,27)]),('campaign/mapmaking/v2/release/manage.cjs',[(82,82),(89,90),(102,102)]),('game/build.cjs',[(47,47),(53,53),(58,62)]),(session,[(1163,1169)])]:
    batch('field',path,ranges=rr,reason='Review named play hooks only. Preserve transport, identity, unrelated controls and recovery.')
batch('desktop preview',session,ranges=[(133,136),(1127,1131)])
batch('desktop preview','tools/campaign64/play.js','*')
batch('desktop preview','tools/campaign64/serve.cjs','client serve')
batch('desktop preview',local,'routes locate menu commit','save restore',reason='Restore replays commands. Preserve format and fixtures separately before removing any writer.')
batch('desktop preview','campaign/runtime64/battle.cjs','start commands choices advance','profile feedback')
batch('threshold',session,'escaped depart',ranges=[(853,854),(884,884)],reason='Retain stale, pending, load and UI handling. Remove final-outcome requirement and automatic handover.')
batch('threshold','campaign/offline/departure75.cjs',ranges=[(23,29)],reason='Only resolution, outcome, emerged gates. Preserve actor, place, integrity, combat and pending checks.')
batch('threshold','game/party73-house.js',ranges=[(54,55),(134,139)],reason='Separate exit and completed-story import. Preserve resource, inventory, load, death and slot checks.')
batch('campaign dispatch',catalog,'select depart','storageOf crossed slot')
batch('campaign dispatch',client,'sheet review','read commit sync',[(151,166)],'Keep mirror, stale checks and version keys. Preserve reusable sheet rendering and input validation.')
batch('mine',mine,'clock routes march arrive engage cross shortRest spendDie menu start commit act','save restore',reason='Extract facts, room placement semantics, loot, authored checks and unique consequences before removal.')
batch('standard',standard,'routes arrive start fromHouse partyMenu choices fight commit','check save restore',reason='Retain adventure data and checks. Isolate replay-only compatibility.')
batch('standard','game/gameplay67-engine.js','offer settle','visible',reason='Review cost mutation separately from lawful authored conditions.')
batch('standard',board,'perform apply submitRoute','display project',[(198,198)],'Retain RoomView, object HUD, history and camera. Challenge optional-control suppression.')
batch('expedition',party,'profiles advance gear recover','sheetFrom inventory visibleActors',reason='Do not preserve lossy sheet projection as a rules owner. Keep decoding fields.')
batch('expedition',combat,'party prepare rest damage move strike ai spellChoices unavailable psiActions outside choices begin act','roll dice',reason='Save unique behavior, resource mapping and enemy data. Recheck common utilities and legal restrictions independently.')
batch('expedition','game/party73-pugilist.js','choices unavailable','summary')
batch('expedition','game/party73-cards.js','choices unavailable','view')
for path,names,keep in [('game/area-play.js','options step execute','reconstruct'),('game/area-store.js','startBoard advanceBoard','decode restore'),('game/area-ui.js','launch board choose act','restorePlay'),('game/world.js','execute apply actions','restore'),('game/wolf-duel.js','walk actions play','restore'),('game/bell-quest.js','choices step',''),('game/trials.js','start','restore'),('game/main.js','act','load'),('campaign/expedition.cjs','travel scout engage tactic apply step','load'),('campaign/expedition-demo.cjs','journey send','')]:
    batch('legacy',path,names,keep,reason='Challenge alternate play. Keep decoders, data, reusable visual assets and historical non-executable observations.')
p.save(dst/'authority.json',dict(routes=branches,review=batches,limitations=['Named symbols and mixed lines require independent finding and recovery before edits. No mutation approved.','Review preceding lexical bindings, implicit closure references, retain contracts not competing replay engines.','Resolve registered tests, loaders, all aliases, related variants, packaged segments and remaining roles before removal.']))
print(len(branches),len(batches))
