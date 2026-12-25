// A pinned, isolated House spell session. The caller owns geometry, hands,
// permitted spells and witnessed labels. It never accepts a sheet from the
// phone. Keep this separate from the installed reader until the return to
// ordinary play can carry the complete spell state.
'use strict';
const {isDeepStrictEqual:equal}=require('node:util');
const {Characters:C}=require('./game-runtime.cjs');
const {fromSheet}=require('./spell-access.cjs');
const timing=require('../game/spell-timing.js');
const encounter=require('./spell-world/encounter.cjs');
const Support=require('./spell-support.cjs');
const Focus=require('./spell-focus.cjs');
const {connect}=require('./spell-reader.cjs');
const Powers=require('./session-powers43.cjs');
const Rooms=require('./dm-house-rooms43.cjs');
const Kit=require('./session-kit43.cjs');
const Crossing=require('./dm-house-crossings43.cjs');
const Lifecycle=require('./dm-house-lifecycle43.cjs');
const Battle=require('./dm-house-battle43.cjs');
const {bind:register}=require('./spell-build/bind.cjs');
const FieldMagic=require('./spell-house-field.cjs');
const bolt='fire-bolt';
const seats=['hero','ally'];
const check=ok=>{if(!ok)throw Error('House spell state changed.')};
const host=s=>s.fieldHost??s.roomHost;
const available=new Set(['cure-wounds','healing-word','guidance','resistance','bless','shield-of-faith','detect-magic']);
// Offer each distinct selection once. The selector supplies the available
// prices and the ordinary quote checks range, cover, visibility and timing.
function selections(s,geometryFor){
  const h=host(s),actor=h.actor,other=Crossing.other(actor),g=geometryFor(s,actor);
  const seen=g.observers[actor],ids=new Set(g.permitted?.[actor]??[]);
  const rows=[],targets=[actor,other].filter(id=>seen.ids.includes(id));
  for(const id of new Set(s.casters[actor].grants.map(grant=>grant.id))){
    if(!ids.has(id))continue;
    if(id===bolt&&h.fight){
      for(const foe of s.encounter.foeIds){
        const label=seen.names?.[foe];
        if(seen.ids.includes(foe)&&typeof label==='string'&&label.trim())
          rows.push({id,targets:[foe],target:label});
      }
    }else if(id==='detect-magic')rows.push({id,targets:[],target:'Self'});
    else if(available.has(id)){
      if(id==='bless'&&targets.length===2)rows.push({id,targets,target:'Both adventurers'});
      for(const key of targets){
        if(key!==actor&&['guidance','resistance'].includes(id)&&!seen.willing?.includes(key))continue;
        rows.push({id,targets:[key],target:key===actor?'Self':h.sheets[key].name});
      }
    }
  }
  return rows;
}
function ready(h,k){
  const a=h.sheets[k],m=h.members[k],p=C.profile(a);
  check(a.id===k&&m.status==='alive'&&a.hp>0&&a.hp<=p.maxHp-m.drain&&
    !m.fallen&&!m.emerged&&m.place===h.members[h.actor].place&&
    !a.cardTemp&&!a.pugilist?.tempHp&&!m.bound&&!m.exhaustion);
  return p;
}
function slots(a,caster){
  // A Pact pool belongs in its one actual rank column. Keep the existing
  // sheet width. Never infer unearned ranks from a seven-column display.
  return a.slots.map((_,i)=>caster.pools[caster.pactRank===i+1?'pact':'slot-'+(i+1)]?.remaining??0);
}
function matched(lib,s){
  const h=host(s);
  check(h.actor===s.turn.active&&h.clock===s.clock);
  for(const k of seats){
    const a=h.sheets[k],p=ready(h,k),u=s.units[k];
    check(u.hp===a.hp&&u.maxHp===p.maxHp-h.members[k].drain&&u.place===h.members[k].place);
    const {components,...caster}=s.casters[k];
    check(components&&equal(fromSheet(lib,C,a),caster));
  }
  if(h.fight){
    const f=h.fight,r=encounter.changes(s);
    check(f.order[f.index]===h.actor&&f.used===r.used&&f.bonus===!s.turn.bonus&&equal(r.hp,f.hp));
    for(const k of seats)check(h.sheets[k].hp===r.sheets[k]);
  }
}
function projection(library,place){
  function sync(before,next,cmd,tick){
    matched(library,before);
    const previous=host(before),h=structuredClone(host(next));
    // The outer House writer ticks once per short field action. Ritual time
    // is already accounted for by the field adapter, including interruptions.
    if(!h.fight&&!next.pending&&(cmd.kind==='cast'||cmd.kind==='elapsed')){
      if(cmd.kind==='cast'){
        check(!h.delays.some(d=>d.at<=h.clock+6));
        tick(h,6);
        Support.advance(next,6);
      }
      next.turn=timing.next(next.turn,h.actor);
    }
    const lines=[];
    for(const k of seats){
      const a=h.sheets[k],u=next.units[k];
      check(equal(a,previous.sheets[k])&&!u.dead&&!u.tempHp&&u.maxHp===before.units[k].maxHp&&
        Number.isSafeInteger(u.hp)&&u.hp>0&&u.hp<=u.maxHp&&equal(u.position,before.units[k].position));
      if(u.hp>a.hp)lines.push(a.name+' regained '+(u.hp-a.hp)+' HP ('+u.hp+'/'+u.maxHp+').');
      a.hp=u.hp;
      a.slots=slots(a,next.casters[k]);
      C.validate(a);
    }
    if(h.fight){
      const changes=encounter.changes(next);
      const f=h.fight;
      f.used=changes.used;
      f.bonus=!next.turn.bonus;
      f.hp=changes.hp;
      for(const k of seats)if(!next.turn.reactions[k])f.effects[k].reacted=true;
      next.roomHost=h;
    }else next.fieldHost=h;
    if(!next.pending&&(cmd.kind==='cast'||cmd.kind==='elapsed')){
      const q=cmd.kind==='cast'?before.review.choice:before.pending.choice;
      const name=library.lookup(q.id).name;
      if(next.last?.choice?.id===q.id&&!equal(next.last,before.last)){
        next.houseResult=[name+' cast.',...lines].join(' ');
      }else next.houseResult=name+' interrupted.';
    }
    matched(library,next);
    return next;
  }
  function view(s,v){
    const h=host(s),actor=v.actor,a=h.sheets[actor],p=ready(h,actor);
    const focus=Focus.current(s,actor),effects=Powers.describe(h,actor);
    if(focus&&!focus.pending){
      const e=s.effects.find(x=>x.caster===actor&&x.instance===focus.instance&&x.concentration);
      if(e)effects.push(library.lookup(e.spell).name+' · concentrating · '+(e.until-s.clock)+'s left');
    }
    for(const e of s.effects){
      if(e.target===actor&&!e.suppressed&&e.until>s.clock&&
        (FieldMagic.ids.includes(e.spell)||e.spell===FieldMagic.speech||e.caster!==actor&&available.has(e.spell)))
        effects.push(library.lookup(e.spell).name+' · '+(e.until-s.clock)+'s left');
    }
    const shield=s.effects.some(e=>e.spell==='shield-of-faith'&&e.target===actor&&!e.suppressed&&e.until>s.clock);
    // Publish only the active actor's own sheet and approved menu labels.
    // Neither an encounter frame nor the spell state belongs on this wire.
    const carried=Rooms.carried(h,actor),{supplies,loose,spent}=Kit.account(carried,h.members[actor].equipment);
    const removed=a.inventory.filter(r=>!carried.includes(r)).reduce((n,r)=>n+r.quantity*(r.weightHundredths||0),0);
    const inventory=carried.filter(r=>!loose.has(r.id));
    const sheet={creator:2,level:a.level,origin:a.origin,hp:a.hp,max:p.maxHp-h.members[actor].drain,
      ac:FieldMagic.project(s,actor,p).ac+(shield?2:0),hitDice:a.hitDice,hitDie:p.hitDie,slots:a.slots.slice(),maxSlots:p.maxSlots.slice(),
      cantrips:a.cantrips.slice(),prepared:a.prepared.map(id=>id.replaceAll('-',' ')),effects,
      rituals:[...(p.rituals??[])],scores:{...a.scores},languages:p.languages.slice(),speed:FieldMagic.project(s,actor,p).speed,
      supplies,loadHundredths:p.loadHundredths-spent-removed,capacity:p.capacity,copper:p.copper,features:p.features.slice(),
      skills:p.trained.map(k=>k+' '+(p.skills[k]>=0?'+':'')+p.skills[k]),
      counters:Object.entries(p.resourceLimits).map(([id,r])=>({id,max:r.max,
        left:({'second-wind':a.wind,'action-surge':a.surge,'arcane-recovery':a.recovery})[id]??a.resources[id]})),
      equipment:inventory.filter(r=>r.equipped).map(r=>r.name),carried:inventory.filter(r=>!r.equipped).map(r=>r.name)};
    const old=s.review?.ticket?.approval.ending;
    const actions=old?v.actions.map(x=>x.verb==='confirm'?{...x,label:'Replace '+library.lookup(old).name+
      ' · Cast '+s.review.label.replace(' · Ends current concentration','')}:x):v.actions;
    const text=v.casting?v.casting.name+' · '+v.casting.remaining+'s left':
      s.review?.boundary?'End concentration on '+library.lookup(s.review.boundary.spell).name+
        ' for all targets? This costs no action and returns no spell slot.':
      s.review?'Review the spell and its cost.':v.pending?'Choose a response.':
      s.houseResult??(actions.length?'Choose a spell.':'No further spell choices this turn.');
    return {...v,actions,place,name:a.name,role:a.cls,sheet,text,encounter:!!h.fight,bag:[],facts:[],journal:[]};
  }
  return {sync,view};
}
function turns(library,geometryFor,foes,anchor,opponent,roomRounds){
  const round=roomRounds?require('./spell-house-turns.cjs'):null;
  const roundOptions={library,geometryFor,foes,anchor,opponent};
  // Bind the decision to a single casting, including all its recipients.
  // Holding a readied spell and casting a ritual have separate rules.
  function concentration(s){
    const actor=s.turn.active,live=Focus.current(s,actor);
    if(!live||live.pending||live.held||s.pending||s.focusSave||s.interrupt||s.turn.prompt)return null;
    return {actor,spell:live.spell,instance:live.instance,revision:s.revision};
  }
  function release(s,key){
    const binding=concentration(s);
    check(binding);
    if(key==='review-focus'){
      check(!s.review);
      return {...s,review:{boundary:binding}};
    }
    check(equal(s.review?.boundary,binding));
    const {review,...before}=s;
    if(key==='keep-focus')return before;
    check(key==='end-focus');
    const {actor,instance,revision,spell}=binding;
    const n=Focus.resolve(before,{actor,instance,revision,reason:'release'});
    if(n.encounter)n.encounter.revision=n.revision;
    n.houseResult='Concentration on '+library.lookup(spell).name+' ended.';
    return n;
  }
  function change(s){
    check(!s.pending&&!s.review&&!s.interrupt&&!s.turn.prompt&&!s.focusSave);
    const n=structuredClone(s),h=host(n),f=h.fight,id=Crossing.other(h.actor);
    const rows=[];
    if(f){
      // Stop at an enemy, a new round, or any triggered start. Those need
      // their own attack and save events before ordinary choices can resume.
      check(opponent&&opponent.special!=='stench'&&f.order[f.index+1]===id&&
        f.hp.every(hp=>hp>0)&&!f.reaction&&!f.effects[id].frozen&&!f.effects[id].surprised);
      const dice=h.dice;
      const result=Battle.advance(h,f,opponent,{action:'end',key:h.actor},rows);
      check(!result&&!rows.length&&h.dice===dice&&h.actor===id);
    }else{
      check(Lifecycle.quiet(h));
      Crossing.releaseLever(h);
      h.actor=id;
      n.fieldOrigin.actor=id;
    }
    n.turn=timing.next(n.turn,id);
    n.revision++;
    delete n.houseResult;
    if(f){
      delete n.encounter;
      n.encounter=encounter.attach(n,encounter.room(h,foes,anchor)).encounter;
    }
    const g=geometryFor(n,id);
    check(g?.mode===n.context&&g.stamp===n.sceneStamp&&g.observers?.[id]?.ids.includes(id)&&
      (f||g.actor===id));
    return n;
  }
  return {
    transitions(s){
      const binding=concentration(s),rows=[];
      if(s.review?.boundary){
        check(binding&&equal(s.review.boundary,binding));
        const name=library.lookup(binding.spell).name;
        return [{key:'end-focus',verb:'confirm',label:'Confirm · End concentration · '+name},
          {key:'keep-focus',verb:'cancel',label:'Keep '+name}];
      }
      if(binding)rows.push({key:'review-focus',verb:'ability',
        label:'End concentration · '+library.lookup(binding.spell).name});
      try{
        if(round&&s.roomHost){
          round.preview(s,roundOptions);
          rows.push({key:'end-room-turn',label:'End turn'});
        }else{
          const n=change(s),h=host(n);
          rows.push({key:h.actor,label:(h.fight?'End turn · ':'Control ')+h.sheets[h.actor].name});
        }
      }catch{/* An enemy turn can block changing actors without blocking release. */}
      return rows;
    },
    transition(s,key){
      matched(library,s);
      const n=key==='end-room-turn'&&round&&s.roomHost?round.change(s,roundOptions):
        seats.includes(key)?change(s):release(s,key);
      if(seats.includes(key))check(n.turn.active===key);
      matched(library,n);
      return n;
    }
  };
}
// anchor maps the actual House positions to five-foot cells. Foes retain
// their initiative order and their own witnessed geometry from this room.
function open({store,play,rules,house,library,place,stamp,anchor,componentsFor,geometryFor,foes=[],opponent,draw,roomRounds=false,roomCombat=false,fieldMagic=false,fieldOffers=null,spellPreviews=false}){
  const h=structuredClone(house),f=h.fight,k=h.actor;
  check(play===h.play&&seats.includes(k)&&typeof place==='string'&&place.trim()&&typeof stamp==='string'&&stamp&&
    !h.pending&&!h.ending&&!h.withdrawn&&!h.pursuit&&!h.world.returning&&!h.world.rider&&
    FieldMagic.canCarry(h)&&(!h.buffs?.length||fieldMagic&&Array.isArray(fieldOffers))&&
    !h.concentrations?.length&&!h.inspirations?.length);
  const context=f?'room':'field',units={},casters={},turn=timing.start(k);
  const frame=f?encounter.room(h,foes,anchor):undefined;
  if(f){
    check(f.party.length===2&&seats.every(key=>f.party.includes(key))&&!f.bonus);
  }else check(!foes.length&&Lifecycle.quiet(h));
  for(const id of seats){
    const a=h.sheets[id],m=h.members[id],p=ready(h,id);
    const position=frame?frame.units[id].position:anchor(m.place,m.position);
    check(position&&[position.q,position.r,position.z].every(Number.isSafeInteger));
    if(f){
      const e=f.effects[id];
      check(!e.surprised&&!e.frozen&&!e.poisoned&&!e.grab);
      turn.reactions[id]=!e.reacted;
    }
    units[id]={position,place:m.place,hp:a.hp,maxHp:p.maxHp-m.drain,ac:p.ac,type:'humanoid',
      willing:true,conditions:[],conSave:p.conSave,saves:p.saves,scores:a.scores,resist:p.resistances};
    const components=structuredClone(componentsFor(h,id)),carried=Rooms.carried(h,id);
    // The host can restrict accessible gear. It cannot add a spellbook or
    // focus to a sheet by reporting a component that the actor doesn't own.
    for(const item of components.items){
      const row=carried.find(r=>r.id===item.id&&r.owner===id&&r.type===item.type);
      check(row&&item.owner===id&&item.quantity<=row.quantity&&item.quantity<=m.equipment[row.type]);
    }
    casters[id]={...fromSheet(library,C,a),components};
  }
  for(const foe of foes){
    const u=frame.units[foe.id];
    check(foe.reviewed===true&&foe.maxHp>=u.hp&&typeof foe.type==='string');
    units[foe.id]={...structuredClone(foe),...u,place:f.place,conditions:[]};
  }
  const state={units,casters,context,revision:1,sceneStamp:stamp,turn,effects:[],clock:h.clock,...(f?{roomHost:h}:{})};
  check(!(f&&fieldMagic)&&!(!f&&roomRounds)&&typeof roomCombat==='boolean'&&(!roomCombat||roomRounds));
  check(/^[a-f0-9]{64}$/.test(rules)&&typeof rules==='string'&&
    typeof fieldMagic==='boolean'&&typeof roomRounds==='boolean'&&
    (fieldOffers===null||fieldMagic&&Array.isArray(fieldOffers)));
  const extra=fieldMagic?FieldMagic.policies(library,geometryFor,structuredClone(fieldOffers)):null;
  if(extra)FieldMagic.setup(state,h,Object.fromEntries(seats.map(id=>[id,C.profile(h.sheets[id])])));
  // Compiling the full book must never expand this reader's reviewed choices.
  const handlers=register(library,f?[...available,bolt]:[...available]);
  const options={library,geometryFor,spellPages:true,houseProjection:projection(library,place),
    handlers:extra?[...handlers,...extra.handlers]:handlers,
    ...turns(library,geometryFor,foes,anchor,opponent,roomRounds),
    plans(s){
      const current=host(s);
      if(current.fight?.hp.some(hp=>!hp))return []; // Return defeat and victory work to the room owner.
      if(!current.fight&&current.delays.some(d=>d.at<=s.clock+6))return [];
      const base=h.buffs?.length?[]:selections(s,geometryFor);
      return extra?base.concat(extra.plans(s)):base;
    }};
  const pin=roomRounds||fieldMagic?
    require('node:crypto').createHash('sha256').update(JSON.stringify([rules,'joined-1',roomRounds,fieldMagic,fieldOffers,
      ...(h.buffs?.length?[h.revision,h.clock,h.buffs]:[])])).digest('hex'):rules;
  const config={store,play,rules:pin,state,house:f?undefined:h,frame,options,draw};
  check(typeof spellPreviews==='boolean');
  const joined=roomCombat
    ? require('./spell-house-turns.cjs').combat({library,geometryFor,foes,anchor,opponent}).join(config)
    : config;
  const reader=connect(spellPreviews
    ? require('./spell-build/integration/overnight-access.cjs').join(joined)
    : joined);
  // The unchanged phone sends only its public stamp, action ID and operation.
  // Recover the original revision from the opaque button, never substitute
  // the latest revision when retrying a confirmation that lost its reply.
  function request(q){
    check(q.play===play&&[320,390].includes(q.width));
    const {op,width,...rest}=q;
    if(op==='resume'){
      check(equal(rest,{play}));
      return reader.view();
    }
    const {operation,stamp,choice}=q;
    check(op==='choose'&&equal(rest,{play,operation,stamp,choice})&&typeof choice==='string');
    const match=/^s(0|[1-9][0-9]*)-[0-9]+$/.exec(choice);
    check(match);
    return reader.choose({actor:null,revision:Number(match[1]),id:choice,stamp,operation});
  }
  return {...reader,request};
}
module.exports={open};
