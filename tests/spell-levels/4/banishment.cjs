'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {setup}=require('../../spell-world/cast.cjs');
const {grant}=require('../../spell-world/authority.cjs');
const {p,rail}=require('../../spell-world/geometry.cjs');
const {library}=require('../../spell-engine/pilot.cjs');
const {earned}=require('../../dm-spell-earned.cjs');
const {create}=require('../../../campaign/spell-decision.cjs');
const {segment}=require('../../../campaign/spell-replay.cjs');
const {open}=require('../../../campaign/spell-world/cast.cjs');
const Focus=require('../../../campaign/spell-focus.cjs');
const Links=require('../../../campaign/spell-engine/links.cjs');
const Conditions=require('../../../campaign/spell-engine/conditions.cjs');
const Timing=require('../../../game/spell-timing.js');
const counter=require('../../../campaign/spell-levels/3/counterspell.cjs');
const h=require('../../../campaign/spell-levels/4/banishment.cjs');
const cold=x=>JSON.parse(JSON.stringify(x));
const no=()=>assert.fail('unexpected draw');
const roll=values=>(d,i)=>{assert.equal(d,20);assert(i<values.length);return values[i]};
const site=(cells,plane)=>({authorized:true,plane,cells,links:[],landingOrder:cold(cells),landingComplete:true});
const release=(s,actor)=>Focus.resolve(s,{revision:s.revision,instance:2,actor,reason:'release'},no);
function foreign(s,k,where=1){
  s.units[k].nativePlane='remote';
  s.units[k].nativeAnchor={reviewed:true,place:'home',position:p(where,0)};
}
function select(f,ids){
  f.s.localChoice.subjects=ids.slice();
  f.q.targets=ids.slice();
}
function fixture(actor='hero',rank=4,mode='room'){
  const {state:s,other,geometry,scene,choice}=setup(mode,actor);
  const place=geometry.id;
  s.casters[actor]=grant(actor,h.id);
  geometry.permitted[actor]=[h.id];
  for(const u of Object.values(s.units))Object.assign(u,{place,nativePlane:'material',saves:{cha:2},conditionImmunities:[]});
  s.places={[place]:site(scene(s,actor).cells,'material'),home:site(rail(5),'remote')};
  s.localChoice={stamp:s.sceneStamp,actor,rank,spell:h.id,token:'approved',reviewed:true,
    revision:s.revision,place,subjects:[other]};
  const q={...choice,id:h.id,decision:'approved',rank,targets:[other]};
  const handlers=[h,counter];
  return {actor,other,s,q,place,scene,geometry,handlers,engine:create(library,scene,handlers),
    reader:open(library,()=>geometry,handlers)};
}
function cast({actor,s,q,scene,handlers,reader},...dice){
  const before=cold(s),ticket=reader.quote(s,q),quote=ticket.approval;
  assert(!/material-plane|remote|native|anchor|demiplane|transit|landing|home|position|incapacitated/i.test(JSON.stringify(quote)));
  const out=reader.confirm(s,q,ticket,quote.replace,roll(dice));
  const journal=segment(library,scene,s,handlers);
  const cmd={kind:'confirm',choice:q,quote,replace:quote.replace};
  const saved=journal.append(journal.begin(),cmd,roll(dice));
  assert.deepEqual(saved.state,out);
  assert.deepEqual(journal.restore(cold(saved)),out);
  assert.deepEqual(saved.events[0].rolls,dice.map(value=>({sides:20,value})));
  assert.deepEqual(s,before);
  const paid=cold(s.casters);paid[actor].pools[quote.pool].remaining--;
  assert.deepEqual(out.casters,paid);
  assert.equal(out.turn.actions,0);
  assert.throws(()=>journal.append(saved,cmd,no));
  return out;
}
for(const actor of ['hero','ally']){
  const {record}=earned(actor,h.id);
  assert.equal(record.cls,'wizard');
  assert.deepEqual(record.ranks,[4,5,6,7]);
  for(const mode of ['board','room','field'])test(actor+' '+mode+' · ranks 4–7, native, foreign, save and cold return',()=>{
    for(const rank of record.ranks)for(const remote of [false,true]){
      const f=fixture(actor,rank,mode),{s,other,scene}=f;
      if(remote)foreign(s,other);
      s.effects.push({spell:'guidance',rank:0,caster:other,target:other,instance:1,start:0,until:60,concentration:true});
      const resisted=cast(f,15);
      assert.deepEqual(resisted.units,s.units);
      assert(!resisted.banishmentTransit);
      assert(!Focus.current(resisted,actor));
      assert.equal(Focus.current(resisted,other).spell,'guidance');
      const out=cast(f,14),u=out.units[other];
      assert.equal(out.last.events[0].save.total,16);
      assert.equal(Focus.current(out,actor).instance,2);
      assert.equal(!!Focus.current(out,other),remote);
      assert.equal(Conditions.traits(out,other).incapacitated,!remote);
      assert(!scene(out,actor).entities.some(e=>e.id===other));
      if(remote){assert.equal(u.place,'home');assert.deepEqual(u.position,p(1,0))}
      else assert(!Object.hasOwn(u,'position'));
      const last=Links.advance(cold(out),59);
      assert.deepEqual(last.units[other],u);
      const early=release(cold(last),actor);
      assert.deepEqual(early.units[other],s.units[other]);
      assert.equal(!!Focus.current(early,other),remote);
      assert(!early.banishmentTransit);
      const expired=Links.advance(cold(last),1),jump=Links.advance(cold(out),90);
      for(const end of [expired,jump]){
        assert(!end.banishmentTransit);
        assert(!Focus.current(end,actor));
        assert(!Conditions.traits(end,other).incapacitated);
        assert.deepEqual(end.units[other],remote?u:s.units[other]);
        assert.deepEqual(h.reconcile(end),end);
      }
    }
  });
  test(actor+' · rank limits, simultaneous saves and target-specific dispel',()=>{
    for(const rank of record.ranks){
      const f=fixture(actor,rank),{s,q,geometry,other,engine}=f;
      s.units.first={...cold(s.units.guardian),position:p(3,2)};
      s.units.last={...cold(s.units.guardian),position:p(4,5)};
      geometry.observers[actor].ids.push('first','last');
      foreign(s,'guardian');foreign(s,'last');
      const names=[other,'guardian','first','last',actor];
      select(f,names.slice(0,rank-2));assert.throws(()=>engine.quote(s,q));
      select(f,names.slice(0,rank-3));
      const out=cast(f,...q.targets.map(()=>1));
      assert.deepEqual(out.effects.map(e=>e.target),q.targets);
      if(rank===7){
        assert.deepEqual(out.units.guardian.position,p(1,0));
        assert.deepEqual(out.units.last.position,p(0,0));
        const event={kind:'dispel',reviewed:true,actor,rank,mod:5,revision:out.revision,target:'guardian'};
        const one=Links.event(out,event,no);
        assert.deepEqual(one.units.guardian,s.units.guardian);
        assert.equal(one.units.last.place,'home');
        assert.equal(one.effects.length,3);assert.equal(Focus.current(one,actor).instance,2);
        assert(!one.banishmentTransit.guardian);
        assert.deepEqual(release(one,actor).units,s.units);
        const mixed=cast(f,1,20,20,1);
        assert.deepEqual(mixed.effects.map(e=>e.target),[other,'last']);
        const gone=Focus.resolve(mixed,{revision:mixed.revision,actor,instance:2,reason:'damage',damage:10},roll([1]));
        assert.deepEqual(gone.units,s.units);assert(!gone.banishmentTransit);
      }
    }
  });
}
test('Missing, stale or unverified facts and unpaid requests are rejected before any save',()=>{
  const f=fixture(),{s,q,engine,other}=f;
  foreign(s,other);
  const quote=engine.quote(s,q);
  for(const edit of [
    x=>delete x.units[other].nativePlane,x=>delete x.units[other].nativeAnchor,x=>x.units[other].nativeAnchor.reviewed=false,
    x=>x.places.home.plane='elsewhere',x=>x.places.home.authorized=false,x=>x.places.home.landingComplete=false,
    x=>x.places.room.landingComplete=false,x=>x.places.room.landingOrder=[],
    x=>x.places.home.landingOrder=[],x=>x.units[other].hidden=true,x=>x.units[other].dead=true,
    x=>x.units[other].width=2,x=>delete x.units[other].saves.cha,x=>x.localChoice.reviewed=false,
    x=>x.localChoice.revision++,x=>x.localChoice.stamp='old',x=>x.localChoice.subjects=['guardian'],
    x=>x.casters.hero.components.items=[],x=>x.casters.hero.pools['slot-4'].remaining=0]){
    const bad=cold(s);edit(bad);
    const before=cold(bad);assert.throws(()=>engine.quote(bad,q));assert.deepEqual(bad,before);
  }
  for(const patch of [{decision:'other'},{rank:8},{targets:[]},{targets:[other,other]},
    {condition:'incapacitated'},{point:p(1,0)},{nativePlane:'remote'}])
    assert.throws(()=>engine.quote(s,{...q,...patch}));
  for(const edit of [x=>x.units[other].nativePlane='material',x=>x.units[other].nativeAnchor.position=p(2,0)]){
    const bad=cold(s);edit(bad);
    const before=cold(bad);
    assert.throws(()=>engine.commit(bad,q,quote,null,no),/confirmation changed/);
    assert.deepEqual(bad,before);
  }
});
test('The origin needs a measured visible path within 60 feet and release replays without new dice',()=>{
  const f=fixture(),{s,q,other,scene,handlers,geometry,engine}=f;
  const from=s.units.hero.position;
  for(const offset of [12,13]){
    const to=p(from.q+offset,from.r);
    geometry.cells.push(to);
    s.places.room.landingOrder.push(to);
    geometry.rays.push({from,to,visible:true,clear:true,cover:0});
  }
  s.units[other].position=p(from.q+13,from.r);
  assert.throws(()=>engine.quote(s,q));
  s.units[other].position=p(from.q+12,from.r);
  const line=geometry.rays.at(-2);
  line.visible=false;
  assert.throws(()=>engine.quote(s,q));
  line.visible=true;
  const quote=engine.quote(s,q);
  const journal=segment(library,scene,s,handlers);
  const away=journal.append(journal.begin(),{kind:'confirm',choice:q,quote,replace:null},roll([1]));
  const restored=journal.append(cold(away),{kind:'focus',actor:'hero',instance:2,reason:'release',revision:2},no);
  assert.deepEqual(journal.restore(cold(restored)),restored.state);
  assert.deepEqual(restored.state.units,s.units);
  assert.deepEqual(restored.events[1].rolls,[]);
});
test('Occupied returns reserve unblocked original spaces first and reject incomplete or impossible placements atomically',()=>{
  const f=fixture('hero',5),{s,other,place}=f;
  select(f,[other,'guardian']);
  const out=cast(f,1,1),origin=s.units[other].position,to=s.units.guardian.position;
  out.units.blocker={...cold(s.units[other]),position:origin};
  const site=out.places[place];
  site.landingOrder=[to,p(3,2),p(4,5),origin];
  const landed=release(out,'hero');
  assert.deepEqual(landed.units[other].position,p(4,5));
  assert.deepEqual(landed.units.guardian.position,to);
  assert.deepEqual(landed.units.blocker.position,origin);
  for(const edit of [x=>x.landingComplete=false,x=>x.landingOrder=[to],x=>x.landingOrder=[to,to],
    x=>x.landingOrder=[to,p(99,0)],x=>x.authorized=false]){
    const bad=cold(out);edit(bad.places[place]);
    const original=cold(bad);
    assert.throws(()=>release(bad,'hero'));
    assert.throws(()=>Links.advance(bad,60));
    assert.deepEqual(bad,original);
  }
});
test('Native self-banishment ends the whole cast, replacement returns a prior subject and keeps its own link',()=>{
  const f=fixture('hero',5),{s,other,q,engine}=f;
  foreign(s,other);select(f,['hero',other]);
  const ended=cast(f,1,1);
  assert.deepEqual(ended.units,s.units);
  assert(!ended.banishmentTransit&&!ended.effects.length);
  select(f,[other]);
  const away=cast(f,1);
  away.turn=Timing.next(away.turn,'hero');
  const choice={...q,rank:4,targets:['guardian'],revision:away.revision};
  Object.assign(away.localChoice,{subjects:choice.targets,rank:4,revision:away.revision});
  const quote=engine.quote(away,choice);
  assert.equal(quote.replace,2);
  const out=engine.commit(away,choice,quote,2,roll([1]));
  assert.deepEqual(out.units[other],s.units[other]);
  assert.deepEqual(Object.keys(out.banishmentTransit),['guardian']);
  assert.equal(Focus.current(out,'hero').instance,3);
});
test('Counterspell, pass and altered foreign anchor after payment',()=>{
  const f=fixture(),{s,q,other,engine}=f;
  foreign(s,'guardian');select(f,['guardian']);
  s.casters[other]=grant(other,counter.id);
  s.counterOffers={[other]:['hero']};
  const interrupted=engine.commit(s,q,engine.quote(s,q),null,no);
  assert(interrupted.interrupt&&!interrupted.banishmentTransit);
  const commands=engine.offers(interrupted);
  const pass=commands.find(c=>c.kind==='pass');
  const stop=commands.find(c=>c.kind==='counter'&&c.approval.rank===4);
  const blocked=engine.respond(interrupted,stop,no);
  assert(blocked.last.countered);assert.deepEqual(blocked.units,s.units);
  const changed=cold(interrupted);changed.units.guardian.nativeAnchor.position=p(2,0);
  assert.throws(()=>engine.respond(changed,pass,no));
  const done=engine.respond(cold(interrupted),pass,roll([1]));
  assert.equal(done.units.guardian.place,'home');
  assert.deepEqual(done.casters.hero,interrupted.casters.hero);
});
