'use strict';
// Geometry precomputation never supplies sight, discovery, lighting or travel.
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const fail=(id,cause)=>({code:'visibility-held',owner:'chat3',severity:'hold',subject:id,cause,suggestedChange:'Review the outline and any barriers',evidenceRef:null});
const point=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite);
function prepare(room){
 if(!room||typeof room.id!=='string'||!Array.isArray(room.samples))return {version:1,value:null,findings:[fail('room','Invalid room')]};
 const values=[],findings=[],a=room.outline;
 for(const s of room.samples.filter(s=>!s.solid)){
  let mode='withheld',cell=null;
  if(room.status==='measured'&&!room.hold&&a?.basis==='reviewed-mask'&&Array.isArray(a.loops)&&a.loops.length===1&&Array.isArray(a.internal)&&point(s.point)){
   const loop=a.loops[0],valid=Array.isArray(loop)&&loop.length>=4&&loop.every((p,i)=>{
    if(!point(p)||!p.every(v=>Number.isInteger(v/10))||!point(loop[(i+1)%loop.length]))return false;
    const q=loop[(i+1)%loop.length];return (p[0]===q[0])!==(p[1]===q[1]);
   });
   if(valid){
    const [x,y]=s.point,rect=[x-5,y-5,x+5,y+5];
    const blockers=a.internal.some(seg=>!Array.isArray(seg)||seg.length!==2||!seg.every(point)||
     (Math.max(seg[0][0],seg[1][0])>=rect[0]&&Math.min(seg[0][0],seg[1][0])<=rect[2]&&
      Math.max(seg[0][1],seg[1][1])>=rect[1]&&Math.min(seg[0][1],seg[1][1])<=rect[3]));
    const onGrid=Number.isInteger(x/10-.5)&&Number.isInteger(y/10-.5);
    // Require all four corners inside a reviewed cell. No extra cells are
    // invented from history, sight or any external position list.
    const inside=(px,py)=>{let v=false;for(let i=0,j=loop.length-1;i<loop.length;j=i++){
      const [xi,yi]=loop[i],[xj,yj]=loop[j];
      if((yi>py)!==(yj>py)&&px<(xj-xi)*(py-yi)/(yj-yi)+xi)v=!v;
    }return v};
    if(onGrid&&!blockers&&[[x-4.999,y-4.999],[x+4.999,y-4.999],[x+4.999,y+4.999],[x-4.999,y+4.999]].every(p=>inside(...p))){
     cell=[[x-5,y-5],[x+5,y-5],[x+5,y+5],[x-5,y+5]];
     const full=a.internal.length===0&&loop.every(([u,v],i)=>{const [w,z]=loop[(i+1)%loop.length];return (w-u)*(y-v)-(z-v)*(x-u)>0});
     mode=full?'full':'partial';
    }
   }
  }
  if(mode==='withheld')findings.push(fail('position','Reviewed local cell or clear barrier geometry is unavailable'));
  values.push({at:structuredClone(s.at),mode,cell});
 }
 return {version:1,value:{room:room.id,positions:values},findings};
}
function visible(precomputed,observation){
 if(!precomputed||precomputed.version!==1||!precomputed.value||!observation||
    observation.place!==precomputed.value.room||observation.canSee!==true||
    observation.current!==true||observation.pending!==false||observation.combat!==false||
    observation.paused!==false||!Array.isArray(observation.cells)||
    !observation.cells.some(c=>equal(c,observation.position)))return {version:1,value:null,findings:[fail('observation','Current personal sight and witnessed position required')]};
 const v=precomputed.value.positions.filter(p=>equal(p.at,observation.position));
 if(v.length!==1||v[0].mode==='withheld')return {version:1,value:null,findings:[fail('position','Visible geometry unavailable')]};
 // Return the current local cell only. This stable bounded slice neither
 // serializes other positions nor exposes undiscovered rooms or objects.
 return {version:1,value:{mode:'local',cell:structuredClone(v[0].cell)},findings:[]};
}
module.exports=Object.freeze({prepare,visible});
