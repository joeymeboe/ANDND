// Render-only instructions. The cell grid, offers and movement are always
// read from the active rules snapshot, never inferred from visible faces.
const WorldGeometry=(()=>{
 'use strict';
 const timber='5c3429',oak='986342',gold='d39a51',straw='be904e',slate='414658',stone='847b76';
 const seed=(x,y)=>Math.abs(Math.imul(x+19,92837111)^Math.imul(y+7,689287499));
 function mesh(){
   const o={v:1,xyz:[],rgb:[],tri:[],lights:[],cuts:[],points:[]};
   const vertices=new Map(),palette=new Map(),planes=new Map();
   let cut=-1;
   function vertex(p){
     const xyz=p.map(n=>Math.round(n*10000)/10000),key=xyz.join();
     if(!vertices.has(key))vertices.set(key,o.xyz.push(xyz)-1);
     return vertices.get(key);
   }
   function face(color,...p){
     if(!palette.has(color))palette.set(color,o.rgb.push(color.match(/../g).map(h=>parseInt(h,16)))-1);
     const c=palette.get(color),ids=p.map(vertex);
     for(let j=2;j<ids.length;j++)o.tri.push([ids[0],ids[j-1],ids[j],c,cut]);
   }
   function plane(dir){
     if(!dir){cut=-1;return}
     const k=dir.join();
     if(!planes.has(k))planes.set(k,o.cuts.push(dir)-1);
     cut=planes.get(k);
   }
   function quad(x,y,z,w,d,c){
     face(c,[x-w/2,y-d/2,z],[x+w/2,y-d/2,z],[x+w/2,y+d/2,z],[x-w/2,y+d/2,z]);
   }
   function box(x,y,z,w,d,h,c,top=c){
     const ring=z=>[[x-w/2,y-d/2,z],[x+w/2,y-d/2,z],[x+w/2,y+d/2,z],[x-w/2,y+d/2,z]];
     const a=ring(z),b=ring(z+h);
     face(top,...b);
     for(let i=0;i<4;i++){const j=(i+1)%4;face(c,a[i],a[j],b[j],b[i])}
   }
   return {o,box,quad,face,plane,light:(x,y,z,r)=>o.lights.push([x,y,z,r,1])};
 }
 function gable(m,x,y,z,w,d,h,c,other){
   const a=x-w/2,b=x+w/2,f=y-d/2,r=y+d/2;
   const left=[a,y,z+h],right=[b,y,z+h];
   m.face(c,[a,f,z],[b,f,z],right,left);
   m.face(other,left,right,[b,r,z],[a,r,z]);
   m.face(c,[a,r,z],[a,f,z],left);m.face(c,[b,r,z],[b,f,z],right);
 }
 // Local facade axes are horizontal, outward and up. Use the same
 // transform for live picks and passive architecture on all four sides.
 function facade(m,[x,y,u,v]){
   const at=(t,z,q=0)=>[x+v*t+u*q,y-u*t+v*q,z];
   const slab=(t,z,w,h,d,c,q=0)=>m.box(...at(t,z,q),u?d:w,v?d:w,h,c);
   function panel(t,z,w,h,c,q=0){
     const a=t-w/2,b=t+w/2;
     m.face(c,at(a,z,q),at(b,z,q),at(b,z+h,q),at(a,z+h,q));
   }
   function arch(t,z,w,h,r,c,q){
     panel(t,z,w,h,c,q);
     m.face(c,at(t-w/2,z+h,q),at(t+w/2,z+h,q),at(t,z+h+r,q));
   }
   function brace(a,b,c,d,w,color,q){
     m.face(color,at(a,b,q),at(c,d,q),at(c,d+w,q),at(a,b+w,q));
   }
   return {at,slab,panel,arch,brace};
 }
 function frontDoor(m,p){
   const {at,arch,panel,slab}=facade(m,p.front);
   const church=p.role==='church',frame=church?'c9b796':'9b7053';
   // A reverse view through the cut roof should expose the doorstep,
   // not the opaque back of a facade painted on a solid foundation.
   m.plane(p.front.slice(2));
   arch(0,0,1.86,1.98,.85,frame,.055);
   arch(0,0,1.62,1.9,.76,'292432',.061);
   arch(0,0,1.38,1.81,.66,'79452e',.07);
   for(let i=-3;i<=3;i++)panel(i*.19,0,.025,2.39-Math.abs(i)*.18,'39242a',.074);
   m.plane();
   for(const s of [-1,1]){
     slab(s*.87,0,.17,2.03,.21,frame,.037);
     for(const h of [.39,1.57])panel(s*.47,h,.45,.085,'2d2730',.082);
     slab(s*.135,.91,.096,.135,.12,'efb65e',.115);
     slab(s*.87,1.88,.27,.16,.3,'dec29a',.071);
     slab(s*1.13,1.34,.23,.39,.23,'ffce6d',.17);
     for(const z of [1.29,1.73])slab(s*1.13,z,.32,.065,.32,'403439',.17);
     m.light(...at(s*1.13,1.59,.35),2.45);
   }
   if(p.entrance){
     const [x,y,u,v]=p.front,[a,b]=p.entrance;
     const gap=(a+.5-x)*u+(b+.5-y)*v-.5;
     if(gap>0)for(let i=0;i<3;i++)slab(0,-.1,2.28,.125+(2-i)*.023,gap/3-.012,'958777',(i+.5)*gap/3);
   }
 }
 // Merge identical scanlines, never the bounding box of a bent building.
 function wings(p){
   if(!p.mask)return [p];
   const cells=new Set(p.mask.map(String)),out=[],active=new Map();
   for(let y=p.y;y<p.y+p.h;y++)for(let x=p.x;x<p.x+p.w;){
     if(!cells.has([x,y].join())){x++;continue}
     const left=x;
     while(cells.has([x,y].join()))x++;
     const key=left+','+x,prev=active.get(key);
     if(prev&&prev.y+prev.h===y)prev.h++;
     else{const q={x:left,y,w:x-left,h:1};out.push(q);active.set(key,q)}
   }
   return out;
 }
 function roof(m,wing,z,rise,c,level,swap){
   const {x,y,w,h}=wing,cx=x+w/2,cy=y+h/2;
   const half=(swap?h:w)/2+.11,span=(swap?w:h)/2+.16;
   const at=(u,v,d)=>swap?[cx+v,cy+u,d]:[cx+u,cy+v,d];
   for(const side of [-1,1]){
     const a=side*half;
     m.face('917866',at(a,-span,z),at(a,span,z),at(a,0,z+rise));
     const pitch=(u,v,lift=0)=>at(u,side*v*span,z+(1-v)*rise+lift);
     m.face(c,pitch(-half,1),pitch(half,1),pitch(half,0),pitch(-half,0));
     if(level===2)continue;
     const rows=Math.ceil(span*2.3);
     for(let i=1;i<=rows;i++){
       const v=i/rows;
       m.face('282637',pitch(-half,v,.018),pitch(half,v,.018),pitch(half,v-.032/rows*3,.018),pitch(-half,v-.032/rows*3,.018));
       if(!level)for(let t=-half+(i%2?.55:.21);t<half-.38;t+=.73){
         const n=seed(Math.round((t+cx)*10),i+cy);
         if(n%4===1)m.face('706274',pitch(t,v-.09/rows,.013),pitch(t+.38,v-.09/rows,.013),
           pitch(t+.38,v-.99/rows,.013),pitch(t,v-.99/rows,.013));
       }
     }
     for(const e of [-1,1]){
       const u=e*half;
       m.face('a57956',pitch(u,0,.07),pitch(u-e*.12,0,.07),pitch(u-e*.12,1,.07),pitch(u,1,.07));
     }
   }
   if(level<2)m.box(cx,cy,z+rise-.055,swap?.18:half*2,swap?half*2:.18,.17,'372e38','9c785c');
 }
 const styles={
   church:[4.65,'a09888','4d556c'],house:[2.9,'ceae84','81483a'],
   mercantile:[3.68,'c5a676','6a4450'],tavern:[4.74,'e2bb8d','963e38'],
   mansion:[5.22,'c8b9a7','535979'],'death house':[5.68,'bcb1a0','4a4562']
 };
 function highGable(m,s,z,rise,swap,church,trim){
   const {x,y,w,h}=s,length=swap?w:h;
   if(length<3)return;
   for(const side of [-1,1]){
     const base=swap?[x+w/2,y+h/2+side*(h/2+.11),0,side]:[x+w/2+side*(w/2+.11),y+h/2,side,0];
     const {at,panel,brace}=facade(m,base);
     for(const u of [-1,1])brace(0,z+rise-.135,u*length*.5,z-.01,.125,trim,.032);
     if(church){
       const r=Math.min(.86,rise*.28),mid=z+rise*.39;
       const p=(a,q,d)=>at(Math.cos(a)*q,mid+Math.sin(a)*q,d);
       for(let i=0;i<12;i++){
         const a=i*Math.PI/6,b=a+Math.PI/6;
         m.face('39323a',at(0,mid,.036),p(a,r,.036),p(b,r,.036));
         m.face(['f6ab42','fcde75','b45a42'][i%3],p(a+.07,r*.81,.045),p(b-.07,r*.81,.045),p((a+b)/2,r*.21,.045));
         m.face('baa580',p(a,r,.045),p(b,r,.045),p(b,r*1.13,.045),p(a,r*1.13,.045));
       }
       m.light(...at(0,mid,.3),2.5);
     }else{
       for(let i=-2;i<=2;i++)panel(length*i/6,z,.13,rise*(1-Math.abs(i)/3)-.05,trim,.04);
       for(const sign of [-1,1])brace(0,z+.07,sign*length*.25,z+rise*.45,.13,trim,.045);
     }
   }
 }
 function canopy(m,p){
   const {at,slab,panel}=facade(m,p.front),store=p.role==='mercantile';
   for(let i=-4;i<=4;i++){
     const a=i*.385-.1925,b=a+.385,c=i%2?'dfb578':store?'366465':'934133';
     m.face(c,at(a,3.06,.042),at(b,3.06,.042),at(b,2.68,.88),at(a,2.68,.88));
     m.face(c,at(a,2.68,.88),at(b,2.68,.88),at((a+b)*.5,2.45,.88));
   }
   for(const t of [-1.64,1.64])slab(t,2.58,.092,.09,.86,'413032',.44);
   if(store)return;
   // A weathered, slashed wine sign beside the inn.
   slab(-2.4,2.78,1.02,.093,.1,'342837',.24);
   for(const t of [-2.74,-2.06])slab(t,2.37,.05,.46,.045,'453c39',.24);
   slab(-2.4,1.3,1.24,1.14,.14,'a87742',.24);
   panel(-2.4,1.39,1.08,.97,'522932',.32);
   m.face(gold,at(-2.72,2.16,.33),at(-2.08,2.16,.33),at(-2.4,1.73,.33));
   panel(-2.4,1.58,.065,.25,gold,.33);panel(-2.4,1.55,.4,.06,gold,.33);
   m.face('271e2a',at(-2.86,1.46,.345),at(-2,2.27,.345),at(-2.26,2.17,.345));
 }
 function building(m,p,level){
   const {role,front}=p,church=role==='church',tall=role==='mansion'||role==='death house';
   const [z,wall,tiles]=styles[role]||styles.house,near=!level;
   const sections=wings(p),outline=p.mask&&new Set(p.mask.map(String));
   m.o.streetShell=sections.map(({x,y,w,h})=>({x,y,w,h,top:z+Math.min(2.8,Math.min(w,h)*.55)}));
   const trim=church?'6c625d':'4b3030';
   for(const s of sections){
     const {x,y,w,h}=s,cx=x+w/2,cy=y+h/2;
     const primary=!p.mask||w*h===Math.max(...sections.map(o=>o.w*o.h));
     const high=primary||church?z:Math.min(z,3.46);
     const swap=church&&!primary||h>w;
     const rise=Math.min(2.8,(swap?w:h)*.55);
     m.quad(cx,cy,.014,w,h,'524c4d');
     m.box(cx,cy,-.11,w,h,high+.11,wall);
     roof(m,s,high,rise,tiles,level,swap);
     if(level===2)continue;
     highGable(m,s,high,rise,swap,church,trim);
     m.box(cx,cy,-.12,w+.08,h+.08,.61,'605653','958573');
     m.box(cx,cy,high-.19,w+.14,h+.14,.21,trim);
     if(high>=4)m.box(cx,cy,2.36,w+.075,h+.075,.16,trim);
     if(primary&&!church){
       const mx=cx+(swap?.46:w*.28),my=cy+(swap?h*.27:.39);
       m.box(mx,my,high,.63,.66,rise+.94,'81594c');
       m.box(mx,my,high+rise+.89,.85,.86,.23,'ab8267','433634');
     }
     for(const [u,v] of cardinal){
       const len=u?h:w;
       const base=[cx+u*w/2,cy+v*h/2,u,v];
       const {at,panel,slab,arch,brace}=facade(m,base);
       if(near){
         const amount=Math.floor(len*high*.7);
         for(let i=0;i<amount;i++){
           const n=seed(i+Math.round(cx),cy*2+v*12+u),t=((n%97)/97-.5)*(len-.48);
           const h=.59+((n>>8)%43)/43*(high-.94);
           panel(t,h,.19+n%7*.042,.095,church?(i%2?'827869':'b5a791'):(i%2?'bc9775':'b28e6c'),.012);
         }
       }
       const bays=Math.max(1,Math.round(len/1.9)),step=len/bays;
       for(let i=0;i<bays;i++){
         const t=-len/2+step*(i+.5),[X,Y]=at(t,0,.35);
         if(outline?.has([Math.floor(X),Math.floor(Y)].join()))continue;
         const doorway=front&&front[2]===u&&front[3]===v&&Math.abs((front[0]-base[0])*u+(front[1]-base[1])*v)<.1&&
           Math.abs((front[0]-base[0])*v-(front[1]-base[1])*u-t)<1.54;
         if(!doorway&&near){
           slab(t-step/2,.33,church?.26:.13,high-.34,church?.3:.12,trim);
           if(!church){
             if(high>4)for(const d of [-1,1])brace(t+d*.43,high-.49,t+d*step/2,high-1.04,.125,trim,.022);
             brace(t-.48,.53,t-step/2,1.16,.125,trim,.018);
             brace(t+.48,.53,t+step/2,1.16,.125,trim,.018);
           }
         }
         for(const floor of high>=4&&!church?[0,1]:[0]){
           if(doorway&&!floor)continue;
           const low=.88+floor*2.24,lh=church?1.89:.9,r=church?.64:.235;
           const color=seed(Math.floor(X),Math.floor(Y)+floor)%4?'ffb54d':'49475b';
           arch(t,low,.9,lh,r,trim,.027);
           arch(t,low+.115,.67,lh-.2,r*.76,color,.033);
           if(!near)continue;
           panel(t,low,.068,lh+r,trim,.038);
           panel(t,low+lh*.67,.74,.078,trim,.041);
           slab(t,low-.086,1.07,.13,.24,church?'d1c5a9':'795037',.06);
           if(!church)for(const d of [-1,1]){
             const q=t+d*.6;
             panel(q,low,.23,lh,'7d4940',.038);
             for(const zz of [.1,.74])panel(q,low+zz,.23,.058,trim,.048);
           }
           if(color==='ffb54d'&&m.o.lights.length<22)m.light(...at(t,low+lh*.55,.33),1.66);
         }
       }
     }
   }
   if(front&&!p.entrance&&level<2){
     frontDoor(m,p);
     if(role==='mercantile'||role==='tavern')canopy(m,p);
   }
   if(church||tall){
     const side=church?2.46:1.67,peak=z+(church?4.4:2.57);
     const towers=church?[[front?.[0]??p.x+p.w/2,p.y+p.h-1.65]]:[[p.x+1,p.y+1],[p.x+p.w-1,p.y+1]];
     for(const [x,y] of towers){
       m.box(x,y,z-.7,side,side,peak-z+.7,wall);
       m.box(x,y,peak-.24,side+.18,side+.18,.3,trim);
       spire(m,x,y,peak,side*.84,church?3.32:2.21,4,tiles,'6b6a80',Math.PI/4);
       if(church){
         m.box(x,y,peak+3.19,.105,.105,1.16,gold);m.box(x,y,peak+3.9,.77,.1,.11,gold);
       }
       if(level<2)for(const [u,v] of cardinal){
         const {arch,panel}=facade(m,[x+side*u/2,y+side*v/2,u,v]);
         for(const t of [-.32,.32]){
           arch(t,peak-1.68,.46,.88,.29,'262438',.022);
           if(near)panel(t,peak-1.66,.062,.81,'ab8b68',.027);
         }
       }
     }
   }
 }
 // Small lathed figures for witnessed residents. Keep the body and the
 // point of interaction on the same reserved seat or counter footprint.
 function resident(m,[x,y,turn,seat],keeper=false,seated=false){
   const [a,b]=[[1,0],[0,1],[-1,0],[0,-1]][turn];
   const at=(t,q,z)=>[x+a*t-b*q,y+b*t+a*q,z];
   const shop=seat==='counter',doll=seat==='armchair',gown=doll||seat==='sofa';
   const leather='603931',cloth=shop?'2d5c59':keeper?'7e3730':doll?'695382':gown?'347678':'325f7e';
   const hair=shop?'bbb4a5':keeper?'493334':doll?'3e3035':gown?'aa492e':'d8ab64',skin='eda87a';
   function form(t,q,color,...rings){
     let prev;
     for(const [z,w,d=w,s=0,f=0] of rings){
       const points=Array.from({length:8},(_,i)=>{
         const angle=(i+.5)*Math.PI/4;
         return at(t+s+Math.cos(angle)*w,q+f+Math.sin(angle)*d,z);
       });
       if(prev)for(let i=0;i<8;i++)m.face(color,prev[i],prev[(i+1)%8],points[(i+1)%8],points[i]);
       prev=points;
     }
     m.face(color,...prev);
   }
   const z=seated?-.19:0;
   for(const s of [-1,1]){
     const t=s*.112,f=seated?.17:0;
     form(t,f,'482d2a',[.01,.091,.111,0,.033],[.12,.078,.086],[.32,.077,.063]);
     form(t,f,'524150',[.29,.079],[.38,.095,.097],[.63+z,.092,.099,0,-f]);
   }
   if(gown)form(0,.131,cloth,[.045,.269,.152],[.368,.252,.151],[.6,.157,.148,0,-.128]);
   form(0,0,cloth,[.55+z,.224,.14],[.735+z,.168,.124],[1.03+z,.241,.15],[1.09+z,.174,.112]);
   form(0,0,leather,[.683+z,.197,.148],[.762+z,.191,.145]);
   for(const s of [-1,1]){
     form(s*.212,0,keeper?'f3d3a4':cloth,[.77+z,.068,.082,.053*s,.04],[.989+z,.092,.11,.03*s],[1.053+z,.082,.09]);
     form(s*.26,.045,keeper?skin:leather,[.746+z,.069],[.851+z,.063,.061,-.072*s,.131]);
     form(s*.184,.176,skin,[.79+z,.051],[.838+z,.063],[.902+z,.048]);
   }
   form(0,0,keeper?'efcb93':'a23232',[1.022+z,.19,.172],[1.106+z,.199,.166],[1.15+z,.105]);
   form(0,.017,skin,[1.124+z,.082],[1.205+z,.146,.131],[1.356+z,.146,.13],[1.412+z,.101]);
   for(const t of [-.065,.065])form(t,.139,'382c2f',[1.25+z,.024],[1.277+z,.024]);
   form(0,-.048,hair,[1.149+z,.145,.097],[1.336+z,.174,.154],[1.421+z,.161,.161,0,.03],[1.48+z,.073,.074]);
   if(gown)form(0,-.094,hair,[.655,.169,.071],[1.018,.191,.085],[1.17,.175,.094]);
   if(doll){
     form(0,.218,'d87871',[.461,.131,.077],[.657,.07,.064]);
     form(.019,.226,'ffdab1',[.65,.05],[.733,.103],[.812,.056]);
     for(const s of [-1,1])form(.019+.038*s,.306,'373042',[.734,.019],[.754,.019]);
   }
   if(keeper){
     form(0,.115,hair,[1.055,.036],[1.175,.133,.087],[1.22,.141,.052]);
     if(!shop)form(0,0,'9d4333',[1.365,.184,.16],[1.441,.193,.17],[1.519,.104,.097,.06]);
   }else form(0,-.135,cloth,[.58+z,.241,.083,0,-.043],[1.033+z,.22,.064]);
 }
 function furnishing(m,p,assets,level){
   const {kind:k,w,d=p.h,h}=p,near=level===0,full=level<2,a=assets[k];
   let x=p.x+w/2,y=p.y+h/2;
   if(p.pieces){
     for(const [id,X,Y,z,scale,r] of p.pieces){
       const model=assets[id],[u,v]=[[1,0],[0,1],[-1,0],[0,-1]][r];
       for(const f of near?model.near:model.far){
         const at=i=>[X+scale*(u*f[i]-v*f[i+1]),Y+scale*(u*f[i+1]+v*f[i]),z+scale*f[i+2]];
         m.face(f[9],at(0),at(3),at(6));
       }
     }
     for(const plank of p.joinery)m.box(...plank);
     if(p.keeper)resident(m,p.keeper,true);
   }else if(a){
     const swap=(w>h)!==(a.size[0]>a.size[1])&&w!==h;
     const [u,v]=swap?a.size.slice().reverse():a.size;
     const scale=Math.min(.1,w*.96/u,h*.96/v);
     if(!p.solid)y+=.5-v*scale/2-.02;
     for(const f of near?a.near:a.far){
       const at=i=>[x+scale*(swap?-f[i+1]:f[i]),y+scale*(swap?f[i]:f[i+1]),f[i+2]*scale];
       m.face(f[9],at(0),at(3),at(6));
     }
   }else if(k==='building'){
     building(m,p,level);
   }else if(k==='tent'){
     m.box(x,y,-.08,w*.96,d*.95,.52,'7d4936');
     gable(m,x,y,.44,w,d,1.15,'af5542','773f3a');
     if(full)for(const e of [-1,1])m.box(x+w*.47*e,y,0,.09,.09,1.75,timber);
   }else if(k==='wagon'){
     m.box(x,y,.35,w*.85,d*.85,.64,timber,oak);
     gable(m,x,y,.96,w*.9,d*.84,.49,'c6ac88','b69a78');
     if(full)for(const s of [-1,1])for(const t of [-1,1])m.box(x+w*.32*s,y+d*.44*t,.05,.59,.11,.57,'382934');
   }else if(k==='grave'){
     m.box(x,y,-.02,.68,.68,.12,slate,stone);m.box(x,y,.1,.45,.17,.64,stone);
     if(near)m.box(x,y,.72,.36,.16,.09,'9c938a');
   }else if(k==='fire'){
     m.box(x,y,-.05,.9,.78,.17,stone,'622e25');
     for(const i of [-1,0,1])m.box(x+i*.2,y,.12,.21,.28,i?.35:.61,'ff832e','ffd765');
     if(full)m.light(x,y,.96,4.5);
   }else if(k==='post'){
     const c=p.corner||'NW';
     x+=c.includes('E')?.41:-.41;y+=c.includes('S')?.41:-.41;
     m.box(x,y,0,.17,.17,1.47,timber,oak);
   }else if(k==='wood'){
     m.box(x,y,.001,.6,.07,.035,oak);
     if(near)m.box(x+.13,y,.036,.09,.42,.025,timber);
   }
 }
 function terrain(m,cell,level){
   const {x:i,y:j,walls,doors,stairs}=cell,x=i+.5,y=j+.5,n=seed(i,j);
   const near=level===0,full=level<2;
   m.box(x,y,-.22,1,1,.21,'4b342c','73513b');
   if(full)for(let k=0;k<4;k++)m.quad(x,j+(k+.5)/4,0,.994,.241,['865945','8e6349','795240','825842'][(n+k)%4]);
   for(const [u,v] of walls){
     const xx=x+u*.46,yy=y+v*.46;
     const rail=(z,r,h,c)=>m.box(xx,yy,z,u?r:1,v?r:1,h,c);
     rail(-.04,.11,.27,timber);
     m.plane([-u,-v]);rail(.23,.1,1.11,'79513d');rail(1.34,.15,.09,timber);
     if(near){
       rail(.36,.14,.047,oak);
       for(const s of [-1,1])m.box(xx+v*s*.44,yy+u*s*.44,.2,.137,.137,1.16,timber);
       if(n%8===1){
         m.box(xx-u*.13,yy-v*.13,.84,.13,.13,.24,'ffb75e');
         m.light(xx-u*.22,yy-v*.22,1.02,3.5);
       }
     }
     m.plane();
   }
   for(const [u,v] of doors){
     const xx=x+u*.475,yy=y+v*.475;
     m.box(xx,yy,0,u?.13:.94,v?.13:.94,.035,gold);
     for(const a of [-1,1])m.box(xx+v*a*.44,yy+u*a*.44,0,.12,.12,1.45,timber);
     m.plane([-u,-v]);m.box(xx,yy,1.37,u?.14:1,v?.14:1,.15,oak);m.plane();
   }
   if(stairs)for(let i=0;i<5;i++)m.box(x,y-.4+i*.2,0,.91,.195,(i+1)*.09,'674738',oak);
 }
 // Coordinates refer to the existing walking grid. Extra terrain is
 // scenery only. Corners share the same height across section and LOD seams.
 const cardinal=[[0,1],[0,-1],[1,0],[-1,0]];
 // Keep the diagonal used by face() and by the survey. A bilinear sample
 // would put a foot above or below the displayed triangle on a saddle.
 function surface(tile,u,v){
   const [a,b,c,d]=tile.corners;
   return u>=v?a+(b-a)*u+(c-b)*v:a+(d-a)*v+(c-d)*u;
 }
 function elevation(tiles,x,y){
   const i=Math.floor(x),j=Math.floor(y),tile=tiles?.[i+','+j];
   return tile?surface(tile,x-i,y-j):0;
 }
 function river(m,t,n,level,tiles){
   const {x,y,waterZ:z}=t;
   const wet=(u,v)=>tiles[[x+u,y+v]]?.waterZ!=null;
   const edge=!wet(1,0)||!wet(-1,0);
   m.quad(x+.5,y+.5,z,1,1,'346b7b');
   // Feather shore reflections into the flow with broken, tapered streaks
   // instead of a contrasting rectangular patch at each shoreline cell.
   if(edge&&level<2){
     const side=wet(1,0)?1:-1;
     const X=side>0?x:x+1;
     for(let i=0;i<3;i++){
       const a=X+side*(.045+.12*i),b=y+.08*(i+1),h=z+.002;
       m.face(i?'407980':'4b8586',[a,b,h],[a+.07*side,b+.26,h],
         [a+.03*side,b+.64,h],[a-.032*side,b+.18,h]);
     }
   }
   // Long broken highlights follow the channel. Short pale curls gather
   // beside the rocks. Keep the water continuous under the entire deck.
   if(level<2)for(let i=0;i<(edge?5:3);i++){
     const k=seed(x*7+i,y),a=x+.08+(k%83)*.01,b=y+(k%31)*.018;
     const l=.16+(k%17)*.023,r=edge?.033:.021,h=z+.005+i*.001;
     m.face(edge&&i%2?'b3d3c5':i%2?'75a9ae':'518997',[a,b,h],[a+r,b+l*.35,h],
       [a-.03,b+l,h],[a-r,b+l*.31,h]);
   }
 }
 function span(m,t,n,level,tiles,thickness){
   const {x,y,z,waterZ}=t,cx=x+.5,cy=y+.5;
   m.box(cx,cy,z-thickness,1,1,thickness,'513632',level===2?'aa7954':'4e3732');
   const deck=(u,v)=>tiles[[x+u,y+v]]?.material==='deck';
   // Plank runs line up across the entire width. Silhouette, abutments
   // and all load-bearing members survive the far detail tier.
   if(level<2)for(let i=0;i<5;i++){
     const a=x+.1+.2*i,k=seed(5*x+i,0);
     m.quad(a,cy,z+.001,.189,1,['b58a62','a46f4a','b68055','c89465'][k%4]);
     if(!level)m.quad(a+.045,cy,z+.002,.012,.32+(n%6)*.09,'886143');
   }
   for(const s of [-1,1]){
     if(!deck(s,0))m.box(cx+.37*s,cy,waterZ-.08,.26,1,z-waterZ+.08-thickness,'675e58','998a77');
     if(deck(0,s))continue;
     const b=cy+s*.46;
     m.box(cx,b,z-thickness,1,.16,thickness-.02,'49302a');
     for(const h of [.23,.52])m.box(cx,b,z+h,1,.08,.075,'72412c','ca955e');
     const post=a=>{
       m.box(a,b,waterZ-.1,.15,.15,z-waterZ+.78,'603a2a','c99358');
       if(level<2){
         m.box(a,b,z+.59,.17,.17,.05,'373840');
         m.box(a,b,z+.68,.18,.18,.047,'976139','dcb47a');
       }
     };
     post(x+.06);
     if(!deck(1,0))post(x+.94);
     if(level<2){
       const h=z+.11,l=z+.48;
       for(const side of [-1,1]){
         const Y=b+.025*side;
         m.face('8c583a',[x,Y,h],[x+1,Y,l],[x+1,Y,l+.066],[x,Y,h+.066]);
       }
       if(!level)for(let i=0;i<5;i++)m.quad(x+.1+i*.2,cy+s*.32,z+.004,.034,.033,'433436');
     }
   }
 }
 function landscape(m,t,tiles,level,land){
   const {x,y,z,corners:[a,b,c,d],material:k}=t,n=seed(x,y),cx=x+.5,cy=y+.5;
   if(k==='water'||k==='deck'){
     river(m,t,n,level,tiles);
     if(k==='deck')span(m,t,n,level,tiles,land.crossing.thickness);
     return;
   }
   const road=k==='road',bank=k==='bank',canopy=t.tree;
   const moss=Math.sin(x*.65+y*.27)+Math.cos(y*.72-x*.14);
   const colors=road?['997755','a18361','987354','ab8969']:
     bank?['756951','68604e','82765e','74715a']:
     canopy?['35493c','374b38','414e3d','364939']:
     k==='woods'?['485d44','455d43','50664a','4b6149']:
     moss>.2?['697649','727947','657946','72804e']:['586d43','556944','546641','566a46'];
   const p=(u,v,h=0)=>[x+u,y+v,surface(t,u,v)+h];
   m.face(colors[n%4],[x,y,a],[x+1,y,b],[x+1,y+1,c],[x,y+1,d]);
   if(canopy)tree(m,cx,cy,z,n,level);
   if(bank){
     for(const [u,v] of cardinal)if(tiles[[x+u,y+v]]?.material==='water'){
       const rim=s=>p(.5+u*.5+v*s,.5+v*.5+u*s);
       const A=rim(-.5),B=rim(.5),water=tiles[[x+u,y+v]].waterZ;
       m.face('514c43',A,B,[B[0],B[1],water],[A[0],A[1],water]);
       if(level===2)continue;
       for(let i=0;i<3;i++){
         const r=.16+seed(x+i,y)%17*.011;
         const [X,Y,Z]=p(.5+u*.4+v*(i-1)*.33,.5+v*.4+u*(i-1)*.33,-.055);
         rock(m,X,Y,Z,r,i%2?'696463':'5b5960',i%2?'a49883':'878784');
       }
     }
   }
   if(level===2)return;
   if(road){
     for(let i=0;i<(level?2:6);i++){
       const q=seed(x*7+i,y),u=.12+q%73*.01,v=.13+(q>>9)%71*.01,r=.038+q%11*.006;
       m.face(i%2?'c0996d':'88674b',p(u-r,v,.004),p(u,v-r*.58,.004),p(u+r,v,.004),p(u,v+r*.43,.004));
     }
   }else if(!canopy){
     if(n%4!==0)tuft(m,...p(.15+n%7*.1,.13+(n>>8)%8*.1),n);
     if(!level)for(let i=0;i<4;i++){
       const q=seed(x*5+i,y),u=.12+q%72*.01,v=.12+(q>>8)%75*.01;
       m.face(i===1?'b99748':i===2?'929047':'73814a',p(u-.075,v,.006),p(u+.04,v-.05,.006),p(u+.03,v+.06,.006));
     }
   }
 }
 function countryside(area,walk,blocked){
   const {land={}}=area,wet=new Set((land.water||[]).map(String)),bridge=new Set((land.bridges||[]).map(String));
   const protectedCells=new Set([...walk,...blocked]),flat=new Set(),close=new Map(),yard=new Map();
   for(const o of area.objects.filter(o=>o.front)){
     const [x,y,u,v]=o.front;
     for(const side of [-1,1])for(let i=2;i<=4;i++){
       const a=Math.floor(x+v*i*side+u*1.3),b=Math.floor(y-u*i*side+v*1.3),key=[a,b].join();
       if(!protectedCells.has(key)&&!wet.has(key))yard.set(key,[u,v]);
     }
   }
   for(const k of protectedCells){
     const [x,y]=k.split(',').map(Number);
     for(let u=0;u<=1;u++)for(let v=0;v<=1;v++)flat.add([x+u,y+v].join());
     for(let u=-2;u<=2;u++)for(let v=-2;v<=2;v++){
       const key=[x+u,y+v].join(),r=Math.max(Math.abs(u),Math.abs(v));
       if(r<(close.get(key)??3))close.set(key,r);
     }
   }
   const heights=new Map(),tiles=land.tiles&&{...land.tiles};
   // Continue the water and its bank profile outside the survey as
   // scenery only. Never insert the margin into area.cells or land.tiles.
   if(land.river&&tiles){
     const reaches=land.river.reaches;
     for(const [y,step] of [[reaches[0][0],-1],[reaches.at(-1)[0],1]]){
       const row=Object.values(land.tiles).filter(t=>t.y===y);
       for(const t of row)if(t.material==='water'||t.material==='bank'){
         const [a,b,c,d]=t.corners,edge=step<0?[a,b,b,a]:[d,c,c,d];
         for(let j=y+step;j>=land.bounds[1]-24&&j<land.bounds[3]+24;j+=step)
           tiles[[t.x,j]]={...t,y:j,corners:edge,z:(edge[0]+edge[2])/2};
       }
     }
   }
   // Anchor adjoining scenic terrain to the measured outer edge. Never
   // displace the corners of a sampled cell when simplifying the scenery.
   if(tiles)for(const {x,y,corners:[a,b,c,d]} of Object.values(tiles)){
     if(tiles[[x,y]].material==='water')continue;
     heights.set([x,y].join(),a);heights.set([x+1,y].join(),b);
     heights.set([x+1,y+1].join(),c);heights.set([x,y+1].join(),d);
   }
   const fixed=tiles&&new Set(heights.keys());
   const lamps=new Set();
   for(const [key,d] of close){
     if(d!==1||yard.has(key)||wet.has(key))continue;
     const [x,y]=key.split(',').map(Number);
     if(seed(x,y)%9!==1||!cardinal.some(([u,v])=>walk.has([x+u,y+v].join())))continue;
     let clear=true;
     for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++)if(lamps.has([x+i,y+j].join()))clear=false;
     if(clear)lamps.add(key);
   }
   function corner(x,y){
     const z=height(x,y);
     return fixed?.has([x,y].join())||z===-.045||z===-.27?[x,y,z]:[x+.19*Math.sin(y*17+x),y+.18*Math.cos(x*14+y),z];
   }
   function height(x,y){
     const key=[x,y].join();
     if(!heights.has(key)){
       const shore=[[x,y],[x-1,y],[x,y-1],[x-1,y-1]].some(p=>wet.has(p.join())&&!walk.has(p.join()));
       const n=(seed(x,y)%127)/127;
       const ridge=(.55+.27*Math.sin(x*.33+y*.14)+.18*Math.cos(y*.57-x*.1))*n*.44+
         .56*Math.pow(.5+.5*Math.cos(x*.42-y*.24),2);
       heights.set(key,flat.has(key)?-.045:shore?-.27:-.08+ridge*(land.relief??.88));
     }
     return heights.get(key);
   }
   const [x0,y0,x1,y1]=land.bounds||[Math.min(...area.cells.map(c=>c[0])),Math.min(...area.cells.map(c=>c[1])),
     Math.max(...area.cells.map(c=>c[0]))+1,Math.max(...area.cells.map(c=>c[1]))+1];
   const out=[];
   for(const lot of land.lots||[]){
     const {x,y,w,h,z}=lot;
     out.push({kind:'building',min:[x-.5,y-.5,z-.2],max:[x+w+.5,y+h+.5,z+7],
       build(level){
         const m=mesh();
         building(m,{...lot,role:'house'},level);
         if(z)for(const p of m.o.xyz)p[2]+=z;
         return m.o;
       }});
   }
   // Stream only intersecting sections, including a landscape margin at
   // surveyed edges. No extra terrain squares enter the gameplay grid.
   const start=n=>tiles?Math.floor(n/6)*6-18:n-18;
   for(let i=start(x0);i<x1+18;i+=6)for(let j=start(y0);j<y1+18;j+=6){
     out.push({min:[i,j,tiles?-2:-.35],max:[i+6,j+6,tiles?8:6.4],kind:'countryside',
       build(level){
         const m=mesh();
         for(let y=j;y<j+6;y++)for(let x=i;x<i+6;x++){
           const k=[x,y].join(),n=seed(x,y),cx=x+.5,cy=y+.5;
           if(tiles?.[k]){landscape(m,tiles[k],tiles,level,land);continue}
           if(walk.has(k)){road(m,x,y,n,level,bridge.has(k)&&wet.has(k),walk);continue}
           const a=height(x,y),b=height(x+1,y),c=height(x+1,y+1),d=height(x,y+1);
           if(wet.has(k)){
             m.face('407582',[x,y,a],[x+1,y,b],[x+1,y+1,c],[x,y+1,d]);
             if(!level)m.quad(cx,cy,(a+b+c+d)/4+.013,.62,.035,'8cbdc3');
             continue;
           }
           const r=close.get(k)??3,z=(a+c)/2;
           const tint=r===1?['6b5945','6e5945','735e48','6a5843']:
             Math.sin(x*.63+y*.22)+Math.cos(y*.48)>.34?['535e41','596245','525d41','535e42']:
             ['425643','445842','425646','485b49'];
           const color=tint[n%4];
           m.face(color,corner(x,y),corner(x+1,y),corner(x+1,y+1),corner(x,y+1));
           if(!r)continue;
           const beside=cardinal.find(([u,v])=>walk.has([x+u,y+v].join()));
           if(yard.has(k)){
             const [u,v]=yard.get(k),X=cx+u*.25,Y=cy+v*.25;
             m.box(X,Y,z-.22,.17,.17,1.11,'50403a','998065');
             for(const h of [.23,.65])m.box(X,Y,z+h,u?.09:1,v?.09:1,.105,'80634e');
             if(!level)for(const t of [-.38,-.22,.22,.38]){
               m.box(X+t*v,Y+t*u,z-.09,.075,.075,.88,'493d3d');
               spire(m,X+t*v,Y+t*u,z+.79,.071,.19,4,'9d825a','ac9165');
             }
           }else if(beside){
             const [u,v]=beside;
             if(lamps.has(k))lamp(m,cx,cy,z,level);
             else if(n%5!==2&&level<2){
               const X=cx+u*.29,Y=cy+v*.29;
               m.box(X,Y,-.1,u?.23:.94,v?.23:.94,.2,'574b41',n%2?'a0967f':'897963');
             }
           }else if(r>=2&&n%13<2){
             tree(m,cx+.19*Math.cos(n),cy+.17*Math.sin(n),z,n,level);
           }else if(level<2&&n%5===0){
             rock(m,cx,cy,z,.22+n%4*.055,'77796d','97947d');
           }
           if(!level&&n%3!==1)tuft(m,cx,cy,z,n);
         }
         return m.o;
       }
     });
   }
   return out;
 }
 function rock(m,x,y,z,r,c,top){
   const rim=[[x-r,y,z],[x,y-r*.7,z-.05],[x+r,y,z],[x+r*.55,y+r*.55,z],[x-r*.7,y+r*.66,z]];
   const cap=rim.map(([a,b])=>[x+(a-x)*.68,y+(b-y)*.7,z+r*.61+(a-x)*.14]);
   for(let i=0;i<5;i++){const j=(i+1)%5;m.face(c,rim[i],rim[j],cap[j],cap[i])}
   m.face(top,...cap);
 }
 function tuft(m,x,y,z,n){
   for(let i=0;i<5;i++){
     const a=i*2.4+n%6,u=Math.cos(a),v=Math.sin(a),h=.14+(n+i*7)%12*.022;
     const X=x+u*.14,Y=y+v*.14;
     m.face(['91a05d','7f8346','a5864b','767340','949444'][i],[X-.07,Y,z-.08],[X+.06,Y+.035,z-.08],[X+u*.16,Y+v*.16,z+h]);
   }
 }
 function spire(m,x,y,z,r,h,count,c,light,phase=0){
   const ring=Array.from({length:count},(_,i)=>{
     const a=i*2*Math.PI/count+phase;
     return [x+r*Math.cos(a),y+r*Math.sin(a),z];
   });
   for(let i=0;i<count;i++)m.face(i%3?c:light,ring[i],ring[(i+1)%count],[x,y,z+h]);
 }
 function tree(m,x,y,z,n,level){
   const h=2.7+n%31*.077,r=.6+(n%9)*.048;
   const cold=n%3!==0;
   const shades=cold?['233d38','325248','416654','50765d']:['4c502e','737036','937832','bf8a3b'];
   if(level===2){spire(m,x,y,z,r,h,5,shades[1],shades[2]);return}
   m.box(x,y,z-.27,.21,.21,h*.63,'4a362c');
   // Staggered skirts keep the crowns readable in an overhead view.
   for(let i=0;i<4;i++){
     const R=r*(1-i*.16),Z=z+h*(.14+i*.19);
     spire(m,x,y,Z,R,h*(.46-i*.055),7,shades[i],shades[Math.min(i+1,3)],i*.47);
     if(level===0&&i<3)for(let t=0;t<7;t++){
       const a=t*.898+i*.47,u=Math.cos(a),v=Math.sin(a);
       m.face(shades[i],[x+R*(u*.7-v*.31),y+R*(v*.7+u*.31),Z+.12],
         [x+R*u*1.13,y+R*v*1.13,Z-.18],[x+R*(u*.7+v*.31),y+R*(v*.7-u*.31),Z+.12]);
     }
   }
 }
 function lamp(m,x,y,z,level){
   m.box(x,y,z-.11,.13,.13,1.95,'41302c');
   m.box(x,y,z+1.84,.32,.32,.49,'ffd27a');
   m.box(x,y,z+2.33,.45,.45,.085,'292631');
   if(level===2)return;
   m.box(x,y,z-.1,.34,.34,.52,'594d43','9f8a6d');
   m.box(x,y,z+1.78,.42,.42,.08,'382b2a');
   spire(m,x,y,z+2.4,.3,.27,4,'65504a','9e713f',Math.PI/4);
   for(const u of [-1,1])for(const v of [-1,1])m.box(x+.157*u,y+.157*v,z+1.84,.034,.034,.49,'4f392b');
   m.light(x,y,z+2,3.8);
 }
 function road(m,x,y,n,level,deck,walk){
   const cx=x+.5,cy=y+.5;
   if(deck){
     const along=walk.has([x,y+1].join())&&walk.has([x,y-1].join());
     m.box(cx,cy,-.23,1,1,.22,timber);
     for(let i=0;i<5;i++)m.quad(along?cx:x+.1+.2*i,along?y+.1+.2*i:cy,0,along?1:.19,along?.19:1,i%2?oak:'bc9063');
     return;
   }
   for(const [u,v] of cardinal)if(!walk.has([x+u,y+v].join())){
     const p=(s,z)=>[cx+u*.5+v*s,cy+v*.5+u*s,z];
     m.face('544937',p(-.5,-.06),p(.5,-.06),p(.5,0),p(-.5,0));
   }
   if(level===2){m.quad(cx,cy,0,1,1,'947e6a');return}
   m.quad(cx,cy,-.012,1,1,'574a41');
   const colors=['a58c73','857363','ac9378','93877b','a79881','948670','b1967d'];
   for(let row=0;row<3;row++){
     const split=.37+((row+y)%2)*.23+n%7*.013;
     for(const [l,r] of [[0,split],[split,1]]){
       const a=x+l+.012,b=x+r-.012,c=y+row/3+.012,d=y+(row+1)/3-.012;
       const color=colors[(n+row*3+(l?2:0))%7];
       if(level===1)m.quad((a+b)/2,(c+d)/2,0,b-a,d-c,color);
       else m.face(color,[a+.04,c,0],[b,c+.015,0],[b,d-.035,0],[b-.04,d,0],[a,d-.01,0],[a,c+.04,0]);
     }
   }
   if(!level&&n%4===2)for(let i=0;i<4;i++){
     const X=cx+Math.sin(i*7+n%8)*.42,Y=cy+Math.cos(i*3+n%5)*.38;
     m.face(i%2?'bc7138':'d7a849',[X-.06,Y,.003],[X+.04,Y-.04,.003],[X+.02,Y+.06,.003]);
   }
 }
 // All chunks use the same world-space lights. A candle near the seam of
 // two floor sections illuminates both the boards and neighboring props.
 function salon(area){
   const {width:w,height:h,door,lights,role,stair,outline}=area.interior;
   const [,,u,v]=area.openings?.[0]||[0,0,0,1];
   const theme={
     house:{boards:true,planks:['727076','766962','82746b','796763','85776c','816966'],walls:['89858a','877c73','9b8c81'],cloth:'534664',gold:'ac8973'},
     mansion:{boards:true,planks:['6a4940','70483c','845649','825345','774a45','8a5550'],walls:['765b65','895b63','784457'],cloth:'524876',gold:'daad63'},
     mercantile:{curtains:true,planks:['a07352','a1774a','94704c','8e694b','956842','a6774c'],walls:['6f9692','7f9e96','759d93'],cloth:'24666a',gold:'e5b15c'}
   }[role]||{};
   const lamps=lights.slice(),bays=new Map();
   const covered=(x,y)=>area.objects.some(p=>x>=p.x&&x<p.x+p.w&&y>=p.y&&y<p.y+p.h);
   function run(dx,dy,s,start,count){
     for(let i=0;i<count;i++){
       const x=dx?s:start+i,y=dy?s:start+i;
       if(door?.[0]===x&&door[1]===y&&dx===u&&dy===v)continue;
       const window=!(x===stair?.[0]&&y===stair[1])&&!covered(x,y)&&i>0&&i<count-1&&i%3===(role==='house'&&dy===-1?2:1);
       const sconce=!window&&!covered(x,y)&&i%4===3;
       const front=[x+.5+dx*.55,y+.5+dy*.55,-dx,-dy];
       const key=x+','+y;
       if(!bays.has(key))bays.set(key,[]);
       bays.get(key).push({front,window,sconce,i});
       if(sconce||window)lamps.push([front[0]-dx*.36,front[1]-dy*.36,1.22,sconce?2.8:theme.boards||theme.curtains?1.8:3.7,sconce?1:0]);
     }
   }
   // Follow exposed sides, including inner returns and holes. Start the
   // window and brace pattern over at each corner. A blocked furniture
   // cell contributes floor and wall just like an open one.
   for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
     const count=dx?h:w,across=dx?w:h;
     if(!outline){
       run(dx,dy,dx+dy>0?across-1:0,0,count);
       continue;
     }
     for(let s=0;s<across;s++){
       let start=0;
       for(let i=0;i<=count;i++){
         const x=dx?s:i,y=dy?s:i;
         if(outline[y]?.[x]==='.'&&outline[y+dy]?.[x+dx]!=='.')continue;
         if(i>start)run(dx,dy,s,start,i-start);
         start=i+1;
       }
     }
   }
   return {w,h,door,bays,lamps,theme,outline,u,v};
 }
 function chamber(m,x,y,room){
   const {w,h,bays,theme}=room;
   m.box(x+.5,y+.5,-.38,1,1,.36,'3f3540','503531');
   const edge=x===0||y===0||x===w-1||y===h-1||bays.has(x+','+y);
   const planks=theme.planks||['8e5742','96624c','a26849','a47653','ac7952','925e49'];
   for(let i=0;i<5;i++){
     const k=seed(Math.floor((x+i%3)/3),y*5+i);
     const c=edge?['88563e','704636','774531'][k%3]:planks[k%6];
     const joint=(x+i%3)%3===0;
     m.quad(x+(joint?.506:.5),y+.1+i*.2,0,joint?.988:1,.19,c);
     if(joint)for(const side of [.052,.148])m.quad(x+.066,y+i*.2+side,.001,.025,.023,'473339');
     if((k+i)%3===1)m.quad(x+.38,y+.06+i*.2,.001,.58,.011,edge?'623d35':'784631');
   }
   for(const {front,window,sconce,i} of bays.get(x+','+y)||[]){
     const {slab,panel,brace,arch}=facade(m,front);
     slab(0,-.12,1,.29,.16,'553432');
     slab(0,.17,1,.048,.17,'bc814c');
     m.plane(front.slice(2));
     slab(0,.214,1,1.84,.1,(theme.walls||['af8568','c49873','b58f79'])[i%3]);
     panel(0,.218,1,.443,'774337',.052);
     for(let k=-2;k<=2;k++)panel(k*.2,.236,.159,.36,'935639',.055);
     slab(0,.61,1,.072,.17,'582f27');
     slab(0,1.92,1,.18,.19,'4d3030');
     slab(0,2.10,1,.06,.2,'a36243');
     if(i%2===0)slab(-.45,.2,.117,1.82,.21,'59352b');
     if(window){
       arch(0,.677,.826,.9,.314,'49313a',.062);
       arch(0,.77,.673,.77,.245,'84a5b0',.066);
       for(const s of [-1,1]){
         panel(s*.164,.787,.284,.705,'a9d7d8',.069);
         for(let k=0;k<3;k++){
           const z=.793+.238*k;
           brace(s*.312,z,s*.013,z+.223,.029,'527182',.071);
           brace(s*.013,z,s*.312,z+.223,.029,'527182',.071);
         }
       }
       panel(0,.73,.048,1.09,'593b37',.076);
       panel(0,1.506,.677,.048,'593b37',.076);
       slab(0,.67,.888,.095,.267,'945938');
       if(theme.boards){
         for(let k=0;k<4;k++){
           const z=.738+k*.233;
           brace(-.41,z,.41,z+(k%2?.06:-.027),.19,k%2?'634739':'926046',.084);
         }
         brace(.372,.737,-.314,1.54,.133,'af784f',.087);
       }else if(theme.curtains){
         for(let j=-3;j<=3;j++)panel(j*.118,.605,.115,1.158,j%2?'60324a':'972d4a',.148);
         slab(0,1.754,.926,.077,.063,'ceb36e',.149);
       }
     }else if(sconce){
       slab(0,1.01,.14,.4,.155,'4b3033');
       slab(0,1,.23,.08,.22,'d49247',.093);
       slab(0,1.08,.14,.207,.125,'ffad46',.169);
       slab(0,1.12,.09,.132,.129,'fff2b7',.17);
       slab(0,1.286,.164,.067,.173,'69413a',.163);
     }else if(i%2===0){
       brace(-.389,1.44,.03,1.86,.1,'643529',.067);
     }else brace(.46,1.44,.053,1.86,.1,'643529',.067);
     m.plane();
   }
 }
 // Local Y points out through the door. The rug and live landing share
 // the same frame, while all player and model addresses stay in map space.
 function doorFrame(m,x,y,u,v){
   const at=([i,j,z])=>[x+v*i+u*j,y-u*i+v*j,z];
   const shape=fn=>(i,j,z,w,h,...args)=>fn(...at([i,j,z]),u?h:w,u?w:h,...args);
   return {box:shape(m.box),quad:shape(m.quad),face:(c,...p)=>m.face(c,...p.map(at))};
 }
 function rug(m,x,y,w,h,base,trim){
   for(const [d,c] of [[0,base],[.064,trim],[.106,base],[.16,trim],[.186,base]])
     m.quad(x,y,.003+d*.021,w-2*d,h-2*d,c);
   const diamond=(x,y,a,b,z,c)=>m.face(c,[x-a,y,z],[x,y-b,z],[x+a,y,z],[x,y+b,z]);
   for(const sign of [-1,1]){
     const u=x+sign*(w/2-.32);
     for(let i=1;i<Math.floor(h*3);i++)diamond(u,y-h/2+i/3,.073,.083,.008,trim);
   }
   const n=Math.max(1,Math.floor(h/w*1.2));
   for(let i=0;i<n;i++){
     const v=y-h/2+(i+.5)*h/n;
     diamond(x,v,w*.268,h/n*.39,.008,trim);
     diamond(x,v,w*.2,h/n*.28,.009,base);
     diamond(x,v,w*.105,h/n*.166,.010,trim);
   }
 }
 function interiors(area,assets){
   const room=salon(area),{w,h,door,lamps,theme,outline,u,v}=room;
   const out=[];
   function part(x,y,a,b,build){
     out.push({min:[x-.22,y-.22,-.39],max:[a+.22,b+.22,2.2],build(level){
       const m=mesh();m.o.lights=lamps;
       build(m,level);return m.o;
     }});
   }
   for(let i=0;i<w;i+=4)for(let j=0;j<h;j+=4){
     const a=Math.min(w,i+4),b=Math.min(h,j+4);
     if(outline&&!outline.slice(j,b).some(row=>row.slice(i,a).includes('.')))continue;
     part(i,j,a,b,m=>{
       for(let x=i;x<a;x++)for(let y=j;y<b;y++)
         if(!outline||outline[y][x]==='.')chamber(m,x,y,room);
     });
   }
   for(const p of area.objects)if(!p.live)
     part(p.x,p.y,p.x+p.w,p.y+p.h,(m,level)=>furnishing(m,p,assets,level));
   part(0,0,w,h,m=>{
     for(const p of area.objects){
       const x=p.x+p.w/2,y=p.y+p.h/2;
       m.quad(x,y,.0015,p.w*.98,p.h*.87,'684032');
       m.quad(x,y,.002,p.w*.9,p.h*.79,'4d2e2a');
     }
     if(outline){
       const [x,y]=door;
       const floor=(i,n)=>outline[y-u*i-v*n]?.[x+v*i-u*n]==='.';
       let span=1.72,n=0;
       while(n<4&&floor(0,n)){
         if(!floor(-1,n)||!floor(1,n))span=.86;
         n++;
       }
       rug(doorFrame(m,x+.5,y+.5,u,v),0,.47-n/2,span,n-.48,theme.cloth||'943343',theme.gold||'de9c57');
     }else if(door)rug(m,door[0]+.5,h-2.03,1.72,3.52,theme.cloth||'943343',theme.gold||'de9c57');
     else rug(m,w/2,h/2,3.75,3.67,theme.cloth||'57496a',theme.gold||'b19b6e');
   });
   return out;
 }
 // Surveys omit blocked cells. A solid fitting can therefore be attached
 // to both adjacent rooms, or grouped with its twin across a partition.
 // Continue only matching, inward-side wall runs across the fitting. A
 // doorway, unoccupied gap or unpaired end is not evidence of a partition.
 function roomFitting(area,o){
   if(area.outdoor||area.interior||!o.solid||!area.walls.length||o.mask||o.pieces)return o;
   let {x,y,w,h}=o;
   const matches=(edges,i,j,u,v)=>edges.some(([a,b,c,d])=>a===i&&b===j&&c===u&&d===v);
   for(const [i,j,u,v] of area.walls){
     const span=u?o.h:o.w,dx=Math.abs(v),dy=Math.abs(u);
     if((u?j!==o.y-1:i!==o.x-1)||!matches(area.walls,i+dx*(span+1),j+dy*(span+1),u,v))continue;
     const start=u?o.x:o.y,end=start+(u?o.w:o.h),cut=(u?i:j)+(u+v>0?1:0);
     if(cut<start||cut>end)continue;
     let open=false;
     for(let t=1;t<=span;t++){
       const a=i+dx*t,b=j+dy*t;
       if(matches(area.openings,a,b,u,v)||matches(area.openings,a+u,b+v,-u,-v)){open=true;break}
     }
     if(open)continue;
     if(u===1)w=Math.min(w,cut-x);
     if(v===1)h=Math.min(h,cut-y);
     if(u===-1&&cut>x){w-=cut-x;x=cut}
     if(v===-1&&cut>y){h-=cut-y;y=cut}
     if(w<=0||h<=0)return null;
   }
   return w===o.w&&h===o.h?o:{...o,x,y,w,h};
 }
 function chunks(area,s,assets){
   if(area.interior)return interiors(area,assets);
   const parts=new Map(),walk=new Set(),edge=new Set(),entrances=new Map(),stair=new Set(area.stairs.map(String));
   for(const [x,y,u,v] of area.walls)edge.add([x,y,u,v].join());
   for(const [x,y,u,v] of area.openings){
     const k=[x,y].join();
     if(!entrances.has(k))entrances.set(k,[]);
     entrances.get(k).push([u,v]);
   }
   for(const p of area.cells)walk.add(p.join());
   const blocked=new Set(),dirs=[[0,1],[0,-1],[1,0],[-1,0]];
   const objects=area.outdoor?area.objects:area.objects.map(o=>roomFitting(area,o)).filter(Boolean);
   for(const o of objects)if(o.solid){
     if(o.mask)for(const p of o.mask)blocked.add(p.join());
     else for(let i=o.x;i<o.x+o.w;i++)for(let j=o.y;j<o.y+o.h;j++)blocked.add([i,j].join());
   }
   function add(c){
     const key=[Math.floor(c.x/4),Math.floor(c.y/4)].join();
     if(!parts.has(key))parts.set(key,[]);
     parts.get(key).push(c);
   }
   // Solid tiles own floor and perimeter like their walkable neighbors.
   // This is a render footprint only. Never add a tile to area.cells.
   if(!area.outdoor)for(const k of new Set([...walk,...blocked])){
     const [x,y]=k.split(',').map(Number),walls=[],doors=entrances.get(k)||[];
     for(const [u,v] of dirs){
       if(doors.some(([a,b])=>u===a&&v===b))continue;
       const next=[x+u,y+v].join();
       if(edge.has([x,y,u,v].join()))walls.push([u,v]);
       else if(!walk.has(next)&&!blocked.has(next)){
         // Only fittings adjacent to a walking cell reach the projection.
         // A hole surrounded by fittings may be an omitted inner fitting.
         // Without an explicit edge it is not evidence for a wall box.
         if(blocked.has(k)&&dirs.every(([a,b])=>blocked.has([x+u+a,y+v+b].join())))continue;
         walls.push([u,v]);
       }
     }
     if(area.dynamicDoors?.has(k)){add({x,y,kind:'floor',walls,doors:[],stairs:false});continue}
     add({x,y,kind:'floor',walls,doors,stairs:stair.has(k)});
   }
   const out=area.outdoor?countryside(area,walk,blocked):[];
   for(const cells of parts.values()){
     const x=cells.map(c=>c.x),y=cells.map(c=>c.y);
     out.push({min:[Math.min(...x),Math.min(...y),-.23],max:[Math.max(...x)+1,Math.max(...y)+1,1.56],
       build(level){const m=mesh();for(const c of cells)terrain(m,c,level);return m.o}});
   }
   for(const o of objects)if(!o.live)out.push({kind:o.kind,role:o.role,min:[o.x-.4,o.y-.4,-.2],max:[o.x+o.w+.4,o.y+o.h+.4,o.kind==='building'?14:5],
     build(level){const m=mesh();furnishing(m,o,assets,level);return m.o}});
   return out;
 }
 return Object.freeze({mesh,chunks,roomFitting,elevation,frontDoor,doorFrame,furnishing,resident});
})();
if(typeof module!=='undefined')module.exports=WorldGeometry;
