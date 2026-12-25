// Original faceted costume pieces. Coordinates use the demo actor's local
// axes (+Z up, -Y forward). Every piece shares its actor's gait transform.
const HeroStyles=(()=>{
 'use strict';
 const gold=0xf1b54b,ivory=0xffebbf,ink=0x202339;
 const rgb=n=>[n>>16,n>>8&255,n&255];
 let cache;
 function build(){
   if(cache)return cache;
   const vertices=[],styles=Object.create(null);
   function face(a,b,c,tone){
     const [x,y,z]=b.map((v,i)=>v-a[i]),[u,v,w]=c.map((t,i)=>t-a[i]);
     const X=y*w-z*v,Y=z*u-x*w,Z=x*v-y*u;
     const area=Math.hypot(X,Y,Z);
     if(area<1e-8)return;
     const light=.71+.31*(-.45*X-.4*Y+.8*Z)/area;
     const color=rgb(tone).map(q=>Math.min(255,Math.round(q*light)));
     for(const p of [a,b,c])vertices.push([...p,...color]);
   }
   // Rings are [z, half-width, half-depth, center x, center y].
   function loft(tone,rings,n=12){
     let last;
     for(const [z,a,b=a,x=0,y=0] of rings){
       const row=Array.from({length:n},(_,i)=>{
         const t=i*2*Math.PI/n;
         return [x+a*Math.cos(t),y+b*Math.sin(t),z];
       });
       if(last)for(let i=0;i<n;i++){
         const j=(i+1)%n;
         face(last[i],last[j],row[i],tone);face(last[j],row[j],row[i],tone);
       }
       if(!last)for(let i=1;i<n-1;i++)face(row[0],row[i+1],row[i],tone);
       last=row;
     }
     for(let i=1;i<n-1;i++)face(last[0],last[i],last[i+1],tone);
   }
   function bead(tone,x,y,z,a,b,h,n=8){
     loft(tone,[-1,-.58,.15,.75,1].map(t=>{
       const r=Math.sqrt(1-t*t);return [z+h*t,a*r,b*r,x,y];
     }),n);
   }
   function style(id,cloth,make){
     const start=vertices.length;
     make();
     styles[id]=Object.freeze({start,count:vertices.length-start,cloth:Object.freeze(rgb(cloth).map(v=>v/255))});
   }
   function mantle(tone,edge,width){
     loft(tone,[[1.11,width,.30],[1.28,width*.9,.31],[1.41,.24,.25]]);
     loft(edge,[[1.105,width,.304],[1.15,width+.006,.31]]);
     bead(gold,0,-.31,1.23,.076,.035,.09,5);
   }
   function plume(tone,x,z,dx,dy,h){
     loft(tone,[[z,.02,.03,x,0],[z+h*.46,.079,.075,x+dx*.33,dy*.35],
       [z+h*.85,.052,.069,x+dx*.73,dy*.76],[z+h,0,0,x+dx,dy]],6);
   }
   style('rogue',0x664ba0,()=>{
     mantle(0x493766,0xa891e6,.39);
     // Recessed face framed by a deep cowl and folded scarf.
     loft(0x342a55,[[1.32,.29,.22,0,.06],[1.56,.33,.31,0,.08],
       [1.76,.315,.34],[1.94,.16,.18,0,.065],[1.99,0,0,0,.21]]);
     loft(0x9768c0,[[1.31,.235,.30],[1.48,.28,.31],[1.54,.255,.284]]);
     bead(0xddd1ff,.17,-.235,1.4,.042,.044,.051,5);
   });
   style('warrior',0xb2393c,()=>{
     for(const side of [-1,1]){
       bead(0x8198ab,.34*side,0,1.18,.218,.27,.195);
       loft(gold,[[1.11,.217,.265,.34*side],[1.16,.226,.278,.34*side]],8);
     }
     loft(0x93aabf,[[1.61,.284,.296],[1.78,.266,.278],[1.88,.136,.15],[1.905,0]]);
     loft(gold,[[1.6,.297,.305],[1.65,.296,.305]]);
     loft(0xd93739,[[1.84,.065,.18],[1.985,.084,.29,0,.08],[2.09,.049,.22,0,.15]],8);
   });
   style('cleric',0xe9ddbd,()=>{
     mantle(ivory,gold,.465);
     loft(ivory,[[1.64,.28,.29],[1.85,.31,.22],[2.115,.035,.12]],8);
     loft(gold,[[1.64,.29,.296],[1.71,.301,.286]],8);
     for(const s of [-1,1]){
       bead(gold,0,s*.217,1.88,.092,.029,.154,4);
       bead(0x169ca6,0,s*.245,1.88,.054,.021,.086,4);
     }
   });
   style('wizard',0x394fc3,()=>{
     mantle(0x384397,0x76ceec,.433);
     loft(0x36379a,[[1.62,.29,.31],[1.67,.555,.494],[1.72,.55,.49],
       [1.76,.31,.32],[2.02,.198,.20,.045,.04],[2.21,.093,.109,.12,.14],[2.24,0,0,.27,.23]],16);
     loft(gold,[[1.755,.325,.334],[1.82,.302,.305,.01,.01]]);
     bead(0x72edfa,0,-.33,1.8,.077,.031,.079,5);
   });
   style('ranger',0x368049,()=>{
     mantle(0x346233,0xb1c966,.408);
     loft(0x548549,[[1.62,.30,.29],[1.68,.45,.40],[1.71,.36,.34],
       [1.864,.238,.25,-.043,.06],[1.89,0,0,-.36,.24]]);
     loft(0x894728,[[1.68,.36,.35],[1.754,.322,.328,-.014,.02]]);
     plume(0xe2bd63,.22,1.69,.15,.27,.40);
     bead(gold,.27,-.15,1.754,.056,.05,.053);
   });
   style('barbarian',0x9d4832,()=>{
     for(const s of [-1,1]){
       bead(0x79442d,s*.326,.015,1.209,.24,.279,.243);
       for(let i=0;i<4;i++)bead(0xdda76b,s*(.165+.098*i),-.199,1.27-.036*i,.079,.083,.149,6);
       loft(ivory,[[1.6,.082,.104,s*.205],[1.705,.112,.105,s*.32],
         [1.847,.064,.065,s*.445],[2.01,0,0,s*.45,.056]],8);
     }
     loft(0x64352e,[[1.59,.29,.278],[1.701,.29,.28]]);
     bead(gold,0,-.287,1.65,.07,.029,.07,5);
   });
   style('monk',0xdc5923,()=>{
     bead(0x48282c,0,.069,1.88,.146,.143,.156);
     loft(gold,[[1.794,.154,.159,0,.052],[1.837,.151,.148,0,.052]]);
     loft(0xf18424,[[1.53,.266,.28],[1.628,.27,.274]]);
     for(let i=0;i<=10;i++){
       const a=Math.PI*i/10;
       bead(0x693223,.311*Math.cos(a),-.287*Math.sin(a),1.339-.203*Math.sin(a),.055,.055,.06,6);
     }
     bead(gold,0,-.304,1.087,.06,.045,.083,6);
   });
   style('bard',0xc63473,()=>{
     mantle(0x932750,0xffb97a,.391);
     loft(0xd23a6a,[[1.60,.275,.284],[1.732,.451,.374,-.08],
       [1.826,.394,.304,-.06],[1.88,.223,.15]],12);
     loft(gold,[[1.607,.294,.307],[1.659,.336,.336,-.03]]);
     plume(0x48dae1,-.26,1.751,-.32,.15,.35);
     plume(ivory,-.26,1.75,-.15,.21,.465);
     bead(gold,-.32,-.21,1.76,.079,.066,.079);
   });
   const bytes=new Uint8Array(vertices.length*16),view=new DataView(bytes.buffer);
   vertices.forEach(([x,y,z,r,g,b],i)=>{
     const at=i*16;
     view.setFloat32(at,x,true);view.setFloat32(at+4,y,true);view.setFloat32(at+8,z,true);
     bytes.set([r,g,b,255],at+12);
   });
   cache={bytes,styles:Object.freeze(styles)};
   return cache;
 }
 return {build};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=HeroStyles;
