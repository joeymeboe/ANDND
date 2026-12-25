'use strict';
const {site,cold,point,assert}=require('../../dm-spell-ceremony.cjs');
const {view}=require('../../dm-spell-instant.cjs');
const {library}=require('../../spell-engine/pilot.cjs');
const {segment}=require('../../../campaign/spell-replay.cjs');
const {create}=require('../../../campaign/spell-decision.cjs');
const {traits}=require('../../../campaign/spell-engine/conditions.cjs');
const h=require('../../../campaign/spell-levels/2/pyrotechnics.cjs');
const {s,q,a,actor,other}=site(h,'hero',2,'board');
s.turnNo=1;
s.units.wood={kind:'object',instance:'wood-one',place:'room',position:point(7),
  burning:true,flameSerial:'flame-one',normalFlame:true,destroyed:false,occupies:false};
Object.assign(a,{mode:'fireworks',source:'wood',fits:true,complete:true,nextCasterTurn:3});
function scene(s){
  const frame=view(s);
  frame.entities.find(t=>t.id==='wood').kind='object';
  return frame;
}
const engine=create(library,scene,[h]),none=()=>assert.fail('unexpected roll');
const quote=engine.quote(s,q),relit=cold(s);relit.units.wood.flameSerial='flame-two';
assert.throws(()=>engine.commit(relit,q,quote,null,none));
const reader=segment(library,scene,s,[h]);
const out=reader.restore(cold(reader.append(reader.begin(),{kind:'confirm',choice:q,quote,replace:null},
  sides=>{assert.equal(sides,20);return 2})));
assert(!out.units.wood.burning&&!out.units.wood.flameSerial);
assert.equal(out.casters.hero.pools[quote.pool].remaining,s.casters.hero.pools[quote.pool].remaining-1);
assert.equal(out.last.rolls.length,1);assert(traits(out,other).blinded);
const event={actor,reviewed:true,kind:'end',instance:out.revision,revision:out.revision,stamp:s.sceneStamp,turn:3};
assert.throws(()=>h.end(out,event));out.turnNo=3;
assert(!traits(h.end(out,event),other).blinded);
const fog=cold(s);fog.localChoice.mode='smoke';
const smoke=engine.commit(fog,q,engine.quote(fog,q),null,none);
const ray={clear:true,visible:true,cover:0};
assert.deepEqual(h.sight(smoke,'room',[point(3),point(4)],ray),{...ray,visible:false});
const clear=h.end(smoke,{...event,kind:'disperse',place:'room',strongWind:true});
assert.deepEqual(h.sight(clear,'room',[point(3),point(4)],ray),ray);
console.log('Pyrotechnics · relit fire denied, paid fireworks recovered, next turn and strong wind cleared.');
