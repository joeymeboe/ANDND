'use strict';
// PHB 2014 211, 230, 236, 260, 267, 276, 282. A private offer supplies
// approved displays and physical permissions. A client supplies only its key.
const {isDeepStrictEqual:equal}=require('node:util');
const {handler,effect}=require('../../spell-rulings/routes.cjs');
const {check,sync,stamp,valid}=require('../../spell-rulings/host.cjs');
const {text}=require('../../spell-rulings/knowledge.cjs');
const {inTime}=require('../../spell-engine/conditions.cjs');
const {action}=require('../../spell-levels/5/mislead.cjs');
const {aim,object,record,anchor,due,trigger,stageTrigger,cue,lights,image,move,interact,inspect,view,illumination,reconcile}=
  require('./world-sensory-scenes.cjs');
const int=Number.isSafeInteger;
function row(id,page,level,range,components,seconds,focus=false,material=null){
  return Object.freeze({id,source:'phb',page,level,template:'world-sensory',range,components,seconds,focus,material});
}
const definitions=Object.freeze([
  row('dancing-lights',230,0,120,'VSM',60,true,'phosphorus-or-wychwood-or-glowworm'),
  row('druidcraft',236,0,30,'VS',0),
  row('minor-illusion',260,0,30,'SM',60,false,'fleece'),
  row('prestidigitation',267,0,10,'VS',3600),
  row('thaumaturgy',282,0,30,'V',60),
  row('silent-image',276,1,60,'VSM',600,true,'fleece'),
  row('alarm',211,1,30,'VSM',28800,false,'bell-and-silver-wire')
]);
const limited=new Set(['prestidigitation','thaumaturgy']);
const minor='minor-illusion';

