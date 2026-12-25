'use strict';
// PHB 2014 p. 285. Rectilinear 10-foot panels on a measured plane.
// A trusted map supplies reviewed cuts and optional forced placements.
// The optional volume path accepts only a complete measured lattice.
const Space=require('../../spell-world/space.cjs');
const {distance,graph}=require('../../spell-world/geometry.cjs');
const id='wall-of-force',level=5;
const check=x=>{if(!x)throw Error('Invalid force wall.')};
const axes=['q','r','z'];
const point=p=>p&&axes.every(a=>Number.isSafeInteger(p[a])&&Math.abs(p[a])<Number.MAX_SAFE_INTEGER/4);
// Grid coordinates are centers. Use actual square panels and round shells,
// not graph distance, to cut cardinal center-to-center links. Range alone
// follows the shared five-foot distance rule. Refuse uncertain clearance.
function shell(axis,panels,p){
  const {center:c,radiusFeet}=p,dome=axis==='dome';
  check((dome||axis==='sphere')&&panels.length===0&&point(c)&&[5,10].includes(radiusFeet)&&
    p.riseFeet===undefined&&p.runFeet===undefined);
  if(dome)check(p.solidFloor===true);
  // c names the voxel at the positive corner of the eight central cells.
  // Half-integer offsets keep the whole 1/4-inch skin clear of every node.
  const r=radiusFeet/5,origin={q:c.q-.5,r:c.r-.5,z:c.z-.5};
  const low={q:c.q-r-1,r:c.r-r-1,z:dome?c.z:c.z-r-1};
  const high={q:c.q+r,r:c.r+r,z:c.z+r};
  const inside=x=>axes.reduce((n,a)=>n+(x[a]-origin[a])**2,0)<r*r;
  // With this offset, the nearest point on an axial link with both
  // endpoints outside still lies outside (even across the middle).
  const cuts=(a,b)=>inside(a)!==inside(b);
  function clear(x){
    const gap=axes.map(a=>Math.abs(x[a]-origin[a]));
    return Math.hypot(...gap.map(d=>d+.5))<r-1/480||
      Math.hypot(...gap.map(d=>d-.5))>r+1/480;
  }
  return {low,high,origin,cuts,clear,dome};
}
function plane(axis,panels,p){
  const o=panels[0],flat=axis==='horizontal';
  check((flat||axis==='inclined')&&panels.length===10&&p.center===undefined&&p.radiusFeet===undefined&&
    panels.every((x,i)=>point(x)&&x.q===o.q&&x.z===o.z&&x.r===o.r+2*i));
  // Each ten-foot square extends two cells in r. Inclined panels
  // rise eight feet over six, giving an exact ten-foot second side.
  if(flat)check(p.riseFeet===undefined&&p.runFeet===undefined);
  else check(p.riseFeet===8&&p.runFeet===6);
  const low={q:o.q-(flat?0:1),r:o.r,z:o.z};
  const high={q:o.q+1,r:o.r+19,z:o.z+1};
  const origin={q:o.q+(flat ? .5 : 0),r:o.r+.5,z:o.z+.5};
  function cuts(a,b){
    if(flat)return a.z!==b.z;
    // In these two layers the sloped panel meets each horizontal
    // center line 3/8 cell from the middle. Only the central column
    // has a vertical crossing. Never extend the plane past its ends.
    if(a.z!==b.z)return a.q===o.q;
    const side=x=>4*(x.q-o.q)-3*(x.z-origin.z)>0;
    return side(a)!==side(b);
  }
  // Every occupied voxel in this small prism can touch the material
  // or its rim. Leave pushes and partial clearance to a larger survey.
  return {low,high,origin,cuts,clear:()=>false};
}
function volume(s,q,p){
  const {axis,actor,place,panels}=q,site=s.places[place];
  check(Array.isArray(panels)&&Number.isSafeInteger(s.clock)&&s.clock>=0&&
    Number.isSafeInteger(s.clock+600)&&p?.clearOrigin===true&&p.surveyed===true&&
    p.clearance===true&&p.contactFree===true&&p.etherealAbsent===true&&!site.ethereal&&
    Array.isArray(p.pushes)&&!p.pushes.length&&!s.pendingContacts&&!s.pendingFall&&!s.spellPath);
  const {low,high,origin,cuts,clear,dome}=panels.length?plane(axis,panels,p):shell(axis,panels,p);
  const map=graph(site),caster=map.position(s.units[actor].position);
  check(site.cells.every(point)&&distance(caster,origin)<=120);
  const within=x=>axes.every(a=>x[a]>=low[a]&&x[a]<=high[a]);
  // A dome on solid ground cannot imply any floor rule. Refuse a
  // measured lower layer beneath its footprint, even if disconnected.
  if(dome)check(!site.cells.some(x=>x.z===low.z-1&&within({...x,z:low.z})));
  for(const {from,to} of site.links){
    check(point(from)&&point(to));
    if(within(from)||within(to))check(axes.filter(k=>from[k]!==to[k]).length===1);
  }
  const edges=[];
  for(let i=low.q;i<=high.q;i++)for(let j=low.r;j<=high.r;j++)for(let z=low.z;z<=high.z;z++){
    const a={q:i,r:j,z};
    check(point(map.position(a)));
    for(const k of axes){
      if(a[k]===high[k])continue;
      const b={...a,[k]:a[k]+1};
      check(map.edge(a,b)?.feet===5&&map.edge(b,a)?.feet===5);
      if(!cuts(a,b))continue;
      check(!['walk','ray','spread'].some(kind=>Space.blocked(s,place,a,b,kind)));
      edges.push([a,b]);
    }
  }
  for(const u of Object.values(s.units)){
    if(u.place!==place||u.occupies===false)continue;
    check(point(u.position)&&!u.occupiedCells&&[u.width,u.heightCells].every(n=>[1,2,3,4].includes(n)));
    for(let i=0;i<u.width;i++)for(let j=0;j<u.width;j++)for(let z=0;z<u.heightCells;z++){
      const x={q:u.position.q+i,r:u.position.r+j,z:u.position.z+z};
      check(point(map.position(x))&&(!within(x)||clear(x)));
    }
  }
  return install(s,actor,place,edges);
}
function place(s,q,prepared){
  check(s.revision===q.revision&&q.id===id&&Number.isInteger(q.rank)&&q.rank>=level&&q.rank<=7);
  const {actor,place,axis,panels}=q;
  check(['hero','ally'].includes(actor)&&s.units[actor]?.place===place&&s.places[place]?.authorized);
  if(['horizontal','inclined','sphere','dome'].includes(axis))return volume(s,q,prepared);
  check(['q','r'].includes(axis)&&Array.isArray(panels)&&panels.length>0&&panels.length<=10);
  check(Number.isSafeInteger(s.clock)&&s.clock>=0&&prepared?.clearOrigin===true);
  const cross=axis==='q'?'r':'q',map=graph(s.places[place]);
  const fixed=panels[0][axis],z=panels[0].z??0;
  const ordered=panels.map(p=>p[cross]).sort((a,b)=>a-b);
  check(ordered.every((n,i)=>Number.isSafeInteger(n)&&n===ordered[0]+2*i));
  const origin=map.position(panels[0]);
  check(distance(s.units[actor].position,origin)<=120);
  const edges=[];
  for(const p of panels){
    check(fixed===p[axis]&&(p.z??0)===z);
    for(const i of [0,1]){
      const a={q:p.q,r:p.r,z,[cross]:p[cross]+i},b={...a,[axis]:fixed+1};
      check(map.edge(a,b)||map.edge(b,a));edges.push([a,b]);
    }
  }
  const cuts=Object.entries(s.units).filter(([,u])=>{
    if(u.place!==place||u.occupies===false)return false;
    const b=u.position,w=u.width??1;
    check(Number.isInteger(w)&&w>=1&&w<=4&&(b.z??0)===z);
    return b[axis]<=fixed&&b[axis]+w>fixed+1&&b[cross]<ordered.at(-1)+2&&b[cross]+w>ordered[0];
  }).map(([k])=>k);
  const moves=prepared.pushes??[];
  check(Array.isArray(moves)&&moves.length===cuts.length);
  let start=s;
  if(cuts.length){
    check(moves.every(m=>cuts.includes(m.id)));
    for(const m of moves){
      const u=s.units[m.id],old=u.position,pos=m.position;
      check(pos[cross]===old[cross]&&(pos.z??0)===z&&
        (pos[axis]===fixed+1||pos[axis]+u.width===fixed+1));
    }
    const moved=Space.land(s,q.revision,place,moves);check(moved.arrived);
    start=moved.state;start.revision=s.revision;
  }
  return install(start,actor,place,edges);
}
function install(s,actor,place,edges){
  const instance='force-'+actor+'-'+(s.revision+1);
  check(!Object.values(s.walls).some(w=>w.spell===id&&w.owner===actor));
  const next=Space.wall(s,s.revision,instance,{place,edges});
  Object.assign(next.walls[instance],{spell:id,owner:actor,until:s.clock+600});
  return {state:next,instance};
}
function end(s,revision,instance,reason){
  const w=s.walls[instance];
  check(w?.spell===id&&(['lost-focus','disintegrate'].includes(reason)||
    (reason==='expiry'&&s.clock>=w.until)));
  return Space.wall(s,revision,instance,null);
}
module.exports=Object.freeze({id,level,place,end});
