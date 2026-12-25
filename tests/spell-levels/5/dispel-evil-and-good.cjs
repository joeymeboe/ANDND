'use strict';
const {assert,point,setup,run,cold,view,paid}=require('../../dm-spell-instant.cjs');
const h=require('../../../campaign/spell-levels/5/dispel-evil-and-good.cjs');
const timing=require('../../../game/spell-timing.js');
const no=()=>assert.fail('unexpected die');
function aim(f){
  const {actor,other,s,q}=f;q.targets=[];
  const room=s.places.room;
  Object.assign(room,{landingComplete:true,landingOrder:room.cells,plane:'material'});
  for(const plane of ['home','shadowfell','feywild'])s.places[plane]={...room,plane};
  s.attackModifiers={[actor]:{[other]:{advantage:0,disadvantage:0}}};
  Object.assign(s.units[other],{position:point(1),type:'fiend',nativePlane:'home',saves:{cha:0},
    dismissalAnchor:{reviewed:true,place:'home',position:point(0)}});
  return f;
}
run(h,aim,({s,actor,other},out)=>{
  assert.deepEqual(out.casters[actor].components,s.casters[actor].components);
  assert.equal(h.disadvantage(out,other,actor),1);assert.equal(h.disadvantage(out,'guardian',actor),0);
  const e={actor,instance:out.last.local.instance,revision:out.revision,stamp:out.sceneStamp,target:other,kind:'dismissal'};
  assert.throws(()=>h.use(out,e,view(out),no));
  out.turn=timing.next(out.turn,actor);
  const miss=h.use(out,e,view(out),()=>1);
  assert(!miss.lastProtection.attack.passes&&!miss.effects.length);assert.equal(miss.lastProtection.rolls.length,1);
  const pass=h.use(out,e,view(out),()=>20);
  assert(pass.lastProtection.save.passes&&!pass.lastProtection.moved);
  const hit=(d,i)=>i?1:20;
  const sent=h.use(out,e,view(out),hit);
  assert.deepEqual(sent,h.use(cold(out),cold(e),view(out),hit));
  assert.equal(sent.units[other].place,'home');assert(!sent.turn.actions&&!sent.effects.length);
  assert.deepEqual(sent.casters,out.casters);assert.throws(()=>h.use(sent,e,view(sent),no));
  for(const [type,to] of [['fey','feywild'],['undead','shadowfell'],['elemental','room']]){
    const local=cold(out);Object.assign(local.units[other],{type,nativePlane:'material',
      dismissalAnchor:{place:to,position:point(0),reviewed:true}});
    assert.equal(h.use(local,e,view(local),hit).units[other].place,to);
  }
  const cursed=cold(out);cursed.units[other].conditions=[
    {id:'fear',kind:'frightened',sourceType:'fiend'},{id:'curse',kind:'charmed',sourceType:'humanoid'},
    {id:'spirit',kind:'possessed',sourceType:'undead',sheetOnly:true}];
  const released=h.use(cursed,{...e,kind:'break-enchantment'},view(cursed),no);
  assert.deepEqual(released.units[other].conditions.map(c=>c.id),['curse']);
  assert(!released.effects.length&&!released.turn.actions);
},()=>{
  const f=aim(setup(h)),inventory=f.s.casters[f.actor].components;
  inventory.items=[];assert.throws(()=>f.engine.quote(f.s,f.q));
  inventory.items=[{owner:f.actor,type:'holy-water',id:'water',quantity:1}];paid(f,no);
  const g=aim(setup(h.handler('powdered-silver-and-iron')));
  g.s.casters[g.actor].components.items=[{id:'powder',owner:g.actor,type:'powdered-silver-and-iron',quantity:1}];
  paid(g,no);
});
