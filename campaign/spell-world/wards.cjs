// Private site decisions. The field reader alone owns clock, grant, action,
// interruption and material payment. Rebind the same reviewed selection at
// completion even if time advanced or a reaction reply changed the revision.
'use strict';
const {isDeepStrictEqual:equal}=require('node:util');
const {check,choice,subject,sync,valid}=require('../spell-rulings/host.cjs');
const {completed}=require('../spell-engine/completion.cjs');
const {traits,immunities}=require('../spell-engine/conditions.cjs');
const {save}=require('../spell-engine/saves.cjs');
const freedom=require('../spell-levels/4/freedom-of-movement.cjs');
const Z=require('./zones.cjs');
const {abilityCheck}=require('../spell-support.cjs');
const {location}=require('./relocation.cjs');
const {graph,key,distance}=require('./geometry.cjs');
const S=require('./surfaces.cjs');
const ref=instance=>'ward-'+instance;
const day=86400;
const item=(id,minCopper=0,consume=false)=>({id,minCopper,consume,quantity:1});
function rule({id,source='phb',level,range,minutes=0,seconds=day,focus=false,ritual=false,
  cost=0,material,inspect,apply}){
  function handler(lookup,variant={}){
    const m=typeof material==='function'?material(variant):material;
    function spec(row){
      check(row.id===id&&row.source===source&&row.level===level&&row.range[2]===range&&
        equal(row.casting,minutes?[[minutes,'minute']]:[[1,'action']])&&
        row.tags.includes('concentration')===focus&&row.tags.includes('ritual')===ritual&&
        row.components.join('')===(m?'VSM':'VS')&&(row.costCp??0)===cost);
      const component={verbal:true,somatic:true};
      if(m)component.material=structuredClone(m);
      return {local:true,component,target:{kind:'local'},focus,seconds};
    }
    function review(s,q,scene,dc){
      sync(s,{actor:q.actor,revision:q.revision,stamp:s.sceneStamp});
      check(q.actor===s.turn.active&&q.id===id&&valid(q.decision)&&equal(q.targets,[])&&
        ['point','condition','boost','ready'].every(k=>!Object.hasOwn(q,k))&&
        Number.isInteger(q.rank)&&q.rank>=level&&q.rank<=7&&Number.isSafeInteger(dc)&&dc>0);
      const a=choice(lookup(s,q.actor),q.decision);
      check(equal(a.subjects,[]));
      const f=S.frame(s,q,scene,a,range),facts=inspect(s,a,f,variant,scene);
      const {revision,...terms}=a;
      const reference=S.hash([terms,s.units[q.actor].position,scene.id,dc,variant]);
      const seal=S.hash([reference,s.clock,facts]);
      return {facts,reference,seal};
    }
    function bind(s,q,scene,components,grant,debit){
      check(grant.id===id&&grant.rank===q.rank&&grant.pool===debit.pool);
      const {reference,seal}=review(s,q,scene,grant.dc);
      return {result:{ids:[],dc:grant.dc,reference,seal,
        material:components.items?.map(x=>x.itemId)??[]}};
    }
    function finish(before,after,scene,result,draw){
      const c=completed(before,after);
      if(!c)return after;
      check(c.id===id&&equal(c.targets,[])&&equal(result.ids,c.targets)&&!after.last.local&&
        after.sceneStamp===before.sceneStamp&&after.clock>=before.clock);
      const q={...after.last.choice,revision:before.revision};
      const s={...after,revision:before.revision};
      const {facts,reference,seal}=review(s,q,scene,result.dc);
      check(reference===result.reference&&seal===result.seal);
      const n=structuredClone(after);
      const row={spell:id,instance:c.instance,place:subject(s,c.actor).place,caster:c.actor,rank:c.rank,
        dc:result.dc,start:n.clock,until:n.clock+seconds};
      const die=sides=>{
        const value=draw(sides,n.last.rolls.length);
        check(Number.isSafeInteger(value)&&value>=1&&value<=sides);
        n.last.rolls.push({sides,value});return value;
      };
      n.last.local={id,instance:c.instance};
      apply(n,row,structuredClone(facts),die,result.material);
      check(equal(n.casters,after.casters)&&equal(n.turn,after.turn));
      return n;
    }
    return {id,level,kind:'local-effect',spec,bind,finish};
  }
  return {id,level,handler,spec:row=>handler(()=>({})).spec(row)};
}
function install(s,row,data){
  check(!Object.hasOwn(s.wards??={},ref(row.instance)));
  s.wards[ref(row.instance)]=Object.assign(row,data);
}
const live=(s,row)=>!row.suppressed&&row.start<=s.clock&&(row.until===null||row.until>s.clock);
function get(s,e,id,expired=false){
  sync(s,e);
  check(e.reviewed===true&&Number.isSafeInteger(e.instance)&&e.instance>0&&e.turn===s.turnNo&&
    !s.review&&!s.pending&&!s.interrupt&&!s.pendingFall&&!s.pendingContacts&&!s.turn.prompt);
  const row=choice(s.wards,ref(e.instance));
  location(s,row.place);
  check(row.instance===e.instance&&row.spell===id&&(expired?row.until!==null&&row.until<=s.clock:live(s,row)));
  return row;
}
function inside(row,p){
  return row.floor.some(c=>c.q===p.q&&c.r===p.r&&(p.z??0)>=c.z&&5*((p.z??0)-c.z)<row.height);
}
function cells(list,f,cap=1600){
  check(Array.isArray(list)&&list.length<=cap);
  const points=list.map(f.cell);check(points.length===new Set(points.map(key)).size);
  return points;
}
function floor(s,a,f,cap){
  const points=cells(a.floor,f,cap);
  const from=subject(s,a.actor).position;
  check(points.length&&a.floorApproved===true&&points.some(p=>distance(from,p)<=5&&
    (S.same(from,p)||f.map.edge(from,p)?.walk)));
  return points;
}
function types(list){
  check(Array.isArray(list)&&list.length&&new Set(list).size===list.length&&
    list.every(t=>['celestial','elemental','fey','fiend','undead'].includes(t)));
  return list.slice();
}
function action(s,k,dc,ability,e,draw){
  const u=subject(s,k);
  check(s.turn.active===k&&s.turn.actions>0&&traits(s,k).canAct&&Number.isSafeInteger(u.mods?.[ability]));
  s.turn.actions--;
  return abilityCheck(s,k,{dc,ability,mod:u.mods[ability],fearInSight:e.fearInSight,guidance:e.guidance},draw);
}
module.exports={day,ref,item,rule,install,live,get,inside,cells,floor,types,action};

