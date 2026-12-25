// PHB 2014 p. 248. Reviewed paths and complete site observations stay
// private. An illusion, misleading direction or a suggestion never moves
// an actor or exposes a hidden door to a player.
'use strict';
const {check,valid,subject}=require('../../spell-rulings/host.cjs');
const {save}=require('../../spell-engine/saves.cjs');
const {dice}=require('../../spell-engine/rolls.cjs');
const {damage}=require('../../spell-engine/attacks.cjs');
const {immunities,damageImmunities}=require('../../spell-engine/conditions.cjs');
const {distance,key,graph}=require('../../spell-world/geometry.cjs');
const {restricted}=require('../../spell-world/space.cjs');
const W=require('../../spell-world/wards.cjs');
const S=require('../../spell-world/surfaces.cjs');
const id='guards-and-wards';
const material={alternatives:[['burning-incense','brimstone','oil','knotted-string','umber-hulk-blood','silver-rod']
  .map(name=>W.item(name,name==='silver-rod'?1000:0))]};
function inspect(s,a,f){
  const floor=W.floor(s,a,f,100),height=a.height;
  check(a.structure===true&&a.surveyed===true&&a.walkedApproved===true&&
    Number.isInteger(height)&&height>0&&height<=20);
  const map=graph(restricted(s,f.place)),visited=new Set();
  let from=subject(s,a.actor).position;
  visited.add(key(from));
  for(const point of a.access){
    const p=f.cell(point);check(map.edge(from,p)?.walk);visited.add(key(p));from=p;
  }
  const reached=floor.filter(p=>visited.has(key(p)));
  for(let i=0;i<reached.length;i++)for(const p of floor)
    if(!visited.has(key(p))&&map.edge(reached[i],p)?.walk){visited.add(key(p));reached.push(p)}
  check(reached.length===floor.length);
  const pick=(list,limit=100)=>{
    const out=W.cells(list,f,limit);check(out.every(p=>S.has(floor,p)));return out;
  };
  const corridors=pick(a.corridors),junctions=pick(a.junctions),stairs=pick(a.stairs);
  const doors=pick(a.doors),hidden=pick(a.hidden,10);
  check(junctions.every(p=>S.has(corridors,p))&&hidden.every(p=>S.has(doors,p)));
  const parts=[],data={floor,height,corridors,junctions,stairs,doors,hidden,...W.allies(s,a)};
  if(corridors.length)parts.push('fog');
  if(junctions.length)parts.push('directions');
  if(stairs.length)parts.push('web');
  if(doors.length)parts.push('locks');
  if(hidden.length)parts.push('illusion');
  const x=a.extra;
  check(['gust','lights','cloud','mouth','suggestion'].includes(x.kind));
  if(x.kind==='gust')data.gusts=W.gusts(f,floor,x.lines,1);
  if(x.kind==='lights'){
    check(x.programApproved===true&&x.distinctCorridors===true&&Array.isArray(x.frames)&&x.frames.length);
    data.frames=x.frames.map(frame=>{
      const points=pick(frame,4);
      check(points.length===4&&points.every(p=>S.has(corridors,p)&&points.some(q=>
        !S.same(p,q)&&distance(p,q)<=20)));return points;
    });
    data.frames.forEach((frame,i)=>frame.forEach((p,j)=>check(
      distance(p,data.frames[(i+1)%data.frames.length][j])<=60)));
  }
  if(x.kind==='mouth'){
    check(Array.isArray(x.triggers)&&x.triggers.length===2);
    data.mouths=x.triggers.map(t=>{
      const u=subject(s,t.object);
      check(t.reviewed===true&&u.kind==='object'&&!u.destroyed&&!u.heldBy&&!u.wornBy&&!u.carriedBy&&
        u.place===f.place&&S.has(floor,u.position)&&valid(t.message)&&valid(t.trigger)&&
        ['sound','sight'].includes(t.sense)&&Number.isInteger(t.words)&&t.words>=1&&t.words<=25&&
        Number.isInteger(t.seconds)&&t.seconds>=1&&t.seconds<=600&&typeof t.repeat==='boolean');
      return {object:t.object,point:f.cell(u.position),message:t.message,trigger:t.trigger,sense:t.sense,repeat:t.repeat};
    });
    check(!S.same(data.mouths[0].point,data.mouths[1].point));
  }
  if(x.kind==='cloud'){
    const centers=pick(x.centers,2);
    check(centers.length===2&&x.gasApproved===true);
    data.clouds=centers.map((p,i)=>{
      const cells=map.burst(p,20).filter(c=>W.inside(data,c));
      const whole=W.cells(x.whole[i],f);
      check(whole.every(c=>S.has(cells,c)));return {cells,whole,returns:s.clock};
    });
  }
  if(x.kind==='suggestion'){
    const [point]=pick([x.point]);
    check(valid(x.order)&&x.reviewed===true&&x.reasonable===true&&x.harmless===true&&[1,2].includes(x.sentences));
    data.suggestion={point,order:x.order};
  }
  parts.push(x.kind);
  const exempt={};
  for(const [part,list] of Object.entries(a.exempt)){
    check(parts.includes(part));exempt[part]=W.allies(s,{friends:list,password:false}).friends;
  }
  return {...data,exempt,parts,seq:W.sequence(s,[id,a.actor,f.place,floor.map(key).sort()])};
}
function apply(s,row,{seq,...data},draw){
  W.record(s,row,seq);
  W.install(s,row,{...data,knocks:{},torn:{},started:{},revealed:{},directed:{}});
  if(row.gusts)s.last.events=[{doused:W.flames(s,row,draw)}];
}
function web(row,p,time){
  if(!S.has(row.stairs,p)||!row.parts.includes('web'))return false;
  const tear=row.torn[key(p)];
  return !tear||time<tear.gone||time>=tear.returns;
}
function snare(n,row,k,draw){
  const event=W.trap(n,row,k,'web','dex',draw);
  const gone=row.torn[key(n.units[k].position)]?.gone;
  if(gone>n.clock)for(const link of n.effects)
    if(link.target===k&&link.spell===id&&link.instance===row.instance&&link.wardPart==='web')
      link.until=Math.min(link.until??gone,gone);
  return event;
}
function terrain(s,e){
  const row=W.get(s,e,id),k=e.actor,p=S.point(e.point),u=subject(s,k);
  check(u.place===row.place);
  const affected=name=>W.affects(row,k,name);
  const fog=affected('fog')&&W.inside({floor:row.corridors,height:row.height},p);
  const stairs=affected('web')&&web(row,p,s.clock);
  const clouds=affected('cloud')&&row.clouds.some(t=>t.returns<=s.clock&&S.has(t.cells,p));
  const g=W.wind(row,k,p),against=g&&(p[g.axis]-u.position[g.axis])*g.sign<0;
  const frame=affected('lights')?row.frames[Math.floor((s.clock-row.start)/6)%row.frames.length]:[];
  return {magic:W.inside(row,p),heavy:fog||clouds,light:stairs,difficult:stairs,
    factor:1+Number(stairs)+Number(!!against),gasBlocked:!!g,dim:frame.some(q=>distance(p,q)<=10)};
}
function door(s,e){
  const row=W.get(s,e,id),k=e.actor,p=S.point(e.point);
  check(subject(s,k).place===row.place&&S.has(row.doors,p));
  const locked=W.affects(row,k,'locks')&&row.caster!==k&&!(row.knocks[key(p)]>s.clock);
  const hidden=W.affects(row,k,'illusion')&&S.has(row.hidden,p)&&!row.revealed[key(p)]?.includes(k);
  return {locked,forceOrPickIncrease:locked?10:0,hidden};
}
function interact(s,e){
  const world=structuredClone(s),row=W.get(world,e,id),p=S.point(e.point),k=e.actor;
  const status=door(s,e);
  if(e.kind==='knock'){
    check(row.parts.includes('locks')&&e.paid===true&&e.resolved===true);
    row.knocks[key(p)]=world.clock+600;
  }else{
    check(status.hidden&&(e.kind==='touch'&&e.physical===true||
      e.kind==='investigate'&&e.paid===true&&Number.isSafeInteger(e.total)&&e.total>=row.dc));
    (row.revealed[key(p)]??=[]).push(k);
  }
  world.revision++;return world;
}
function junction(s,e,draw){
  const world=structuredClone(s),row=W.get(world,e,id),k=e.actor,u=subject(world,k);
  check(u.place===row.place&&S.has(row.junctions,u.position)&&e.committed===true&&
    Number.isSafeInteger(e.crossing)&&e.crossing>(row.directed[k]??0));
  row.directed[k]=e.crossing;world.revision++;
  return {world,misled:k!==row.caster&&W.affects(row,k,'directions')&&W.coin(draw)};
}
function clearWeb(s,e){
  const n=structuredClone(s),row=W.get(n,e,id),p=S.point(e.point);
  check(web(row,p,n.clock)&&['tear','fire'].includes(e.kind)&&e.resolved===true&&
    !(row.torn[key(p)]?.gone>n.clock));
  const gone=n.clock+(e.kind==='fire'?6:0);
  row.torn[key(p)]={gone,returns:gone+600};
  // Only release a restraint on that step. Adjacent strands remain intact.
  for(const [k,u] of Object.entries(n.units))if(u.place===row.place&&S.same(u.position,p)){
    if(e.kind==='tear')W.release(n,row,k);
    else for(const link of n.effects)if(link.target===k&&link.spell===id&&link.instance===row.instance&&
      link.wardPart==='web')link.until=Math.min(link.until??gone,gone);
  }
  n.revision++;return n;
}
function disperse(s,e){
  const n=structuredClone(s),row=W.get(n,e,id);
  const c=row.clouds?.[e.index];
  check(c&&Number.isInteger(e.index)&&row.parts.includes('cloud')&&Number.isFinite(e.mph)&&e.mph>=10&&
    e.sustained===true&&Number.isSafeInteger(e.since)&&e.since>=c.returns&&s.clock-e.since>=(e.mph>=20?6:24));
  c.returns=n.clock+600;n.revision++;return n;
}
function start(s,e,draw){
  const world=structuredClone(s),row=W.get(world,e,id),k=e.actor,u=subject(world,k),p=u.position;
  check(s.turn.active===k&&u.kind!=='object'&&!u.dead&&u.place===row.place&&row.started[k]!==e.turn);
  const events=[];
  if(W.affects(row,k,'web')&&web(row,p,s.clock)){
    if(row.torn[key(p)]?.gone>s.clock){
      const hit={id:k};damage(world,hit,{type:'fire',...dice(draw,4,2)},{},draw);events.push(hit);
    }
    if(u.hp>0&&!u.dead)events.push(snare(world,row,k,draw));
  }
  if(u.hp>0&&!u.dead&&W.affects(row,k,'cloud')&&row.clouds.some(c=>c.returns<=s.clock&&S.has(c.whole,p))){
    check(typeof u.needsBreath==='boolean');
    const immune=!u.needsBreath||damageImmunities(world,k).includes('poison');
    const result=immune?{passes:true,automatic:true}:save(world,k,'con',row.dc,0,draw);
    if(!result.passes){check(world.turn.actions>0);world.turn.actions--}
    events.push({id:k,save:result});
  }
  check(events.length);row.started[k]=e.turn;world.revision++;return {world,events};
}
function step(s,e,draw){
  const row=W.get(s,e,id),k=e.actor,p=S.point(e.to),u=subject(s,k),from=u.position;
  const t=terrain(s,{...e,point:p});
  if(S.has(row.doors,p))check(!door(s,{...e,point:p}).locked);
  const result=W.step(s,e,row,t.factor,draw),n=result.world;
  if(!S.same(n.units[k].position,p))return result;
  const before=web(row,from,s.clock);
  if(before&&!t.difficult)W.release(n,row,k);
  if(!before&&t.difficult&&s.turn.active===k)result.events.push(snare(n,row,k,draw));
  if(W.affects(row,k,'suggestion')&&S.same(row.suggestion.point,p)){
    check(typeof e.understands==='boolean'&&Number.isInteger(u.saves?.wis));
    const immune=immunities(n,k).has('charmed')||!e.understands;
    const roll=immune?{passes:true,automatic:true}:save(n,k,'wis',row.dc,0,draw);
    result.events.push({id:k,mental:true,save:roll,...(!roll.passes?{order:row.suggestion.order}:{})});
  }
  return result;
}
function mouth(s,e){
  const world=structuredClone(s),row=W.get(world,e,id),m=row.mouths?.[e.index];
  check(m&&Number.isInteger(e.index)&&W.affects(row,e.actor,'mouth')&&!m.done&&
    e.confirmed===true&&m.trigger===e.trigger&&e.sense===m.sense&&e.place===row.place&&
    distance(m.point,S.point(e.point))<=30&&!subject(s,m.object).destroyed);
  if(!m.repeat)m.done=true;
  world.revision++;return {world,message:m.message,voice:row.caster};
}
function push(s,e,draw){
  const row=W.get(s,e,id),k=e.actor,p=subject(s,k).position,g=W.wind(row,k,p);
  check(g&&!web(row,p,s.clock));
  // Multiple simultaneous contacts require ordering by the host. A
  // gust alone must never bypass a locked door or a web event.
  for(let i=1;i<=3;i++){
    const to={...p,[g.axis]:p[g.axis]+i*g.sign};
    check(!web(row,to,s.clock)&&(!S.has(row.doors,to)||!door(s,{...e,point:to}).locked));
  }
  return W.push(s,{...e,feet:5},id,draw);
}
module.exports={...W.rule({id,level:6,range:null,minutes:10,cost:1000,material,inspect,apply}),
  terrain,door,interact,junction,step,start,clearWeb,disperse,mouth,push,speak:(s,e)=>W.speak(s,e,id),
  dispel:(s,e)=>W.dispel(s,e,id),escape:(s,e,draw)=>W.escape(s,e,id,draw)};
