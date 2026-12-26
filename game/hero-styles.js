// Original faceted costume pieces. Coordinates use the demo actor's local
// axes (+Z up, -Y forward). Grip-local props use the palm as their origin.
const HeroStyles=(()=>{
 'use strict';
 const gold=0xf1b54b,ivory=0xffebbf,ink=0x202339;
 const rgb=n=>[n>>16,n>>8&255,n&255];
 let cache;
 function build(){
   if(cache)return cache;
   const vertices=[],styles=Object.create(null),hair=[null],faces=[null];
   // Alpha is unused by the opaque miniature. Keep the baked RGB and
   // designate only dyed pieces, never brass, gems or leather.
   const fabrics=new Set([0x493766,0x342a55,0x9768c0,0xd93739,0x384397,0x36379a,
     0x346233,0x548549,0x79442d,0xf18424,0x932750,0xd23a6a]);
   const pigment=(id,value=1)=>[id,value];
   function face(a,b,c,tone,fabric){
     const [x,y,z]=b.map((v,i)=>v-a[i]),[u,v,w]=c.map((t,i)=>t-a[i]);
     const X=y*w-z*v,Y=z*u-x*w,Z=x*v-y*u;
     const area=Math.hypot(X,Y,Z);
     if(area<1e-8)return;
     const light=.71+.31*(-.45*X-.4*Y+.8*Z)/area;
     // Registry meshes explicitly opt in or out, even for matching RGBs.
     const part=Array.isArray(tone)?tone[0]:(fabric??fabrics.has(tone))?2:255;
     const color=Array.isArray(tone)?
       Array(3).fill(Math.max(0,Math.min(255,Math.round(213*tone[1]*(.85+.30*(-.45*X-.55*Y+.70*Z)/area))))):
       rgb(tone).map(q=>Math.min(255,Math.round(q*light)));
     for(const p of [a,b,c])vertices.push([...p,...color,part]);
   }
   // Rings are [z, half-width, half-depth, center x, center y].
   function loft(tone,rings,n=12,fabric){
     let last;
     for(const [z,a,b=a,x=0,y=0] of rings){
       const row=Array.from({length:n},(_,i)=>{
         const t=i*2*Math.PI/n;
         return [x+a*Math.cos(t),y+b*Math.sin(t),z];
       });
       if(last)for(let i=0;i<n;i++){
         const j=(i+1)%n;
         face(last[i],last[j],row[i],tone,fabric);face(last[j],row[j],row[i],tone,fabric);
       }
       if(!last)for(let i=1;i<n-1;i++)face(row[0],row[i+1],row[i],tone,fabric);
       last=row;
     }
     for(let i=1;i<n-1;i++)face(last[0],last[i],last[i+1],tone,fabric);
   }
   function bead(tone,x,y,z,a,b,h,n=8){
     loft(tone,[-1,-.58,.15,.75,1].map(t=>{
       const r=Math.sqrt(1-t*t);return [z+h*t,a*r,b*r,x,y];
     }),n);
   }
   // A custom haircut replaces exactly the hat parts. Keep the original
   // ranges in their old order so the eight unedited figures are unchanged.
   let cuts;
   function hat(make){
     const start=vertices.length;
     make();
     cuts.push([start,vertices.length]);
   }
   function range(make){
     const start=vertices.length;
     make();
     return Object.freeze({start,count:vertices.length-start});
   }
   function style(id,cloth,make){
     cuts=[];
     const full=range(make),bare=[],hats=[];
     let pos=full.start;
     for(const [start,end] of cuts){
       if(start>pos)bare.push({start:pos,count:start-pos});
       hats.push({start,count:end-start});
       pos=end;
     }
     if(vertices.length>pos)bare.push({start:pos,count:vertices.length-pos});
     styles[id]=Object.freeze({...full,bare,hats,cloth:Object.freeze(rgb(cloth).map(v=>v/255))});
   }
   function mantle(tone,edge,width){
     loft(tone,[[1.11,width,.30],[1.28,width*.9,.31],[1.41,.24,.25]],12,true);
     loft(edge,[[1.105,width,.304],[1.15,width+.006,.31]]);
     bead(gold,0,-.31,1.23,.076,.035,.09,5);
   }
   function plume(tone,x,z,dx,dy,h){
     loft(tone,[[z,.02,.03,x,0],[z+h*.46,.079,.075,x+dx*.33,dy*.35],
       [z+h*.85,.052,.069,x+dx*.73,dy*.76],[z+h,0,0,x+dx,dy]],6);
   }
   style('rogue',0x664ba0,()=>{
     mantle(0x493766,0xa891e6,.39);
     hat(()=>{
       // Recessed face framed by a deep cowl and folded scarf.
       loft(0x342a55,[[1.32,.29,.22,0,.06],[1.56,.33,.31,0,.08],
         [1.76,.315,.34],[1.94,.16,.18,0,.065],[1.99,0,0,0,.21]]);
       loft(0x9768c0,[[1.31,.235,.30],[1.48,.28,.31],[1.54,.255,.284]]);
       bead(0xddd1ff,.17,-.235,1.4,.042,.044,.051,5);
     });
   });
   style('warrior',0xb2393c,()=>{
     for(const side of [-1,1]){
       bead(0x8198ab,.34*side,0,1.18,.218,.27,.195);
       loft(gold,[[1.11,.217,.265,.34*side],[1.16,.226,.278,.34*side]],8);
     }
     hat(()=>{
       loft(0x93aabf,[[1.61,.284,.296],[1.78,.266,.278],[1.88,.136,.15],[1.905,0]]);
       loft(gold,[[1.6,.297,.305],[1.65,.296,.305]]);
       loft(0xd93739,[[1.84,.065,.18],[1.985,.084,.29,0,.08],[2.09,.049,.22,0,.15]],8);
     });
   });
   style('cleric',0xe9ddbd,()=>{
     mantle(ivory,gold,.465);
     hat(()=>{
       loft(ivory,[[1.64,.28,.29],[1.85,.31,.22],[2.115,.035,.12]],8,true);
       loft(gold,[[1.64,.29,.296],[1.71,.301,.286]],8);
       for(const s of [-1,1]){
         bead(gold,0,s*.217,1.88,.092,.029,.154,4);
         bead(0x169ca6,0,s*.245,1.88,.054,.021,.086,4);
       }
     });
   });
   style('wizard',0x394fc3,()=>{
     mantle(0x384397,0x76ceec,.433);
     hat(()=>{
       loft(0x36379a,[[1.62,.29,.31],[1.67,.555,.494],[1.72,.55,.49],
         [1.76,.31,.32],[2.02,.198,.20,.045,.04],[2.21,.093,.109,.12,.14],[2.24,0,0,.27,.23]],16);
       loft(gold,[[1.755,.325,.334],[1.82,.302,.305,.01,.01]]);
       bead(0x72edfa,0,-.33,1.8,.077,.031,.079,5);
     });
   });
   style('ranger',0x368049,()=>{
     mantle(0x346233,0xb1c966,.408);
     hat(()=>{
       loft(0x548549,[[1.62,.30,.29],[1.68,.45,.40],[1.71,.36,.34],
         [1.864,.238,.25,-.043,.06],[1.89,0,0,-.36,.24]]);
       loft(0x894728,[[1.68,.36,.35],[1.754,.322,.328,-.014,.02]]);
       plume(0xe2bd63,.22,1.69,.15,.27,.40);
       bead(gold,.27,-.15,1.754,.056,.05,.053);
     });
   });
   style('barbarian',0x9d4832,()=>{
     for(const s of [-1,1]){
       bead(0x79442d,s*.326,.015,1.209,.24,.279,.243);
       for(let i=0;i<4;i++)bead(0xdda76b,s*(.165+.098*i),-.199,1.27-.036*i,.079,.083,.149,6);
       hat(()=>loft(ivory,[[1.6,.082,.104,s*.205],[1.705,.112,.105,s*.32],
         [1.847,.064,.065,s*.445],[2.01,0,0,s*.45,.056]],8));
     }
     hat(()=>{
       loft(0x64352e,[[1.59,.29,.278],[1.701,.29,.28]]);
       bead(gold,0,-.287,1.65,.07,.029,.07,5);
     });
   });
   style('monk',0xdc5923,()=>{
     hat(()=>{
       bead(0x48282c,0,.069,1.88,.146,.143,.156);
       loft(gold,[[1.794,.154,.159,0,.052],[1.837,.151,.148,0,.052]]);
       loft(0xf18424,[[1.53,.266,.28],[1.628,.27,.274]]);
     });
     for(let i=0;i<=10;i++){
       const a=Math.PI*i/10;
       bead(0x693223,.311*Math.cos(a),-.287*Math.sin(a),1.339-.203*Math.sin(a),.055,.055,.06,6);
     }
     bead(gold,0,-.304,1.087,.06,.045,.083,6);
   });
   style('bard',0xc63473,()=>{
     mantle(0x932750,0xffb97a,.391);
     hat(()=>{
       loft(0xd23a6a,[[1.60,.275,.284],[1.732,.451,.374,-.08],
         [1.826,.394,.304,-.06],[1.88,.223,.15]],12);
       loft(gold,[[1.607,.294,.307],[1.659,.336,.336,-.03]]);
       plume(0x48dae1,-.26,1.751,-.32,.15,.35);
       plume(ivory,-.26,1.75,-.15,.21,.465);
       bead(gold,-.32,-.21,1.76,.079,.066,.079);
     });
   });
   // These meshes use the same authoring units as the original hero.
   // Build them once. A posed actor always indexes the same vertex stream.
   const tau=Math.PI*2,{sin,cos,sqrt}=Math;
   const strand=(v=1)=>pigment(3,v),skin=(v=1)=>pigment(4,v),rose=(v=1)=>pigment(5,v);
   const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
   const unit=v=>{const l=Math.hypot(...v)||1;return v.map(a=>a/l)};
   function join(tone,a,b,closed=true){
     for(let i=0;i<a.length-(closed?0:1);i++){
       const j=(i+1)%a.length;
       face(a[i],a[j],b[i],tone);face(a[j],b[j],b[i],tone);
     }
   }
   // Transport an oriented ring along a tapered lock, braid or brow.
   function sweep(tone,spine,n=6){
     let prev,u;
     for(let i=0;i<spine.length;i++){
       const p=spine[i],a=spine[Math.max(0,i-1)],b=spine[Math.min(i+1,spine.length-1)];
       const d=unit([b[0]-a[0],b[1]-a[1],b[2]-a[2]]);
       u??=Math.abs(d[0])>.87?[0,0,1]:[1,0,0];
       const v=unit(cross(d,u));u=cross(v,d);
       const row=Array.from({length:n},(_,j)=>u.map((x,k)=>p[k]+p[3]*(x*cos(tau*j/n)+v[k]*sin(tau*j/n))));
       if(prev)join(tone,prev,row);
       else for(let j=1;j<n-1;j++)face(row[0],row[j+1],row[j],tone);
       prev=row;
     }
     for(let j=1;j<n-1;j++)face(prev[0],prev[j],prev[j+1],tone);
   }
   // A low-poly jaw, cheeks and brow ridge. Project the eye layers and
   // fine accents onto the actual face profile to survive a side view.
   function portrait(round){
     const profile=round?
       [[1.315,.077,.087,0,-.026],[1.362,.133,.135,0,-.024],[1.402,.173,.158,0,-.018],
        [1.458,.205,.184,0,-.011],[1.51,.201,.18,0,-.01],[1.573,.198,.184,0,-.007],
        [1.645,.163,.154],[1.699,.098,.105],[1.721,.024,.031]]:
       [[1.315,.057,.09,0,-.025],[1.356,.086,.132,0,-.035],[1.396,.122,.157,0,-.025],
        [1.467,.188,.184,0,-.011],[1.51,.18,.178,0,-.011],[1.562,.187,.187,0,-.012],
        [1.635,.169,.165],[1.704,.091,.09],[1.724,.029,.034]];
     const n=20;
     loft(skin(),profile,n);
     function front(x,z){
       const i=profile.findIndex(r=>r[0]>z),a=profile[i-1],b=profile[i],q=(z-a[0])/(b[0]-a[0]);
       // Polygonal cross-section, including the shallow temple slope.
       function y(r){
         const alpha=Math.asin(Math.min(1,Math.abs(x)/r[1]))*n/tau;
         const t=Math.floor(alpha)*tau/n,w=t+tau/n;
         const f=Math.min(1,(Math.abs(x)/r[1]-sin(t))/(sin(w)-sin(t)));
         return (r[4]||0)-r[2]*(cos(t)+(cos(w)-cos(t))*f);
       }
       return y(a)*(1-q)+y(b)*q;
     }
     function line(tone,coords,lift=.002){
       sweep(tone,coords.map(([x,z,r])=>[x,front(x,z)-lift,z,r]),6);
     }
     function oval(tone,x,z,rx,rz,depth,slope=0,almond=false){
       const c=[x,front(x,z)-depth-.001,z];
       const rows=Array.from({length:16},(_,i)=>{
         const t=tau*i/16,u=x+rx*cos(t),v=z+rz*sin(t)*(almond?1-.40*Math.abs(cos(t)):1)+slope*(u-x);
         return [u,front(u,v)-depth,v];
       });
       for(let i=0;i<16;i++)face(c,rows[i],rows[(i+1)%16],tone);
     }
     for(const s of [-1,1]){
       const x=s*(round ? .081:.074),z=round?1.504:1.507,eye=round ? .028:.022;
       bead(skin(),s*(round ? .202:.182),-.007,1.476,.034,.038,.056);
       bead(rose(.83),s*(round ? .216:.197),-.032,1.473,.018,.021,.027,6);
       const slope=s*(round ? .055:.20);
       oval(0x482335,x,z+.002,.050,eye+.005,.004,slope,true);
       oval(0xfff6e4,x,z-.001,.046,eye,.007,slope,true);
       const pupil=x-s*.005;
       oval(0x172838,pupil,z,.0195,eye*.90,.010);
       oval(0x3e9085,pupil,z-.001,.015,eye*.76,.012);
       oval(0x182030,pupil,z+.002,.011,eye*.62,.014);
       oval(0xffffff,pupil-.006,z+.009,.0055,.005,.016);
       oval(0xa6e2da,pupil+.007,z-.008,.0028,.0025,.016);
       line(strand(.44),[[.029*s,round?1.550:1.546,.004],[.061*s,round?1.563:1.554,.009],
         [.095*s,round?1.565:1.571,.009],[.123*s,1.559,.006],[.146*s,1.548,0]],.005);
       for(const [dx,dz,r] of [[.095,1.461,.004],[.111,1.468,.0036],[.128,1.457,.0027]])
         oval(rose(.68),dx*s,dz,r,r,.003);
     }
     // Small lifted bridge, shaped tip and a slightly asymmetric smile.
     loft(skin(1.02),[[1.445,.011,.012,0,-.188],[1.46,round ? .026:.021,.019,0,-.202],
        [1.473,.019,.019,0,-.201],[1.506,.009,.01,0,-.183]],8);
     oval(rose(.94),.002,1.411,.028,.008,.002);
     line(0x722e34,[[-.044,1.425,0],[-.028,1.419,.0035],[.001,1.417,.0045],
         [.023,1.419,.004],[.043,round?1.426:1.431,.0004]],.005);
   }
   faces.push(range(()=>portrait(false)),range(()=>portrait(true)));
   // The hairline is high across the forehead, leaves the temples free,
   // and falls behind the ears. All four shapes have a closed scalp.
   function crown(kind){
     const bob=kind===2,knot=kind===3,braids=kind===4;
     const arc=(a,r,h)=>[r*sin(a),.005-r*.984*cos(a),h];
     const lobes=20;
     let prev;
     for(let j=0;j<=6;j++){
       const row=Array.from({length:lobes},(_,i)=>{
         const a=tau*i/lobes,c=cos(a),edge=1.448+.153*Math.max(0,c)-.054*Math.max(0,-c)
           +.022*(i%2)+.012*sin(3*a)+(knot ? .018:0);
         if(j===0)return arc(a,.135,edge+.045);
         if(j===1)return arc(a,bob ? .239:.213,edge);
         if(j===2)return arc(a,bob ? .248:.224,Math.max(edge+.045,1.589));
         const z=bob?1.818:knot?1.771:1.788;
         if(j===3)return arc(a,bob ? .235:.201,1.673);
         if(j===4)return arc(a,bob ? .185:.155,z-.050);
         if(j===5)return arc(a,.085,z-.012);
         return [0,.005,z];
       });
       if(prev)join(strand(j<=1 ? .63:j===2 ? .81:.95),prev,row);
       prev=row;
     }
     if(knot||braids){
       for(let i=0;i<12;i++){
         const a=i*tau/12,c=cos(a);
         sweep(strand(.80+.08*(i%3)),[arc(a,.19,1.48+.13*Math.max(0,c)),
           arc(a+.06,.215,1.606+.04*Math.max(0,c)),arc(a+.19,.172,1.692),
           arc(a+.35,.092,1.75),[0,.036,1.785]].map((p,j)=>[...p,[0,.019,.025,.020,.003][j]]),5);
       }
     }
     if(!knot&&!braids){
       // Swept fringe and cheek framing strands. The tips clear both eyes.
       for(let i=0;i<6;i++){
         const x=(i-2.65)*.067,z=1.582+.006*i+.016*cos(i*2);
         sweep(strand(.79+i*.061),[[x*.48+.056,-.017,1.753,.019],
           [x*.70+.053,-.100,1.738,.064],[x+.018,-.189+.011*(i-3)**2,1.677,.057],
           [x-.014,-.206+.013*(i-3)**2,z+.044,.043],
           [x-.057,-.233+.015*(i-3)**2,z,.002]],7);
       }
     }
     if(kind===1){
       for(let i=0;i<10;i++){
         const a=.96+i*.478;
         sweep(strand(.70+.15*(i%3)),[[.08*sin(a),-.08*cos(a),1.743,.02],
           [.186*sin(a),-.186*cos(a),1.676,.066],[.214*sin(a),-.214*cos(a),1.591,.047],
           [.239*sin(a-.21),-.239*cos(a-.21),1.484+.023*cos(3*a),0]]);
       }
       for(let i=0;i<3;i++)sweep(strand(1.03+i*.085),[[.128,-.06+i*.051,1.72,.029],
         [.035,-.081+i*.051,1.788,.054],[-.075,-.091+i*.051,1.781,.045],[-.167,-.113+i*.051,1.753-i*.014,0]]);
     }else if(bob){
       const rows=[];
       for(let j=0;j<5;j++){
         const row=Array.from({length:21},(_,i)=>{
           const a=.826+(tau-1.652)*i/20,r=[.224,.272,.28,.251,.143][j]+.013*(i%2);
           return [sin(a)*r,-cos(a)*r,[1.39,1.416,1.559,1.697,1.775][j]+
             (j<2 ? .025*cos(a*3)+.020*(i%2)-.036*cos(a):0)];
         });
         if(j)join(strand([0,.64,.91,1,.96][j]),rows[j-1],row,false);
         rows.push(row);
       }
       for(const s of [-1,1])for(let j=0;j<2;j++){
         const x=s*(.184+.048*j);
         sweep(strand(1.02-.21*j),[[x*.59,-.089,1.75,.041],[x,-.125+.044*j,1.65,.061],
           [x*1.05,-.17+.07*j,1.528,.051],[x,-.145+.05*j,1.421,.037],[x*.89,-.151,1.365+.05*j,.002]]);
       }
     }else if(knot){
       loft(gold,[[1.716,.108,.112,0,.046],[1.80,.115,.113,0,.046]]);
       bead(strand(.92),0,.065,1.872,.153,.151,.134,12);
       for(let i=0;i<8;i++){
         const a=tau*i/8;
         sweep(strand(.78+.12*(i%3)),[[.06*sin(a),.05-.06*cos(a),1.767,.023],
           [.128*sin(a),.061-.128*cos(a),1.851,.039],[.10*sin(a+.55),.064-.10*cos(a+.55),1.954,.033],
           [0,.07,1.998,0]]);
       }
       for(const s of [-1,1])sweep(strand(1.02),[[s*.112,-.118,1.673,.027],[s*.17,-.159,1.61,.025],
         [s*.181,-.152,1.552,.014],[s*.163,-.135,1.487,.001]]);
     }else{
       for(const s of [-1,1]){
         // Three offset strands follow a tapered plait over each shoulder.
         sweep(strand(.87),[[.029*s,-.16,1.694,.022],[.131*s,-.161,1.636,.048],
           [.199*s,-.118,1.581,.041],[.222*s,-.132,1.49,.038]]);
         for(let j=0;j<3;j++){
           const path=[];
           for(let i=0;i<=22;i++){
             const t=i/22,a=t*5.6*Math.PI+j*tau/3;
             path.push([( .213+.062*sin(t*Math.PI*.91)+.022*cos(a))*s,
               -.127-.22*Math.min(1,1.16*t)-.015*sin(a),1.547-t*.409,.029-.010*t]);
           }
           sweep(strand(.71+.18*j),path,5);
         }
         loft(gold,[[1.107,.044,.043,.23*s,-.348],[1.15,.048,.05,.233*s,-.342]],8);
         sweep(strand(1.07),[[.23*s,-.348,1.114,.027],[.23*s,-.352,1.069,.048],[.199*s,-.36,.987,.001]]);
       }
     }
   }
   for(let kind=1;kind<=4;kind++)hair.push(range(()=>crown(kind)));
   // A raised, open cowl keeps a Rogue's customized face readable.
   const hood=range(()=>{
     let prev;
     for(const [z,rx,ry,start] of [[1.336,.26,.245,.62],[1.48,.298,.308,.74],
       [1.642,.317,.342,.60],[1.769,.292,.315,.32],[1.898,.184,.224,0],[1.98,0,0,0]]){
       const row=Array.from({length:17},(_,i)=>{
         const a=start+(tau-2*start)*i/16;
         return [rx*sin(a),.01-ry*cos(a),z];
       });
       if(prev)join(0x342a55,prev,row,false);
       prev=row;
     }
     for(const s of [-1,1])sweep(0xa891e6,[[s*.159,-.211,1.34,.016],[s*.202,-.22,1.48,.016],
       [s*.180,-.273,1.641,.018],[s*.092,-.289,1.769,.018],[0,-.212,1.899,.016]]);
   });
   if(typeof HeroAssets!=='undefined')HeroAssets.install({style,face});
   const bytes=new Uint8Array(vertices.length*16),view=new DataView(bytes.buffer);
   vertices.forEach(([x,y,z,r,g,b,part],i)=>{
     const at=i*16;
     view.setFloat32(at,x,true);view.setFloat32(at+4,y,true);view.setFloat32(at+8,z,true);
     bytes.set([r,g,b,part],at+12);
   });
   cache=Object.freeze({bytes,styles:Object.freeze(styles),hair:Object.freeze(hair),faces:Object.freeze(faces),hood});
   return cache;
 }
 // Resolve only published geometry. The character rules supply the loadout.
 // Never infer an equipped slot from a bag, a class or a color choice.
 function layers(kit,edit){
   const slots=new Map();
   if(!edit||typeof HeroAssets==='undefined')return slots;
   const gear=HeroAssets.gear??{},items=HeroAssets.items??{},kinds=HeroAssets.itemSlots;
   const hidden=Array.isArray(edit.hidden)?edit.hidden:[];
   const held=s=>s==='main'||s==='off';
   if(edit.v===3&&Array.isArray(edit.gear))for(const row of edit.gear){
     const id=row?.id,slot=row?.slot;
     if(typeof id!=='string'||!Object.hasOwn(gear,id)||slots.has(slot)||hidden.includes(slot))continue;
     const part=kit.styles['#'+id],source=gear[id].slot;
     if(!part||slot!==source&&!(held(source)&&slot==='stow'||source==='main'&&slot==='off'))continue;
     slots.set(slot,{id,part,source});
   }
   const accessories=edit.v===2?[edit.item]:edit.v===3&&Array.isArray(edit.items)?edit.items:[];
   for(const id of accessories){
     if(typeof id!=='string'||!Object.hasOwn(items,id))continue;
     const part=kit.styles['@'+id],slot=kinds?.[id]??'chest';
     if(part&&!slots.has(slot))slots.set(slot,{id,part,source:slot});
   }
   return slots;
 }
 return {build,layers};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=HeroStyles;
