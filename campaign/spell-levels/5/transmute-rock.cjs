// XGE 2014 p. 169. Private surveyed terrain overlays. No inferred floors,
// passages, missing supports, occupants or permanent graph edits.
'use strict';
const {isDeepStrictEqual:equal}=require('node:util');
const {check,choice,subject,sync}=require('../../spell-rulings/host.cjs');
const Recurring=require('../../spell-world/recurring.cjs');
const {key,distance,graph}=require('../../spell-world/geometry.cjs');
const {area}=require('../../spell-world/movement.cjs');
const Path=require('../../spell-world/path.cjs');
const Space=require('../../spell-world/space.cjs');
const {series}=require('../../dm-spell-instant.cjs');
const {abilityCheck}=require('../../spell-support.cjs');
const Roll=require('../../spell-engine/rolls.cjs');
const Conditions=require('../../spell-engine/conditions.cjs');
const {hit}=require('../../spell-rulings/bursts.cjs');
const Circle=require('./circle-of-power.cjs');
const {action}=require('./mislead.cjs');
const id='transmute-rock',level=5,soften='rock-to-mud',harden='mud-to-rock';
const n=Number.isSafeInteger;
const same=(a,b)=>key(a)===key(b);
const has=(cells,p)=>cells.some(c=>same(c,p));
const group=x=>'rock-'+x.caster+'-'+x.instance;
const matches=(x,r)=>x.spell===id&&x.caster===r.caster&&x.instance===r.instance;
const live=(s,x)=>x.spell===id&&x.rock&&!x.suppressed&&Conditions.inTime(s,x);
function supported(s,place){
  check(!s.pendingContacts&&!s.spellPath&&!s.pendingFall&&!s.stride&&n(s.turnNo)&&
    !s.effects.some(x=>x.surface?.place===place)&&!s.shelters&&
    !Object.values(s.areas??{}).some(x=>(!x.place||x.place===place)&&x.spell!==id&&
      (x.onEntry||x.difficult||x.movable||x.barrier)));
}
function inspect(s,a,f,scene){
  supported(s,f.place);
  const {mode,layer,tiles}=a,ceiling=layer==='ceiling';
  check(a.complete===true&&a.stable===true&&f.site.terrainMeasured===true&&
    [soften,harden].includes(mode)&&(layer==='ground'||ceiling&&mode===soften)&&
    Array.isArray(tiles)&&tiles.length&&tiles.length<=64&&new Set(tiles).size===tiles.length);
  const patch=tiles.map(k=>{
    const v=choice(f.site.rockSurvey,k),at=f.aim(v.at,120,true);
    check(v.reviewed===true&&v.layer===layer&&v.nonmagical===true&&n(v.depth)&&v.depth>0&&v.depth<=40);
    if(mode===soften)check(v.material==='rock');
    else check(['mud','quicksand'].includes(v.material)&&v.depth<=10);
    const tile={k,at,depth:v.depth,from:v.material,to:mode===soften?'mud':'soft-stone'};
    if(ceiling){
      const to=f.cell(v.fallsTo);
      check(v.safeFall===true&&at.q===to.q&&at.r===to.r&&at.z>to.z&&scene.ray(at,to)?.clear===true);
      tile.fallsTo=to;
    }
    return tile;
  });
  // Each surveyed cell spans five feet in plan. The independent vertical
  // interval includes the entire layer thickness, not just the cell center.
  const span=axis=>patch.map(t=>t.at[axis]*5);
  const z=span('z');
  check(['q','r'].every(k=>Math.max(...span(k))-Math.min(...span(k))+5<=40)&&
    Math.max(...z)-Math.min(...patch.map(t=>5*t.at.z-t.depth))<=40);
  const cells=patch.map(t=>t.fallsTo??t.at);
  check(new Set(cells.map(key)).size===cells.length&&!s.effects.some(x=>x.spell===id&&x.rock?.place===f.place&&
    x.rock.patch.some(t=>tiles.includes(t.k)||has(cells,t.fallsTo??t.at))));
  const ability=ceiling||mode===harden?'dex':'str';
  const subjects=[];
  for(const k of f.creatures(cells)){
    const u=subject(s,k),contact=choice(a.contacts,k);
    check(typeof contact==='boolean');
    if(!contact)continue;
    check(n(u.saves?.[ability])&&n(u.hp)&&u.hp>=0&&n(u.maxHp)&&u.maxHp>0&&u.hp<=u.maxHp);
    const row={id:k,cover:0};
    if(mode===harden){
      // Being immune to restraint does not settle placement in solid rock.
      check(!Conditions.immunities(s,k).has('restrained')&&!Conditions.prevents(s,k,'restrained',true));
      const landing=choice(a.surfaces,k);
      check(landing.reviewed===true&&landing.safe===true&&landing.unoccupied===true);
      row.position=f.cell(landing.at);
      check(!has(cells,row.position)&&distance(u.position,row.position)===5&&
        f.map.edge(u.position,row.position)?.walk===true&&
        !Space.blocked({...s,walls:s.walls??{}},f.place,u.position,row.position));
    }
    subjects.push(row);
  }
  if(mode===harden&&subjects.length)check(Space.land(s,s.revision,f.place,subjects).arrived);
  return {mode,layer,place:f.place,patch,cells,subjects};
}
function restraint(s,src,target){
  return s.effects.find(x=>matches(x,src)&&x.target===target&&x.condition==='restrained');
}
function score(s,src,target,scene,draw){
  const stone=src.rock.mode===harden,ability=stone?'dex':'str',u=subject(s,target);
  check(n(u.saves?.[ability]));
  const {save}=Circle.save(s,scene,target,{key:ability,dc:src.dc,cover:0,magical:true,half:false,causes:['restrained']},draw);
  const immune=Conditions.immunities(s,target).has('restrained')||Conditions.prevents(s,target,'restrained',true);
  if(!save.passes&&!immune&&!restraint(s,src,target)){
    const conditionId=group(src)+'-'+target;
    s.effects.push({spell:id,instance:src.instance,caster:src.caster,rank:src.rank,target,
      start:s.clock,until:null,concentration:false,condition:'restrained',conditionId,
      ...(stone?{shell:{hp:25,maxHp:25,ac:15,immune:['poison','psychic']}}:{})});
    check(Conditions.unique(s,target,conditionId));
  }
  return {id:target,save,immune};
}
function create(s,src,data,draw,scene){
  const {subjects,...rock}=structuredClone(data);
  const frame={...scene,revision:s.revision},name=group(src);
  Object.assign(src,{target:'@'+rock.place+'/'+name,until:null,concentration:false,rock});
  s.effects.push(src);
  if(rock.layer==='ceiling'){
    s.last.local.events=hit(s,src,subjects,'dex','bludgeoning',4,8,src.dc,draw,frame);
    return;
  }
  if(rock.mode===soften){
    s.areas??={};
    check(!Object.hasOwn(s.areas,name));
    s.areas[name]={...area(rock.cells,{onEntry:true}),place:rock.place,spell:id,ended:{}};
  }
  const events=subjects.map(({id})=>score(s,src,id,frame,draw));
  if(rock.mode===harden){
    const arrivals=subjects.filter((x,i)=>events[i].save.passes);
    if(arrivals.length){
      const moved=Space.land(s,s.revision,rock.place,arrivals);check(moved.arrived);
      for(const {id} of arrivals)s.units[id].position=moved.state.units[id].position;
    }
  }
  s.last.local.events=events;
}
const base=Recurring.rule({id,level,range:120,material:'clay-and-water',inspect,create});
function handler(lookup){
  const h=base.handler(lookup);
  return Object.freeze({...h,spec(row){
    check(row.source==='xge'&&row.page===169&&equal(row.duration,[['permanent',null,null]])&&
      equal(row.saves,['strength','dexterity'])&&equal(row.damageTypes,['bludgeoning']));
    return h.spec(row);
  }});
}
// Effective material at a surveyed tile. Do not overwrite the underlying
// geology, which must survive removal of this one spell.
function terrain(s,place,tile){
  const site=choice(s.places,place),raw=choice(site.rockSurvey,tile);
  check(site.authorized===true&&raw.reviewed===true);
  const patches=s.effects.filter(x=>live(s,x)&&x.rock.place===place).flatMap(x=>x.rock.patch).filter(t=>t.k===tile);
  check(patches.length<=1);
  if(!patches.length)return {at:{...raw.at},material:raw.material,depth:raw.depth};
  const t=patches[0];
  check(same(t.at,raw.at)&&t.depth===raw.depth&&t.from===raw.material);
  return {at:{...(t.fallsTo??t.at)},material:t.to,depth:t.depth};
}
function source(s,e,contact=false){
  sync(s,e);
  const src=s.effects.find(x=>live(s,x)&&matches(x,e));
  check(src&&e.reviewed===true&&s.turnNo===e.turn&&s.units[e.actor].place===src.rock.place&&
    s.places[src.rock.place].authorized===true&&!s.interrupt&&!s.pending&&!s.review&&!s.turn.prompt&&
    !s.pendingFall&&(contact||!s.pendingContacts&&!s.spellPath)&&!s.focusSave);
  for(const t of src.rock.patch)terrain(s,src.rock.place,t.k);
  return src;
}
function mud(s,e,scene){
  const src=source(s,e),g=src.rock;
  supported(s,g.place);
  check(g.mode===soften&&g.layer==='ground'&&s.turn.active===e.actor&&e.grounded===true&&
    scene.id===g.place&&scene.revision===s.revision&&s.areas[group(src)]?.spell===id);
  return src;
}
// One authorized walking edge. This wraps the real path reducer and
// consumes only this source's first-entry contact. Mixing contacts needs
// the outer scheduler and is deliberately refused.
function step(s,e,scene,draw){
  const src=mud(s,e,scene),u=s.units[e.actor],place=u.place,site=s.places[place],to=e.to;
  const map=graph(site),edge=map.edge(u.position,to);
  check(Conditions.traits(s,e.actor).canMove&&edge?.walk&&edge.feet===5&&e.open===true&&
    !Object.entries(s.areas).some(([k,v])=>k!==group(src)&&v.place===place&&has(v.cells,to)));
  const slowed=has(src.rock.cells,to);
  check(!slowed||!Conditions.active(s,e.actor,'freedom-of-movement'));
  const links=slowed?site.links.map(l=>same(l.from,u.position)&&same(l.to,to)?{...l,feet:20}:l):site.links;
  const {world,events}=Path.run(s,{cells:site.cells,links},{revision:s.revision,kind:'walk',subject:e.actor,path:[to]});
  if(!events.length)return world;
  const event=events[0];
  check(events.length===1&&event.area===group(src)&&event.reason==='enter'&&!has(src.rock.cells,u.position));
  return contact(world,{...e,revision:world.revision},{...scene,revision:world.revision},draw);
}
// The outer movement owner can also deliver an actual pending entry from
// a forced path, including movement on another creature's turn.
function contact(world,e,scene,draw){
  const src=source(world,e,true),tag=group(src),event=world.pendingContacts?.[0];
  check(src.rock.mode===soften&&src.rock.layer==='ground'&&e.grounded===true&&
    event?.reason==='enter'&&event.area===tag&&event.subject===e.actor&&event.turn===e.turn&&
    world.areas[tag]?.entered[e.actor]===e.turn&&has(src.rock.cells,world.units[e.actor].position)&&
    scene.id===src.rock.place&&scene.revision===world.revision);
  return Path.commitContact(world,world.revision,(next,contact,die)=>{
    const rolls=[],result=score(next,src,contact.subject,{...scene,revision:next.revision},series(rolls,die));
    next.lastRock={reason:'enter',rolls,result};return [result];
  },draw).world;
}
function endTurn(s,e,scene,draw){
  const src=mud(s,e,scene),tag=group(src);
  check(has(src.rock.cells,s.units[e.actor].position)&&s.areas[tag].ended[e.actor]!==s.turnNo);
  const next=structuredClone(s),rolls=[];
  next.areas[tag].ended[e.actor]=s.turnNo;
  const result=score(next,src,e.actor,scene,series(rolls,draw));
  next.lastRock={reason:'end',rolls,result};next.revision++;
  return next;
}
function unbind(s,row){
  const idx=s.effects.indexOf(row);
  check(idx>=0&&Conditions.unique(s,row.target,row.conditionId));
  s.effects.splice(idx,1);
}
function pullFree(s,e){
  const src=source(s,e),next=action(s,e);
  check(src.rock.mode===soften&&src.rock.layer==='ground');
  const row=restraint(next,src,e.actor);
  check(row&&!row.shell);
  unbind(next,row);
  return next;
}
// One separately measured shell per trapped creature. Freeing a creature
// does not open a new walking edge or remove the remaining terrain.
function breakRock(s,e,draw){
  const src=source(s,e),a=s.units[e.actor],v=subject(s,e.target),place=a.place;
  check(src.rock.mode===harden&&v.place===place&&e.accessible===true&&e.safe===true&&
    has(src.rock.cells,v.position));
  if(e.actor!==e.target){
    check(distance(a.position,v.position)===5&&graph(s.places[place]).edge(a.position,v.position)?.spread&&
      !Space.blocked({...s,walls:s.walls??{}},place,a.position,v.position,'ray'));
  }
  const next=action(s,e),row=restraint(next,src,e.target);
  check(row?.shell?.hp>0);
  const rolls=[],roll=series(rolls,draw),event={target:e.target,rolls,method:e.method};
  if(e.method==='force'){
    check(n(a.checks?.str));
    event.check=abilityCheck(next,e.actor,{ability:'str',mod:a.checks.str,dc:20,
      guidance:e.guidance,fearInSight:e.fearInSight},roll);
    if(event.check.passes)unbind(next,row);
  }else{
    // Damage event already resolved against the shell by the trusted
    // encounter reader. No second attack, roll or party action elsewhere.
    const x=e.impact;
    check(e.method==='impact'&&x?.reviewed===true&&x.closed===true&&x.actor===e.actor&&
      x.stamp===e.stamp&&x.revision===e.revision&&x.conditionId===row.conditionId&&
      n(x.total)&&typeof x.miss==='boolean'&&n(x.amount)&&x.amount>=0&&
      ['acid','bludgeoning','cold','fire','force','lightning','necrotic','piercing','poison',
        'psychic','radiant','slashing','thunder'].includes(x.type));
    event.hit=!x.miss&&x.total>=row.shell.ac;
    if(event.hit){
      event.delta=Roll.damage(row.shell,[{type:x.type,sum:x.amount}]);
      row.shell.hp=event.delta.afterHP;
      if(!row.shell.hp)unbind(next,row);
    }
  }
  event.freed=!restraint(next,src,e.target);next.lastRock=event;
  return next;
}
// Hook only after a reviewed dispel of this exact source. The host must
// assess the original volume before restoring it, including any occupants.
function remove(s,e){
  const src=source(s,e);
  check(e.dispelled===true&&e.safe===true);
  const next=structuredClone(s);
  next.effects=next.effects.filter(x=>!matches(x,src));
  if(src.rock.layer==='ground'&&src.rock.mode===soften){
    check(next.areas[group(src)]?.spell===id);delete next.areas[group(src)];
  }
  next.revision++;return next;
}
module.exports=Object.freeze({id,level,handler,terrain,step,contact,endTurn,pullFree,breakRock,remove});
