// knowledge-r11. Public disposable rules and a trusted offer table only.
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {library,scene}=require('./pilot.cjs');
const {setup,cold,view}=require('../spell-world/knowledge.cjs');
const {derive}=require('../../campaign/spell-access.cjs');
const {create}=require('../../campaign/spell-decision.cjs');
const {segment}=require('../../campaign/spell-replay.cjs');
const {dialogue}=require('../../campaign/spell-engine/dialogue.cjs');
const sending=require('../../campaign/spell-levels/3/sending.cjs');
const dead=require('../../campaign/spell-levels/3/speak-with-dead.cjs');
const counter=require('../../campaign/spell-levels/3/counterspell.cjs');
const decision='offer-a',message='Meet by the gate.',answer='I will wait.',fact='The gate was blue.';
const never=()=>assert.fail('unexpected die');
function fixture(actor,rule,rank=3){
  const {s,other}=setup(actor),target=rule===sending?other:'guardian';
  for(const id of [actor,other]){
    const spells=id===actor?[sending.id,dead.id]:[counter.id];
    const profile=id===actor?{cls:'cleric',mods:{wis:4}}:{cls:'wizard',mods:{int:4}};
    s.casters[id]={...derive(library,{actor:id,level:13,learned:spells,prepared:spells,...profile}),
      components:s.casters[id].components};
  }
  s.units[actor].familiar=[other];
  Object.assign(s.units.guardian,{position:{q:0,r:2},dead:true,hp:0,diedAt:90,hasMouth:true,languages:['common']});
  const contact={authorized:true,crossPlane:false,messages:{first:message,second:'Go north.'},
    replies:{first:{yes:answer},second:{yes:'Understood.'}}};
  const room={actor,stamp:'room',target:'guardian',clear:true,feet:10,canAsk:true,hearers:[actor]};
  const authority=rule===sending?{contacts:{[actor]:{[other]:contact}}}:room;
  const offer={actor,subjects:[target],spell:rule.id,stamp:'room',rank,option:'first',authority};
  const lookup=state=>({[decision]:{revision:state.revision,...offer}});
  const handlers=[dialogue(rule,lookup),counter];
  const engine=create(library,scene,handlers);
  const q={schema:1,revision:s.revision,actor,targets:[target],decision,id:rule.id,rank,
    mode:'slot',provider:'class',trigger:null};
  return {s,other,engine,handlers,q,offer,contact,room};
}
function reject({s,q,engine},approval){
  const before=structuredClone(s);
  let draws=0;
  assert.throws(()=>engine.commit(s,q,approval??engine.quote(s,q),null,()=>{draws++;return 6}));
  assert.equal(draws,0);
  assert.deepEqual(s,before);
}
function cast(f,planar){
  const {s,q,engine,handlers}=f,before=structuredClone(s);
  const quote=engine.quote(s,q);
  assert.deepEqual(engine.quote(s,q),quote);
  assert.equal(quote.decision,decision);
  assert.equal(quote.material,null);
  assert(!JSON.stringify(quote).includes(message));
  assert.deepEqual(s,before);
  const reader=segment(library,scene,s,handlers);
  const cmd={kind:'confirm',choice:q,quote,replace:null};
  const saved=reader.append(reader.begin(),cmd,(sides,index)=>{
    assert.equal(sides,100);assert.equal(index,0);assert.notEqual(planar,undefined);
    return planar;
  });
  const out=saved.state,paid=structuredClone(s.casters);
  paid[q.actor].pools['slot-'+q.rank].remaining--;
  assert.deepEqual(out.casters,paid);
  assert.equal(out.revision,s.revision+1);
  assert.equal(out.turn.actions,0);
  assert.deepEqual(out.last.choice,q);
  assert.deepEqual(out.last.rolls,planar===undefined?[]:[{sides:100,value:planar}]);
  assert.deepEqual(saved.events[0].rolls,out.last.rolls);
  assert(!JSON.stringify(out.last).includes(message));
  assert.deepEqual(reader.restore(cold(saved)),out);
  assert.deepEqual(s,before);
  reject({...f,s:out},quote);
  return out;
}
for(const actor of ['hero','ally']){
  test(actor+' · Sending uses a paid decision and one reviewed reply',()=>{
    for(const rank of [3,4,5,6,7]){
      const f=fixture(actor,sending,rank),{other,offer}=f,out=cast(f);
      const next=out.last.continuation;
      assert.deepEqual(next,{kind:'reply',actor:other,instance:'cast-2',subject:other,decision});
      for(const k of [actor,other])assert.deepEqual(view(out,k).memories,[message]);
      assert.deepEqual(view(out,'guardian').memories,[]);
      const reply={actor:other,instance:next.instance,stamp:'room',revision:out.revision,option:'yes'};
      const respond=(s,patch)=>sending.reply(s,{...reply,...patch},offer.authority);
      assert.throws(()=>respond(out,{actor}));
      assert.throws(()=>respond(out,{option:'unreviewed'}));
      assert.throws(()=>respond({...out,clock:106}));
      const done=respond(cold(out));
      for(const k of [actor,other])assert.deepEqual(view(done,k).memories,[message,answer]);
      assert.deepEqual(done.casters,out.casters);
      assert.throws(()=>respond(done,{revision:done.revision}));
    }
  });
  test(actor+' · paid planar outcomes bind a single d100 including the failure boundary',()=>{
    for(const n of [5,6]){
      const f=fixture(actor,sending);
      f.contact.crossPlane=true;
      f.contact.recognition='A familiar voice.';
      f.s.units[f.other].familiar=[actor];
      const out=cast(f,n);
      assert.deepEqual(view(out,actor).memories,[message]);
      assert.deepEqual(view(out,f.other).memories,n===5?[]:[message,f.contact.recognition]);
      assert(!JSON.stringify(out.last).includes(f.contact.recognition));
      assert.equal(out.last.continuation?.kind??null,n===5?null:'reply');
      if(n===5)assert.equal(out.last.continuation,null);
    }
  });
  test(actor+' · guardian questions require the paid conversation, time and reviewed life memories',()=>{
    const book={life:{guardian:{hostile:false,enemies:[],questions:{gate:{language:'common',answer:'blue'}},
      memories:{blue:{words:fact,inLife:true,observedAt:89,language:'common'}}}}};
    for(const rank of [3,4,5,6,7]){
      const f=fixture(actor,dead,rank),out=cast(f);
      assert.deepEqual(out.last.continuation,{kind:'question',actor,subject:'guardian',instance:'cast-2',decision});
      assert.deepEqual(view(out,actor).memories,[]);
      const ask=(s,patch)=>dead.ask(s,{actor,instance:'cast-2',revision:s.revision,
        stamp:'room',option:'gate',...patch},book,f.room);
      assert.throws(()=>ask(out,{actor:f.other}));
      assert.throws(()=>ask(out,{option:'unknown'}));
      assert.throws(()=>ask({...out,clock:700}));
      let done=out;
      for(let i=0;i<5;i++)done=ask(cold(done));
      assert.deepEqual(view(done,actor).memories,[fact]);
      assert.deepEqual(view(done,f.other).memories,[]);
      assert.deepEqual(done.casters,out.casters);
      assert.throws(()=>ask(done));
    }
    const locked=fixture(actor,dead);
    locked.s.corpseAttempts={guardian:99};
    assert.equal(cast(locked).last.continuation,null);
  });
  test(actor+' · no player text, wrong subject, stale authority or unregistered decision',()=>{
    for(const rule of [sending,dead]){
      const f=fixture(actor,rule),{s,q,engine,other}=f;
      reject({...f,engine:create(library,scene,[counter])});
      for(const patch of [{message:'unreviewed'},{option:'first'},{decision:'unknown'},{decision:undefined},
        {targets:[rule===dead?other:'guardian']},{targets:[...q.targets,actor]}])reject({...f,q:{...q,...patch}});
      for(const patch of [{stamp:'yard'},{revision:s.revision+1},{actor:other},{subjects:[actor]},{rank:4}]){
        const x=fixture(actor,rule);
        Object.assign(x.offer,patch);reject(x);
      }
      const approval=engine.quote(s,q);
      s.casters[actor].pools['slot-3'].remaining=0;
      reject(f,approval);
    }
    for(const change of [f=>f.offer.option='second',f=>f.contact.messages.first='Wait downstairs.']){
      const f=fixture(actor,sending),approval=f.engine.quote(f.s,f.q);
      change(f);
      assert.notEqual(f.engine.quote(f.s,f.q).binding,approval.binding);
      reject(f,approval);
    }
    for(const change of [f=>f.contact.authorized=false,f=>f.s.units[actor].familiar=[],f=>f.offer.option='unknown']){
      const f=fixture(actor,sending);change(f);reject(f);
    }
    const incomplete=fixture(actor,sending);
    incomplete.contact.crossPlane=true;
    incomplete.s.units[incomplete.other].familiar=[actor];
    assert.throws(()=>incomplete.engine.quote(incomplete.s,incomplete.q));
    reject(incomplete);
    for(const change of [f=>f.room.feet=11,f=>f.room.clear=false,f=>f.s.units.guardian.position.r=3,
      f=>f.s.units.guardian.hasMouth=false,f=>f.s.units.guardian.type='undead']){
      const f=fixture(actor,dead);change(f);reject(f);
    }
  });
  test(actor+' · a countered cast pays but grants no dialogue, an expired reaction resolves once',()=>{
    for(const rule of [sending,dead]){
      const {s,other,engine,q}=fixture(actor,rule);
      s.counterOffers={[other]:[actor]};
      const pending=engine.commit(s,q,engine.quote(s,q),null,never);
      assert(pending.interrupt);
      assert.equal(pending.casters[actor].pools['slot-3'].remaining,2);
      assert(!pending.conversations&&!pending.witnesses);
      const offers=engine.offers(pending);
      const veto=offers.find(x=>x.approval?.rank===3);
      assert(veto);
      const stopped=engine.respond(cold(pending),veto,never);
      assert(stopped.last.countered);
      assert(!stopped.last.continuation&&!stopped.conversations&&!stopped.witnesses&&!stopped.corpseAttempts);
      for(const k of [actor,other])assert.equal(stopped.casters[k].pools['slot-3'].remaining,2);
      const expiry={...offers.find(x=>x.kind==='pass'),kind:'expire'};
      const done=engine.respond(cold(pending),expiry,never);
      assert.deepEqual(done.casters,pending.casters);
      assert.equal(done.last.continuation.instance,'cast-3');
      assert.throws(()=>engine.respond(done,expiry,never));
    }
  });
  test(actor+' · a suspended offer stays sealed, then a failed counter precedes the planar roll',()=>{
    const {s,other,engine,q,contact,offer}=fixture(actor,sending,4);
    contact.crossPlane=true;
    s.counterOffers={[other]:[actor]};
    const pending=engine.commit(s,q,engine.quote(s,q),null,never);
    const commands=engine.offers(pending),before=structuredClone(pending);
    offer.option='second';
    let calls=0;
    assert.throws(()=>engine.respond(pending,commands.find(x=>x.kind==='pass'),()=>{calls++;return 6}));
    assert.equal(calls,0);
    assert.deepEqual(pending,before);
    offer.option='first';
    const tape=[{sides:20,value:9},{sides:100,value:6}];
    const done=engine.respond(cold(pending),commands.find(x=>x.approval?.rank===3),(sides,i)=>{
      assert.equal(i,calls++);
      assert.equal(sides,tape[i].sides);
      return tape[i].value;
    });
    assert.equal(calls,2);
    assert.deepEqual(done.last.rolls,tape);
    assert.equal(done.last.continuation.instance,'cast-3');
    assert.deepEqual(view(done,other).memories,[message]);
    assert.equal(done.casters[actor].pools['slot-4'].remaining,2);
    assert.equal(done.casters[other].pools['slot-3'].remaining,2);
  });
}
