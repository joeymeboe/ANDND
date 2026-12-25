'use strict';
// Independent offline fixtures. The Village itself has no authored patrol or
// item-drop action. Use the public consequence language without changing it.
const assert=require('node:assert/strict');
const {compile}=require('../campaign/consequences/core.cjs');
const E=require('../campaign/dm-house-events43.cjs');
const clone=s=>JSON.parse(JSON.stringify(s));
function test(input){
 const src=require('../campaign/shared-world/index.cjs').catalog(),node=src.nodes['village-1'];
 const {deck,woods}=src.land.anchors,land=src.land;
 const actor=(at)=>({place:'village-1',at:node.at(at),surface:land.tiles[at].surface});
 const c=compile({actors:{guard:actor(woods)},facts:{owner:'guard',surface:'',revision:land.revision},
  events:{
    arrive:{once:true,effects:[{actor:'guard',patch:actor(deck)}]},
    drop:{once:true,when:{actor:'guard',key:'surface',eq:land.tiles[deck].surface},
       effects:[{fact:'owner',value:'ground'},{fact:'surface',value:land.tiles[deck].surface}]},
    depart:{once:true,effects:[{actor:'guard',patch:actor(woods)}]}
  }});
 const start={id:'enqueue',effects:[{event:'arrive',delay:2},{event:'drop',delay:2},{event:'drop',delay:2},{event:'depart',delay:3}]};
 const initial=c.apply(c.create(),start);
 const split=c.restore(clone(c.elapse(initial,1)));
 const mid=c.elapse(split,1);
 assert.equal(mid.facts.owner,'ground');assert.deepEqual(mid.actors.guard,actor(deck));
 const end=c.elapse(c.restore(clone(mid)),1);
 assert.deepEqual(end,c.elapse(initial,3));
 assert.deepEqual(c.apply(c.restore(clone(end)),start),end);
 assert.deepEqual(end.actors.guard,actor(woods));
 assert.deepEqual(end.fired,{arrive:2,drop:2,depart:3});
 assert.equal(end.facts.surface,land.tiles[deck].surface);
 const run=parts=>{
   let s=clone(input);
   const rows=[];
   E.ignite(s,'ally','candle');
   s.members.hero.immune[0]=s.clock+2;
   E.delay(s,'structure.finish',s.clock+2,{});
   for(const seconds of parts){E.tick(s,seconds,rows);s=clone(s)}
   assert.equal(s.members.ally.light,null);
   assert.equal(s.members.ally.equipment.candle,input.members.ally.equipment.candle-1);
   assert.equal(s.members.hero.immune[0],0);
   assert.deepEqual(rows.map(q=>q.cause),['immunity.hero.0','structure.finish','light.expired']);
   return {rows,s};
 };
 assert.deepEqual(run([1,1,3598,1]),run([3601]));
 console.log('PASS ordered world events, light, immunity, inventory, actor and single item change across serialization');
}
module.exports={test};
if(require.main===module)test(require('./open-world-journey.cjs').journey({stop:'gate'}).state.play);
