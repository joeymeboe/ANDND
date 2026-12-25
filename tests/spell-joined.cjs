// Two independent level-one seats in the synthetic practice yard. The only
// browser substitute is the transport and scene fixture. No player session.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createHash}=require('node:crypto');
const {load}=require('./spell-world/pilot.cjs');
const {library}=require('./spell-engine/pilot.cjs');
const {open}=require('../campaign/session-journal40.cjs');
const {bind}=require('../campaign/spell-journal.cjs');
const {create}=require('../campaign/spell-session.cjs');
const {current}=require('../campaign/spell-focus.cjs');
const bolt=require('../campaign/spell-levels/0/fire-bolt.cjs');
const timing=require('../game/spell-timing.js');
const {advance}=require('../campaign/spell-support.cjs');
const play='a'.repeat(32),sha=v=>createHash('sha256').update(v).digest('hex');
const digest=v=>sha(JSON.stringify(v));
const sources=Object.fromEntries(Object.keys(require.cache).filter(f=>f.startsWith(path.resolve(__dirname,'..')+'/')&&
  /\/(?:spell[^/]*|session-journal40|spell-[^/]+\/[^/]+|spell-levels\/0\/fire-bolt)\.(cjs|js)$/.test(f))
  .sort().map(f=>[path.relative(path.resolve(__dirname,'..'),f),sha(fs.readFileSync(f))]));
