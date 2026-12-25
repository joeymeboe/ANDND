// One public attachment reader on the phone and desktop. Its inputs are
// the finished public room and the existing magic envelope, never a save.
const MagicMap=(()=>{
'use strict';
const node=typeof module!=='undefined'&&module.exports;
const travel=node?require('./room-travel.js'):RoomTravel;
const area=node?require('./area.js'):Area;
const {valid}=node?require('./magic-draw.js'):MagicDraw;
const max=Object.freeze({items:24,legs:12,faces:16,bytes:4096});
const actorKinds=['ward','glyph','heal','aura'];
const directed=['ray','beam','missile','arc','wave','spray'];
const terrain=['wall','vines','field','burst','splash','wave','spray'];
function dense(a,n,m=n){
  if(!Array.isArray(a)||a.length<n||a.length>m)return false;
  for(let i=0;i<a.length;i++)if(!Object.hasOwn(a,i))return false;
  return true;
}
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&
  Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const bytes=x=>area.size(JSON.stringify(x));
const finite=x=>Number.isFinite(x)&&Math.abs(x)<=512;
const same=(a,b)=>a.every((x,i)=>x===b[i]);
const index=(i,a)=>Number.isSafeInteger(i)&&i>=0&&i<a.length;
const digest=x=>area.hash(JSON.stringify(x)).slice(0,32);
function negotiate(q){
  return q?.magic===1&&q.orbit===1&&q.floor===1&&q.magicMap===1?
    (q.magicBattle===1?{magicMap:1,magicBattle:1}:{magicMap:1}):{};
}
function combat(view,f){
  const b=f?.battle,points=f?.orbit?.points,c=view.magic.events[0];
  if(!exact(b,['v','key','stamp','viewer'])||b.v!==1||b.stamp!==view.stamp||b.viewer!==view.actor||
    !['hero','ally'].includes(view.actor)||view.pending!==false||view.paused!==false||view.chart!==null||
    view.outcome||f.walk||f.floor||!dense(f.actors,1)||f.actors[0]!==0||!dense(f.portals,0)||
    !dense(f.views,2)||f.views.some(v=>v.hits)||!dense(points,2)||!points.every(p=>dense(p,3)&&
      p[2]===0&&p.slice(0,2).every(n=>n===.5||n===1.5))||
    Math.abs(points[0][0]-points[1][0])+Math.abs(points[0][1]-points[1][1])!==1||
    b.key!==digest([view.stamp,view.actor,points]).slice(0,16)||view.magic.events.length!==1||
    view.magic.active.length||c.phase!=='hit'||c.from!=='actor'||c.to!=='target'||c.targets||
    c.kind!=='missile'||!(c.material==='fire'&&c.count===1||c.material==='force'&&c.count>=3&&c.count<=9))return null;
  return {key:b.key,points,party:[{slot:view.actor,point:0}]};
}
function context(view){
  if(!view?.magic||view.stepReceipt||!valid(view.magic,view.stamp))return null;
  const f=view.frame,w=view.encounter===true?combat(view,f):f?.battle?null:travel.read(view);
  if(!w||typeof w.key!=='string'||![320,390].includes(f.width)||f.height!==276||f.orbit.v!==1||!dense(f.views,2)||!dense(w.points,1,4096)||
     !f.views.every(v=>Array.isArray(v.points)&&v.points.length===w.points.length)||
     !dense(f.orbit.xyz,3,12000)||!dense(f.orbit.tri,1,20000)||!dense(f.orbit.cuts,0,1024)||
     !w.points.every(p=>dense(p,3)&&p.every(finite))||
     new Set(w.party.map(p=>w.points[p.point].join())).size!==w.party.length)return null;
  const floor=f.floor;
  if(floor!=null&&(floor.v!==1||typeof floor.key!=='string'||!/^[0-9a-f]{24}$/.test(floor.key)||
    !dense(floor.offset,2)||!floor.offset.every(x=>Number.isInteger(x)&&finite(x))))return null;
  // Hash only disclosed, stable frame inputs. No private scene or collision data.
  const frame=digest([w.key,floor?.key??null,floor?.offset??null,f.width,f.height,
    w.party.map(p=>[p.slot,p.point]),w.points,f.orbit.xyz,f.orbit.tri,f.orbit.cuts]);
  return {head:{v:1,stamp:view.stamp,viewer:view.actor,frame},points:w.points,party:w.party,
    cues:[...view.magic.events,...view.magic.active]};
}
function identity(view){
  try{return context(view)?.head??null}catch{return null}
}
function bound(row,head){
  return Object.keys(head).every(key=>row?.[key]===head[key]);
}
function owner(c){
  return actorKinds.includes(c.kind)&&['cast','hold','block'].includes(c.phase)&&
    c.count===1&&c.from==='actor'&&c.to==='actor'&&!c.targets;
}
function face([a,b,c],points){
  const p=points[a],u=points[b].map((x,i)=>x-p[i]),v=points[c].map((x,i)=>x-p[i]);
  return u.some((x,i)=>Math.abs(x*v[(i+1)%3]-v[i]*u[(i+1)%3])>1e-8);
}
function allowed(item,c,{points,party}){
  if(!c||item.id!==c.id||c.phase==='end')return false;
  const here=party[0].point,point=i=>index(i,points);
  if(exact(item,['id','actor'])){
    if(!index(item.actor,party))return false;
    if(item.actor===0)return owner(c);
    return c.phase==='cast'&&c.count===1&&c.from==='actor'&&c.to==='target'&&
      actorKinds.includes(c.kind)&&!c.targets;
  }
  if(exact(item,['id','point'])){
    return ['burst','splash','teleport','glyph'].includes(c.kind)&&c.count===1&&!c.targets&&
      ['hit','cast','block'].includes(c.phase)&&point(item.point)&&(c.to!=='actor'||item.point===here);
  }
  if(exact(item,['id','legs'])){
    if(!directed.includes(c.kind)||c.count>max.legs||!dense(item.legs,c.count)||c.phase==='hold'||
       (c.phase==='block'&&c.count!==1))return false;
    const roots=new Set();
    for(const [i,leg] of item.legs.entries()){
      if(!dense(leg,2)||!leg.every(point))return false;
      const [a,b]=leg;
      if(same(points[a],points[b]))return false;
      if(i===0){
        if((c.from==='actor')!==(a===here))return false;
        roots.add(a);
      }else if(!roots.has(a))return false;
      if(((c.targets?.[i]??c.to)==='actor')!==(b===here))return false;
      if(c.kind==='arc')roots.add(b);
    }
    return true;
  }
  if(exact(item,['id','faces'])){
    if(!terrain.includes(c.kind)||c.count!==1||c.targets||!['cast','hold','hit'].includes(c.phase)||
       !dense(item.faces,1,max.faces))return false;
    const used=new Set();
    for(const tri of item.faces){
      if(!dense(tri,3)||!tri.every(point)||!face(tri,points))return false;
      const k=tri.slice().sort((a,b)=>a-b).join();
      if(used.has(k))return false;
      used.add(k);
    }
    return true;
  }
  return false;
}
// Wire reader. Reject the whole optional attachment on missing/duplicate,
// stale or out-of-order references. The ordinary packet remains usable.
function read(view){
  try{
    const a=view.magicMap;
    if(!exact(a,['v','stamp','viewer','frame','items'])||!dense(a.items,1,max.items))return null;
    const ctx=context(view);
    if(!ctx||!bound(a,ctx.head))return null;
    let last=-1;
    for(const item of a.items){
      const i=ctx.cues.findIndex(c=>c.id===item.id);
      if(i<=last||!allowed(item,ctx.cues[i],ctx))return null;
      last=i;
    }
    return bytes(a)<=max.bytes?a:null;
  }catch{return null}
}
return Object.freeze({read,max,negotiate,identity,context,allowed,dense,bound,owner,bytes,
  supportsActor:kind=>actorKinds.includes(kind)});
})();
if(typeof module!=='undefined'&&module.exports)module.exports=MagicMap;
