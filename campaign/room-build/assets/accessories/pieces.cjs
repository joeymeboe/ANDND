'use strict';
const {make,top}=require('../models/parts.cjs');
const sides=[-1,1];
function prop(kind,support,draw,surfaces=[]){
  return make(kind,kind,support,draw,surfaces,{source:{type:'original',design:'fittings-1'}});
}
function collection(){
  return [
    prop('vanity','floor',({box,orb,lathe,reduced})=>{
      // Bare polished top. Mirror and box require separate author decisions.
      for(const s of sides){
        for(const t of sides) {
          lathe(3.28*s,1.33*t,0,.26,3.43,'oak-mid',.35,8);
          if(!reduced)for(const z of [.27,2.79])lathe(3.28*s,1.33*t,z,.36,.18,'brass');
        }
        box(3.28*s,0,.66,.36,3,.38,'oak');
      }
      box(0,-1.36,.78,6.6,.24,.3,'oak-shadow');
      box(0,0,3.32,7.6,3.41,1.09,'oak-dark');
      for(let j=-1;j<=1;j++){
        box(2.47*j,1.7,3.4,2.29,.17,.87,'oak-mid');
        box(2.47*j,1.8,3.53,1.96,.08,.61,'oak-shadow');
        orb(2.47*j,1.87,3.84,.17,.11,.16,'brass-light');
      }
      box(0,0,4.41,7.87,3.69,.24,'brass');
      box(0,0,4.65,8,4,.31,'oak-light');
      box(0,0,4.96,7.47,3.63,.04,'oak');
    },top(5,7,3)),
    prop('jewelry-box','top',({box,orb,lathe})=>{
      for(const s of sides)for(const t of sides)lathe(.78*s,.49*t,0,.11,.17,'brass');
      box(0,0,.14,1.89,1.35,.73,'velvet');
      box(0,0,.87,2,1.44,.1,'brass-light');
      box(0,0,.97,1.96,1.41,.14,'wine');
      box(0,0,1.11,1.76,1.18,.09,'madder');
      orb(0,0,1.19,.37,.31,.12,'brass');
      orb(0,0,1.26,.22,.18,.1,'glass');
      box(0,.72,.52,.36,.09,.49,'brass');
    }),
    prop('rolling-ladder','floor',({rod,box})=>{
      const rail=z=>1.06-.154*z;
      for(const s of sides){
        const x=1.42*s;
        rod([x,rail(.46),.46],[x,rail(13.68),13.68],.21,'oak-mid');
        rod([x-.31,1.04,.46],[x+.31,1.04,.46],.43,'iron',.43,12);
        rod([x-.39,1.04,.46],[x+.39,1.04,.46],.18,'brass');
        for(const z of [1.24,12.81])box(x,rail(z),z,.49,.48,.29,'bronze');
      }
      for(let j=0;j<8;j++) {
        const z=1.53+j*1.45;
        box(0,rail(z),z,2.93,.63,.22,'oak-light');
      }
      rod([-1.77,-1.15,13.27],[1.77,-1.15,13.27],.18,'iron');
    }),
    prop('utensils','top',({lathe,orb,rod,reduced})=>{
      lathe(-.56,.1,0,.46,.59,'bronze',.83);
      lathe(-.56,.1,.56,.84,.1,'brass-light');
      lathe(-.56,.1,.65,.73,.016,'umber');
      rod([-.89,.2,.7],[-.14,-.68,1.37],.075,'oak-light');
      orb(-.89,.2,.72,.18,.26,.09,'oak-mid');
      lathe(.85,.08,0,.38,.86,'teal',.44);
      for(const s of sides){
        rod([.85,.08,.66],[.85+s*.24,.12,1.56],.071,'oak-light');
        orb(.85+s*.25,.12,1.67,.16,.12,.26,s<0?'bone':'oak-mid');
      }
      if(!reduced)lathe(.85,.08,.71,.46,.09,'brass');
    }),
    prop('oven','floor',({box,orb,lathe,rod,reduced})=>{
      box(0,0,0,6.83,3.64,3.73,'basalt');
      box(0,0,3.69,6.97,3.98,.42,'stone-light');
      orb(0,-.36,4.34,3.3,1.58,3.96,'stone',16);
      lathe(0,-.93,7.74,.81,5.82,'iron',.66,12);
      for(const z of [8.03,13.09])lathe(0,-.93,z,.92,.42,'basalt');
      box(0,1.39,4.11,3.52,.31,1.64,'charcoal');
      orb(0,1.43,5.59,1.68,.17,1.32,'charcoal');
      for(const s of sides)box(1.97*s,1.44,4.11,.42,.62,1.72,'slate');
      const p=t=>[1.98*Math.cos(t),1.47,5.76+1.55*Math.sin(t)];
      for(let i=0;i<9;i++)rod(p(i*Math.PI/9),p((i+1)*Math.PI/9),.32,i%2?'slate':'stone-light');
      if(!reduced)for(const z of [1,2.38])box(0,1.82,z,6.69,.14,.09,'mortar');
    }),
    // Flush decorative panel with a closed face. No modeled shaft, controls,
    // inventory, open state, clearance, destination or travel endpoint.
    prop('service-lift','wall',({box,reduced})=>{
      box(0,0,0,5.86,.62,6.97,'oak-dark');
      for(let j=-2;j<=2;j++)box(j*.91,.42,.56,.87,.35,5.8,'oak');
      for(const s of sides) {
        box(s*2.54,.58,.23,.62,.63,6.53,'oak-light');
        box(0,.54,3.5+2.97*s,5.91,.78,.54,'oak-mid');
        box(0,.65,3.5+1.96*s,4.63,.28,.29,'iron');
        if(!reduced)for(const t of sides)box(t*1.85,.79,3.55+1.96*s,.14,.11,.14,'brass');
      }
      box(0,.78,3.36,4.53,.43,.28,'oak-light');
    })
  ];
}
module.exports={collection};

