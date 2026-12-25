'use strict';
// UA Mystic p.22. Only board cells carry a measured landing, never a House
// destination. Pick the cheapest tier that reaches each visible square.
const mode='step-of-a-dozen-paces';
function landings(M,b,a,limit){
  if(a.psiWalked||a.psiRooted||a.grabbedBy||a.stationary||a.fly||
     !Number.isSafeInteger(limit)||limit<1||limit>5||
     Object.values(b.units).some(u=>!u.dead&&a!==u&&(M.perceives?!M.perceives(b,a,u):u.invisible&&!u.outlined)))return [];
  const out=[];
  for(const c of M.cells){
    if(c.block||M.occupied(b,c))continue;
    const feet=M.distance(a,c),cost=Math.ceil(feet/20);
    if(!(feet>0&&cost<=limit))continue;
    const line=M.sight(b,a,c);
    if(!line.visible||!line.clear)continue;
    out.push({cell:{q:c.q,r:c.r},feet,cost});
  }
  return out;
}
// Transposition, p.23. Only two occupied, known one-square footprints
// that can exchange places. Never relocate an exploration member.
function exchange(M,b,a,t,limit,add,log){
  if(limit<3||!t?.hp||t.dead||t===a||a.psiWalked||a.psiRooted||
     [a,t].some(u=>u.stationary||u.fly||u.grabbedBy||
       (M.perceives?!M.perceives(b,u===a?t:a,u):u.invisible&&!u.outlined)||
       !['Small','Medium'].includes(u.profile.size)||M.cell(b,u)?.block!==false||
       M.occupied(b,u)?.id!==u.id||M.occupied(b,u,u.id)))return;
  const feet=M.distance(a,t),line=M.sight(b,a,t);
  if(!line.visible||!line.clear||feet<=0||feet>60)return;
  const origin={q:a.q,r:a.r},cell={q:t.q,r:t.r};
  add('transposition',t.id,3,'bonus','Transposition · Swap with '+t.name+' · '+feet+
    ' ft · Bonus action · 3 psi · Your speed 0 until turn ends',()=>{
    Object.assign(a,cell,{move:0,psiRooted:true});
    Object.assign(t,origin);
    log(b,a.name+' · Transposition with '+t.name+'.');
  },{origin,cell});
}
function offer(M,b,a,limit,add,log){
  for(const {cell,feet,cost} of landings(M,b,a,limit)){
    const label='Step of a Dozen Paces to '+cell.q+','+cell.r+' · '+feet+
      ' ft · Bonus action · '+cost+' psi · Speed 0 until turn ends';
    add(mode,a.id,cost,'bonus',label,()=>{
      Object.assign(a,cell,{move:0,psiRooted:true});
      log(b,a.name+' · Step of a Dozen Paces · '+feet+' ft.');
    },{cell,origin:{q:a.q,r:a.r}});
  }
}
module.exports={mode,landings,offer,exchange};
