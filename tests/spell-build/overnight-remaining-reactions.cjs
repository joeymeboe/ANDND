'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {open}=require('../../campaign/session-journal40.cjs');
const assert=require('node:assert/strict');
const {library}=require('../spell-engine/pilot.cjs');
const {prepare,mage}=require('./overnight-dispatch.cjs');
const {record}=require('../dm-spell-access.cjs');
const {pick}=require('../dm-spell-learning.cjs');
const {options}=require('../../campaign/dm-spell-learning.cjs');
const H=require('../../campaign/spell-build/integration/overnight-remaining-reactions.cjs');
const T=require('../../game/spell-timing.js');
const {p}=require('../spell-world/scenes.cjs');
const actor='hero',target='guardian';
function fixture(id){
  let r;
  if(id==='hellish-rebuke'){
    r=record(actor,'warlock',1,'subclass-phb-warlock-fiend');
    const opt=options(library,r.policy,[]);
    assert(opt.school.includes(id));r.steps=[pick(opt,{learn:[id,opt.school.find(x=>x!==id)]})];
  }else if(id==='temporal-shunt'){
    r=require('./overnight-remaining-field.cjs').history(id);
  }else r=mage(actor,[id]);
  const board=['temporal-shunt','silvery-barbs'].includes(id);
  const {s,g,history:ledger,site}=prepare(board?'board':'field',r,[id]);
  const rank=library.lookup(id).level,source='ally';
  for(const u of Object.values(s.units))Object.assign(u,{kind:'creature',type:'humanoid',size:'medium',ac:14,
    temp:0,resist:[],immune:[],hp:80,maxHp:80});
  if(!board){
    const cells=[p(2,5),p(3,5),p(3,1),p(3,5,3)];
    g.cells=site.cells=g.observers.hero.cells=cells;
    g.rays=cells.flatMap(from=>cells.map(to=>({from,to,visible:true,clear:true,cover:0})));
  }
  site.landingComplete=true;site.landingOrder=site.cells;
  s.turn=T.start(id==='gift-of-gab'?actor:source,Object.keys(s.units));
  const e={actor,spell:id,rank,reviewed:true,event:1,revision:s.revision,stamp:s.sceneStamp,place:g.id,
    turn:1,token:'private-event',subjects:[]};
  if(id==='shield'||id==='absorb-elements'){
    e.nextCasterTurn=3;
    e.impact={place:g.id,source:target,target:actor,unresolved:true,...(id==='shield'?
      {kind:'hit',weapon:true,melee:false,kept:12,total:17,ac:14,critical:false,parts:[{type:'slashing',sum:8}]}:
      {kind:'damage',element:'acid',parts:[{type:'acid',sum:9}]})};
  }
  if(id==='soul-cage'){
    Object.assign(s.units.guardian,{hp:0,dead:true,diedAt:s.clock});
    s.witnessedDeaths={hero:{target,visible:true,at:s.clock,revision:s.revision,event:1,available:true}};
    s.casters.hero.components.items.push({owner:actor,id:'cage',type:'silver-cage',quantity:1,copper:10000});
    Object.assign(e,{subjects:[target],item:'cage',trigger:1});
  }
  if(id==='hellish-rebuke'){
    e.subjects=[target];e.damage={target:actor,source:target,amount:4,event:1};
    s.units.hero.hp-=4;
    s.reactionDamage={damage:structuredClone(e.damage),revision:s.revision,stamp:g.stamp,settled:true,hpAfter:76};
  }
  if(id==='gift-of-gab'){
    s.witnesses={ally:['Private phrase']};
    Object.assign(e,{speaker:actor,spokenAt:s.clock,justSpoke:true,completeWindow:true,
      royalty:{reviewed:true,settled:true,receipt:'settled-fee',copper:200},replacement:'Revised phrase',
      listeners:[{id:source,perceived:true,memoryApproved:true,permitted:true,first:0,lines:[
        {speaker:actor,words:'Private phrase',at:s.clock,event:1}]}]});
  }
  if(id==='feather-fall'){
    s.units.ally.grounded=false;s.units.ally.position=p(3,5,3);
    const was={...s,revision:0,effects:[{spell:'fly',target:source,until:200}]};
    const next=require('../../campaign/spell-world/falling.cjs').stage(was,s,(_,from)=>({...from,z:0}));
    s.pendingFall=next.pendingFall;
    Object.assign(e,{occurrence:s.pendingFall[0].id,subjects:[source],witnessed:true,simultaneous:true,clearance:true});
  }
  if(board){
    Object.assign(e,{source,active:source,kind:'attack',visible:true,suspended:true,unresolved:true,rolled:true,subjects:[source]});
    if(id==='silvery-barbs'){
      e.subjects.push(actor);
      e.roll=require('../../campaign/spell-engine/rolls.cjs').resolve({kind:'attack',advantage:0,mod:4,dc:18,bonus:[]},()=>17);
    }
  }
  return {library,selection:[id],ledger,state:s,geometryFor:()=>g,eventFor:()=>e,
    royaltyFor:()=>({receipt:'settled-fee',copper:200,settled:true,reviewed:true}),
    play:'a'.repeat(32),rules:'b'.repeat(64)};
}
function run(id){
  const c=fixture(id),dir=fs.mkdtempSync(path.join(os.tmpdir(),'reaction-'));
  let store,draws=0;
  try{
    store=open(dir);
    const h=H.open({...c,store,draw:n=>{draws++;return Math.min(n,2)}});
    const ticket=h.start(),op='c'.repeat(32);
    assert.deepEqual(Object.keys(ticket).sort(),['actor','id','rank','seal']);
    if(id==='shield'){
      const e=c.eventFor();e.impact.total++;
      assert.throws(()=>h.commit(ticket,op));e.impact.total--;
      assert.equal(h.resume().revision,0);assert.equal(draws,0);
    }
    const saved=h.commit(ticket,op),n=saved.state;
    assert.equal(n.spellLedger.balances.hero.serial,1);
    assert.deepEqual(n.spellLedger.balances.ally,c.ledger.balances.ally);
    assert.equal(n.turn.reactions.hero,false);assert(!n.turn.prompt);
    const pool=id==='hellish-rebuke'?'pact':'slot-'+ticket.rank;
    assert.equal(n.casters.hero.pools[pool].remaining,c.state.casters.hero.pools[pool].remaining-1);
    switch(id){
      case 'shield':assert(n.last.events[0].blocked);assert.equal(n.units.hero.hp,80);break;
      case 'absorb-elements':assert.equal(n.units.hero.hp,76);break;
      case 'hellish-rebuke':assert(n.units.guardian.hp<80&&!n.reactionDamage);break;
      case 'gift-of-gab':assert.deepEqual(n.witnesses.ally,['Revised phrase']);break;
      case 'silvery-barbs':assert.equal(n.barbsVerdict.roll.passes,false);break;
      case 'temporal-shunt':assert.equal(n.shuntVerdict.resolution,'miss');assert(n.shunted.ally);break;
      case 'feather-fall':assert(n.effects.some(x=>x.spell===id&&x.target==='ally'));break;
      case 'soul-cage':assert(!n.witnessedDeaths.hero&&n.effects.some(x=>x.spell===id&&x.target===target));break;
    }
    store.close();store=open(dir);
    const cold=H.open({...c,store,draw:()=>assert.fail('duplicate roll')});
    assert.deepEqual(cold.commit(ticket,op),saved);
    return {id,rank:ticket.rank,cls:n.casters.hero.cls,protocol:'reaction',seconds:0,draws};
  }finally{store?.close();fs.rmSync(dir,{recursive:true,force:true})}
}
for(const id of process.argv.length>2?process.argv.slice(2):H.ids){
  try{console.log(JSON.stringify(run(id)))}catch(e){console.error(id,e.stack.split('\n').slice(0,5).join(' ').replaceAll(process.cwd(),''));process.exitCode=1}
}
