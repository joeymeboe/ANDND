'use strict';
// Display only. Keep the original label in the authenticated offer, the
// pending command, history and receipts. Never inspect the defender or RNG.
const {Characters,DMRules,CreatorCasting43:casting,SpellPractice,TarocchiDeck44:deck,Tactics}=require('./game-runtime.cjs');
const {describe}=require('./spell-preview.cjs');
const bolt=require('./spell-levels/0/fire-bolt.cjs');
const rays=require('./spell-levels/2/scorching-ray.cjs');
const aid=require('./session-aid43.cjs');
const prefix='Confirm · ';
const personal=new Set(['cure-wounds','healing-word','goodberry','false-life','armor-of-agathys',
  'guidance','resistance','prayer-of-healing','mage-armor']);
const local=new Set(['fire-bolt','ray-of-frost','sacred-flame','eldritch-blast','missile']);
const diceAt=level=>bolt.spec({rank:0,characterLevel:level}).hit.count;
// Count equiprobable rolls without sampling the live roll stream. Only
// the active character's own known missing HP can support these odds.
function full(heal,health){
  const {count,sides,flat}=heal,{hp,maxHp}=health||{};
  if(!Number.isInteger(count)||count<1||count>9||!Number.isInteger(flat)||
    !Number.isInteger(hp)||!Number.isInteger(maxHp)||hp<=0||hp>=maxHp)return '';
  let weights=[1];
  for(let die=0;die<count;die++){
    const next=Array(weights.length+sides).fill(0);
    weights.forEach((ways,n)=>{
      for(let face=1;face<=sides;face++)next[n+face]+=ways;
    });
    weights=next;
  }
  const ways=weights.slice(Math.max(0,maxHp-hp-flat)).reduce((a,b)=>a+b,0);
  const total=sides**count,n=Math.round(10000*ways/total)/100;
  const percent=ways&&n===0?'<0.01':ways<total&&n===100?'>99.99':n;
  return ' · '+percent+'% to fill your HP';
}
function fieldHealth(s,key,seconds=key.id==='prayer-of-healing'?600:6){
  if(key.payment||!(key.target===s.actor||key.id==='prayer-of-healing'&&key.target==='both')||
     !s.members?.[s.actor]||!Number.isInteger(s.sheets?.[s.actor]?.hp))return;
  if(s.aid&&(!s.aid.extra||!Array.isArray(s.aid.sources)))return;
  const health=aid.read(s,s.actor);
  if(health.until!==null&&(!Number.isInteger(s.clock)||
      health.until<=s.clock+seconds))return;
  return health;
}
function benefit(id,slot,p,health){
  const life=p.features?.includes('disciple-of-life')?2+slot:0;
  switch(id){
    case 'guidance':case 'resistance':return '+1d4';
    case 'mage-armor':return 'Base AC 13 + DEX';
    case 'goodberry':return (1+life)+' HP each · 24 h';
    case 'armor-of-agathys':{
      const hp=5*slot;
      return hp+' temp HP · While active, melee attackers take '+hp+' cold on hit (base)';
    }
    case 'false-life':return (5*(slot||1))+'–'+(5*(slot||1)+3)+' temp HP';
    case 'healing-word':case 'cure-wounds':case 'prayer-of-healing':{
      // Report the roll. The target's HP cap and conditions stay private.
      const heal={count:slot,sides:id==='healing-word'?4:8,flat:p.mods[p.casting]+life};
      return describe({heal})+' (roll)'+full(heal,health);
    }
  }
}
const range=(count,sides,type,add=0)=>Math.max(0,count+add)+'–'+Math.max(0,count*sides+add)+' '+type;
const missile=slot=>range(2+slot,4,'force',2+slot)+' base · No attack roll';
const blackjack=count=>'Blackjack · 100% to hit · '+range(2*count,8,'cold')+' critical base';
const attack=text=>text+' on hit (base) · Hit chance unknown';
function save(ability,dc,amount,half,count,sides){
  return (amount?amount+' base · ':'')+ability.toUpperCase()+' save DC '+dc+
    (amount?(half?' for half ('+Math.floor(count/2)+'–'+Math.floor(count*sides/2)+')':' negates'):'')+' · Save chance unknown';
}
// Use the signed Tarocchi casting choice without rebuilding or validating
// a deck. The only room card effects needing these numbers are the aid
// cantrip and the paid heal. The latter has no cleric Life bonus.
function fundedBenefit(s,id,slot){
  if(id==='resistance'&&!slot)return '+1d4';
  if(id!=='cure-wounds'||slot<1)return '';
  const a=s.sheets[s.actor],ability=a.picks?.['class-casting']?.[0],score=a.scores?.[ability];
  if(a.cls!=='tarocchi'||!Number.isInteger(score))return '';
  return describe({heal:{count:slot,sides:8,flat:DMRules.mod(score)}})+' (roll)';
}
// N2.7/8 issue already-funded room commands with spell/slot/key in place
// of the field id/amount/target. Resolve only that public offer. Room casts
// have no six-second debit. The normal turn clock advances independently.
function roomBenefit(s,cmd,profile){
  const {spell:id,slot,key:target,payment}=cmd;
  if(!personal.has(id)||!Number.isInteger(slot)||slot<0)return '';
  if(payment&&(payment.owner!==s.actor||payment.ace||payment.kitty))return '';
  if(payment)return fundedBenefit(s,id,slot);
  const heal=id==='healing-word'||id==='cure-wounds';
  if(heal&&!slot)return '';
  const health=heal?fieldHealth(s,{id,target,payment},0):undefined;
  return benefit(id,slot,profile(),health);
}
// A Kitty uses the casting modifier locked into the authorized card.
// Never use the holder's class features, owner sheet stats or future draw.
function storedBenefit(s,key){
  const {owner,holder,card}=key.payment;
  if(holder!==s.actor||!['hero','ally'].includes(owner))return '';
  const k=s.sheets[owner]?.cards?.kitty;
  if(!k||k.holder!==holder||k.card!==card||k.spell!==key.id||k.slot!==key.amount)return '';
  if(k.spell==='resistance')return '+1d4';
  if(k.spell!=='cure-wounds'||!Number.isInteger(k.level)||k.level<3||k.level>20||
     !Number.isInteger(k.attack)||!Number.isInteger(k.slot)||k.slot<1||k.slot>5)return '';
  return describe({heal:{count:k.slot,sides:8,flat:k.attack-DMRules.proficiency(k.level)}})+' (roll)';
}
// Only the signed offer identifies the selected face and quotes +1 exhaustion
// on an unmatched Mau card. No deck validation, future draws or RNG here.
const validCard=c=>Number.isInteger(c)&&c>=0&&c<=53;
function mau(level,card,label){
  if(!validCard(card)||!label.split(' · ').includes(deck.label(card)))return null;
  const tired=label.split(' · ').includes('+1 exhaustion');
  return {count:Math.min(4,diceAt(level)+Number(!tired)),
    rank:Math.min(deck.maximum(level),deck.slot(card,level)+Number(!tired))};
}
function cardHit(id,slot,count,max=false){
  if(id==='magic-missile'||id==='missile')return max?5*(2+slot)+' force base':range(2+slot,4,'force',2+slot);
  if(id==='scorching-ray')return rays.spec({rank:slot}).target.max+' × 2–12 fire on hit';
  const type={'ray-of-frost':'cold','chill-touch':'necrotic','shocking-grasp':'lightning'}[id];
  // Ordinary Straight Flush maximizes the damage dice after a hit.
  // The d20 still determines hit, miss and whether dice are doubled.
  if(max&&id==='ray-of-frost')return 8*count+' cold on hit ('+16*count+' critical)';
  return type?range(count,8,type)+' on hit':'';
}
function pokerRoom(s,cmd){
  const a=s.sheets[s.actor],m=s.fight?.effects?.[s.actor]?.poker;
  if(a.subclass!=='poker'||!m)return '';
  const hit=q=>q&&validCard(q.card)?cardHit(q.spell,deck.slot(q.card,a.level),diceAt(a.level),m.hand==='straight-flush'):'';
  const first=hit(m.first||cmd);
  if(!first)return '';
  if(m.hand==='two-pair'&&m.first&&hit(cmd))
    return 'Spend hand · Discard 2 · '+first+' then '+hit(cmd)+' if alive';
  if(m.hand==='four-of-a-kind'&&m.targets?.length>1)
    return 'Spend hand · Discard 4 · '+first+' each · Hit chance unknown';
  if(m.hand==='straight-flush')return 'Discard hand · '+first+(cmd.spell==='missile'?' · No attack roll':' · Hit chance unknown');
  return '';
}
function battle(s,cmd,profile,label){
  if(cmd.action==='poker-confirm')return pokerRoom(s,cmd);
  // These are commitments, unlike rank, face and spell navigation.
  // Read the offered face only. No deck or future targets are needed.
  if(['card-store','card-force'].includes(cmd.action)){
    if(!validCard(cmd.card)||!label.split(' · ').includes(deck.label(cmd.card)))return '';
    const a=s.sheets[s.actor];
    if(a?.cls!=='tarocchi')return '';
    if(cmd.action==='card-force')return '1 use · Adds to hand';
    if(a.subclass!=='spades'||cmd.card>=52)return '';
    const slot=deck.slot(cmd.card,a.level);
    if(cmd.spell==='magic-missile'&&slot)return 'Cast later · '+missile(slot);
    if(cmd.spell==='ray-of-frost')return 'Cast later · '+attack(range(diceAt(a.level),8,'cold'));
    return '';
  }
  // House room ranged attacks always contribute disadvantage. Advantage
  // can cancel it. Never inspect the target or predict the net roll.
  if(cmd.action==='produce-flame'&&cmd.slot===0)return 'Ranged disadvantage unless canceled';
  if(cmd.action==='room-spell')return roomBenefit(s,cmd,profile);
  if(cmd.action==='shield')return '+5 AC until next turn';
  const held=s.fight?.reaction;
  if(held?.spell===cmd.action&&held.k===s.actor){
    if(cmd.action==='silvery-barbs'&&!held.after)return 'Outcome uncertain';
    if(cmd.action==='hellish-rebuke'&&held.after&&[1,2].includes(cmd.slot))return rebuke(cmd.slot+1);
  }
  let id=cmd.action,level=1,slot=cmd.slot??1;
  // Room attacks use a single die even for higher-level ordinary casters.
  // Only the paid attack path in dm-house-battle43 scales this cantrip.
  if(id==='activate-kitty'){
    const k=s.sheets[cmd.owner]?.cards?.kitty;
    if(!k||k.holder!==s.actor||k.card!==cmd.card)return '';
    id=k.spell==='magic-missile'?'missile':k.spell;
    level=k.level;slot=k.slot;
  }else if(local.has(id)&&Number.isInteger(cmd.card)){
    const a=s.sheets[s.actor];
    if(a.subclass==='mau'){
      const quote=mau(a.level,cmd.card,label);
      if(!quote)return '';
      if(id==='missile')return label.split(' · ').includes('Slot '+quote.rank)?missile(quote.rank):'';
      if(id==='ray-of-frost')return attack(range(quote.count,8,'cold'));
      return '';
    }
    level=a.level;slot=deck.slot(cmd.card,level);
    // dm-house-battle43 directly sets hit and crit before applying defenses.
    if(id==='ray-of-frost'&&a.subclass==='blackjack'&&a.cards?.blackjack&&s.fight?.effects?.[s.actor]?.twenty)
      return blackjack(diceAt(level));
  }
  if(!local.has(id))return '';
  if(id==='missile')return missile(slot);
  if(id==='sacred-flame')return save('dex',profile().dc,range(1,8,'radiant'),false);
  return attack(range(diceAt(level),id==='ray-of-frost'?8:10,
    id==='ray-of-frost'?'cold':id==='fire-bolt'?'fire':'force'));
}
// Public base rolls only. The paid action fixes the rank and the issued
// Lightning Lure label already distinguishes movement from damage.
function conditional(x,label,p){
  const rank=x.slot;
  const hit=(n,d,type)=>range(n,d,type)+' on hit · Crit '+range(2*n,d,type);
  const saves=' · Save chance unknown';
  switch(x.action){
    case 'ice-knife':
      if(rank===1||rank===2)return hit(1,10,'piercing')+' · Burst '+range(rank+1,6,'cold')+
        ' on failed save · Hit and save chances unknown';
      break;
    case 'lightning-lure':
      if(label.split(' · ').includes('1d8 lightning'))return '1–8 lightning on failure'+saves;
      break;
    case 'tashas-caustic-brew':
      if(rank===1||rank===2)return range(2*rank,4,'acid')+' per turn while coated'+saves;
      break;
    case 'zephyr-strike':return 'Optional boost · '+hit(1,8,'force');
    case 'searing-smite':return 'Melee · +'+hit(1,6,'fire')+' · Turn start CON DC '+p.dc+' ends or 1–6 fire'+saves;
    case 'ensnaring-strike':return 'Weapon hit · STR DC '+p.dc+' or restrained · 1–6 piercing per turn'+saves;
    case 'thunderous-smite':return 'Melee · +'+hit(2,6,'thunder')+' · STR DC '+p.dc+' or push 10 ft and prone · 300 ft noise'+saves;
    case 'hail-of-thorns':return 'Ranged hit · Within 5 ft · 1–10 piercing · DEX DC '+p.dc+' halves to 0–5'+saves;
    case 'divine-favor':return 'Weapon · +'+hit(1,4,'radiant');
    case 'hex':return 'Against mark · +'+hit(1,6,'damage');
    case 'hunters-mark':return 'Weapon vs mark · +'+hit(1,6,'damage');
  }
}
function board(s,x,label){
  const id=x.action,slot=x.slot??0,b=s.fight.board,u=b.units[s.actor],p=u.profile,q=u.cardChoice;
  if(p.bonusSpell?.id===id)return '';
  if(id?.startsWith('card-store-')){
    const spell=SpellPractice.get(id.slice('card-store-'.length),p);
    if(!spell||p.subclass!=='spades'||!validCard(q?.card)||q.card>=52||
       !label.split(' · ').includes(deck.label(q.card)))return '';
    const old=u.cards?.kitty;
    const rank=spell.level?deck.slot(q.card,p.level):0;
    if(rank<spell.level||old&&!validCard(old.card))return '';
    return (old?'Replaces '+deck.label(old.card)+' · ':'')+(rank?'Level '+rank:'Cantrip')+' · Cast later';
  }
  // The board appends the chosen cell directly to the last payment token.
  // Match the exact integer point before reading a card face or exhaustion.
  if((q||u.kittyFrom)&&x.cell){
    if(!Number.isInteger(x.cell.q)||!Number.isInteger(x.cell.r))return '';
    const dest=' to '+(s.fight.spatial?require('./combat-space.cjs').label(s.fight,u,x.cell):x.cell.q+','+x.cell.r);
    const parts=label.split(' · '),at=parts.findIndex(part=>part.endsWith(dest));
    if(at<0)return '';
    parts[at]=parts[at].slice(0,-dest.length);
    label=parts.join(' · ');
  }
  // The tactical cast temporarily replaces the holder's spell numbers, but
  // keeps their features. Never use the card owner's present-day stats.
  if(u.kittyFrom){
    if(!['hero','ally'].includes(u.kittyFrom)||!Number.isInteger(x.slot))return '';
    const k=b.units[u.kittyFrom]?.cards?.kitty;
    if(!k||k.holder!==s.actor||k.spell!==id||k.slot!==slot||!validCard(k.card)||k.card>=52||
        !Number.isInteger(k.level)||k.level<3||k.level>20||!Number.isInteger(k.attack)||k.dc!==k.attack+8||
        !Number.isInteger(slot)||slot<0||slot>5||slot&&deck.slot(k.card,k.level)!==slot||
        !label.includes(' · Kitty · ')||!label.split(' · ').includes(deck.label(k.card)))return '';
    const casting=p.casting||'cha';
    const stored={...p,casting,mods:{...p.mods,[casting]:k.attack-DMRules.proficiency(k.level)},
      prepared:[...(p.prepared??[]),id],spellAttack:k.attack,dc:k.dc};
    const detail=boardDetail(s,x,{...u,profile:stored},diceAt(k.level),true);
    return 'Use stored card'+(detail?' · '+detail:'');
  }
  if(!q&&!u.cards){
    const base=conditional(x,label,p);
    if(base)return boardText(id,base);
  }
  if(!q||!Number.isInteger(x.slot))return boardDetail(s,x,u);
  if(!validCard(q.card)||!label.split(' · ').includes(deck.label(q.card)))return '';
  const count=p.subclass==='mau'?mau(p.level,q.card,label).count:diceAt(p.level);
  if(!q.poker){
    const detail=boardDetail(s,x,u,count,true);
    return q.ace?'1 Ace use'+(detail?' · '+detail:''):detail;
  }
  if(p.subclass!=='poker')return '';
  if(q.poker==='two-pair'&&validCard(q.second)){
    const one=cardHit(id,slot,count),two=cardHit(q.secondSpell,deck.slot(q.second,p.level),count);
    if(!one||!two)return '';
    return 'Spend hand · Discard 2 · '+one+' then '+deck.label(q.second)+' '+q.secondSpell.replaceAll('-',' ')+' '+two+' if alive';
  }
  const cost={'four-of-a-kind':'Spend hand · Discard 4 · Per target','straight-flush':'Discard hand',
    straight:'Spend hand · Discard 3 · First save at disadvantage',flush:'Spend hand · Discard 2 · '+
      (q.mode==='haste'?'Haste through your next turn · 1 recovery turn':
        'Slow through your next turn · WIS DC '+p.dc+' negates · Repeat at turn end · Save chance unknown'),
    'full-house':'Discard three · Ignore damage for concentration'}[q.poker];
  if(!cost)return '';
  let detail=q.poker==='straight-flush'&&id==='magic-missile'?cardHit(id,slot,count,true)+' · No attack roll':
    boardDetail(s,x,u,count,true);
  // Tactics.dice maximizes the caster's spell dice, never their attack d20.
  if(q.poker==='straight-flush')detail=detail.replace(/\d+–(\d+)/g,'$1');
  return cost+(detail?' · '+detail:'');
}
// Only describe the acting caster's already offered board spell. Durations
// are ceilings from tactics.duration and CreatorCasting43.lengths, not a
// prediction of saves, combat length or future concentration checks.
const focusRounds=new Map([
  [1,['true-strike']],
  [10,['tashas-caustic-brew','compelled-duel','zephyr-strike','entangle','bless','blur','searing-smite','ensnaring-strike','thunderous-smite','hail-of-thorns','heroism','divine-favor','bane','faerie-fire','witch-bolt']],
  [100,['fly','shield-of-faith','expeditious-retreat']],
  [600,['invisibility','barkskin','hex','hunters-mark']]
].flatMap(([n,ids])=>ids.map(id=>[id,n])));
const timed={grease:'1 min','armor-of-agathys':'1 h','false-life':'1 h','mage-armor':'8 h',
  longstrider:'1 h',shillelagh:'1 min',sanctuary:'1 min'};
