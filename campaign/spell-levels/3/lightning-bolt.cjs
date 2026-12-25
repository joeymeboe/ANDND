// PHB 2014 pp. 204–205, 255. The point is a direction marker, not the
// origin. Project only cardinal lines on the existing measured square grid.
// The host can opt into inclusion of the origin only as a separate choice.
'use strict';
const W=require('../../spell-world/targets.cjs');
const {ignite}=require('../../spell-world/ignition.cjs');
const check=v=>{if(!v)throw Error('Unmeasured lightning direction.')};
function spec({rank}){
  check(Number.isSafeInteger(rank)&&rank>=3&&rank<=7);
  return {target:{kind:'point',range:100,sight:false},material:{id:'fur-and-rod'},
    save:{ability:'dex',half:true},damage:{type:'lightning',count:rank+5,sides:6}};
}
function bind(scene,actor,target,targets,point){
  check(target.kind==='point'&&target.range===100&&point&&Array.isArray(targets)&&!targets.length);
  const origin=scene.entities.find(u=>u.id===actor)?.position;
  check(origin&&(point.z??0)===(origin.z??0));
  const direction={q:point.q-origin.q,r:point.r-origin.r};
  check(Math.abs(direction.q)+Math.abs(direction.r)===1);
  const requested=W.bind(scene,actor,target,[],point).point;
  const includeOrigin=scene.includeBoltOrigin??false;
  check(typeof includeOrigin==='boolean');
  const area={shape:'line',size:100,direction,kind:'either',includeOrigin};
  const b=W.bind(scene,actor,{...target,range:0,area},[],origin);
  const entities=new Map(scene.entities.map(u=>[u.id,u]));
  const {ids,cover,cells}=b.result;
  b.requested=requested;
  b.result={ids:[],cover:[],cells,ignite:[]};
  for(const [i,id] of ids.entries()){
    const u=entities.get(id);
    if(u.kind==='object'){
      if(ignite({...u}))b.result.ignite.push(id);
    }else{
      b.result.ids.push(id);b.result.cover.push(cover[i]);
    }
  }
  return b;
}
function preview(scene,actor,target,point){
  const {result}=bind(scene,actor,target,[],point);
  return {ids:result.ids.filter(k=>scene.known(actor,k)),cells:result.cells.filter(p=>scene.knownPoint(actor,p))};
}
module.exports={id:'lightning-bolt',level:3,spec,bind,preview};