// The setting owns its calendar. A confirmed daily casting records a
// streak only at completion. Replaying a day cannot increment it twice.
function sequence(s,identity,threshold){
  const c=s.wardCalendar;
  if(!c)return null;
  check(c.reviewed===true&&Number.isSafeInteger(c.day)&&c.day>=0&&Number.isInteger(c.yearDays)&&
    c.yearDays>0&&c.validThrough>=s.clock);
  const name=S.hash(identity),prior=s.wardDays?.[name];
  if(prior)check(Number.isSafeInteger(prior.day)&&prior.day<=c.day&&Number.isSafeInteger(prior.count)&&prior.count>0);
  const count=!prior||prior.day<c.day-1?1:prior.count+Number(prior.day!==c.day);
  return {name,day:c.day,count,complete:count>=(threshold??c.yearDays)};
}
function record(s,row,seq){
  if(!seq)return;
  (s.wardDays??={})[seq.name]={day:seq.day,count:seq.count};
  if(seq.complete)row.until=null;
}
function allies(s,a){
  check(Array.isArray(a.friends)&&new Set(a.friends).size===a.friends.length&&typeof a.password==='boolean');
  for(const k of a.friends)check(subject(s,k).kind!=='object');
  return {friends:a.friends.slice(),password:a.password};
}
function speak(s,e,id){
  const row=get(s,e,id);
  check(row.password&&e.verifiedWord===true&&traits(s,e.actor).canSpeak&&!row.friends.includes(e.actor));
  const n=structuredClone(s);n.wards[ref(e.instance)].friends.push(e.actor);
  release(n,row,e.actor);n.revision++;return n;
}
function dispel(s,e,id){
  const row=get(s,e,id);
  check(e.succeeded===true&&valid(e.effect)&&row.parts.includes(e.effect));
  const n=structuredClone(s),t=n.wards[ref(e.instance)];
  t.parts=t.parts.filter(name=>name!==e.effect);
  n.effects=n.effects.filter(x=>!matches(x,row)||x.wardPart!==e.effect);
  if(!t.parts.length)delete n.wards[ref(e.instance)];
  n.revision++;return n;
}
Object.assign(module.exports,{sequence,record,allies,speak,dispel});

