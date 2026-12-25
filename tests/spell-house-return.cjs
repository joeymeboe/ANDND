'use strict';
// Same public yard boundary as tests/spell-pilot.cjs. The real House
// reader owns start, available choices, confirmation, hashing and replay.
const assert=require('node:assert/strict');
const {compileFunction}=require('node:vm');
const {createRequire}=require('node:module');
const {readFileSync}=require('node:fs');
const {Characters:C}=require('../campaign/game-runtime.cjs');
const {prepare}=require('../campaign/spell-house-return.cjs');
const {open}=require('../campaign/spell-house.cjs');
const library=require('./spell-source-join.cjs');
const cold=x=>JSON.parse(JSON.stringify(x));
function yard(atStart,combat={}){
  const file=require.resolve('../campaign/dm-house43.cjs'),load=createRequire(file);
  const events=load('./dm-house-events43.cjs');
  const fixture={
    './shared-world/index.cjs':{...load('./shared-world/index.cjs'),extend:(x,g)=>load('./shared-world/index.cjs').extend(x,g,true)},
    './dm-house-sources43.cjs':{pins:{test:'yard'},sources:()=>({
      rules:{items:{},actions:{},rooms:{yard:{name:'Practice yard'}}},
      inventory:{entry:'yard',edition:'test',places:{yard:{floor:'floor'}}}})},
    './room-geometry43.cjs':{full:'yard',load:()=>({places:{},floors:{},endpoints:{}})},
    './dm-house-events43.cjs':{...events,start(x,input){
      const h=events.start(x,input);
      h.members.hero.position=['floor',0,0];h.members.ally.position=['floor',1,0];
      atStart?.(h);
      return h;
    }},
    './dm-house-crossings43.cjs':{...load('./dm-house-crossings43.cjs'),floorPlan:x=>x,
      bind:()=>({at:()=>[],steps:()=>[],notice(){}})},
    './dm-house-fittings43.cjs':{bind:()=>({revision:'none',options(){},seated:()=>false})},
    './dm-house-subjects43.cjs':{bind:()=>({targets:()=>[],adjacent:()=>true})},
    './dm-house-incidents43.cjs':{bind:()=>({revision:'quiet',back:{turn:()=>null,first:()=>false,pass(){}},allows:()=>false,explore(){},...combat})},
    './dm-house-rooms43.cjs':{...load('./dm-house-rooms43.cjs'),localOptions(){},contextOptions(){},
      brief:s=>({place:'Practice yard',text:'A quiet yard.',people:[],items:[],bag:[],facts:[],
        journal:s.members[s.actor].lines.map(line=>({line}))})}
  };
  const m={exports:{}};
  compileFunction(readFileSync(file,'utf8'),['require','module'],{filename:file})(
    id=>Object.hasOwn(fixture,id)?fixture[id]:load(id),m);
  const dm=m.exports.open();
  return {...dm,start:q=>dm.start({...q,seed:1})};
}
// Disposable in-memory store. Reopen through the actual journal's replay.
function memory(){
  let row;
  return {
    create(play,snapshot){assert(!row);row=cold({play,snapshot,revision:0})},
    read(play){assert.equal(row.play,play);return cold(row)},
    commit(play,revision,operation,snapshot){
      assert.equal(row.play,play);assert.equal(row.revision,revision);
      row=cold({play,snapshot,revision:revision+1});return cold(row);
    }
  };
}
const play='a'.repeat(32),stamp='public.yard';
function fixture(){
  const dm=yard(),k=C.creator2;
  const wizard=k.defaults('wizard');
  wizard.picks['class-book']=['longstrider','mage-armor','magic-missile','shield','feather-fall','detect-magic'];
  wizard.picks['class-prepared']=wizard.picks['class-book'].slice(0,4);
  const draft=k.party(wizard,{...k.defaults('fighter'),name:'Pip'});
  const ordinary=dm.start({play,seed:1,partyBuild:draft}),head=dm.head(ordinary);
  return {dm,library,ordinary,head,play,draft,...prepare({dm,ordinary,head,library})};
}
function geometryFor(s,actor){
  const cells=Object.values(s.units).map(u=>u.position),ids=['hero','ally'];
  return {id:'yard',mode:'field',feet:5,stamp,actor,cells,observers:{[actor]:{ids,cells,willing:ids}},
    permitted:{[actor]:['mage-armor','longstrider']},
    rays:cells.flatMap(from=>cells.map(to=>({from,to,visible:true,clear:true,cover:0})))};
}
function cast({dm,ordinary,offers},prefix,review){
  const store=memory();
  const reopen=()=>open({library,store,play,house:ordinary.play,rules:dm.rules,place:'Practice yard',
    stamp,fieldMagic:true,fieldOffers:offers,geometryFor,draw:()=>assert.fail('unexpected roll'),
    anchor:(_,p)=>({q:p[1],r:p[2],z:0}),componentsFor:(h,id)=>({freeHands:1,armorProficient:true,
      canSpeak:true,focusTypes:[],items:h.sheets[id].inventory.filter(t=>t.type==='components')
        .map(({type,id,owner,quantity})=>({type,id,owner,quantity}))})});
  const reader=reopen();
  let v=reader.start();
  function choose(label){
    const button=v.actions.find(a=>a.label.startsWith(label));assert(button,label);
    v=reader.choose({actor:v.actor,stamp:v.stamp,revision:v.revision,id:button.id,
      operation:String(v.revision+1).padStart(32,'0')});
  }
  choose(prefix);review?.(reader);
  choose('Confirm');
  return {store,reader,reopen};
}
module.exports={fixture,cast,yard,memory};
if(require.main===module){
  const base=fixture(),{dm,ordinary,head,offers,finish}=base,prior=cold(ordinary);
  assert(offers.some(r=>r.id==='longstrider'&&r.targets[0]==='ally'));
  assert(!offers.some(r=>r.id==='mage-armor'&&r.targets[0]==='ally'));
  for(const [prefix,target,left] of [['Mage Armor · Self','hero',4799],['Longstrider · Pip','ally',599]]){
    const {store,reader,reopen}=cast(base,prefix,r=>assert.throws(()=>finish(r,head)));
    const before=store.read(play);
    const result=finish(reopen(),head),h=result.ordinary.play;
    assert.equal(h.buffs[0].target,target);assert.equal(h.buffs[0].left,left);
    assert.equal(h.sheets.hero.slots[0],1);assert.equal(h.clock,6);assert.equal(h.revision,2);
    assert.deepEqual(dm.restore(cold(result.ordinary),result.head),result.ordinary);
    assert.throws(()=>finish(reader,result.head));
    const next=prepare({dm,...result,library});
    assert(next.offers.length>0);
    assert(!next.offers.some(r=>r.id===h.buffs[0].spell&&r.targets.includes(target)));
    const paid=reader.snapshot();
    for(const mutate of [s=>s.units.ally.hp--,s=>s.effects[0].until++,s=>s.fieldHost.sheets.hero.slots[0]++,
      s=>s.effects[0].concentration=true,s=>s.pendingFall=[]]){
      const changed=cold(paid);mutate(changed.state);
      assert.throws(()=>finish({snapshot:()=>changed},head));
    }
    assert.deepEqual(ordinary,prior);assert.deepEqual(store.read(play),before);
  }
  console.log('PASS House return proposals, self armor and companion speed, cold replay and conflict refusal.');
}
