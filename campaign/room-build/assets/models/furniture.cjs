'use strict';
const {make,top}=require('./parts.cjs');
const sides=[-1,1],tau=Math.PI*2;
function seat(id,kind,width,arms,fur){
  return make(id,kind,'floor',({box,lathe,orb})=>{
    const w=width,d=arms?5:4,h=arms?8.53:7.0;
    const fabric=arms?'wine':'madder';
    for(const s of sides){
      const x=s*(w/2-.61);
      for(const y of [-d/2+.62,d/2-.62])
        lathe(x,y,0,.26,2.83,'oak-shadow',.43,7);
      lathe(x,-d/2+.36,2.5,.32,h-2.86,'oak',.24,7);
      orb(x,-d/2+.36,h-.37,.33,.33,.37,'brass');
      if(arms){
        lathe(x,1.51,2.8,.29,2.14,'oak-mid');
        box(x,0,4.8,.79,d-.41,.53,'oak-light');
        box(x,.06,5.24,.64,d-.89,.17,'madder');
      }
    }
    box(0,0,2.52,w,d,.64,'oak-mid');
    box(0,.11,3.13,w-.66,d-.38,.61,fabric);
    box(0,-d/2+.46,3.66,w-1.19,.75,h-4.39,fabric);
    box(0,-d/2+.52,h-1.04,w-.58,.96,.6,'oak-mid');
    if(fur){
      const stripes=['linen','bone','parchment','oak-light','linen'];
      for(const s of sides)for(let i=0;i<9;i++) {
        const len=1.23+((i*23)%11)*.12;
        box((i-4)*.42,-d/2+.48+s*.52,h-.38-len,.439,.33,len,stripes[i%5]);
      }
      box(0,-d/2+.45,h-.55,3.91,1.28,.24,'linen');
    }
    if(kind==='sofa'){
      for(const s of sides)box(s*2.64,.2,3.72,4.87,3.5,.21,'madder');
      for(let i=-3;i<=3;i++)orb(i*1.28,-d/2+.84,5.95,.11,.09,.11,'brass-light',6);
    }
  });
}
function roundTable(small) {
  const r=small?2.5:5.21, h=small?5:6, edge=small?'oak-mid':'brass';
  return make(small?'table-small':'table-normal','table','floor',({lathe})=>{
    lathe(0,0,0,r*.51,.42,'oak-dark',r*.43,12);
    lathe(0,0,.4,.76,h-1.24,'oak',.54);
    lathe(0,0,.62,.89,.21,'brass',.78);
    lathe(0,0,h-1.26,r*.83,.65,'oak-shadow',r,20);
    lathe(0,0,h-.61,r,.32,edge,r,20);
    lathe(0,0,h-.29,r,.29,small?'oak-light':'felt',r-.08,20);
    if(!small)lathe(0,0,h-.47,r+.04,.15,'teal',r+.04,20);
  },top(h,small?3:7,small?3:7));
}
function rug(){
  return make('border-rug','rug','floor',({box,patch,reduced})=>{
    const diamond=(x,y,w,h,z,m)=>patch([[x+w,y,z],[x,y+h,z],[x-w,y,z],[x,y-h,z]],m);
    for(const [i,m] of ['umber','brass','madder','teal','brass-light','velvet','wine'].entries())
      box(0,0,i*.016,24.8-i*.54,21.2-i*.54,.017,m);
    for(let i=0;i<6;i++){
      const a=1-i*.16;
      diamond(0,0,9*a,7.8*a,.14+i*.012,['brass','teal','wine','oak-light','velvet','linen'][i]);
    }
    for(const s of sides){
      for(let i=-8;i<=8;i+=reduced?2:1){
        diamond(i*1.27,9.68*s,.34,.25,.151,i%2?'madder':'linen');
        diamond(11.48*s,i*1.05,.27,.31,.151,i%2?'madder':'linen');
      }
      for(const k of sides){
        diamond(s*8.78,k*6.95,1.4,1.31,.17,'bone');
        diamond(s*8.78,k*6.95,.8,.72,.18,'madder');
      }
      for(let i=-23;i<=23;i+=reduced?2:1)box(i*.504,s*10.76,0,.22,.69,.065,'bone');
    }
  },[],{collisionHint:'overlay'});
}
function service(){
  return make('small-service','service','top',({box,lathe,rod,taper})=>{
    lathe(.57,-.48,0,.72,1.64,'oak-mid',.72,12);
    for(const h of [.22,1.2])lathe(.57,-.48,h,.77,.17,'bronze');
    for(const x of [.49,1.06]){
      lathe(x,.79,0,.2,.1,'brass');
      lathe(x,.79,.09,.07,.39,'brass');
      lathe(x,.79,.47,.13,.35,'brass-light',.24);
    }
    // Small tabletop rack and multi-arm candle stand share the footprint.
    box(-.86,.88,0,1,.55,.18,'oak-shadow');
    for(const x of [-1.19,-.58]) {
      lathe(x,.88,.17,.11,.54,'oak-light');
      rod([x,.88,.61],[x+.18,1.12,.93],.06,'bone',.03);
    }
    lathe(-.82,-.48,0,.37,1.12,'brass',.1);
    for(const s of sides){
      rod([-.82,-.48,.76],[-.72+s*.425,-.48,1.18],.05,'brass');
      taper(-.72+s*.425,-.48,1.15,.82);
    }
  });
}
function collection(){
  return [seat('chair','chair',4.8,false,false),seat('armchair','armchair',5.68,true,true),
    seat('sofa','sofa',11.8,true,false),roundTable(true),roundTable(false),rug(),service(),
    make('table-games','game-set','top',({box,lathe,taper})=>{
      for(const s of sides)for(const k of sides){
        box(s*2.09,k*2.09,0,1.49,1.57,.12,'parchment');
        box(s*2.09,k*2.09,.11,1.15,1.33,.09,'madder');
        box(s*2.09,k*2.09,.19,.55,.63,.1,'brass-light');
      }
      lathe(0,0,0,.92,.76,'brass',.5);taper(0,0,.75,1.21);
    }),
    make('earthen-pitcher','pitcher','top',({lathe,rod})=>{
      lathe(0,0,0,.48,.92,'teal',.72);
      lathe(0,0,.92,.72,.69,'teal',.31);
      lathe(0,0,1.61,.31,.32,'glass',.39);
      rod([-.36,0,1.48],[-1,0,1.51],.09,'brass');
      rod([-1,0,1.51],[-.55,0,.75],.1,'brass');
    }),
    make('wood-rack','rack','top',({box,lathe})=>{
      box(0,0,0,1.9,.89,.29,'oak-dark');
      for(const s of sides)lathe(.68*s,0,.24,.14,.88,'oak-light');
      box(0,0,1,1.87,.42,.16,'oak-mid');
    })];
}
module.exports={collection};

