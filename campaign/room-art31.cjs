// Original decorative primitives. Keep interiors in the reviewed panel frame.
// Vertical dimensions, upholstery, finish, trim and thickness are scenic.
'use strict';
const a=require('node:assert/strict');
const {render}=require('./room-survey-mesh.cjs');
const colors={
 plank:'a47952',floor:'936441',oak:'5c3023',inlay:'cea057',cloth:'9f4048',threshold:'56d0af',
 stone:'777275',plaster:'b9c8c4',cap:'e0e2d4',held:'ffc344',linen:'f2dfbd',iron:'414350',
 walnut:'784833',velvet:'376877',shadow:'271f28',copper:'b56135',glass:'f9c779',slate:'354659',
 ivory:'e7d4ad',lead:'1d2732',wood:'b48256',reed:'d5a85a',slab:'78736a',accent:'bb8681'};
function shapes(model){
 const {faces}=model;
 function poly(points,material,kind){
   a(Object.hasOwn(colors,material)&&/^[a-z][a-z0-9-]*$/.test(kind));
   for(let i=2;i<points.length;i++)faces.push({points:[points[0],points[i-1],points[i]],material,kind});
 }
 function form(bottom,top,material,kind){
   a(bottom.length===top.length);
   poly([...bottom].reverse(),material,kind);poly(top,material,kind);
   for(let i=0;i<top.length;i++){
     const j=(i+1)%top.length;
     poly([bottom[i],bottom[j],top[j],top[i]],material,kind);
   }
 }
 function box(x,y,z,w,d,h,m,k){
   a(w>0&&d>0&&h>0);
   const ring=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>[x+i*w/2,y+j*d/2]);
   form(ring.map(p=>[...p,z]),ring.map(p=>[...p,z+h]),m,k);
 }
 function tube(x,y,z,r,h,m,k,r2=r,n=12){
   const disk=(q,v)=>Array.from({length:n},(_,i)=>[x+q*Math.cos(i*Math.PI*2/n),y+q*Math.sin(i*Math.PI*2/n),v]);
   form(disk(r,z),disk(r2,z+h),m,k);
 }
 return {box,tube,poly,form};
}
const furnishings=['bed','chair','desk','table','harp','piano','stove','cabinet'];
function furniture(model,x,y,kind){
 const {box,tube,poly}=shapes(model);
 const b=(u,v,z,w,d,h,m)=>box(x+u,y+v,z,w,d,h,m,kind);
 const t=(u,v,z,r,h,m,r2,n)=>tube(x+u,y+v,z,r,h,m,kind,r2,n);
 const legs=(u,v,h)=>{for(const dx of [-u,u])for(const dy of [-v,v])t(dx,dy,0,.034,h,'oak',.048,6)};
 const frame=(height,mat)=>{legs(.30,.235,height);b(0,0,height,.80,.64,.062,mat)};
 switch(kind){
 case 'chair':
   legs(.2,.18,.29);b(0,0,.29,.55,.5,.044,'walnut');b(0,0,.334,.49,.46,.068,'cloth');
   for(const i of [-1,1])t(.22*i,.216,.29,.028,.46,'walnut');
   b(0,.212,.52,.45,.046,.18,'cloth');b(0,.212,.72,.52,.064,.04,'inlay');
   break;
 case 'bed':
   frame(.155,'oak');b(0,0,.217,.77,.62,.10,'linen');b(0,-.147,.315,.78,.35,.04,'velvet');
   b(0,.20,.317,.46,.14,.065,'ivory');b(0,.346,.085,.81,.06,.455,'walnut');
   for(const u of [-.375,.375])t(u,.345,.52,.04,.09,'inlay',.016);
   break;
 case 'desk':
   frame(.49,'walnut');b(.216,0,.05,.283,.536,.44,'oak');
   for(let i=0;i<3;i++){
     b(.216,-.279,.112+i*.116,.24,.036,.095,'walnut');b(.216,-.305,.145+i*.116,.062,.02,.014,'inlay');
   }
   b(-.10,.04,.552,.21,.28,.009,'linen');t(.264,.19,.554,.054,.104,'lead',.030);
   break;
 case 'table':
   frame(.465,'walnut');b(0,0,.527,.264,.635,.006,'cloth');
   for(const dx of [-.247,.247])t(dx,.048,.527,.092,.019,'ivory',.101);
   break;
 case 'cabinet':
   b(0,0,.03,.65,.52,.92,'oak');b(0,0,.946,.73,.57,.065,'walnut');b(0,0,0,.69,.56,.063,'walnut');
   for(const i of [-1,1]){
     b(i*.151,-.264,.12,.274,.046,.77,'walnut');b(i*.151,-.288,.173,.21,.017,.632,'oak');
     b(i*.058,-.315,.491,.045,.038,.102,'inlay');
   }break;
 case 'stove':
   legs(.24,.192,.094);b(0,0,.094,.65,.55,.43,'iron');b(0,0,.524,.71,.61,.052,'lead');
   b(0,-.29,.176,.45,.04,.265,'lead');b(0,-.317,.224,.36,.02,.151,'shadow');
   for(const u of [-.13,0,.13])b(u,-.329,.224,.017,.017,.15,'iron');
   t(-.17,.139,.575,.094,.49,'copper');t(.15,-.08,.576,.11,.019,'iron');break;
 case 'harp':
   b(0,0,0,.75,.3,.105,'walnut');t(.29,0,.105,.043,.837,'inlay',.031);
   for(let i=0;i<=12;i++){
     const u=-.3+i*.046,h=.32+i*.047;
     t(u,0,.105,.006,h,'reed',.006,6);b(u,0,h+.1,.073,.126,.068,'walnut');
   }
   poly([[x-.34,y-.06,.105],[x+.26,y-.06,.105],[x-.34,y-.06,.526]],'inlay',kind);
   poly([[x-.34,y+.06,.105],[x-.34,y+.06,.526],[x+.26,y+.06,.105]],'inlay',kind);
   break;
 case 'piano':
   legs(.25,.211,.381);b(0,0,.381,.784,.652,.104,'shadow');t(0,.182,.427,.245,.07,'lead');
   for(let j=0;j<16;j++){
     const u=(j-7.5)*.042;
     b(u,-.269,.485,.04,.158,.020,'ivory');
     if(![2,6].includes(j%7)&&j!==15)b(u+.02,-.234,.505,.025,.084,.022,'lead');
   }
   b(0,.11,.493,.781,.45,.04,'oak');break;
 default:throw Error('Unreviewed furnishing');
 }
}
function interior(api,place,routes,cutaway){
 const {scene,register}=api,row=scene.places.get(place);
 const model=render(scene,row.layer,{place,routes},{cutaway,heldOffset:register.offset});
 model.faces=model.faces.filter(f=>!furnishings.includes(f.kind));
 const {box}=shapes(model);
 for(const [,x,y] of row.all){
   const cell=scene.get([row.layer,x,y]);
   if(cell.kind)furniture(model,x+.5,y+.5,cell.kind);
   for(const sign of [-1,1])box(x+.5,y+.5+.165*sign,.0002,.99,.01,.001,'oak','seam');
 }
 for(const f of model.faces)a(Object.hasOwn(colors,f.material));
 return model;
}
module.exports={colors,shapes,interior,furnishings};