function item(input,d){
  const {s,o}=input,u=object(input,d.range);
  check(o.accessible===true&&stamp(u.instance)&&
    Object.values(s.units).filter(t=>t.kind==='object'&&t.instance===u.instance).length===1);
  return u;
}
function trick(input,d){
  const {o,s,q,unit,scene}=input,{mode}=o;
  const hand=d.id==='prestidigitation',nature=d.id==='druidcraft';
  const point=()=>aim(s,scene,q.actor,o.at,d.range);
  const ref=()=>({object:o.object,objectInstance:o.objectInstance});
  if((nature||hand)&&mode==='flame'){
    const u=item(input,d);
    check(['torch','candle','campfire'].includes(u.type)&&u.normalFlame===true&&
      typeof o.ignite==='boolean'&&u.burning===!o.ignite);
    if(o.ignite)check(u.flammable===true&&o.fuelReviewed===true);
    else check(stamp(u.flameSerial));
    return {instant:true,mode,...ref(),burning:o.ignite};
  }
  if((nature||hand)&&mode==='sensory'){
    check(o.harmless===true&&o.sensoryReviewed===true&&['look','sound','scent','touch'].includes(o.channel));
    if(nature)check(o.fitsFiveFootCube===true);
    return {instant:true,mode,at:point(),[o.channel]:text(o.cue)};
  }
  if(nature){
    if(mode==='forecast'){
      check(o.weatherReviewed===true&&o.hours===24&&o.location===o.place);
      return {instant:true,mode,at:{...unit.position},look:text(o.cue),seconds:6};
    }
    const u=item(input,d);
    const changes={flower:'blooming','seed-pod':'open',bud:'blossoming'};
    check(mode==='bloom'&&Object.hasOwn(changes,u.type)&&u.closed===true&&u.alive===true);
    return {instant:true,mode,...ref(),growth:changes[u.type]};
  }
  if(hand){
    if(mode==='trinket-or-image'){
      check(o.palmSized===true&&o.harmless===true&&['trinket','image'].includes(o.form)&&
        (o.form!=='trinket'||o.nonmagical===true)&&int(s.turnNo)&&int(o.nextTurn)&&o.nextTurn>s.turnNo);
      return {mode,form:o.form,look:text(o.cue),through:o.nextTurn,at:{...unit.position}};
    }
    const u=item(input,d);
    if(mode==='mark'){
      check(['color','symbol','mark'].includes(o.form));
      return {mode,...ref(),look:text(o.cue),form:o.form};
    }
    if(mode==='clean-or-soil'){
      check(Number.isFinite(u.cubicFeet)&&u.cubicFeet>0&&u.cubicFeet<=1&&
        typeof o.clean==='boolean'&&u.clean===!o.clean);
      return {instant:true,mode,...ref(),clean:o.clean};
    }
    check(mode==='temperature-or-flavor'&&u.alive===false&&Number.isFinite(u.cubicFeet)&&
      u.cubicFeet>0&&u.cubicFeet<=1&&['chill','warm','flavor'].includes(o.change));
    return {mode,...ref(),change:o.change,...o.change==='flavor'?{flavor:text(o.cue)}:{}};
  }
  check(d.id==='thaumaturgy');
  if(mode==='voice')return {mode,volume:3,at:{...unit.position}};
  if(mode==='eyes')return {mode,look:text(o.cue),at:{...unit.position}};
  if(mode==='sound'){
    check(o.soundReviewed===true);
    return {instant:true,mode,at:point(),sound:text(o.cue)};
  }
  if(mode==='tremor'){
    check(o.harmless===true);
    return {mode,at:point(),touch:text(o.cue)};
  }
  if(mode==='flame'){
    const u=item(input,d);
    check(['flicker','brighten','dim','color'].includes(o.change)&&u.burning===true&&stamp(u.flameSerial));
    return {mode,...ref(),flameSerial:u.flameSerial,change:o.change,look:text(o.cue)};
  }
  check(mode==='door-or-window'&&o.swingReviewed===true);
  const u=item(input,d);
  check(['door','window'].includes(u.type)&&u.closable===true&&typeof u.closed==='boolean'&&
    u.locked===false&&Array.isArray(u.fasteners)&&u.fasteners.every(f=>f.engaged===false)&&
    (!u.arcaneLock||u.arcaneLock.suppressedUntil>s.clock));
  return {instant:true,mode,...ref(),closed:!u.closed};
}
function measure(input,d){
  const {s,scene,o,q}=input;
  check(o.complete===true&&q.targets.length===0&&s.units[q.actor].place===scene.id&&
    (d.level?q.rank>=1:q.rank===0));
  if(d.id==='alarm')return {...anchor(input),serial:0};
  if(d.id==='dancing-lights')return lights(s,scene,q.actor,o);
  if(d.id===minor||d.id==='silent-image')return image(input);
  const data=trick(input,d);
  if(data.object){
    // Seal the whole selection. A replaced item, new lock or changed bearer
    // cancels the old confirmation even if the presented label did not change.
    data.fingerprint=require('node:crypto').createHash('sha256').update(JSON.stringify(s.units[data.object])).digest('hex');
  }
  if(!data.instant&&limited.has(d.id))check(s.effects.filter(e=>
    e.spell===d.id&&e.caster===q.actor&&inTime(s,e)).length<3);
  return data;
}
function apply(s,input,facts,c,d){
  const {fingerprint,...data}=facts;
  if(data.instant){
    if(data.object){
      const u=s.units[data.object];
      if(data.mode==='flame'){
        u.burning=data.burning;
        if(u.burning)u.flameSerial='flame-'+c.instance;
        else{
          delete u.flameSerial;
          s.effects=require('../../spell-levels/0/control-flames.cjs').reconcile(s).effects;
        }
      }
      if(data.mode==='bloom')Object.assign(u,{closed:false,growth:data.growth});
      if(data.mode==='clean-or-soil')u.clean=data.clean;
      if(data.mode==='door-or-window')u.closed=data.closed;
    }
    // Only a witness-aware projection can publish a one-shot cue.
    s.last.events=[{instance:c.instance,place:input.o.place,...data}];
    return;
  }
  if(d.id===minor)s.effects=s.effects.filter(e=>e.spell!==minor||e.caster!==c.actor);
  const self=['voice','eyes','trinket-or-image'].includes(data.mode);
  const row=effect(s,c,data.object??c.actor,d.seconds,{...data,place:input.o.place,sensory:true,
    sensorySite:!self&&!data.object,concentration:d.focus});
  if(data.through!==undefined)row.until=null;
  if(d.id==='dancing-lights')s.effects=reconcile(s,{...input.scene,revision:s.revision}).effects;
}
function build(input,lookup){
  const d=definitions.find(x=>equal(x,input));
  check(d&&typeof lookup==='function');
  const ritual=d.id==='alarm';
  const duration=d.seconds===0?['instant',null,null]:
    d.seconds>=3600?['timed','hour',d.seconds/3600]:['timed','minute',d.seconds/60];
  const casting=ritual?[[1,'minute']]:[[1,'action']],range=['point','feet',d.range];
  const material=d.material?{id:d.material}:null;
  const local=handler({...d,casting,range,duration,ritual,material,
    inspect:input=>measure(input,d),apply:(s,input,facts,c)=>apply(s,input,facts,c,d)},lookup);
  function spec(book,grant){
    const rank=grant?.rank??d.level;
    check(book.id===d.id&&book.source==='phb'&&book.page===d.page&&book.level===d.level&&
      int(rank)&&rank>=d.level&&rank<=7&&(d.level||rank===0)&&
      equal(book.casting,casting)&&equal(book.duration,[duration])&&equal(book.range,range)&&
      book.tags.includes('concentration')===d.focus&&book.tags.includes('ritual')===ritual&&
      book.components.join('')===d.components&&!book.consumes&&!book.costCp);
    const component={verbal:d.components.includes('V'),somatic:d.components.includes('S')};
    if(material)component.material={...material};
    return {local:true,target:{kind:'local'},component,focus:d.focus,seconds:d.seconds};
  }
  return Object.freeze({...local,spec});
}
function dismiss(s,e){
  const row=record(s,e,true);
  check(row.caster===e.actor&&(row.spell===minor||limited.has(row.spell)));
  const n=action(s,e);
  n.effects.splice(s.effects.indexOf(row),1);
  return n;
}
function expireTurn(s,e){
  sync(s,e);
  check(e.kind==='end'&&e.reviewed===true&&int(e.turn)&&e.turn===s.turnNo&&s.turn.active===e.actor);
  const n=structuredClone(s);
  n.effects=n.effects.filter(r=>!(r.spell==='prestidigitation'&&r.caster===e.actor&&
    r.mode==='trinket-or-image'&&r.through<=e.turn));
  if(n.effects.length===s.effects.length)return s;
  n.revision++;
  return n;
}
module.exports=Object.freeze({definitions,build,move,dismiss,interact,inspect,view,illumination,reconcile,
  trigger,stageTrigger,due,cue,expireTurn});
