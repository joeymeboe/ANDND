'use strict';
// Visual parts only. The caller supplies an independently authorized state.
// No lock, light, inventory or interaction authority is inferred here.
const {make,top}=require('../../../room-build/assets/models/parts.cjs');
const {withDetail}=require('../../../room-build/assets/models/finish.cjs');
const {panel,trim}=require('../parts/index.cjs');
const dimensions=Object.freeze({
 chest:[6,4,4],box:[4,3,3],lock:[2,1,2],rug:[10,8,0.125],
 curtain:[6,1,10],ledge:[8,3,2],'dressed-shelf':[10,4,14],'book-stack':[3,2,1.5],scroll:[3,1,1], 'candle-stand':[4,4,7],'lamp-stand':[4,4,6]
});
const source={type:'original',design:'mapmaking-details-1'};
function model(id,kind,support,draw,surfaces=[],extra={}){
 return withDetail(make(id,kind,support,draw,surfaces,{source,...extra}));
}
function group(kind,w,d,h){
 const id=['detail',kind,w,d,h].join('-');
 const bodyH=h-1;
 const base=model(id+'-base',kind,'floor',g=>{
   const {box}=g;
   box(0,0,0,w-.2,d-.2,.35,'oak-dark');
   for(const s of [-1,1]){
     box(s*(w/2-.15),0,.3,.3,d,bodyH-.3,'oak');
     box(0,s*(d/2-.15),.3,w-.6,.3,bodyH-.3,'oak-mid');
     box(0,s*(d/2-.075),bodyH-.22,w-.58,.15,.22,'oak-light');
   }
 });
 const lid=model(id+'-lid',kind,'floor',g=>{
   const {box}=g;
   box(0,0,0,w,d,.23,'oak-dark');
   box(0,0,.23,w-.13,d-.16,.42,'oak-mid');
   box(0,0,.65,w-.35,d-.42,.35,'oak-light');
   if(!g.reduced)for(const x of [-1,1])box(x*w*.29,0,.22,.23,d-.12,.45,'bronze');
 });
 const latch=model(id+'-latch','lock','wall',({box,orb})=>{
   box(0,-.36,0,1.1,.28,1.35,'bronze');
   box(0,.03,.24,.68,.5,.88,'brass');
   orb(0,.35,.69,.18,.15,.24,'iron');
 });
 const contents=model(id+'-contents','contents','top',g=>{
   const {box,lathe}=g;
   box(-w*.19,0,0,w*.33,d*.52,.2,'linen');
   box(-w*.19,0,.2,w*.31,d*.49,.09,'parchment');
   lathe(w*.23,0,0,.23,.12,'brass',.21);
   lathe(w*.23,0,.12,.18,.37,'glass',.14);
   lathe(w*.23,0,.49,.15,.13,'bronze');
 });
 return {base,lid,latch,contents,bodyH,id};
}
function chest(kind,w,d,h,state){
 const {base,lid,latch,contents,bodyH,id}=group(kind,w,d,h);
 const pieces=[{id:'base',model:base,at:[0,0,0],rotation:'identity',map:p=>p}];
 if(state.lid==='closed')pieces.push({id:'lid',model:lid,at:[0,0,bodyH],rotation:'identity',map:([x,y,z])=>[x,y,z+bodyH]});
 else pieces.push({id:'lid',model:lid,at:[0,-d/2,bodyH+d/2],rotation:'x-minus-90',map:([x,y,z])=>[x,-d/2+z,bodyH+d/2-y]});
 if(state.lock)pieces.push({id:'lock',model:latch,at:[0,d/2-.5,.32],rotation:'identity',
   map:([x,y,z])=>[x,y+d/2-.5,z+.32]});
 if(state.contents)pieces.push({id:'contents',model:contents,at:[0,0,.35],rotation:'identity',map:([x,y,z])=>[x,y,z+.35]});
 const result=model([id,state.lid,state.lock?'latch':'plain',state.contents?'filled':'empty'].join('-'),
   kind,kind==='box'?'top':'floor',g=>{
     for(const p of pieces)g.insert(g.reduced?p.model.far:p.model.geometry,p.map);
   },[],{anchors:{mount:[0,0,0]},collisionHint:kind==='box'?'attachment':'solid'});
 return {model:result,components:pieces.map(({id,model,at,rotation})=>({id,at,rotation,model})),
   mounts:{hinge:[0,-d/2,bodyH],...(state.lock?{latch:[0,d/2-.5,.32]}:{}),
     ...(state.contents?{contents:[0,0,.35]}:{})}};
}
function dressedShelf(state){
 const {books=true,scroll=false}=state??{};
 if(state!==undefined&&(!state||typeof state!=='object'||Array.isArray(state)||
   Object.keys(state).some(k=>!['books','scroll'].includes(k)))||
   typeof books!=='boolean'||typeof scroll!=='boolean')throw new RangeError('Invalid shelf state');
 const F=require('../furniture/index.cjs');
 const base=F.build('shelf',{width:10,depth:4,height:14});
 // Match the board elevation in the generated shelf construction.
 const z=(14-.6)/Math.floor(14/3.5)+.32;
 const pieces=[{id:'shelf',model:base,at:[0,0,0],rotation:'identity'}];
 if(books)pieces.push({id:'books',model:build('book-stack').model,at:[-2,0,z],rotation:'identity'});
 if(scroll)pieces.push({id:'scroll',model:build('scroll').model,at:[2,0,z],rotation:'identity'});
 const m=model(['detail-dressed-shelf',books?'books':'plain',scroll?'scroll':'plain'].join('-'),
   'shelf','floor',g=>{
     for(const p of pieces)g.insert(g.reduced?p.model.far:p.model.geometry,v=>v.map((n,i)=>n+p.at[i]));
   },top(14,8,2));
 return {model:m,components:pieces,mounts:{
   ...(books?{books:[-2,0,z]}:{}),...(scroll?{scroll:[2,0,z]}:{})}};
}
function build(kind,options={}){
 if(!Object.hasOwn(dimensions,kind)||!options||typeof options!=='object'||Array.isArray(options)||
   Object.keys(options).some(k=>!['size','state'].includes(k)))throw new RangeError('Invalid detail');
 const size=options.size===undefined?dimensions[kind]:options.size;
 const fixed=dimensions[kind];
 if(!Array.isArray(size)||size.length!==3||!size.every(Number.isFinite))throw new RangeError('Invalid size');
 const [w,d,h]=size;
 if(kind==='chest'||kind==='box'){
   const min=kind==='chest'?[5,3,4]:[4,3,3],max=kind==='chest'?[12,8,8]:[6,5,5];
   if(!size.every((n,i)=>Number.isSafeInteger(n)&&n>=min[i]&&n<=max[i]))throw new RangeError('Invalid container size');
   const state={lid:'closed',lock:false,contents:false,...options.state};
   if(options.state!==undefined&&(!options.state||typeof options.state!=='object'||Array.isArray(options.state)||
     Object.keys(options.state).some(k=>!['lid','lock','contents'].includes(k)))||
     !['open','closed'].includes(state.lid)||typeof state.lock!=='boolean'||typeof state.contents!=='boolean'||
     (state.contents&&state.lid!=='open'))throw new RangeError('Invalid container state');
   return chest(kind,w,d,h,state);
 }
 if(kind==='dressed-shelf'){
   if(size.some((v,i)=>v!==fixed[i]))throw new RangeError('Unsupported shelf size');
   return dressedShelf(options.state);
 }
 if(options.state!==undefined||size.some((v,i)=>v!==fixed[i]))throw new RangeError('Unsupported detail size or state');
 const id=['detail',kind].join('-');
 let m;
 if(kind==='lock'){
   m=model(id,kind,'wall',({box,orb})=>{
     box(0,-.36,0,1.5,.28,2,'bronze');
     box(0,.02,.38,1.1,.47,1.15,'brass');
     orb(0,.34,1,.27,.16,.32,'iron');
   },[],{anchors:{back:[0,-.5,1]}});
 }else if(kind==='rug'){
   m=model(id,kind,'floor',({box})=>{
     box(0,0,0,w,d,.08,'wine');
     box(0,0,.08,w-.42,d-.42,.025,'brass');
     box(0,0,.105,w-.8,d-.8,.02,'velvet');
   },[],{collisionHint:'overlay'});
 }else if(kind==='curtain'){
   m=model(id,kind,'wall',({box,rod,reduced})=>{
     box(0,-.38,0,w,.24,h-.35,'oak-dark');
     const n=reduced?4:8;
     for(let i=0;i<n;i++){
       const x=-w/2+(i+.5)*w/n;
       box(x,-.04,0,w/n,.48,h-.4,i%2?'wine':'tapestry');
     }
     rod([-w/2,.08,h-.2],[w/2,.08,h-.2],.2,'brass');
   },[],{anchors:{back:[0,-.5,h/2]}});
 }else if(kind==='book-stack'){
   m=model(id,kind,'top',({box})=>{
     box(0,0,0,3,2,.5,'wine');
     box(0,0,.12,2.9,1.94,.25,'parchment');
     box(.03,0,.5,2.87,1.93,.5,'teal');
     box(-.04,0,1,2.88,1.88,.5,'oak-mid');
   });
 }else if(kind==='scroll'){
   m=model(id,kind,'top',({rod,orb})=>{
     rod([-1.3,0,.47],[1.3,0,.47],.41,'parchment',.41,10);
     rod([-.15,0,.47],[.15,0,.47],.43,'wine',.43,10);
   });
 }else if(kind==='ledge'){
   m=model(id,kind,'wall',g=>{
     const {box}=g;
     box(0,-d/2+.2,0,w,.4,h-.45,'oak-dark');
     trim(g,0,0,h-.45,w,d,.45,'oak-light');
     for(const x of [-1,1])box(x*w*.32,-.32,.08,.38,1.65,h-.53,'oak');
   },top(h,w-2,d-1),{anchors:{back:[0,-d/2,h/2]}});
 }else{
   m=model(id,kind,'floor',({lathe,box,rod})=>{
     lathe(0,0,0,1.9,.4,'iron',1.75,12);
     lathe(0,0,.4,.65,.35,'brass',.42);
     lathe(0,0,.75,.32,h-2.15,'oak-mid',.24);
     lathe(0,0,h-1.4,1.12,.26,'brass',.78);
     if(kind==='candle-stand'){
       lathe(0,0,h-1.14,.38,.99,'linen',.34);
       box(0,0,h-.15,.13,.13,.15,'charcoal');
     }else{
       lathe(0,0,h-1.14,.44,.37,'bronze',.63);
       lathe(0,0,h-.77,.52,.64,'glass',.31);
       lathe(0,0,h-.13,.34,.13,'brass',.32);
     }
   },[],{anchors:{wick:[0,0,h]}});
 }
 if(m.support==='wall')m={...m,anchors:{...m.anchors,back:[0,m.bounds.min[1],m.size[2]/2]}};
 return {model:m,components:[{id:'body',at:[0,0,0],rotation:'identity',model:m}],mounts:
   m.anchors?.back?{back:m.anchors.back}:kind==='ledge'?{back:[0,-d/2,h/2]}:{base:[0,0,0]}};
}
function run(kind,options){try{return {version:1,value:build(kind,options),findings:[]}}catch(e){
 return {version:1,value:null,findings:[{code:'detail-input',owner:'stock',severity:'hold',
 subject:'detail',cause:e.message,suggestedChange:'Choose a supported detail and explicit state',evidenceRef:null}]};
}}
module.exports={dimensions,build,run};
