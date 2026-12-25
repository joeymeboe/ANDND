'use strict';
// Dimensions and attachment coordinates are in half-foot units. +Y is front.
const {make,top}=require('../../../room-build/assets/models/parts.cjs');
const {palette}=require('../../../room-build/assets/models/finish.cjs');
const finishes=Object.freeze({body:'oak',edge:'oak-dark',face:'oak-mid',cap:'oak-light',metal:'brass'});
const material=k=>{if(!Object.hasOwn(palette,k))throw new RangeError('Unknown finish');return k;};
const positive=n=>Number.isFinite(n)&&n>0;
function panel(g,x,y,z,w,d,h,m=finishes.body){
 if(![w,d,h].every(positive))throw new RangeError('Invalid panel');
 g.box(x,y,z,w,d,h,material(m));
}
function leg(g,x,y,z,w,d,h,m=finishes.edge){panel(g,x,y,z,w,d,h,m);}
function frame(g,w,d,z,h,t=.3,m=finishes.body){
 if(![w,d,h,t].every(positive)||w<=2*t||d<=2*t)throw new RangeError('Invalid frame');
 panel(g,-(w-t)/2,0,z,t,d,h,m);panel(g,(w-t)/2,0,z,t,d,h,m);
 panel(g,0,-(d-t)/2,z,w-2*t,t,h,m);
}
function shelf(g,w,d,z,t=.3,m=finishes.body){panel(g,0,0,z,w,d,t,m);}
function door(g,x,y,z,w,h,t=.3,m=finishes.face){panel(g,x,y,z,w,t,h,m);}
function drawer(g,x,y,z,w,h,t=.3,m=finishes.face){
 door(g,x,y,z,w,h,t,m);
}
function trim(g,x,y,z,w,d,h,m=finishes.cap){panel(g,x,y,z,w,d,h,m);}
function cabinet(options={}){
 if(!options||typeof options!=='object'||Array.isArray(options))throw new RangeError('Invalid options');
 const allowed=['width','depth','height','drawers','finish'];
 if(Object.keys(options).some(k=>!allowed.includes(k)))throw new RangeError('Unknown option');
 const {width:w=8,depth:d=4,height:h=12,drawers:n=2,finish=finishes.body}=options;
 if(![w,d,h,n].every(Number.isSafeInteger)||w<6||w>16||d<3||d>8||h<7||h>18||n<1||n>5||(h-2)/n<2)
   throw new RangeError('Invalid cabinet dimensions or drawer count');
 material(finish);
 const joints=[{kind:'base',at:[0,0,0]},{kind:'top',at:[0,0,h]}];
 for(let i=0;i<n;i++)joints.push({kind:'drawer',at:[0,d/2-.2,.75+(i+.5)*(h-1.5)/n]});
 const model=make('cabinet-'+[w,d,h,n,finish].join('-'),'cabinet','floor',g=>{
   trim(g,0,0,0,w-.4,d-.4,.5,finishes.edge);
   frame(g,w-.4,d-.5,.5,h-1,.3,finish);
   const step=(h-1.5)/n;
   for(let i=0;i<n;i++){
     const z=.75+i*step;
     drawer(g,0,d/2-.45,z,w-.8,step-.16,.3);
     // The handle terminates at the front envelope, including in narrow models.
     g.orb(0,d/2-.19,z+(step-.16)/2,.19,.16,.19,finishes.metal);
   }
   trim(g,0,0,h-.5,w,d,.5);
 },top(h,w-.8,d-.8),{joints,finish,design:'parametric-cabinet-1'});
 return model;
}
function run(options){try{return {version:1,value:cabinet(options),findings:[]}}catch(e){
 return {version:1,value:null,findings:[{code:'dimensions',owner:'stock',severity:'hold',subject:'cabinet',cause:e.message,suggestedChange:'Choose legal dimensions and drawer count',evidenceRef:null}]} }}
module.exports={finishes,panel,leg,frame,shelf,door,drawer,trim,cabinet,run};
