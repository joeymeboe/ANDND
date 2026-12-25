// PHB 2014 p. 285. One measured section per 10-foot panel. The host must
// supply the actual section cuts for a curved surface on this floor.
'use strict';
const {check}=require('../../spell-rulings/host.cjs');
const {key,graph}=require('../../spell-world/geometry.cjs');
const {land,restricted}=require('../../spell-world/space.cjs');
const S=require('../../spell-world/surfaces.cjs');
const id='wall-of-ice';
function panels(a,f){
  const {axis,panels}=a;
  check(['q','r'].includes(axis)&&Array.isArray(panels)&&panels.length===10);
  const along=axis==='q'?'r':'q',first=S.point(panels[0]);
  return panels.map((p,i)=>{
    const cell=f.aim(p);
    check(cell[axis]===first[axis]&&cell.z===first.z&&cell[along]===first[along]+2*i);
    const edges=[0,1].map(n=>{
      const from=f.aim({...cell,[along]:cell[along]+n});
      return [from,f.cell({...from,[axis]:from[axis]+1})];
    });
    return {hp:30,edges};
  });
}
function curved(a,f){
  // Require a reviewed horizontal section through the center, with each
  // inside-to-outside cut exactly once. No automatic choice of section HP
  // groups for a curved edge and no extrapolation to another height.
  check(['dome','sphere'].includes(a.shape)&&a.equator===true&&a.gridApproved===true&&
    [5,10].includes(a.radius)&&Array.isArray(a.sections)&&a.sections.length);
  const center=f.aim(a.center),r=a.radius/5;
  const inside=(i,j)=>Math.hypot(i+0.5,j+0.5)<=r;
  const needed=new Set();
  for(let i=-r;i<r;i++)for(let j=-r;j<r;j++)if(inside(i,j)){
    const from=f.aim(S.offset(center,i,j));
    for(const [dq,dr] of [[1,0],[-1,0],[0,1],[0,-1]])if(!inside(i+dq,j+dr)){
      const to=f.cell(S.offset(from,dq,dr));
      needed.add(key(from)+'>'+key(to));
    }
  }
  const sections=a.sections.map(group=>{
    check(Array.isArray(group)&&group.length>0);
    const edges=group.map(pair=>{
      check(pair.length===2);
      const [from,to]=pair.map(f.cell);
      check(needed.delete(key(from)+'>'+key(to)));
      return [from,to];
    });
    return {hp:30,edges};
  });
  check(!needed.size);
  return sections;
}
function inspect(s,a,f){
  check(a.solid===true&&a.clearance===true&&a.placementApproved===true);
  const sections=a.shape==='panels'?panels(a,f):curved(a,f);
  const all=sections.flatMap(x=>x.edges),map=graph(restricted(s,f.place));
  for(const [from,to] of all)check(map.edge(from,to)||map.edge(to,from));
  // Between-cell walls cannot cut a one-cell creature. Centered panel cuts
  // displace every creature at the measured center line to an approved side.
  check(a.placement==='between'||a.placement==='center'&&a.shape==='panels');
  const initial=a.placement==='between'?[]:f.creatures(all.map(x=>x[0]));
  check(Array.isArray(a.pushes)&&a.pushes.length===initial.length);
  const pushes=a.pushes.map(({id,position})=>{
    check(initial.includes(id));
    const current=s.units[id].position,to=f.cell(position);
    check(map.edge(current,to)?.walk&&S.same(to,{...current,[a.axis]:to[a.axis]})&&
      Math.abs(to[a.axis]-current[a.axis])===1);
    return {id,position:to};
  });
  if(pushes.length)check(land(s,s.revision,f.place,pushes).arrived);
  return {shape:a.shape,sections,initial,pushes};
}
function create(s,link,{shape,sections,initial,pushes},draw){
  const t=link.surface;
  Object.assign(t,{shape,thickness:1,sections,entered:{},damage:{
    enter:{ability:'con',type:'cold',count:5+link.rank-6,sides:6}}});
  if(pushes.length){
    const {arrived,state}=land(s,s.revision,t.place,pushes);
    check(arrived);s.units=state.units;
    s.last.events=S.hit(s,link,initial,{ability:'dex',type:'cold',count:10+2*(link.rank-6),sides:6},draw);
  }
}
// Consume a resolved, reviewed attack from the host. The attacker already
// paid the action. Never accept totals, damage rolls or proof from the phone.
function strike(s,e){
  const link=S.source(s,e,id),{section,damage,type,total,natural}=e;
  check(e.paid===true&&Number.isSafeInteger(section)&&section>=0&&
    Number.isSafeInteger(damage)&&damage>=0&&damage<=Number.MAX_SAFE_INTEGER/2&&
    Number.isSafeInteger(total)&&Number.isSafeInteger(natural)&&natural>=1&&natural<=20&&
    ['acid','bludgeoning','cold','fire','force','lightning','necrotic','piercing','poison',
      'psychic','radiant','slashing','thunder'].includes(type)&&link.surface.sections[section]?.hp>0);
  const n=structuredClone(s),panel=S.source(n,e,id).surface.sections[section];
  const hit=natural===20||natural!==1&&total>=12;
  if(hit&&!['poison','psychic'].includes(type))panel.hp=Math.max(0,panel.hp-damage*(type==='fire'?2:1));
  n.revision++;
  return n;
}
module.exports={...S.rule({id,range:120,material:'quartz',save:true,inspect,create}),strike};
