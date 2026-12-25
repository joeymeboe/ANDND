'use strict';
// Private host receipts only. The cast, effect and unit keep different
// identities so a new occupant or expired link cannot inherit an order.
const {createHash}=require('node:crypto');
const {isDeepStrictEqual:equal}=require('node:util');
const {ceremony,check,valid,subject,Conditions}=require('./dm-spell-ceremony.cjs');
const {sync,stamp,choice}=require('./spell-rulings/host.cjs');
const {distance,key}=require('./spell-world/geometry.cjs');
const {land}=require('./spell-world/space.cjs');
const {series}=require('./dm-spell-instant.cjs');
const Saves=require('./spell-engine/saves.cjs'),Roll=require('./spell-engine/rolls.cjs');
const n=Number.isSafeInteger;
const pin=a=>createHash('sha256').update(JSON.stringify(a)).digest('hex');
function authorize(s,q,o,scene){
  const a=subject(s,q.actor);
  check(q.mode==='slot'&&s.turn.active===q.actor&&s.revision===scene.revision&&
    o.clearance===true&&o.contactFree===true&&o.templatesApproved===true&&
    !s.pendingContacts&&!s.focusSave&&Array.isArray(o.roster)&&o.roster.length>0&&
    new Set(o.roster.map(r=>r.id)).size===o.roster.length&&a.hp>0&&!a.dead&&
    equal(o.subjects,q.targets)&&key(scene.entities.find(v=>v.id===q.actor).position)===key(a.position));
}
function body(s,o,i){
  const {id,profile,digest}=o.roster[i],ref=choice(s.summonSheets,profile);
  check(valid(id)&&valid(ref.type)&&valid(ref.species)&&ref.reviewed===true&&
    ref.source==='mm'&&n(ref.page)&&ref.page>0&&stamp(ref.pin)&&Array.isArray(ref.allowed)&&
    ref.allowed.includes(o.spell)&&digest===pin(ref)&&[ref.hp,ref.speed,ref.ac,ref.width].every(v=>n(v)&&v>0)&&
    ref.width<=4&&n(ref.initiative)&&Number.isFinite(ref.cr)&&ref.cr>=0);
  const unit={profile,pin:ref.pin,species:ref.species,type:ref.type,kind:'creature',ac:ref.ac,
    hp:ref.hp,maxHp:ref.hp,speed:ref.speed,width:ref.width,initiativeMod:ref.initiative,
    place:o.place,conditions:[]};
  return {id,ref,unit};
}
function measured(s,o,rows){
  const units={...s.units};
  for(const r of rows)units[r.id]=r.unit;
  check(land({...s,units},s.revision,o.place,rows.map(r=>({id:r.id,position:r.unit.position}))).arrived);
}
function arrival(s,q,o){
  const r=body(s,o,0);
  check(o.roster.length===1&&!(r.id in s.units)&&equal(o.position,q.point));
  r.unit.position=structuredClone(q.point);
  measured(s,o,[r]);
  return r;
}
function caster(s,q){
  const p=s.casters[q.actor],grants=p.grants.filter(g=>g.id===q.id&&g.provider===q.provider&&
    g.mode===q.mode&&g.rank===q.rank);
  check(grants.length===1&&n(grants[0].dc)&&grants[0].dc>0&&n(grants[0].attack)&&n(p.proficiency));
  return {dc:grants[0].dc,mod:grants[0].attack-p.proficiency};
}
const matches=(g,t)=>t.spell===g.spell&&t.caster===g.caster&&t.instance===g.instance;
function register(s,c,rows,seconds,extra={}){
  const base={spell:c.id,caster:c.actor,instance:c.instance,rank:c.rank,start:s.clock,
    until:seconds===null?null:s.clock+seconds};
  const g={...base,members:rows.map(row=>row.id),...extra};
  check(!(s.calls??[]).some(x=>x.instance===c.instance));
  (s.calls??=[]).push(g);
  for(const row of rows)s.units[row.id]={...structuredClone(row.unit),called:c.instance};
  if(seconds!==null)s.effects.push({...base,target:c.actor,concentration:true});
  return g;
}
function step(s,e,id,active=true){
  sync(s,e);
  check(e.reviewed===true&&e.spell===id&&!s.pending&&!s.interrupt&&!s.review&&!s.focusSave&&
    !s.pendingContacts&&!s.pendingFall&&!s.turn.prompt);
  const out=structuredClone(s),g=out.calls.find(t=>t.instance===e.instance&&t.spell===id&&t.caster===e.actor);
  check(g&&s.clock>=g.start&&g.members.every(k=>subject(s,k).called===g.instance));
  const link=s.effects.find(t=>matches(g,t));
  if(active){
    check(g.until===null||link&&!link.suppressed&&Conditions.inTime(s,link)&&s.clock<g.until);
    check(g.members.every(k=>s.units[k].hp>0&&!s.units[k].dead));
  }
  out.revision++;
  return {out,g,link};
}
function turn(s,e){
  check(s.turn.active===e.actor&&s.units[e.actor].hp>0&&!s.units[e.actor].dead&&
    Conditions.traits(s,e.actor).canAct&&n(e.turn)&&e.turn===s.turnSerial&&e.turn>=0);
}
function orders(s,e,g){
  turn(s,e);
  check(valid(e.order)&&e.orderApproved===true&&Array.isArray(e.targets)&&e.targets.length&&
    new Set(e.targets).size===e.targets.length&&e.targets.every(k=>g.members.includes(k)&&
      s.units[k].place===s.units[e.actor].place));
}
function action(s){
  check(n(s.turn.actions)&&s.turn.actions>0);
  s.turn.actions--;
}
function clean(s,g){
  s.effects=s.effects.filter(x=>!matches(g,x));
  s.calls=s.calls.filter(x=>x!==g);
}
function ending(s,e,g,link){
  check(e.cause==='expiry'&&s.clock>=g.until||e.cause==='focus'&&!link&&s.clock<g.until&&
    e.breakVerified===true||e.cause==='dispelled'&&e.dispelVerified===true&&!link);
}
const bugs={centipede:10,spider:3,wasp:5,scorpion:1};
function change(id){
  const insects=id==='giant-insect',level=insects?4:5,feet=insects?30:60,seconds=insects?600:3600;
  check(insects||id==='danse-macabre');
  function inspect(s,q,o,scene,frame){
    authorize(s,q,o,scene);
    const actor=subject(s,q.actor),count=q.targets.length;
    check(o.roster.length===count&&o.restorationApproved===true&&
      (insects?Object.hasOwn(bugs,o.species)&&count<=bugs[o.species]:count<=5+2*(q.rank-5)));
    const rows=q.targets.map((k,i)=>{
      const original=subject(s,k),{id:keyId,ref,unit}=body(s,o,i);
      check(keyId===k&&valid(original.origin)&&original.authorized===true&&
        original.place===actor.place&&key(original.position)===key(frame.positions[i+1])&&
        !Object.hasOwn(s.casters,k)&&!original.called&&!original.summon&&!original.owner&&
        !original.carriedBy&&!original.wornBy&&!original.attached&&!original.destroyed&&
        !s.raised?.[k]&&!s.effects.some(e=>e.target===k||e.caster===k));
      if(insects){
        check(original.kind==='creature'&&original.type==='beast'&&original.species===o.species&&
          original.size==='tiny'&&n(original.hp)&&original.hp>0&&!original.dead&&
          ref.species==='giant-'+o.species&&ref.type==='beast');
      }else{
        check(original.kind==='object'&&original.remains==='corpse'&&
          ['small','medium'].includes(original.size)&&ref.type==='undead'&&ref.width===1&&
          ['skeleton','zombie'].includes(ref.species));
      }
      unit.position=original.position;unit.origin=original.origin;
      return {id:k,unit,original};
    });
    check(new Set(rows.map(r=>r.original.origin)).size===rows.length);
    measured(s,o,rows);
    return {rows,mod:caster(s,q).mod};
  }
  function apply(s,c,{rows,mod}){
    for(const {unit} of rows){
      unit.owner=c.actor;
      if(insects)unit.turnWith=c.actor;
      else Object.assign(unit,{order:'defend',attackBonus:mod,damageBonus:mod});
    }
    register(s,c,rows,seconds,{originals:Object.fromEntries(rows.map(r=>[r.id,r.original]))});
  }
  function command(s,e){
    const {out,g}=step(s,e,id);orders(s,e,g);
    if(insects)check(e.heard===true&&Conditions.traits(s,e.actor).canSpeak);
    else{
      check(s.turn.bonus===true&&e.targets.every(k=>distance(s.units[e.actor].position,s.units[k].position)<=60));
      out.turn.bonus=false;
    }
    for(const k of e.targets)out.units[k].order=e.order;
    return out;
  }
  function complete(s,e){
    const {out,g}=step(s,e,id);
    const k=e.target;
    check(!insects&&e.taskComplete===true&&g.members.includes(k)&&valid(e.order)&&
      e.order!=='defend'&&s.units[k].order===e.order);
    out.units[k].order='defend';
    return out;
  }
  function finishGroup(s,e){
    const {out,g,link}=step(s,e,id,false);
    const lone=insects&&['dismiss','zero'].includes(e.cause);
    check(e.restorationVerified===true);
    if(lone){
      check(g.members.includes(e.target));
      if(e.cause==='zero')check(subject(s,e.target).hp===0);
      else{
        check(link&&!link.suppressed&&Conditions.inTime(s,link)&&s.units[e.target].hp>0);
        turn(s,e);action(out);
      }
    }else ending(s,e,g,link);
    for(const k of lone?[e.target]:g.members){
      const u=subject(s,k),original=g.originals[k];
      check(u.origin===original.origin&&u.place===original.place&&e.gearClear===true&&
        !s.effects.some(t=>t.target===k||t.caster===k));
      out.units[k]={...original,position:u.position};
      if(insects&&u.hp===0){
        const hp=e.restoredHp?.[k];
        check(n(hp)&&hp>=0&&hp<=original.hp);
        out.units[k].hp=hp;
      }
      delete g.originals[k];
    }
    g.members=lone?g.members.filter(k=>k!==e.target):[];
    if(!g.members.length)clean(out,g);
    return out;
  }
  return Object.freeze({...ceremony({id,level,casting:[1,'action'],range:['point','feet',feet],
    target:{kind:insects?'creature':'object',range:feet,max:insects?10:9,sight:!insects},
    components:'VS',duration:insects?['timed','minute',10]:['timed','hour',1],seconds,
    focus:true,inspect,apply}),command,finishGroup,...insects?{}:{complete}});
}
// XGE pp. 158 and 166. The host owns the creature, initiative ties,
// observed words, aligned orders, true-name knowledge and movement.
function fiend(id){
  const demon=id==='summon-greater-demon',level=demon?4:5,range=demon?60:90;
  check(demon||id==='infernal-calling');
  function inspect(s,q,o,scene){
    authorize(s,q,o,scene);
    const {id:k,unit,ref}=arrival(s,q,o);
    check(ref.type==='fiend'&&ref.subtype===(demon?'demon':'devil')&&
      o.initiativeReviewed===true&&o.defensesReviewed===true&&s.clock<=Number.MAX_SAFE_INTEGER-4800);
    unit.subtype=ref.subtype;
    let bound=false;
    if(demon){
      check(o.circle===false&&!o.talisman&&n(ref.chaSave)&&typeof ref.magicResistance==='boolean');
      const source=choice(s.bloodSources,o.blood);
      check(source.verified===true&&source.owner===q.actor&&source.humanoid===true&&
        n(source.death)&&source.death<=s.clock&&s.clock-source.death<86400);
      unit.saves={cha:ref.chaSave};
      unit.saveModifiers={cha:{advantage:Number(ref.magicResistance)}};
      unit.order='retaliate';
    }else{
      check(n(ref.insight));
      unit.skills={insight:ref.insight};unit.attitude='unfriendly';
      if(o.talisman!==null){
        const proof=choice(s.devilTalismans,o.talisman);
        check(proof.verified===true&&proof.owner===q.actor&&proof.present===true&&
          valid(ref.individual)&&proof.individual===ref.individual&&proof.pin===ref.pin);
        bound=true;
      }
    }
    check(ref.cr<=q.rank+1+Number(bound));
    return {row:{id:k,unit},bound,dc:caster(s,q).dc};
  }
  function apply(s,c,{row,bound,dc},draw){
    const initiative=draw(20)+row.unit.initiativeMod;
    register(s,c,[row],3600,{dc,initiative,bound,immune:false,lastOrder:-1,lastTurn:-1});
  }
  const base=ceremony({id,level,casting:[1,demon?'action':'minute'],range:['point','feet',range],
    target:{kind:'point',range,sight:true},duration:['timed','hour',1],seconds:3600,focus:true,
    material:demon?{id:'humanoid-blood',consume:false}:'ruby',copper:demon?undefined:99900,
    consume:demon,inspect,apply});
  function spec(row){
    if(demon)check(row.consumes==='optional');
    return base.spec(row);
  }
  function bind(s,q,scene,components,grant,debit){
    if(demon)check(components.method==='item'&&!components.consume&&components.itemId===s.localChoice.blood);
    return base.bind(s,q,scene,components,grant,debit);
  }
  function name(s,e,k){
    if(!e.named)return false;
    const proof=s.nameKnowledge?.[e.actor]?.[k];
    check(e.named===true&&e.heard===true&&s.units[e.actor].hp>0&&Conditions.traits(s,e.actor).canSpeak&&
      proof?.pin===s.units[k].pin&&proof.instance===s.units[k].called&&proof.verified===true);
    return true;
  }
  function command(s,e,draw){
    const {out,g}=step(s,e,id),[k]=g.members;orders(s,e,g);
    check(!g.immune&&!g.contest&&e.turn>g.lastOrder&&e.heard===true&&
      Conditions.traits(s,e.actor).canSpeak);
    g.lastOrder=e.turn;
    if(demon){out.units[k].order=e.order;return out}
    check(e.intentReviewed===true&&typeof e.aligned==='boolean');
    if(!g.bound&&!e.aligned){
      check(['deception','intimidation','persuasion'].includes(e.skill)&&e.plainChecks===true&&
        n(s.units[e.actor].skills?.[e.skill]));
      const advantage=Number(name(s,e,k)),rolls=[],roll=series(rolls,draw);
      const insight=Roll.resolve({kind:'check',dc:0,mod:s.units[k].skills.insight},roll);
      const attempt=Roll.resolve({kind:'check',dc:insight.total,mod:s.units[e.actor].skills[e.skill],
        advantage},roll);
      g.lastCheck={attempt,insight,rolls};
      if(attempt.total===insight.total){g.contest={order:e.order};return out}
      if(!attempt.passes){g.immune=true;return out}
    }
    out.units[k].order=e.order;return out;
  }
  function endTurn(s,e,draw){
    const {out,g}=step(s,e,id),[k]=g.members;
    check(demon&&!g.immune&&e.ending===true&&n(e.turn)&&s.turn.active===k&&
      e.turn===s.turnSerial&&e.turn>g.lastTurn&&!Saves.hasAuras(s)&&e.defensesReviewed===true);
    const rolls=[],save=Saves.save(out,k,'cha',g.dc,0,series(rolls,draw),name(s,e,k));
    g.lastTurn=e.turn;g.lastSave={save,rolls};
    g.immune=save.passes;
    out.units[k].order=g.immune?'nearest-nondemon':'retaliate';
    return out;
  }
  function finishGroup(s,e,draw){
    const {out,g,link}=step(s,e,id,false),[k]=g.members;
    if(e.cause==='zero')check(s.units[k].hp===0);
    else ending(s,e,g,link);
    if(e.cause==='focus'&&g.immune){
      check(!g.roaming&&s.units[k].hp>0);
      const rolls=[];
      const span=Roll.dice(series(rolls,draw),6,demon?1:3).sum*(demon?6:60);
      check(n(s.clock+span));
      g.roaming={rolls,span};g.until=s.clock+span;
      if(!demon)delete out.units[k].order;
      return out;
    }
    check(e.gearClear===true&&!s.units[k].items?.length&&
      !s.effects.some(t=>t.target===k||t.caster===k));
    delete out.units[k];clean(out,g);
    return out;
  }
  return Object.freeze({...base,spec,bind,command,finishGroup,...demon?{endTurn}:{}});
}
module.exports={ceremony,check,valid,subject,Conditions,authorize,body,measured,arrival,caster,register,
  step,turn,orders,action,clean,ending,change,fiend,series,Saves,Roll,n,distance,key,equal,pin};
