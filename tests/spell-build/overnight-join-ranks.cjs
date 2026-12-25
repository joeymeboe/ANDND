'use strict';
// Three named level gates. Reject illegal groups before confirming any costs.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createHash}=require('node:crypto');
const {prepare,mage}=require('./overnight-dispatch.cjs'),{fixture}=require('./overnight-world-area.cjs');
const D=require('../../campaign/spell-build/integration/overnight-dispatch.cjs');
const {connect}=require('../../campaign/spell-reader.cjs'),journal=require('../../campaign/session-journal40.cjs');
const {library}=require('../spell-engine/pilot.cjs');
const Timing=require('../../game/spell-timing.js'),Saves=require('../../campaign/spell-engine/saves.cjs');
const {p}=require('../spell-world/scenes.cjs');
const cases={
  'hold-person':{rank:3,targets:['guardian','ally'],wrong:['guardian','stone'],higher:'haste'},
  fireball:{rank:4,targets:[],higher:'dimension-door'},
  'chain-lightning':{rank:7,targets:['guardian','second','third','fourth','fifth'],higher:'teleport'}
};
function exercise(id){
  const {rank,targets,wrong,higher}=cases[id],{s,g,choice}=fixture(id);
  const {s:earned,history:ledger}=prepare('field',mage('hero',[id,higher]),[id]);
  s.casters=earned.casters;
  for(const k of ['spellItems','spellAwards','awardsActive'])s[k]=earned[k];
  function body(k,q,r,type='humanoid'){
    s.units[k]={...structuredClone(s.units.guardian),position:p(q,r),type};
    g.observers.hero.ids.push(k);
  }
  if(wrong)body('stone',1,2,'construct');
  if(id==='fireball')s.units.second.position=p(3,4); // 20 ft from origin, ally at 25 ft
  if(id==='chain-lightning'){body('third',2,2);body('fourth',4,2);body('fifth',4,1)}
  for(const u of Object.values(s.units))Object.assign(u,{hp:80,maxHp:80,temp:0,saves:{wis:1,dex:1},immune:[],resist:[]});
  const candidate={...choice,targets,rank,label:'Measured group'};
  const choices=[candidate,{...candidate,rank:8,label:'Forbidden rank'}];
  if(wrong)choices.push({...candidate,targets:wrong,label:'Wrong type'},{...candidate,rank:2,label:'Too many'});
  if(id==='chain-lightning')choices.push({...candidate,rank:6,label:'Too many'},{...candidate,targets:[...targets,'ally'],label:'Sixth'});
  const options=D.create(library,()=>g,[id],{choicesFor:()=>choices});
  const house={clock:s.clock,revision:1,actor:'hero',members:{},sheets:{},world:{},delays:[],awards:{}};
  for(const k of ['hero','ally']){
    house.members[k]={status:'alive',place:g.id,lines:[],immune:[]};house.sheets[k]={hp:80};
  }
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'group-paid-')),draws=[];
  let store;
  function open(draw){
    store?.close();store=journal.open(dir);
    return connect({state:s,options,house,store,ledger,draw,play:'b'.repeat(32),rules:'9'.repeat(64)});
  }
  function request({actions,actor,revision,stamp},verb){
    const all=actions.filter(a=>a.verb===verb);
    assert.equal(all.length,1);assert.match(all[0].label,verb==='ability'?/Measured group/:/./);
    return {actor,revision,stamp,id:all[0].id,operation:String(revision+1).padStart(32,'0')};
  }
  try{
    const r=open(d=>{const n=d===20?2:3;draws.push([d,n]);return n});
    const first=r.start(),before=r.snapshot().state,confirm=request(r.choose(request(first,'ability')),'confirm');
    const response=r.choose(confirm),saved=r.snapshot(),n=saved.state;
    const pool='slot-'+rank,pools=structuredClone(before.casters.hero.pools);
    pools[pool].remaining--;assert.deepEqual(n.casters.hero.pools,pools);
    assert.equal(n.spellLedger.balances.hero.serial,before.spellLedger.balances.hero.serial+1);
    assert.deepEqual(n.spellLedger.balances.ally,before.spellLedger.balances.ally);
    assert.equal(n.turn.actions,0);assert.equal(n.last.choice.rank,rank);assert.deepEqual(n.last.choice.targets,targets);
    let result;
    if(id==='hold-person'){
      assert.deepEqual(draws,[[20,2],[20,2]]);
      assert.deepEqual(n.effects.filter(e=>e.spell===id).map(e=>e.target).sort(),['ally','guardian']);
      // Exercise the host boundary on a copy. The field reader has no initiative event.
      const end={...n,turn:Timing.next(n.turn,'ally')};
      const event={kind:'repeat-save',actor:'ally',turn:2,revision:n.revision};
      const next=Saves.repeat(end,event,d=>{assert.equal(d,20);return 20});
      assert.equal(Saves.due(next,'ally').length,0);assert.equal(Saves.due(next,'guardian').length,1);
      assert.throws(()=>Saves.repeat(next,{...event,revision:next.revision},()=>1));
      result={kind:'hold',separateRepeat:'ally released, guardian retained'};
    }else{
      const hit=id==='fireball'?['guardian','second']:targets;
      const count=id==='fireball'?9:10,sides=id==='fireball'?6:8;
      assert.deepEqual(draws.map(r=>r[0]),[...Array(count).fill(sides),...Array(hit.length).fill(20)]);
      for(const [k,u] of Object.entries(n.units))assert.equal(u.hp,80-(hit.includes(k)?count*3:0),k);
      result={kind:'damage',hit,damage:count*3};
    }
    const cold=open(()=>assert.fail('reroll'));
    assert.deepEqual(cold.choose(confirm),response);assert.deepEqual(cold.snapshot(),saved);
    return {id,rank,cls:'wizard',provider:n.last.choice.provider,mode:'slot',pool,targets,draws,result,coldRetry:true,
      digest:createHash('sha256').update(JSON.stringify(saved)).digest('hex')};
  }finally{store?.close();fs.rmSync(dir,{recursive:true,force:true})}
}
if(require.main===module)for(const id of process.argv.slice(2))try{console.log(JSON.stringify(exercise(id)))}
catch(e){console.error(id,e.message.slice(0,140),e.stack.split('\n').filter(x=>x.includes('.cjs:')).slice(0,2));process.exitCode=1}
