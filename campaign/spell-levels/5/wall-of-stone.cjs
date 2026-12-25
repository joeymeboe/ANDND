'use strict';
// PHB 287. A host-approved vertical run on existing stone, surveyed as cuts
// between cells. The host rules on enclosure, clearance, support and collapse.
// No implicit bridge, incline, newly passable connection or escape path.
const {wall}=require('../../dm-spell-wall.cjs');
const {check,integer,unit,step,shift,coords,save,key,Conditions}=require('../../dm-spell-containment.cjs');
const {sync}=require('../../spell-rulings/host.cjs');
const Space=require('../../spell-world/space.cjs');
const id='wall-of-stone';
const name=(instance,i)=>'stone-'+instance+'-'+i;
function measure(s,q,scene,a,map){
  const {place,axis,thickness,width,origin,pushes,enclosed}=a;
  check(a.profile==='vertical'&&a.mergedStone===true&&a.supported===true&&a.clearance===true&&
    a.enclosureReviewed===true&&a.unsupportedFeet===0&&['q','r'].includes(axis)&&
    (thickness===6&&width===10||thickness===3&&[10,20].includes(width))&&a.panels===10&&
    Array.isArray(pushes)&&Array.isArray(enclosed));
  const along=axis==='q'?'r':'q',n=width/5,first=coords(origin);
  // Store every measured crossing, including diagonal links in this plane.
  const edges=Array.from({length:10},()=>[]),seen=new Set();
  for(let i=0;i<n*10;i++){
    const from={...first,[along]:first[along]+i},to={...from,[axis]:first[axis]+1};
    check((map.edge(from,to)||map.edge(to,from))&&!Space.blocked(s,place,from,to));
  }
  for(let {from,to} of s.places[place].links){
    if(from[axis]>to[axis])[from,to]=[to,from];
    if(from[axis]!==first[axis]||to[axis]!==first[axis]+1||(from.z??0)!==first.z||
       (to.z??0)!==first.z)continue;
    const i=Math.min(from[along],to[along])-first[along];
    if(i<0||i>=10*n||Math.max(from[along],to[along])>=first[along]+10*n)continue;
    const pair=key(from)+'>'+key(to);
    if(!seen.has(pair)){
      seen.add(pair);edges[Math.floor(i/n)].push([coords(from),coords(to)]);
    }
  }
  // Crossing a panel seam diagonally after a breach needs a host corner
  // ruling. Refuse such a map until its diagonal cuts are explicit.
  check(edges.every(run=>run.length===n));
  const cuts=[];
  for(const [k,u] of Object.entries(s.units)){
    if(u.place!==place||u.occupies===false)continue;
    const p=u.position,w=u.width??1;
    check((p.z??0)===first.z&&integer(w)&&w>=1&&w<=4);
    if(p[axis]<=first[axis]&&p[axis]+w>first[axis]+1&&
        p[along]<first[along]+10*n&&p[along]+w>first[along]){
      check(u.kind!=='object'&&!u.dead);unit(s,scene,place,k);cuts.push(k);
    }
  }
  check(cuts.length===pushes.length);
  const moves=pushes.map(({id,position})=>{
    check(cuts.includes(id));
    const u=s.units[id],p=u.position,w=u.width;
    check(position[along]===p[along]&&(position.z??0)===first.z&&
      (position[axis]===first[axis]+1||position[axis]+w===first[axis]+1));
    const sign=Math.sign(position[axis]-p[axis]);
    let from=coords(p);
    while(from[axis]!==position[axis]){
      const to={...from,[axis]:from[axis]+sign};
      check(step(s,map,place,from,to,w));from=to;
    }
    return {id,position:from};
  });
  check(new Set(enclosed.map(x=>x.id)).size===enclosed.length);
  // Resolve optional reactions against the still-open graph. Multiple
  // simultaneous escapes require independent, nonintersecting routes.
  const staged=structuredClone(s);
  shift(staged,place,moves);
  const reserved=new Set(enclosed.map(x=>key(s.units[x.id].position)));
  const choices=enclosed.map(x=>{
    const u=unit(s,scene,place,x.id);
    check(u.kind!=='object'&&!cuts.includes(x.id)&&integer(u.saves?.dex)&&
      typeof x.attempt==='boolean'&&typeof x.react==='boolean'&&Array.isArray(x.path));
    if(!x.react){
      check(!x.path.length);return {id:x.id,attempt:x.attempt,react:false};
    }
    const traits=Conditions.traits(s,x.id);
    check(x.attempt&&x.escapes===true&&x.approvedPath===true&&x.path.length&&traits.canAct&&
      traits.canMove&&!traits.noReaction&&s.turn.reactions[x.id]===true&&
      integer(u.speed)&&u.speed>0&&(u.width??1)===1);
    let from=u.position,spent=0;
    const path=x.path.map(p=>{
      const to=coords(map.position(p)),edge=map.edge(from,to);
      check(edge?.walk&&!Space.blocked(s,place,from,to)&&(spent+=edge.feet)<=u.speed&&
        !reserved.has(key(to))&&(to.z??0)===first.z);
      reserved.add(key(to));
      shift(staged,place,[{id:x.id,position:to}]);
      from=to;return to;
    });
    return {id:x.id,attempt:true,react:true,path,spent};
  });
  return {moves,choices,edges,width,thickness,height:thickness===6?10:200/width};
}
function apply(s,scene,l,data,draw){
  const {moves,choices,edges,width,height,thickness}=data,events=[];
  shift(s,l.place,moves);
  for(const x of choices){
    const event={id:x.id,moved:false};
    if(x.attempt){
      event.save=save(s,scene,x.id,'dex',l.dc,0,draw);
      if(event.save.passes&&x.react){
        shift(s,l.place,[{id:x.id,position:x.path.at(-1)}]);
        s.turn.reactions[x.id]=false;
        Object.assign(event,{moved:true,feet:x.spent});
      }
    }
    events.push(event);
  }
  for(const [i,run] of edges.entries()){
    const k=name(l.instance,i);
    s.walls=Space.wall(s,s.revision,k,{place:l.place,edges:run}).walls;
    Object.assign(s.walls[k],{spell:id,caster:l.caster,section:i,instance:l.instance,
      width,height,thickness,hp:30*thickness,ac:15,until:l.until,permanent:false});
  }
  return events;
}
// The writer calls this on each change of focus or time. Time advances
// must be split at interruptions, never extrapolated from a missing save.
function reconcile(before,after){
  check(after.revision===before.revision+1&&after.clock>=before.clock);
  const n=structuredClone(after);
  for(const l of before.effects){
    if(l.spell!==id||!l.anchor||!l.concentration||!Conditions.inTime(before,l))continue;
    const active=n.effects.find(t=>t.spell===id&&t.instance===l.instance&&t.anchor&&t.concentration);
    if(active&&Conditions.inTime(n,active)){check(!active.suppressed);continue}
    for(let i=0;i<10;i++){
      const k=name(l.instance,i),p=n.walls[k];
      if(!p)continue;
      check(p.spell===id&&!p.permanent&&p.instance===l.instance&&!l.suppressed);
      if(n.clock<l.until)delete n.walls[k];
      else Object.assign(p,{permanent:true,until:null});
    }
  }
  return n;
}
// Consume a paid attack only. A new breach requires an explicit ruling,
// including a reviewed empty collapse set when neighbors remain intact.
function strike(s,e){
  sync(s,e);
  check(e.kind==='strike'&&e.reviewed===true&&e.paid===true&&s.turn.active===e.actor&&
    integer(e.turn)&&e.turn===s.turnNo&&!s.pending&&!s.interrupt&&!s.turn.prompt&&!s.review&&
    !s.pendingContacts&&!s.pendingFall&&!s.focusSave&&integer(e.instance)&&integer(e.section)&&
    integer(e.total)&&integer(e.natural)&&e.natural>=1&&e.natural<=20&&integer(e.damage)&&e.damage>=0&&
    ['acid','bludgeoning','cold','fire','force','lightning','necrotic','piercing','poison','psychic',
      'radiant','slashing','thunder'].includes(e.type));
  const n=structuredClone(s),k=name(e.instance,e.section),p=n.walls[k];
  check(p?.spell===id&&p.hp>0&&p.place===e.place&&n.units[e.actor].place===p.place&&
    (p.permanent||n.effects.some(t=>t.spell===id&&t.instance===p.instance&&
      t.concentration&&!t.suppressed&&Conditions.inTime(n,t))));
  const hit=e.natural===20||e.natural!==1&&e.total>=p.ac;
  if(hit&&!['poison','psychic'].includes(e.type))p.hp=Math.max(0,p.hp-e.damage);
  if(!p.hp){
    check(e.collapseReviewed===true&&Array.isArray(e.collapse));
    delete n.walls[k];
    const removed=new Set([e.section]);
    for(const i of e.collapse){
      const neighbor=name(e.instance,i);
      check(integer(i)&&n.walls[neighbor]?.spell===id&&(removed.has(i-1)||removed.has(i+1)));
      delete n.walls[neighbor];removed.add(i);
    }
  }else check(!e.collapse?.length);
  n.revision++;
  return n;
}
module.exports=Object.freeze({...wall({id,material:'granite-block',measure,apply}),reconcile,strike});
