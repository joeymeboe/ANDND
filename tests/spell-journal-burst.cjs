'use strict';
// Offline save-api-r5 / burst-r7 comparison. The journal uses the plain
// confirm reader. Build the public menu separately, without a session writer.
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {createHash}=require('node:crypto');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const fire=require('./spell-levels/3/fireball.cjs');
const chain=require('./spell-levels/6/chain-lightning.cjs');
const {library}=require('./spell-engine/pilot.cjs');
const {derive}=require('../campaign/spell-access.cjs');
const {adapt}=require('../campaign/spell-world/scene.cjs');
const W=require('../campaign/spell-world/targets.cjs');
const {create}=require('../campaign/spell-decision.cjs');
const session=require('../campaign/spell-session.cjs');
const {bind}=require('../campaign/spell-journal.cjs');
const {open}=require('../campaign/session-journal40.cjs');
const timing=require('../game/spell-timing.js');
const play='6'.repeat(32),operation='7'.repeat(32);
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const rules=digest([library.edition,...['spell-levels/3/fireball','spell-levels/6/chain-lightning',
  'spell-engine/handlers','spell-engine/saves','spell-engine/attacks','spell-engine/rolls','spell-engine/conditions',
  'spell-world/geometry','spell-world/targets','spell-world/scene','spell-world/ignition',
  'spell-decision','spell-access','spell-replay','spell-journal']
  .map(file=>fs.readFileSync(require.resolve('../campaign/'+file+'.cjs'),'utf8'))]);
const handlers=[fire.spell,chain.spell];
const actor='hero';

// Map the supplied geometry to the existing field adapter. Keep measured
// rays and openings, and expose just the cells and IDs its observer knows.
function fixture(burst,hidden=true){
  const {field,spell}=burst?fire:chain;
  const source=field({hidden}),{cells,entities,id,revision}=source;
  const names=entities.map(u=>u.id).filter(k=>source.known(actor,k));
  const rays=cells.flatMap(from=>cells.map(to=>{
    const {clear,visible,cover}=source.ray(from,to);
    return {from,to,clear,visible,cover:clear?cover:null};
  }));
  const geometry={mode:'field',actor,id,feet:5,stamp:'burst-r7',cells,rays,
    links:source.links,impact:source.impact,bentCover:source.bentCover,
    observers:{hero:{ids:names,cells:cells.filter(c=>source.knownPoint(actor,c))}},
    permitted:{hero:[spell.id]}};
  const sceneFor=(s,a)=>adapt(s,geometry,a);
  const units=Object.fromEntries(entities.map(u=>{
    const unit={...u};
    if(u.kind==='creature')Object.assign(unit,{hp:60,maxHp:60,saves:{dex:1}});
    // Explicit synthetic object stats only for a Chain Lightning target.
    else if(!burst)Object.assign(unit,{hp:60,maxHp:60,autoFailSaves:['dex']});
    return [u.id,unit];
  }));
  const wizard=derive(library,{actor,cls:'wizard',level:11,mods:{int:4},
    prepared:[spell.id],learned:[spell.id]});
  wizard.components={canSpeak:true,armorProficient:true,freeHands:1,focusTypes:[],
    items:[{id:'pouch',type:'components',quantity:1}]};
  const initial={units,casters:{hero:wizard},clock:0,revision,context:'field',effects:[],
    turn:timing.start(actor),sceneStamp:geometry.stamp};
  const rank=spell.level,choice={schema:1,actor,revision,id:spell.id,rank,provider:'class',
    mode:'slot',trigger:null,...(burst?{targets:[],point:fire.at}:{targets:chain.names.slice(0,4)})};
  const engine=create(library,sceneFor,handlers);
  const quote=engine.quote(initial,choice);
  assert.deepEqual([quote.kind,quote.pool,quote.material,quote.replace],['action','slot-'+rank,null,null]);
  const command={kind:'confirm',choice,quote,replace:null};
  const target=spell.spec({rank}).target;
  const view=burst?spell.preview(sceneFor(initial,actor),actor,target,fire.at):
    W.preview(sceneFor(initial,actor),actor,target,choice.targets);
  // Compare the actual public action projection, never the private resolver.
  const reader=session.create({library,geometryFor:()=>geometry,handlers,
    candidates:()=>[{choice,target:burst?'Courtyard':'Four targets'}]});
  const menu=state=>{
    const {actions,stamp}=reader.menu({state,revision:state.review?1:0},play);
    return {actions,stamp};
  };
  const first=menu(initial);
  assert.deepEqual(first.actions.map(a=>a.verb),['ability']);
  const review=reader.menu({state:initial,revision:0},play).resolve(first.stamp,first.actions[0].id);
  const confirm=menu({...initial,review});
  assert.deepEqual(confirm.actions.map(a=>a.verb),['confirm','cancel']);
  return {options:{initial,library,handlers,sceneFor,play,rules},command,publicView:{first,confirm,view}};
}