// Magic on a named part stays separate from the long-lived site record.
// An ordinary timed effect supplies the restraint to the existing readers.
function matches(x,row){
  return x.wardPart&&x.spell===row.spell&&x.instance===row.instance&&x.caster===row.caster;
}
function release(s,row,k){
  s.effects=s.effects.filter(x=>!matches(x,row)||x.target!==k);
}
function affects(row,k,part){
  return row.parts.includes(part)&&!row.friends.includes(k)&&!row.exempt?.[part]?.includes(k);
}
function trap(s,row,k,part,ability,draw){
  const u=subject(s,k);
  check(u.place===row.place&&!u.dead&&u.kind!=='object'&&Number.isInteger(u.saves?.[ability])&&
    affects(row,k,part));
  const roll=save(s,k,ability,row.dc,0,draw);
  if(!roll.passes&&!immunities(s,k).has('restrained')&&!freedom.active(s,k)&&
    !s.effects.some(x=>matches(x,row)&&x.target===k)){
    const {spell,caster,instance,rank,until}=row;
    s.effects.push({spell,caster,instance,rank,until,start:s.clock,concentration:false,target:k,
      magical:true,condition:'restrained',conditionId:ref(instance)+'-'+k,wardPart:part});
  }
  return {id:k,save:roll};
}
function escape(s,e,id,draw){
  const world=structuredClone(s),row=get(world,e,id);
  check(world.effects.some(x=>matches(x,row)&&x.target===e.actor&&!x.suppressed));
  const result=action(world,e.actor,row.dc,'str',e,draw);
  if(result.passes)release(world,row,e.actor);
  world.revision++;return {world,result};
}
function step(s,e,row,factor,draw){
  const k=e.actor,u=subject(s,k),place=u.place,site=location(s,place);
  const link=site.links.find(x=>S.same(x.from,u.position)&&S.same(x.to,e.to));
  check(row.place===place&&link?.walk&&link.feet===5&&[1,2,3,4].includes(factor));
  // Isolated one-cell steps only. If another source owns a contact, the
  // host must arbitrate order and overlapping costs before movement.
  check(!S.active(s,place).length&&!Object.values(s.wards).some(t=>t!==row&&
    t.place===place&&t.parts&&live(s,t)&&inside(t,e.to)));
  let adjusted=s;
  if(e.kind==='walk'&&factor>1&&!freedom.active(s,k)){
    const rough=Object.values(s.areas??{}).some(t=>S.here(t,place)&&t.difficult&&S.has(t.cells,e.to));
    check(!rough||factor===2);
    if(!rough){
      const links=site.links.map(x=>x===link?{...x,feet:5*factor}:x);
      adjusted={...s,places:{...s.places,[place]:{...site,links}}};
    }
  }
  const result=Z.step(adjusted,e,draw);
  if(adjusted!==s)result.world.places[place]=structuredClone(site);
  return result;
}
Object.assign(module.exports,{affects,release,trap,escape,step});

// A fixed cardinal gust occupies two adjacent 5-foot lanes. Clip only
// at measured boundaries and at obstructions supplied by the site graph.
function gusts(f,floor,items,count){
  check(Array.isArray(items)&&items.length===count);
  const used=new Set();
  return items.map(({anchor,axis,sign})=>{
    const start=f.cell(anchor);
    check(['q','r'].includes(axis)&&[-1,1].includes(sign));
    const cells=[];
    for(let side=0;side<2;side++){
      for(let i=0;i<12;i++){
        const p=S.offset(start,axis==='q'?sign*i:side,axis==='r'?sign*i:side);
        if(!S.has(floor,p)||i&&!f.map.edge(cells.at(-1),p)?.spread)break;
        check(!used.has(key(p)));used.add(key(p));cells.push(p);
      }
    }
    check(cells.length&&S.has(cells,start));
    return {cells,axis,sign};
  });
}
function wind(row,k,p){
  return affects(row,k,'gust')&&row.gusts.find(g=>S.has(g.cells,p));
}
function push(s,e,id,draw){
  let world=structuredClone(s);
  const row=get(world,e,id),k=e.actor,u=subject(world,k),g=wind(row,k,u.position);
  check(g&&s.turn.active===k&&u.place===row.place&&u.kind!=='object'&&!u.dead&&
    Number.isInteger(u.saves?.str)&&e.phase==='start'&&(row.pushed??={})[k]!==e.turn);
  row.pushed[k]=e.turn;world.revision++;
  const result=save(world,k,'str',row.dc,0,draw);
  if(!result.passes){
    for(let i=0;i<3;i++){
      const from=world.units[k].position,to={...from,[g.axis]:from[g.axis]+g.sign};
      const site=S.geometry(world,row.place);
      if(!site.links.some(x=>x.walk&&S.same(x.from,from)&&S.same(x.to,to))||
        Object.values(world.units).some(t=>t.occupies!==false&&t.place===row.place&&S.same(t.position,to)))break;
      check(!Object.values(world.wards).some(t=>t!==world.wards[ref(e.instance)]&&t.parts&&
        t.place===row.place&&live(world,t)&&inside(t,to)));
      const out=step(world,{...e,revision:world.revision,kind:'forced',to},world.wards[ref(e.instance)],1,draw);
      check(!out.events.length&&!out.world.pendingContacts&&!out.world.pendingFall);
      world=out.world;
    }
  }
  return {world,result};
}
function flames(s,row,draw){
  const doused=[];
  for(const [id,u] of Object.entries(s.units)){
    if(u.place!==row.place||u.kind!=='object'||!u.burning||u.destroyed)continue;
    const owner=u.heldBy??u.carriedBy??u.wornBy;
    const p=owner?subject(s,owner):u;
    if(p.place!==row.place||!wind(row,owner??id,p.position))continue;
    check(typeof u.exposed==='boolean');
    if(u.exposed||coin(draw)){u.burning=false;doused.push(id)}
  }
  return doused;
}
function coin(draw){
  const n=draw(2);check([1,2].includes(n));return n===1;
}
Object.assign(module.exports,{gusts,wind,push,flames,coin});
