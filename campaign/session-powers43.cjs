'use strict';
const omens=require('./mystic10/n134-omens.cjs');
const extended=require('./session-extended-buffs.cjs');
const aid=require('./session-aid43.cjs');
const psiWards=()=>Object.hasOwn(C.creator2.classes,'mystic')?require('./mystic10/powers-rules.cjs').titles:{};
// Edition 2, out of combat. The reader is responsible for restricting the
// scene and approving an opaque choice. Never accept player-provided costs,
// targets, positions or dice. All rows are regenerated at confirmation.
const {isDeepStrictEqual:equal}=require('node:util');
const {Characters:C,CreatorCasting43:casting}=require('./game-runtime.cjs');
const {check,fields}=require('./rules-expansion/record.cjs');
const senses=require('./session-senses43.cjs');
const signals=require('./session-signals43.cjs');
const cards=require('./session-cards44.cjs');
const {waterskins}=require('./session-kit43.cjs');
const ids=['hero','ally'];
const known=(s,k)=>s.members[k].status==='alive'&&s.sheets[k].hp>0&&!s.members[k].emerged;
const keep=(s,key,list)=>{if(list.length)s[key]=list;else delete s[key]};
const activeAids=s=>(s.checkAids||[]).filter(x=>x.until>s.clock&&known(s,x.caster)&&known(s,x.target));
// A Trickery blessing lasts an hour or until granted again. It is not a
// concentration spell. Stopping or losing focus must leave it intact.
const blessings=s=>(s.blessings||[]).filter(x=>x.until>s.clock);
const aids=s=>[...activeAids(s),...blessings(s)];
const music=(s,k)=>s.inspirations?.find(x=>x.target===k&&x.left>0);
const berries=(s,k)=>(s.berries||[]).filter(row=>row.until>s.clock&&row.count>0&&(!k||row.owner===k));
const checkSpell=(s,k,q)=>aids(s).find(x=>x.target===k&&x.id===(q.kind==='save'?'resistance':'guidance'));
const chosen=(s,k)=>music(s,k)&&s.members[k].bardUse===music(s,k).caster;
const buff=(s,k,id)=>s.buffs?.find(x=>x.target===k&&x.spell===id&&x.left>0);
const focused=(s,k,id)=>s.concentrations?.some(x=>x.spell===id&&x.targets.includes(k)&&x.left>0);
// 2014 alternate AC calculations do not add together.
// https://rpg.stackexchange.com/questions/46569/
function armor(s,k,p){
  let ac=p.ac;
  if(p.kit==='unarmored'&&buff(s,k,'mage-armor'))ac=Math.max(ac,13+p.mods.dex+(p.shield?2:0));
  if(focused(s,k,'shield-of-faith'))ac+=2;
  ac+=omens.value(s,k,'warden');
  return focused(s,k,'barkskin')?Math.max(16,ac):ac;
}
function absorb(s,k,n){
  const temp=s.buffs?.find(x=>x.target===k&&x.hp>0);
  if(!temp||n<=0)return n;
  const taken=Math.min(n,temp.hp);
  temp.hp-=taken;
  if(!temp.hp)keep(s,'buffs',s.buffs.filter(row=>row!==temp));
  return n-taken;
}
// The encounter calls this once on a confirmed hostile defeat, with the
// actual actor who caused it (including retaliation on someone else's turn).
function darkBlessing(s,k){
  if(!ids.includes(k)||s.members[k].status!=='alive')return 0;
  const profile=C.profile(s.sheets[k]);
  if(!profile.features.includes('dark-ones-blessing'))return 0;
  const unit={id:k,profile,buffs:(s.buffs||[]).filter(x=>x.target===k)};
  const hp=Math.max(1,profile.level+profile.mods.cha);
  if(!casting.darkBlessing(unit,hp))return 0;
  s.buffs=[...(s.buffs||[]).filter(x=>x.target!==k),...unit.buffs];
  return hp;
}
function prepareCheck(s,k,q){
  if(s.fight||!known(s,k))return;
  if(q.skill==='Stealth'&&aids(s).some(x=>x.id==='blessing-of-the-trickster'&&x.target===k))q.advantage=1;
  if(q.kind==='passive')return;
  const member=s.members[k],resources=s.sheets[k].resources;
  if(member.tidesReady&&resources['tides-of-chaos']&&!q.advantage&&
      ['skill','save','ability'].includes(q.kind)){
    q.advantage=1;
    resources['tides-of-chaos']--;
    delete member.tidesReady;
  }
  const aid=checkSpell(s,k,q);
  if(aid)q.effects[aid.id]=true;
  if(chosen(s,k))q.effects.inspiration=6;
}
function bonuses(s,k,q,die){
  const out={};
  if(q.kind==='passive'||s.fight||!known(s,k))return out;
  const aid=checkSpell(s,k,q);
  if(aid&&q.effects[aid.id]){
    out[aid.id]=die(s,4);
    keep(s,'checkAids',activeAids(s).filter(row=>row!==aid));
  }
  if(q.effects.inspiration===6&&chosen(s,k)){
    out.inspiration=die(s,6);
    keep(s,'inspirations',s.inspirations.filter(row=>row.target!==k));
    delete s.members[k].bardUse;
  }
  return out;
}
function close(s,k,t){
  if(k===t)return true;
  const a=s.members[k],b=s.members[t];
  if(a.place!==b.place||b.fallen||a.fallen)return false;
  if(!a.position||!b.position)return false;
  return a.position[0]===b.position[0]&&Math.abs(a.position[1]-b.position[1])+
    Math.abs(a.position[2]-b.position[2])===1;
}
// 2014 PHB 217, 275. Use the tactical concentration record directly.
// The reader regenerates both the price and the outgoing focus before
// payment. A distinct caster can sustain another effect on the same ally.
const armorSpells={
  'shield-of-faith':{title:'Shield of Faith',rank:1,action:'Bonus action',benefit:'+2 AC'},
  barkskin:{title:'Barkskin',rank:2,action:'Action',benefit:'AC at least 16'}
};
function armorChoices(E,s,p,emit,adjacent,subjects){
  const k=s.actor,a=s.sheets[k];
  if(a.creator!==2||a.cards||s.members[k].active===false)return;
  for(const [id,term] of Object.entries(armorSpells)){
    if(!a.prepared.includes(id)||!p.prepared.includes(id))continue;
    const left=extended.armorRounds[id];
    const old=senses.focused(s,k);
    const replace=old?{concentrationKey:E.tag([k,s.clock,
      [s.senses,s.checkAids,s.concentrations,s.psiAuras].map(rows=>rows?.find(r=>r.caster===k)??null)])}:{};
    for(const target of ids){
      const m=s.members[target];
      if(!known(s,target)||m.fallen||m.active===false||focused(s,target,id))continue;
      if(k!==target&&!(id==='barkskin'?adjacent(s,k,target):subjects?.support?.(s,k,target,id)===true))continue;
      const who=k===target?'Yourself':s.sheets[target].name;
      a.slots.forEach((count,i)=>{
        const amount=i+1;
        if(amount<term.rank||!Number.isSafeInteger(count)||count<1||!(count<=p.maxSlots[i]))return;
        const prefix=term.title+' · '+who+' · ',warning=old?' · Ends current concentration':'';
        const terms=prefix+term.benefit+' · '+term.action+' · Slot '+amount+
          ' · Concentration · '+(left/10)+' min base';
        // The ordinary confirmation budget includes the whole target name.
        const label=Buffer.byteLength('Confirm · '+terms+warning)<=192?terms+warning:
          prefix+term.benefit+', '+(id==='barkskin'?'action':'bonus')+', focus '+(left/10)+'m · Slot '+amount+warning;
        const key={id,target,method:'slot',slot:amount,...replace};
        emit('ability',key,label,'ability',{run(rows){
          senses.endFocus(s,k);
          a.slots[i]--;
          // Only a newly paid cross-character effect can become split.
          const ward={caster:k,spell:id,targets:[target],left};
          if(target!==k)ward.wardSlot=amount;
          (s.concentrations??=[]).push(extended.arm(s,'concentrations',ward));
          C.profile(a);
          E.tick(s,6,rows);
          E.effect(rows,'personal.'+id,target,k===target?[k]:[k,target],terms+'.',{actor:k,id,target,amount});
        }});
      });
    }
  }
}
const labels={
  'tides-of-chaos':'Tides of Chaos','hold-tides':'Save Tides of Chaos for later',
  'end-concentration':'End concentration',
  druidcraft:'Druidcraft',prestidigitation:'Prestidigitation',
  'cure-wounds':'Cure Wounds','healing-word':'Healing Word','second-wind':'Second Wind',
  'lay-on-hands':'Lay on Hands','bardic-inspiration':'Bardic Inspiration',
  'use-inspiration':'Use Bardic Inspiration on the next check or save',
  'hold-inspiration':'Save Bardic Inspiration for later',
  'produce-flame':'Produce Flame','guidance':'Guidance','resistance':'Resistance',
  'blessing-of-the-trickster':'Blessing of the Trickster','preserve-life':'Preserve Life',
  'mage-armor':'Mage Armor','false-life':'False Life','armor-of-agathys':'Armor of Agathys',
  longstrider:'Longstrider',sanctuary:'Sanctuary',jump:'Jump',darkvision:'Darkvision',
  goodberry:'Goodberry','eat-berry':'Eat a goodberry','send-berry':'Give a goodberry'};
