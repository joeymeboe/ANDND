'use strict';
const {make}=require('./parts.cjs');
const sides=[-1,1];
function collection(){
  return [
    make('taper','taper','top',a=>a.taper(0,0,0,1.45),[],{anchors:{wick:[0,0,1.7]}}),
    make('six-light','chandelier','ceiling',({rod,lathe,orb,taper})=>{
      lathe(0,0,.15,.26,5.85,'brass',.18);
      orb(0,0,.75,.63,.63,.75,'brass-light');
      orb(0,0,6,.56,.56,.51,'brass');
      for(let i=0;i<6;i++){
        const u=2.63*Math.cos(i*Math.PI/3),v=2.63*Math.sin(i*Math.PI/3);
        rod([0,0,.8],[u,v,1.91],.16,'brass');
        lathe(u,v,1.89,.44,.44,'bronze',.59);
        taper(u,v,2.3,.8);
        if(i%2)rod([u,v,1.95],[0,0,5.98],.088,'bronze');
      }
    },[],{anchors:{wick:[0,0,3.41]}}),
    make('brass-sconce','sconce','wall',({box,rod,lathe,taper})=>{
      box(0,0,0,1.13,.45,2.05,'iron');
      box(0,.15,.25,.85,.4,1.64,'bronze');
      rod([0,.14,.52],[0,1.52,1.3],.19,'brass');
      lathe(0,1.52,1.21,.39,.48,'brass',.69);
      taper(0,1.52,1.66,1.39);
    },[],{anchors:{wick:[0,.58,3.34]}}),
    make('leaded-panel','glass-panel','wall',({box,patch,rod})=>{
      box(0,0,0,8.59,1.45,.64,'oak-mid');
      box(0,0,.64,7.7,.54,9.2,'dusk');
      for(let i=-1;i<=1;i++){
        const x=i*2.37;
        box(x,.24,.8,2.24,.22,7.82,'teal');
        for(let j=0;j<5;j++){
          const z=1.64+j*1.43;
          patch([[x-.92,.49,z],[x,.49,z+.69],[x+.92,.49,z],[x,.49,z-.69]],
                ['glass','glass-light','teal','teal','glass'][(i+1+j)%5]);
        }
        patch([[x-1.09,.46,8.55],[x,.46,10.73],[x+1.09,.46,8.55]],'glass');
        for(const s of sides) {
          rod([x+s*1.13,.53,.65],[x+s*1.13,.53,8.58],.16,'charcoal');
          rod([x+s*1.13,.53,8.58],[x,.53,10.91],.14,'charcoal');
        }
      }
      for(const z of [.64,4.32,8.47])box(0,.54,z,7.8,.42,.23,'oak');
    }),
    make('oak-panel','wall-panel','wall',({box,reduced})=>{
      box(0,0,0,10,.32,9,'oak-dark');
      for(const x of [-2.39,2.39]) {
        box(x,.18,.71,4.51,.18,7.59,'oak-mid');
        box(x,.31,1.03,3.92,.16,6.94,'oak');
        if(!reduced)for(const d of [-1,1])box(x+d*1.97,.39,1.02,.09,.08,6.96,'oak-light');
      }
      for(const z of [0,8.5])box(0,.22,z,10,.6,.5,'oak-shadow');
    },[],{collisionHint:'trim'}),
    // Decorative frame only. Applied only to a separately authorized opening.
    make('oak-reveal','door-trim','wall',({box,reduced})=>{
      for(const s of sides){
        box(s*4,0,0,.84,1.31,15.3,'oak-mid');
        box(s*3.61,.51,.17,.35,.66,14.21,'oak-light');
        for(const z of (reduced?[0,14.13]:[0,13.05,14.13]))box(s*4,.25,z,1.11,1.54,.66,'oak-shadow');
      }
      box(0,0,14.5,9.48,1.48,.76,'oak-mid');
      box(0,0,15.25,9.82,1.91,.47,'oak-light');
    },[],{collisionHint:'trim'})
  ];
}
module.exports={collection};

