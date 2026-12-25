'use strict';
const {make,top}=require('../models/parts.cjs');
const sides=[-1,1];
// Back panels and book spines face the front (+Y). The shelf itself stands
// on the floor. It cannot move a wall or create access to another space.
function shelf(width,rows) {
  const h=rows*2.57+1.01;
  const colors=['dusk','madder','bone','teal','linen','velvet','oak-mid','wine'];
  return make(width===6?'bookcase-narrow':'bookcase','shelf','floor',({box,reduced})=>{
    box(0,-1,0,width-.38,.34,h-.28,'oak-dark');
    for(const s of sides) {
      box(s*(width/2-.42),0,0,.33,2.64,h-.23,'oak');
      box(s*(width/2-.42),1.34,.22,.42,.21,h-.61,'oak-light');
    }
    for(let j=0;j<=rows;j++) {
      const z=j*2.57;
      box(0,0,z,width-.42,2.54,.38,'oak-mid');
      if(j===rows) break;
      const n=Math.floor((width-1.65)/.62);
      for(let i=0;i<n;i++) {
        if((i===n-2&&j%3===0)||(i===1&&j===1))continue;
        const x=(i-(n-1)/2)*.62, q=1.48+.19*((j*7+i*5)%4);
        box(x,.05,z+.38,.59,1.93,q,colors[(i+3*j)%colors.length]);
        if(!reduced)box(x,1.03,z+q,.51,.083,.122,'brass');
      }
    }
    box(0,0,.11,width,2.98,.28,'oak-shadow');
    box(0,0,h-.63,width-.32,2.85,.38,'oak-light');
    box(0,0,h-.26,width,3,.26,'oak-dark');
  });
}
function trunk(id,kind,w,d,h){
  return make(id,kind,'floor',({box,orb,reduced})=>{
    box(0,0,.04,w-.34,d-.32,h-.21,'oak');
    box(0,0,0,w,d,.24,'charcoal');
    for(const z of [h*.7,h-.19])box(0,0,z,w-.06,d-.06,.19,'oak-light');
    for(const s of sides){
      const x=s*w*.32;
      box(x,0,.07,.26,d-.02,h-.38,'iron');
      box(x,0,h-.33,.28,d,.33,'iron');
      if(!reduced)for(const z of [.32,h-.42])orb(x,d*.5-.07,z,.074,.061,.074,'brass');
    }
    box(0,d/2-.12,h*.45,.62,.2,h*.4,'brass');
    box(0,d/2-.02,h*.55,.24,.04,h*.18,'oak-dark');
  });
}
function desk(id,kind,w,d,h){
  return make(id,kind,'floor',({box,lathe,orb,reduced})=>{
    const a=w/2-.67,b=d/2-.6;
    for(const sx of sides)for(const sy of sides){
      lathe(a*sx,b*sy,0,.3,h-.51,'oak',.4,8);
      if(!reduced)for(const z of [.2,h-1.5])lathe(a*sx,b*sy,z,.43,.29,'oak-light');
    }
    box(0,-b,1,w-1.2,.33,.54,'oak-shadow');
    box(0,0,h-1.56,w-.8,d-.73,.95,'oak-shadow');
    for(const s of sides){
      box(s*w*.236,b+.29,h-1.43,w*.432,.13,.71,'oak-mid');
      orb(s*w*.236,b+.45,h-1.07,.21,.15,.16,'brass');
    }
    box(0,0,h-.69,w-.27,d-.19,.24,'oak-dark');
    box(0,0,h-.45,w,d,.41,'oak-light');
    box(0,0,h-.19,w-1,d-.89,.19,'felt');
  },top(h,w-1,d-1));
}
function collection(){
  return [shelf(10,5),shelf(6,4),trunk('small-chest','chest',4,3,3),
    trunk('low-locker','footlocker',6,3,3),trunk('painted-box','toy-chest',5,3,3),
    desk('writing-desk','desk',9,5,5),desk('work-bench','worktable',12,6,6),
    make('papers','papers','top',({box,rod,reduced})=>{
      box(0,.08,0,2.66,1.71,.11,'oak-light');
      box(.12,0,.1,2.54,1.72,.15,'linen');
      box(-.06,.14,.25,2.68,1.65,.06,'parchment');
      if(!reduced)for(let i=0;i<4;i++)box(-.36,.5-i*.26,.31,1.38-i*.074,.065,.014,'umber');
      rod([-.92,-.42,.34],[1.16,.77,.46],.08,'charcoal',.027);
      rod([.22,.24,.43],[1.07,.72,.51],.22,'bone',.024);
    }),
    make('braced-crate','crate','floor',({box,rod})=>{
      box(0,0,.1,3.72,3.72,3.8,'oak-mid');
      for(const z of [0,3.57])box(0,0,z,4,4,.43,'oak-light');
      for(const s of sides){
        for(const k of sides)box(s*1.8,k*1.8,0,.4,.4,4,'oak');
        rod([-1.66,s*1.87,.42],[1.66,s*1.87,3.55],.13,'oak-light');
        rod([s*1.87,1.66,.42],[s*1.87,-1.66,3.55],.13,'oak-light');
      }
    },top(4,3,3))];
}
module.exports={collection};

