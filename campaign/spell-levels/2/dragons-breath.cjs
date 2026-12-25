'use strict';
// XGE p. 154. The caster lends the recipient a breath action, keeping
// concentration and the original save DC. Transformation uses the same
// measured cone, with its own timing and formula.
const {isDeepStrictEqual:equal}=require('node:util');
const {named,series,World,Conditions,check}=require('../../dm-spell-instant.cjs');
const {sync}=require('../../spell-rulings/host.cjs');
const {completed}=require('../../spell-engine/completion.cjs');
const {measured}=require('../4/aura-of-life.cjs');
const {ledger}=require('../shared/bonus.cjs');
const Saves=require('../../spell-engine/saves.cjs');
const Links=require('../../spell-engine/links.cjs');
const Timing=require('../../../game/spell-timing.js');
const integer=Number.isSafeInteger;
function body(s,scene,k){
  const row=measured(s,scene,k),u=s.units[k];
  check(row.kind==='creature'&&u.kind!=='object'&&u.place===scene.id&&
    u.occupies!==false&&(u.width??1)===1);
  return row;
}
function breath({id,level,material,types,size,formula}){
  const self=level===7;
  const target=self?{kind:'self',range:0}:{kind:'creature',range:5,sight:false};
  function spec(row){
    check(row.id===id&&row.level===level&&equal(row.casting,[[1,'bonus']])&&
      equal(row.range,['point',self?'self':'touch',null])&&row.tags.includes('concentration')&&
      equal(row.components,['V','S','M'])&&!row.consumes&&row.costCp===material.minCopper&&
      equal(row.duration,[['timed','minute',1]])&&equal(row.saves,['dexterity'])&&equal(row.damageTypes,types));
    return {local:true,component:{verbal:true,somatic:true,material:{...material}},
      target:{...target},seconds:60,focus:true};
  }
  function active(s,actor){
    return s.effects.find(e=>e.spell===id&&e.target===actor&&e.concentration&&
      !e.suppressed&&Conditions.inTime(s,e));
  }
  function cone(s,scene,actor,point,{rank,dc,type}){
    const origin=body(s,scene,actor).position;
    const marker=World.bind(scene,actor,{kind:'point',range:5,sight:false},[],point).point;
    const direction={q:marker.q-origin.q,r:marker.r-origin.r};
    check(marker.z===(origin.z??0)&&Math.abs(direction.q)+Math.abs(direction.r)===1&&
      types.includes(type)&&integer(rank)&&rank>=level&&rank<=7&&integer(dc)&&dc>0);
    const area={shape:'cone',size,direction};
    const frame=World.bind(scene,actor,{kind:'point',range:0,sight:false,area},[],origin);
    const result={ids:[],cover:[],cells:frame.result.cells};
    for(const [i,k] of frame.result.ids.entries()){
      body(s,scene,k);
      if(s.units[k].dead)continue;
      result.ids.push(k);result.cover.push(frame.result.cover[i]);
    }
    const effect={dc,save:{ability:'dex',half:true},damage:{type,...formula(rank)}};
    Saves.validate(s,{id,actor,rank},effect,result);
    return {marker,positions:frame.positions,result,effect,
      auras:Saves.hasAuras(s)?Saves.measure(s,effect,result,scene):null};
  }
  function resolve(s,scene,link,selection,die){
    if(!selection?.result.ids.length)return [];
    return Saves.apply(s,{id,actor:link.target,rank:link.rank},selection.effect,selection.result,die,scene);
  }
  function inspect(s,q,scene,dc){
    const a=named(s,q);
    check(q.id===id&&q.actor===s.turn.active&&integer(q.rank)&&q.rank>=level&&q.rank<=7&&
      !['point','condition','ready'].some(k=>Object.hasOwn(q,k))&&integer(dc)&&dc>0&&
      integer(s.clock)&&s.clock>=0&&integer(s.clock+60)&&integer(s.turnNo)&&s.turnNo>=0);
    const frame=World.bind(scene,q.actor,target,q.targets);
    const recipient=frame.result.ids[0],row=body(s,scene,recipient),u=s.units[recipient];
    body(s,scene,q.actor);
    check(!u.dead&&!s.effects.some(e=>e.spell===id&&e.target===recipient&&e.caster!==q.actor&&
      Conditions.inTime(s,e)));
    if(!self)check(a.recipient===recipient&&row.willing===true&&u.willing!==false&&u.hasMouth===true);
    const type=self?'force':a.element;
    check(types.includes(type));
    // A null marker explicitly declines the immediate exhalation.
    const initial=self&&a.point!==null?cone(s,scene,q.actor,a.point,{rank:q.rank,type,dc}):null;
    return {ids:[...q.targets],recipient,type,dc,initial,positions:frame.positions,scene:scene.id,
      stamp:s.sceneStamp,turn:s.turnNo,start:s.clock};
  }
  function bind(s,q,scene,components,grant,debit){
    check(s.revision===q.revision&&grant.id===id&&grant.rank===q.rank&&grant.pool===debit.pool);
    const binding={result:inspect(s,q,scene,grant.dc)};
    if(material.minCopper){
      const item=s.casters[q.actor].components.items.find(x=>x.id===components.itemId);
      check(components.method==='item'&&item?.owner===q.actor&&item.type===material.id&&
        item.copper>=material.minCopper&&item.quantity>0);
      binding.copper=item.copper;
    }
    return binding;
  }
  function finish(before,after,scene,result,draw){
    const c=completed(before,after);
    check(c?.id===id&&!after.last.local&&before.clock===after.clock&&equal(before.units,after.units)&&
      equal(result,inspect(before,after.last.choice,scene,result.dc))&&
      !after.effects.some(e=>e.caster===c.actor&&e.concentration&&Conditions.inTime(after,e)));
    const n=structuredClone({...after,revision:before.revision});
    const link={spell:id,target:result.recipient,caster:c.actor,instance:c.instance,rank:c.rank,
      concentration:true,start:n.clock,until:n.clock+60,castTurn:result.turn,dc:result.dc,type:result.type};
    n.effects.push(link);
    n.last.events=resolve(n,scene,link,result.initial,series(n.last.rolls,draw));
    n.last.local={id,instance:c.instance};
    n.revision=after.revision;
    return n;
  }
  function aim(s,scene,e){
    sync(s,e);
    const {actor,turn,instance,point}=e,link=active(s,actor);
    check(link&&link.instance===instance&&e.reviewed===true&&actor===s.turn.active&&
      integer(turn)&&turn===s.turnNo&&turn>=link.castTurn&&
      Object.keys(e).every(k=>['reviewed','stamp','revision','actor','turn','instance','point'].includes(k))&&
      !s.units[actor].dead&&Conditions.traits(s,actor).canAct&&!s.focusSave&&!s.pending&&!s.review&&
      !s.interrupt&&!s.pendingFall&&!s.travelPending&&!s.pendingContacts&&!s.spellPath&&!s.turn.prompt);
    if(self)check(s.turn.bonus===true&&turn>(link.usedTurn??link.castTurn));
    else check(s.turn.actions>0&&s.units[actor].hasMouth===true);
    return cone(s,scene,actor,point,link);
  }
  function use(s,scene,e,draw){
    const selection=aim(s,scene,e),n=structuredClone(s),link=active(n,e.actor);
    // Activating an existing effect never sets the bonus-spell cast flag.
    if(self){n.turn.bonus=false;link.usedTurn=e.turn}
    else n.turn=Timing.use(n.turn,e.actor,'action',0);
    const {die,rolls}=ledger(draw);
    const events=resolve(n,scene,link,selection,die);
    n.lastBreath={id,actor:e.actor,instance:e.instance,events,rolls};
    n.revision++;
    return Links.reconcile(s,n);
  }
  return {id,level,kind:'local-effect',spec,bind,finish,active,aim,use};
}
module.exports=Object.freeze({...breath({id:'dragons-breath',level:2,size:15,material:{id:'hot-pepper'},
  types:['acid','cold','fire','lightning','poison'],formula:rank=>({count:rank+1,sides:6})}),breath});
