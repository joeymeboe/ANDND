'use strict';
const {make,top}=require('../models/parts.cjs');
const sides=[-1,1];
function model(id,kind,support,draw,surfaces=[]) {
  return make(id,kind,support,draw,surfaces,{source:{type:'original',design:'compact-furnishings-1'}});
}
// Fixed design variants, not permission for the room solver to squeeze a
// model. Retain vertical proportions and the original attachment height.
function compact(id,kind,source,w,d,surfaces=[]) {
  const sx=w/source.size[0],sy=d/source.size[1];
  return model(id,kind,'floor',({insert,reduced})=>{
    insert(reduced?source.far:source.geometry,([x,y,z])=>[x*sx,y*sy,z]);
  },surfaces);
}
function collection(){
  const previous=[...require('../extension/furniture.cjs').collection(),
    ...require('../extension/adornments.cjs').collection()];
  const from=kind=>previous.find(m=>m.kind===kind);
  return [
    compact('flat-stove','stove',from('stove'),4,4),
    compact('slim-wardrobe','wardrobe',from('wardrobe'),8,4),
    compact('small-stand','nightstand',from('nightstand'),4,4,top(5,3,3)),
    model('narrow-cot','bed','floor',({box,lathe,orb,reduced})=>{
      for(const x of sides)for(const y of sides) {
        lathe(x*1.7,y*5.7,0,.29,y<0?4.7:3.07,'oak-shadow',.26,8);
        if(!reduced)lathe(x*1.7,y*5.7,y<0?4.31:2.7,.29,.17,'bronze',.28,8);
      }
      for(const x of sides)box(x*1.77,0,1.24,.46,12,.63,'oak-mid');
      box(0,0,1.38,3.5,11.58,.46,'oak');
      box(0,-5.7,1.51,3.65,.43,2.94,'oak-mid');
      box(0,5.7,1.45,3.65,.43,1.19,'oak');
      box(0,0,1.81,3.76,10.94,.69,'linen');
      box(0,1.12,2.49,3.87,8.47,.36,'teal');
      box(0,-2.85,2.84,3.93,.53,.11,'parchment');
      for(const d of sides)box(0,4+d*.19,2.83,3.88,.16,.06,'bone');
      orb(0,-4.29,2.62,1.6,1,.52,'ivory');
    }),
    model('blanket-shelf','shelf','floor',({box,reduced})=>{
      box(0,-1.23,0,5.95,.43,11.96,'oak-shadow');
      for(const s of sides)box(s*2.75,0,0,.41,3,12,'oak');
      for(let j=0;j<=4;j++) {
        const z=j*2.88;
        box(0,0,z,6,3,.48,'oak-mid');
        if(j===4)continue;
        for(const s of sides)for(let k=0;k<3;k++){
          if(j===2&&s>0&&k>0)continue;
          const h=z+.49+k*.61;
          const x=s*1.24+(k===1?.08:-.06);
          const c=['linen','teal','ivory','dusk','bone'][(j+(s+1)+k)%5];
          box(x,0,h,2.17,2.03,.57,c);
          if(!reduced)box(x,.98,h+.31,2.11,.12,.12,'parchment');
        }
      }
    }),
    model('armorial-windmill','shield','wall',({patch,box,orb})=>{
      box(0,0,1.96,4.93,.3,4.98,'oak-dark');
      for(const [s,y,col] of [[1,.17,'brass'],[.9,.24,'wine']])
        patch([[-2.75*s,y,6.93],[-2.36*s,y,2.58],[0,y,3.71-3.71*s],[2.36*s,y,2.58],[2.75*s,y,6.93]],col);
      patch([[-.87,.28,1.96],[-.43,.28,4.48],[.43,.28,4.48],[.87,.28,1.96]],'bone');
      for(let k=0;k<4;k++) {
        const a=Math.PI/4+k*Math.PI/2;
        patch([[0,-.08],[1.96,-.12],[1.96,.44],[.28,.18]].map(([u,v])=>
          [Math.cos(a)*u-Math.sin(a)*v,.39,4.4+Math.sin(a)*u+Math.cos(a)*v]),'brass-light');
      }
      orb(0,.39,4.4,.24,.18,.24,'bronze');
    })
  ];
}
module.exports={collection};