function create(E,subjects,flames){
  const observe=senses.create(E,subjects);
  // An adjoining cell may be on the far side of a closed barrier. Synthetic
  // tests with no scene adapter use an empty floor. A bound reader must
  // positively confirm the edge and never infer it from coordinates alone.
  const adjacent=(s,k,t)=>close(s,k,t)&&(k===t||!subjects||subjects.adjacent?.(s,k,t)===true);
  const reach=id=>(s,k,t)=>adjacent(s,k,t)||!s.fight&&subjects?.support?.(s,k,t,id)===true;
  const communicate=signals.create(E,adjacent,subjects?.mind,subjects?.message,subjects?.telepathy);
  function collect(s,send){
    const k=s.actor,m=s.members[k];
    if(!known(s,k)||s.pending||s.fight||s.ending||s.withdrawn||m.fallen||
      s.pursuit||s.world.returning||s.world.rider)return;
    const a=s.sheets[k];
    const emit=a.cls==='mystic'?require('./mystic10/n109-aura.cjs').fieldOffers(E,s,send):send;
    const toggle=(id,label,run)=>emit('ability',{id,target:k},label,'ability',{run(rows){
      run(rows);
      E.effect(rows,'personal.'+id,k,[k],label+'.',{actor:k,id});
    }});
    if(a.pugilist){
      const persona=a.subclass==='arena-royale',detect=a.subclass==='bloodhound-bruisers';
      if(persona)toggle('ring-persona',a.pugilist.persona?'Dismiss persona':'Adopt persona',rows=>{
        a.pugilist.persona=!a.pugilist.persona;
        if(!a.pugilist.persona)delete m.classBoost;
        E.tick(s,6,rows);
      });
      if(detect&&a.resources.moxie||persona&&a.pugilist.persona&&a.resources.persona)
        toggle('class-boost',m.classBoost?'Cancel reserved check benefit':
          detect?'Investigation, Insight or Perception · Advantage · 1 Moxie on next eligible check':
            'Charisma check · Add STR modifier · 1 Persona point on next eligible check',()=>{
          if(m.classBoost)delete m.classBoost;else m.classBoost=true;
        });
    }
    if(a.cards?.blackjack&&!a.cards.choice.length)
      toggle('next-blackjack',m.nextBlackjack?'Cancel Blackjack':'Blackjack · 20 + 1 on next active check or save',()=>{
        if(m.nextBlackjack)delete m.nextBlackjack;else m.nextBlackjack=true;
      });
    if(a.cls==='mystic'&&subjects&&require('./dm-house-lifecycle43.cjs').quiet(s))
      require('./mystic10/powers-rules.cjs').collect(C,E,s,emit,adjacent);
    // Target one spell effect the caster personally created and can
    // already identify on themself. Never enumerate a room or another actor.
    const dispel=a.racialAward?.uses.find(u=>u.spell==='dispel-magic');
    if(dispel&&a.id===k&&!m.bound&&!a.loadout?.secondWeapon&&a.racialAward.provider==='feat-xge-drow-high-magic'&&s.creationRules?.racialFeat===true&&
        a.resources[dispel.pool]===1&&dispel.rank===3&&require('./dm-house-lifecycle43.cjs').quiet(s)){
      // Closed list of personal House effects. The current level 1–5
      // reader never upcasts these beyond the automatic removal threshold.
      const names={'mage-armor':'Mage Armor','false-life':'False Life','armor-of-agathys':'Armor of Agathys',
        longstrider:'Longstrider',jump:'Jump',sanctuary:'Sanctuary',darkvision:'Darkvision',shillelagh:'Shillelagh'};
      for(const row of s.buffs||[]){
        if(row.target!==k||row.caster!==k||!Object.hasOwn(names,row.spell)||a.level>5||
            !Number.isInteger(row.left)||row.left<1||
            (row.slot!==undefined&&(!Number.isInteger(row.slot)||row.slot<1||row.slot>3))||
            s.buffs.some(x=>x!==row&&x.target===k&&x.spell===row.spell))continue;
        const id='dispel-magic',key={id,target:k,effect:row.spell};
        const label='Dispel Magic · End your '+names[row.spell]+' · Drow High Magic · Action · 1 use';
        emit('ability',key,label,'ability',{run(rows){
          check(a.resources[dispel.pool]===1&&s.buffs.includes(row));
          a.resources[dispel.pool]--;
          keep(s,'buffs',s.buffs.filter(x=>x!==row));
          C.profile(a);
          E.tick(s,6,rows);
          E.effect(rows,'personal.'+id,k,[k],label+'.',{actor:k,id,target:k,ended:row.spell});
        }});
      }
    }
    require('./session-utility57.cjs').collect(E,s,emit,reach('prayer-of-healing'));
    aid.collect(E,s,emit,reach('aid'));
    flames?.collect(E,s,emit);
    senses.sensory(E,subjects,s,emit);
    senses.witnessed(E,subjects,s,emit,adjacent);
    senses.ceremony(E,s,emit);
    senses.protection(E,subjects,s,emit);
    actions(s,emit);
    if(!s.sheets.hero.cards?.kitty&&!s.sheets.ally.cards?.kitty)return;
    const other=k==='hero'?'ally':'hero';
    const recipient=known(s,other)&&adjacent(s,k,other)?other:null;
    for(const stored of cards.kitty(E,s,emit,recipient))actions(s,emit,stored);
  }
  function actions(s,emit,stored,room=false,funding=null){
    const k=s.actor,a=s.sheets[k],m=s.members[k];
    const p=C.profile(a),r=a.resources,has=id=>p.features.includes(id),
      owns=types=>a.inventory.some(i=>i.id!==m.spentGrant&&types.includes(i.type)&&i.quantity);
    const pack=stored?(stored.slot?{leveled:stored}:{cantrip:stored}):funding||cards.options(E,s,p,emit);
    const push=(op,key,label,verb)=>{
      if(stored&&(key.id!==stored.spell||['inspect','move'].includes(key.method)))return;
      const type=stored?(stored.slot?'leveled':'cantrip'):cards.cast(a,key);
      if(!type)return emit(op,key,label,verb);
      const payment=pack[type];
      // Identify takes a minute. Ace in the Hole only covers action or bonus casts.
      if(!payment||pack.ace&&key.id==='identify')return;
      if(payment.safeAfter&&!payment.safeAfter(room?0:key.id==='identify'?60:key.id==='mage-hand'?12:6))return;
      emit(op,{...key,payment:payment.key},label+' · '+payment.cost,verb,{payment,key,label});
    };
    const offer=(id,target,price,amount=0)=>{
      const title=labels[id]+(target==='both'?' · Both characters':target!==k?' · '+s.sheets[target].name:'')+
        (price?' · '+price:'');
      push('ability',{id,target,amount},title,'ability');
    };
    const prepared=id=>stored?stored.spell===id:a.prepared.includes(id);
    const slot=(id,target,name,minimum=1)=>{
      if(!prepared(id))return;
      if(pack){
        if(pack.leveled&&pack.leveled.slot>=minimum)offer(id,target,name,pack.leveled.slot);
      }else a.slots.forEach((n,i)=>{if(n&&i+1>=minimum)offer(id,target,name+' · slot '+(i+1),i+1)});
    };
    const ownBerries=berries(s,k);
    if(senses.focused(s,k))offer('end-concentration',k,'No action');
    if(r['tides-of-chaos'])offer(m.tidesReady?'hold-tides':'tides-of-chaos',k,
      m.tidesReady?'No action':'Advantage on next eligible check or save, including initiative · 1 use');
    // Only the caster's own unlit supplies. An instantaneous ignition
    // needs no tinderbox. No new story item, permission or target.
    const learned=id=>stored?stored.spell===id:a.cantrips.includes(id);
    const cantrip=id=>learned(id)||p.innate.includes(id);
    if(pack&&learned('light')&&!m.light)
      push('ability',{id:'light',target:k,amount:0},'Light · Action · 1 hour','ability');
    if(!m.light)for(const id of ['druidcraft','prestidigitation']){
      if(!cantrip(id))continue;
      for(const supply of ['torch','candle'])if(m.equipment?.[supply]>0)
        push('ability',{id,target:k,amount:0,supply},labels[id]+' · Light 1 '+supply+' · 1 hour','ability');
    }
    if(cantrip('thaumaturgy')&&['torch','candle','oil'].includes(m.light?.kind)&&m.light.until>s.clock+6){
      const active=m.light.tint?.until>s.clock;
      if(active)push('ability',{id:'thaumaturgy',target:k,amount:0,tint:'end'},
        'Thaumaturgy · Restore ordinary flame · Action','ability');
      else for(const tint of ['blue','green','violet'])
        push('ability',{id:'thaumaturgy',target:k,amount:0,tint},
          'Thaumaturgy · Turn your flame '+tint+' · Up to 1 min','ability');
    }
    if(music(s,k))offer(chosen(s,k)?'hold-inspiration':'use-inspiration',k,'1d6');
    if(cantrip('produce-flame')&&!m.light)offer('produce-flame',k,'10 minutes of light');
    const material=owns(['components'])||
      a.cls==='druid'&&owns(['mistletoe','totem','wooden-staff','yew-wand'])||
      a.cls==='bard'&&owns(['bagpipes','drum','dulcimer','flute','lute','lyre','horn','panflute','shawm','viol'])||
      ['wizard','sorcerer','warlock'].includes(a.cls)&&owns(['crystal','orb','rod','staff','wand']);
    if(!room)communicate.options(s,push,material,pack?.cantrip);
    const components=material||(['cleric','paladin'].includes(a.cls)&&owns(['amulet','reliquary','emblem']));
    if(!room)observe.options(s,push,components,pack?.leveled,pack?.cantrip);
    if(!room&&!stored&&components)armorChoices(E,s,p,emit,adjacent,subjects);
    if((components||pack?.leveled)&&prepared('create-or-destroy-water')){
      const full=m.equipment?.water,total=waterskins(a.inventory);
      if(total&&Number.isInteger(full)&&full>=0&&full<=total){
        const water=(mode,label)=>{
          if(pack){
            if(pack.leveled)push('ability',{id:'create-or-destroy-water',target:k,amount:pack.leveled.slot,mode},
              label+' · Open one waterskin · 4 pints','ability');
            return;
          }
          a.slots.forEach((left,i)=>{
            if(left)push('ability',{id:'create-or-destroy-water',target:k,amount:i+1,mode},
              label+' · Open one waterskin · 4 pints · Slot '+(i+1),'ability');
          });
        };
        if(full>0)water('destroy','Destroy water');
        if(full<total)water('create','Create water');
      }
    }
    if(has('armor-of-shadows')&&p.kit==='unarmored'&&!buff(s,k,'mage-armor'))
      offer('mage-armor',k,'Armor of Shadows · no slot');
    if(has('fiendish-vigor')&&!s.buffs?.some(row=>row.target===k&&row.hp))
      offer('false-life',k,'Fiendish Vigor · no slot');
    if(material){
      slot('goodberry',k,'10 berries');
      // No silent replacement of existing temporary HP.
      if(!s.buffs?.some(row=>row.target===k&&row.hp)){
        slot('false-life',k,'Temporary HP · 1 hour');
        slot('armor-of-agathys',k,'Temporary HP · 1 hour');
      }
    }
    for(const t of ids){
      if(room&&k!==t&&s.sheets[t].hp===0&&adjacent(s,k,t)){
        slot('cure-wounds',t,'Action');
        if(E.canSee(s,k))slot('healing-word',t,'Bonus action');
        continue;
      }
      if(!known(s,t))continue;
      const near=adjacent(s,k,t);
      if(!near&&(room||stored||!subjects?.support))continue;
      const b=s.sheets[t],{hp,maxHp:max}=aid.read(s,t);
      const ward=()=>slot('sanctuary',t,'Bonus action · 1 minute · WIS DC '+p.dc+' · No area protection');
      if(!near){
        if(components&&prepared('sanctuary')&&!buff(s,t,'sanctuary')&&subjects.support(s,k,t,'sanctuary'))ward();
        if(hp<max&&prepared('healing-word')&&subjects.support(s,k,t,'healing-word'))
          slot('healing-word',t,'Bonus action');
        continue;
      }
      // Longstrider remains distinct from class-slot casts and card payments.
      // A class focus does not replace components for this racial grant.
      const wood=a.racialAward?.uses.find(u=>u.spell==='longstrider');
      if(!room&&!stored&&wood&&r[wood.pool]===1&&owns(['components'])&&!buff(s,t,'longstrider'))
        offer('longstrider',t,'Wood Elf Magic · +10 ft · 1 hour · 1 use');
      if(components&&!buff(s,t,'sanctuary'))ward();
      if(components&&!buff(s,t,'jump'))slot('jump',t,'Action · Triple jump distance for 1 minute · Same speed');
      if(material){
        if(!pack&&C.profile(b).darkvision<60&&!buff(s,t,'darkvision'))
          slot('darkvision',t,'Action · See in darkness to 60 ft · 8 hours',2);
        if(C.profile(b).kit==='unarmored'&&!buff(s,t,'mage-armor'))slot('mage-armor',t,'8 hours');
        if(!buff(s,t,'longstrider')){
          slot('longstrider',t,'+10 ft · 1 hour');
          if(k!==t&&!buff(s,k,'longstrider')&&a.prepared.includes('longstrider')&&a.slots[1])
            offer('longstrider','both','+10 ft · 1 hour · slot 2',2);
        }
      }
      const missing=max-hp;
      if(missing>0){
        if(t===k&&a.wind)offer('second-wind',k,'Bonus action · 1 use');
        if(t===k&&ownBerries.length)offer('eat-berry',k,ownBerries[0].count+' left');
        for(let n=1;n<=Math.min(missing,r['lay-on-hands']||0);n++)
          offer('lay-on-hands',t,n+' HP · '+n+' of '+r['lay-on-hands']+' points',n);
        if(has('preserve-life')&&r['channel-divinity']&&owns(['amulet','emblem','reliquary'])){
          const n=Math.min(5*a.level,Math.floor(max/2)-hp);
          if(n>0)offer('preserve-life',t,n+' HP · Channel Divinity',n);
        }
        slot('cure-wounds',t,'Action');
        if(E.canSee(s,k))slot('healing-word',t,'Bonus action');
      }
      if(k!==t){
        if(ownBerries.length)offer('send-berry',t,'1 berry');
        if(r['bardic-inspiration']&&!music(s,t))offer('bardic-inspiration',t,'Bonus action · 1 use');
      }
      for(const id of ['guidance','resistance','blessing-of-the-trickster']){
        const trick=id==='blessing-of-the-trickster';
        if(room&&id==='resistance'&&!components&&!pack?.cantrip)continue;
        const wood=!stored&&a.id===k&&!m.bound&&s.creationRules?.racialFeat===true&&a.racialAward?.cantrip===id&&id==='resistance'&&owns(['components']);
        if(trick?(!has(id)||k===t):!learned(id)&&!wood&&!(id==='guidance'&&!stored&&a.racialAward?.cantrip===id))continue;
        if(aids(s).some(x=>x.id===id&&x.target===t))continue;
        const end=!trick&&senses.focused(s,k);
        offer(id,t,(trick?'Stealth · 1 hour':id==='guidance'?'Next check · 1 minute':'Next save · 1 minute')+
          (end?' · Ends current concentration':''));
      }
    }
  }
  // Only the reader's normal choice fields leave this module. The fifth
  // argument contains host closures rebuilt on a confirmed decision.
  function options(s,push){
    collect(s,(op,key,label,verb)=>push(op,key,label,verb));
  }
  function perform(s,c,rows){
    let label,handler;
    collect(s,(op,key,text,verb,h)=>{if(c.op===op&&equal(c.key,key)){label=text;handler=h}});
    check(!!label&&(!c.label||c.label===label));
    if(handler){
      fields(c,['op','key','label'],['verb','mode']);
      check(c.label===label&&(c.verb===undefined||c.verb==='ability')&&c.mode==null);
    }
    const result=commit(s,c,rows,label,handler);
    handler?.after?.(rows);
    return result;
  }
  function commit(s,c,rows,label,handler){
    if(handler?.run)return handler.run(rows);
    const payment=handler?.payment;
    if(payment){
      c={...c,key:handler.key,label:handler.label};
      label=handler.label;
    }
    if(Object.hasOwn(c.key,'signal')||Object.hasOwn(c.key,'subject')){
      const api=Object.hasOwn(c.key,'signal')?communicate:observe;
      api.perform(s,c,rows,payment);
      payment?.commit();
      return;
    }
    return resolve(s,c,rows,label,payment,false);
  }
  // Host-only candidate closures. The reader filters the eligible spell
  // family and checks the exact command again on confirmation.
  function room(s,visit,funding=null){
    if(!s.fight||s.fight.board||s.fight.reaction||s.pending||!subjects?.adjacent||
       !!s.sheets[s.actor].cards!==!!funding)return;
    actions(s,(op,key,label,verb,handler)=>{
      if(op!=='ability'||!!handler?.payment!==!!funding)return;
      visit(key,label,rows=>resolve(s,{key:handler?.key??key},rows,handler?.label??label,handler?.payment,true));
    },null,true,funding);
  }
  function resolve(s,c,rows,label,payment,inFight){
    const k=s.actor,a=s.sheets[k],p=C.profile(a),r=a.resources;
    const {id,target:t,amount:n}=c.key;
    const b=s.sheets[t]||a;
    const data={actor:k,id,target:t,amount:n};
    const buffStart=s.buffs?.length??0;
    const heal=n=>{
      require('./roll-public.cjs').healing(data,n);
      data.healed=aid.heal(s,t,Math.max(0,n));
      label+=' · '+data.healed+' HP restored';
    };
    const spend=()=>{
      if(payment)return check(payment.slot===n&&n>0);
      check(n>0&&a.slots[n-1]>0);a.slots[n-1]--;
    };
    const consume=()=>{
      const batch=berries(s,k)[0];check(!!batch);
      batch.count--;keep(s,'berries',berries(s));
      return batch;
    };
    const life=!payment?.holder&&p.features.includes('disciple-of-life')?2+n:0;
    let seconds=6;
    switch(id){
      case 'darkvision':
        spend();
        (s.buffs??=[]).push({spell:id,caster:k,target:t,left:4800});
        break;
      case 'jump':case 'sanctuary':
        spend();
        (s.buffs??=[]).push({spell:id,caster:k,target:t,left:10});
        break;
      case 'create-or-destroy-water':
        spend();
        data.mode=c.key.mode;
        s.members[k].equipment.water+=data.mode==='create'?1:-1;
        break;
      case 'second-wind':
        a.wind--;data.roll=E.die(s,10);heal(data.roll+a.level);break;
      case 'lay-on-hands':r[id]-=n;heal(n);break;
      case 'preserve-life':r['channel-divinity']--;heal(n);break;
      case 'cure-wounds':case 'healing-word':
        spend();data.rolls=Array.from({length:n},()=>E.die(s,id==='healing-word'?4:8));
        heal(data.rolls.reduce((x,y)=>x+y,(payment?.mod??p.mods[p.casting])+life));break;
      case 'goodberry':
        spend();s.berries=berries(s).concat({owner:k,count:10,heal:1+life,until:s.clock+86400});break;
      case 'mage-armor':case 'longstrider':case 'false-life':case 'armor-of-agathys':{
        if(n)spend();
        else if(id==='longstrider'){
          const wood=a.racialAward?.uses.find(u=>u.spell===id);
          check(!inFight&&!payment&&wood&&r[wood.pool]===1);
          r[wood.pool]--;
        }
        const slot=n||1;
        if(id==='false-life')data.roll=E.die(s,4);
        const hp=id==='armor-of-agathys'?5*slot:id==='false-life'?data.roll+4+5*(slot-1):0;
        if(hp)label+=' · '+hp+' temp HP';
        for(const target of t==='both'?ids:[t])
          (s.buffs??=[]).push({spell:id,caster:k,target,left:id==='mage-armor'?4800:600,...(hp?{hp,slot}:{})});
        break;
      }
      case 'eat-berry':heal(consume().heal);break;
      case 'send-berry':{
        const batch=consume();
        const existing=berries(s,t).find(x=>x.until===batch.until&&x.heal===batch.heal);
        if(existing)existing.count++;
        else s.berries=berries(s).concat({...batch,owner:t,count:1});
        break;
      }
      case 'light':check(payment);s.members[k].light={kind:'magic',until:s.clock+3600};break;
      case 'produce-flame':s.members[k].light={kind:'produce-flame',until:s.clock+600};break;
      case 'thaumaturgy':{
        const light=s.members[k].light;
        data.tint=c.key.tint;
        if(data.tint==='end')delete light.tint;
        else light.tint={color:data.tint,until:Math.min(light.until,s.clock+60)};
        break;
      }
      case 'prestidigitation':case 'druidcraft':{
        const {supply}=c.key,m=s.members[k];
        m.equipment[supply]--;
        m.light={kind:supply,until:s.clock+3600};
        data.supply=supply;
        break;
      }
      case 'end-concentration':senses.endFocus(s,k);seconds=0;break;
      case 'tides-of-chaos':s.members[k].tidesReady=true;seconds=0;break;
      case 'hold-tides':delete s.members[k].tidesReady;seconds=0;break;
      case 'bardic-inspiration':
        r[id]--;delete s.members[t].bardUse;
        (s.inspirations??=[]).push({caster:k,target:t,left:100});break;
      case 'hold-inspiration':case 'use-inspiration':
        seconds=0;
        if(id==='hold-inspiration')delete s.members[k].bardUse;
        else s.members[k].bardUse=music(s,k).caster;
        break;
      case 'blessing-of-the-trickster':
        s.blessings=blessings(s).filter(x=>x.caster!==k).concat({caster:k,target:t,id,until:s.clock+3600});
        break;
      case 'guidance':case 'resistance':
        senses.endFocus(s,k);
        s.checkAids=activeAids(s).concat({caster:k,target:t,id,until:s.clock+60});
        break;
      default:check(false);
    }
    C.profile(a);if(k!==t&&t!=='both')C.profile(b);
    if(!inFight&&s.extendedBuffs===1){
      for(const row of s.buffs?.slice(buffStart)??[])extended.arm(s,'buffs',row);
      if(id==='guidance'||id==='resistance')extended.arm(s,'checkAids',s.checkAids.at(-1));
    }
    if(seconds&&!inFight)E.tick(s,seconds,rows);
    payment?.commit();
    E.effect(rows,'personal.'+id,t==='both'?k:t,t==='both'?ids.slice():k===t?[k]:[k,t],label+'.',data);
  }
  return {options,perform,room};
}
// The journal belongs to one character. Never describe an absent recipient,
// a caster's other targets, or a hidden room timer in this projection.
function describe(s,k,shared=false){
  if(!s.members?.[k]||!s.sheets?.[k])return [];
  const out=[],m=s.members[k];
  // The companion tab can show timed buffs. Hands, private notes and
  // effects tied to a particular location belong to the active journal.
  if(!shared){
    if(cards.applies(s.sheets[k]))out.push(...cards.describe(s.sheets[k],C.profile(s.sheets[k])));
    out.push(...cards.heldNames(s,k),...omens.describe(s,k));
  }
  const time=(name,n,row)=>{
    if(row?.waiting===1)return out.push(name+' · '+extended.phase);
    if(n>0)out.push(name+' · '+(n>=60?Math.floor(n/60)+'m ':'')+(n%60||n<60?n%60+'s ':'')+'left');
  };
  const rounds=(label,row)=>time(label,row.left*6-(row.seconds||0),row);
  const title=id=>id.replaceAll('-',' ').replace(/\b[a-z]/g,c=>c.toUpperCase());
  const boxer=s.sheets[k].pugilist;
  if(boxer){
    time('Dig Deep',boxer.deep);time('Dread Hand',boxer.dread);
    if(boxer.persona)out.push('Persona active');
    if(m.classBoost)out.push('Check benefit reserved');
  }
  if(!shared&&m.nextBlackjack&&s.sheets[k].cards?.blackjack)out.push('Blackjack reserved');
  const award=s.sheets[k].racialAward;
  if(award?.cantrip)out.push('Wood Elf Magic · Pass without Trace unavailable');
  else if(award?.increase)out.push('Fey Teleportation · +1 '+award.increase.stat.toUpperCase()+' · Sylvan');
  else if(award)out.push('Drow High Magic · Levitate unavailable · Personal Dispel Magic · '+
    (s.sheets[k].resources['feat-xge-drow-high-magic-dispel-magic']?'1 use':'Spent until long rest'));
  if(m.light)time(m.light.kind==='produce-flame'?'Produce Flame':'Light',m.light.until-s.clock);
  if(m.snuffedFlame)time('Unlit '+m.snuffedFlame.kind+' · fuel',m.snuffedFlame.remaining);
  if(m.light?.tint)time('Thaumaturgy · '+m.light.tint.color+' flame',m.light.tint.until-s.clock);
  if(m.barbsUntil>s.clock)time('Silvery Barbs · next attack, check or save',m.barbsUntil-s.clock);
  if(m.tidesReady&&s.sheets[k].resources['tides-of-chaos'])
    out.push('Tides of Chaos · next eligible check or save, including initiative');
  if(!shared){
    if(m.disguise?.until>s.clock)time('Disguise Self · traveler',m.disguise.until-s.clock);
    if(m.script?.until>s.clock)out.push('Illusory Script · '+(m.script.reader?'shared':'private')+
      ' · '+Math.ceil((m.script.until-s.clock)/3600)+' h left (rounded up)');
    if(m.comprehendUntil>s.clock)time('Comprehend Languages · listening',m.comprehendUntil-s.clock);
    if(m.chime?.until>s.clock)time('Minor Illusion · stationary chime',m.chime.until-s.clock);
    const sense=senses.current(s,k);
    if(sense)time(title(sense.id)+' · concentrating',sense.until-s.clock,sense);
    if(m.hand?.place===m.place&&equal(m.hand.position,m.position))time('Mage Hand',m.hand.until-s.clock);
  }
  for(const row of aids(s)){
    if(row.target===k||row.caster===k)
      time(labels[row.id]+(row.caster===k&&row.id!=='blessing-of-the-trickster'?' · concentrating':''),row.until-s.clock,row);
  }
  for(const row of s.psiAuras||[])if(row.caster===k||row.targets.includes(k))
    time('Comforting Aura'+(row.caster===k?' · concentrating':''),row.until-s.clock);
  for(const row of s.concentrations||[]){
    if(row.caster===k||row.targets.includes(k))
      rounds((armorSpells[row.spell]?.title??title(row.spell))+(row.caster===k?' · concentrating':''),row);
  }
  for(const row of s.buffs||[])if(row.target===k){
    if(Object.hasOwn(psiWards(),row.spell))
      out.push(psiWards()[row.spell]+' · '+row.hp+' temp HP');
    else if(row.spell==='dark-ones-blessing')out.push('Dark One’s Blessing · '+row.hp+' temp HP');
    else rounds(title(row.spell)+(row.hp?' · '+row.hp+' temp HP':''),row);
  }
  if(music(s,k))rounds('Bardic Inspiration · 1d6 · '+(chosen(s,k)?'next check or save':'held'),music(s,k));
  for(const batch of berries(s,k))time('Goodberry × '+batch.count,batch.until-s.clock);
  return out;
}
// Locks are offered by the measured object or passage, never by a guessed
// target name. Recompute payment at commitment like other exploration casts.
function knockSlot(s,k){
  const a=s.sheets[k];
  if(!a?.hp||!a.prepared.includes('knock')||s.fight||a.cards)return 0;
  return a.slots.findIndex((n,i)=>i>=1&&n>0)+1;
}
function knock(s,k,E,rows){
  const slot=knockSlot(s,k);check(slot>=2);
  s.sheets[k].slots[slot-1]--;
  const witnesses=Object.keys(s.members).filter(id=>s.members[id].place===s.members[k].place&&s.members[id].status==='alive');
  E.effect(rows,'spell.knock',k,witnesses,'Knock · Slot '+slot+' · The lock opens with a loud noise.',{slot});
  if(!s.world.returning)E.tick(s,6,rows);
}
module.exports={knockSlot,knock,create,prepareCheck,bonuses,berries,aids,describe,armor,absorb,buff,darkBlessing};
