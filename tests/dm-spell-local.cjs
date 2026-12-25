'use strict';
const assert=require('node:assert/strict');
const {handler,reconcile}=require('../campaign/dm-spell-local.cjs');
const {setup,arrive,p}=require('./spell-world/space.cjs');
const {blocked}=require('../campaign/spell-world/space.cjs');
const {pilot,library}=require('./spell-engine/pilot.cjs');
const {caster}=require('./dm-spell-mage.cjs');
const {cold,seats,confirm}=require('./dm-spell-upper.cjs');
const focus=require('../campaign/spell-focus.cjs');
const {create}=require('../campaign/spell-decision.cjs');
const Access=require('../campaign/spell-access.cjs');
const counter=require('../campaign/spell-levels/3/counterspell.cjs');
const lookup=(s,actor)=>({intent:{...s.offer,revision:s.revision}});
const handlers=['dimension-door','polymorph','wall-of-force','animate-objects'].map(id=>handler(id,lookup));
const no=()=>assert.fail('unexpected draw');
function scene(s){
  return {entities:Object.entries(s.units).map(([id,u])=>({id,position:u.position,kind:u.kind||'creature',
    team:u.kind==='object'?'neutral':'ally'})),cells:s.places.room.cells,known:(_,k)=>!s.units[k].hidden,
    knownPoint:()=>true,ray:()=>({visible:true,clear:true,cover:0})};
}
function fixture(h,actor,rank,context,kind){
  const {state:s,choice,other}=pilot(actor),world=setup();
  s.places=world.places;s.walls={};s.sceneStamp='room-a';s.context=context;
  delete s.units.guardian;
  for(const k of seats)Object.assign(s.units[k],world.units[k],{id:k,canCarry:true,size:2,level:13,hp:30,maxHp:30,
    shapechanger:false,saves:{wis:0},willing:true});
  s.casters[actor]=caster(actor,h.id);
  let targets=[];
  const a={reviewed:true,place:'room'};
  if(h.id==='dimension-door'){
    targets=[actor,other];
    a.arrivals=arrive(5).map((v,i)=>({...v,id:targets[i]}));
    a.knownDestination=true;a.method='direction';
    if(kind==='failure')s.units.private=world.units.secret;
  }else if(h.id==='polymorph'){
    targets=[other];
    s.units[other].willing=kind==='willing';
    Object.assign(a,{form:'sample',templateVerified:true,beasts:{sample:{
      type:'beast',cr:1,maxHp:14,ac:12,conSave:1,saves:{wis:0},conditions:[]}}});
  }else if(h.id==='wall-of-force'){
    Object.assign(a,{axis:'q',panels:[p(2,0)],prepared:{clearOrigin:true},geometryVerified:true});
  }else{
    targets=rank===5?['huge','medium']:rank===6?['huge','medium','tiny','small']:['huge','medium','large'];
    for(const [i,size] of targets.entries())s.units[size]={kind:'object',id:size,size,place:'room',
      magical:false,worn:false,carried:false,position:p(i,1),legs:size==='medium',fixed:size==='huge'};
  }
  s.offer={stamp:s.sceneStamp,actor,spell:h.id,rank,subjects:targets,authority:a};
  const q={...choice,id:h.id,rank,targets,decision:'intent'};
  return {state:s,other,q};
}
function verify(joined){
  const rows=[];
  for(const h of handlers)for(const actor of seats)for(let rank=h.level;rank<=7;rank++)
    for(const context of ['board','room','field'])for(const kind of h.id==='dimension-door'?['pass','failure']:
      h.id==='polymorph'?['willing','resisted','failed-save']:['cast']){
      const {state:s,other,q}=fixture(h,actor,rank,context,kind),id=h.id;
      const amount=kind==='failure'?3:kind==='resisted'?20:kind==='failed-save'?1:null;
      const draw=amount===null?no:d=>{assert.equal(d,kind==='failure'?6:20);return amount};
      const grant=Access.funding(s.casters[actor],id).find(g=>g.rank===rank);
      const bind=(state,q)=>h.bind(state,q,scene(state),null,grant,{pool:grant.pool}).result;
      h.spec(library.lookup(id));
      const copy=cold(s),result=bind(s,q);
      assert.deepEqual(s,copy);
      for(const patch of [{decision:'another'},{targets:[other,other]},{revision:9},{actor:other},{rank:8}]){
        assert.throws(()=>bind(s,{...q,...patch}));
      }
      const missing=cold(s);missing.offer.authority.reviewed=false;
      assert.throws(()=>bind(missing,q));
      const drift=cold(s);drift.units[actor].hp--;
      const altered=bind(drift,q);
      assert.notEqual(result.seal,altered.seal);
      if(!joined)continue;
      const engine=create(library,scene,[h,counter]);
      const quote=engine.quote(s,q);
      assert.throws(()=>engine.commit(drift,q,quote,null,no));
      const after=confirm({state:s,other,q,engine},draw);
      assert.equal(after.last.local.id,id);assert.equal(after.turn.actions,0);
      assert.throws(()=>h.finish(s,after,scene(s),result,no));
      const active=focus.current(after,actor);
      if(id==='dimension-door'){
        assert.equal(after.last.local.arrived,kind==='pass');assert(!active);
        assert.equal(after.last.rolls.length,kind==='pass'?0:4);
        for(const [i,k] of [actor,other].entries()){
          assert.equal(after.units[k].hp,kind==='pass'?30:18);
          assert.deepEqual(after.units[k].position,kind==='pass'?p(5+i,0):s.units[k].position);
        }
        if(kind==='failure'){
          const free=cold(s);delete free.units.private;
          const visible=({binding,...rest})=>rest;
          assert.deepEqual(visible(engine.quote(free,q)),visible(quote));
          assert.throws(()=>engine.commit(free,q,quote,null,no));
        }
      }else if(kind==='resisted'){
        assert(!active&&!after.transforms);
        assert.equal(after.last.rolls.length,1);
      }else{
        assert.equal(active.spell,id);
        if(id==='polymorph'){
          assert.equal(after.units[other].mayCast,false);assert.equal(after.units[other].hp,14);
          assert.equal(after.last.rolls.length,kind==='willing'?0:1);
        }else if(id==='wall-of-force'){
          assert(blocked(after,'room',p(2,0),p(3,0)));
        }else assert.equal(after.animations[actor].weight,10+2*(rank-5));
        const link=after.effects.find(e=>e.spell===id);
        const dropped=focus.resolve(after,{actor,instance:active.instance,revision:after.revision,reason:'release'},no);
        const timed={...cold(after),clock:link.until,revision:after.revision+1};
        for(const next of [dropped,timed]){
          const fixed=reconcile(cold(after),cold(next));
          assert.deepEqual(fixed.units,s.units);assert.deepEqual(fixed.walls,s.walls);
          assert(!focus.current(fixed,actor));assert.equal(fixed.revision,next.revision);
          assert.deepEqual(fixed.casters,after.casters);
          assert.deepEqual(reconcile(after,fixed),fixed);
        }
      }
      if(context==='room'){
        const eligible=cold(s);eligible.counterOffers={[other]:[actor]};
        eligible.casters[other]=caster(other,'counterspell');
        const held=engine.commit(eligible,q,engine.quote(eligible,q),null,no);
        assert(held.interrupt);assert.deepEqual(held.units,s.units);
        const offers=engine.offers(held),pass=offers.find(x=>x.kind==='pass'),cancel=offers.find(x=>x.approval?.rank===rank);
        assert(pass&&cancel);
        const stopped=engine.respond(cold(held),cold(cancel),no);
        assert(stopped.last.countered&&!stopped.last.local);assert.deepEqual(stopped.units,s.units);
        const completed=engine.respond(cold(held),cold(pass),draw);
        assert.equal(completed.last.local.id,id);
        assert.deepEqual(completed.units,after.units);assert.deepEqual(completed.casters[actor],after.casters[actor]);
        assert.deepEqual(completed,engine.respond(held,pass,draw));
      }
      rows.push({actor,id,context,rank,kind,draws:after.last.rolls.length,focus:!!active});
    }
  return rows;
}
if(require.main===module){
  const joined=process.argv.includes('--joined'),rows=verify(joined);
  if(joined)console.log(JSON.stringify(rows));else console.log('PASS local binding and refusals');
}
module.exports={verify,handlers,fixture,scene};
