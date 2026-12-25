'use strict';
// Compare each admitted area to an independent flood, then exercise the real
// render projection and reducer together. No production save is opened.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const pack=require('../campaign/adventures/pool-road-preview/pack.json');
const survey=require('../campaign/adventures/pool-road-preview/world.json');
const adventure=require('../game/pack-adventure66.js').create(pack);
const mine=require('../game/expedition65/world.js');
global.WorldGeometry=require('../game/world72-geometry.js');
global.MineScene65=require('../game/expedition65/scene.js');
const scenery=require('../game/world72-scenery.js');
const environment=require('../campaign/world72/index.cjs').environment(pack,survey);
const entry={pack,id:pack.id,environment};
const report={areas:0,walkable:0,anchors:0,refused:[],examples:{}};
function reachable(room,area){
 const paths=new Set([String(room.spawn)]),walls=new Set(area.walls.map(String));
 for(const cell of paths){
   const [x,y]=cell.split(',').map(Number);
   for(const [a,b] of [[1,0],[0,1],[-1,0],[0,-1]]){
     if(room.grid[y+b]?.[x+a]!=='.'||walls.has(String([x,y,a,b]))||walls.has(String([x+a,y+b,-a,-b])))continue;
     paths.add(String([x+a,y+b]));
   }
 }
 for(const q of area.cells)if(!paths.has(String(q)))throw Error(room.id+' disconnected '+q);
 assert.equal(paths.size,area.cells.length);
 return paths;
}
for(const room of pack.areas){
 const area=environment.areas[room.id],paths=reachable(room,area);
 report.areas++;report.walkable+=paths.size;
 for(const [id,r] of Object.entries(area.anchors)){
   const row=(r.kind==='objective'?[pack.objective]:pack[r.kind+'s']).find(c=>c.id===id);
   assert.equal(row.area||row.from,room.id);
   assert.deepEqual(row.at,r.at);
   assert(paths.has(String(r.at)),id);report.anchors++;
 }
 for(const o of area.objects)if(o.solid){
   for(let i=o.x;i<o.x+o.w;i++)for(let j=o.y;j<o.y+o.h;j++){
     if(!o.mask||o.mask.some(p=>String(p)===String([i,j])))assert(!paths.has(String([i,j])),room.id+' occupied '+[i,j]);
   }
 }
}
function refuse(fn,re){
 assert.throws(fn,e=>{assert.match(e.message,re);report.refused.push(e.message);return true});
}
refuse(()=>reachable({id:'island',grid:['.#.'],spawn:[0,0]},{cells:[[0,0],[2,0]],walls:[]}),/island disconnected 2,0/);
function frame(s,entryOverride=entry,mutate=()=>{}){
 const points=[],portals=[];
 for(const {id,kind,at,label} of s.actions)if(at&&kind!=='walk'&&s.mode==='explore'){
   const n=points.push([at[0]+.5,at[1]+.5,0])-1;
   portals.push({choice:id,at:n,point:n,label,available:true});
 }
 mutate(s,portals,points);
 const {orbit,picks}=scenery.frame(entryOverride,s,portals,points);
 const groups=picks.map(pick=>{
   for(const [first,n] of pick.ranges)assert(first>=0&&n>0&&first+n<=orbit.tri.length);
   return pick.portals.map(i=>portals[i].choice);
 });
 assert.deepEqual(groups.flat().sort(),portals.map(p=>p.choice).sort());
 return {groups,orbit};
}
const start=adventure.start(),village=adventure.view(start);
assert(frame(village).groups.some(g=>g.includes('enter')&&g.includes('e5')));
const nave=adventure.act(start,'enter'),atDoor=adventure.view(nave);
const initial=frame(atDoor);
assert(initial.groups.some(g=>g.includes('back-enter')&&g.includes('listen')));
const listen=adventure.act(nave,'listen'),after=adventure.view(listen);
assert(!frame(after).groups.flat().includes('listen'));
assert.notDeepEqual(initial.orbit.tri,frame(after).orbit.tri);
assert.deepEqual(adventure.view(adventure.restore(adventure.save(listen))),after);
refuse(()=>adventure.act(listen,'listen'),/Unavailable/);
const action=s=>s.actions.find(c=>c.id==='rope');
function broken(mutate,re){
 refuse(()=>frame(structuredClone(atDoor),entry,mutate),re);
}
broken((s,p)=>p.splice(p.findIndex(q=>q.choice==='rope'),1),/rope · missing action/);
broken((s,p)=>p.find(q=>q.choice==='rope').label='outdated',/rope · stale/);
broken(s=>action(s).at=[5,7],/rope · wrong action anchor/);
broken(s=>action(s).path=[action(s).path[0]],/rope · out of reach/);
broken(s=>action(s).path.splice(1,1),/rope · disconnected/);
broken(s=>s.actors.push({team:'enemy',hp:1,at:action(s).path.at(-1)}),/pray · occupied/);
const area=environment.areas[atDoor.areaId];
const [[x,y],[a,b]]=action(atDoor).path;
area.walls.push([x,y,a-x,b-y]);
refuse(()=>frame(atDoor),/disconnected approach/);
area.walls.pop();
const storage=adventure.act(nave,'church-pass-7');
let state=storage;
const locked=frame(adventure.view(state));
assert(locked.groups.some(g=>g.includes('chain')&&g.includes('break')&&!g.includes('church-pass-10')));
refuse(()=>adventure.act(state,'church-pass-10'),/Unavailable/);
for(const id of ['break','pull']){
 let tries=0;
 while(adventure.view(state).actions.some(c=>c.id===id)){
   assert(++tries<100);state=adventure.act(state,id);
 }
}
const opened=frame(adventure.view(state));
assert(opened.groups.flat().includes('church-pass-10'));
assert.notDeepEqual(opened.orbit.xyz,locked.orbit.xyz);
const cellar=adventure.act(state,'church-pass-10');
assert(frame(adventure.view(cellar)).groups.flat().includes('church-pass-1'));
assert.equal(adventure.view(adventure.act(cellar,'church-pass-1')).areaId,'church-6');
const mineEntry={reader:'mine-2014'};
let m=mine.start();
for(const id of 'sneak pick:hero go:vault missile:goblin1 end attack:goblin2'.split(' '))m=mine.act(m,id);
const powder=mine.view(m);
assert(powder.hazard&&frame(powder,mineEntry).groups.flat().includes('search:keg'));
for(const id of ['rest','go:sluice'])m=mine.act(m,id);
assert(frame(mine.view(m),mineEntry).groups.flat().includes('salvage'));
const previous=mine.view(m);
m=mine.act(m,'salvage');
const resumed=mine.view(mine.restore(mine.save(m)));
assert.deepEqual(resumed.inventory,mine.view(m).inventory);
assert.notDeepEqual(resumed.inventory,previous.inventory);
assert(!frame(resumed,mineEntry).groups.flat().includes('salvage'));
report.examples={door:'enter',loot:'salvage',npc:'pray',search:'rope',hazard:'search:keg',stairs:['church-pass-10','church-pass-1']};
assert(initial.groups.flat().includes('pray'));
// Existing Mine doors, a physical chest, and the authorized camp clash.
for(const id of 'fill:5 pour:5 empty:3 pour:5 fill:5 pour:5 place:5 go:basin go:deep'.split(' '))m=mine.act(m,id);
assert(frame(mine.view(m),mineEntry).groups.flat().includes('open'));
assert.equal(mine.view(mine.act(m,'open')).mode,'combat');
let lockedVault=mine.act(mine.start(),'sneak');
assert(!frame(mine.view(lockedVault),mineEntry).groups.flat().includes('go:vault'));
assert(frame(mine.view(mine.act(lockedVault,'pick:hero')),mineEntry).groups.flat().includes('go:vault'));
let camp=start;
for(let n=1;n<=19;n++)camp=adventure.act(camp,'leg-'+n);
assert(frame(adventure.view(camp)).groups.flat().includes('fire'));
assert(!frame(adventure.view(camp)).groups.flat().includes('insult'));
for(const id of ['fire','tale'])camp=adventure.act(camp,id);
assert(frame(adventure.view(camp)).groups.flat().includes('insult'));
assert.equal(adventure.view(adventure.act(camp,'insult')).mode,'combat');
Object.assign(report.examples,{chest:'open',vault:'pick:hero',talkThenFight:['fire','tale','insult']});

