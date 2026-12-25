'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const C=require('../../campaign/spell-engine/controlled.cjs');
const A=require('../../campaign/spell-levels/5/animate-objects.cjs');
const Focus=require('../../campaign/spell-focus.cjs');
const Support=require('../../campaign/spell-support.cjs');
const cold=s=>JSON.parse(JSON.stringify(s));
function roster(states){
  if(!process.argv.includes('--trace'))return;
  for(const [step,s] of Object.entries(states)){
    const units=['box','cup'].map(id=>{
      const {kind,position,hp,owner}=s.units[id];
      return {id,kind,position,hp,owner,controller:s.controlled?.actors[id]?.controller};
    });
    console.log('ROSTER '+JSON.stringify({step,clock:s.clock,units,order:s.controlled?.order??[],
      pending:s.controlled?.prompt?.target??null,owners:s.effects.map(e=>[e.caster,e.instance,e.until])}));
  }
}
const hero={target:'box',caster:'hero',instance:2,controller:'hero'};
const ally={target:'cup',caster:'ally',instance:2,controller:'ally'};
const cmd={actor:'hero',turn:1,instance:2,targets:['box'],order:{kind:'guard',permitted:true}};
function stage(s,change){
  const next=cold(s);change(next);next.revision++;
  return C.reconcile(s,next);
}
const advance=(s,n)=>stage(s,next=>Support.advance(next,n));
const host=(s,kind,fields)=>C.event(s,{reviewed:true,revision:s.revision,kind,...fields});
function pair(){
  const units={},casters={};
  for(const [q,actor] of ['hero','ally'].entries()){
    units[actor]={position:{q,r:0},place:'room'};
    casters[actor]={actor,pools:{slot:{remaining:0}}};
  }
  for(const [q,id] of ['box','cup'].entries())units[id]={kind:'object',place:'room',position:{q,r:1},
    size:'small',magical:false,worn:false,carried:false,fixed:false,legs:false};
  const entities=Object.entries(units).map(([id,u])=>({id,position:u.position,
    kind:u.kind??'creature',team:u.kind?'neutral':'ally'}));
  const scene={entities,cells:entities.map(e=>e.position),known:()=>true,knownPoint:()=>true,
    ray:()=>({visible:true,clear:true,cover:0})};
  // Merge two independently staged casts to force colliding instance IDs.
  const s={revision:1,clock:10,effects:[],units,casters,turn:{active:'hero',bonus:true}};
  return stage(s,next=>{
    next.animations={};
    for(const [caster,target,rank,start] of [['hero','box',5,0],['ally','cup',7,10]]){
      const cast=A.begin({...s,clock:start},{revision:1,id:A.id,actor:caster,rank,targets:[target]},scene);
      next.units[target]=cast.units[target];next.animations[caster]=cast.animations[caster];
      next.effects.push({spell:A.id,caster,target:caster,instance:2,rank,concentration:true,start,until:start+60});
    }
  });
}
test('A reviewed controller resolves one construct turn without acquiring command or concentration',()=>{
  const s=pair(),before=cold(s);
  assert.throws(()=>host(s,'round',{round:1,order:['box','box']}));
  const start=host(s,'round',{round:1,order:['box','cup']});
  assert.throws(()=>host(start,'offer',ally));
  assert.throws(()=>host({...start,interrupt:{}},'offer',hero));
  const offered=host(start,'offer',hero);
  const change={...hero,to:'ally'};
  assert.throws(()=>host(offered,'assign',{...change,reviewed:false}));
  const moved=host(offered,'assign',change),assigned={...hero,controller:'ally'};
  assert(!moved.controlled.prompt);
  assert.throws(()=>host(moved,'spend',assigned));
  assert.throws(()=>host(moved,'offer',hero));
  assert.throws(()=>C.command(moved,{...cmd,revision:moved.revision,actor:'ally'}));
  const ordered=C.command(moved,{...cmd,revision:moved.revision});
  assert.equal(ordered.turn.bonus,false);assert.equal(ordered.units.box.owner,'hero');
  const spent=host(host(ordered,'offer',assigned),'spend',assigned);
  assert.deepEqual(spent.controlled.order,['cup']);
  assert.throws(()=>host(spent,'offer',assigned));
  const end=host(host(spent,'offer',ally),'spend',ally);
  assert.deepEqual(end.controlled.order,[]);
  assert.deepEqual(end.turn,ordered.turn);assert.deepEqual(end.casters,s.casters);
  assert.deepEqual(end.effects,s.effects);assert.deepEqual(s,before);
  roster({offered,moved,ordered,spent,end});
});
test('Suppression and return retain HP, position, prior orders and deadline. Expiry cancels a pending action',()=>{
  const s=pair(),ordered=C.command(s,{...cmd,revision:s.revision});
  const active=host(ordered,'round',{round:1,order:['box','cup']});
  const pending=host(active,'offer',hero);
  const off=stage(pending,n=>{n.units.box.hp=9;n.effects[0].suppressed=true});
  assert.equal(off.units.box.kind,'object');assert(!off.controlled.prompt);
  assert.deepEqual(off.controlled.order,['cup']);
  assert.equal(Focus.current(off,'hero').instance,2);
  assert.throws(()=>C.command({...off,turn:s.turn},{...cmd,turn:2,revision:off.revision}));
  const on=stage(advance(cold(off),15),n=>{n.units.box.position.q=3;delete n.effects[0].suppressed});
  assert.equal(on.units.box.hp,9);assert.equal(on.units.box.position.q,3);
  assert.deepEqual(on.units.box.order,cmd.order);assert.equal(on.animations.hero.until,60);
  const open=host(host(on,'round',{round:2,order:['box','cup']}),'offer',hero);
  const end=advance(open,35),split=advance(cold(advance(open,34)),1);
  assert.deepEqual(end,{...split,revision:end.revision});
  assert.deepEqual(C.reconcile(open,end),end);
  assert(!end.controlled.prompt);assert(!end.controlled.actors.box);
  assert.deepEqual(end.controlled.order,['cup']);assert.throws(()=>host(end,'spend',hero));
  assert.equal(end.units.box.kind,'object');assert.equal(end.units.box.position.q,3);
  assert.deepEqual(end.units.cup,s.units.cup);assert.equal(Focus.current(end,'ally').instance,2);
  assert.deepEqual(end.casters,s.casters);assert.equal(Focus.current(end,'hero'),null);
  const done=advance(end,10);
  assert(!done.animations&&!done.controlled);assert.deepEqual(done.effects,[]);
  roster({pending,off,on,open,expired:end,done});
});
test('Release during suppression and zero HP remove only their own objects',()=>{
  const off=stage(pair(),n=>{n.effects[0].suppressed=true});
  const dropped=Focus.resolve(off,{actor:'hero',instance:2,revision:off.revision,reason:'release'});
  const end=C.reconcile(off,dropped);
  assert.deepEqual(C.reconcile(off,end),end);
  assert.deepEqual(Object.keys(end.controlled.actors),['cup']);
  const done=stage(end,n=>{n.units.cup.hp=0});
  assert(!done.controlled&&!done.animations);assert.equal(done.units.cup.kind,'object');
  assert.deepEqual(done.effects,[]);
  const zero=cold(end);zero.units.cup.hp=0;
  const already=A.end(zero,{actor:'ally',target:'cup',cause:'zero',instance:2,revision:zero.revision});
  assert.deepEqual(C.reconcile(end,already),done);
  assert.equal(C.reconcile(done,done),done);
});
