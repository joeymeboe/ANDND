'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {library}=require('../spell-engine/pilot.cjs');
const {prepare,mage}=require('./overnight-dispatch.cjs');
const {host}=require('../dm-spell-access.cjs');
const {restore}=require('../../campaign/dm-spell-funding.cjs');
const {p}=require('../spell-world/scenes.cjs');
const {open}=require('../../campaign/session-journal40.cjs');
const H=require('../../campaign/spell-build/integration/overnight-remaining-room.cjs');
function run(counter){
  const [strike,spell]=H.ids,actor='hero',id=counter?spell:strike,hero=mage(actor,[strike]);
  const {s,g,site,frame,history}=prepare('room',hero,[strike]);
  const pos=p(2,2),cells=Array.from({length:6},(_,r)=>Array.from({length:5},(_,q)=>p(q,r))).flat();
  g.cells=site.cells=cells;
  for(const k of [actor,'ally'])g.observers[k].cells=cells;
  g.rays=cells.flatMap(from=>cells.map(to=>({from,to,visible:true,clear:true,cover:0})));
  const a={kind:'strike',actor,revision:s.revision,rank:5,spell:strike,stamp:g.stamp,place:g.id,
    subjects:['guardian'],reviewed:true,attackVisibilityReviewed:true,token:'private-choice'};
  s.localChoice=structuredClone(a);
  s.casters.hero.components.items=[{owner:actor,id:'held',type:'melee-weapon',held:true,copper:10,quantity:1}];
  if(counter){
    const h=host({hero,ally:mage('ally',[spell])});
    s.casters.ally={...restore(library,h,'ally'),components:s.casters.ally.components};
    Object.assign(history,{records:h.records,balances:h.balances});
    g.permitted.ally=[spell];s.counterOffers={ally:[actor]};
  }
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'room-reaction-'));
  let store,reader,view,rolls=0;
  function refresh(){
    store?.close();store=open(dir);
    reader=H.open({store,library,play:'3'.repeat(32),rules:'a'.repeat(64),state:s,frame,ledger:history,geometryFor:()=>g,
      selection:counter?H.ids:[strike],approvedFor:()=>[{label:'Opponent',record:a}],
      draw:n=>{rolls++;return n===20?19:3},strikeDestination:state=>({label:'Near opponent',proof:{...a,
        kind:'destination',token:'private-target',revision:state.revision,position:pos,arrivalReviewed:true,landAllowed:true,beside:'guardian'}})});
  }
  function tap(test,retry=false){
    const m=view.actions.filter(t=>test(t));
    assert.equal(m.length,1,JSON.stringify(view.actions));assert(!JSON.stringify(view).includes('private-'));
    const {actor,stamp,revision}=view,q={actor,stamp,revision,id:m[0].id,operation:String(revision+1).padStart(32,'0')};
    view=reader.choose(q);
    if(retry){
      const saved=reader.snapshot(),prior=rolls;
      refresh();assert.deepEqual(reader.choose(q),view);assert.deepEqual(reader.snapshot(),saved);assert.equal(rolls,prior);
    }
  }
  try{
    refresh();view=reader.start();tap(t=>t.verb==='ability');tap(t=>t.verb==='confirm',true);
    assert(view.pending);
    if(counter){assert.equal(view.actor,'ally');tap(t=>t.verb==='reaction');tap(t=>t.verb==='confirm',true)}
    else tap(t=>t.label.startsWith('Teleport'),true);
    const {state:n}=reader.snapshot();
    assert(!view.pending&&!n.steelWind);
    assert.equal(n.spellLedger.balances.hero.serial,1);assert.equal(n.casters.hero.pools['slot-5'].remaining,0);
    if(counter){
      assert(n.last.countered&&!n.turn.reactions.ally);assert.equal(n.spellLedger.balances.ally.serial,1);
      assert.equal(n.casters.ally.pools['slot-3'].remaining,1);assert.equal(n.units.guardian.hp,s.units.guardian.hp);
    }else{
      assert(n.units.guardian.hp<s.units.guardian.hp);
      assert.deepEqual(n.encounter.units.hero.position,pos);assert.deepEqual(n.units.hero.position,pos);
    }
    return {id,rank:counter?3:5,cls:'wizard',protocol:'room',seconds:0,draws:rolls};
  }finally{store?.close();fs.rmSync(dir,{recursive:true,force:true})}
}
for(const mode of process.argv.slice(2))console.log(JSON.stringify(run(mode==='counter')));
