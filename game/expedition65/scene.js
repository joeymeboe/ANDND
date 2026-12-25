// Original mine scenery. Render only the visible snapshot. Each triangle
// retains its owner for picking, including the fittings above a floor tile.
const MineScene65=(()=>{
 'use strict';
 const center=([x,y],z=0)=>[x+.5,y+.5,z];
 const party=a=>a.team==='party';
 const same=(a,b)=>a[0]===b[0]&&a[1]===b[1];
 const effects=a=>a.effects||{};
 const height=a=>effects(a).hovering||a.lift?1:0;
 function mesh(v){
   const o={v:1,xyz:[],tri:[],rgb:[],lights:[],cuts:[],points:[]},hits=[],vertices=new Map(),palette=new Map();
   let owner=null,cut=-1;
   function point(p){
     const pos=p.map(x=>Math.round(x*10000)/10000),key=pos.join();
     if(!vertices.has(key))vertices.set(key,o.xyz.push(pos)-1);
     return vertices.get(key);
   }
   function face(color,...ps){
     if(owner?.golden)color='efbe4c';
     if(!palette.has(color))palette.set(color,o.rgb.push(color.match(/../g).map(n=>parseInt(n,16)))-1);
     const ids=ps.map(point);
     for(let i=2;i<ids.length;i++){
       o.tri.push([ids[0],ids[i-1],ids[i],palette.get(color),cut]);hits.push(owner);
     }
   }
   function solid(x,y,z,w,d,h,c,n=4,t=1,r=0){
     const ring=(k,h)=>Array.from({length:n},(_,i)=>{
       const a=(i+.5)*2*Math.PI/n,f=k/(n===4?Math.SQRT2:2),u=w*Math.cos(a)*f,b=d*Math.sin(a)*f;
       return [x+u*Math.cos(r)-b*Math.sin(r),y+u*Math.sin(r)+b*Math.cos(r),z+h];
     });
     const base=ring(1,0),top=ring(t,h);
     face(c,...top);
     for(let i=0;i<n;i++){const j=(i+1)%n;face(c,base[i],base[j],top[j],top[i])}
   }
   const gold='f2b853',metal='839ba8',iron='344250',timber='804839',oak='bf7740',ink='202736',ivory='ffe9b6';
   const stone=['71818a','819099','6f7e8c','81919a','777e86','697781'];
   const light=(x,y,z,warm=1,r=3.65)=>o.lights.push([x,y,z,r,warm]);
   const occupied=new Set(v.props.map(p=>p.at.join()));
   function torch(x,y,z){
     solid(x,y,z,.26,.26,.2,iron,6,1.55);
     solid(x,y,z+.2,.32,.32,.44,'ff7720',5,.17);
     solid(x,y,z+.2,.35,.35,.25,'ffde65',6,.34);
     light(x,y,z+.68,1,4.6);
   }
   let lamps=0;
   v.grid.forEach((row,j)=>[...row].forEach((g,i)=>{
     if(g===' ')return;
     const x=i+.5,y=j+.5,k=(i*17+j*37+i*j)%67;
     owner={at:[i,j],kind:'floor'};
     solid(x,y,-.31,1,1,.25,ink);
     solid(x,y,-.06,.956,.956,.06,stone[k%6]);
     if(g==='#'&&!occupied.has([i,j].join())){
       const dirs=[[0,1],[1,0],[-1,0],[0,-1]].filter(([a,b])=>v.grid[j+b]?.[i+a]==='.');
       const [dx,dy]=dirs[0]||[0,0],z=1.1+(k%5)*.12;
       solid(x,y,0,1,1,.16,iron);
       if(dirs.length===1)cut=o.cuts.push([dx,dy])-1;
       const rock=['435062','536074','555f6b','394157'];
       solid(x,y,.15,1,1,z,rock[k%4],5,.96,k);
       solid(x,y,z+.13,.97,.97,.32,rock[(k+1)%4],6,.83,k*.12);
       if(dirs.length&&k%4===1){
         solid(x+dx*.42,y+dy*.42,.04,.22,.22,z+.42,timber);
         solid(x+dx*.42,y+dy*.42,z+.34,.32,.32,.14,oak);
         if(v.areaId!=='powder'&&lamps<10){torch(x+dx*.61,y+dy*.61,.77);lamps++}
       }else if(k%5===0){
         for(let t=0;t<3;t++)solid(x+.23*(t-1),y,z+.32,.22,.26,.27+t*.13,
           v.areaId==='trove'?ink:'69b1b9',5,.12);
         light(x,y,z+1,0,3);
       }
       cut=-1;
     }else if(k%4===0){
       solid(x+.21,y-.31,.001,.23,.04,.006,'556374',4,1,.29*k);
     }
   }));
   function model({at,kind,base,cls,name,team,hp}){
     const [x,y]=center(at);
     const b=(u,v,z,w,d,h,c,n,t,r)=>solid(x+u,y+v,z,w,d,h,c,n,t,r);
     const s=(z,w,d,h,c,n,t)=>b(0,0,z,w,d,h,c,n,t);
     const pair=fn=>[-1,1].forEach(fn);
     if(team&&hp<=0)return;
     if(team)s(.006,.97,.97,.035,'d04635',10);
     switch(cls||kind){
       case 'foe':
         s(.06,.71,.71,.18,iron,8);s(.25,.58,.58,.64,'a33648',8,.48);
         s(.9,.39,.39,.32,metal,8,.55);s(1.21,.16,.16,.16,gold,5,.1);break;
       case 'door':
         s(.02,.99,.6,1.55,timber);
         pair(a=>b(a*.41,0,0,.19,.78,1.7,metal));
         for(const z of [.16,1.18,1.6])s(z,1.05,.8,.14,gold);
         s(.59,.32,.86,.36,gold,4,.74);light(x,y,1.93);break;
       case 'stairs':
         for(let i=0;i<6;i++)b(0,.4-i*.16,0,.92,.17,.13*(i+1),metal);
         break;
       case 'barrel':
         for(const z of [0,.84,1.68]){
           s(z,.9,.9,.83,'b14834',8);
           for(const h of [.12,.64])s(z+h,.95,.95,.095,ink,8);
           s(z+.83,.78,.78,.013,oak,8);
         }break;
       case 'crate':case 'loot':case 'chest':
         s(.01,.95,.7,.54,timber);s(.55,.99,.75,.22,oak,4,.84);
         pair(a=>b(a*.29,0,0,.095,.79,.76,iron));
         s(.31,.2,.83,.28,gold);s(.76,.16,.16,.08,gold,6);light(x,y,1.3);break;
       case 'bedroll':
         s(.01,.76,.96,.1,'864e42');b(0,-.33,.11,.72,.21,.16,ivory);
         b(0,.24,.11,.8,.4,.09,'a25b3f');break;
       case 'fountain':
         s(.01,1.4,1.4,.51,metal,10,1.1);s(.52,1.32,1.32,.05,'47dfed',10);
         s(.56,.47,.47,.62,metal,8,.8);s(1.18,.59,.59,.13,gold,8);
         light(x,y,1.55,0,5);break;
       case 'table':
         pair(a=>b(0,a*.27,0,.78,.14,.62,timber));s(.62,1,.94,.13,oak);
         b(-.24,0,.75,.27,.19,.03,ivory,4,1,.4);b(.25,.1,.75,.23,.23,.29,metal,7);
         b(.13,-.22,.75,.18,.18,.25,'65eec2',6,.5);light(x,y,1.75);break;
       case 'rack':
         pair(a=>b(a*.34,0,0,.14,.46,1.18,timber));
         for(const z of [.24,.89])s(z,.96,.24,.12,oak);
         for(const u of [-.24,0,.24]){b(u,.18,.15,.08,.08,1.18,iron);b(u,.18,1.28,.21,.13,.22,metal)}
         break;
       case 'anvil':
         s(0,.76,.65,.43,timber,7);s(.43,.43,.4,.35,iron,4,1.3);s(.78,.98,.48,.25,metal,4,.9);break;
       case 'ore':
         for(let i=0;i<4;i++)b((i%2-.5)*.45,Math.floor(i/2)*.45-.22,0,.59,.59,.47+.24*i,ink,5,.44);
         s(.69,.14,.14,.58,gold,5,.05);break;
       case 'tool':
         s(.4,.115,.115,.82,oak);s(1.21,.64,.23,.2,metal,4,.85);
         if(/shovel/i.test(name))s(.31,.38,.17,.44,metal,5,.67);
         break;
       case 'statue':case 'armor':
         pair(a=>{b(a*.2,0,.04,.26,.36,.52,iron);b(a*.42,0,.58,.23,.46,.68,gold)});
         s(.48,.61,.55,.76,metal,6,1.3);s(1.23,.43,.43,.47,iron,6);
         s(1.42,.47,.47,.07,'ffc95d',6);s(1.69,.52,.52,.14,gold,6,.47);break;
       case 'mage':
         s(.04,.83,.83,1.13,'9d408e',7,.5);s(1.18,.48,.48,.4,ivory,6);
         s(1.57,.71,.71,.64,'583795',6,.1);b(.36,0,.05,.09,.09,1.55,oak);
         b(.36,0,1.6,.28,.28,.28,'72ffff',6,.55);light(x,y,1.85,0);break;
       case 'goblin':
         pair(a=>{b(a*.14,0,.05,.16,.23,.28,ink);b(a*.31,0,.79,.28,.14,.26,'91b248',4,.08)});
         s(.27,.51,.47,.42,'ae4035',5,.74);s(.68,.58,.53,.41,'96bd49',6,.91);
         s(1.07,.6,.6,.21,'962e2d',6,.45);
         pair(a=>b(a*.095,-.237,.86,.079,.038,.08,'ffcf63'));
         b(.05,-.27,.47,.81,.13,.16,iron);b(-.21,-.27,.42,.29,.16,.17,oak);
         break;
       default:s(.01,.69,.69,.68,oak,6,.7);s(.69,.72,.72,.12,gold,6);
     }
   }
   for(owner of [...v.props,...v.actors.filter(a=>!party(a))])model(owner);
   return {o,hits};
 }
 return {mesh};
})();
if(typeof module!=='undefined')module.exports=MineScene65;