// The preview has no bookcase interaction or priced merchant. This tiny
// verified authoring fixture exercises the same stock, reader and controls.
const {compile}=require('../campaign/compiler64/index.cjs'),{sha,pin,verify}=require('../campaign/compiler64/verify.cjs');
const plan=JSON.stringify({version:1,feet:5,entry:['hall',0,0],floors:[
  {id:'hall',layer:1,height:0,rotation:0,regions:[{id:'A',rect:[0,0,0,2]}],rows:['...','##.']}],
  doors:[],stairs:[],walls:[],actions:[{id:'book',at:['hall',0,1],verb:'inspect'}]});
const furniture=JSON.stringify([{map:'survey',floor:'hall',x:1,y:1,label:'shelf',blocks:true}]);
const fixture=compile(`Adventure reading | Reading room
Start survey-1
Room survey-1 0,0 | Room | A shelf.
...
##.
Inspect book 1,0 | Search the bookshelf | A title.
Talk buy 2,0 | Buy a book | Paid.
Goal 0,0 | Leave`);
fixture.version=2;
fixture.sources.push({id:'survey',sha256:sha(plan)},{id:'furniture',sha256:sha(furniture)});
fixture.rules={actors:{},facts:{coins:2,owned:false},events:{}};
fixture.gameplay={version:1,sources:{},inventory:{coins:'Coins',owned:'Book'},actions:[
  {id:'buy',actor:'active',repeat:'repeat',cost:{fact:'coins',amount:2},effects:[{fact:'owned',value:true}]}
]};
fixture.revision=pin(fixture);
const trial=require('../game/pack-adventure66.js').create(verify(fixture));
const lib=require('../campaign/world72/index.cjs').environment(fixture,{version:1,revision:fixture.revision,
  surveys:[{id:'survey',text:plan,bindings:{book:'book'}}],furniture});
const example={pack:fixture,id:fixture.id,environment:lib};
assert.deepEqual(lib.areas['survey-1'].anchors.book.fittings,[0]);
const v=trial.start(),shelf=frame(trial.view(v),example);
assert(shelf.groups.flat().includes('book'));
const read=trial.act(v,'book');
assert(!frame(trial.view(read),example).groups.flat().includes('book'));
const paid=trial.act(read,'buy');
assert.deepEqual(trial.view(paid).inventory,['Book']);
assert(!frame(trial.view(paid),example).groups.flat().includes('buy'));
assert.throws(()=>trial.act(paid,'buy'),/Unavailable/);
report.fixture={bookcase:'book',trade:'buy',cost:2,duplicatePaymentBlocked:true};
report.limits={unsupportedActions:[],packWithoutLooseLoot:pack.items.length===0,unmeasuredAreas:pack.areas.filter(a=>!environment.areas[a.id].map).map(a=>a.id)};
const out=path.join(__dirname,'../evidence/production/world73/objects');
fs.mkdirSync(out,{recursive:true});
fs.writeFileSync(path.join(out,'checks.json'),JSON.stringify(report,null,2)+'\n');
console.log(report);
