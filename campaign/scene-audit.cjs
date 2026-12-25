// Compare compiled meshes, hit targets and navigation for an isolated layout.
// This capability probe simulates all known facts. It is never a player view.
'use strict';
const assert=require('node:assert/strict');
const crypto=require('node:crypto'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {Area:A,AreaPlay:P}=require('./game-runtime.cjs');
const source=['square-map','square-ui'].map(n=>fs.readFileSync(path.join(__dirname,'../game/'+n+'.js'),'utf8')).join('\n;');
const draw=vm.runInThisContext('(()=>{const TAU=Math.PI*2;'+source+';return SquareSurface})()');
function audit(area){
  A.read(A.canonical(area));
  const shapes=new Set(),triangles=[],levels=new Set();
  let routes=0,concealed=0;
  for(const room of area.rooms){
    levels.add(room.region+'.'+room.level);
    const s=P.create(area,{play:'local-probe',seed:1});
    s.at={hero:room.place,ally:room.place};
    for(const [i,id] of ['hero','ally'].entries()){
      const [q,r]=room.seats[i];s.positions[id]={q,r};
    }
    const source=P.scene(area,s);
    s.known.hero=area.facts.map(f=>f.id);
    for(const leg of area.journey?.legs||[])if(leg.fare)s.owners[leg.fare]='hero';
    const v=P.scene(area,s);
    const mesh=view=>draw(null,{floor:view.grid.id,doors:[]},view,()=>{});
    const visible=mesh(source),surface=mesh(v);
    assert.equal(visible.targets.length,source.links.length);
    assert.equal(surface.targets.length,v.links.length);
    assert.equal(surface.targets.length,area.routes.filter(r=>r.from===room.place||r.to===room.place&&r.back).length);
    concealed+=surface.targets.length-visible.targets.length;
    const low=surface.geometry([],{c:-1}),full=surface.geometry([],{c:1});
    assert(low.length>0&&full.length>=low.length&&full.length%21===0);
    assert(full.every(Number.isFinite));
    let zmin=Infinity,zmax=-Infinity;
    for(let i=2;i<full.length;i+=7){zmin=Math.min(full[i],zmin);zmax=Math.max(full[i],zmax)}
    assert(zmax-zmin>1,'Scene lacks depth');
    const digest=sf=>crypto.createHash('sha256').update(sf.geometry([],{c:1})).digest('hex');
    assert.equal(digest(surface),digest(mesh(v)));
    if(surface.targets.length>visible.targets.length)assert.notEqual(digest(visible),digest(surface));
    shapes.add(digest(surface));
    triangles.push(full.length/21);
    const {grid}=v;
    const paths=grid.paths(v,'hero');
    for(const link of v.links){
      const t=surface.targets.find(x=>x.id===link.id);
      const [q,r]=link.via,p=surface.xy({q,r});
      assert(t&&t.x===p.x&&t.y===p.y&&t.label===link.label);
      assert(!grid.walkable({q,r}));
      assert(paths.has(link.from.join(',')));
      assert(!mesh({...v,links:v.links.filter(e=>e.id!==link.id)}).targets.some(x=>x.id===link.id));
      routes++;
    }
    assert.equal(paths.size,grid.cells.filter(x=>!x.block).length);
  }
  return {scenes:area.rooms.length,levels:levels.size,shapes:shapes.size,routes,concealed,
    minTriangles:Math.min(...triangles),maxTriangles:Math.max(...triangles)};
}
module.exports={audit};
if(require.main===module){
 try{
   const a=A.read(fs.readFileSync(process.argv[2],'utf8'));
   console.log('PASS current renderer and route geometry',audit(a));
 }catch{console.error('Layout audit failed. Inspect the local staged copy.');process.exitCode=1}
}
