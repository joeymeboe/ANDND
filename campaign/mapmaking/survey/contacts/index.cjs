'use strict';
// Survey metadata only. A contact never authorizes visibility or movement.
const copy=x=>structuredClone(x),eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const issue=(code,subject,cause)=>({code,owner:'chat3',severity:'hold',subject,cause,suggestedChange:'Review the registered endpoints and source',evidenceRef:null});
const tuple=(a,n)=>Array.isArray(a)&&a.length===n&&a.every(Number.isFinite);
function join(register){
 const findings=[],rows=[],seen=new Map();
 try{
  if(!register||register.version!==1||!register.rooms||typeof register.rooms!=='object')throw Error('invalid register');
  for(const room of Object.values(register.rooms)){
   if(!Array.isArray(room.contacts)||!Array.isArray(room.samples))throw Error('invalid room');
   for(const c of room.contacts){
    if(typeof c.token!=='string'||!c.token||seen.has(c.token))throw Error('duplicate or invalid token');
    const row={source:c,room};seen.set(c.token,row);rows.push(row);
   }
  }
  const value=[];
  for(const {source:c,room} of rows){
   const findingsFor=[];const fail=(code,cause)=>findingsFor.push(issue(code,c.token,cause));
   const other=seen.get(c.reverse),m=c.measure;
   if(c.origin!==room.id||!other||other.source.reverse!==c.token||other.source.origin!==c.destination||
      other.source.destination!==c.origin||other.source.route!==c.route||c.token===c.reverse)
    fail('unmatched-reverse','The reciprocal identity or endpoints do not agree');
   if(c.permission!=='reader-only')fail('permission','Unknown contact authority');
   const sample=room.samples.find(s=>eq(s.at,c.at));
   if(!sample||sample.solid||!tuple(c.point,2)||!eq(c.point,sample.point))
    fail('landing','No matching registered open sample');
   if(!m||!['cardinal','offset','transfer','named'].includes(m.kind))fail('geometry','Unknown contact geometry');
   let aperture=null;
   if(m?.kind==='cardinal'){
    const edge=m.edge;
    if(!Array.isArray(edge)||edge.length!==2||!edge.every(p=>tuple(p,2))||!tuple(m.normal,2)||
      Math.abs(m.normal[0])+Math.abs(m.normal[1])!==1||
      ((edge[0][0]===edge[1][0])===(edge[0][1]===edge[1][1])))
      fail('edge','Cardinal edge or normal is not measured');
    if(m.aperture){
     const a=m.aperture,axis=edge?.[0]?.[0]===edge?.[1]?.[0]?1:0,otherAxis=1-axis;
     if(!tuple(a.center,2)||!Number.isFinite(a.span)||a.span<1||!edge||
        a.center[otherAxis]!==edge[0][otherAxis]||
        a.center[axis]-a.span/2<Math.min(edge[0][axis],edge[1][axis])||
        a.center[axis]+a.span/2>Math.max(edge[0][axis],edge[1][axis]))
       fail('aperture','Aperture is outside its registered edge');
     else aperture=copy(a);
    }else fail('unmeasured-width','No measured aperture on this edge');
   }else if(m?.aperture)fail('noncardinal-cut','Separate approaches do not define a wall cut');
   if(m?.kind!=='cardinal'&&!findingsFor.length)fail('separate-approach','Landing or transfer has no surveyed shared aperture');
   findings.push(...findingsFor);
   value.push({token:c.token,reverse:c.reverse,route:c.route,origin:c.origin,destination:c.destination,
    mode:c.mode,permission:c.permission,at:copy(c.at),point:copy(c.point),
    kind:m?.kind??null,edge:m?.kind==='cardinal'?copy(m.edge):null,
    normal:m?.kind==='cardinal'?copy(m.normal):null,
    aperture:findingsFor.length?null:aperture,status:findingsFor.length?'held':'confirmed'});
  }
  return {version:1,value,findings};
 }catch(e){return {version:1,value:null,findings:[issue('invalid-register','register',e.message)]}}
}
module.exports=Object.freeze({join});
