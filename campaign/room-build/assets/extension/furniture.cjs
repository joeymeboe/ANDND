'use strict';
const {make,top}=require('../models/parts.cjs');
const sides=[-1,1];
const floor=(id,kind,draw,surfaces=[])=>make(id,kind,'floor',draw,surfaces,
  {source:{type:'original',design:'chamber-woodwork-1'}});
function bed(kind,w,d,cloth){
  const bunk=kind==='bunk',canopy=kind==='canopy-bed',crib=kind==='crib';
  const h=canopy?15:bunk?11:crib?6:7;
  return floor('turned-'+kind,kind,({box,lathe,orb,rod,reduced})=>{
    const x=w/2-.43,y=d/2-.43;
    for(const s of sides)for(const t of sides){
      const z=t<0||bunk||canopy||crib?h:4.7;
      lathe(s*x,t*y,0,.32,z,'oak-mid',.27);
      lathe(s*x,t*y,z-.54,.39,.28,'brass');
      orb(s*x,t*y,z,.37,.37,.4,'oak-light');
    }
    for(const z of bunk?[1.3,7.2]:[1.55]){
      box(0,0,z,w-.55,d-.62,.72,'oak-shadow');
      box(0,0,z+.72,w-1.02,d-1.16,.72,'linen');
      box(0,d*.105,z+1.44,w-.91,d*.67,.31,cloth);
      box(0,-d*.214,z+1.75,w-.98,.62,.15,'parchment');
      for(const s of w>9?sides:[0])
        orb(s*w*.202,-d*.31,z+1.48,w*(w>9?.18:.34),d*.105,.52,'ivory');
      for(const s of sides){
        box(s*(w/2-.53),d*.105,z+.66,.24,d*.67,.97,cloth);
        if(!reduced)box(0,d*.32+s*.22,z+1.75,w-.94,.15,.04,'bone');
      }
    }
    if(crib){
      for(const s of sides){
        box(0,y*s,2.1,w-.7,.4,h-2.1,'oak');
        box(s*x,0,h-.42,.5,d-.6,.42,'oak-light');
        for(let i=-3;i<=3;i++)lathe(s*x,i*y/4,2.1,.11,h-2.4,'oak');
      }
    }else{
      box(0,-y,2,w-.75,.49,Math.min(4.2,h-2),'oak-mid');
      box(0,-y+.26,3.3,w-1.7,.15,2.35,'oak-dark');
      box(0,-y+.37,3.58,w-2.2,.16,1.78,cloth);
      box(0,y,1.7,w-.81,.46,2.5,'oak');
    }
    if(bunk){
      for(const s of sides)box(s*x,0,9.48,.36,d-.6,.58,'oak-mid');
      for(const dx of [-1,1])lathe(x+.14,dx*1.36,0,.17,9.7,'oak-light');
      for(let i=1;i<=5;i++)rod([x+.14,-1.36,i*1.53],[x+.14,1.36,i*1.53],.14,'oak');
    }
    if(canopy){
      box(0,0,h-.7,w,d,.54,'oak-mid');
      box(0,0,h-.47,w-.1,d-.1,.46,cloth);
      for(const s of sides){
        box(0,s*y,h-1.84,w-.52,.42,1.15,cloth);
        box(0,s*y,h-1.93,w-.48,.46,.19,'brass');
        for(const t of sides){
          const a=s*(x-.62),b=t*(y-.68);
          lathe(a,b,.18,.94,7.4,cloth,.43);
          lathe(a,b,7.52,.43,h-8.2,cloth,.98);
          lathe(a,b,7.34,.56,.49,'brass');
        }
      }
    }
  });
}
function collection(){
  return [
    bed('bed',7,13,'teal'),bed('bed-large',11,14,'wine'),
    bed('bunk',7,13,'dusk'),bed('crib',5,8,'felt'),
    bed('canopy-bed',12,15,'velvet'),
    floor('arched-wardrobe','wardrobe',({box,orb,lathe})=>{
      box(0,0,0,9.5,3.9,.8,'oak-dark');
      box(0,0,.8,9,3.47,13.7,'oak-shadow');
      for(const s of sides){
        box(s*2.12,1.78,1,4.05,.36,13.2,'oak-mid');
        for(const [z,h] of [[1.53,3.45],[5.62,8.03]]){
          box(s*2.12,2,z,3.49,.16,h,'oak-dark');
          box(s*2.12,2.1,z+.24,3.01,.11,h-.48,'oak');
        }
        orb(s*.52,2.25,7.3,.24,.21,.27,'brass-light');
        lathe(s*4.43,1.56,.77,.33,13.72,'oak-light');
      }
      box(0,0,14.5,9.64,4,.56,'oak-light');
      box(0,0,15.06,9.99,4.36,.46,'oak-dark');
      orb(0,0,15.35,3.81,1.36,1.12,'oak-mid');
    }),
    floor('two-drawer-stand','nightstand',({box,orb})=>{
      box(0,0,0,4.66,3.81,.48,'oak-dark');
      box(0,0,.48,4.32,3.3,4.04,'oak-shadow');
      for(const z of [.63,2.59]){
        box(0,1.72,z,4.12,.29,1.7,'oak-mid');
        orb(0,1.9,z+.85,.27,.2,.24,'brass');
      }
      box(0,0,4.52,5,4.4,.48,'oak-light');
    },top(5,4,3)),
    floor('trestle-bench','bench',({box,lathe})=>{
      for(const s of sides){
        for(const t of sides)lathe(s*3.61,t*.93,0,.32,2.9,'oak',.42);
        box(s*3.61,0,.64,.49,2.45,.49,'oak-mid');
      }
      box(0,0,.73,8.12,.51,.41,'oak-shadow');
      box(0,0,2.85,9.8,3,.58,'oak-light');
    }),
    floor('bow-rocker','rocking-chair',({box,rod,orb})=>{
      for(const s of sides){
        const x=s*1.99;
        const p=v=>[x,v,.22+.074*v*v];
        for(let i=-3;i<3;i++)rod(p(i),p(i+1),.19,'oak-mid');
        for(const t of sides)rod(p(t*1.46),[x,t*1.46,4.62],.18,'oak');
        rod([x,-1.74,3],[x,-2.54,8.52],.24,'oak-light');
        rod([x,-2,4.64],[x,1.73,4.64],.24,'oak-light');
      }
      box(0,0,2.62,4.64,3.88,.58,'oak-dark');
      orb(0,0,3.15,2.21,1.89,.52,'wine');
      for(let i=-2;i<=2;i++)rod([i*.66,-1.74,3],[i*.66,-2.48,8.23],.12,'oak');
      box(0,-2.49,7.8,4.42,.53,.85,'oak-mid');
    }),
    floor('dust-sheet','draped-furniture',({join,orb})=>{
      const ring=(w,d,z)=>[[-w,-d,z],[w,-d,z],[w,d,z],[-w,d,z]];
      join(ring(4.86,3.11,0),ring(4.2,2.44,4.31),'linen');
      join(ring(4.2,2.44,4.31),ring(3.85,2,5.02),'parchment');
      for(const s of sides)orb(s*3.16,2.5,2.31,.57,.53,2.29,'linen');
    })
  ];
}
module.exports={collection};