const effects={
  fly:'60 ft base flight',invisibility:'Invisible until revealed',
  'expeditious-retreat':'Dash now and as a bonus action',
  blur:'Sight-based attacks at disadvantage',
  bane:'Failed save · −1d4 to attacks and saves',
  'faerie-fire':'20 ft cube · Failed save · outlined for advantage',
  'true-strike':'Advantage on first attack vs target next turn',
  'witch-bolt':'On hit, spend later actions to sustain',
  'blade-ward':'Half weapon damage through next turn',
  shillelagh:'Magical d8 weapon',sanctuary:'No area protection',
  'spare-the-dying':'Stabilize without healing',
  'misty-step':'Teleport up to 30 ft',light:'Light on caster',
  gust:'On failure, push 5 ft if clear',infestation:'May move 5 ft randomly',
  frostbite:'On failure, disadvantage on next weapon attack',
  'burning-hands':'15 ft cone',thunderwave:'15 ft cube · Failed save may push',
  'arms-of-hadar':'10 ft radius · Failed save loses reaction',
  shatter:'10 ft radius',fireball:'20 ft radius',
  'frost-fingers':'15 ft cone','tashas-caustic-brew':'30 ft line',
  'aganazzars-scorcher':'30 × 5 ft line','snillocs-snowball-swarm':'5 ft radius',
  'shocking-grasp':'Hit removes reaction','chill-touch':'Hit prevents healing until your next turn',
  'ray-of-frost':'Hit slows by 10 ft','guiding-bolt':'Hit aids next attack',
  'vicious-mockery':'Failed save hinders next attack'
};
function boardText(id,base){
  const turns=focusRounds.get(id);
  const duration=turns?'Concentration up to '+(turns===1?'1 round':turns+' rounds'):
    Object.hasOwn(timed,id)?'Up to '+timed[id]:'';
  const effect=Object.hasOwn(effects,id)?effects[id]:'';
  return [base,effect,duration].filter(Boolean).join(' · ');
}
// A Three of a Kind interrupts an attack. Its own card and aim take
// precedence over a previously selected hand or stored spell. The deck
// discards two cards from the triple and moves the rest out of hand.
function pokerReaction(s,key,reaction){
  const x=key.aim;
  if(reaction.actorId!==s.actor||!x||!validCard(key.card)||key.card>=52||!Number.isInteger(x.slot))return '';
  const u=s.fight.board.units[s.actor],p=u.profile;
  if(p.subclass!=='poker'||!p.prepared?.includes(x.action))return '';
  const spell=SpellPractice.get(x.action,p);
  if(!spell||x.slot<spell.level||x.slot!==(spell.level?deck.slot(key.card,p.level):0))return '';
  const result=baseDetail(s,x,{profile:p,chilled:u.chilled},diceAt(p.level),true);
  return 'Spend hand · Discard 2 · '+(boardText(x.action,result)||'Outcome uncertain');
}

