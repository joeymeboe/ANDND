'use strict';
// No new subject can be inferred from spell text. The house owns location,
// distance, cover, visibility and every observation. Only this reader owns
// the caster's prepared spells, cost, clock and concentration.
// 2014 PHB ch. 10–11. https://rpg.stackexchange.com/questions/73021/
const {isDeepStrictEqual:same}=require('node:util');
const {Characters:C}=require('./game-runtime.cjs');
const {check}=require('./rules-expansion/record.cjs');
const ritual=require('./quick-ritual.cjs');
const ids={'detect-magic':'Detect Magic','detect-poison-and-disease':'Detect Poison and Disease',
  'detect-evil-and-good':'Detect Evil and Good','divine-sense':'Divine Sense','mage-hand':'Mage Hand'};
const keep=(s,key,rows)=>{if(rows.length)s[key]=rows;else delete s[key]};
const current=(s,k)=>s.senses?.find(x=>x.caster===k&&x.until>s.clock);
function endFocus(s,k){
  if(s.fight?.effects?.[k])delete s.fight.effects[k].energyDrain;
  for(const key of ['checkAids','senses','concentrations','psiAuras'])
    if(s[key])keep(s,key,s[key].filter(x=>x.caster!==k));
}
function focused(s,k){
  if(s.fight?.effects?.[k]?.energyDrain?.until>s.fight?.round)return true;
  return !!(s.psiAuras?.some(r=>r.caster===k&&r.until>s.clock)||current(s,k)||s.checkAids?.some(x=>x.caster===k&&x.until>s.clock)||
    s.concentrations?.some(x=>x.caster===k));
}
const schoolBook=(a,id)=>a.cls!=='wizard'||a.inventory.some(i=>i.type==='book'&&i.quantity>0&&i.id!==id);
// Identify is confined to a willing self and the local spell ledger. Never
// scan room contents, possession, NPCs, or a companion's private effects.
// A 1-minute cast itself requires concentration. Exclude the caster's
// old concentration and any spell which will expire before completion.
function personal(s,k,seconds){
  const lasts=x=>x.waiting===1||x.left*6-(x.seconds||0)>seconds;
  return [...new Set([
    ...(s.members[k].disguise?.until>s.clock+seconds?['disguise-self']:[]),
    ...(s.members[k].comprehendUntil>s.clock+seconds?['comprehend-languages']:[]),
    ...(s.buffs||[]).filter(x=>x.target===k&&lasts(x)&&
      ['mage-armor','false-life','armor-of-agathys','longstrider','sanctuary'].includes(x.spell)).map(x=>x.spell),
    ...(s.concentrations||[]).filter(x=>x.caster!==k&&x.targets.includes(k)&&lasts(x)).map(x=>x.spell)
  ])].sort();
}
function create(E,subjects){
  function options(s,push,material,payment,cantrip){
    const k=s.actor,a=s.sheets[k],m=s.members[k],p=C.profile(a),active=current(s,k);
    const stored=payment?.holder===k?payment.spell:null;
    const card=payment?.slot>0&&(stored||a.cls==='tarocchi'&&payment.key.owner===k);
    // A pouch or focus covers the feather only. The pearl is reusable.
    // https://rpg.stackexchange.com/questions/136403/
    if(stored==='identify'||(material||card)&&a.inventory.some(i=>i.type==='pearl-100'&&i.quantity>0&&i.id!==m.spentGrant)){
      const offer=(method,slot,seconds)=>{
        if(s.delays?.some(x=>x.at<=s.clock+seconds)||!personal(s,k,seconds).length)return;
        const cost=stored==='identify'?'6s':method==='card'?'1 min':slot?'1 min · Slot '+slot:ritual.cost(seconds);
        push('ability',{id:'identify',subject:'self',method,slot},
          'Identify · Spells on yourself · '+cost+(!stored&&focused(s,k)?' · Ends current concentration':''),'ability');
      };
      if(stored==='identify'||a.prepared.includes('identify')){
        if(card)offer('card',payment.slot,stored?6:60);
        else a.slots.forEach((n,i)=>{if(n)offer('slot',i+1,60)});
      }
      if(!stored&&p.rituals.includes('identify')&&schoolBook(a,m.spentGrant))offer('ritual',0,ritual.seconds(s,'identify'));
    }
    if(!subjects)return;
    for(const [id,name] of Object.entries(ids)){
      const ways=[];
      if(id==='divine-sense'){
        if(a.resources[id])ways.push(['feature',0,'1 use']);
      }else if(id==='mage-hand'){
        // The holder retains control of a live hand even after consuming
        // the stored card. Recasting after expiry still needs a fresh grant.
        const samePlace=m.hand?.place===m.place&&same(m.hand.position,m.position)&&m.hand.until>s.clock;
        if(samePlace)ways.push(['move',0,'Control hand · 6s']);
        else if(cantrip?.holder===k&&cantrip.spell===id||a.cantrips.includes(id)||p.innate.includes(id))
          ways.push(['cast',0,'Cast and use · 12s']);
      }else if(active?.id===id)ways.push(['inspect',0,'Active · no slot']);
      else{
        if(id==='detect-poison-and-disease'&&!material)continue;
        if(id==='detect-magic'&&p.features.includes('eldritch-sight'))ways.push(['invocation',0,'Eldritch Sight']);
        else if(id==='detect-magic'&&!stored&&p.features.includes('feat-xge-drow-high-magic'))
          ways.push(['invocation',0,'Drow High Magic · At will']);
        if(stored===id||a.prepared.includes(id)){
          if(card)ways.push(['card',payment.slot,'Action']);
          else a.slots.forEach((n,i)=>{if(n)ways.push(['slot',i+1,'Slot '+(i+1)])});
        }
        if(p.rituals.includes(id)&&schoolBook(a,m.spentGrant)){
          const seconds=ritual.seconds(s,id,stored===id);
          if(!(s.delays||[]).some(d=>d.at<=s.clock+seconds))ways.push(['ritual',0,ritual.cost(seconds)]);
        }
      }
      if(!ways.length)continue;
      const targets=subjects.targets(s,k,id);
      for(const {label,key} of targets){
        check(typeof key==='string'&&key.length>0&&typeof label==='string'&&label.length>0);
        for(const [method,slot,price] of ways){
          const replace=['ritual','slot','invocation','card'].includes(method)&&focused(s,k);
          push('ability',{id,subject:key,method,slot},name+' · '+label+' · '+price+
            (replace?' · Ends current concentration':''),'ability');
        }
      }
    }
  }
  // Caller regenerated the complete choice and compared all its fields.
  function perform(s,c,rows,payment){
    const k=s.actor,m=s.members[k],a=s.sheets[k];
    const {id,subject,method,slot}=c.key;
    const stored=payment?.holder===k&&payment.spell===id;
    if(method==='card')check(payment?.slot===slot&&slot>0&&(stored||a.cls==='tarocchi'&&payment.key.owner===k));
    if(id==='identify'){
      const seconds=stored?6:method==='ritual'?ritual.seconds(s,id):60;
      const spells=personal(s,k,seconds);
      check(subject==='self'&&spells.length>0);
      if(!stored)endFocus(s,k);
      if(slot&&method!=='card')a.slots[slot-1]--;
      E.tick(s,seconds,rows);
      const names=spells.map(i=>i.replaceAll('-',' ')).join(', ');
      E.effect(rows,'personal.identify',k,[k],'Identify · Spells affecting you · '+names+'.',{method,slot,spells});
      return;
    }
    check(Object.hasOwn(ids,id));
    const cast=['slot','ritual','invocation','card'].includes(method);
    const seconds=method==='ritual'?ritual.seconds(s,id,stored):method==='cast'?12:6;
    check(subjects.apply(s,k,id,subject,rows,method==='ritual'?seconds:undefined)===true);
    if(method==='feature'){check(a.resources[id]>0);a.resources[id]--}
    if(method==='slot'){check(a.slots[slot-1]>0);a.slots[slot-1]--}
    if(cast){
      endFocus(s,k);
      (s.senses??=[]).push({caster:k,id,until:s.clock+600+(method==='ritual'?seconds-6:0)});
    }
    if(method==='cast')m.hand={place:m.place,position:structuredClone(m.position),until:s.clock+60};
    C.profile(a);
    E.tick(s,seconds,rows);
    if(cast&&s.extendedBuffs===1){
      const effect=current(s,k);
      if(effect?.id===id)require('./session-extended-buffs.cjs').arm(s,'senses',effect);
    }
  }
  return {options,perform};
}
// PHB 230, 260. Use the reviewed combined light and quiet sound modes
// from spell-build/integration/world-sensory-scenes. No arbitrary cue text.
function sensory(E,subjects,s,emit){
  if(!subjects?.sensory||!require('./dm-house-lifecycle43.cjs').quiet(s))return;
  const k=s.actor,t=k==='hero'?'ally':'hero',m=s.members[k],a=s.sheets[k],p=C.profile(a);
  const glow='dancing-lights',bell='minor-illusion';
  const offer=(id,method,label,run)=>{
    const key={id,target:k,method};
    emit('ability',key,label,'ability',{run});
  };
  const hears=id=>{
    const u=s.members[id];
    return u.status==='alive'&&s.sheets[id].hp>0&&!u.emerged&&!u.fallen&&!u.deafened&&!u.silenced;
  };
  const heard=s.members[t].chime;
  if(heard?.listener===k&&heard.place===m.place&&heard.until>s.clock+6&&
     !heard.aware&&hears(k)&&subjects.sensory(s,k,heard.at)){
    offer(bell,'inspect','Investigate the chime · INT (Investigation) · Action (6s)',rows=>{
      const roll=E.test(s,k,'Investigation',heard.dc,{rows});
      if(roll.success)heard.aware=true;
      E.tick(s,6,rows);
      E.effect(rows,'chime.inspect',k,[k],roll.success?'You recognize the illusion. The sound fades to a whisper for you.':
        'You cannot identify the chime.',{actor:k,roll});
    });
  }
  if(m.chime?.until>s.clock){
    offer(bell,'dismiss','Minor Illusion · Dismiss your chime · Action (6s)',rows=>{
      delete m.chime;E.tick(s,6,rows);
      E.effect(rows,'chime.dismiss',k,[k],'You dismiss your chime.');
    });
  }
  if(!m.position||a.cards||a.id!==k||a.creator!==2||m.bound||m.light||p.shield||a.loadout?.secondWeapon)return;
  function ready(id){
    const learned=a.cantrips.includes(id);
    return (learned||p.innate.includes(id))&&C.house43.sensoryMaterial(a,learned,m.spentGrant);
  }
  if(ready(glow)&&!m.silenced&&!s.world.smoke?.includes(m.place)&&current(s,k)?.id!==glow&&
     subjects.sensory(s,k,m.position,true)){
    const replace=focused(s,k)?' · Ends current concentration':'';
    offer(glow,'combined','Dancing Lights · Fixed here · Dim 10 ft · Concentration up to 1 min · Action (6s)'+replace,rows=>{
      endFocus(s,k);
      (s.senses??=[]).push({caster:k,id:glow,place:m.place,at:m.position.slice(),until:s.clock+60});
      E.tick(s,6,rows);
      E.effect(rows,'personal.'+glow,k,[k],'The lights form a glowing figure here. It casts dim light for 10 ft.',{actor:k,id:glow});
    });
  }
  if(!ready(bell)||m.chime?.until>s.clock||!hears(k)||!hears(t)||s.members[t].place!==m.place||
     !subjects.sensory(s,k,m.position)||!subjects.sensory(s,t,m.position)||
     same(m.position,s.members[t].position))return;
  const dc=a.cantrips.includes(bell)?p.dc:8+p.proficiency+p.mods[p.innateCasting];
  if(!Number.isInteger(dc)||dc<=0)return;
  offer(bell,'chime','Minor Illusion · Soft chime here for your companion · 1 min · Action (6s)',rows=>{
    m.chime={place:m.place,at:m.position.slice(),listener:t,dc,until:s.clock+60,aware:false};
    E.tick(s,6,rows);
    E.effect(rows,'chime.sound',k,[k,t],'A soft chime repeats nearby.',{actor:k,id:bell});
  });
}
// PHB 233, 252. Only the two party members can observe these effects.
// The traveler is the fixed humanoid appearance in tests/spell-build/knowledge.
// No changes to stats, identity, dialogue authority or encounter visibility.
function partyIllusions(E,s,offer,near,lit){
  const k=s.actor,t=k==='hero'?'ally':'hero',m=s.members[k],other=s.members[t];
  const a=s.sheets[k],p=C.profile(a),mask='disguise-self',script='illusory-script';
  const live=r=>r?.until>s.clock;
  if(live(m.disguise)){
    offer(mask,'dismiss','Dismiss Disguise Self · Action (6s)',rows=>{
      delete m.disguise;
      E.tick(s,6,rows);
      E.effect(rows,'disguise.end',k,[k],'Your traveler disguise fades.');
    });
  }
  const common=who=>C.profile(s.sheets[who]).languages.includes('Common');
  const paper=who=>{
    const owner=s.sheets[who],u=s.members[who];
    return owner.inventory.find(i=>i.owner===who&&i.quantity>0&&i.id!==u.spentGrant&&
      ['paper','parchment'].includes(i.type)&&u.equipment[i.type]>0);
  };
  // The sheet stays with the writer. No transfer, copied text or room object.
  const note=who=>{
    const n=s.members[who].script;
    if(n?.until>s.clock+6&&n.page===paper(who)?.id&&common(k)){
      const original=k===who||n.reader===k;
      offer(script,'read',who===k?'Read your note · Action (6s)':'Read companion’s note · Action (6s)',rows=>{
        E.tick(s,6,rows);
        E.effect(rows,'script.read',k,[k],original?'You read “Shall we stay together?”':'The writing is unintelligible.');
      },{writer:who});
    }
  };
  if(live(m.script)&&!m.blinded&&E.canSee(s,k))note(k);
  if(!near||!lit(s)||s.buffs?.some(r=>r.spell==='invisibility'&&r.left>0)||
     s.concentrations?.some(r=>r.spell==='invisibility'&&r.left>0))return;
  const free=!m.bound&&!m.light&&!a.loadout?.secondWeapon&&!p.shield;
  const seen=other.disguise;
  if(seen?.until>s.clock+6&&!seen.aware){
    const inspect=(rows,touch)=>{
      const roll=touch?null:E.test(s,k,'Investigation',seen.dc,{rows});
      if(touch||roll.success)seen.aware=true;
      E.tick(s,6,rows);
      E.effect(rows,'disguise.inspect',k,[k],touch?
        'Your hand passes through the top six inches of the traveler’s outline.':
        seen.aware?'You recognize your companion beneath the illusion.':'The traveler still looks real to you.',
        {actor:k,...(roll?{roll}:{})});
    };
    offer(mask,'inspect','Study traveler · INT (Investigation) · Action (6s)',rows=>inspect(rows,false));
    if(free)offer(mask,'touch','Touch the top of the traveler’s outline · Action (6s)',rows=>inspect(rows,true));
  }
  note(t);
  if(!free||a.creator!==2||a.cards||a.id!==k)return;
  const slots=(id,f)=>{
    if(a.prepared.includes(id)&&p.prepared.includes(id))a.slots.forEach((n,i)=>{if(n>0)f(i+1)});
  };
  if(!live(m.disguise)&&!m.silenced&&Number.isSafeInteger(p.dc)&&p.dc>0&&
     Object.hasOwn(C.house43.creator.origins,a.origin)&&
     (['bard','sorcerer','wizard'].includes(a.cls)||a.cls==='cleric'&&a.picks['class-subclass']?.[0]==='trickery')){
    slots(mask,slot=>offer(mask,'slot','Disguise Self · Traveler, 6 in taller · 1 h · Slot '+slot+' · Action (6s)',rows=>{
      a.slots[slot-1]--;
      m.disguise={dc:p.dc,until:s.clock+3600,aware:false};
      E.tick(s,6,rows);
      E.effect(rows,'disguise.cast',k,[k,t],'A traveler’s outline appears six inches taller than the caster.');
    },{slot}));
  }
  const page=paper(k),q=m.equipment;
  if(live(m.script)||!page||!common(k)||!common(t)||!['bard','wizard','warlock'].includes(a.cls)||
     !['pen','lead-based-ink'].every(type=>q[type]>0&&a.inventory.some(i=>i.owner===k&&i.type===type&&
       i.id!==m.spentGrant&&i.quantity>=q[type])))return;
  const write=(slot,seconds)=>{
    const after=seconds>6?{...s,senses:(s.senses||[]).filter(r=>r.caster!==k)}:s;
    if(!lit(after)||s.delays?.some(d=>d.at<=s.clock+seconds))return;
    // Do not depend on a light that cannot last through the inscription.
    const end=s.clock+seconds;
    const atEnd={...after,clock:end,buffs:(after.buffs||[]).filter(r=>r.left*6-(r.seconds||0)>seconds)};
    if(!lit(atEnd))return;
    const cost=slot?'Slot '+slot+' · 1 min':ritual.cost(seconds);
    const loss=seconds>6&&focused(s,k)?' · Ends concentration':'';
    for(const share of [true,false]){
      const label='Illusory Script · “Shall we stay together?” · '+(share?'Both read':'Only you read')+
        ' · Spend 10 gp ink · 10 days · '+cost+loss;
      offer(script,slot?'slot':'ritual',label,rows=>{
        if(seconds>6)endFocus(s,k);
        if(slot)a.slots[slot-1]--;
        q['lead-based-ink']--;
        E.tick(s,seconds,rows);
        m.script={page:page.id,reader:share?t:null,until:s.clock+864000};
        E.effect(rows,'script.write',k,[k],share?
          'Your companion can read the note. Switch to them to read it.':'Only you can read your note.');
      },{slot,share,seconds});
    }
  };
  slots(script,slot=>write(slot,60));
  if(p.rituals.includes(script)&&schoolBook(a,m.spentGrant))
    write(0,ritual.seconds(s,script));
}
// PHB 224 and 276. Objects here are witness cues only. Never query room
// contents or construct a subject from a room label, NPC or item name.
function witnessed(E,subjects,s,emit,adjacent){
  if(!subjects?.sensory||!require('./dm-house-lifecycle43.cjs').quiet(s))return;
  const k=s.actor,t=k==='hero'?'ally':'hero',m=s.members[k],other=s.members[t],a=s.sheets[k];
  const image='silent-image',hear='comprehend-languages';
  const cue=current(s,k),seen=current(s,t);
  const offer=(id,method,label,run,extra={})=>{
    const stamp=E.tag([s.play,k,s.clock,m.place,m.position,other.place,other.position,
      cue?.until??0,seen?.until??0,m.comprehendUntil??0,other.comprehendUntil??0,
      ...(id==='disguise-self'||id==='illusory-script'?[m.disguise??null,other.disguise??null,
        m.script??null,other.script??null,m.equipment['lead-based-ink']??0]:[])]);
    emit('ability',{id,method,stamp,...extra},label,'ability',{run});
  };
  const fit=(who,at)=>subjects.sensory(s,who,at);
  const able=(who,u)=>u.status==='alive'&&s.sheets[who].hp>0&&u.position&&!u.fallen&&!u.emerged;
  if(!able(k,m))return;
  const sees=(state,id)=>!state.members[id].blinded&&E.canSee(state,id);
  const together=able(t,other)&&other.place===m.place;
  if(m.disguise||other.disguise||m.script||other.script||a.prepared.includes('disguise-self')||m.equipment['lead-based-ink'])
    partyIllusions(E,s,offer,together&&!same(m.position,other.position)&&adjacent(s,k,t)&&
      fit(k,other.position)&&fit(t,m.position),state=>sees(state,k)&&sees(state,t));
  if(!together)return;
  // Retain the observer's individual awareness through control changes.
  if(seen?.id===image&&seen.listener===k&&!seen.aware&&seen.place===m.place&&
     seen.until>s.clock+6&&fit(k,seen.at)&&sees(s,k)){
    const discover=(rows,touch)=>{
      const roll=touch?null:E.test(s,k,'Investigation',seen.dc,{rows});
      if(touch||roll.success)seen.aware=true;
      E.tick(s,6,rows);
      E.effect(rows,'shade.inspect',k,[k],seen.aware?
        'You see through the painted shade. It is an illusion.':'You cannot tell how the shade was made.',
        {actor:k,...(roll?{roll}:{})});
    };
    offer(image,'inspect','Examine painted shade · INT (Investigation) · Action (6s)',rows=>discover(rows,false));
    if(!m.bound)offer(image,'touch','Touch painted shade · Action (6s)',rows=>discover(rows,true));
  }
  if(!adjacent(s,k,t)||!fit(k,other.position)||!fit(t,m.position))return;
  const signals=require('./session-signals43.cjs');
  const speech=!m.silenced&&!other.silenced;
  if(other.comprehendUntil>s.clock+6&&speech&&!other.deafened){
    const phrase=signals.literal(s,k,t);
    if(phrase)for(const {word,line} of phrase.words){
      offer(hear,'say','Speak '+phrase.tongue+' · “'+line+'” · 6s',rows=>{
        E.tick(s,6,rows);
        E.effect(rows,'comprehend.literal',t,[t],'You understand the literal words in '+phrase.tongue+' · “'+line+'”',
          {actor:k,seconds:6});
      },{target:t,tongue:phrase.tongue,word});
    }
  }
  if(a.creator!==2||a.id!==k||a.cards||m.bound||m.silenced||m.light||a.loadout?.secondWeapon)return;
  const p=C.profile(a);
  if(p.shield||!C.house43.sensoryMaterial(a,true,m.spentGrant))return;
  const pay=(id,run)=>{
    if(!p.prepared.includes(id))return;
    a.slots.forEach((n,i)=>{if(n>0)run(i+1)});
  };
  // The selected speaker must take their own turn. Listening does not
  // confer speaking, literacy, shared languages or decoded secrets.
  if(!(m.comprehendUntil>s.clock)&&speech&&!m.deafened&&signals.literal(s,t,k)){
    const listen=(slot,seconds)=>{
      if(s.delays?.some(v=>v.at<=s.clock+seconds))return;
      const price=slot?'Slot '+slot+' · Action (6s)':ritual.cost(seconds);
      const replaces=seconds>6&&focused(s,k)?' · Ends concentration':'';
      offer(hear,slot?'slot':'ritual','Comprehend Languages · Listen 1 h · Switch to companion to speak · '+price+replaces,rows=>{
        if(slot)a.slots[slot-1]--;
        if(seconds>6)endFocus(s,k);
        E.tick(s,seconds,rows);
        // Count the final casting action against the active hour, as for detection.
        m.comprehendUntil=s.clock+3600-6;
        E.effect(rows,'personal.comprehend',k,[k],'You can understand literal speech. Switch to your companion to speak.',{actor:k,slot});
      },{slot});
    };
    pay(hear,slot=>listen(slot,6));
    if(p.rituals.includes(hear)&&schoolBook(a,m.spentGrant))listen(0,ritual.seconds(s,hear));
  }
  if(cue?.id===image||seen?.id===image||!Number.isInteger(p.dc)||p.dc<=0)return;
  // Recheck sight without any light about to be replaced. Neither a map
  // entity nor cover, the reviewed 3 × 4 × 2 ft shade stays at this square.
  const after={...s,senses:(s.senses||[]).filter(v=>v.caster!==k)};
  if(!sees(after,k)||!sees(after,t))return;
  pay(image,slot=>{
    const replace=focused(s,k)?' · Ends concentration':'';
    offer(image,'slot','Silent Image · Painted shade here · Concentration 10 min or until leaving · Slot '+slot+
      ' · Action (6s)'+replace,rows=>{
      a.slots[slot-1]--;
      endFocus(s,k);
      (s.senses??=[]).push({id:image,caster:k,listener:t,place:m.place,at:m.position.slice(),
        dc:p.dc,aware:false,until:s.clock+600});
      E.tick(s,6,rows);
      E.effect(rows,'shade.cast',k,[k,t],'A silent painted shade appears beside you.',{actor:k,slot});
    },{slot});
  });
}
// 2014 PHB 270. The decision grants no detection and contains no identity.
// No already bound caster or inferred willing companion. Use the same
// equipment count and timer owners as ordinary supplies and sensory spells.
const ward='protection-from-evil-and-good';
function protects(s,k,index){
  const link=current(s,k);
  return link?.id===ward&&link.sources.includes(index)&&s.members[k].status==='alive'&&
    s.sheets[k].hp>0&&!s.fight?.effects?.[k]?.frozen;
}
// Match the measured board's free-hand test. Use the current equipped
// profile, never a spare weapon or shield found in the pack.
function canHandleVial(a,m,p){
  return !m.bound&&!m.light&&!m.silenced&&!a.loadout?.secondWeapon&&
    (!p.shield||p.primary?.id==='unarmed');
}
// XGE 151, Bless Water only. Pour from an owned full skin on confirmation.
// Keep the vial in hand for the entire uninterrupted interval. One discrete
// inventory event, no room liquid, loose object, person or vessel grant.
function ceremony(E,s,emit){
  const k=s.actor,a=s.sheets[k],m=s.members[k],q=m.equipment,id='ceremony';
  if(a.creator!==2||!(a.cls==='cleric'||a.cls==='paladin'&&a.level>=2)||
     !a.prepared.includes(id)||!m.position||
     !q||
     !require('./dm-house-lifecycle43.cjs').quiet(s))return;
  const p=C.profile(a);
  if(!canHandleVial(a,m,p))return;
  const owned=a.inventory.filter(i=>i.owner===k&&i.id!==m.spentGrant);
  const stocked=type=>Number.isSafeInteger(q[type])&&q[type]>0&&
    owned.some(i=>i.type===type&&i.quantity>=q[type]);
  if(!stocked('silver-25')||!stocked('vial')||!Number.isSafeInteger(q.water)||
     q.water<1||q.water>require('./session-kit43.cjs').waterskins(owned))return;
  const offer=(slot,seconds)=>{
    if(!Number.isSafeInteger(s.clock+seconds)||s.delays.some(d=>d.at<=s.clock+seconds))return;
    const method=slot?'slot':'ritual',warning=seconds>6&&focused(s,k)?' · Ends concentration':'';
    const cost=slot?'Slot '+slot+' · 1 h':ritual.cost(seconds);
    const key={id,method,slot,seconds,stamp:E.tag([s.play,k,m.position,m.place,s.clock,
      q.vial,q.water,q['silver-25'],m.blessedVials??0])};
    emit('ability',key,'Ceremony · Bless Water · Fill 1 vial, discard rest of skin water · Spend 25 gp silver · '+
      cost+warning,'ability',{run(rows){
        if(seconds>6)endFocus(s,k);
        if(slot)a.slots[slot-1]--;
        q.vial--;q.water--;q['silver-25']--;
        E.tick(s,seconds,rows);
        m.blessedVials=(m.blessedVials??0)+1;
        E.effect(rows,'ceremony.water',k,[k],'You made one vial of holy water. The waterskin is empty.');
      }});
  };
  a.slots.forEach((left,i)=>{if(left>0)offer(i+1,3600)});
  if(a.cls==='cleric'&&p.rituals.includes(id))offer(0,ritual.seconds(s,id));
}
function protection(E,subjects,s,emit){
  if(!subjects?.wardSources||!require('./dm-house-lifecycle43.cjs').quiet(s))return;
  const k=s.actor,m=s.members[k],a=s.sheets[k],made=m.blessedVials??0,
    count=made+(m.equipment?.['holy-water']??0);
  if(a.creator!==2||a.cards||!m.position||
     current(s,k)?.id===ward||!a.prepared.includes(ward)||!Number.isSafeInteger(count)||count<=0)return;
  const vial=a.inventory.find(i=>i.type==='holy-water'&&i.owner===k&&i.id!==m.spentGrant&&i.quantity>=count-made);
  if((!made&&!vial)||!canHandleVial(a,m,C.profile(a)))return;
  const sources=subjects.wardSources();
  if(!sources.length)return;
  const warning=focused(s,k)?' · Ends concentration':'';
  a.slots.forEach((n,i)=>{
    if(n<1)return;
    const slot=i+1,key={id:ward,target:k,method:'slot',slot,stock:count};
    emit('ability',key,'Protection from Evil and Good · Self · Spirit attacks and possession · Concentration 10 min · Slot '+
      slot+' · 1 holy water · 6s'+warning,'ability',{run(rows){
      endFocus(s,k);
      a.slots[i]--;
      if(made)m.blessedVials--;
      else m.equipment['holy-water']--;
      (s.senses??=[]).push({caster:k,id:ward,sources:[...sources],until:s.clock+600});
      E.tick(s,6,rows);
      E.effect(rows,'personal.protection',k,[k],'You use one holy water to ward yourself.',{actor:k,slot});
    }});
  });
}
module.exports={create,current,focused,endFocus,sensory,witnessed,ceremony,protection,protects};
