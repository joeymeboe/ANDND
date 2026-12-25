'use strict';
const {make}=require('../models/parts.cjs');
const sides=[-1,1];
function item(kind,support,draw) {
  return make(kind,kind,support,draw,[],{source:{type:'original',design:'parlor-1'}});
}
function collection(){
  return [
    item('bath','floor',({box,join,reduced})=>{
      const n=reduced?12:24;
      const ring=(a,b,z)=>Array.from({length:n},(_,j)=>[a*Math.cos(2*Math.PI*j/n),b*Math.sin(2*Math.PI*j/n),z]);
      const layers=[ring(4.54,1.97,.32),ring(4.76,2.26,.91),ring(4.95,2.4,3.16),
        ring(4.99,2.46,3.42),ring(4.55,2.09,3.42),ring(4.16,1.86,2.67),ring(3.94,1.54,1)];
      for(let i=1;i<layers.length;i++)join(layers[i-1],layers[i],['','bronze','oak','brass','oak-light','oak-mid','oak-shadow'][i],false);
      for(const k of sides)box(2.7*k,0,0,.74,3.52,.44,'oak-dark');
      join(ring(4.03,1.61,.8),ring(4.03,1.61,1.01),'oak-shadow');
      join(ring(4.82,2.32,1.27),ring(4.86,2.35,1.48),'iron',false);
    }),
    item('tap','wall',({rod,orb})=>{
      rod([0,0,1],[0,.38,1],.81,'bronze');
      rod([0,.32,1],[0,1.51,1],.31,'brass');
      rod([0,1.48,1],[0,1.48,.15],.28,'brass-light',.36);
      orb(0,1.48,1,.32,.32,.32,'brass');
      rod([0,.76,1.12],[0,.76,1.71],.12,'bronze');
      rod([-.74,.76,1.76],[.74,.76,1.76],.12,'brass');
    }),
    item('button','wall',({rod})=>{
      rod([0,0,0],[0,.17,0],.49,'iron',.48,12);
      rod([0,.17,0],[0,.37,0],.32,'brass',.28,12);
    }),
    item('padlock','wall',({box,rod})=>{
      box(0,0,0,1.63,.55,1.3,'bronze');
      box(0,.27,.16,1.35,.12,.93,'brass');
      rod([0,.31,.7],[0,.39,.7],.19,'iron');
      box(0,.35,.33,.18,.07,.37,'iron');
      const p=t=>[.56*Math.cos(t),0,1.66+.61*Math.sin(t)];
      for(const k of sides)rod([k*.56,0,1.24],[k*.56,0,1.66],.14,'iron');
      for(let i=0;i<8;i++)rod(p(i*Math.PI/8),p((i+1)*Math.PI/8),.14,'iron');
    }),
    item('harp','floor',({box,rod,lathe,orb,reduced})=>{
      box(0,0,0,6.9,3.29,.51,'oak-dark');
      box(0,0,.48,6.72,2.64,.32,'brass');
      lathe(2.65,0,.8,.43,9.91,'oak-mid',.32);
      for(const z of [1.04,9.94])lathe(2.65,0,z,.56,.36,'brass-light');
      rod([2.29,0,.89],[-2.78,0,9.42],.84,'oak-light',.41);
      const neck=x=>9.68+.61*Math.sin(x*1.21)+x*.22;
      for(let i=0;i<12;i++){
        const a=-2.75+.45*i,b=a+.45;
        rod([a,0,neck(a)],[b,0,neck(b)],.36,'brass');
        if(i===0||reduced&&i%2)continue;
        rod([a,0,1.05+(2.27-a)*1.68],[a,0,neck(a)],.052,'parchment');
      }
      orb(2.65,0,10.68,.5,.53,.52,'brass');
    }),
    item('harpsichord','floor',({box,lathe,join,reduced})=>{
      const outline=z=>[[-5,-5,z],[-1,-5,z],[4.96,1,z],[4.96,3.44,z],[-5,3.44,z]];
      for(const [x,y] of [[-4,-4],[-4,3],[4,3]]){
        lathe(x,y,0,.33,5,'oak-dark',.56);
        lathe(x,y,.39,.43,.34,'brass');
      }
      join(outline(4.53),outline(5.76),'oak');
      join(outline(5.75),outline(5.98),'brass');
      join(outline(5.98),outline(6.18),'teal');
      box(0,3.87,4.48,10,1.92,.47,'oak-dark');
      for(let i=0;i<22;i++){
        const x=(i-10.5)*.414;
        box(x,4.1,4.92,.39,1.34,.21,'ivory');
        if(!reduced&&i%7!==2&&i%7!==6)box(x+.198,3.84,5.12,.21,.82,.26,'charcoal');
      }
      for(const k of sides)box(k*4.78,4.11,4.89,.4,1.49,.78,'oak-mid');
    }),
    item('figurines','top',({lathe,orb})=>{
      for(const k of [-1,0,1]){
        const x=k*.98,y=k===0?.38:-.36,h=!k?1.32:1;
        lathe(x,y,0,.44,.15,'brass');
        lathe(x,y,.12,.39,h,k===0?'teal':'wine',.18);
        orb(x,y,h+.31,.29,.26,.29,'bone');
      }
    })
  ];
}
module.exports={collection};

