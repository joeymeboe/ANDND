// Compare the projected street party with the actual quest checkpoints.
// No user data, browser or rendering context is required.
'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const modules=['renderer','navigation','spell-data','spell-practice','characters','party','combat',
 'wolf-rules','wolf-duel','tactics-map','tactics','explore','bell-save','bell-quest','street-party'];
const source=modules.map(n=>fs.readFileSync(path.join(__dirname,'../game/'+n+'.js'),'utf8')).join('\n;\n');
const label={classList:{toggle(){}},setAttribute(){}};
const {C,P,Q,E,S,V,point,waitAt,mara,door,inside,dist,pathTo,follow,clear}=vm.runInNewContext(source+
 '\n;({C:Characters,P:Party,Q:BellQuest,E:Explore,S:BellSave,V:StreetParty,point:waitingSpot,waitAt:bakeryWait,'+
 'mara:bakerSpot,door:bakeryLanding,inside:insideLane,dist,pathTo:walkPath,follow:laneFollower,clear:laneClearance})',
 {document:{getElementById:()=>label}});
const snapshot=x=>JSON.parse(JSON.stringify(x));
const pose=({x,y,yaw})=>({x,y,yaw});
const create=cls=>E.upgrade(P.upgrade(P.attach(Q.create(null,null,588),C.create(C.defaults(cls)))));
const send=(s,kind,data={})=>Q.step(s,{kind,run:s.run,revision:s.revision,...data});
const walk=(s,player)=>send(s,'walk',{player,walk:null});
const view=s=>({hero:pose(s.player),ally:null});
test('solo, declined, joined, waiting, rejoined and absent actors for either class',()=>{
 for(const cls of ['fighter','wizard']){
   let s=create(cls);
   const game=view(s);
   const check=expected=>{
     const old=JSON.stringify(s);
     V.sync(game,s,.016);
     assert.equal(JSON.stringify(s),old);
     assert.equal(game.hero.cls,cls);
     if(!expected){assert.equal(game.ally,null);return}
     assert.notEqual(game.ally.cls,cls);
     assert.equal(game.ally.name,s.actors.ally.name);
     assert.equal(game.ally.waiting,expected==='waiting');
     assert.deepEqual(pose(game.ally),pose(expected==='waiting'?s.world.waiting:s.world.positions.ally));
     for(let i=0;i<60;i++)V.sync(game,s,.016);
     assert.equal(JSON.stringify(s),old);
   };
   check(null);s=send(s,'decline');check(null);
   s=send(s,'recruit');check('joined');
   s=send(s,'waitHere');check('waiting');
   const waiting=pose(s.world.waiting);
   s=walk(s,{x:-1.6,y:1.6,yaw:.7});game.hero=pose(s.player);check('waiting');
   assert.deepEqual(pose(s.world.waiting),waiting);
   s=send(s,'rejoin');check('joined');
   game.battle={};check(null);game.battle=null;
   const absent=snapshot(s);absent.actors.ally.dead=true;
   V.sync(game,absent,.016);assert.equal(game.ally,null);
   assert.equal(s.world.clock,0);assert.equal(s.rolls.length,0);
   assert.deepEqual(snapshot(s.members),['hero','ally']);
 }
});
test('live motion matches saved poses on long, reversed and interrupted walks',()=>{
 let s=send(create('fighter'),'recruit'),game=view(s),steps=0;
 const fixed=snapshot([s.actors,s.journal,s.rolls,s.world.bags,s.world.clock,s.seed]);
 const route=[{x:2.7,y:-1},{x:-2.79,y:-4.6},door,{x:-2.7,y:6.25},{x:2.79,y:6.25},{x:0,y:-5.2}];
 for(const goal of route)for(const target of pathTo(s.player,goal,mara)){
   const a=s.player,n=Math.ceil(dist(a,target)/.22);
   for(let i=1;i<=n;i++){
     const p={x:a.x+(target.x-a.x)*i/n,y:a.y+(target.y-a.y)*i/n,yaw:Math.atan2(target.x-a.x,a.y-target.y)};
     game.hero=p;V.sync(game,s,.04);
     const ally=pose(game.ally);
     assert(dist(ally,p)>.77&&dist(ally,p)<1.65);
     assert(dist(ally,mara)>.805);
     assert.equal(dist(inside(ally.x,ally.y),ally),0);
     const next=walk(s,p);
     assert.deepEqual(pose(next.world.positions.ally),ally);
     s=S.validate(snapshot(next));
     const resumed=view(s);V.sync(resumed,s,.04);
     assert.deepEqual(pose(resumed.ally),ally);
     steps++;
   }
 }
 assert(steps>120);
 assert.deepEqual(snapshot([s.actors,s.journal,s.rolls,s.world.bags,s.world.clock,s.seed]),fixed);
});
test('waiting spot remains stationary and both tap and joystick paths can reach the bakery',()=>{
 for(const wait of [waitAt({x:0,y:-3}),waitAt(point)]){
   assert(dist(wait,point)===0||dist(wait,point)>.82);
   for(const start of [{x:0,y:-4},{x:-2.5,y:4.7},{x:2.74,y:5.9},door]){
     for(const goal of [door,{x:-1.8,y:-2},point,wait,{x:2.66,y:4}]){
       const route=pathTo(start,goal,mara,wait);
       assert(route.length>0);
       let last=start;
       for(const b of route){
         for(let i=0;i<=20;i++){
           const p={x:last.x+(b.x-last.x)*i/20,y:last.y+(b.y-last.y)*i/20};
           assert(dist(p,mara)>.805&&dist(p,wait)>.805);
         }
         last=b;
       }
       if(goal===door)assert(dist(last,door)<.001);
     }
   }
   let p={x:0,y:-1};
   for(let i=0;i<180;i++){
     const a=i*Math.PI/90;
     p=clear({x:p.x+.08*Math.cos(a),y:p.y+.08*Math.sin(a)},mara,wait);
     assert(dist(p,mara)>.805&&dist(p,wait)>.805);
   }
 }
});
