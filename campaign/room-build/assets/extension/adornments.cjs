'use strict';
const {make}=require('../models/parts.cjs');
const sides=[-1,1];
function ornament(kind,support,draw,anchors={}) {
  return make(kind,kind,support,draw,[],{source:{type:'original',design:'adornments-1'},anchors});
}
function goblet({lathe},x,y,z) {
  lathe(x,y,z,.21,.08,'brass',.1);
  lathe(x,y,z+.07,.06,.29,'brass');
  lathe(x,y,z+.35,.11,.35,'brass-light',.25);
  lathe(x,y,z+.7,.2,.015,'wine');
}
function collection(){
  return [
    ornament('portrait','wall',({box,patch,orb})=>{
      box(0,0,0,5,.38,6,'oak-dark');
      box(0,.2,.25,4.5,.17,5.5,'brass');
      box(0,.3,.44,4.1,.08,5.12,'dusk');
      orb(.05,.35,3.21,1.88,.05,2.31,'bronze',12);
      orb(-.22,.42,3.85,1.02,.06,1.3,'charcoal');
      orb(.16,.49,3.66,.73,.05,1.04,'bone');
      patch([[.59,.56,4],[1.13,.56,3.56],[.6,.56,3.45]],'bone');
      orb(-.45,.56,4.37,.7,.05,.84,'charcoal');
      patch([[-1.82,.55,.47],[-1.46,.55,2.28],[-.53,.55,2.92],[.46,.55,2.41],[1.54,.55,.47]],'wine');
      patch([[-.67,.57,2.81],[.45,.57,2.43],[.04,.57,1.78]],'linen');
    }),
    ornament('tapestry','wall',({box,patch,rod,reduced})=>{
      rod([-3.8,0,9.54],[3.8,0,9.54],.19,'brass');
      box(0,0,.53,6,.18,9,'wine');
      for(const s of sides)box(s*2.65,.11,.54,.24,.09,8.97,'amber');
      for(const [w,h,y,m] of [[2.25,3.32,.19,'brass'],[1.74,2.56,.23,'teal'],[.7,1.15,.27,'linen']])
        patch([[-w,y,5],[0,y,5+h],[w,y,5],[0,y,5-h]],m);
      for(let i=-7;i<=7;i+=reduced?2:1)box(i*.39,0,0,.17,.12,.54,'bone');
    }),
    ornament('mirror','wall',({orb,patch})=>{
      orb(0,0,4,2.5,.35,4,'bronze',16);
      orb(0,.12,4,2.27,.34,3.72,'brass',16);
      orb(0,.24,4,2.04,.32,3.45,'glass',16);
      patch([[-1.36,.57,3.8],[.41,.57,6.73],[.95,.57,6.23],[-1.1,.57,2.9]],'glass-light');
    }),
    ornament('hanging-lamp','ceiling',({lathe,rod})=>{
      lathe(0,0,0,.27,.72,'bronze',1.28);
      lathe(0,0,.72,1.11,1.82,'flame',.78);
      lathe(0,0,2.54,1.18,.75,'brass',.28);
      lathe(0,0,3.28,.1,2.43,'iron');
      lathe(0,0,5.68,.29,.3,'bronze',.71);
      for(let i=0;i<6;i++){
        const x=Math.cos(i*Math.PI/3),y=Math.sin(i*Math.PI/3);
        rod([1.17*x,1.17*y,.62],[.86*x,.86*y,2.63],.073,'bronze');
      }
    },{wick:[0,0,1.6]}),
    ornament('oil-lamp','top',({lathe,orb})=>{
      lathe(0,0,0,.63,.19,'bronze',.55);
      orb(0,0,.46,.77,.77,.42,'brass');
      lathe(0,0,.78,.31,.31,'iron',.22);
      orb(0,0,1.36,.25,.25,.42,'amber');
      lathe(0,0,1.37,.21,.61,'flame',.025);
    },{wick:[0,0,1.12]}),
    ornament('stove','floor',({box,lathe,orb})=>{
      for(const s of sides)for(const t of sides)box(1.65*s,1.25*t,0,.51,.51,1.34,'iron');
      box(0,0,1.16,4.53,3.4,4.25,'basalt');
      box(0,0,5.3,4.99,3.88,.42,'iron');
      lathe(0,-.92,5.72,.71,7.29,'charcoal');
      for(const z of [5.72,9.4,12.92])lathe(0,-.92,z,.81,.28,'iron');
      box(0,1.72,1.87,3.52,.22,2.87,'charcoal');
      for(let i=-2;i<=2;i++)box(i*.39,1.85,2.38,.14,.09,1.3,'copper');
      orb(1.29,1.94,4,.22,.21,.22,'brass');
    }),
    ornament('bell','wall',({box,rod,lathe,orb})=>{
      box(0,0,.6,1.16,.32,2.32,'oak');
      rod([0,.1,2.54],[0,1.17,2.54],.15,'iron');
      lathe(0,1.17,.42,.94,.44,'brass-light',.63);
      lathe(0,1.17,.86,.63,1.62,'brass',.28);
      orb(0,1.17,.29,.21,.21,.28,'bronze');
    }),
    ornament('service-place','top',a=>{
      a.box(0,0,0,1.94,1.94,.06,'linen');
      a.lathe(-.14,.19,.06,.5,.17,'ivory',.68);
      a.lathe(-.14,.19,.23,.54,.03,'teal');
      goblet(a,.66,-.64,.06);
    }),
    ornament('cup-set','top',a=>{
      a.lathe(0,0,0,.88,.1,'bronze',.98);
      for(const s of sides)for(const t of sides)goblet(a,s*.4,t*.4,.1);
    })
  ];
}
module.exports={collection};

