'use strict';
// W41. Independent public scenes, one joined reader and writer per sequence.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {createHash}=require('node:crypto');
const {setup}=require('../spell-world/cast.cjs');
const {library}=require('./pilot.cjs');
const {derive}=require('../../campaign/spell-access.cjs');
const {open}=require('../../campaign/session-journal40.cjs');
const {bind}=require('../../campaign/spell-journal.cjs');
const {create}=require('../../campaign/spell-session.cjs');
const fly=require('../../campaign/spell-levels/3/fly.cjs');
const counter=require('../../campaign/spell-levels/3/counterspell.cjs');
const handlers=[fly,counter];
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const rules=hash([library.edition,...[__filename,'../../campaign/spell-session.cjs',
  '../../campaign/spell-journal.cjs','../../campaign/spell-replay.cjs','../../campaign/spell-decision.cjs',
  '../../campaign/spell-engine/reactions.cjs','../../campaign/spell-support.cjs',
  '../../campaign/spell-levels/3/fly.cjs','../../campaign/spell-levels/3/counterspell.cjs']
  .map(f=>fs.readFileSync(require.resolve(f),'utf8'))]);
function run(actor,id,rank,kind,seconds){
  const chain=id==='fly',ritual=id==='detect-magic',bonus=id==='healing-word';
  const {state:initial,geometry,other,choice}=setup(chain?'board':'field',actor);
  const mode=ritual?'ritual':'slot';
  const targets=ritual?[]:chain?[actor]:id==='bless'?[actor,other]:[other];
  const request={...choice,id,rank,mode,targets};
  if(chain)initial.counterOffers={[actor]:[other],[other]:[actor]};
  for(const seat of chain?[actor,other]:[actor]){
    const book=chain?['fly','counterspell']:[id];
    geometry.permitted[seat]=book;
    const p=derive(library,{actor:seat,cls:chain||ritual?'wizard':'cleric',level:13,mods:{int:4,wis:4},
      learned:book,prepared:ritual?[]:book,rituals:ritual?book:[]});
    p.components={canSpeak:true,armorProficient:true,freeHands:1,focusTypes:[],
      items:[{id:'kit',owner:seat,type:ritual?'book':'components',quantity:1}]};
    initial.casters[seat]=p;
  }
  Object.assign(initial.units[other],{hp:2,maxHp:80});
  const session=create({library,handlers,geometryFor:()=>geometry,candidates:s=>[{
    choice:{...request,revision:s.revision},target:ritual||chain?'Self':id==='bless'?'Both':'Companion'}]});
  const play=hash([actor,id]).slice(0,32),dir=fs.mkdtempSync(path.join(os.tmpdir(),'spell-sequence-'));
  const expected=structuredClone(initial.casters),trace=[],bindings=[];
  let store,writer,saved,rejected=0,movedRefused=false;
  function reopen(){
    store?.close();store=open(dir);
    writer=bind({store,play,initial,session,library,rules});
  }
  function menu(prefix){
    const view=session.menu(saved,play);
    const a=view.actions.find(a=>a.label.startsWith(prefix));
    assert(a,JSON.stringify(view.actions));
    return view.resolve(view.stamp,a.id);
  }
  // Both IDs are derived from the stored record. Ordinals start at zero.
  function ledger(){
    const {operations,record}=store.read(play).snapshot;
    assert.equal(new Set(operations).size,saved.revision);
    assert.equal(record.events.length,saved.revision);
    return record.events.map(({rolls},i)=>[operations[i],rolls.map(({sides,value},ordinal)=>
      [operations[i],ordinal,sides,value])]);
  }
  const op=()=>play.slice(0,28)+(saved.revision+1).toString(16).padStart(4,'0');
  function deny(command){
    const snapshot=store.read(play);
    let draws=0;
    assert.throws(()=>writer.submit(saved.revision,op(),command,()=>{draws++;return 1}));
    assert.equal(draws,0);
    assert.deepEqual(store.read(play),snapshot);
    rejected++;
    assert.deepEqual(writer.resume(),saved);
  }
  function step(command,debit=null,tape=[]){
    const before=saved.revision,operation=op();
    let n=0;
    saved=writer.submit(before,operation,command,(sides,i)=>{
      assert.equal(i,n);assert.equal(sides,tape[n][0]);return tape[n++][1];
    });
    assert.equal(n,tape.length);
    assert.equal(saved.revision,before+1);
    if(debit)expected[debit[0]].pools['slot-'+debit[1]].remaining--;
    assert.deepEqual(saved.state.casters,expected);
    const ids=ledger();
    assert.deepEqual(ids.at(-1),[operation,tape.map(([d,v],i)=>[operation,i,d,v])]);
    reopen();
    assert.deepEqual(writer.resume(),saved);
    assert.deepEqual(writer.submit(before,operation,structuredClone(command),()=>assert.fail('reroll')),saved);
    assert.deepEqual(ledger(),ids);
    const s=saved.state;
    trace.push([command.kind,s.clock,debit,tape]);
    return s;
  }
  try{
    reopen();saved=writer.start();
    const review=menu(library.lookup(id).name),a=review.ticket.approval;
    assert.deepEqual(review.choice,request);
    assert.deepEqual([a.kind,a.seconds,a.rank,a.pool,a.targets],[kind,seconds,rank,ritual?null:'slot-'+rank,targets]);
    step(review);
    const bad=menu('Confirm');
    bad.ticket.approval.targets=['missing'];
    deny(bad);
    if(!chain&&!ritual){
      const moved=structuredClone(saved.state);
      moved.units[other].position={q:4,r:5,z:0};
      const before=structuredClone(moved);
      assert.throws(()=>session.execute(moved,menu('Confirm'),()=>assert.fail('draw')),/context|Invalid spell target/);
      assert.deepEqual(moved,before);
      movedRefused=true;
    }
    const confirm=menu('Confirm');
    assert.deepEqual(confirm.ticket,review.ticket);
    bindings.push(hash(confirm.ticket).slice(0,12));
    let s=step(confirm,seconds?null:[actor,rank],bonus?[[4,3]]:[]);
    assert.equal(s.turn.actions,bonus?1:0);
    assert.equal(s.turn.bonus,!bonus);
    if(seconds){
      assert.equal(s.pending.remaining,seconds);
      const wait=n=>({kind:'elapsed',revision:saved.state.revision,seconds:n,interrupt:false});
      deny(wait(seconds+1));
      s=step(wait(seconds-1));
      assert.equal(s.pending.remaining,1);
      assert.deepEqual(s.units,initial.units);
      s=step(wait(1),ritual?null:[actor,rank],ritual?[]:[[8,1],[8,2],[8,7],[8,8]]);
      assert.equal(s.pending,null);
      assert.equal(s.clock,seconds);
    }
    if(chain){
      for(const [seat,slot] of [[other,4],[actor,3]]){
        const consider=menu('Counterspell · Slot '+slot);
        assert.equal(consider.cmd.actor,seat);
        step(consider);
        const approved=menu('Confirm');
        assert.deepEqual(approved,consider.cmd);
        bindings.push(hash(approved.approval).slice(0,12));
        s=step(approved,[seat,slot],slot===3?[[20,10]]:[]);
        assert.equal(s.turn.reactions[seat],false);
      }
      assert(!s.interrupt&&fly.airborne(s,actor));
      const [last,first]=s.last.reactions.outcomes;
      assert.deepEqual([last.rank,last.check.total,last.check.dc,last.stopped,first.rank,first.negated],[3,14,14,true,4,true]);
    }else if(bonus||id==='regenerate')assert.equal(s.units[other].hp,bonus?9:35);
    else assert.deepEqual(s.effects.map(e=>[e.spell,e.target]),(ritual?[actor]:targets).map(k=>[id,k]));
    assert.equal(s.last.choice.id,id);
    const draws=ledger().flatMap(([,rolls])=>rolls);
    assert.deepEqual(draws.map(([,i,d,v])=>[d,v]),s.last.rolls.map(r=>[r.sides,r.value]));
    console.log(JSON.stringify({actor,id,bindings,rejected,movedRefused,retries:trace.length,trace,draws,state:hash(s).slice(0,16)}));
  }finally{store?.close();fs.rmSync(dir,{recursive:true,force:true})}
}
console.log(JSON.stringify({rules,columns:['step','clock','debit','rolls'],draws:['operation','ordinal','sides','value']}));
for(const actor of ['hero','ally'])for(const test of [
  ['bless',1,'action',0],['healing-word',1,'bonus',0],['regenerate',7,'minute',60],
  ['detect-magic',1,'action',606],['fly',6,'action',0]
])run(actor,...test);
