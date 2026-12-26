'use strict';
// Recipes are run on the desktop only. Each primitive is a closed solid,
// in hand coordinates for tools, in the original bind space for armor.
const iron='#4c5c77',silver='#a8c8db',edge='#d9f2fb',wood='#8c4828',hide='#562c22',
      cord='#ffe1a5',gold='#eab258',ink='#233049',jade='#21c5ae';
function sculpt({id,item,meta,art}){
 const a=item.attack||{},tag=meta.family,tint=art.accent||gold,base=art.base||silver;
 const out=[];
 const loft=(color,rings,sides=8,axis='up')=>out.push({color,loft:rings,sides,axis});
 const shaft=(c,z0,z1,r,x=0,y=0,n=8)=>loft(c,[[z0,r,r,x,y],[z1,r,r,x,y]],n);
 const disc=(c,x,y,z,w,h,d,n=8)=>loft(c,[[-y-d,w,h,x,z],[-y,w,h,x,z]],n,'front');
 const grip=(bottom=-.155,top=.145,r=.033)=>{
   shaft(hide,bottom,top,r);
   for(const z of [bottom+.006,top-.029])shaft(tint,z,z+.024,r+.007);
 };
 const cap=(x,y,z,r,c=gold)=>loft(c,[[z-r,.42*r,.42*r,x,y],[z,r,r,x,y],[z+r,.42*r,.42*r,x,y]],6);
 const bands=(z,r=.034)=>{shaft(ink,z-.035,z+.035,r);shaft(tint,z-.014,z+.014,r+.004)};
 const large=!!a.twoHanded||!!a.heavy,reach=a.reach>5;
 const length=art.length??(reach?1.07:large ? .94:a.versatile ? .81:meta.light ? .55:.71);
 if(tag==='armor'){
   const rank=item.armor.category,hard=rank===3,soft=rank===1||id==='hide';
   const steel=art.base||({padded:'#67383a',leather:'#854127',studded:'#5b3532',hide:'#8e5c38',
     'chain-shirt':'#4c6a82',scale:'#267a7e',breastplate:'#6388a8','half-plate':'#56789e',
     'ring-mail':'#49495c',mail:'#52657f',splint:'#364b66'}[id]||'#778da5');
   const rim=art.accent||(soft?'#d28c48':rank===2?'#b8d6db':'#efbd62');
   const w=.275+.009*rank,h=.213+.009*rank;
   const bottom=hard ? .665:soft ? .765:.71;
   loft(steel,[[bottom,w,.218],[.88,.254,.201],[1.07,w,h],[1.162,w+.008,h-.006],[1.228,.211,.19]],12);
   loft(rim,[[bottom-.008,w+.004,.224],[bottom+.027,w+.009,.228]],12);
   loft(hide,[[.843,.265,.218],[.92,.265,.218]],12);
   disc(tint,0,-.25,.875,.058,.045,.053,4);
   const plates=['plate','breastplate','half-plate'].includes(id);
   if(plates){
     loft(base,[[.925,.13,.053,0,-.17],[1.038,.253,.085,0,-.177],[1.157,.245,.06,0,-.167]],8);
     loft(rim,[[.918,.015,.018,0,-.219],[1.04,.026,.019,0,-.254],[1.162,.018,.019,0,-.222]],4);
     for(const s of [-1,1]){
       const x=s*.265;
       if(id!=='breastplate'){
         loft(steel,[[1.048,.124,.18,x,-.02],[1.16,.146,.209,x,-.02],[1.243,.072,.101,x,-.01]],8);
         loft(rim,[[1.048,.13,.185,x,-.02],[1.076,.139,.198,x,-.02]],8);
       }
       if(id==='plate')loft(iron,[[.69,.119,.065,.134*s,-.133],[.828,.082,.043,.12*s,-.153]],6);
     }
   }else if(['mail','chain-shirt','scale','ring-mail'].includes(id)){
     for(let row=0;row<3;row++){
       for(let i=-2;i<=2;i++){
         const x=i*.085+(row%2 ? .018:0),y=-h+.54*x*x,z=.939+.072*row;
         disc(row%2===0?rim:steel,x,y-.015,z,.05,id==='scale' ? .062:.043,.062,id==='scale'?4:6);
         if(id==='ring-mail')disc(ink,x,y-.02,z,.028,.024,.021,6);
       }
     }
   }else if(id==='splint'||id==='padded'){
     for(let i=-3;i<=3;i++){
       const x=i*.062;
       loft(id==='splint'?silver:'#9f5450',[[.923,.027,.024,x,-.206+.64*x*x],[1.147,.029,.032,x,-.231+.6*x*x]],4);
     }
   }else{
     for(const side of [-1,1]){
       loft(hide,[[.882,.036,.023,.052*side,-.202],[1.156,.047,.04,.199*side,-.17]],5);
       if(id==='studded')for(let i=0;i<4;i++)cap((.085+.031*i)*side,-.226+i*.008,.94+.061*i,.021,cord);
       if(id==='hide')loft('#e2bd89',[[1.04,.065,.044,.167*side,-.168],[1.169,.153,.126,.23*side,-.105]],7);
     }
   }
 }else if(tag==='shield'){
   const plank=id==='wood-shield',n=plank?12:8;
   grip(-.115,.115,.031);
   for(const z of [-.093,.093])disc(iron,0,-.119,z,.054,.032,.127);
   // Raised rim and boss above a dark inset, with the hand behind the face.
   loft(iron,[[.085,.284,.30],[.126,.318,.319],[.145,.303,.304]],n,'front');
   disc(tint,0,-.158,0,.303,.304,.021,n);
   disc(ink,0,-.164,0,.284,.285,.016,n);
   disc(art.base||(plank?wood:'#225573'),0,-.17,0,.267,.269,.017,n);
   if(plank){
     for(const x of [-.136,0,.136])disc(hide,x,-.175,0,.006,x ? .223:.263,.012,4);
   }else{
     disc(tint,0,-.178,0,.092,.246,.011,4);
     disc(tint,0,-.181,0,.238,.081,.013,4);
   }
   for(let i=0;i<6;i++){
     const t=(i+.5)*Math.PI/3;
     disc(tint,.225*Math.cos(t),-.186,.225*Math.sin(t),.019,.019,.028,6);
   }
   loft(tint,[[.167,.11,.11],[.20,.098,.098],[.23,.045,.045]],8,'front');
   disc(plank?iron:jade,0,-.235,0,.043,.043,.012,6);
 }else if(tag==='blade'||tag==='curve'){
   const curved=tag==='curve',slender=id==='rapier',sickle=id==='sickle';
   const width=slender ? .026:id==='dagger' ? .044:large ? .079:.057;
   grip(large?-.24:-.163,.124);
   cap(0,0,large?-.244:-.169,.047,tint);
   const q=slender ? .133:large ? .185:.116;
   // Tapered quillons go through the blade's root.
   loft(iron,[[-q,.018,.025,0,.146],[0,.046,.042,0,.12],[q,.018,.025,0,.146]],6,'side');
   for(const side of [-1,1])cap(side*q,0,.145,.024,tint);
   disc(tint,0,-.05,.124,.064,.065,.078,4);
   disc(jade,0,-.057,.124,.031,.032,.016,4);
   if(slender)loft(tint,[[.075,.05,.04],[.121,.095,.081],[.148,.067,.062]],8);
   if(sickle){
     loft(base,[[.18,.01,.021,0,-.229],[.29,.021,.053,0,-.187],[.364,.024,.097,0,-.113],[.39,.016,.072,0,-.077]],6);
     loft(base,[[.124,.024,.047],[.30,.03,.067,0,.011],[.39,.015,.055,0,-.05]],6);
   }else{
     loft(base,[[.142,width*.74,.02],[.207,width,.026],[length*.8,width*(curved?1.25:.80),.017,curved ? .052:0,0],
       [length,.003,.003,curved ? .121:0,0]],4);
     if(!slender)loft(edge,[[.175,.015,.007,0,-.02],[length*.72,.009,.005,curved ? .044:0,-.018]],4);
   }
 }else if(tag==='bow'){
   const h=art.length??(large&&a.heavy ? .636:.494);
   const limbs=[[-1,.188],[-.88,.13],[-.56,.019],[-.25,-.033],[0,0],[.25,-.033],[.56,.019],[.88,.13],[1,.188]];
   loft(art.base||wood,limbs.map(([z,y])=>[z*h,.022-.01*Math.abs(z),.03-.017*Math.abs(z),0,y]),6);
   shaft(cord,-h,h,.005,0,.188,4);
   grip(-.104,.104,.034);
   for(const s of [-1,1]){
     cap(0,.188,s*h,.022,tint);
     cap(0,-.028,s*h*.28,.033,tint);
   }
 }else if(tag==='crossbow'){
   const w=id==='hand-crossbow' ? .19:a.heavy ? .31:.26,l=w*1.65;
   grip(-.117,.116);
   loft(art.base||wood,[[-.197,.031,.048,0,.121],[-.048,.048,.043,0,.123],[l,.029,.036,0,.15]],6,'front');
   loft(iron,[[-w,.037,.017,-l*.45,.155],[-w*.54,.026,.024,-l*.82,.155],
     [0,.036,.039,-l*.88,.155],[w*.54,.026,.024,-l*.82,.155],[w,.037,.017,-l*.45,.155]],6,'side');
   loft(cord,[[-w,.006,.006,-l*.45,.16],[0,.006,.006,.006,.16],[w,.006,.006,-l*.45,.16]],4,'side');
   loft(tint,[[-.024,.012,.01,0,.164],[l,.011,.009,0,.187]],5,'front');
   disc(iron,0,-l-.017,.15,.041,.04,.051,6);
 }else if(tag==='blowgun'){
   shaft(art.base||wood,-.265,.523,.025);
   for(const z of [-.235,.16,.475])bands(z,.029);
 }else if(tag==='net'||tag==='sling'||tag==='whip'||tag==='flail'){
   grip(-.116,.119);
   if(tag==='net'){
     // Bundled fishing mesh. The special attack remains unavailable to the game.
     loft('#a0754e',[[.095,.033,.03],[.267,.118,.109],[.372,.048,.057]],8);
     for(const z of [.15,.21,.27,.33])shaft(cord,z,z+.015,.13-Math.abs(.26-z)*.69);
     bands(.36,.057);
   }else if(tag==='flail'){
     shaft(art.base||wood,0,.46,.027);
     bands(.45);
     loft(iron,[[.264,.014,.014,0,-.16],[.426,.019,.019,0,-.126],[.46,.02,.02,0,0]],5);
     cap(0,-.166,.225,.096,iron);cap(0,-.246,.225,.033,tint);
   }else{
     const r=tag==='whip' ? .105:.07;
     loft(art.base||wood,[[.10,.022,.02],[.266,.017,.018,0,-r],[.318,.019,.018,0,-r*2],
       [.374,.014,.018,0,-r*1.62]],6);
     loft(hide,[[.021,.012,.015,0,-r*2],[.255,.017,.018,0,-r*2.45],[.35,.016,.016,0,-r*1.73]],6);
     cap(0,-2*r,.028,tag==='whip' ? .021:.051,tag==='whip'?gold:iron);
   }
 }else{
   const long=['spear','staff','polearm'].includes(tag)&&id!=='dart',r=large ? .034:.026;
   const top=id==='dart' ? .285:id==='javelin' ? .83:tag==='staff' ? .966:long?length:large ? .74:meta.light ? .385:.512;
   const end=id==='dart'?-.145:long?(reach?-.588:-.457):large?-.253:-.159;
   shaft(art.base||wood,end,top,r);
   grip(-.12,.12,r+.006);bands(top-.05,r+.007);bands(end+.035,r+.005);
   if(tag==='staff'){
     cap(0,0,top,.044,hide);cap(0,0,end,.041,tint);
   }else if(tag==='axe'||tag==='polearm'||tag==='pick'){
     const w=large||reach ? .236:.157;
     for(const side of id==='greataxe'?[-1,1]:[-1]){
       const z=top-.105,tip=tag==='pick'||id==='glaive';
       loft(base,[[-.011,.035,.065,0,z],[w*.50,.042,.071,0,z],[w,.016,tip ? .012:.151,0,z+(tip ? .096:0)]],6,'front');
       if(side>0){
         const part=out.at(-1);
         part.loft=part.loft.map(([q,x,y,c,h])=>[-q,x,y,c,h]).reverse();
       }
       if(!tip)loft(edge,[[-(w-.024)*side,.018,.139,0,z],[-(w+.009)*side,.012,.15,0,z]].sort((a,b)=>a[0]-b[0]),6,'front');
     }
     if(reach)loft(base,[[top-.05,.052,.031],[top+.119,.004,.004]],4);
   }else if(tag==='spear'){
     const lance=id==='lance',prongs=id==='trident'?[0,-.089,.089]:[0];
     if(lance)loft(tint,[[.085,.122,.122],[.232,.038,.038]],8);
     if(prongs.length>1)loft(tint,[[-.09,.021,.021,0,top-.01],[.09,.021,.021,0,top-.01]],6,'side');
     for(const x of prongs)loft(base,[[top-.028,.019,.017,x,0],[top+.022,.043,.031,x,0],[top+(x ? .105:.125),.003,.003,x,0]],4);
   }else if(tag==='hammer'){
     const z=top-.076;
     loft(iron,[[-.128,.067,.078,0,z],[.128,.067,.078,0,z]],8,'front');
     for(const side of [-1,1])loft(base,[[.099*side,.078,.088,0,z],[.157*side,.081,.091,0,z]].sort((a,b)=>a[0]-b[0]),8,'front');
     disc(tint,.051,-.025,z,.032,.037,.034,4);
   }else if(tag==='club'){
     loft(art.base||wood,[[.131,.049,.048],[top-.04,.093,.087],[top+.051,.064,.056]],7);
     shaft(iron,top-.12,top-.085,.092);
   }else if(tag==='mace'){
     cap(0,0,top,.111,iron);
     for(let i=0;i<6;i++){
       const t=i*Math.PI/3,x=Math.cos(t),y=Math.sin(t),spike=id==='morningstar';
       loft(spike?tint:base,[[top-.091,.017,.017,x*.032,y*.032],[top,.037,.037,x*(spike ? .127:.085),y*(spike ? .127:.085)],
        [top+.095,.021,.021,x*.036,y*.036]],5);
     }
   }else throw Error('Unmapped gear family '+tag);
 }
 return out;
}
module.exports={sculpt};