for(const burst of [true,false])test((burst?'Fireball':'Chain Lightning')+' · field journal',t=>{
  const {options,command,publicView}=fixture(burst);
  const {initial}=options,pool=command.quote.pool;
  assert.doesNotMatch(JSON.stringify(publicView),/unseen|binding|cover|ignite|approval|ticket|rolls/);
  assert.deepEqual(publicView.view.ids,burst?['edge','bent']:['first','book','north','south']);
  const denied=structuredClone(command);
  denied.choice.targets=burst?['unseen']:['first','book','far'];
  // One shared damage roll, then ordered creature saves. A 15 ties DC 16.
  const dice=burst?[1,2,3,4,5,6,1,5]:[1,2,3,4,5,6,7,8,2,3];
  const rolls=[...dice.map(value=>({sides:burst?6:8,value})),
    ...[15,14,1].map(value=>({sides:20,value}))];
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-burst-'));
  let store,draws=0;
  const noRoll=()=>{draws++;assert.fail('unexpected die')};
  try{
    store=open(dir);
    const writer=bind({...options,store}),before=writer.start();
    assert.throws(()=>writer.submit(0,operation,denied,noRoll),
      burst?/Invalid Fireball geometry/:/Invalid spell target/);
    if(burst){
      const absent=fixture(true,false);
      assert.deepEqual(publicView,absent.publicView);
      assert.notEqual(command.quote.binding,absent.command.quote.binding);
      assert.throws(()=>writer.submit(0,operation,absent.command,noRoll),/confirmation changed/);
    }
    assert.equal(draws,0);
    assert.deepEqual(writer.resume(),before);
    assert.deepEqual(store.read(play).snapshot.operations,[]);
    const saved=writer.submit(0,operation,command,(sides,index)=>{
      assert.equal(index,draws);
      assert.equal(sides,rolls[index]?.sides);
      return rolls[draws++].value;
    });
    assert.equal(draws,rolls.length);
    const {state}=saved,events=state.last.events;
    assert.equal(saved.revision,1);
    assert.equal(state.revision,initial.revision+1);
    assert.equal(state.turn.actions,0);
    const casters=structuredClone(initial.casters);
    casters.hero.pools[pool].remaining--;
    assert.deepEqual(state.casters,casters);
    assert.deepEqual(state.last.rolls,rolls);
    const expected=burst?[['edge',true,47],['bent',false,33],['unseen',false,33]]:
      [['first',true,40],['book',false,19],['north',false,19],['south',false,19]];
    assert.equal(events.length,4);
    for(const [i,[id,passed,hp]] of expected.entries()){
      const e=events[i];
      assert.deepEqual([e.id,e.save.dc,e.save.passes,e.hp,state.units[id].hp],[id,16,passed,hp,hp]);
      assert.deepEqual(e.part,{type:burst?'fire':'lightning',values:dice,sum:burst?27:41});
    }
    if(burst){
      assert.deepEqual(events[3],{id:'book',ignited:true});
      assert.equal(state.units.book.burning,true);
      assert.equal(state.units.packed.burning,false);
    }else assert.equal(events[1].save.automatic,true);
    for(const id of burst?['hero','long','outside','packed']:['hero','far','last'])
      assert.deepEqual(state.units[id],initial.units[id]);
    store.close();store=null;
    store=open(dir);
    const reader=bind({...options,store});
    assert.deepEqual(reader.resume(),saved);
    assert.deepEqual(reader.submit(0,operation,structuredClone(command),noRoll),saved);
    assert.throws(()=>reader.submit(0,operation,denied,noRoll),/history/);
    assert.equal(draws,rolls.length);
    const {snapshot}=store.read(play);
    assert.deepEqual(snapshot.operations,[operation]);
    assert.deepEqual(snapshot.record.events,[{command,rolls}]);
    // Corrupt only a detached copy and require replay to detect it.
    snapshot.record.events[0].rolls[0].sides=20;
    assert.throws(()=>bind({...options,store:{read:()=>({revision:1,snapshot})}}).resume(),/segment/);
    assert.deepEqual(reader.resume(),saved);
    t.diagnostic('rules '+rules+' recovered '+digest(saved));
  }finally{
    store?.close();
    fs.rmSync(dir,{recursive:true,force:true});
  }
});
