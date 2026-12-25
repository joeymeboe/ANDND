'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const {setup}=require('../../spell-world/cast.cjs');
const {earned}=require('../../dm-spell-earned.cjs');
const {library,pilot,scene}=require('../../spell-engine/pilot.cjs');
const {create}=require('../../../campaign/spell-decision.cjs');
const {segment}=require('../../../campaign/spell-replay.cjs');
const {advance}=require('../../../campaign/spell-support.cjs');
const {options}=require('../../../campaign/spell-options.cjs');
const conditions=require('../../../campaign/spell-engine/conditions.cjs');
const charm=require('../../../campaign/spell-levels/4/charm-monster.cjs');
const counter=require('../../../campaign/spell-levels/3/counterspell.cjs');
const cold=x=>JSON.parse(JSON.stringify(x));
const no=()=>assert.fail('unexpected draw');
for(const actor of ['hero','ally']){
  const {caster,record}=earned(actor,charm.id);
  assert.equal(record.cls,'wizard');
  assert.equal(record.acquired,7);
  assert.deepEqual(record.ranks,[4,5,6,7]);
  function fixture(rank=4,context){
    const f=context?setup(context,actor):pilot(actor),s=f.state;
    const view=f.scene??scene;
    if(context)f.geometry.permitted[actor]=[charm.id];
    s.sceneStamp??='test.1';
    s.casters[actor]={...cold(caster),components:{freeHands:1,armorProficient:true,
      canSpeak:true,items:[],focusTypes:[]}};
    if(!context){
      s.units.first={...cold(s.units.guardian),position:{q:5,r:0}};
      s.units.last={...cold(s.units.guardian),position:{q:6,r:0}};
    }
    for(const u of Object.values(s.units))Object.assign(u,{saves:{wis:2},conditionImmunities:[]});
    const targets=[f.other,'guardian','first','last'].slice(0,context?1:rank-3);
    const fighting=Object.fromEntries(Object.keys(s.units).map(k=>[k,k!==f.other]));
    s.charmCombat={actor,stamp:s.sceneStamp,revision:s.revision,fighting};
    const q={...f.choice,id:charm.id,rank,targets};
    return {s,q,view,other:f.other,engine:create(library,view,[charm])};
  }
  function cast({s,q,view,engine},...dice){
    const before=cold(s),quote=engine.quote(s,q);
    const label=options({library,plans:()=>[]}).present(s,engine.plan(s,q),'Selected creature');
    assert.match(label,/Up to 1 h/);
    assert(!/fighting|immun|companion|friendly|hostile|advantage|observer/i.test(label+JSON.stringify(quote)));
    assert.equal(quote.replace,null);
    const journal=segment(library,view,s,[charm]);
    const command={kind:'confirm',choice:q,quote,replace:null};
    const saved=journal.append(journal.begin(),command,(sides,i)=>{
      assert.equal(sides,20);return dice[i];
    });
    assert.deepEqual(saved.events[0].rolls,dice.map(value=>({sides:20,value})));
    const out=journal.restore(cold(saved)),paid=cold(s.casters);
    paid[actor].pools[quote.pool].remaining--;
    assert.deepEqual(saved.state,out);
    assert.deepEqual(out.casters,paid);
    assert.equal(out.turn.actions,0);
    assert.deepEqual(out.units,s.units);
    assert.deepEqual(before,s);
    return out;
  }
  for(const context of ['board','room','field'])test(actor+' '+context+' · all ranks, cold expiry and private recognition',()=>{
    for(const rank of record.ranks){
      const f=fixture(rank,context),{other}=f;
      const out=cast(f,14);
      assert.equal(out.last.events[0].save.total,16);
      assert(charm.friendly(out,other,actor));
      assert(!charm.friendly(out,other,'guardian'));
      assert.equal(out.effects[0].concentration,false);
      const suspended=cold(out);
      suspended.effects[0].suppressed=true;
      assert(!charm.friendly(suspended,other,actor));
      assert.deepEqual(charm.remembered(suspended,other),[]);
      advance(out,3599);
      assert(charm.friendly(out,other,actor));
      assert.deepEqual(charm.remembered(out,other),[]);
      const expired=cold(out);
      advance(expired,1);
      assert(!charm.friendly(expired,other,actor));
      assert.deepEqual(charm.remembered(cold(expired),other),[{caster:actor,instance:2}]);
      for(const witness of [actor,'guardian'])assert.deepEqual(charm.remembered(expired,witness),[]);
    }
  });
  test(actor+' · full group capacity, pairwise distance, individual advantages, saves and immunity',()=>{
    for(const rank of record.ranks){
      const f=fixture(rank),{s,q,engine}=f;
      assert.throws(()=>engine.quote(s,{...q,targets:[...q.targets,actor]}));
      const out=cast(f,14,...Array(2*(rank-4)).fill(14));
      assert.deepEqual(out.effects.map(e=>e.target),q.targets);
    }
    const f=fixture(7),{s,q,other,engine}=f;
    s.units.first.conditionImmunities=['charmed'];
    s.units.last.saveModifiers={wis:{disadvantage:1}};
    const out=cast(f,14,1,15,5,6,14);
    assert.deepEqual(out.last.events.map(e=>e.save.die),[[14],[1,15],[5,6],[14]]);
    assert(out.last.events[1].save.passes&&out.last.events[2].immune);
    assert.deepEqual(out.effects.map(e=>e.target),[other,'last']);
    conditions.remove(out,other,out.effects[0].conditionId);
    assert.deepEqual(charm.remembered(cold(out),other),[{caster:actor,instance:2}]);
    assert(charm.friendly(out,'last',actor));
    advance(out,3600);
    for(const key of ['guardian','first',actor])assert.deepEqual(charm.remembered(out,key),[]);
    s.units.guardian.position.q=-1; // Within 30 feet of origin and first recipient, 35 from last.
    assert.throws(()=>engine.quote(s,q));
  });
  test(actor+' · trusted caster or companion harm ends only that recipient, unrelated acts preserve the spell',()=>{
    const f=fixture(5),{other}=f;
    const out=cast(f,14,1,2);
    const authority={actor,target:'guardian',instance:2,caster:actor,stamp:out.sceneStamp,
      revision:out.revision,harmful:true,companion:false};
    for(const patch of [{},{actor:other,companion:true},{actor:other},{harmful:false}]){
      const e={...authority,...patch},s={...cold(out),charmHarm:e};
      const before=cold(s),done=charm.harm(s),ended=e.harmful&&(e.actor===actor||e.companion);
      assert.deepEqual(s,before);
      assert.equal(charm.friendly(done,'guardian',actor),!ended);
      assert(charm.friendly(done,other,actor));
      assert.deepEqual(charm.remembered(done,'guardian'),ended?[{caster:actor,instance:2}]:[]);
      assert.deepEqual(charm.remembered(done,other),[]);
      assert.throws(()=>charm.harm({...done,charmHarm:e}));
    }
    assert.throws(()=>charm.harm(out));
    for(const patch of [{instance:3},{stamp:'old'},{actor:'absent'},{companion:null},
      {harmful:null},{target:actor},{caster:other}])
      assert.throws(()=>charm.harm({...out,charmHarm:{...authority,...patch}}));
  });
  test(actor+' · absent or stale host facts, unauthorized input and ineligible targets cannot spend or roll',()=>{
    const {s,q,engine,other}=fixture();
    const quote=engine.quote(s,q);
    let draws=0;
    const deny=(state,choice=q)=>{
      const before=cold(state);
      assert.throws(()=>engine.commit(state,choice,quote,null,()=>{draws++;return 1}));
      assert.deepEqual(state,before);
    };
    for(const patch of [{decision:'fight'},{condition:'charmed'},{fighting:true},{targets:[other,other]}])
      deny(s,{...q,...patch});
    for(const change of [x=>delete x.charmCombat,x=>x.charmCombat.revision++,x=>x.charmCombat.actor=other,
      x=>x.charmCombat.stamp='old',x=>delete x.charmCombat.fighting[other],x=>x.charmCombat.fighting[other]=true,
      x=>x.units[other].conditionImmunities=['charmed'],x=>x.units[other].position.q=7,x=>x.units[other].dead=true,
      x=>x.units[other].hidden=true,x=>x.units[other].kind='object',x=>x.casters[actor].components.freeHands=0,
      x=>x.casters[actor].components.canSpeak=false,x=>x.casters[actor].grants=[],
      x=>x.effects.push({spell:charm.id,target:other,start:0,until:3600})]){
      const bad=cold(s);change(bad);deny(bad);
    }
    assert.equal(draws,0);
  });
  test(actor+' · a paid counter leaves no memory, passing resolves one approved save',()=>{
    const {s,q,view,other}=fixture();
    const otherCaster=earned(other,counter.id).caster;
    s.casters[other]={...cold(otherCaster),components:s.casters[other].components};
    s.counterOffers={[other]:[actor]};
    const engine=create(library,view,[charm,counter]);
    const waiting=engine.commit(s,q,engine.quote(s,q),null,no);
    assert(waiting.interrupt&&!waiting.charmHistory);
    const offers=engine.offers(waiting);
    const blocked=engine.respond(cold(waiting),offers.find(x=>x.approval?.rank===4),no);
    assert(blocked.last.countered&&!blocked.charmHistory);
    assert.equal(blocked.casters[actor].pools['slot-4'].remaining,s.casters[actor].pools['slot-4'].remaining-1);
    const pass=offers.find(x=>x.kind==='pass');
    const live=engine.respond(cold(waiting),pass,()=>14);
    assert(charm.friendly(live,other,actor));
    assert.deepEqual(live.casters,waiting.casters);
    const stale=cold(waiting);stale.charmCombat.fighting[other]=true;
    assert.throws(()=>engine.respond(stale,pass,no));
  });
}