function boardDetail(s,x,u,countAtLevel,card=false){
  return boardText(x.action,baseDetail(s,x,u,countAtLevel,card));
}
// The two House blade cantrips use finishStrike's current primary attack.
// Show only its public base roll. Class riders and defenses settle separately.
function bladeDetail(u,card){
  const fallback='Weapon damage · Hit chance unknown';
  if(card||u.pugilist||u.haymaker||u.profile.creator!==2)return fallback;
  const w=Tactics.primary(u);
  if(!w||w.kind!=='melee'||w.id==='unarmed'||!Number.isInteger(w.dice)||w.dice<1||
     !Number.isInteger(w.die)||w.die<2||!Number.isInteger(w.damage)||!w.damageType)return fallback;
  const flat=w.damage-(w.dueling&&u.secondWeapon?2:0);
  const crit=2*w.dice+Number(u.profile.features.includes('savage-attacks'));
  return range(w.dice,w.die,w.damageType,flat)+' base · '+
    range(crit,w.die,'on crit',flat)+' · Hit chance unknown';
}
function baseDetail(s,x,u,countAtLevel,card=false){
  const id=x.action,slot=x.slot??0,p=u.profile;
  if(personal.has(id)){
    let health;
    if(x.target===s.actor&&(id==='cure-wounds'||id==='healing-word')){
      if(u.chilled)return 'Chill Touch blocks healing';
      if(!card)health=u;
      if(!card&&s.aid){
        const current=fieldHealth(s,{id,target:s.actor});
        if(current?.hp!==u.hp||current?.maxHp!==u.maxHp)health=undefined;
      }
    }
    return benefit(id,slot,p,health);
  }
  switch(id){
    // The host already names the selected dice, type rule and party risk.
    // Neither the hidden defense nor the eventual type is known here.
    case 'chaos-bolt':return Number.isInteger(slot)&&slot>=1&&['high','low'].includes(x.chaosOrder)?
      (2+slot)+'–'+(16+6*slot)+' base · Hit chance unknown':'';
    case 'ice-knife':return 'Hit and save chances unknown';
    case 'lightning-lure':return 'Save chance unknown';
    case 'mind-sliver':return 'INT DC '+(8+casting.attackMod(u,id))+' negates · '+
      (s.fight.board.units[x.target]?.cls==='armor'?'Psychic immune':'1d6 psychic')+
      ' · −1d4 next save through your next turn · Save chance unknown';
    case 'green-flame-blade':
    case 'booming-blade':return bladeDetail(u,card);
    case 'infestation':return save('con',8+casting.attackMod(u,id),'1d6 poison',false)+' · Immunity stops damage only';
    case 'sustain-witch-bolt':return '1–12 lightning base · No attack roll';
    case 'shield-of-faith':return '+2 AC';
    case 'barkskin':return 'AC at least 16';
    case 'bless':return '+1d4 to attacks and saves';
    case 'searing-smite':return 'Melee hit +1d6 fire · Turn start CON DC '+p.dc+' ends or 1d6 fire';
    case 'ensnaring-strike':return 'Weapon hit · STR DC '+p.dc+' or restrained + 1d6 piercing/turn';
    case 'thunderous-smite':return 'Melee hit +2d6 thunder · STR DC '+p.dc+' or 10 ft push + prone · 300 ft noise';
    case 'hail-of-thorns':return 'Ranged hit · All within 5 ft · DEX DC '+p.dc+' halves 1d10 piercing';
    case 'divine-favor':return '+1d4 radiant on weapon hits';
    case 'hex':return '+1d6 on hits vs mark';
    case 'hunters-mark':return '+1d6 on weapon hits vs mark';
    case 'longstrider':return '+10 ft speed';
    case 'sanctuary':return save('wis',p.dc,'',false);
    case 'gust':return save('str',8+casting.attackMod(u,id),'',false);
    case 'heroism':{
      const hp=p.mods[p.casting];
      return hp>0?'Up to '+hp+' temp HP at turn start':'No temporary HP';
    }
  }
  if(id==='jims-magic-missile')return '3 × 2–8 force on hit · Crit 5–20 · Hit chance unknown';
  if(id==='magic-missile')return missile(slot);
  if(id==='fireball')return save('dex',p.dc,range(8,6,'fire'),true,8,6); // tactics uses 8d6 at every slot
  if(id==='scorching-ray'){
    const {hit,target}=rays.spec({rank:slot});
    return attack(target.max+' rays · '+range(hit.count,hit.sides,hit.type)+' each');
  }
  if(id==='fire-bolt'||id==='ray-of-frost'){
    const hit=bolt.spec({rank:0,characterLevel:p.level}).hit;
    const count=countAtLevel??hit.count;
    // testRoll consumes this reservation as a natural 20. finishAttack
    // explicitly makes a natural 20 a hit and a crit despite AC and cover.
    if(id==='ray-of-frost'&&u.cardChoice&&p.subclass==='blackjack'&&u.blackjackReady&&u.cards?.blackjack)
      return blackjack(count);
    return attack(id==='fire-bolt'?range(count,hit.sides,hit.type):range(count,8,'cold'));
  }
  const row=casting.damageRow(id);
  if(!row)return '';
  const [base,sides,type,method]=row,spell=SpellPractice.get(id,p);
  if(!spell||!type&&!casting.element(x.element))return '';
  const count=base+Math.max(0,slot-spell.level)+(spell.level?0:(countAtLevel??diceAt(p.level))-1);
  // Toll the Dead changes dice on an injured target. State both branches
  // unconditionally, even for an apparently uninjured opponent.
  if(id==='toll-the-dead')return range(count,sides,'necrotic')+' at full HP, '+
    range(count,12,'necrotic')+' if hurt · WIS save DC '+(8+casting.attackMod(u,id))+' negates · Save chance unknown';
  const extra=id==='eldritch-blast'&&p.features.includes('agonizing-blast')?p.mods.cha:0;
  const amount=sides?range(count,sides,type??x.element,extra):'';
  if(method==='melee'||method==='ranged'){
    if(id==='ray-of-sickness')return attack(amount)+' · CON save DC '+(8+casting.attackMod(u,id))+' vs poison';
    if(id==='melfs-acid-arrow')return attack(amount)+' · Half on miss · Hit may add 2–8 acid at turn end';
    return attack(amount);
  }
  return save(method,8+casting.attackMod(u,id),amount,slot>0,count,sides);
}
// Ordinary personal casts whose native labels name the effect but omit
// the action. Leave paid cards, rituals, inspections and room turns alone.
const fieldActions=new Set(['prestidigitation','druidcraft','thaumaturgy','produce-flame',
  'create-or-destroy-water','goodberry','guidance','resistance','longstrider','mage-armor',
  'armor-of-agathys','false-life']);
