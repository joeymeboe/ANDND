// Procedural cutaway for a loaded floor. Every visible opening contributes
// a mesh and a pick volume at the very same transform. No imported HTML.
const SquareSurface=(()=>{
 'use strict';
 const {at,same}=SquareMap;
 const step=1.18;
 const stone=[0x817470,0x82796e,0x8f7b6a,0x80706c,0x776e6a,0x88776a];
 function surface(m,s,v,activate){
   const {grid}=v,W=grid.columns*step,H=grid.rows*step;
   const xy=p=>({x:(p.q+.5)*step-W/2,y:H/2-(p.r+.5)*step});
   const corners=({x,y})=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>({x:x+a*step/2,y:y+b*step/2}));
   const courtyard=grid.theme==='quay',inland=grid.theme==='hall',bounds=[],targets=[],flights=new Map();
   // The Floodgate uses a single registered flight. World x/y follow columns
   // and rows in feet. Each rendered board faces north and is locally centered.
   const lock=m?.doc?.id==='lockhouse'&&m.doc.revision===1&&grid.columns===7&&grid.rows===5&&
     ((grid.id==='quay'&&courtyard)||(grid.id==='works'&&inland)||(grid.id==='loft'&&grid.theme==='study'));
   const wharf=lock&&grid.id==='quay',loft=lock&&grid.id==='loft';
   const origin=lock?[wharf?0:40,0,loft?10:0]:null;
   const flight=lock&&!wharf&&grid.cells.slice(3,5).every(c=>c.terrain==='wall')&&
     v.links.find(l=>l.kind===(loft?'down':'up')&&l.via[0]===(loft?4:3)&&l.via[1]===0);
   const well=c=>flight&&c.r===0&&(c.q===3||c.q===4);
   // Build static geometry in blocks of 256 complete quads. Its first
   // use is Float32 lighting. Pose vertices keep double precision until
   // after crouch displacement and never share these blocks.
   const blockLength=256*6*7;
   let blocks=[],vertices=null,offset=0,seed=19256;
   const rand=()=>((seed=Math.imul(1664525,seed)+1013904223|0)>>>0)/4294967296;
   const pick=colors=>colors[Math.floor(rand()*colors.length)];
   function quad(a,b,c,d,col,l){
     const red=(col>>16)*l/255,green=((col>>8)&255)*l/255,blue=(col&255)*l/255;
     if(vertices){
       for(const p of [a,b,c,c,d,a])vertices.push(p[0],p[1],p[2],red,green,blue,1);
       return;
     }
     if(offset%blockLength===0)blocks.push(new Float32Array(blockLength));
     const dst=blocks[blocks.length-1];
     let i=offset%blockLength;
     for(const p of [a,b,c,c,d,a]){
       dst[i++]=p[0];dst[i++]=p[1];dst[i++]=p[2];
       dst[i++]=red;dst[i++]=green;dst[i++]=blue;dst[i++]=1;
     }
     offset+=42;
   }
   function box(x,y,z,w,d,h,col,yaw=0,bright=1){
     const c=Math.cos(yaw),sn=Math.sin(yaw);
     const p=(i,j)=>[x+(w*i*c-d*j*sn)*.5,y+(w*i*sn+d*j*c)*.5,z];
     const base=[p(-1,-1),p(1,-1),p(1,1),p(-1,1)],top=base.map(([a,b])=>[a,b,z+h]);
     quad(...top,col,bright);
     for(let i=0;i<4;i++){
       const j=(i+1)%4;
       quad(base[i],base[j],top[j],top[i],col,[.79,.54,.62,.86][i]*bright);
     }
   }
   function taper(x,y,z,lower,upper,h,col,sides=8){
     const p=(i,r,b)=>[x+r*Math.cos(i*TAU/sides),y+r*Math.sin(i*TAU/sides),b];
     for(let i=0;i<sides;i++){
       const a=p(i,upper,z+h),b=p(i+1,upper,z+h);
       quad(p(i,lower,z),p(i+1,lower,z),b,a,col,.78+.18*Math.cos(i*TAU/sides+Math.PI/2));
       quad(a,b,[x,y,z+h],[x,y,z+h],col,1.09);
     }
   }
   const iron=0x333845,timber=0x6a3e29,oak=0xb56932,brass=0xe2a750;
   const verdigris=0x267472,copper=0xbd7346,slate=0x495366;
   // A beam drawn in the vertical XZ plane, used for the stair handrail,
   // gate braces, spokes and teeth. Its depth is measured along local Y.
   function beam(x,y,z,w,d,h,angle,col){
     const c=Math.cos(angle),s=Math.sin(angle);
     const point=(a,b,k)=>[x+(w*a*c-h*k*s)/2,y+d*b/2,z+(w*a*s+h*k*c)/2];
     const face=b=>[point(-1,b,-1),point(1,b,-1),point(1,b,1),point(-1,b,1)];
     const a=face(-1),b=face(1);
     quad(...a,col,.97);quad(b[3],b[2],b[1],b[0],col,.7);
     for(let i=0;i<4;i++){
       const j=(i+1)%4;
       quad(a[i],b[i],b[j],a[j],col,[.58,.74,1.12,.83][i]);
     }
   }
   function wheel(x,y,z,r,teeth,col){
     for(let i=0;i<teeth;i++){
       const a=TAU*i/teeth,c=Math.cos(a),s=Math.sin(a);
       beam(x+r*c,y,z+r*s,r*TAU/teeth*1.06,.18,.15,a+Math.PI/2,col);
       beam(x+(r+.124)*c,y,z+(r+.124)*s,.15,.17,.12,a,col);
     }
     for(let i=0;i<4;i++)beam(x,y,z,2*r,.104,.105,i*Math.PI/4,col);
     for(const [offset,size,metal] of [[0,.32,iron],[-.1,.205,brass]])
       beam(x,y+offset,z,size,.27,size,Math.PI/4,metal);
   }
   function lamp(x,y,h){
     taper(x,y,0,.19,.125,.37,iron);
     taper(x,y,.37,.08,.065,h-.37,timber);
     for(const z of [.33,h-.12])taper(x,y,z,.095,.095,.07,brass);
     taper(x,y,h,.13,.21,.08,iron);
     taper(x,y,h+.08,.145,.19,.31,0xffedaa);
     taper(x,y,h+.39,.26,.055,.19,0xbd6335);
     taper(x,y,h+.58,.055,0,.16,brass);
     for(const i of [-1,1])for(const j of [-1,1])box(x+i*.114,y+j*.114,h+.04,.029,.029,.39,iron);
   }
   // The same twelve steps are seen from below and through the cut in
   // the loft deck. Their absolute height is independent of the active room.
   function stairs(link,via){
     const run=2*step,depth=run/12,start=xy({q:3,r:0}).x-step/2;
     const bottom=-origin[2]*step/5,y=via.y;
     const treads=[];
     for(let i=0;i<12;i++){
       const x=start+(i+.5)*depth,z=bottom+(i+1)*depth;
       box(x,y,bottom,depth+.003,step-.04,z-bottom-.065,timber);
       box(x,y,z-.065,depth-.004,step-.015,.065,i%2?0xbe7941:0xd69456);
       box(x-.07,y,z+.002,.019,step-.074,.009,brass);
       treads.push({x,y,z});
       if(i%3===0||i===11){
         box(x,y+.48,z,.075,.08,.59,timber);
         box(x,y+.48,z+.55,.104,.11,.092,brass);
       }
     }
     beam(start+step,y+.48,bottom+step+.69,Math.SQRT2*run,.128,.094,Math.PI/4,oak);
     // The newel identifies the landing even at a shallow viewing angle.
     const end=loft?start+run-.074:start+.074;
     box(end,y-.475,.007,.123,.12,.6,timber);
     taper(end,y-.475,.59,.119,.071,.123,brass);
     const height=loft?.71:step;
     const footprint=[[0,-1],[1,-1],[1,1],[0,1]].map(([a,b])=>({x:start+a*run,y:y+b*step/2}));
     targets.push({...via,id:link.id,height,treads,footprint});
     // Arrival is shown on the destination side only. The lower end of
     // the loft's flight lies behind the cutaway slab at the default pitch.
     flights.set(link.id,loft?treads.slice(-6):treads.slice().reverse());
     for(const t of treads)bounds.push({...t,z:t.z+.77});
     bounds.push(...corners(via).map(p=>({...p,z:height})));
   }
   function portal(link){
     const from=xy(at(link.from)),via=xy(at(link.via));
     if(link===flight){stairs(link,via);return}
     // Quarter the freestanding jamb toward the default camera so a side
     // doorway shows its door face rather than just a thin edge.
     const yaw=lock&&link.kind==='door'?-Math.PI/4:
       Math.atan2(from.x-via.x,via.y-from.y)*(link.kind==='door'?.49:1);
     const c=Math.cos(yaw),sn=Math.sin(yaw),open=s.doors.includes(link.id);
     function piece(x,y,z,w,d,h,col){
       box(via.x+x*c-y*sn,via.y+x*sn+y*c,z,w,d,h,col,yaw);
     }
     const door=link.kind==='door',up=link.kind==='up';
     piece(0,0,-.28,1.3,1.41,.31,0x575257);
     if(door){
       for(const side of [-1,1]){
         for(let j=0;j<6;j++)piece(side*.55,0,j*.31,.22,.47,.296,j%2?0x615761:0x7c6c60);
         piece(side*.44,-.12,.03,.09,.15,1.77,timber);
       }
       piece(0,0,1.8,1.28,.49,.26,0x65565a);
       piece(0,0,2.04,1.42,.58,.1,0xc08745);
       piece(0,-.28,1.765,.25,.12,.32,brass);
       piece(0,-.363,1.89,.095,.05,.11,0xffdf8a);
       if(!open){
         for(let i=-2;i<=2;i++)piece(i*.165,-.012,0,.157,.13,1.8,i%2?0x9e502a:0x864224);
         for(const z of [.29,1.4])piece(0,-.105,z,.85,.067,.11,iron);
         piece(.28,-.128,.84,.13,.16,.13,brass);
       }else piece(-.39,.39,0,.12,.78,1.79,oak);
       piece(0,-.31,0,.99,.56,.09,0xa58b6a);
     }else{
       // On a perimeter stair the upper landing extends over free
       // space. Sink its steps below the deck, leaving the top lip flush.
       const outside=Math.abs(via.x)>W/2||Math.abs(via.y)>H/2;
       const down=!up&&outside,treads=[];
       if(!down)piece(0,0,.03,1.16,1.27,.01,0x242333);
       for(let i=0;i<7;i++){
         const y=down?i*.135-.27:i*.164-.51,z=down?-.052-i*.139:up?.05+i*.168:.035+(6-i)*.023;
         const base=down?z-.19:.036;
         piece(0,y,base,1.14,down?.14:.17,z+.036-base,timber);
         piece(0,y-.023,z+.03,1.15,down?.14:.17,.049,oak);
         treads.unshift({x:via.x-(y-.023)*sn,y:via.y+(y-.023)*c,z:z+.079});
         if(i%3===0){
           piece(.52,y,z,.093,.087,.68,timber);piece(.52,y,z+.68,.115,.114,.075,brass);
         }
       }
       if(up||down)flights.set(link.id,treads);
     }
     const height=door?2.15:up?1.44:.74;
     const target={...via,height,id:link.id};
     targets.push(target);
     bounds.push(...corners(via).map(p=>({...p,z:height})),...corners(via));
     if(lock)bounds.push({x:via.x+Math.sign(via.x)*.86,y:via.y,z:height});
   }
   function block(c){
     const {x,y}=xy(c);
     const furnishing=v.furnishings?.find(o=>same(c,at(o.at)));
     if(furnishing){
       // Imported geometry is limited to these static primitives. A rug
       // never obstructs movement and solid furnishings occupy blocked cells.
       switch(furnishing.kind){
         case 'rug':
           box(x,y,.019,1.13,1.13,.018,0x863a42);
           box(x,y,.038,.75,.75,.01,0xa77241,Math.PI/4);
           box(x,y,.049,.57,.57,.01,0x702f35,Math.PI/4);
           break;
         case 'shelf':
           box(x,y+.19,.01,1.01,.27,1.53,timber);
           for(let i=0;i<4;i++){
             box(x,y,i*.36+.05,1.055,.59,.065,oak);
             for(let j=-3;j<=3;j++)box(x+j*.124,y-.15,i*.36+.115,.115,.21,.17+rand()*.118,
               pick([0x7c2d20,0x915a2c,0xd6a15d,0x3e5959,0x84547b]));
           }
           box(x,y,1.51,1.09,.62,.09,timber);break;
         case 'hearth':
           box(x,y,.01,1.08,.78,1.21,0x574e4c);
           box(x,y-.4,.01,.7,.1,.78,0x151012);
           for(let i=-1;i<=1;i++)taper(x+i*.16,y-.47,.05,.116,.012,.45-rand()*.21,0xeb6c30);
           box(x,y,1.19,1.16,.88,.1,oak);break;
         case 'bed':
           box(x,y,0,1.03,1.13,.37,timber);box(x,y,.37,.9,.97,.08,0xcdb797);
           box(x,y-.17,.45,.95,.72,.11,0x684355);box(x,y+.32,.45,.73,.25,.14,0xf2e0ba);
           box(x,y+.53,0,1.05,.08,.89,timber);break;
         case 'column':
           box(x,y,0,.73,.73,.2,iron);taper(x,y,.2,.32,.24,1.21,0x897466);
           box(x,y,1.41,.68,.68,.17,0xc4a783);break;
         default:{
           const h=furnishing.kind==='bench'?.35:.67,d=furnishing.kind==='bench'?.5:.92;
           for(const i of [-1,1])for(const j of [-1,1])box(x+i*.421,y+j*d*.377,0,.106,.107,h,timber);
           box(x,y,h,1.09,d,.093,oak);
           if(furnishing.kind==='desk'){
             box(x+.11,y,h+.1,.44,.51,.028,0xe7c590,.29);
             taper(x-.3,y+.24,h+.1,.098,.066,.202,iron);
           }
         }
       }
       return;
     }
     if(c.terrain==='wall'){
       for(let j=0;j<4;j++){
         const count=j%2+2;
         for(let i=0;i<count;i++){
           const w=step/count;
           box(x+(i-(count-1)/2)*w,y,j*.27,w-.016,step-.013,.264,pick([0x606273,0x595c66,0x696875]),0,.8+rand()*.24);
         }
       }
       box(x,y,1.08,step-.022,step-.022,.102,0x8c8582);
       box(x,y,1.182,step-.14,step-.14,.024,0x6a6b64);
     }
     if(c.terrain==='low'){
       for(let i=0;i<4;i++){
         const z=i*.17;
         box(x,y,z,.89,.87,.158,i%2?0x965632:0xa36238);
         if(i===3)for(let j=-2;j<=2;j++)box(x+.168*j,y,z+.16,.164,.843,.035,oak);
       }
       for(const j of [-1,1])for(const k of [-1,1])box(x+j*.427,y+k*.429,0,.09,.09,.715,timber);
       for(const j of [-1,1])box(x+.28*j,y,.71,.073,.92,.023,iron);
     }
     if(c.terrain==='fence'){
       for(let i=-2;i<=2;i++)box(x+i*.21,y,0,.193,.17,.91+(i%2?.12:0),i%2?oak:timber);
       for(const z of [.27,.78])box(x,y-.106,z,1.07,.093,.1,0xbd8152);
     }
     if(c.terrain==='rough')for(let i=0;i<17;i++){
       box(x+rand()*.9-.45,y+rand()*.87-.42,.005,.12+.13*rand(),.147,.12*rand(),pick(stone),rand()*4);
     }
   }
   function tree(x,y,base,size){
     taper(x,y,base,.091,.06,size*.65,0x4f4647,7);
     for(let n=0;n<4;n++){
       const k=1-.195*n,h=base+size*(.18+n*.153);
       taper(x,y,h,.26*size*k,.025,size*.42,n%2?0x254749:0x1e393a,8);
       taper(x,y,h+.031,.24*size*k,.027,size*.32,0x49716b,8);
     }
   }
   function coast(){
     // Uneven basalt outcrops, wind-bent firs and mooring piles border
     // the playable island. The apron of water keeps the grid legible.
     for(const side of [-1,1]){
       for(let i=0;i<22;i++){
         const a=(i/21-.5)*1.65;
         const x=Math.sin(a)*(W/2+1.65+rand()),y=side*(H/2+3.4+rand()*.96+Math.cos(a)*.72);
         const h=.4+rand()*.59;
         taper(x,y,-1.08,.81,.39+rand()*.28,h,pick([0x425362,0x3c474d,0x324451,0x3f524a]),7);
         taper(x,y,h-1.08,.39,.31,.04,0x59695b,7);
         if(i%3===2)tree(x,y,h-1.07,1.3+rand()*1.2);
       }
     }
     for(const y of [-1,1]){
       for(const x of [-1,1]){
         for(let i=0;i<4;i++){
           const a=x*(W/2+.34+rand()*.92),b=y*(H/2+.21+rand()*.45);
           taper(a,b,-1.05,.33,.17+rand()*.16,.31+rand()*.44,0x414e58,7);
         }
       }
     }
     // A broken pier, seen below the southern edge of the court.
     for(let i=-2;i<=2;i++){
       box(i*.306-.78,-H/2-1.25,-.55,.281,1.85+rand()*.37,.094,pick([0x6d4c34,0x926449,0x846048]));
     }
     for(const x of [-1.59,.03])for(const y of [-.56,-1.9]){
       taper(x,y-H/2,-1.08,.143,.125,1.08,timber);
       for(let j=0;j<3;j++)taper(x,y-H/2,-.16+j*.036,.14,.14,.024,0xc79a5e);
     }
     for(let i=0;i<121;i++){
       const y=H/2+rand()*4.8;
       box(.9+(rand()-.5)*2,y,-.999,.06+rand()*.43,.014,.01,pick([0x935f3a,0xe5ae5f,0xb28d51]),0,.45+rand()*.48);
     }
   }
   function lockWall(){
     const y=H/2+.58;
     if(wharf){
       // Paired stone gatehouses, copper roofs and a timber sluice.
       for(const side of [-1,1]){
         const x=side*2.43;
         for(let j=0;j<9;j++){
           const count=j%2?2:3;
           for(let k=0;k<count;k++)
             box(x+(k-(count-1)/2)*1.33/count,y,-.96+j*.362,1.33/count-.018,1.1,.35,pick([0x767481,0x716b6e,0x706f72]));
         }
         box(x,y,2.28,1.64,1.36,.14,timber);
         box(x,y,2.42,1.45,1.22,.41,0x955734);
         for(const dx of [-.46,-.23,0,.23,.46])box(x+dx,y-.625,2.46,.166,.07,.272,0xffdb83);
         for(let i=0;i<7;i++)box(x,y,2.83+i*.135,1.77-i*.212,1.61-i*.205,.141,i%2?0x2f716c:verdigris);
         taper(x,y,3.76,.154,.035,.41,brass);
         box(x,y-.589,.32,.84,.08,.96,timber);
         wheel(x,y-.71,.83,.39,10,brass);
         for(let k=0;k<4;k++){
           box(side*(3.32+k*.48),y,-1,.48,.64,1.32,slate);
           box(side*(3.32+k*.48),y,.32,.47,.73,.125,0x938079);
         }
       }
       for(let j=0;j<15;j++)box((j-7)*.229,y,-.53,.218,.32,2.33,j%2?0x834527:0x9d5529);
       for(const h of [-.32,.74,1.57])box(0,y-.205,h,3.51,.142,.15,iron);
       for(const side of [-1,1]){
         beam(side*.829,y-.307,.728,2.35,.129,.127,side*.77,copper);
         for(let j=0;j<13;j++)box(side*1.253,y-.38,.2+.15*j,j%2?.13:.072,.094,.128,brass);
       }
       box(0,y,2.02,3.59,.42,.29,timber);
       box(0,y,2.31,3.68,.49,.091,copper);
       wheel(0,y-.38,1.04,.525,12,brass);
       return;
     }
     // Interior cross sections face the operating gears and the drum above.
     for(let i=0;i<7;i++){
       const x=(i-3)*step;
       for(let k=0;k<6;k++)box(x,y,k*.409,step-.01,.52,.399,pick(loft?
         [0x46556b,0x524f63,0x545669]:[0x735441,0x62493c,0x86604b]));
       box(x-step/2,y-.32,0,.138,.22,2.57,timber);
       if(loft||i===0||i===6){
         box(x,y-.3,.51,.93,.09,1.62,iron);
         for(const dir of [-1,1])for(let j=0;j<3;j++)
           box(x+dir*.214,y-.36,.61+j*.475,.381,.068,.407,loft?0x80bcc3:0xffba66);
         for(const h of [.38,2.095])box(x,y-.389,h,1.07,.236,.13,oak);
       }
     }
     box(0,y,2.44,W+.28,.88,.213,timber);
     box(0,y-.35,2.65,W+.41,.23,.084,loft?verdigris:copper);
     if(loft){
       for(const x of [-2.87,-1.23]){
         box(x,y-.69,0,.19,.35,3.12,oak);
         for(const z of [.16,1.88,2.81])box(x,y-.69,z,.24,.386,.17,iron);
       }
       box(-2.05,y-.67,2.95,2.35,.454,.214,iron);
       wheel(-2.05,y-.98,1.7,.989,18,copper);
       wheel(-2.05,y-1.151,1.7,.51,12,brass);
       for(const x of [-2.56,-1.54])for(let i=0;i<9;i++)box(x,y-.67,.14*i,i%2?.153:.091,.123,.124,brass);
     }else{
       wheel(-2.02,y-.529,1.388,.93,18,brass);
       wheel(-.449,y-.537,1.84,.494,11,copper);
       wheel(-.606,y-.557,.61,.454,10,verdigris);
       for(const x of [2.87,3.21]){
         taper(x,y-.419,0,.147,.147,2.28,copper);
         for(let k=0;k<5;k++)taper(x,y-.419,.56*k,.177,.177,.075,brass);
       }
     }
   }
   function backdrop(){
     if(lock){lockWall();return}
     const y=H/2+.25;
     if(courtyard){
       for(let i=0;i<grid.columns;i++){
         const x=(i-(grid.columns-1)/2)*step;
         if(v.links.some(l=>l.via[0]===i&&l.via[1]<0))continue;
         box(x,y,-.18,step-.02,.29,.54,0x524e51);
         box(x,y,.365,step-.018,.36,.092,0x977b5c);
         if(i%2===0)box(x+.21,y,.457,.57,.28,.283,0x62585b);
       }
       if(!v.links.some(l=>l.via[1]<0)){
         const x=.72;
         taper(x,y+.78,-1.08,1.04,.681,3.15,0x9d7758,12);
         for(let i=0;i<2;i++)taper(x,y+.78,.23+1.06*i,.934-.116*i,.897-.116*i,.33,0x95372d,12);
         taper(x,y+.78,2.07,.92,.9,.152,iron,12);
         taper(x,y+.78,2.222,.55,.55,.673,0xffde91,8);
         for(let i=0;i<8;i++){
           const a=TAU*i/8;
           box(x+.56*Math.cos(a),y+.78+.56*Math.sin(a),2.22,.087,.086,.696,iron,a);
         }
         taper(x,y+.78,2.89,.815,.11,.64,0x99432e,12);
         taper(x,y+.78,3.53,.126,.02,.33,brass);
       }
     }else if(inland){
       // A neutral interior cutaway, with no invented windows or water.
       for(let i=0;i<grid.columns;i++){
         if(v.links.some(l=>l.via[0]===i&&l.via[1]<0))continue;
         const x=(i-(grid.columns-1)/2)*step;
         for(let j=0;j<5;j++)box(x,y,j*.37,step-.011,.33,.35,pick([0x665951,0x73615d,0x726761]));
         box(x,y-.14,.087,step,.21,.33,timber);
         box(x,y,1.85,step,.42,.14,oak);
         box(x-step*.45,y-.16,.021,.12,.21,1.93,timber);
       }
     }else{
       for(let i=0;i<grid.columns;i++){
         const x=(i-(grid.columns-1)/2)*step;
         if(v.links.some(l=>l.via[0]===i&&l.via[1]<0))continue;
         box(x,y,-.28,step,.22,2.62,0x97755b);
         box(x-step/2,y-.19,0,.158,.23,2.45,timber);
         box(x,y-.14,2.22,step,.26,.19,timber);
         if(i>0&&i<grid.columns-1){
           box(x,y-.164,.57,.811,.061,1.34,0x355b74);
           for(const k of [-1,0,1])box(x+.417*k,y-.23,.57,.072,.122,1.34,oak);
           for(const z of [.54,1.46,1.89])box(x,y-.24,z,1,.094,.094,oak);
         }else{
           for(let j=0;j<4;j++){
             box(x,y-.197,j*.48,1.03,.32,.083,timber);
             for(let k=-3;k<=3;k++)box(x+k*.129,y-.21,.09+j*.48,.11,.245,.214+rand()*.16,pick([0x635855,0x743a37,0x927441,0x245560]));
           }
         }
       }
     }
   }
   // A cutaway above the water. The parapet, surface and brass markers all
   // turn with the field, including when looking back at the entrance.
   const interior=inland||loft;
   box(0,0,loft?-3.46:-1.13,45,45,.11,interior?0x111e2a:0x143345);
   if(!interior)for(let i=0;i<420;i++){
     const x=(rand()-.5)*(W+10),y=(rand()-.5)*(H+10);
     if(Math.abs(x)<W*.5&&Math.abs(y)<H*.5)continue;
     box(x,y,-1.017,.18+rand()*.71,.017+rand()*.051,.009,pick([0x26556b,0x346c75,0x1d3b52]),rand()*.29);
   }
   if(!interior)coast();
   function slab(x,y,w,d){
     box(x,y,-1.08,w-.14,d-.14,1,0x3e4654);
     box(x,y,-.95,w-.02,d-.02,.12,iron);
     box(x,y,-.24,w,d,.16,0xa57b55);
     box(x,y,-.097,w,d,.069,0x494248);
   }
   if(loft&&flight){
     // Three solid slabs leave the two north squares clear right down
     // through the floor. The alternate side of the flight is below z = 0.
     const left=3*step+.25,right=2*step+.25;
     slab(0,-(step+.25)/2,W+.5,H-step+.25);
     slab(-W/2-.25+left/2,H/2-step/2+.125,left,step+.25);
     slab(W/2+.25-right/2,H/2-step/2+.125,right,step+.25);
   }else slab(0,0,W+.5,H+.5);
   for(const c of grid.cells){
     if(well(c))continue;
     const p=xy(c),x=p.x,y=p.y;
     if(courtyard){
       for(let i=0;i<3;i++){
         const mid=step*(rand()*.32+.34);
         for(const [left,right] of [[0,mid],[mid,step]]){
           box(x+(left+right-step)/2,y+step*(i-1)/3,-.07,right-left-.013,step/3-.018,.082,pick(stone),0,.8+.26*rand());
         }
       }
     }else if(loft){
       for(let i=-2;i<=2;i++)box(x,y+i*step/5,-.07,step-.014,step/5-.012,.083,pick([0x79513b,0x855339,0x776046]));
       for(const dx of [-.436,.436])box(x+dx,y,.013,.069,.065,.015,brass);
     }else for(let i=-2;i<=2;i++)box(x+i*step/5,y,-.07,step/5-.012,step-.014,.083,pick([0x815237,0x704431,0x955536,0x81482b]));
     if(!v.links.some(l=>same(at(l.via),c))&&!(s.waiting?.floor===s.floor&&same(c,s.waiting.at)))block(c);
   }
   for(const x of [-1,1])for(const y of [-1,1]){
     const a=x*(W/2+.118),b=y*(H/2+.118);
     box(a,b,-.46,.33,.33,.81,0x4b5155);
     if(y>0)lamp(a,b,1.12);
     else {taper(a,b,.35,.18,.17,.083,brass);taper(a,b,.43,.122,.03,.13,iron)}
   }
   for(const x of [-1,1]){
     box(x*(W/2+.036),0,.019,.056,H,.025,brass);box(0,x*(H/2+.036),.019,W,.056,.025,brass);
   }
   for(const link of v.links){
     portal(link);
     targets.at(-1).label=link.label;
     targets.at(-1).locked=!!link.locked;
     if(s.battle)targets.at(-1).scenery=true;
   }
   if(v.item){
     const p=xy(at(v.item.at));
     if(lock&&v.item.id==='crank'){
       taper(p.x,p.y,.08,.438,.407,.092,brass);
       taper(p.x,p.y,.17,.4,.36,.066,iron);
       // Offset the shaft and the wooden grip in both plan and elevation,
       // so the bent arm reads clearly from the steep board camera.
       taper(p.x-.21,p.y-.113,.23,.136,.114,.41,copper);
       taper(p.x-.21,p.y-.113,.64,.136,.137,.083,0xffca47);
       box(p.x+.035,p.y+.04,.645,.63,.121,.099,0xffda5b,.56);
       taper(p.x+.275,p.y+.19,.646,.096,.096,.431,brass);
       taper(p.x+.275,p.y+.19,.738,.104,.128,.26,timber);
       taper(p.x+.275,p.y+.19,1.005,.131,.12,.077,0xffca47);
       targets.push({...p,id:'@take',height:1.12});
     }else{
       taper(p.x,p.y,.09,.29,.225,.095,brass);
       taper(p.x,p.y,.185,.21,.154,.245,0xffb645,6);taper(p.x,p.y,.43,.154,0,.17,0xffecb0,6);
       targets.push({...p,id:'@take',height:.58});
     }
   }
   if(v.item)targets.at(-1).label='Take '+v.item.name;
   if(lock)for(const sign of [-1,1]){
     bounds.push({x:sign*(W/2+.42),y:H/2+.51,z:wharf?4.27:3.18},
       {x:sign*(W/2+.34),y:-H/2-.34,z:0});
   }
   bounds.push({x:-W/2-.16,y:H/2+.16,z:1.38},{x:W/2+.16,y:H/2+.16,z:1.38},
     {x:-W/2-.16,y:-H/2-.16,z:0},{x:W/2+.16,y:-H/2-.16,z:0});
   // Bake the north-corner lamp falloff into the static room vertices
   // once. A sky fill on the quay and a cooler shadow in covered rooms
   // leave markers, actor colors and invisible geometry independent.
   function litMesh(){
     const values=new Float32Array(offset);
     for(let i=0;i<blocks.length;i++){
       const start=i*blockLength;
       values.set(blocks[i].subarray(0,offset-start),start);
     }
     blocks=null;
     for(let i=0;i<values.length;i+=7){
       const dx=Math.abs(values[i])-W/2-.118,dy=values[i+1]-H/2-.118,dz=values[i+2]-1.36;
       const glow=1/(1+.34*(dx*dx+dy*dy+dz*dz));
       const sky=courtyard?.98:.86;
       values[i+3]*=sky+.66*glow;
       values[i+4]*=sky+.025+.34*glow;
       values[i+5]*=sky+.086+.055*glow;
     }
     return values;
   }
   // The backdrop only appends vertices. Both read-only camera views
   // can share the same lit room and keep their own draw lengths.
   const roomLength=offset;
   backdrop();
   const tallMesh=litMesh(),lowMesh=tallMesh.subarray(0,roomLength);
   // Keep the entire stage resident while just the articulated shell moves.
   // The renderer replaces the small armor buffer independently of the room.
   const geometry=(_,cam)=>cam.c>.52?tallMesh:lowMesh;
   // A rune sentinel shares the basic armor class in encounter state.
   // Read the public floor profile only when an armor figure is present.
   let lastPose='',lastMesh=null;
   function armorMesh(figures){
     const u=figures.find(a=>a.cls==='armor'||a.cls==='rune-armor');
     if(!u)return null;
     const rune=u.cls==='rune-armor'||!!m?.profileAt?.(s.floor)?.missile;
     // Empty articulated plate. The shell moves in world space and participates
     // in the same depth pass as the walls and the rest of the party.
     const sig=[rune,u.x,u.y,u.yaw,u.phase,u.stride,u.crouch,u.hit].join(',');
     if(sig===lastPose)return lastMesh;
     vertices=[];
     const c=Math.cos(u.yaw),sn=Math.sin(u.yaw),steel=rune?0x345576:0x8494af;
     const glow=0x81ffed,gilt=0xf0bf5b,mail=rune?0x182643:iron;
     const crouch=u.crouch||0,hit=u.hit||0;
     const piece=(x,y,z,w,d,h,col)=>box(u.x+x*c-y*sn,u.y+x*sn+y*c,z,w,d,h,col,u.yaw,1+hit*.38);
     for(const sign of [-1,1]){
       const dx=sign*.144,dy=sign*Math.sin(u.phase||0)*.18;
       const lift=Math.max(0,-sign*Math.cos(u.phase||0))*.105*(u.stride||0);
       piece(dx,dy,.03+lift,.186,.302,.188,mail);piece(dx,dy*.72,.192+lift,.159,.185,.524-lift,steel);
       piece(sign*.316,-dy,.73,.151,.187,.434,steel);piece(sign*.315,-dy*.7,1.15,.22,.31,.16,mail);
       if(rune){
         // Stepped pauldrons follow their respective arms. A luminous
         // fork is visible on the upper plate even at the board's steep tilt.
         const x=.36*sign,y=-dy*.7;
         piece(x,y,1.087,.295,.364,.135,gilt);
         piece(x,y,1.175,.302,.374,.183,mail);
         piece(x,y,1.353,.304,.376,.052,gilt);
         piece(x,y,1.40,.259,.33,.04,0x234c69);
         piece(x,y-.03,1.437,.04,.18,.018,glow);
         piece(x,y+.038,1.437,.161,.04,.018,glow);
         for(const k of [-1,1])piece(x+k*.06,y+.079,1.437,.04,.101,.018,glow);
         piece(sign*.316,-dy,.797,.18,.216,.075,glow);
       }else piece(sign*.315,-dy*.7,1.21,.222,.32,.039,brass);
     }
     taper(u.x,u.y,.61,.315,.23,.221,mail);
     taper(u.x,u.y,.788,.239,.352,.435,steel);
     taper(u.x,u.y,1.223,.352,.126,.093,rune?gilt:brass);
     taper(u.x,u.y,1.316,.182,.205,.203,rune?mail:0x687691);
     piece(0,-.172,1.39,.23,.055,.065,mail);
     if(rune){
       // The open crown surrounds a faceted, cold blue lamp.
       piece(0,-.205,1.394,.233,.023,.046,glow);
       taper(u.x,u.y,1.502,.217,.252,.081,gilt);
       taper(u.x,u.y,1.58,.211,.188,.048,mail);
       taper(u.x,u.y,1.615,.097,.158,.122,0x23a7cf,6);
       taper(u.x,u.y,1.737,.158,0,.198,glow,6);
       for(let i=0;i<6;i++){
         const a=i*TAU/6;
         piece(.203*Math.cos(a),.203*Math.sin(a),1.555,.085,.085,i%3?.161:.239,gilt);
       }
       for(const sign of [-1,1]){
         piece(0,sign*.322,1.029,.09,.062,.205,glow);
         piece(0,sign*.334,1.128,.202,.049,.054,glow);
       }
     }else{
       for(const sign of [-1,1])piece(.054*sign,-.203,1.412,.055,.016,.019,0xffd988);
       taper(u.x,u.y,1.51,.213,.04,.139,steel);
       piece(0,0,1.615,.074,.25,.138,0xbc3729);
     }
     if(crouch)for(let i=0;i<vertices.length;i+=7){
       const bend=Math.max(0,vertices[i+2]-.23)*crouch;
       vertices[i]+=sn*.24*bend;vertices[i+1]-=c*.24*bend;vertices[i+2]-=.34*bend;
     }
     lastMesh=new Float32Array(vertices);
     vertices=null;
     lastPose=sig;
     return lastMesh;
   }
   function pickObject(cam,x,y){
     if(!activate)return false;
     for(const target of targets){
       if(target.scenery)continue;
       const base=cam.xy(target),top=cam.xy(target,target.height);
       const half=cam.scale*(target.id==='@take'?(lock?.41:.28):.5);
       let tread=false;
       if(target.footprint){
         const pts=target.footprint.map(p=>cam.xy(p));
         const edges=pts.map((p,i)=>{
           const q=pts[(i+1)%4];
           return (q.x-p.x)*(y-p.y)-(q.y-p.y)*(x-p.x);
         });
         // A submerged tread projects onto opaque floor. Only the cut in
         // the loft deck can accept that tap. Upstairs posts remain usable.
         tread=edges.every(n=>n>=0)||edges.every(n=>n<=0);
         if(!loft&&!tread)tread=target.treads.some(t=>{
           const p=cam.xy(t,t.z);
           return Math.hypot(x-p.x,y-p.y)<.39*cam.scale;
         });
       }
       if(!target.footprint&&flights.has(target.id)){
         const ground=cam.ground(x,y);
         const onDeck=Math.abs(ground.x)<=W/2+.25&&Math.abs(ground.y)<=H/2+.25;
         tread=flights.get(target.id).some(t=>{
           if(t.z<0&&onDeck)return false;
           const p=cam.xy(t,t.z);
           return Math.hypot(x-p.x,y-p.y)<.29*cam.scale;
         });
       }
       if(tread||x>=base.x-half&&x<=base.x+half&&y>=top.y-4&&y<=base.y+.3*cam.scale){
         cam.pivot={x:target.x,y:target.y};activate(target.id);return true;
       }
     }
     return false;
   }
   const border=[.026,.072,.115,.94];
   function drawCell(c,fill,edge,point,line,scale=45){
     if(c.block)return;
     // Keep the grid fine at high zoom and give pale edges a dark base
     // on both timber and stone. Project in world space so walls occlude it.
     const px=1/Math.max(18,scale);
     const width=c.selected?Math.max(.046,1.9*px):1.4*px;
     const ink=edge[3]<.87?[edge[0],edge[1],edge[2],.87]:edge;
     for(let i=0;i<4;i++){
       const a=c.corners[i],b=c.corners[(i+1)%4];
       point(c.x,c.y,.082,fill);point(a.x,a.y,.082,fill);point(b.x,b.y,.082,fill);
       line(a,b,width+1.45*px,border);
       line(a,b,width,ink);
     }
   }
   return {grid,xy,corners,bounds,targets,flights,geometry,armorMesh,drawCell,pick:pickObject,origin,activate,scenic:!grid.measurement&&!!v.furnishings};
 }
 return surface;
})();

const SquareUI=(()=>{
 'use strict';
 const {same,at,key}=SquareMap;
 const esc=t=>String(t).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
 const btn=(action,text,ico='',css='')=>'<button type="button" data-sq="'+esc(action)+'" class="'+css+'">'+
   (ico?icon(ico):'')+'<span>'+esc(text)+'</span></button>';
 let current;
 function unmount(){current?.destroy();current=null}
 return {unmount};
})();
