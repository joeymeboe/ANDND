const assert=require('node:assert/strict'),fs=require('node:fs');
const logic=['renderer','navigation'].map(n=>fs.readFileSync('game/'+n+'.js','utf8')).join('\n');
const {Lens,encounter,dist,pin,undo,plan,walkPath}=new Function(logic+'\nreturn {Lens,encounter,dist,pin,undo,plan,walkPath}')();
const b=encounter(),lens=new Lens();
let pairs=0, views=0;
for(const a of b.cells){
 for(const c of b.cells){
   let route=b.find(a,c);
   if(a.block||c.block){assert.equal(route,null);continue}
   assert(route);let u=a;
   for(let next of route){assert(!next.block);assert(Math.abs(dist(u,next)-.64*Math.sqrt(3))<1e-6);u=next}
   assert.equal(u,c);pairs++;
 }
}
assert.equal(plan(b,b.cellAt(-2,0)),'');assert(pin(b));assert.equal(plan(b,b.goal),'');
assert.equal(b.route.length,6);assert.equal(b.budget,8);
assert(plan(b,b.wolf));assert.equal(b.route.length,6);
undo(b);assert.equal(b.route.length,2);undo(b);assert(!b.route.length);
b.budget=1;assert(plan(b,b.goal));assert.equal(b.route.length,0);
for(let n=0;n<12;n++)for(let pitch of [.51,.79,1.2,Math.PI/2])for(let zoom of [.8,1,1.55])for(const board of [false,true]){
 Object.assign(lens,{angle:n*Math.PI/6,pitch,zoom,board});
 lens.fit(n%2===0?412:864,n%2===0?820:352);
 for(let c of b.cells){
   let p=lens.xy(c);assert(dist(lens.ground(p.x,p.y),c)<1e-6);views++;
 }
}
let baker={x:1.8,y:1.8};
for(let n=0;n<36;n++){
 const start={x:-2,y:n/4-4};
 let route=walkPath(start,{x:2.78,y:3.42},baker),a=start;
 for(let q of route){for(let j=0;j<100;j++)assert(dist({x:a.x+(q.x-a.x)*j/100,y:a.y+(q.y-a.y)*j/100},baker)>.805);a=q}
}
console.log({pairs,views},'Route, budget, pin, undo, camera inverse and pedestrian clearance passed.');
