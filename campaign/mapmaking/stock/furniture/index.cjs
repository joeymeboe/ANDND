'use strict';
// Integer half-foot dimensions. Front is +Y; dimensions are design choices,
// never permission to scale a fitted object or change its room placement.
const {make,top}=require('../../../room-build/assets/models/parts.cjs');
const P=require('../parts/index.cjs');
const styles=Object.freeze({
 plain:{body:'oak',edge:'oak-dark',cap:'oak-light',face:'oak-mid',cloth:'teal'},
 dark:{body:'umber',edge:'oak-shadow',cap:'oak-mid',face:'oak',cloth:'wine'}
});
const ranges=Object.freeze({
 bed:[[4,12],[10,16],[4,9]],table:[[6,16],[4,10],[5,8]],
 chair:[[3,6],[3,6],[6,10]],desk:[[6,14],[3,8],[5,8]],
 cabinet:[[6,16],[3,8],[7,18]],wardrobe:[[6,14],[3,8],[10,18]],
 shelf:[[4,14],[3,6],[7,18]],nightstand:[[3,7],[3,7],[4,8]]
});
const defaults=Object.freeze({bed:[7,13,7],table:[10,7,6],chair:[4,4,7],
 desk:[9,5,5],cabinet:[8,4,12],wardrobe:[9,4,15],shelf:[10,3,14],nightstand:[4,4,5]});
const compact=Object.freeze({bed:[4,12,5],table:[6,4,5],chair:[3,3,6],
 desk:[6,3,5],cabinet:[6,3,7],wardrobe:[8,4,13],shelf:[6,3,10],nightstand:[3,3,4]});
function dimensions(kind,input={}){
 if(!Object.hasOwn(ranges,kind)||!input||typeof input!=='object'||Array.isArray(input)||
   Object.keys(input).some(k=>!['width','depth','height'].includes(k)))throw new RangeError('Invalid furniture request');
 const [width,depth,height]=['width','depth','height'].map((k,i)=>input[k]===undefined?defaults[kind][i]:input[k]);
 if(![width,depth,height].every((v,i)=>Number.isSafeInteger(v)&&v>=ranges[kind][i][0]&&v<=ranges[kind][i][1]))
   throw new RangeError('Invalid furniture size');
 return [width,depth,height];
}
function build(kind,input={},style='plain'){
 const [w,d,h]=dimensions(kind,input),s=styles[style];
 if(!Object.hasOwn(styles,style))throw new RangeError('Unknown furniture style');
 if(kind==='cabinet'){
   const m=P.cabinet({width:w,depth:d,height:h,drawers:Math.min(5,Math.floor((h-2)/2)),finish:s.body});
   return {...m,surfaces:top(h,w-2,d-2)};
 }
 const id=['generated',kind,w,d,h,style].join('-'),surf=['table','desk','wardrobe','shelf','nightstand'].includes(kind);
 const m=make(id,kind,'floor',g=>{
   const {box,orb,reduced}=g;
   const slab=(x,y,z,a,b,c,mat)=>P.panel(g,x,y,z,a,b,c,mat);
   const legs=(z,inset=.38)=>{for(const x of [-1,1])for(const y of [-1,1])
     P.leg(g,x*(w/2-inset),y*(d/2-inset),0,.48,.48,z,s.body);};
   if(kind==='bed'){
     for(const x of [-1,1])for(const y of [-1,1]){
       const z=y<0?h:h*.63;
       slab(x*(w/2-.26),y*(d/2-.26),0,.52,.52,z,s.body);
     }
     slab(0,0,1,w-.45,d-.45,.55,s.edge);
     slab(0,-d/2+.25,1.4,w-.45,.42,h-1.4,s.face);
     slab(0,d/2-.25,1.4,w-.45,.42,Math.max(.4,h*.63-1.4),s.body);
     slab(0,0,1.55,w-.7,d-.9,.67,'linen');
     slab(0,d*.11,2.22,w-.75,d*.64,.29,s.cloth);
     slab(0,-d*.32,2.22,w-.98,d*.16,.42,'ivory');
   }else if(['table','desk','nightstand'].includes(kind)){
     legs(h-.55);
     for(const y of [-1,1])slab(0,y*(d/2-.38),h-1.2,w-.6,.34,.66,s.body);
     if(kind==='desk'){
       slab(0,0,h-1.55,w-.8,d-.7,1,s.edge);
       slab(0,d/2-.22,h-1.43,w-1,.25,.72,s.face);
       orb(0,d/2-.14,h-1.05,.16,.13,.14,'brass');
     }
     P.trim(g,0,0,h-.55,w,d,.55,s.cap);
   }else if(kind==='chair'){
     legs(3.12);
     slab(0,0,2.85,w,d,.52,s.face);
     slab(0,0,3.37,w-.38,d-.38,.38,s.cloth);
     for(const x of [-1,1])slab(x*(w/2-.24),-d/2+.24,3.12,.48,.48,h-3.12,s.body);
     slab(0,-d/2+.24,h-.6,w,.48,.6,s.cap);
     slab(0,-d/2+.24,4.25,w-.7,.32,Math.max(.3,h-5),s.face);
   }else if(kind==='wardrobe'){
     P.trim(g,0,0,0,w,d,.5,s.edge);
     P.frame(g,w-.28,d-.35,.5,h-1,.34,s.body);
     P.shelf(g,w-.65,d-.55,h*.48,.28,s.face);
     for(const x of [-1,1]){
       P.door(g,x*w/4,d/2-.27,.55,w/2-.14,h-1.12,.38,s.face);
       orb(x*.36,d/2-.12,h*.49,.16,.11,.17,'brass');
     }
     P.trim(g,0,0,h-.5,w,d,.5,s.cap);
   }else if(kind==='shelf'){
     P.trim(g,0,0,0,w,d,.5,s.edge);
     P.frame(g,w-.2,d-.2,.5,h-1,.34,s.body);
     const n=Math.max(2,Math.floor(h/3.5));
     for(let i=1;i<n;i++)P.shelf(g,w-.6,d-.45,i*(h-.6)/n,.32,s.face);
     P.trim(g,0,0,h-.5,w,d,.5,s.cap);
   }
   if(!reduced&&['table','desk','nightstand'].includes(kind))
     for(const x of [-1,1])slab(x*(w/2-.38),-d/2+.38,h-1.5,.54,.54,.22,s.cap);
 },surf?top(h,Math.max(1,w-2),Math.max(1,d-2)):[],
 {source:{type:'original',design:'mapmaking-furniture-1'}});
 return m;
}
function variants(kind){
 if(!Object.hasOwn(ranges,kind))throw new RangeError('Unknown furniture kind');
 const pairs=[['compact',compact[kind]],['standard',defaults[kind]],
   ['wide',[ranges[kind][0][1],defaults[kind][1],defaults[kind][2]]]];
 return pairs.map(([name,[width,depth,height]])=>({name,dimensions:{width,depth,height}}));
}
function run(kind,input,style){try{return {version:1,value:build(kind,input,style),findings:[]}}catch(e){
 return {version:1,value:null,findings:[{code:'furniture-size',owner:'stock',severity:'hold',
 subject:'furniture',cause:e.message,suggestedChange:'Choose a supported kind, style and size',evidenceRef:null}]};
}}
module.exports={ranges,styles,dimensions,build,variants,run};
