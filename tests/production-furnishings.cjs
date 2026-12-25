// #27 W3. Local public fixture, exact import path, disposable save generations.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {Area:A,AreaStore:V,AreaPlay:P,Square:S}=require('../campaign/game-runtime.cjs');
const source=n=>fs.readFileSync(require.resolve('../game/'+n+'.js'),'utf8');
if(process.argv.includes('--built')){
 const html=fs.readFileSync(require.resolve('../ANDND-Play.html'),'utf8');
 const names=['spell-data','spell-practice','dm-rules','player-content','characters','tactics-map',
   'tactics','square-map','square','area','area-dm','dm-narrator','area-play','dm-tactics','area-store',
   'dm-link','square-ui','renderer','board3d'];
 for(const n of names)assert(html.includes(source(n).trim()),n+' source missing from current payload');
 console.log('Built HTML with matching runtime and presentation modules',require('node:crypto').createHash('sha256').update(html).digest('hex'));
}
const {memory,session,engage}=require('../campaign/autoplay-linked.cjs');
const raw=fs.readFileSync(require.resolve('../examples/The-Last-Edition.andnd'),'utf8');
const adventure=A.read(raw),map=adventure.encounter.map;
assert.equal(raw,A.canonical(require('../campaign/last-edition.cjs'))+'\n');
const gfx=['renderer','square-map','square-ui'].map(source).join('\n;');
const {draw,Lens}=vm.runInThisContext('(()=>{'+gfx+'\n;return {draw:SquareSurface,Lens}})()');
const label=gfx.slice(gfx.indexOf('function activate(id){'),gfx.indexOf('function tile(cell,u){'));
const bind=vm.runInThisContext('((s,send)=>{const layer=null;'+label+';return {click,activate}})');
let picks=0;
function openingHits(m,board,v){
 const actions=[],ui=bind(board,c=>actions.push(c)),sf=draw(m,board,v,ui.activate);
 for(const l of v.links){
   const t=sf.targets.find(p=>p.id===l.id);
   assert(t&&t.label===l.label);
   ui.click({target:{closest:()=>({dataset:{sq:'go-'+l.id}})},stopPropagation(){}});
   assert.deepEqual(actions.splice(0),[{kind:'passage',id:l.id}]);
   for(let k=0;k<8;k++){
     const cam=Object.assign(new Lens(),{board:true,pitch:.94,angle:-.16+k*Math.PI/4});
     cam.fit(390,460);
     const p=cam.xy(t,t.height*.5);
     assert(p.x>=0&&p.x<cam.w&&p.y>=0&&p.y<cam.h);
     assert(sf.pick(cam,p.x,p.y));
     assert.deepEqual(actions.splice(0),[{kind:'passage',id:l.id}]);picks++;
   }
 }
}
const copy=A.copy,fixture=mutate=>{
 const body=copy(adventure);delete body.digest;mutate(body.encounter.map.floors,body.encounter.map);
 return A.read(A.pack(body));
};
const bare=fixture(floors=>floors.forEach(f=>delete f.furnishings));
const empty=fixture(floors=>floors.forEach(f=>f.furnishings=[]));
const prop=(kind,...at)=>({kind,at});
let rejects=0;
function reject(mutate){
 assert.throws(()=>fixture(mutate),/Invalid measured map|[Ff]urnishing/);rejects++;
}
for(const value of [false,null,{},'rug',Array(65).fill(prop('rug',0,3)),[null],[{}],
 [prop('bookcase',0,0)],[{...prop('shelf',0,0),id:'office-in'}],
 [prop('bench',0)],[prop('rug',2,2,1)],[prop('bed','0',0)],[prop('shelf',-1,0)],[prop('rug',7,2)],
 [prop('rug',1,2)],[prop('rug',3,3)],[prop('table',2,2)],[prop('rug',0,3),prop('rug',0,3)],
 [prop('rug',2,5)],[prop('rug',3,5)],[prop('rug',3,1)],[prop('rug',6,2)]]){
 reject(([shop])=>shop.furnishings=value);
}
reject(([,office])=>office.furnishings=[prop('rug',4,3)]);
reject(([,office])=>office.furnishings=[prop('rug',6,4)]);
reject(([,office])=>office.furnishings=[prop('rug',0,2)]);
reject(([, ,loft])=>loft.furnishings=[prop('rug',5,1)]);
// The registered flight cuts through two cells. A hidden passage still
// reserves its own tile. Scenery is never a container for a route or item.
for(const [floor,q] of [[1,3],[1,4],[2,3],[2,4]]){
 const lock=copy(require('../campaign/lockhouse-map.json'));
 lock.floors[floor].furnishings=[prop('shelf',q,0)];
 assert.throws(()=>S.map(lock),/Blocked furnishing/);rejects++;
}
const secret=copy(require('../campaign/square.json'));
const yard=secret.floors[0];
yard.links[0]={...yard.links[0],from:[4,2],via:[4,1],hidden:true};
S.map(secret);yard.furnishings=[prop('column',4,1)];
assert.throws(()=>S.map(secret),/Blocked furnishing/);rejects++;
const original=copy(adventure);original.encounter.map.floors[0].furnishings=[];
assert.throws(()=>A.read(A.canonical(original)),/fingerprint/);
console.log('PASS The Last Edition · import matches generator, altered digest rejected,',rejects,'invalid prop placements or schemas refused.');
function version(area){
 const disk=memory(),vault=V.open(disk);
 const play=P.create(area,{seed:31,play:'a'.repeat(24)});
 vault.commit(V.add(vault.data,{area,play,draft:'',board:null}));
 assert.deepEqual(V.open(disk).current.area,area);
 return JSON.parse(disk.read(0)||disk.read(1)).payload.version;
}
assert.equal(version(bare),2);assert.equal(version(empty),5);assert.equal(version(adventure),5);
const model=S.map(map),neutral=S.map(bare.encounter.map);
const seen=new Set(),roles=new Set(),battles=new Set();
let rays=0;
function compare(board){
 const v=S.view(model,board),old=S.view(neutral,board),g=v.grid;
 assert(!Object.hasOwn(old,'furnishings'));
 const floor=map.floors.find(f=>f.id===board.floor);
 assert.deepEqual(v.furnishings,floor.furnishings);assert(g.measurement);
 assert.equal(g.measurement.residual,0);
 const fitted=draw(model,board,v,()=>{}),control=draw(neutral,board,old,()=>{});
 assert.equal(fitted.scenic,false);assert.deepEqual(fitted.targets,control.targets);
 for(const c of [-1,1]){
   const mesh=fitted.geometry([],{c});
   assert(mesh.length>0&&mesh.length%21===0&&mesh.every(Number.isFinite));
   assert(!Buffer.from(mesh.buffer).equals(Buffer.from(control.geometry([],{c}).buffer)));
 }
 if(board.battle){battles.add(board.floor);return}
 openingHits(model,board,v);openingHits(neutral,board,old);
 assert.deepEqual(v.units,old.units);assert.deepEqual(v.links,old.links);
 assert.deepEqual(g.cells,old.grid.cells);
 assert.deepEqual(g.paths(v,'hero'),old.grid.paths(old,'hero'));
 for(const o of v.furnishings){
   roles.add(o.kind);
   assert.equal(g.land(o.at),o.kind==='rug');
 }
 for(const c of g.cells)for(const t of g.cells){
   assert.deepEqual(g.sight(v,c,t),old.grid.sight(old,c,t));rays++;
 }
 seen.add(board.floor);
}
const game=session(adventure,31,{observe({board}){
 if(board?.battle&&!battles.has(board.floor))compare(board);
}});
game.story('talk','neta');game.begin();compare(game.board);
const finish=()=>{if(game.board.walk)game.send({kind:'finish'})};
function pass(id,to){
 const from=game.board.floor;
 const link=model.get(from).links.find(l=>l.id===id);
 game.send({kind:'passage',id});finish();
 assert.equal(game.board.floor,to);
 const dest=model.get(to),back=dest.links.find(l=>l.id===link.back);
 const {hero,ally}=game.board.positions;
 assert.deepEqual([hero.q,hero.r],back.from);assert.equal(dest.distance(hero,ally),5);
 assert(dest.walkable(hero)&&dest.walkable(ally));
}
assert.equal(engage(game),'victory');
pass('office-in','office');compare(game.board);
game.send({kind:'walk',cell:{q:3,r:3}});finish();
assert.deepEqual(game.board.positions.hero,{q:3,r:3});
game.send({kind:'take'});finish();assert.equal(game.board.itemOwner,'hero');
pass('loft-up','loft');compare(game.board);game.reload();
assert.equal(engage(game),'victory');
pass('office-down','office');assert(!game.slot.play.cleared);
pass('shop-in','shop');assert(game.slot.play.cleared);
assert.deepEqual([...seen],['shop','office','loft']);
assert.deepEqual([...battles],['shop','loft']);assert.equal(roles.size,8);
S.validate(bare.encounter.map,game.board); // same terminal state after replay without the fitted meshes
assert.equal(picks,64);
console.log('PASS 3 measured floors, 8 furniture kinds, 2 battles,',rays,'ordered sight and cover comparisons. Identical movement costs, targets and tactical history without props.');
console.log('PASS',picks,'model picks and eight label dispatches across fitted and bare floors.');
game.leave();game.story('finish','print');game.story('confirm');game.reload();
assert.equal(game.slot.play.ending,'print');
(async()=>{
 const backup=await V.backup(game.slot);
 const restored=await V.restore(backup,undefined,[adventure]);
 assert.deepEqual(restored,game.slot);
 await assert.rejects(V.restore(backup,undefined,[bare]),/Missing content/);
 console.log('PASS Four crossings, rug approach, item retrieval, party return and ending. Vault v5 for furnished maps, v2 retained for this legacy control. Cold replay and portable backup match.');
})().catch(error=>{console.error(error);process.exitCode=1});
