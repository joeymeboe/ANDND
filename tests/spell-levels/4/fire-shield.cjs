'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {setup}=require('../../spell-world/cast.cjs');
const {earned}=require('../../dm-spell-earned.cjs');
const {library}=require('../../spell-engine/pilot.cjs');
const {create}=require('../../../campaign/spell-decision.cjs');
const {segment}=require('../../../campaign/spell-replay.cjs');
const {damage}=require('../../../campaign/spell-engine/attacks.cjs');
const Links=require('../../../campaign/spell-engine/links.cjs');
const Focus=require('../../../campaign/spell-focus.cjs');
const Timing=require('../../../game/spell-timing.js');
const H=require('../../../campaign/spell-levels/4/fire-shield.cjs');
const cold=s=>JSON.parse(JSON.stringify(s));
const no=()=>assert.fail('unexpected die');
const die=(sides,i)=>{assert.equal(sides,8);return [4,7][i]};
for(const actor of ['hero','ally']){
  const {caster,record}=earned(actor,H.id);
  assert.equal(record.cls,'wizard');assert.deepEqual(record.ranks,[4,5,6,7]);
  function fixture(rank=4,shield='warm',mode='room'){
    const {state:s,scene,other,geometry,choice}=setup(mode,actor);
    geometry.permitted[actor]=[H.id];
    for(const u of Object.values(s.units))u.place='hall';
    const components={canSpeak:true,freeHands:1,armorProficient:true,focusTypes:[],
      items:[{id:'pouch',owner:actor,type:'components',quantity:1}]};
    s.casters[actor]={...cold(caster),components};
    const q={...choice,id:H.id,rank,targets:[],decision:'shield-choice'};
    s.localChoice={stamp:s.sceneStamp,actor,rank,token:q.decision,reviewed:true,revision:q.revision,spell:H.id,shield};
    return {s,q,scene,other,engine:create(library,scene,[H])};
  }
  function hit(s,attacker){
    return {kind:'attack',target:actor,attacker,stamp:s.sceneStamp,instance:H.active(s,actor).instance,
      revision:s.revision,reviewed:true,serial:6,melee:true,passes:true};
  }
  for(const [shield,resistance,returnType] of [['warm','cold','fire'],['chill','fire','cold']]){
    test(actor+' '+shield+' · paid ranks 4–7, incoming resistance, retaliation and cold replay',()=>{
      for(const mode of ['board','field','room'])for(const rank of record.ranks){
        const {s,q,scene,other,engine}=fixture(rank,shield,mode),before=cold(s);
        const quote=engine.quote(s,q),journal=segment(library,scene,s,[H]);
        const saved=journal.append(journal.begin(),{kind:'confirm',choice:q,quote,replace:null},no);
        const out=journal.restore(cold(saved));
        assert.deepEqual(out,saved.state);assert.deepEqual(s,before);
        assert.equal(out.casters[actor].pools[quote.pool].remaining,s.casters[actor].pools[quote.pool].remaining-1);
        assert.deepEqual(out.casters[actor].components,s.casters[actor].components);
        assert.equal(out.turn.actions,0);assert.equal(Focus.current(out,actor),null);
        assert.equal(H.active(out,actor).rank,rank);assert.equal(H.active(out,actor).until,600);
        assert.deepEqual(H.resist(out,actor),[resistance]);assert.deepEqual(H.resist(out,other),[]);
        assert.deepEqual(H.light(out,actor),{brightFeet:10,dimAdditionalFeet:10});
        const incoming={id:actor};
        damage(out,incoming,{type:resistance,sum:11},{},no);
        assert.equal(incoming.delta.damage,5);
        const event=hit(out,other),staged=cold(out);
        const ret=H.retaliate(out,event,die);
        assert.deepEqual(ret,H.retaliate(staged,event,die));assert.deepEqual(out,staged);
        assert.equal(ret.delta.damage,11);assert.equal(ret.part.type,returnType);
        assert.deepEqual(ret.part.values,[4,7]);assert.equal(ret.rolls.length,2);
        assert.equal(out.units[other].hp,s.units[other].hp-11);
        assert.deepEqual(out.turn,saved.state.turn);assert.deepEqual(out.casters,saved.state.casters);
        assert.throws(()=>H.retaliate(out,event,no),/spell ruling/);
        assert.throws(()=>engine.commit(out,q,quote,null,no));
      }
    });
  }
  test(actor+' · actor-specific binding, component and measured hit refusals',()=>{
    const {s,q,other,engine}=fixture(),quote=engine.quote(s,q);
    for(const patch of [{actor:other},{stamp:'stale'},{reviewed:false},{shield:'chill'},
      {shield:'both'},{shield:['warm']},{rank:5},{revision:9},{spell:'another'}]){
      const bad=cold(s);Object.assign(bad.localChoice,patch);
      assert.throws(()=>engine.commit(bad,q,quote,null,no));
    }
    for(const patch of [{targets:[actor]},{decision:'warm'},{rank:3},{rank:8},{condition:'test'}])
      assert.throws(()=>engine.quote(s,{...q,...patch}));
    for(const patch of [{items:[]},{canSpeak:false},{freeHands:0}]){
      const bad=cold(s);Object.assign(bad.casters[actor].components,patch);
      assert.throws(()=>engine.quote(bad,q));
    }
    const out=engine.commit(s,q,quote,null,no),event=hit(out,other),before=cold(out);
    for(const patch of [{reviewed:false},{stamp:'stale'},{revision:1},{instance:3},{melee:null}])
      assert.throws(()=>H.retaliate(out,{...event,...patch},no),/spell ruling/);
    for(const patch of [{passes:false},{melee:false},{attacker:'guardian'}])
      assert.equal(H.retaliate(out,{...event,...patch},no),null);
    assert.deepEqual(out,before);
    const far=cold(out);far.units[other].place='upper';
    assert.equal(H.retaliate(far,event,no),null);
    const immune=cold(out);immune.units[other].immune=['fire'];
    assert.equal(H.retaliate(immune,event,die).delta.damage,0);
    assert.equal(H.retaliate(out,event,()=>1).delta.damage,2);
    assert.equal(H.retaliate(out,{...event,serial:7},()=>1).delta.damage,2);
    assert.throws(()=>H.retaliate(out,event,no),/spell ruling/);
  });
  test(actor+' · suppression, dismissal, exact expiry and independent concentration',()=>{
    const {s,q,engine}=fixture();
    const original={spell:'detect-magic',caster:actor,target:actor,rank:1,instance:1,
      concentration:true,start:0,until:900};
    s.effects.push(original);
    const out=engine.commit(s,q,engine.quote(s,q),null,no);
    assert.equal(Focus.current(out,actor).instance,1);
    const source=H.active(out,actor),event=hit(out,'guardian');
    const suppress={kind:'suppress',by:'zone',until:40,reviewed:true,revision:out.revision,source};
    const overlap=cold(out);overlap.effects.unshift({...source,instance:1,shield:'chill'});
    assert.deepEqual(H.resist(overlap,actor),['cold']);
    assert.deepEqual(H.resist(Links.event(overlap,suppress,no),actor),['fire']);
    const off=Links.event(out,suppress,no);
    assert.deepEqual(H.resist(off,actor),[]);assert.equal(H.light(off,actor),null);
    assert.equal(H.retaliate(off,{...event,revision:off.revision},no),null);
    const on=Links.advance(off,40);assert.deepEqual(H.resist(on,actor),['cold']);
    assert(H.active(Links.advance(on,559),actor));
    assert.deepEqual(Links.advance(on,560).effects,[original]);
    const end={kind:'dismiss',actor,instance:source.instance,revision:on.revision,stamp:on.sceneStamp,reviewed:true};
    assert.throws(()=>H.dismiss(on,end));
    on.turn=Timing.next(on.turn,actor);
    for(const patch of [{instance:1},{stamp:'old'},{reviewed:false}])assert.throws(()=>H.dismiss(on,{...end,...patch}));
    const done=H.dismiss(on,end);
    assert.equal(done.turn.actions,0);assert.deepEqual(done.casters,on.casters);
    assert.deepEqual(done.effects,[original]);assert.deepEqual(H.resist(done,actor),[]);
    assert.throws(()=>H.dismiss(done,{...end,revision:done.revision}));
  });
}
