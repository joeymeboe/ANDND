'use strict';
// A local tactical fixture on the actual shared survey. No new encounter,
// spawn, UI action, reward or story record is installed in the campaign.
const assert=require('node:assert/strict');
const battle=require('../campaign/dm-house-battle43.cjs');
const turns=require('../campaign/encounter-turns.cjs');
const space=require('../campaign/combat-space.cjs');
const placement=require('../campaign/encounter-placement.cjs');
const src=require('../campaign/shared-world/index.cjs').catalog(),node=src.nodes['village-1'];
const {near,far,deck}=src.land.anchors;
const at=xy=>node.at(xy);
function test(input){
 const s=structuredClone(input);
 const id='enc-insult',p=src.profiles[id],place='village-1';
 assert.deepEqual(s.members.hero.position,at(near));
 const f=s.fight={id,slot:id,lead:s.actor,place,party:['hero','ally'],hp:[p.hp],present:[],origins:[at(far)],returnable:false};
 f.field={version:1,...space.traverse(s,f),footprint:1,behavior:'pursue',speed:p.speed,reach:p.reach};
 const rows=[];
 battle.create(s,f,p,rows);
 assert.equal(turns.feet(s,'hero',0),45);
 const grid=placement.grid(f,s,'hero'),pos=xy=>placement.pos(at(xy));
 const shot=(from,to)=>grid.sight({units:{}},pos(from),pos(to)).clear;
 assert(shot([-41,88],[-32,88]),'A line can cross open water');
 assert(!grid.walkable(pos([-38,88])),'No submerged transfer');
 const tree=Object.values(src.land.tiles).find(t=>t.tree&&[-1,1].every(i=>src.land.tiles[[t.x+i,t.y]]?.walk));
 assert(!shot([tree.x-1,tree.y],[tree.x+1,tree.y]),'A tree blocks the ray');
 assert.deepEqual(placement.world(placement.pos(at(deck))),at(deck));
 const result=battle.advance(s,f,p,null,rows,()=>{});
 assert(!result);
 let moved=false;
 for(let i=0;i<10&&!moved;i++){
   const choices=[];
   battle.options(s,p,(op,c)=>choices.push(c));
   const move=choices.find(c=>c.action==='move'&&String(at(deck))===String(c.key));
   const c=move??choices.find(c=>c.action==='end'||c.action==='decline');
   assert(c);
   const k=s.actor;
   battle.advance(s,f,p,c,rows,()=>{});
   if(move){moved=true;assert.deepEqual(s.members[k].position,at(deck))}
 }
 assert(moved);
 for(let i=0;i<12&&!rows.some(q=>q.cause.startsWith('foe.opportunity.'));i++){
   const options=[];
   battle.options(s,p,(op,c)=>options.push(c));
   const hero=s.actor;
   const retreat=turns.feet(s,hero,0)===5&&options.find(c=>c.action==='move'&&String(c.key)===String(at([-33,91])));
   const c=retreat||options.find(c=>c.action==='decline')||options.find(c=>c.action==='end');
   assert(c);
   if(battle.advance(s,f,p,c,rows,()=>{}))break;
 }
 assert.equal(rows.filter(q=>q.cause.startsWith('foe.opportunity.')).length,1);
 assert(rows.some(q=>q.cause.startsWith('foe.move.')));
 console.log('PASS bridge fixture, 45 ft line, initiative, movement',f.order,f.round,s.dice,rows.map(q=>q.cause));
}
module.exports={test};
if(require.main===module)test(require('./open-world-journey.cjs').journey({stop:'near'}).state.play);