const rules=digest([library.edition,sources]);
const noRoll=()=>assert.fail('second draw');
function setup(cleric,hidden=true){
  const board=load(cleric,'board',hidden),field=load(cleric,'field',hidden);
  const {state:initial,other:wizard}=board;
  initial.sceneStamp='yard.1';
  function geometryFor(s){
    const g=s.context==='board'?board.geometry:field.geometry;
    return {...g,stamp:'yard.1',actor:s.turn.active,
      permitted:{[cleric]:['bless','guidance','resistance'],[wizard]:['fire-bolt','detect-magic']}};
  }
  function candidates(s){
    const actor=s.turn.active;
    const offer=(id,mode,targets,target)=>({target,choice:{schema:1,actor,revision:s.revision,
      id,provider:'class',mode,rank:mode==='cantrip'?0:1,targets,trigger:null}});
    if(s.context==='board'){
      if(actor===cleric)return [offer('bless','slot',[cleric,wizard],'Both adventurers')];
      return [offer('fire-bolt','cantrip',['unseen'],'Hidden actor'),
        offer('fire-bolt','cantrip',['guardian'],'Guardian'),offer('fire-bolt','cantrip',['book'],'Scenery only')];
    }
    if(actor===wizard)return [offer('detect-magic','ritual',[],'Self')];
    return [offer('guidance','cantrip',[cleric],'Self'),offer('resistance','cantrip',[cleric],'Self')];
  }
  // Fixture-only encounter order. The ritual clock remains a trusted host
  // event. A phone request can never supply elapsed time or choose the actor.
  function transitions(s){
    if(s.turn.actions)return [];
    if(s.context==='board')return s.turn.active===cleric?[{key:'turn',label:'End turn'}]:
      s.units.guardian.hp===0?[{key:'leave',label:'Leave the encounter'}]:[];
    return s.turn.active===cleric?[{key:'next',label:'Next action'},{key:'switch',label:'Control wizard'}]:[];
  }
  function transition(s,key){
    if(key!=='turn')advance(s,6);
    if(key==='leave')s.context='field';
    s.turn=timing.next(s.turn,key==='turn'||key==='switch'?wizard:cleric);
    s.revision++;
    return s;
  }
  const session=create({library,geometryFor,handlers:[bolt],candidates,transitions,transition});
  return {initial,session,cleric,wizard};
}
function fixture(dir,cleric,hidden=true){
  const {initial,session,wizard}=setup(cleric,hidden);
  const traces=[],rolls=[];
  let store,writer,snapshot;
  function restart(){
    store?.close();store=open(dir);
    writer=bind({store,play,library,initial,session,rules});
  }
  restart();
  snapshot=writer.start();
  function draw(sides){
    const [size,value]=[[20,20],[4,3],[10,7],[10,8]][rolls.length]||[];
    assert.equal(sides,size);
    rolls.push([size,value]);return value;
  }
  function view(){
    const {state:s,revision}=snapshot,actor=s.turn.active;
    const {actions,stamp}=session.menu(snapshot,play),unit=s.units[actor],isCleric=actor===cleric;
    const focus=current(s,actor),effects=[];
    if(focus&&!focus.pending){
      const e=s.effects.find(e=>e.instance===focus.instance);
      effects.push(library.lookup(e.spell).name+' · concentrating · '+(e.until-s.clock)+'s left');
    }
    const sheet={level:1,creator:2,origin:'Practice party',hitDice:1,hitDie:isCleric?8:6,
      hp:unit.hp,max:unit.maxHp,ac:unit.ac,loadHundredths:0,capacity:100,copper:0,
      counters:[],cantrips:[],features:[],effects,skills:[],equipment:[],carried:[],
      prepared:isCleric?['bless','cure-wounds']:[],slots:[s.casters[actor].pools['slot-1'].remaining],maxSlots:[2]};
    const v={revision,actor,actions,stamp,sheet,place:'Practice yard',name:isCleric?'Aster':'Elara',
      role:isCleric?'Cleric':'Wizard',pending:!!s.review||!!s.pending,encounter:s.context==='board',
      bag:[],facts:[],journal:[],text:s.pending?'Ritual in progress.':effects[0]||'Choose a spell or action.'};
    assert.doesNotMatch(JSON.stringify(v),/unseen|Hidden actor|Scenery only|binding|cover|approval|sceneStamp/);
    return v;
  }
  function resume(){
    const before=view();restart();
    const after=writer.resume();
    assert.deepEqual(after,snapshot);
    snapshot=after;
    assert.deepEqual(view(),before);
    return before;
  }
  function step(command,operation){
    const index=snapshot.revision;
    snapshot=writer.submit(index,operation,command,draw);
    const {state:s}=snapshot;
    traces.push({step:command.kind,revision:index+1,game:s.revision,actor:s.turn.active,
      slots:[cleric,wizard].map(id=>s.casters[id].pools['slot-1'].remaining),clock:s.clock,
      focus:[cleric,wizard].map(id=>current(s,id)?.spell??null),dice:rolls.length,
      state:digest(s),view:digest(view())});
  }
  const op=()=>String(snapshot.revision+1).padStart(32,'0');
  function choose(stamp,id,operation=op()){
    const command=session.menu(snapshot,play).resolve(stamp,id);
    step(command,operation);
    return command;
  }
  function tap(label){
    const v=view(),a=v.actions.find(x=>x.label.startsWith(label));
    assert(a,'No '+label+' in '+JSON.stringify(v.actions));
    choose(v.stamp,a.id);
  }
  const elapsed=(seconds,interrupt=false)=>step({kind:'elapsed',seconds,interrupt,revision:snapshot.state.revision},op());
  return {traces,rolls,view,resume,choose,tap,elapsed,wizard,cleric,state:()=>snapshot.state,
    close:()=>store.close(),reject(cmd){assert.throws(()=>writer.submit(snapshot.revision,op(),cmd,noRoll));resume()}};
}
function sequence(h,breaks,interrupt=false){
  const {tap,state,resume,cleric,wizard}=h;
  const verify=()=>{if(breaks)resume()};
  const saved=structuredClone(state()),first=h.view();
  tap('Bless');verify();tap('Cancel');assert.deepEqual(state(),saved);
  assert.throws(()=>h.choose(first.stamp,first.actions[0].id));
  h.reject({kind:'confirm',choice:{id:'bless'}});
  tap('Bless');tap('Confirm');verify();
  assert.equal(state().casters[cleric].pools['slot-1'].remaining,1);
  assert.deepEqual(state().effects.map(e=>e.target),[cleric,wizard]);
  tap('End turn');tap('Fire Bolt');verify();tap('Confirm');verify();
  assert.equal(state().units.guardian.hp,0);
  assert.equal(state().last.events[0].attack.crit,true);
  assert.equal(current(state(),cleric).spell,'bless');
  assert.deepEqual(h.rolls,[[20,20],[4,3],[10,7],[10,8]]);
  tap('Leave');tap('Guidance');tap('Confirm');tap('Next');
  const after=structuredClone(state());
  tap('Resistance');verify();tap('Keep Guidance');assert.deepEqual(state(),after);
  tap('Resistance');tap('Confirm');verify();
  assert.equal(current(state(),cleric).spell,'resistance');
  tap('Control');tap('Detect Magic');tap('Confirm');verify();
  assert.equal(state().pending.remaining,606);
  h.elapsed(300);verify();
  assert.equal(state().pending.remaining,306);
  h.elapsed(interrupt?0:306,interrupt);verify();
  assert.equal(state().pending,null);
  assert.equal(current(state(),wizard)?.spell,interrupt?undefined:'detect-magic');
  assert.equal(current(state(),cleric),null);
  assert.deepEqual([cleric,wizard].map(id=>state().casters[id].pools['slot-1'].remaining),[1,2]);
  return h.traces;
}
if(require.main===module){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-spell-pair-'));
  const run=(name,seat,fn,hidden=true)=>{
    const h=fixture(path.join(root,name+seat),seat,hidden);
    try{return fn(h)}finally{h.close()}
  };
  try{
    for(const seat of ['hero','ally']){
      const control=run('control',seat,h=>sequence(h,false));
      assert.deepEqual(run('restart',seat,h=>sequence(h,true)),control);
      run('interrupted',seat,h=>sequence(h,true,true));
      const preview=h=>{h.tap('Bless');h.tap('Confirm');h.tap('End');const v=h.view();h.tap('Fire Bolt');return [v,h.view()]};
      assert.deepEqual(run('hidden',seat,preview),run('clear',seat,preview,false));
      console.log('PASS',seat,control.length,'decisions, same review, payment, critical with Bless, Keep/Replace, interrupted and finished rituals');
    }
  }finally{fs.rmSync(root,{force:true,recursive:true})}
}
module.exports={play,sources,rules,fixture,sequence,digest};