function rebuke(n){
  return range(n,10,'base')+' · '+Math.floor(n/2)+'–'+5*n+' on save · Save chance unknown';
}
function present(s,offers,overflow){
  let caster;
  const profile=()=>caster??=Characters.profile(s.sheets[s.actor]);
  return offers.map(offer=>{
    const choice=offer.op==='confirm'?s.pending:offer;
    if(!choice||choice!==offer&&offer.label!==prefix+choice.label)return offer;
    const {op,key}=choice;
    let detail;
    if(op==='ability'&&key.id==='eat-berry'&&key.target===s.actor&&!key.payment){
      // Same first unexpired owned batch as session-powers43.consume.
      // A transferred berry keeps the original caster's healing amount.
      const batch=s.berries?.find(r=>r.owner===s.actor&&r.until>s.clock&&r.count>0);
      if(Number.isSafeInteger(batch?.heal)&&batch.heal>0){
        const hp=fieldHealth(s,key);
        detail=hp&&hp.hp>0&&hp.maxHp>hp.hp?'Heal '+Math.min(batch.heal,hp.maxHp-hp.hp)+' HP':
          'Up to '+batch.heal+' HP';
      }
    }
    else if(op==='ability'&&personal.has(key.id)&&key.payment?.kitty)detail=storedBenefit(s,key);
    else if(op==='ability'&&key.payment&&key.payment.owner===s.actor)
      detail=fundedBenefit(s,key.id,key.amount);
    else if(op==='ability'&&personal.has(key.id)){
      const heal=['cure-wounds','healing-word','prayer-of-healing'].includes(key.id);
      detail=benefit(key.id,key.amount,profile(),heal?fieldHealth(s,key):undefined);
    }
    if(op==='ability'&&detail&&!key.amount&&!key.payment){
      if(key.id==='mage-armor'&&profile().features.includes('armor-of-shadows'))detail+=' · 8 h base';
      if(key.id==='false-life'&&profile().features.includes('fiendish-vigor'))detail+=' · 1 h base';
    }
    if(op==='ability'&&['detect-magic','detect-poison-and-disease','detect-evil-and-good'].includes(key.id)&&
       ['slot','ritual','invocation','card'].includes(key.method))detail='Concentration · 10 min base';
    if(op==='ability'&&key.id==='mage-hand'&&key.method==='cast')detail='1 min base';
    if(op==='ability'&&!key.payment&&!key.flame&&!choice.label.split(' · ').includes('Action')&&
       (fieldActions.has(key.id)||['detect-magic','detect-poison-and-disease','detect-evil-and-good'].includes(key.id)&&
         ['slot','invocation'].includes(key.method)))
      detail=detail?detail+' · Action':'Action';
    if(op==='ability'&&key.method==='inspect'&&['disguise-self','minor-illusion','silent-image'].includes(key.id))detail='Check chance unknown';
    if(op==='battle'){
      detail=battle(s,key,profile,choice.label);
      if(detail&&key.ace===true&&['ray-of-frost','missile'].includes(key.action)&&
         validCard(key.card)&&choice.label.split(' · ').includes(deck.label(key.card))&&
         choice.label.includes(' · Ace in the Hole · '))detail='1 Ace use · '+detail;
    }
    if(op==='board'&&key.kind==='act')detail=board(s,key.aim,choice.label);
    if(op==='board'&&key.kind==='react'&&key.accept){
      const reaction=s.fight.board.pending;
      if(reaction?.kind==='absorb-elements'&&key.accept===true&&reaction.actorId===s.actor&&
         [1,2].includes(reaction.slot)&&['acid','cold','fire','lightning','thunder'].includes(reaction.element)){
        const {slot,element}=reaction;
        detail='Extra '+range(slot,6,element)+' · Crit '+range(2*slot,6,element)+' (base)';
      }
      if(reaction?.kind==='poker-three')detail=pokerReaction(s,key,reaction);
      if(reaction?.kind==='silvery-barbs'&&reaction.actorId===s.actor)detail='Outcome uncertain';
      if(reaction?.kind==='shield'||reaction?.kind==='missile-shield')detail='+5 AC until next turn';
      if(reaction?.kind==='feather-fall')detail='Prevent fall damage';
      if(reaction?.kind==='hellish-rebuke'){
        const n=reaction.innate?3:reaction.slot+1;
        detail=rebuke(n);
      }
    }
    if(!detail)return offer;
    const id=op==='ability'?key.id:op==='battle'&&key.action==='room-spell'?key.spell:null;
    const focus=id==='resistance'||id==='guidance';
    const display=(focus?'Concentration · ':'')+detail,suffix=' · '+display;
    // Use the same budget at both steps so Cancel can find the opener by
    // exact confirmed text. Never trim a target, cost or warning.
    const brief=suffix.replace(' (roll)','').replace(/ · [^·]+% to fill your HP$/,'')
      .replace(' on hit (base) · Hit chance unknown',' on hit')
      .replace(' · Save chance unknown','').replace(' base · No attack roll',' base')
      .replace(' · Hit chance unknown','').replace(' · No attack roll','')
      .replace('Use stored card · ','').replace(' · Concentration · ',' · Concentration ')
      .replace('Spend hand · ','5 cards · ').replace(' then ',' → ');
    const short=brief.replace(/ (?:base · )?([A-Z]{3}) save DC /,' $1 DC ').replace(' force base',' force');
    const fallback=detail.startsWith('Spend hand')||detail.startsWith('Discard hand')?
      ' · 5 cards · Outcome uncertain':detail.startsWith('1 Ace use')?' · 1 Ace use':' · Outcome uncertain';
    // Leave room for the same caption after boardFocus substitutes the
    // longer Keep/Replace wording. Only consult the acting unit's effects.
    let header=prefix;
    if(op==='board'){
      const u=s.fight.board.units?.[s.actor];
      const old=u?.focus?SpellPractice.get(u.focus,u.profile)?.name:
        u?.fieldFocus?.id?.replaceAll('-',' ');
      if(old&&(focusRounds.has(key.aim?.action)||['witch-bolt','invisibility','true-strike'].includes(u.focus)))
        header='Replace '+old+' · Cast ';
    }
    const compact=short.replace('Concentration up to ','Focus ≤').replace(' rounds',' rd')
      .replace('5 cards · Discard 2','Hand · Discard 2').replace('Failed save · ','On fail · ')
      .replace(' temp HP at turn start',' temp HP/turn').replace(' on hit','/hit')
      .replace(' · On hit, spend later actions to sustain','').replace(' · 20 ft cube · On fail · outlined for advantage',' · 20 ft cube')
      .replace(' · Sight-based attacks at disadvantage',' · Harder to hit');
    const spent=detail.match(/^Spend hand · (Discard [234]) · /);
    const min=spent?' · Hand · '+spent[1]+' · Outcome uncertain':fallback;
    const fit=[suffix,brief,short,compact,min].find(v=>Buffer.byteLength(header+choice.label+v)<=192);
    if(overflow&&offer.op==='confirm'&&fit!==suffix)overflow(display);
    return fit?{...offer,label:offer.label+fit}:offer;
  });
}
// Project the current owner's remaining stock only for a priced, issued
// decision. The displayed rank of a card does not debit a spell slot.
// Confirmation, targeting, inventory and dice still belong to the writer.
function remaining(s,p){
  const k=s.actor,a=s.sheets?.[k],m=s.members?.[k],x=p.key;
  if(!x||a?.creator!==2||a.id!==k)return;
  const parts=[],tokens=p.label.split(' · ');
  const change=(name,n,delta=-1)=>{
    if(Number.isSafeInteger(n)&&n>=0&&n+delta>=0&&Number.isSafeInteger(n+delta))
      parts.push(name+' '+n+' → '+(n+delta));
  };
  let rank,slots=a.slots;
  if(p.op==='ability'&&!s.fight){
    const stock=m?.equipment;
    if(x.id==='ceremony'&&['slot','ritual'].includes(x.method)&&tokens.includes('Spend 25 gp silver')){
      change('Silver doses',stock?.['silver-25']);
      change('Empty vials',stock?.vial);
      change('Full waterskins',stock?.water);
      change('Holy water',(stock?.['holy-water']??0)+(m.blessedVials??0),1);
    }
    if(x.id==='illusory-script'&&['slot','ritual'].includes(x.method)&&tokens.includes('Spend 10 gp ink'))
      change('Ink doses',stock?.['lead-based-ink']);
    if(x.id==='protection-from-evil-and-good'&&x.method==='slot'&&x.target===k&&
       x.stock===(stock?.['holy-water']??0)+(m.blessedVials??0)&&tokens.includes('1 holy water'))change('Holy water',x.stock);
    if(x.id==='create-or-destroy-water'&&x.target===k&&['create','destroy'].includes(x.mode)&&
       tokens.includes('Open one waterskin')){
      const total=require('./session-kit43.cjs').waterskins(a.inventory),full=stock?.water;
      if((full<=total&&x.mode==='destroy')||(full<total&&x.mode==='create'))
        change('Full waterskins',full,x.mode==='create'?1:-1);
    }
    if(['prestidigitation','druidcraft'].includes(x.id)&&x.target===k&&
       ['candle','torch'].includes(x.supply)&&tokens.includes('Light 1 '+x.supply))
      change(x.supply==='torch'?'Unlit torches':'Unlit candles',stock?.[x.supply]);
    if(!x.payment){
      if(x.method==='slot')rank=x.slot;
      else if(!x.method&&(personal.has(x.id)||['armor-of-agathys','create-or-destroy-water','darkvision',
        'longstrider','jump','sanctuary'].includes(x.id)))rank=x.amount;
    }
  }else if(p.op==='battle'&&s.fight&&!s.fight.board&&!x.payment&&x.card===undefined){
    if(x.action==='shield'||x.action==='missile')rank=x.slot??1;
    else if(['room-spell','guiding-bolt','inflict-wounds','chromatic-orb','scorching-ray',
      'hellish-rebuke','silvery-barbs'].includes(x.action))rank=x.slot;
  }else if(p.op==='board'){
    const b=s.fight?.board,u=b?.units?.[k],r=b?.pending;
    if(!u||u.id!==k||u.cardChoice||u.kittyFrom||u.cards)return;
    slots=u.slots;
    if(!r&&b.active===k&&x.kind==='act')rank=x.aim?.slot;
    if(!r&&x.aim?.action==='jims-magic-missile'&&rank===1&&tokens.includes('1 gp'))
      change('Copper',u.profile.copper-u.jimPaid,-100);
    if(x.kind==='react'&&x.accept===true&&r?.actorId===k&&!r.innate&&
       ['silvery-barbs','hellish-rebuke'].includes(r.kind))rank=r.slot;
  }
  if(!a.cards&&Number.isInteger(rank)&&rank>0&&rank<=2&&
     (tokens.includes('Slot '+rank)||tokens.includes('slot '+rank)))
    change('Level '+rank+' slots',slots?.[rank-1]);
  return parts.join(' · ');
}
// Long names or replacement warnings can crowd out a compact estimate.
// Bind the extra line to this exact pending control, never an earlier offer.
function pendingDetail(s,view){
  const p=s.pending;
  if(!p||view.actor!==s.actor||view.actions.length!==2||
     !['ability','battle','board'].includes(p.op))return;
  const confirm=view.actions.find(a=>a.verb==='confirm');
  if(!confirm||!view.actions.some(a=>a.verb==='cancel'))return;
  let extra;
  const [shown]=present(s,[{op:'confirm',label:prefix+p.label}],text=>{extra=text});
  if(confirm.label!==shown.label)return;
  const cost=remaining(s,p);
  return extra&&cost?extra+' · '+cost:extra||cost||undefined;
}
module.exports={present,pendingDetail};
