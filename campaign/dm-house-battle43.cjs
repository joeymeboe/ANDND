'use strict';
const omens=require('./mystic10/n134-omens.cjs');
const {luck:mysticLuck}=require('./mystic10/n127-orders.cjs');
// Both local and connected encounters share one roll stream, ordinary
// action economy and pending decisions. Legacy fights retain local rules.
const U=require('./unified-combat.cjs');
const turns=require('./encounter-turns.cjs');
const fieldCasting=require('./field-casting.cjs');
const fields=require('./field-effects.cjs');
const {CreatorCombat43:classes,Characters:C,TarocchiDeck44:D,ExpandedClasses44:X,Mastermind44:R,Pugilist44:P}=require('./game-runtime.cjs');
const {isDeepStrictEqual:same}=require('node:util');
const {check}=require('./rules-expansion/record.cjs');
const E=require('./dm-house-events43.cjs');
const feedback=require('./combat-feedback.cjs');
const T=require('./dm-house-crossings43.cjs');
const L=require('./dm-house-lifecycle43.cjs');
const powers=require('./session-powers43.cjs');
const focus=require('./session-senses43.cjs');
const bridge=require('./session-focus-bridge.cjs');
const roomAttacks=require('./session-room-attacks.cjs');
const Volley=require('./session-volley.cjs');
const restoration=require('./session-restoration43.cjs');
const images=require('./session-images43.cjs');
const casting=require('./game-runtime.cjs').CreatorCasting43;
const aid=require('./session-aid43.cjs');
function withExchange(exchange=null){
const pack=a=>a?.creator===2&&a.cls==='tarocchi';
const pug=a=>a?.creator===2&&a.cls==='pugilist';
const mastermind=a=>a?.creator===2&&a.cls==='rogue'&&a.subclass==='mastermind';
const localSpells=['fire-bolt','ray-of-frost','sacred-flame','eldritch-blast'];
const played=a=>[...a.cards.hand,...a.cards.pile];
const rogue=R.create({});
const reactionUnit=(a,e)=>({profile:C.profile(a),hp:a.hp,reaction:!e.reacted&&!e.surprised&&!e.frozen});
const brawler=P.create({roll:(b,u,tag,die)=>E.die(b.room,die),
  primary:u=>u.profile.primary,attackRow:(u,id)=>u.profile.attacks.find(row=>row.id===id)});
function pugUnit(s,k){
  const a=s.sheets[k],f=s.fight,e=f?.effects?.[k]??{},u=reactionUnit(a,e);
  return {...u,...(s.aid?aid.read(s,k):{maxHp:u.profile.maxHp-s.members[k].drain}),id:k,action:!f?.used,bonus:!f?.bonus,
    resources:a.resources,pugilist:a.pugilist,buffs:s.buffs?.filter(v=>v.target===k)};
}
function pugBenefit(s,k,cmd){
  const u=pugUnit(s,k),b={room:s,active:k,units:{[k]:u}};
  const action=cmd.action+(cmd.fund==='persona'?'-persona':'');
  check(brawler.perform(b,u,{action}));
  s.fight.bonus=true;
}
const canPay=(s,a,u,cmd)=>{
  const m=s.members[a.id];
  if(!payment(a,u,cmd).effect.exhaustion)return true;
  return m.exhaustion<5&&(!m.drain||C.profile({...a,hp:0,cardFatigue:m.exhaustion+1}).maxHp+
    (s.aid?aid.read(s,a.id).bonus:0)>m.drain);
};
const shieldCards=(s,a)=>played(a).filter(card=>D.slot(card,a.level)>0&&
  canPay(s,a,C.profile(a),{action:'shield',card}));
// Keep the original rank-one command shape. A stronger missile is a
// separate choice. Shield has no upcast benefit, so quote the lowest rank.
const shieldSlot=a=>a.slots.findIndex(n=>n>0)+1;
const rankKey=slot=>slot>1?{slot}:{};
const shieldReady=(s,a)=>a.prepared.includes('shield')&&
  (pack(a)?!a.cards.choice.length&&shieldCards(s,a).length>0:shieldSlot(a)>0);
const foeName=turns.foeName;
const warning=(s,k)=>powers.buff(s,k,'sanctuary')?' · Ends Sanctuary':'';
// Only the directly measured, passable edge to a reviewed opponent mark
// proves proximity here. A shared room alone says nothing about range.
const geometry=[];
function zone(place){
  const G=require('./room-geometry43.cjs');
  return (geometry[require('./dm-house-crossings43.cjs').version()]??=require('./dm-house-crossings43.cjs').floorPlan(G.load(G.full))).places[place];
}
function adjacent(s,f,k,i){
  if(f.field)return turns.feet(s,k,i)===5;
  const m=s.members[k],from=m.position,to=f.origins?.[i];
  if(!from||!to||m.place!==f.place||from[0]!==to[0]||s.npc?.['active.'+f.slot]||
     Math.abs(from[1]-to[1])+Math.abs(from[2]-to[2])!==1)return false;
  const g=zone(m.place);
  const linked=(a,b)=>g.cells.some(c=>!c.solid&&same(c.at,a)&&c.neighbors.some(n=>same(n,b)));
  return g?.status==='measured'&&linked(from,to)&&linked(to,from);
}
function helpOptions(s,f,p,u,offer){
  const k=s.actor,t=T.other(k),m=s.members[t];
  if(!u.features.includes('master-of-tactics')||!f.party.includes(t)||!s.sheets[t].hp||
     m.status!=='alive'||m.emerged||!f.field&&m.place!==f.place||f.effects[t].frozen||!turns.sees(s,k,t))return;
  for(const [i,hp]of f.hp.entries()){
    if(!hp||f.help?.[i]||!adjacent(s,f,k,i))continue;
    const label='Help '+s.sheets[t].name+' attack '+foeName(f,p,i);
    if(!f.bonus)offer('master-help',i,label+' · Bonus action');
    if(!f.used)offer('master-help-action',i,label+' · Action');
  }
}
function payment(a,u,cmd){
  const slot=cmd.action==='missile'||cmd.action==='shield'?1:0;
  return D.step(a.cards,X.profile(u),{kind:'cast',card:cmd.card,slot,
    time:cmd.action==='shield'?'reaction':'action',ace:!!cmd.ace});
}
function pay(s,k,cmd){
  const a=s.sheets[k],result=payment(a,C.profile(a),cmd);
  const m=s.members[k];
  check(m.exhaustion+result.effect.exhaustion<=5);
  a.cards=result.state;
  if(result.effect.exhaustion){
    const old=s.aid&&aid.read(s,k).hp;
    C.creator2.setFatigue(a,++m.exhaustion);
    if(s.aid)aid.write(s,k,old);
    else if(m.drain)a.hp=Math.min(a.hp,C.profile(a).maxHp-m.drain);
  }
  return result.effect;
}
const kittySpells={'magic-missile':'missile','ray-of-frost':'ray-of-frost'};
const spellName=id=>id==='missile'?'Magic Missile':'Ray of Frost';
function kittyOptions(s,f,p,offer){
  if(f.used||!f.party.includes(s.actor)||!T.actors.some(id=>s.sheets[id]?.cards?.kitty)||!turns.sees(s,s.actor))return;
  for(const owner of T.actors){
    const a=s.sheets[owner],kitty=a?.cards?.kitty;
    if(!pack(a)||!kitty||kitty.holder!==s.actor||a.cards.choice.length||
      !Object.hasOwn(kittySpells,kitty.spell))continue;
    const label='Activate '+a.name+'’s Kitty · '+D.label(kitty.card)+' · '+spellName(kittySpells[kitty.spell]);
    for(const [i,hp]of f.hp.entries())if(hp)
      offer('activate-kitty',i,label+' · '+foeName(f,p,i)+' · Action'+warning(s,s.actor),{owner,card:kitty.card});
  }
}
function activate(s,cmd){
  const owner=s.sheets[cmd.owner];
  const result=D.step(owner.cards,X.profile(C.profile(owner)),{kind:'activate',holder:s.actor});
  check(result.effect.card===cmd.card&&Object.hasOwn(kittySpells,result.effect.spell));
  owner.cards=result.state;
  return result.effect;
}
function castLabel(a,u,cmd){
  const e=payment(a,u,cmd).effect;
  return ' · '+D.label(cmd.card)+(e.slot?' · Slot '+e.slot:'')+
    (e.exhaustion?' · +1 exhaustion':'')+(cmd.ace?' · Ace in the Hole':'');
}
// Only these hands have a consumer among the existing room spells.
// A menu is reversible. No card or action is paid for by a target draft.
const hands={'two-pair':'Two Pair','four-of-a-kind':'Four of a Kind','straight-flush':'Straight Flush'};
const rankOf=id=>Math.floor(id/4);
function pokerOptions(s,f,p,spells,offer){
  const k=s.actor,a=s.sheets[k],cards=a.cards.hand,menu=f.effects[k].poker;
  const targets=f.hp.flatMap((hp,i)=>hp?[i]:[]);
  const paired=cards.filter(id=>cards.some(n=>n!==id&&rankOf(n)===rankOf(id))&&
    (spells.includes('ray-of-frost')||D.slot(id,a.level)));
  if(!menu){
    for(const hand of D.winning(cards)){
      if(!Object.hasOwn(hands,hand))continue;
      if(hand==='two-pair'&&new Set(paired.map(rankOf)).size<2)continue;
      if(hand==='four-of-a-kind'&&(!spells.includes('ray-of-frost')||targets.length<2))continue;
      if(!spells.includes('ray-of-frost')&&!cards.some(n=>D.slot(n,a.level)))continue;
      offer('poker-open',k,hands[hand]+' · Choose spell',{hand});
    }
    return;
  }
  const {hand,first}=menu,pair=hand==='two-pair',multi=hand==='four-of-a-kind';
  const warn=warning(s,k);
  offer('poker-back',k,first?'Back · Undo last choice':'Back to combat');
  if(multi&&first){
    const names=menu.targets.map(i=>foeName(f,p,i)).join(', ');
    if(menu.targets.length>1)
      offer('poker-confirm',k,'Ray of Frost · '+names+' · Four of a Kind · Action'+warn);
    if(menu.targets.length<4)for(const i of targets)if(!menu.targets.includes(i))
      offer('poker-add',i,'Add '+foeName(f,p,i));
    return;
  }
  for(const card of pair?paired:cards){
    if(first&&rankOf(first.card)===rankOf(card))continue;
    for(const spell of spells){
      if(spell==='missile'&&(multi||!D.slot(card,a.level)))continue;
      for(const i of targets){
        const label=spellName(spell)+' · '+D.label(card)+' · '+foeName(f,p,i);
        if(!first&&(pair||multi))offer('poker-select',i,'First · '+label,{card,spell});
        else{
          const prefix=pair?spellName(first.spell)+' · '+D.label(first.card)+' · '+foeName(f,p,first.key)+' then ':'';
          offer('poker-confirm',i,prefix+label+' · '+hands[hand]+' · Action'+warn,{card,spell});
        }
      }
    }
  }
}
function pokerAction(s,f,p,u,cmd,rows){
  const k=s.actor,a=s.sheets[k],e=f.effects[k],menu=e.poker;
  switch(cmd.action){
    case 'poker-open':e.poker={hand:cmd.hand};return null;
    case 'poker-select':
      menu.first={key:cmd.key,card:cmd.card,spell:cmd.spell};menu.targets=[cmd.key];return null;
    case 'poker-add':menu.targets.push(cmd.key);return null;
    case 'poker-back':
      if(menu.targets?.length>1)menu.targets.pop();
      else if(menu.first)e.poker={hand:menu.hand};
      else delete e.poker;
      return null;
  }
  const first=menu.first||cmd,base=q=>q.spell==='missile'?1:0;
  const payment={kind:'cast',poker:menu.hand,card:first.card,slot:base(first)};
  if(menu.hand==='two-pair')Object.assign(payment,{second:cmd.card,secondSlot:base(cmd)});
  if(menu.hand==='four-of-a-kind')payment.singleTarget=first.spell==='ray-of-frost';
  const out=D.step(a.cards,X.profile(u),payment);
  a.cards=out.state;f.used=true;delete e.poker;
  for(const i of menu.targets||[cmd.key])attack(s,f,p,{action:first.spell,key:i},rows,out.effect);
  if(out.effect.second&&f.hp[cmd.key])attack(s,f,p,{action:cmd.spell,key:cmd.key},rows,out.effect.second);
  return f.hp.every(h=>!h)?'victory':null;
}
// A search shows the available faces in fixed rank order. A selected
// Ace-in-the-Hole card is never charged until the actual spell is chosen.
function cardOptions(s,f,p,u,offer){
  const k=s.actor,a=s.sheets[k],e=f.effects[k],v=D.view(a.cards,X.profile(u));
  if(v.box!=='intact')return false;
  const named=(id,kind,text)=>offer(kind,k,text+' · '+D.label(id),{card:id});
  if(v.choice.length){
    for(const id of v.choice)named(id,'card-choose','Keep');
    return true;
  }
  const spells=a.cantrips.filter(id=>id==='ray-of-frost');
  if(a.prepared.includes('magic-missile'))spells.push('missile');
  const canCast=!f.used&&spells.length&&turns.sees(s,k);
  if(a.subclass==='poker'&&canCast&&!e.cardMenu){
    pokerOptions(s,f,p,spells,offer);
    if(e.poker)return true;
  }
  if(e.cardMenu){
    offer('card-back',k,e.cardMenu==='spell'?'Back to suits':e.rank===undefined?'Back to combat':'Back to ranks');
    if(e.cardMenu!=='spell'){
      const ace=e.cardMenu==='ace';
      const available=D.available(a.cards).filter(id=>!ace||spells.some(q=>q!=='missile'||D.slot(id,a.level)));
      if(e.rank===undefined){
        for(const rank of new Set(available.map(id=>Math.floor(id/4))))
          offer('card-rank',k,(ace?'Reserve ':'Find ')+D.label(rank*4).slice(0,-1),{rank});
        return true;
      }
      for(const id of available.filter(n=>Math.floor(n/4)===e.rank)){
        const slot=D.slot(id,a.level);
        named(id,ace?'card-pick':'card-force',(ace?'Choose':'Force')+
          (slot?' · Slot '+slot:' · Cantrip')+(ace?'':' · Action'));
      }
      return true;
    }
  }
  const ace=e.cardMenu==='spell';
  if(!ace){
    if(!f.bonus&&v.hand.length<v.handSize&&(v.remaining||!v.hand.length))
      offer('card-draw',k,(v.remaining?'Draw to '+v.handSize+' cards':'Draw two jokers')+' · Bonus action');
    if(!f.used&&v.force&&v.remaining&&v.hand.length<v.handSize)
      offer('card-search',k,'Force a Card · '+v.force+' left · Choose card');
    if(canCast&&v.ace&&D.available(a.cards).some(id=>spells.some(q=>q!=='missile'||D.slot(id,a.level))))
      offer('card-ace',k,'Ace in the Hole · Choose card');
    if(v.blackjack)offer('card-blackjack',k,e.twenty?'Cancel Blackjack':'Blackjack · Next attack rolls 20 + 1');
    for(const id of v.latest)named(id,'card-equivocate','Equivocation · Draw an alternative for');
  }
  if(canCast)for(const card of ace?[e.card]:played(a)){
    for(const action of spells){
      if(action==='missile'&&!D.slot(card,a.level))continue;
      const args=ace?{card,ace:true}:{card};
      if(!canPay(s,a,u,{action,...args}))continue;
      const label=spellName(action)+castLabel(a,u,{action,...args});
      for(const [i,hp]of f.hp.entries())if(hp)
        offer(action,i,label+' · '+foeName(f,p,i)+' · Action'+warning(s,k),args);
      if(!ace&&card<52&&a.subclass==='spades'){
        const spell=action==='missile'?'magic-missile':action;
        offer('card-store',k,'Store '+label+' · Action'+(v.kitty?' · Replaces '+D.label(v.kitty.card):''),
          {card,spell});
      }
    }
  }
  if(ace)fieldCasting.offer(s,p,offer,!!explosive(s));
  if(!ace)for(const id of v.hand)named(id,'card-discard','Discard · Free');
  return ace;
}
function cardAction(s,f,cmd,u){
  const k=s.actor,a=s.sheets[k],e=f.effects[k];
  switch(cmd.action){
    case 'card-search':e.cardMenu='force';return;
    case 'card-ace':e.cardMenu='ace';return;
    case 'card-rank':e.rank=cmd.rank;return;
    case 'card-pick':e.cardMenu='spell';e.card=cmd.card;return;
    case 'card-back':
      if(e.cardMenu==='spell')e.cardMenu='ace';
      else if(e.rank!==undefined)delete e.rank;
      else delete e.cardMenu;
      delete e.card;return;
    case 'card-blackjack':e.twenty=!e.twenty;return;
    case 'card-store':
      a.cards=D.step(a.cards,X.profile(u),{kind:'cast',card:cmd.card,slot:cmd.spell==='magic-missile'?1:0,
        kitty:true,holder:k,spell:cmd.spell}).state;
      f.used=true;return;
  }
  const kind=cmd.action.slice(5);
  const result=D.step(a.cards,X.profile(u),kind==='draw'?{kind}:{kind,card:cmd.card});
  a.cards=result.state;
  if(result.cost==='bonus')f.bonus=true;
  if(result.cost==='action')f.used=true;
  delete e.cardMenu;delete e.rank;
}
function pugOptions(s,f,p,u,offer){
  const k=s.actor,a=s.sheets[k],e=f.effects[k];
  const funds=['moxie','persona'].filter(id=>a.resources[id]&&(id!=='persona'||a.pugilist.persona));
  if(!f.bonus){
    if(u.features.includes('persona-libre'))offer('pug-persona',k,
      (a.pugilist.persona?'Drop':'Adopt')+' persona · Bonus action');
    if(u.features.includes('dig-deep')&&!a.pugilist.deep&&a.pugilist.exhaustion<4)
      offer('pug-dig',k,'Dig Deep · Bonus action · 1 min, then +1 exhaustion');
    if(a.resources['dread-hand']&&!a.pugilist.dread)
      offer('pug-dread',k,'Dread Hand · Bonus action · 1 use');
    if(!s.buffs?.some(v=>v.target===k&&v.hp>0))for(const fund of funds)
      offer('pug-brace',k,'Brace Up · Bonus action · 1 '+fund,{fund});
  }
  for(const [i,hp]of f.hp.entries())if(hp){
    const name=foeName(f,p,i),warn=warning(s,k);
    if(e.extra&&(!u.primary.ammo||(a.ammo??u.ammoMax)[u.primary.ammo]>0))
      offer('pug-extra',i,'Extra Attack · '+name+warn);
    if((!f.used||e.extra)&&u.features.includes('haymaker')&&u.primary.fisticuffs&&!e.haymaker&&
      !e.poisoned&&!e.grab&&turns.sees(s,k,i)&&Math.max(s.members[k].exhaustion,a.pugilist.exhaustion)<3)
      offer('pug-haymaker',i,'Haymaker · '+name+' · Attack with disadvantage'+warn);
    if(f.bonus||!e.attacked)continue;
    if(e.jab)offer('pug-jab',i,'Fisticuffs · '+name+' · Bonus action'+warn);
    for(const fund of funds)for(const [j,other]of f.hp.entries())if(other)
      offer('pug-one-two',i,'Old One-Two · '+name+(i===j?' ×2':' then '+foeName(f,p,j))+
        ' · Bonus action · 1 '+fund+warn,{fund,second:j});
  }
}
// Ordinary-room counterparts of creator-combat43 and tactics. Reuse
// the equipped profile, the current room targets and the room roll stream.
// No new movement, reserve, target identity or inferred geometry.
const martial=new Set(['great-weapon-fighting','war-priest','martial-arts','patient-defense','flurry-of-blows']);
// Mirror creator-combat43's single-attack maneuver choices. Trip
// requires the complete reviewed supplement and measured actor positions.
const superiority='combat-superiority',precision='precision-attack',lunge='lunging-attack',
  distract='distracting-strike',goad='goading-attack',trip='trip-attack';
const maneuvers=new Map([[precision,'Precision Attack'],[lunge,'Lunging Attack'],
  [distract,'Distracting Strike'],[goad,'Goading Attack'],[trip,'Trip Attack']]);
const prepaid=id=>id===precision||id===lunge;
const offhand=id=>id.startsWith('offhand-');
const equipment=id=>id==='stow-second'||id.startsWith('pair-');
function swingWeapon(u,action){
  return action==='unarmed'||offhand(action)?
    u.attacks.find(w=>w.id===(action==='unarmed'?action:action.slice(8))):u.primary;
}
// The ordinary encounter has no movement budget for opponents. Only
// a confirmed mobile creature can stand at its next turn here.
function mobile(p){
  return p.canStand===true&&(p.speed===undefined||p.speed>0);
}
function tripBand(s,f,k,i){
  if(adjacent(s,f,k,i))return 'near';
  if(f.field)return 'far';
  const m=s.members[k],a=m.position,b=f.origins?.[i];
  if(!a||!b||m.place!==f.place||a[0]!==b[0]||Math.max(Math.abs(a[1]-b[1]),Math.abs(a[2]-b[2]))<=1)return;
  const g=zone(f.place);
  if(g?.status==='measured'&&g.cells.some(c=>!c.solid&&same(c.at,a)))return 'far';
}
function canTrip(s,f,p,i){
  return Number.isSafeInteger(p.strSave)&&['tiny','small','medium','large'].includes(p.size)&&
    p.proneImmune===false&&mobile(p)&&!f.prone?.[i]&&f.origins?.length===f.hp.length&&
    adjacent(s,f,s.actor,i)&&f.party.every(k=>tripBand(s,f,k,i));
}
// Leave the plain strike and its historical label intact. Both choices
// consume the same attack. A miss never spends a once-per-turn rider.
function rider(s,p,i,w,emit){
  const k=s.actor,f=s.fight;
  if(!f.field||!['ranger','rogue'].includes(s.sheets[k].cls))return;
  const u=participant(s,k),e=f.effects[k],foe=turns.foeId(i),v=U.profile(f,p,i);
  const t={hp:f.hp[i],maxHp:v.hp};
  u.cls=u.profile.cls;
  if(stance.slayer(u,t))return emit('Colossus Slayer +1d8',{rider:'colossus-slayer',dice:1});
  if(u.cls!=='rogue')return;
  const prone=f.prone?.[i]&&tripBand(s,f,k,i),m=s.members[k];
  const adv=f.help?.[i]===k||f.mote?.[i]||f.marks?.[foe]?.guided||f.solarBlind?.[i]>f.round||
    f.distracted?.[i]&&f.distracted[i]!==k||m.barbsUntil>s.clock||prone==='near'||
    fieldCasting.at(s,foe,'faerie-fire')&&turns.sees(s,k,i);
  const dis=e.solarBlind>f.round||e.poisoned||E.affected(s,k,'poisoned')||E.affected(s,k,'blinded')||
    e.grab&&v.special==='engulf'||!turns.sees(s,k,i)||w.kind==='ranged'&&turns.disadvantaged(s,k,i,w)||
    mastermind(s.sheets[k])&&m.exhaustion>=3||prone==='far';
  const n=stance.sneak(u,t,w,adv,dis,()=>f.party.some(id=>id!==k&&s.sheets[id].hp&&
    s.members[id].status==='alive'&&!f.effects[id].frozen&&adjacent(s,f,id,i)));
  if(n)emit('Sneak Attack +'+n+'d6',{rider:'sneak-attack',dice:n});
}
function techniqueOptions(s,p,choice){
  const f=s.fight,k=s.actor,a=s.sheets[k],m=s.members[k],e=f.effects[k];
  if(a.creator!==2||!a.hp||pack(a)||pug(a)||a.cls==='mystic'||s.pending||s.ending||s.withdrawn||
     f.board||f.reaction||f.strikeChoice||f.volley||f.order?.[f.index]!==k||!f.party.includes(k)||
     !canReceive(s,k)||e.frozen||e.surprised)return;
  const u=C.profile(a),w=u.primary,second=a.loadout?.secondWeapon;
  const light=v=>v?.kind==='melee'&&v.light;
  const pairable=!u.shield&&light(w)&&!m.bound&&!m.light;
  if(!e.loadoutUsed||!f.used){
    const cost=e.loadoutUsed?' · Action':' · Free interaction';
    if(second)choice('stow-second',k,'Stow second item'+cost);
    else if(pairable)for(const v of u.attacks)
      if(light(v)&&(v.id!==w.id||w.copies>=2))choice('pair-'+v.id,k,'Ready second · '+v.name+cost);
  }
  const off=second&&pairable&&!f.bonus&&e.offhandFor===second&&u.attacks.find(v=>v.id===second);
  const trained=!f.used&&a.cls==='fighter'&&u.features.includes(superiority)&&
    a.resources[superiority]>0&&w.id!=='unarmed'&&(!w.ammo||(a.ammo??u.ammoMax)[w.ammo]>0);
  if(!off&&!trained)return;
  const warn=warning(s,k);
  for(const [i,hp] of f.hp.entries())if(hp){
    const name=foeName(f,p,i);
    if(off)rider(s,p,i,off,(text,params)=>choice('offhand-'+off.id,i,'Off-hand attack · '+off.name+' · '+name+' · '+text+' · Bonus action'+warn,params));
    if(off)choice('offhand-'+off.id,i,'Off-hand attack · '+off.name+' · '+name+' · Bonus action'+warn);
    if(!trained)continue;
    for(const [id,label] of maneuvers){
      if(!u.features.includes(id)||id===goad&&!Number.isInteger(p.wisSave))continue;
      if(id===trip&&!canTrip(s,f,p,i))continue;
      if(id===lunge){
        const feet=roomAttacks.feet(s,i,zone);
        if(w.kind!=='melee'||!feet||feet>(w.reach??5)+5)continue;
      }
      choice(id,i,label+' · '+name+(id===precision?' · +1d8 to hit':' · +1d8 damage on hit')+
        ' · Action · 1 superiority die'+(prepaid(id)?'':' on hit')+warn);
    }
  }
}
function technique(s,f,p,cmd,rows){
  check(s.fight===f);
  let legal=false;
  techniqueOptions(s,p,(action,key,label,params)=>{if(same(cmd,{action,key,...params}))legal=true});
  check(legal);
  const k=s.actor,a=s.sheets[k],e=f.effects[k],id=cmd.action;
  if(equipment(id)){
    const K=C.creator2,unit={id:k,profile:K.tacticalProfile(a),...a.loadout};
    if(id==='stow-second')delete unit.secondWeapon;
    else unit.secondWeapon=id.slice(5);
    K.syncLoadout(a,unit);
    if(e.loadoutUsed)f.used=true;
    e.loadoutUsed=true;
    delete e.offhandFor;
    return null;
  }
  if(offhand(id)){f.bonus=true;delete e.offhandFor}
  else{
    f.used=true;
    if(prepaid(id))a.resources[superiority]--;
  }
  attack(s,f,p,cmd,rows,null,null,null,null,true);
  return f.hp.every(hp=>!hp)?'victory':null;
}
function clearMark(f,kind,i){
  if(!f[kind]?.[i])return;
  delete f[kind][i];
  if(!Object.keys(f[kind]).length)delete f[kind];
}
function maneuverDamage(s,f,i,p,id,crit,u){
  if(!maneuvers.has(id)||id===precision)return 0;
  const k=s.actor;
  if(!prepaid(id))s.sheets[k].resources[superiority]--;
  const extra=total(s,crit?2:1,8);
  const dc=8+u.proficiency+Math.max(u.mods.str,u.mods.dex);
  if(id===distract)(f.distracted??={})[i]=k;
  if(id===trip&&E.die(s)+p.strSave<dc)(f.prone??={})[i]=true;
  if(id===goad&&E.die(s)+p.wisSave<dc)(f.goaded??={})[i]={caster:k,until:f.round+1};
  return extra;
}
function martialOptions(s,p,choice){
  const k=s.actor,a=s.sheets[k],f=s.fight,e=f.effects[k],m=s.members[k];
  if(!['fighter','paladin','monk','cleric'].includes(a.cls)||a.creator!==2||!a.hp||
     s.pending||f.board||f.reaction||!f.party.includes(k)||f.order?.[f.index]!==k||
     m.status!=='alive'||m.emerged||m.fallen||e.frozen||e.surprised)return;
  const u=C.profile(a),w=u.primary,has=id=>u.features.includes(id),r=a.resources;
  const ki=has('ki')&&r.ki>0;
  if(!f.bonus&&ki&&!e.dodge)
    choice('patient-defense',k,'Patient Defense · Dodge · Bonus action · 1 ki');
  const great=!f.used&&u.style==='great-weapon-fighting'&&w.kind==='melee'&&w.twoHanded&&w.id!=='lance';
  const follow=f.used&&!f.bonus&&e.roomAttack;
  const war=follow&&has('war-priest')&&r['war-priest']>0&&(!w.ammo||(a.ammo??u.ammoMax)[w.ammo]>0);
  const monk=follow&&has('martial-arts')&&!u.shield&&w.monk&&
    (!a.loadout?.secondWeapon||u.attacks.some(v=>v.id===a.loadout.secondWeapon&&v.monk))&&
    u.attacks.some(v=>v.id==='unarmed'&&v.monk&&v.die>=4);
  if(!great&&!war&&!monk)return;
  const warn=warning(s,k);
  for(const [i,hp] of f.hp.entries())if(hp>0){
    const name=foeName(f,p,i);
    if(great)choice('great-weapon-fighting',i,'Great Weapon Fighting · '+name+' · Action · Reroll damage dice of 1 or 2 once'+warn);
    if(war)choice('war-priest',i,'War Priest · '+w.name+' · '+name+' · Bonus action · 1 War Priest use'+warn);
    if(monk){
      choice('martial-arts',i,'Martial Arts · Unarmed strike · '+name+' · Bonus action'+warn);
      if(ki)choice('flurry-of-blows',i,'Flurry of Blows · '+name+' ×2 · Bonus action · 1 ki'+warn);
    }
  }
}
function total(s,n,d,mod=0,reroll=false,owner,dice){
  for(let i=0;i<n;i++){
    const die=E.die(s,d);
    const replace=reroll&&die<=2,kept=replace?E.die(s,d):die;
    if(replace)dice?.push({sides:d,value:die,used:false});
    dice?.push({sides:d,value:kept});
    mod+=mysticLuck(owner,kept);
  }
  return Math.max(0,mod);
}
function constitutionSave(s,k,dc,rows,name){
  const save=E.test(s,k,'con',dc,{save:true,rows});
  if(save.faces?.length){
    const {faces,mode,total,success}=save;
    const face=mode==='advantage'?Math.max(...faces):Math.min(...faces);
    feedback.grouped(rows,[k],{kind:'Save',source:s.sheets[k].name,name,stat:'con',dc,faces,
      nat:mysticLuck(s.sheets[k],face),mode:mode==='normal'?'':mode,total,success});
  }
  return save;
}
function interrupt(s,k,rows,damage){
  if(!focus.focused(s,k))return;
  const save=damage&&s.sheets[k].hp&&s.members[k].status==='alive'?
    constitutionSave(s,k,Math.max(10,Math.floor(damage/2)),rows,'Concentration'):null;
  if(!save?.success)focus.endFocus(s,k);
  E.effect(rows,'concentration.'+rows.length,k,[k],
    bridge.concentrationLine(s,k,save),{save});
}
function hurt(s,k,amount,type,rows=[],extra=[],impact=null){
  const a=s.sheets[k],m=s.members[k],p=C.profile(a);
  // One save per damaging source. Separate resistances precede temporary
  // HP. The save uses damage taken, even if temporary HP cover the hit.
  let damage=0,loss=0;
  // Save-for-half packets supply full damage for each component.
  const dexHalf=impact?.save==='dex'&&impact.half===true;
  const evasion=dexHalf&&s.fight?.effects?.[k]?.twist;
  for(const [base,kind]of [[amount,type],...extra]){
    const raw=evasion&&impact.saved?0:evasion||dexHalf&&impact.saved?Math.floor(base/2):base;
    const unit=pug(a)&&pugUnit(s,k);
    const deep=unit&&brawler.resists(unit,kind);
    const psi=a.cls==='mystic'&&m.psychicFocus&&require('./mystic10/n75-focus.cjs');
    const taken=deep||s.fight?.effects?.[k]?.warded&&['bludgeoning','piercing','slashing'].includes(kind)||s.fight?.effects?.[k]?.rageUntil&&stance.resists(participant(s,k),kind)||p.resistances.includes(kind)||psi&&psi.resists(psi.active(s,k),kind)?Math.floor(raw/2):raw;
    let n=unit?brawler.absorb(unit,taken):taken;
    if(pack(a)&&a.cardTemp){
      if(s.buffs?.some(v=>v.target===k&&v.hp>0))delete a.cardTemp;
      else{
        const absorbed=Math.min(n,a.cardTemp);
        n-=absorbed;a.cardTemp-=absorbed;
        if(!a.cardTemp)delete a.cardTemp;
      }
    }
    n=powers.absorb(s,k,n);
    damage+=taken;loss+=n;
    if(s.aid)aid.damage(s,k,n);
    else{
      if(n>=a.hp+p.maxHp-m.drain)m.status='lost';
      a.hp=Math.max(0,a.hp-n);
    }
  }
  if(!a.hp){
    if(m.psychicFocus==='exp-mastery-of-life-and-death'&&s.fight?.effects?.[k])s.fight.effects[k].lifeFocus=true;
    delete m.psychicFocus;
    if(s.fight?.effects?.[k])delete s.fight.effects[k].sacred;
  }
  if(impact)impact.damage=damage; // After resistance, before temporary HP.
  if(damage&&s.fight?.effects?.[k]){
    if(fieldCasting.engaged(s,k)){
      const u=participant(s,k);
      stance.engagement(u,line=>E.effect(rows,'battle.class',k,[k],line));
      retain(u,s.fight.effects[k]);
    }
    delete s.fight.effects[k].sleepUntil;
    delete s.fight.effects[k].charmedBy;
  }
  if(damage)interrupt(s,k,rows,damage);
  if(!a.hp&&m.bound)E.reappear(s,k,m.bound-1);
  return loss;
}
function fallenFoe(s,f,i,k,rows){
  if(f.field&&!f.hp[i]){
    f.origins[i]=null;
    delete f.turns.last[i];
    for(const id of f.party)if(f.effects[id].grabber===i){
      f.effects[id].grab=false;delete f.effects[id].grabber;
    }
  }
  if(f.hp[i]||!s.sheets[k].hp||s.members[k].status!=='alive')return;
  clearMark(f,'distracted',i);clearMark(f,'goaded',i);clearMark(f,'prone',i);
  for(const id of f.party)if(f.effects[id]?.vow?.target===i)delete f.effects[id].vow;
  if(psionics&&require('./mystic10/n75-focus.cjs').active(s,k)==='exp-soul-reaper'){
    const a=s.sheets[k],p=C.profile(a);
    const gain=Math.max(0,Math.min(p.mods.int,p.maxHp-(s.members[k].drain||0)-a.hp));
    if(gain){a.hp+=gain;E.effect(rows,'soul-reaper',k,[k],'Soul Reaper · Recovered '+gain+' HP.',{hp:gain})}
  }
  const hp=powers.darkBlessing(s,k);
  if(hp)E.effect(rows,'blessing.'+f.round+'.'+i,k,[k],
    'Dark One’s Blessing · '+hp+' temporary HP.',{hp});
}
// Avatar of Battle. Use the same measured clear line as room attacks,
// with the other party member as its endpoint. Never move either mark.
function avatarInitiative(s,f,k){
  if(!psionics||f.board||!f.origins||f.hp.length!==f.origins.length)return 0;
  return require('./mystic10/n158-avatar.cjs').bonus(s,f,k,C,E,(ally,source)=>{
    if(f.field)return turns.partyFeet(s,ally,source);
    const measured={...f,party:[ally],origins:[s.members[source].position,...f.origins],hp:[s.sheets[source].hp,...f.hp]};
    return roomAttacks.feet({...s,actor:ally,fight:measured},0,zone);
  });
}
function create(s,f,p,rows=[]){
  if(f.field)turns.begin(f);
  const ready=L.tidesReady(s,f);
  const opening=new Map(f.party.map(k=>[k,avatarInitiative(s,f,k)]));
  const order=f.party.map(id=>{
    const a=s.sheets[id],m=s.members[id],bonus=C.profile(a).initiative+omens.value(s,id,'scroll');
    if(m.barbsUntil>s.clock){
      delete m.barbsUntil;
      const faces=E.facesFor(s,m.exhaustion||a.pugilist?.exhaustion?1:2,a.origin==='Halfling');
      return {id,score:Math.max(...faces)+bonus};
    }
    if(pug(a)&&brawler.initiative({profile:C.profile(a)}))
      return {id,score:Math.max(...E.facesFor(s,m.exhaustion||a.pugilist.exhaustion?1:2,a.origin==='Halfling'))+bonus};
    if(!ready.includes(id))return {id,score:mysticLuck(a,E.die(s))+bonus};
    // Initiative is an active Dexterity check. Exhaustion cancels
    // advantage. Lucky may replace a single one before choosing a die.
    const faces=E.facesFor(s,m.exhaustion?1:2,a.origin==='Halfling');
    a.resources['tides-of-chaos']=0;
    delete m.tidesReady;
    return {id,score:Math.max(...faces)+bonus};
  });
  for(const ally of order){
    const k=ally.id,bonus=opening.get(k);
    if(!bonus)continue;
    ally.score+=bonus;
    E.effect(rows,'avatar.initiative',k,[k],'Avatar of Battle · +2 initiative.',{caster:k==='hero'?'ally':'hero',bonus});
  }
  bridge.initiative(s,order,E,rows);
  order.push({id:'enemies',score:E.die(s)+p.dex});
  f.order=order.sort((a,b)=>b.score-a.score).map(q=>q.id);
  f.index=0;f.round=1;f.effects={};f.used=false;f.bonus=false;
  for(const k of f.party){
    const surprised=f.id==='ambush'&&!E.test(s,k,'Perception',12,{passive:true}).success;
    f.effects[k]={surprised,dodge:false,frozen:0,poisoned:false,immune:false,grab:false,fail:0,pass:0};
    if(pack(s.sheets[k])&&s.sheets[k].subclass==='blackjack')f.effects[k].start=s.revision;
  }
  if(p.special==='adhere'){
    const i=f.field?f.hp.findIndex((hp,j)=>hp&&adjacent(s,f,s.actor,j)):0;
    if(i>=0){
      f.effects[s.actor].grab=true;
      if(f.field)f.effects[s.actor].grabber=i;
    }
  }
}
const psionics=Object.hasOwn(C.creator2.classes,'mystic')?require('./mystic10/powers-room.cjs'):null;
const resonance=psionics&&require('./mystic10/n61-resonance.cjs');
const psiApi={C,E,hurt,focus,melee(s,p,i,{mode,count,sides,type},rows){
  // Pass only a trusted power's damage recipe. A psionic melee roll uses
  // the actor's Intelligence, with the normal attack, cover and crit rules.
  attack(s,s.fight,p,{action:mode.slice(4),key:i},rows,null,{psionic:true,ranged:false,count,sides,type});
},fist(s,p,i,type,rows){
  const f=s.fight,k=s.actor,a=s.sheets[k],u=C.profile(a),m=s.members[k];
  const str=Math.floor((a.scores.str-m.strain-10)/2),dex=u.mods.dex;
  const damage=Math.max(str,dex);
  const fist={ability:dex>=str?'dex':'str',bonus:u.proficiency+damage,
    damage,kind:'melee',die:resonance.die(a),dice:1,type};
  attack(s,f,p,{action:'unarmed',key:i},rows,null,null,fist);
},feet:roomAttacks.feet,zone,foeName,endSanctuary,fallenFoe,ward:(s,k)=>powers.buff(s,k,'sanctuary')};
// Room counterparts of creator-combat43's owner decisions. History
// replays the original roll. Neither AC nor success is stored in the offer.
const guided='guided-strike',smite='divine-smite',pass='decline-strike';
const inspire='bardic-inspiration',song='inspiration',sacred='sacred-weapon';
const music=(s,k)=>s.inspirations?.find(row=>row.target===k&&row.left>0);
function mayUseInspiration(s,k){
  const row=music(s,k),a=s.sheets[row?.caster];
  return a?.cls==='bard'&&row.caster===T.other(k)&&a.creator===2&&
    a.resources[inspire]<C.profile(a).resourceLimits[inspire]?.max&&s.members[k].bardUse!==row.caster;
}
function sacredBonus(e,u,w){
  return e.sacred&&e.sacred.weapon===w.id?Math.max(1,u.mods.cha):0;
}
function strikeChoice(a,u,w,n,total,p){
  if(a.creator!==2)return;
  if(a.cls==='cleric'&&u.features.includes(guided)&&a.resources['channel-divinity']>0&&n>1&&n<u.crit)
    return guided;
  if(a.cls==='paladin'&&u.features.includes(smite)&&a.slots[0]>0&&w.kind==='melee'&&w.id!=='unarmed'&&
     (n>=u.crit||n!==1&&total>=p.ac))return smite;
}
function defense(s,f,p,k,i){
  p=U.profile(f,p,i);
  const bonus=f.field?turns.cover(s,k,i):0;
  return bonus?{...p,ac:p.ac+bonus}:p;
}
function heldOptions(s,p,choice){
  const f=s.fight,h=f.strikeChoice,k=s.actor,a=s.sheets[k],m=s.members[k];
  check(h.k===k&&f.order[f.index]===k&&f.party.includes(k)&&(offhand(h.action)?f.bonus:f.used)&&!f.board&&!f.reaction&&
    a.hp>0&&m.status==='alive'&&!m.emerged&&!m.fallen&&f.hp[h.i]>0&&Number.isInteger(h.i)&&
    Number.isInteger(h.n)&&h.n>=1&&h.n<=20&&
    (['strike','unarmed','great-weapon-fighting'].includes(h.action)||maneuvers.has(h.action)||
      a.loadout?.secondWeapon&&h.action==='offhand-'+a.loadout.secondWeapon));
  const u=C.profile(a),w=swingWeapon(u,h.action);
  const penalty=w.ability==='str'?u.mods.str-Math.floor((a.scores.str-m.strain-10)/2):0;
  const extra=h.inspired??0,die=h.precision??0;
  check(h.action===precision?Number.isInteger(die)&&die>=1&&die<=8:die===0);
  check(w.id===h.weapon&&Number.isInteger(extra)&&extra>=0&&extra<=6&&
    h.total===h.n+(h.blessing||0)+w.bonus-penalty+omens.value(s,k,'warrior')+(offhand(h.action)?0:sacredBonus(f.effects[k],u,w))+extra+die);
  if(h.kind===song){
    check(!extra&&h.n>1&&h.n<u.crit+omens.value(s,k,'slayer')&&mayUseInspiration(s,k));
    const score='Attack roll '+h.total+' · ';
    choice(song,k,score+'Use Bardic Inspiration +1d6');
    choice(pass,k,score+'Keep Bardic Inspiration');
    return;
  }
  check(strikeChoice(a,u,w,h.n,h.total,defense(s,f,p,h.k,h.i))===h.kind&&[guided,smite].includes(h.kind));
  const first=h.kind===guided;
  const score=first?'Attack roll '+h.total:h.n>=u.crit?'Critical hit':'Hit';
  const label=first?'Guided Strike +10 · 1 Channel Divinity':'Divine Smite +'+(h.n>=u.crit?4:2)+'d8 radiant · Slot 1';
  choice(h.kind,k,score+' · '+label);
  choice(pass,k,score+' · Continue without '+(first?'Guided Strike':'Divine Smite'));
}
function decideStrike(s,f,p,cmd,rows){
  check(f===s.fight&&!s.pending);
  let legal=false;
  heldOptions(s,p,(action,key)=>{if(same(cmd,{action,key}))legal=true});
  check(legal);
  const h=f.strikeChoice,a=s.sheets[h.k],yes=cmd.action!==pass;
  delete f.strikeChoice;
  if(h.kind===song){
    if(yes){
      h.inspired=E.die(s,6);
      h.total+=h.inspired;
      s.inspirations=s.inspirations.filter(r=>r.target!==h.k);
      if(!s.inspirations.length)delete s.inspirations;
      delete s.members[h.k].bardUse;
      E.effect(rows,'battle.inspiration',h.k,[h.k],'Bardic Inspiration adds '+h.inspired+'.',{die:h.inspired});
    }
    // Preserve the original attack. Only after inspiration can the owner
    // choose Guided Strike or receive a confirmed hit for Divine Smite.
    const u=C.profile(a),w=swingWeapon(u,h.action);
    const next=strikeChoice(a,u,w,h.n,h.total,defense(s,f,p,h.k,h.i));
    if(next){f.strikeChoice={...h,kind:next};return null}
  }else if(yes){
    if(h.kind===guided)a.resources['channel-divinity']--;
    else a.slots[0]--;
  }
  attack(s,f,p,{action:h.action,key:h.i},rows,null,null,null,{...h,yes});
  return f.hp.every(hp=>!hp)?'victory':null;
}
// Mirror the capped slot exchange and ten-round vow from creator-combat43.
// No new slot above the permanent maximum or free recovery on either path.
const vow='vow-of-enmity',points='sorcery-points',channel='channel-divinity';
const bonusPowers=new Set([inspire,vow,'convert-slot-1','convert-slot-2','create-slot-1','create-slot-2']);
function bonusOptions(s,p,offer){
  const k=s.actor,a=s.sheets[k],f=s.fight,e=f.effects[k],m=s.members[k];
  if(!['paladin','sorcerer','bard'].includes(a.cls)||a.creator!==2||!a.hp||f.bonus||
     s.pending||s.ending||s.withdrawn||f.board||f.reaction||f.strikeChoice||f.volley||f.order?.[f.index]!==k||
     !f.party.includes(k)||m.status!=='alive'||m.emerged||m.fallen||e.frozen||e.surprised)return;
  const u=C.profile(a),r=a.resources;
  if(a.cls==='bard'&&u.features.includes(inspire)&&r[inspire]>0&&r[inspire]<=u.resourceLimits[inspire]?.max){
    const t=T.other(k);
    if(f.party.includes(t)&&canReceive(s,k)&&canReceive(s,t)&&s.sheets[t].hp>0&&
       !e.silenced&&!f.effects[t].silenced&&!f.effects[t].deafened&&!music(s,t)&&partyLine(s,t,60))
      offer(inspire,t,'Bardic Inspiration · '+s.sheets[t].name+' · 1d6 for 10 min · Bonus action · 1 use');
  }
  if(u.features.includes('flexible-casting')){
    for(const rank of [1,2]){
      const left=a.slots[rank-1],limit=u.maxSlots[rank-1];
      if(!limit)continue;
      if(left>0&&r[points]+rank<=u.resourceLimits[points].max)
        offer('convert-slot-'+rank,k,'Convert slot '+rank+' · Gain '+rank+' sorcery point'+(rank===1?'':'s')+' · Bonus action');
      if(left<limit&&r[points]>=rank+1)
        offer('create-slot-'+rank,k,'Restore slot '+rank+' · Spend '+(rank+1)+' sorcery points · Bonus action');
    }
  }
  if(u.features.includes(vow)&&r[channel]>0&&!e.vow&&turns.sees(s,k)){
    for(const [i,hp] of f.hp.entries())if(hp){
      const feet=roomAttacks.feet(s,i,zone);
      if(feet&&feet<=10)offer(vow,i,'Vow of Enmity · '+foeName(f,p,i)+
        ' · Advantage against this foe for up to 1 min · Bonus action · 1 Channel Divinity');
    }
  }
}
function useBonus(s,f,p,cmd){
  check(f===s.fight);
  let legal=false;
  bonusOptions(s,p,(action,key)=>{if(same(cmd,{action,key}))legal=true});
  check(legal);
  const k=s.actor,a=s.sheets[k];
  f.bonus=true;
  if(cmd.action===inspire){
    a.resources[inspire]--;
    delete s.members[cmd.key].bardUse;
    (s.inspirations??=[]).push({caster:k,target:cmd.key,left:100});
  }else if(cmd.action===vow){
    a.resources[channel]--;
    f.effects[k].vow={target:cmd.key,until:f.round+10};
  }else{
    const rank=Number(cmd.action.at(-1)),restore=cmd.action.startsWith('create-');
    a.slots[rank-1]+=restore?1:-1;
    a.resources[points]+=restore?-(rank+1):rank;
  }
  return null;
}
// A shield held by the other participant, a clear line to the attacker
// and a measured edge to the target are all required before rolling.
function guardedSpirit(s,f,k,i){
  return f.id==='children'&&f.present?.includes(i)&&focus.protects(s,k,i);
}
function protector(s,f,target,i){
  if(guardedSpirit(s,f,target,i))return;
  const k=T.other(target),a=s.sheets[k],m=s.members[k],e=f.effects[k];
  if(!f.party.includes(k)||!['fighter','paladin'].includes(a.cls)||a.creator!==2||
     !a.hp||m.status!=='alive'||m.emerged||m.fallen||e.reacted||e.shield||e.surprised||
     e.frozen||f.board||!f.hp[i]||!f.field&&s.members[target].place!==f.place)return;
  const u=C.profile(a);
  if(u.style!=='protection'||!u.shield||!turns.sees(s,k,i)||!roomAttacks.feet({...s,actor:k},i,zone))return;
  if(f.field)return turns.partyFeet(s,k,target)===5?k:undefined;
  const paired={...f,party:[k],origins:[s.members[target].position,...f.origins],hp:[s.sheets[target].hp,...f.hp]};
  if(roomAttacks.feet({...s,actor:k,fight:paired},0,zone)===5)return k;
}
function protectOptions(s,choice){
  if(s.fight.reaction.future){
    const {k,protect}=s.fight.reaction;
    check(k===s.actor&&psionics.future(C,E,s,protect)===k);
    choice('future-sight',k,'Future Sight · Protect '+s.sheets[protect].name+' · 3 psi · Reaction');
    choice('decline',k,'Decline reaction');
    return;
  }
  const f=s.fight,{k,protect,i,n,attacks}=f.reaction;
  check(k===s.actor&&turns.hostile(f)&&f.party.includes(protect)&&
    (f.field||protect===f.party.find(id=>s.sheets[id].hp>0&&s.members[id].status==='alive'))&&
    n>=0&&n<attacks&&protector(s,f,protect,i)===k);
  choice('protection',k,'Protection · '+s.sheets[protect].name+' · Disadvantage on this attack · Reaction');
  choice('decline',k,'Decline reaction');
}
const flare='warding-flare';
function flareReady(s,f,p,k,i){
  if(guardedSpirit(s,f,k,i))return;
  const a=s.sheets[k],m=s.members[k],e=f.effects[k],uses=a.resources?.[flare];
  if(f.board||!turns.hostile(f)||p.blindImmune!==false||!f.hp[i]||
     a.creator!==2||a.cls!=='cleric'||!Number.isSafeInteger(uses)||uses<=0||
     !a.hp||m.status!=='alive'||m.emerged||m.fallen||e.reacted||e.shield||e.surprised||
     e.frozen||e.dodge||f.prone?.[i]||f.goaded?.[i]&&f.goaded[i].caster!==k||
     !turns.sees(s,k,i))return false;
  const u=C.profile(a),feet=roomAttacks.feet({...s,actor:k},i,zone);
  return u.features.includes(flare)&&uses<=u.resourceLimits[flare]?.max&&feet>0&&feet<=30;
}
function flareOptions(s,p,choice){
  const f=s.fight,{k,i,n,attacks}=f.reaction;
  check(k===s.actor&&(f.field||k===f.party.find(id=>s.sheets[id].hp>0&&s.members[id].status==='alive'))&&
    n>=0&&n<attacks&&flareReady(s,f,p,k,i));
  choice(flare,k,'Warding Flare · Disadvantage on this attack · Reaction · 1 use');
  choice('decline',k,'Decline reaction');
}
// Require a proved unobstructed line. Inspiration needs hearing rather
// than vision. Preserve Life separately checks the caster's sight.
function partyLine(s,t,max){
  if(s.fight.field){
    const n=turns.partyFeet(s,s.actor,t);
    return n>0&&n<=max;
  }
  const f=s.fight;
  if(!f.origins||f.origins.length!==f.hp.length)return false;
  const measured={...f,party:[s.actor],origins:[s.members[t].position,...f.origins],hp:[s.sheets[t].hp,...f.hp]};
  const feet=roomAttacks.feet({...s,fight:measured},0,zone);
  return feet>0&&feet<=max;
}
function canReceive(s,t){
  const f=s.fight,m=s.members[t];
  return f.effects[t]&&m.status==='alive'&&(f.field||m.place===f.place)&&!m.emerged&&!m.fallen;
}
function actionTurn(s){
  const f=s.fight,k=s.actor;
  return f&&!f.board&&!f.used&&!f.reaction&&!f.volley&&!f.strikeChoice&&!s.pending&&!s.ending&&!s.withdrawn&&
    f.order?.[f.index]===k&&f.party.includes(k)&&canReceive(s,k)&&
    !f.effects[k].frozen&&!f.effects[k].surprised;
}
// Use the same pool as field healing. An ally requires a witnessed touch
// edge. A living party member at zero HP can still receive healing.
const layHands='lay-on-hands';
function handsPlans(s){
  const f=s.fight,k=s.actor,a=s.sheets[k],left=a.resources?.[layHands];
  if(a.creator!==2||a.cls!=='paladin'||!a.hp||!Number.isSafeInteger(left)||left<1||
     !actionTurn(s))return [];
  const u=C.profile(a);
  if(!u.features.includes(layHands)||!(left<=u.resourceLimits[layHands]?.max))return [];
  const plans=[];
  for(const t of f.party){
    if(!canReceive(s,t)||!restoration.touch(s,k,t,zone))continue;
    const {hp,maxHp}=aid.read(s,t);
    for(let points=1;points<=Math.min(left,maxHp-hp);points++)plans.push({action:layHands,key:t,points});
  }
  return plans;
}
// Match creator-combat43: fill the chosen recipient first, then the other
// eligible member, sharing a single pool capped at half each effective max.
const preserve='preserve-life';
function preservePlans(s){
  const f=s.fight,k=s.actor,a=s.sheets[k],left=a.resources?.[channel];
  if(a.creator!==2||a.cls!=='cleric'||!a.hp||!Number.isSafeInteger(left)||left<1||!actionTurn(s))return [];
  const u=C.profile(a);
  if(!u.features.includes(preserve)||!(left<=u.resourceLimits[channel]?.max)||
     !a.inventory.some(i=>i.id!==s.members[k].spentGrant&&i.quantity&&
       ['amulet','emblem','reliquary'].includes(i.type)))return [];
  const eligible=[];
  for(const t of f.party){
    if(!canReceive(s,t)||f.effects[t].chilled)continue;
    const {hp,maxHp}=aid.read(s,t),need=Math.floor(maxHp/2)-hp;
    if(need<=0)continue;
    if(t!==k){
      if(!turns.sees(s,k,t)||!partyLine(s,t,30))continue;
    }
    eligible.push({id:t,need});
  }
  const plans=[];
  for(const first of eligible){
    let left=5*a.level;
    const healing=[];
    for(const {id,need} of [first,...eligible.filter(r=>r!==first)]){
      const n=Math.min(left,need);
      if(n)healing.push({id,n});
      left-=n;
    }
    plans.push({action:preserve,key:first.id,healing});
    if(eligible.reduce((total,r)=>total+r.need,0)<=5*a.level)break;
  }
  return plans;
}
function sacredWeapon(s){
  const k=s.actor,a=s.sheets[k],f=s.fight;
  if(a.creator!==2||a.cls!=='paladin'||!a.hp||a.resources[channel]!==1||!actionTurn(s)||f.effects[k].sacred)return;
  const u=C.profile(a);
  if(u.features.includes(sacred)&&u.primary?.id&&u.primary.id!=='unarmed')return u.primary;
}
// Resolve only a printed local opponent. The post-hit pause and the
// post-damage pause have different continuations. Neither rolls a new attack.
const barbs='silvery-barbs',rebuke='hellish-rebuke';
function response(s,f,p,k,i,id){
  const a=s.sheets[k],m=s.members[k],e=f.effects[k];
  if(!exchange?.personal||!a?.prepared.includes(id)||a.creator!==2||a.cards||
     (id===barbs?!['wizard','sorcerer','bard'].includes(a.cls):a.cls!=='warlock')||
     !a.hp||m.status!=='alive'||m.emerged||m.fallen||m.bound||f.board||s.ending||s.withdrawn||
     e.frozen||e.surprised||e.reacted||e.shield||!f.party.includes(k)||!turns.hostile(f)||
     !f.hp[i]||!f.origins?.[i]||!f.field&&s.npc?.['active.'+f.slot]||!turns.sees(s,k,i))return;
  const slot=shieldSlot(a),profile=C.profile(a);
  if(!slot||slot>profile.maxSlots.length||!profile.prepared.includes(id)||!(a.slots[slot-1]<=profile.maxSlots[slot-1])||
     s.buffs?.some(v=>v.target===k&&v.spell==='invisibility'&&v.left>0))return;
  if(id===rebuke&&(!Number.isInteger(p.dex)||p.immune.includes('fire')||
     e.grab||profile.shield||profile.primary.twoHanded||a.picks['gear-grip']?.[0]==='two'||
     a.loadout?.secondWeapon||a.loadout?.shieldWorn||
     ['torch','candle','oil','produce-flame'].includes(m.light?.kind)||
     a.inventory.some(i=>i.equipped&&['shield','wood-shield'].includes(i.type))))return;
  if(!f.field){
    const place=zone(f.place);
    if(place?.status!=='measured'||place.hold||place.barriers?.length!==0)return;
  }
  const feet=roomAttacks.feet({...s,actor:k},i,zone);
  if(feet>0&&feet<=60&&(slot<=2||fieldCasting.current(s)))return slot;
}
function responseOptions(s,p,choice){
  const f=s.fight,{k,i,after,roll,n,attacks,hits,spell}=f.reaction;
  const slot=response(s,f,p,k,i,spell);
  check(slot&&k===s.actor&&Number.isInteger(n)&&n>=0&&n<=attacks);
  const cost=' · Reaction · Slot '+slot,ward=warning(s,k);
  if(spell===barbs){
    check(!after&&n<attacks&&roll.hit&&Number.isInteger(roll.total));
    const label='Silvery Barbs · Reroll hit '+roll.total+' · Keep lower'+cost;
    for(const recipient of f.party){
      const a=s.sheets[recipient],m=s.members[recipient];
      if(!a.hp||!canReceive(s,recipient)||m.barbsUntil>s.clock)continue;
      // Other ledgers (cards, psionics, class-specific attacks) do not
      // necessarily consume the ordinary room attack die.
      if(recipient!==k&&(!['fighter','wizard','bard','sorcerer','warlock','ranger','paladin'].includes(a.cls)||
         a.creator!==2||a.cards||s.buffs?.some(t=>t.target===recipient&&t.spell==='invisibility'&&t.left>0)||
         !restoration.touch(s,k,recipient,zone)||
         f.origins.some((v,j)=>f.hp[j]&&same(v,m.position))))continue;
      choice(spell,k,label+(recipient===k?' · Self':' · Ally')+' advantage on next attack, check or save · 1 min'+ward,{slot,recipient});
    }
    choice(spell,k,label+' · No advantage'+ward,{slot});
  }else{
    check(spell===rebuke&&after&&n>0&&hits>0&&f.reaction.damage>0);
    choice(spell,k,'Hellish Rebuke · '+(slot+1)+'d10 fire · DEX DC '+C.profile(s.sheets[k]).dc+
      ' for half'+cost+ward,{slot});
  }
}
function respond(s,f,p,cmd,rows){
  const r=f.reaction,{k,i,spell}=r,a=s.sheets[k];
  check(s.fight===f&&!s.pending&&cmd.action===spell);
  let offered=false;
  responseOptions(s,p,(action,key,label,params)=>{if(same(cmd,{action,key,...params}))offered=true});
  check(offered);
  const face=spell===barbs?r.roll.total-p.attack:0,ac=powers.armor(s,k,C.profile(a));
  if(spell===barbs)check(Number.isInteger(face)&&face>=2&&face<=20&&
    r.roll.crit===(face===20)&&(face===20||r.roll.total>=ac));
  f.effects[k].reacted=true;
  a.slots[cmd.slot-1]--;
  endSanctuary(s,k,rows);
  if(spell===barbs){
    const die=E.die(s),kept=Math.min(face,die),sum=kept+p.attack;
    r.roll={hit:kept===20||kept!==1&&sum>=ac,crit:kept===20,total:sum};
    if(cmd.recipient)s.members[cmd.recipient].barbsUntil=s.clock+60;
    E.effect(rows,'battle.'+spell,k,f.party,'Silvery Barbs · Reroll '+die+' · Kept '+kept+
      (r.roll.hit?' · Hit':' · Miss')+(cmd.recipient?' · Advantage ready for '+s.sheets[cmd.recipient].name:''),{slot:cmd.slot});
  }else{
    const face=E.die(s),dc=C.profile(a).dc,saved=face+p.dex>=dc,dice=[];
    let amount=total(s,cmd.slot+1,10,0,false,null,dice);
    if(saved)amount=Math.floor(amount/2);
    const raw=amount;
    if(p.resist.includes('fire'))amount=Math.floor(amount/2);
    f.hp[i]=Math.max(0,f.hp[i]-require('./mystic10/powers-rules.cjs').absorbFoe(f,i,amount));
    E.effect(rows,'battle.'+spell,k,f.party,'Hellish Rebuke · '+amount+' fire damage'+
      (saved?' · Saved for half':''),{target:i,amount,slot:cmd.slot,saved});
    feedback.grouped(rows,f.party,{kind:'Save',source:a.name,target:foeName(f,p,i),spell,dc,stat:'dex',nat:face,
      total:face+p.dex,success:saved,type:'fire',dice,amount,raw,net:amount,half:saved,resist:amount!==raw});
    if(!f.hp[i])fallenFoe(s,f,i,k,rows);
  }
}
// The board and quiet room already let the owner release concentration.
// A carried check aid can outlast the opening roll. Bind this no-action
// control to that instance even when its recipient is down or elsewhere.
function carriedAid(s){
  const f=s.fight,k=s.actor;
  if(!f||f.board||f.reaction||f.volley||f.strikeChoice||s.pending||s.ending||s.withdrawn||
     f.order[f.index]!==k||!f.party.includes(k)||!canReceive(s,k)||!s.sheets[k].hp||
     f.effects[k].frozen||f.effects[k].surprised)return;
  const held=s.checkAids?.filter(r=>r.caster===k&&r.until>s.clock);
  if(held?.length!==1)return;
  const r=held[0];
  if(!['resistance','guidance'].includes(r.id)||s.members[r.target]?.status!=='alive')return;
  return {action:'end-focus',key:k,aid:r.id,recipient:r.target,until:r.until};
}
// Bridge existing actor sheets into the common class actions. Only active
// effects are persisted, never the derived combat profile or another actor.
const stance=classes.stance;
function participant(s,k){
  const a=s.sheets[k],f=s.fight;
  return {...f.effects[k],profile:C.profile(a),resources:a.resources,hp:a.hp,name:a.name,
    bonus:!f.bonus,action:!f.used};
}
function retain(u,e){
  for(const key of ['rageUntil','engaged','reckless']){
    if(u[key])e[key]=u[key];else delete e[key];
  }
}
function fieldChoices(s,p,choice){
  const f=s.fight,k=s.actor,u=participant(s,k);
  const give=(id,label,mode,reason)=>{
    if(reason)return;
    if(mode==='enemy'){
      f.hp.forEach((hp,i)=>{if(hp)choice(id,i,label+' · '+foeName(f,p,i)+' · '+classes.cost(id))});
    }else choice(id,k,label+' · '+classes.cost(id));
  };
  stance.stanceOptions(u,u.profile.primary,give,f.used,f.bonus);
  stance.stepOptions(u,give,f.bonus);
}
function fieldChoice(s,f,p,cmd,rows){
  if(!f.field||!cmd||f.reaction||f.strikeChoice||f.volley)return false;
  const k=s.actor;
  let found=false;
  fieldChoices(s,p,(action,key)=>{if(action===cmd.action&&key===cmd.key)found=true});
  if(!found)return false;
  check(f.order[f.index]===k);
  const u=participant(s,k),e=f.effects[k];
  stance.spend(u,cmd.action);
  const log=line=>E.effect(rows,'battle.class',k,f.party,line);
  let strike=false;
  check(stance.stanceAction(u,cmd.action,f.round,{
    release:()=>focus.endFocus(s,k),log,attack:()=>{strike=true},
    dash:()=>{f.turns.extra=(f.turns.extra||0)+turns.speed(s,k)},
    disengage:()=>{f.turns.disengaged=true}
  }));
  retain(u,e);f.bonus=!u.bonus;f.used=!u.action;
  if(strike)attack(s,f,p,{action:'strike',key:cmd.key},rows,null,null,null,null,true);
  else if(cmd.action!=='end-rage')log(u.name+' · '+cmd.action.replaceAll('-',' '));
  return true;
}
function options(s,p,push){
  if(s.fight.field)push=turns.filter(s,push);
  const f=s.fight,k=s.actor,a=s.sheets[k],e=f.effects[k];
  const choice=(action,key,label,params={})=>push('battle',{action,key,...params},label,'tactic');
  p=U.profile(f,p,f.reaction?.i??f.strikeChoice?.i);
  if(f.strikeChoice)return heldOptions(s,p,choice);
  if(f.reaction?.protect)return protectOptions(s,choice);
  if(f.reaction?.flare)return flareOptions(s,p,choice);
  if(f.reaction?.wrath)return wrathOptions(s,p,choice);
  if(f.reaction){
    check(f.reaction.k===k);
    if(f.reaction.spell)responseOptions(s,p,choice);
    if(f.reaction.spell===rebuke){
      choice('decline',k,'Decline reaction');
      return;
    }
    if(f.reaction.after){
      choice('pug-bloodied',k,'Bloodied but Unbowed · Reaction · Restore moxie');
    }else if(mastermind(a)){
      if(rogue.canDodge(reactionUnit(a,e),turns.sees(s,k,f.reaction.i),true))
        choice('uncanny-dodge',k,'Uncanny Dodge · Reaction · Half damage');
    }else if(pack(a)){
      if(shieldReady(s,a))for(const card of shieldCards(s,a))
        choice('shield',k,'Shield · Reaction'+castLabel(a,C.profile(a),{action:'shield',card}),{card});
    }else if(shieldReady(s,a)){
      const slot=shieldSlot(a);
      choice('shield',k,'Shield · Reaction · Slot '+slot,rankKey(slot));
    }
    choice('decline',k,'Decline reaction');
    return;
  }
  techniqueOptions(s,p,choice);
  martialOptions(s,p,choice);
  bonusOptions(s,p,choice);
  if(a.cls==='mystic')psionics?.options(psiApi,s,p,choice);
  if(pack(a)&&cardOptions(s,f,p,C.profile(a),choice))return;
  if(f.field){turns.movement(s,choice);fieldChoices(s,p,choice)}
  const release=carriedAid(s);
  if(release)push('battle',release,'End concentration · No action','tactic');
  kittyOptions(s,f,p,choice);
  if(mastermind(a))helpOptions(s,f,p,C.profile(a),choice);
  if(pug(a))pugOptions(s,f,p,C.profile(a),choice);
  if(a.resources['tides-of-chaos']===1){
    if(!e.tidesPlan)choice('tides-attack',k,'Tides · Next eligible attack roll · Advantage · No action · This fight · 1 use on roll');
    const held=e.tidesPlan==='save'||e.tidesPlan==='attack';
    const cancel=e.tidesPlan==='attack'?'Cancel Tides · attack · No action':'Cancel Tides · check or save · No action';
    push('battle',{action:held?'tides-hold':'tides-save',key:k},held?
      cancel:
      'Tides · Next active check or save · No action · This fight · 1 use on roll','tactic');
  }
  const offer=(action,key,label,params={})=>{
    const cost=action==='wind'?' · Bonus action':action==='surge'?' · Action Surge':
      action==='end'||action==='withdraw'?'':' · Action';
    // Only actions that explicitly target an opponent go through attack().
    const warning=Number.isInteger(key)&&powers.buff(s,k,'sanctuary')?' · Ends Sanctuary':'';
    push('battle',{action,key,...params},label+cost+warning,'tactic');
  };
  if(!f.used){
    if(s.campaign){
      const src=ammunition(s),stock=s.journey.stock[k]??{};
      for(const [name,weapon] of Object.entries(src.weapons)){
        const kit=stock[name],title=src.pack.components.plans.products[name];
        if(!kit)continue;
        if(!kit.loaded&&stock.ammo>0&&!kit.loading)offer('reload',k,'Reload '+title+' · 1 cartridge',{weapon:name});
        if(kit.loaded)for(const [i,hp] of f.hp.entries()){
          const d=hp&&turns.feet(s,k,i);
          if(!d||d>weapon.far)continue;
          offer('shoot',i,title+' · '+foeName(f,p,i)+' · '+d+' ft'+(explosive(s)?' · Ignites powder!':''),{weapon:name});
        }
      }
      if(s.journey.stock.vials>0)offer('drink-vial',k,'Drink unknown potion');
      const drop=s.journey.keyDrop,here=s.members[k].position;
      if(drop&&drop[0]===here[0]&&Math.max(Math.abs(drop[1]-here[1]),Math.abs(drop[2]-here[2]))<=1)
        offer('recover-key',k,'Take dwarven key');
    }
    for(const [i,hp]of f.hp.entries())if(hp){
      const name=foeName(f,p,i);
      const profile=C.profile(a),weapon=profile.primary;
      if(!weapon.ammo||(a.ammo??C.profile(a).ammoMax)[weapon.ammo]>0){
        rider(s,p,i,weapon,(text,params)=>offer('strike',i,'Attack · '+name+' · '+text,params));
        offer('strike',i,'Attack · '+name+(sacredBonus(e,profile,weapon)?
          ' · Sacred Weapon +'+sacredBonus(e,profile,weapon)+' to hit':''));
      }
      if(weapon.ammo)offer('unarmed',i,'Unarmed strike · '+name);
      if(pack(a)||!turns.sees(s,k,i))continue;
      for(const id of localSpells)
        if(a.cantrips.includes(id)||casting.innate({profile},id))
          offer(id,i,'Cast '+id.replaceAll('-',' ')+' · '+name);
      if(f.field?.unified&&!f.bonusSpell&&a.prepared.includes('fireball')&&a.slots[2]>0&&
         turns.feet(s,k,i)>0&&turns.feet(s,k,i)<=150){
        const ids=fields.targets(s,f.origins[i],20),allies=ids.filter(x=>typeof x==='string');
        offer('fireball',i,'Fireball · '+name+' · Slot 3 · 20 ft · '+(ids.length-allies.length)+' foes'+
          (allies.length?' · Also hits '+allies.map(x=>s.sheets[x].name).join(', '):'')+
          (explosive(s)?' · Ignites powder!':''));
      }
      if(!f.bonusSpell&&a.prepared.includes('magic-missile'))for(const [j,count] of a.slots.entries())
        if(count>0)offer('missile',i,'Magic Missile · '+name+' · Slot '+(j+1),rankKey(j+1));
      if(!f.bonusSpell)exchange?.offer(s,U.profile(f,p,i),i,zone,roomAttacks.feet,choice);
      roomAttacks.options(s,i,name,zone,(id,index,text,params)=>{
        if(!f.bonusSpell||!params.slot)choice(id,index,text+warning(s,k),params);
      },U.profile(f,p,i));
    }
    if(!f.bonusSpell)restoration.options(s,zone,choice);
    images.options(s,p,choice);
    for(const id of f.party)if(id!==k&&f.effects[id]?.sleepUntil>s.clock&&turns.partyFeet(s,k,id)===5)
      offer('wake',id,'Wake '+s.sheets[id].name);
    offer('dodge',k,'Dodge');
    if(e.grab)offer('break',k,'Escape the hold');
    for(const target of f.party)if(!s.sheets[target].hp&&s.members[target].status==='alive'&&f.effects[target].pass<3)
      offer('first-aid',target,'Stabilize '+s.sheets[target].name);
    if(s.owners.healing===k&&s.counts.healing)offer('potion',k,'Drink a healing potion');
  }
  exchange?.personal?.offer(s,choice);
  fieldCasting.offer(s,p,choice,!!explosive(s));
  if(!f.bonus&&a.wind)offer('wind',k,'Second Wind');
  if(f.used&&a.surge>0)offer('surge',k,'Take another action');
  if(!f.party.some(id=>f.effects[id].grab||!s.sheets[id].hp&&s.members[id].status==='alive')&&f.returnable&&!f.profiles)
    offer('withdraw',k,'Withdraw');
  offer('end',k,'End turn');
  const weapon=sacredWeapon(s);
  if(weapon)choice(sacred,k,'Sacred Weapon · '+weapon.name+' · +'+Math.max(1,C.profile(a).mods.cha)+
    ' to hit for up to 10 rounds · Action · 1 Channel Divinity',{weapon:weapon.id});
  for(const {key,healing} of preservePlans(s)){
    const amounts=healing.map(({id,n})=>(id===k?'Self':s.sheets[id].name)+' +'+n+' HP');
    choice(preserve,key,'Preserve Life · '+amounts.join(', ')+' · Action · 1 Channel Divinity',{healing});
  }
  for(const {key,points} of handsPlans(s))
    choice(layHands,key,'Lay on Hands · '+(key===k?'Yourself':s.sheets[key].name)+' · '+points+
      ' HP · Action · '+points+' of '+a.resources[layHands]+' points',{points});
}
function strike(s,bonus,ac,good,bad,threshold=20,owner,detail){
  let n=E.die(s);
  if(detail)detail.faces=[n];
  if(!!good!==!!bad){
    const other=E.die(s);
    if(detail){detail.faces.push(other);detail.mode=good?'Advantage':'Disadvantage'}
    n=good?Math.max(n,other):Math.min(n,other);
  }
  n=mysticLuck(owner,n);
  if(detail)detail.nat=n;
  return {hit:n>=threshold||n!==1&&n+bonus>=ac,crit:n>=threshold,total:n+bonus};
}
function endSanctuary(s,k,rows){
  const ward=powers.buff(s,k,'sanctuary');
  if(!ward)return;
  s.buffs=s.buffs.filter(v=>v!==ward);
  if(!s.buffs.length)delete s.buffs;
  E.effect(rows,'sanctuary.end',k,[k],'Sanctuary ends.');
}
// PHB 2014 p. 273. The room encounter has no verified second melee
// destination. A failed save loses this attack, not the whole turn.
function permitsAttack(s,k,p,rows){
  const ward=powers.buff(s,k,'sanctuary');
  if(!ward)return true;
  const a=T.actors.includes(ward.caster)&&s.sheets[ward.caster];
  check(a?.creator===2&&a.prepared.includes('sanctuary')&&Number.isInteger(p.wisSave));
  const dc=C.profile(a).dc;
  check(Number.isInteger(dc)&&dc>0);
  const roll=E.die(s),success=roll+p.wisSave>=dc;
  E.effect(rows,'sanctuary.save.'+s.dice,k,[k],success?
    'Sanctuary · The attack proceeds.':'Sanctuary prevents the attack.',{roll,dc,success});
  feedback.grouped(rows,[k],{kind:'Save',source:a.name,target:p.label,spell:'sanctuary',
    stat:'wis',dc,nat:roll,total:roll+p.wisSave,success});
  return success;
}
// Tempest's reaction is offered only after a hit and its consequences.
// A measured original opponent edge is required even during a multiattack.
const wrath='wrath-of-the-storm',destructive='destructive-wrath';
function canRetaliate(s,f,p,k,i){
  const a=s.sheets[k],e=f.effects[k],m=s.members[k];
  return a.cls==='cleric'&&a.creator===2&&a.hp>0&&m.status==='alive'&&!m.emerged&&!m.fallen&&
    !e.frozen&&!e.surprised&&!e.reacted&&!e.shield&&a.resources[wrath]>0&&
    f.hp[i]>0&&Number.isInteger(p.dex)&&C.profile(a).features.includes(wrath)&&
    turns.sees(s,k,i)&&adjacent(s,f,k,i);
}
function wrathOptions(s,p,choice){
  const f=s.fight,{k,i,after,n,attacks,hits}=f.reaction,a=s.sheets[k];
  check(after&&hits>0&&n>0&&n<=attacks&&k===s.actor&&f.party.includes(k)&&
    turns.hostile(f)&&!f.board&&canRetaliate(s,f,p,k,i));
  const u=C.profile(a),cost=' · Reaction · 1 use · DEX DC '+u.dc+' for half';
  for(const type of ['lightning','thunder']){
    choice(wrath,k,'Wrath of the Storm · 2d8 '+type+cost+warning(s,k),{type});
    if(u.features.includes(destructive)&&a.resources['channel-divinity']>0)
      choice(destructive,k,'Wrath of the Storm · 16 '+type+cost+' · Destructive Wrath · 1 Channel Divinity'+warning(s,k),{type});
  }
  choice('decline',k,'Decline reaction');
}
function retaliate(s,f,p,cmd,rows){
  check(s.fight===f&&!s.pending);
  let legal=false;
  wrathOptions(s,p,(action,key,label,params)=>{if(same(cmd,{action,key,...params}))legal=true});
  check(legal);
  if(cmd.action==='decline')return;
  const {k,i}=f.reaction,a=s.sheets[k],type=cmd.type,max=cmd.action===destructive;
  f.effects[k].reacted=true;
  a.resources[wrath]--;
  if(max)a.resources['channel-divinity']--;
  endSanctuary(s,k,rows);
  const face=E.die(s),dc=C.profile(a).dc,saved=face+p.dex>=dc,dice=[];
  let amount=max?16:total(s,2,8,0,false,null,dice);
  if(saved)amount=Math.floor(amount/2);
  const raw=amount;
  if(p.immune.includes(type))amount=0;
  else if(p.resist.includes(type))amount=Math.floor(amount/2);
  f.hp[i]=Math.max(0,f.hp[i]-require('./mystic10/powers-rules.cjs').absorbFoe(f,i,amount));
  E.effect(rows,wrath,k,f.party,'Wrath of the Storm deals '+amount+' '+type+' damage.',{amount,type,target:i});
  feedback.grouped(rows,f.party,{kind:'Save',source:a.name,target:foeName(f,p,i),name:'Wrath of the Storm',dc,
    stat:'dex',nat:face,total:face+p.dex,success:saved,type,dice,amount,raw,net:amount,half:saved,
    immune:p.immune.includes(type),resist:p.resist.includes(type)});
  if(!f.hp[i])fallenFoe(s,f,i,k,rows);
}
function ammunition(s){
  return s.campaign?require('./shared-world/index.cjs').catalog().adventure.source:null;
}
function explosive(s){
  const entry=ammunition(s)?.pack.components.powder;
  return entry&&!s.journey.flags[entry.spent]&&s.members[s.actor].place===s.campaign+'-'+entry.area;
}
function opponent(s,f,p,rows){
  const intercept=f.turns?.intercept;
  if(!intercept&&f.id==='mound'&&s.resolution==='refusal'&&!s.world.firstTurn){
    s.world.firstTurn=true;
    E.effect(rows,'change','local',f.party,'The voices change their chant.',undefined,true);
  }
  const prev=f.reaction;
  delete f.reaction;
  for(const [i,hp] of f.hp.entries()){
    // A lethal retaliation still owes the preceding hit its receipt.
    if((!hp&&!((prev?.wrath||prev?.spell===rebuke)&&i===prev.i))||prev&&i<prev.i)continue;
    if(intercept&&intercept.i!==i)continue;
    p=U.profile(f,p,i);
    const resume=prev&&i===prev.i;
    if(f.sleep?.[i]>s.clock)continue;
    if(p.jewels&&!resume&&!intercept){
      if(!f.party.some(k=>s.sheets[k].hp&&turns.feet(s,k,i)>0&&turns.feet(s,k,i)<=60))
        turns.enemy(s,f,p,i,rows);
      fields.jewel(s,f,p,i,rows,{profile:p,hurt,strike,total});
      continue;
    }
    const gun=s.journey?.gear?.[f.slot]?.[i];
    if(!resume&&!intercept&&gun&&!explosive(s)){
      f.shots??={};delete f.shots[i];
      if(!gun.loaded&&gun.ammo>0){
        gun.ammo--;gun.loaded=true;
        E.effect(rows,'foe.reload.'+i,turns.foeId(i),f.party,foeName(f,p,i)+' reloads.');
        continue;
      }
      if(gun.loaded)f.shots[i]=ammunition(s).weapons[gun.weapon];
    }
    const k=!f.field?f.party.find(id=>s.sheets[id].hp>0&&s.members[id].status==='alive'):
      resume?prev.protect??prev.k:intercept?intercept.k:turns.enemy(s,f,p,i,rows);
    if(!k){if(!f.field)break;continue}
    const shot=!intercept&&f.shots?.[i];
    const range=shot&&turns.feet(s,k,i),long=shot&&range>shot.close;
    if(shot){
      gun.loaded=false;
      p={...p,damage:[...(long?shot.long:shot.dice),p.dex],type:'piercing'};
    }
    const a=s.sheets[k],m=s.members[k],e=f.effects[k];
    let attacks=intercept?1:p.multi,hits=0,loss=0,cold=0;
    if(!resume&&!intercept&&f.prone?.[i]&&!f.grips?.[i]&&mobile(p))clearMark(f,'prone',i);
    if(resume)({attacks,hits,loss,cold=0}=prev);
    if(!resume&&!intercept&&p.special==='engulf'&&e.grab&&!constitutionSave(s,k,14,rows,'Engulf').success)
      loss+=hurt(s,k,total(s,2,8,4),p.type,rows);
    for(let n=resume?prev.n:0;n<attacks&&a.hp&&f.hp[i];n++){
      const resumed=resume&&!prev.after&&n===prev.n;
      if(!resumed&&!permitsAttack(s,k,p,rows))continue;
      if(!resumed&&images.divert(s,p,i,k,rows,strike))continue;
      // Sanctuary is already settled. Protection precedes the roll, then
      // the target may still spend their own Shield or Dodge reaction.
      const owner=!resumed&&protector(s,f,k,i);
      const oracle=!resumed&&!owner&&!e.dodge&&psionics?.future(C,E,s,k);
      if(oracle){
        f.reaction={k:oracle,protect:k,future:true,i,n,attacks,hits,loss,cold};
        s.actor=oracle;
        return true;
      }
      if(owner){
        f.reaction={k:owner,protect:k,i,n,attacks,hits,loss,cold};
        s.actor=owner;
        return true;
      }
      // A declined allied Protection can still lead to a personal Flare.
      // Neither pre-roll choice repeats Sanctuary or commits a die.
      if((!resumed||prev.protect&&!prev.guarded)&&flareReady(s,f,p,k,i)){
        f.reaction={k,flare:true,i,n,attacks,hits,loss,cold};
        s.actor=k;
        return true;
      }
      const ac=powers.armor(s,k,C.profile(a))+(e.borrowed?2:0);
      const rolled=resumed&&!prev.protect&&!prev.flare;
      const detail={kind:'Attack',source:foeName(f,p,i),target:a.name,dice:[]};
      const foe=turns.foeId(i),marks=f.marks?.[foe];
      const roll=rolled?prev.roll:strike(s,p.attack+fieldCasting.bless(s,foe),ac,e.reckless||e.frozen||e.grab||e.solarBlind>f.round||E.affected(s,k,'blinded')||E.affected(s,k,'magnetized'),
        marks?.mocked||marks?.frostbitten||marks?.poisoned||fieldCasting.at(s,k,'blur')||long||f.turns?.intercept&&e.rageUntil&&stance.eagle(participant(s,k))||shot&&range<=5||f.solarBlind?.[i]>f.round||e.twist||guardedSpirit(s,f,k,i)||e.dodge&&!e.frozen||resumed&&prev.guarded||f.prone?.[i]||f.goaded?.[i]&&f.goaded[i].caster!==k,
        20,null,detail);
      if(!rolled&&marks){delete marks.mocked;delete marks.frostbitten}
      const {hit,crit}=roll;
      detail.total=roll.total;detail.crit=crit;detail.nat??=roll.total-p.attack;
      if(!hit||e.shield&&!crit&&roll.total<ac+5){
        feedback.grouped(rows,f.party,{...detail,success:false});
        continue;
      }
      const canDodge=mastermind(a)&&rogue.canDodge(reactionUnit(a,e),turns.sees(s,k,i),hit);
      const lower=!rolled&&response(s,f,p,k,i,barbs);
      if(!rolled&&!e.shield&&!e.frozen&&!e.surprised&&!e.reacted&&(lower||shieldReady(s,a)||canDodge)){
        f.reaction={i,k,n,roll,attacks,hits,loss,...(cold?{cold}:{}),...(lower?{spell:barbs}:{})};
        s.actor=k;
        return true;
      }
      hits++;
      if(pack(a)&&a.subclass==='blackjack'&&a.cards.box==='intact'){
        const result=D.step(a.cards,X.profile(C.profile(a)),{kind:'hit',source:'foe-'+i,turn:e.start+'-'+f.round});
        a.cards=result.state;
        if(result.effect.points)E.effect(rows,'blackjack.'+i,k,[k],
          'Hit Me · '+result.effect.points+(result.effect.points>21?' · Bust':result.effect.points===21?' · Blackjack':''));
      }
      let [count,die,mod]=p.damage;
      if(!intercept&&p.special==='follow'){
        attacks=2;
        if(n)count=1;
      }
      if(p.special==='swarm'&&hp<=p.hp/2)count/=2;
      const doubled=crit||e.frozen>0;
      // Only the confirmed melee hit triggers retaliation, including the
      // hit that uses up the last temporary point. Secondary damage and
      // environmental saves never pass through this branch.
      const ward=powers.buff(s,k,'armor-of-agathys');
      if(!shot&&ward?.hp&&!p.immune.includes('cold')){
        check(Number.isInteger(ward.slot)&&ward.slot>0);
        const damage=Math.floor(5*ward.slot/(p.resist.includes('cold')?2:1));
        f.hp[i]=Math.max(0,f.hp[i]-require('./mystic10/powers-rules.cjs').absorbFoe(f,i,damage));
        cold+=damage;
        if(damage)endSanctuary(s,k,rows);
      }
      let raw=total(s,count*(doubled?2:1),die,mod,false,null,detail.dice);
      const extra=p.special==='adhere'&&e.grab?[[total(s,doubled?2:1,8,0,false,null,detail.dice),'acid']]:[];
      const rolledDamage=raw+(extra[0]?.[0]||0);
      if(resumed&&prev.dodge){
        const unit=reactionUnit(a,e);
        const reduced=rogue.dodge(unit,raw+(extra[0]?.[0]||0),turns.sees(s,k,i),hit,true);
        e.reacted=true;
        raw=Math.floor(raw/2);
        if(extra.length)extra[0][0]=reduced-raw;
      }
      const before=s.aid?aid.read(s,k).hp:a.hp;
      const impact={};
      const amount=hurt(s,k,raw,p.type,rows,extra,impact);
      feedback.grouped(rows,f.party,{...detail,success:true,raw:rolledDamage,type:extra.length?'':p.type,
        net:impact.damage,amount,temp:impact.damage-amount,resist:impact.damage<raw+(extra[0]?.[0]||0),
        note:resumed&&prev.dodge?'Uncanny Dodge':undefined});
      loss+=amount;
      if(p.special==='adhere'){e.grab=true;if(f.field)e.grabber=i}
      if(!f.hp[i])fallenFoe(s,f,i,k,rows);
      if(m.status==='lost')break;
      if(p.special==='drain'&&!constitutionSave(s,k,10,rows,'Drain').success){
        m.drain+=amount;
        if(s.aid){
          const health=aid.read(s,k);
          aid.write(s,k,health.hp);
          if(!health.maxHp)m.status='lost';
        }else if(m.drain>=C.profile(a).maxHp)m.status='lost';
      }
      if(p.special==='strength'){
        m.strain+=E.die(s,4);
        if(m.strain>=a.scores.str){if(s.aid)aid.write(s,k,0);else a.hp=0;m.status='lost'}
      }
      if((p.special==='stench'||p.special==='paralysis'&&a.origin!=='Elf')&&
          !constitutionSave(s,k,10,rows,'Paralysis').success)e.frozen=10;
      if(m.status==='lost'||!a.hp)delete e.sacred;
      if(e.frozen||m.status==='lost'){delete m.psychicFocus;interrupt(s,k,rows,0)}
      if(p.special==='engulf'&&hits===2){e.grab=true;if(f.field)e.grabber=i}
      if(impact.damage>0&&response(s,f,p,k,i,rebuke)){
        f.reaction={i,k,n:n+1,attacks,hits,loss,cold,after:true,spell:rebuke,damage:impact.damage};
        s.actor=k;
        return true;
      }
      if(canRetaliate(s,f,p,k,i)){
        f.reaction={i,k,n:n+1,attacks,hits,loss,cold,after:true,wrath:true};
        s.actor=k;
        return true;
      }
      // This reaction follows damage. Resume on the next attack, never
      // reroll or reapply the one which made the Pugilist eligible.
      if(pug(a)&&m.status==='alive'&&brawler.bloodied(pugUnit(s,k),before)){
        f.reaction={i,k,n:n+1,attacks,hits,loss,cold,after:true,before};
        s.actor=k;
        return true;
      }
    }
    E.effect(rows,(intercept?'foe.opportunity.':'foe.')+f.round+'.'+i,k,f.party,(f.field?foeName(f,p,i):p.label)+' · '+a.name+' loses '+loss+' HP.'+
      (cold?' Armor of Agathys deals '+cold+' cold damage.':''),{hits,loss,...(cold?{cold}:{})});
    if(!cold&&p.special!=='engulf')feedback.skip(rows.at(-1));
  }
}
function next(s,f,rows){
  const id=f.order[f.index],e=f.effects[id];
  for(const [i,mark] of Object.entries(f.disruptions||{}))
    if(mark.owner===id&&f.round>=mark.until)delete f.disruptions[i];
  if(e&&(e.engaged||e.rageUntil)){
    const u=participant(s,id);
    stance.stanceEnd(u,line=>E.effect(rows,'battle.class',id,f.party,line));
    retain(u,e);
  }
  if(e&&pug(s.sheets[id])){
    delete e.attacked;delete e.jab;delete e.extra;delete e.haymaker;
  }
  if(e){delete e.borrowed;delete e.extraTime;delete e.sneakUsed;delete e.colossusUsed}
  omens.end(e);
  if(e){delete e.fists;delete e.brute;delete e.roomAttack;delete e.loadoutUsed;delete e.offhandFor}
  for(const [i,mark] of Object.entries(f.goaded||{}))
    if(mark.caster===id&&f.round>=mark.until)clearMark(f,'goaded',i);
  f.used=false;f.bonus=false;delete f.inertChecked;
  delete f.actionSpell;delete f.bonusSpell;
  if(++f.index===f.order.length){f.index=0;f.round++}
  if(f.field)turns.reset(f);
  exchange?.expire(f);
  fieldCasting.expire(f);
}
function attack(s,f,p,cmd,rows,poker=null,spell=null,fist=null,resume=null,main=false){
  const k=s.actor,a=s.sheets[k],m=s.members[k],base=C.profile(a);
  const slayer=omens.value(s,k,'slayer'),u=slayer?{...base,crit:base.crit+slayer}:base;
  const {key:i}=cmd,e=f.effects[k];
  p=U.profile(f,p,i);
  const stored=cmd.action==='activate-kitty'?activate(s,cmd):null;
  const reroll=cmd.action==='great-weapon-fighting';
  const off=offhand(cmd.action),special=maneuvers.has(cmd.action);
  const q=stored?kittySpells[stored.spell]:reroll||special||off?'strike':cmd.action;
  const ordinary=q==='strike'||q==='unarmed';
  const detail={kind:'Attack',source:a.name,target:foeName(f,p,i),profile:u,
    spell:ordinary?undefined:q==='missile'?'magic-missile':q,dice:[]};
  const rollDamage=(n,d,mod=0,reroll=false,owner)=>total(s,n,d,mod,reroll,owner,detail.dice);
  const paid=poker||stored||(pack(a)&&!ordinary?pay(s,k,cmd):null);
  if(paid){delete e.cardMenu;delete e.card;delete e.rank}
  if(!resume)endSanctuary(s,k,rows);
  let amount=0,type='physical',hit=true,radiant=0,flame=null;
  if((q==='fire-bolt'||spell?.type==='fire')&&explosive(s))f.ignition=true;
  if(q==='missile'){
    detail.kind='Effect';
    type='force';
    if(spell?.darts)amount=rollDamage(spell.darts,4,spell.darts);
    else if(paid)amount=(paid.maximizeNonAttack?5:rollDamage(1,4,1))*(2+paid.slot);
    else{
      const slot=cmd.slot??1,darts=slot+2;
      check(a.slots[slot-1]>0);
      a.slots[slot-1]--;amount=rollDamage(darts,4,darts);
    }
  }else if(q==='sacred-flame'||spell?.save==='dex'||spell?.save==='wis'){
    const modifier=spell?.save==='wis'?p.wisSave:p.dex;
    detail.kind='Save';detail.stat=spell?.save||'dex';detail.dc=spell?.dc??u.dc;
    detail.nat=E.die(s);detail.total=detail.nat+modifier+(f.field&&spell?.save==='dex'?turns.cover(s,k,i):0);
    type=spell?.type??'radiant';hit=detail.total<detail.dc;
    if(hit)amount=spell?rollDamage(spell.count,spell.sides):rollDamage(1,8);
  }else{
    p=defense(s,f,p,k,i);
    const original=swingWeapon(u,cmd.action);
    if(!resume&&main&&!off&&q==='strike'&&a.loadout?.secondWeapon&&original.light)
      e.offhandFor=a.loadout.secondWeapon;
    const trained=!fist&&ordinary&&!f.board&&resonance?.weapon(a,u,original,m);
    if(trained)e.fists=true;
    const weapon=fist||trained||original;
    if(ordinary)Object.assign(detail,{name:weapon.name||'Unarmed strike',ability:weapon.ability,
      proficient:weapon.proficient,type:weapon.damageType});
    if(spell?.psionic)Object.assign(detail,{ability:'int',proficient:true});
    if(fist)type=fist.type;
    if(!resume&&ordinary&&fieldCasting.engaged(s,k)){
      const unit=participant(s,k);stance.engagement(unit,()=>{});retain(unit,e);
    }
    if(!resume&&ordinary&&weapon.ammo)L.debit(s,k,weapon.ammo);
    const held=e.grab&&p.special==='engulf';
    const ranged=spell?spell.ranged:!ordinary||weapon.kind==='ranged';
    const penalty=ordinary&&!fist&&!trained&&weapon.ability==='str'?u.mods.str-Math.floor((a.scores.str-m.strain-10)/2):0;
    const help=f.help?.[i]===k;
    if(!resume&&help)delete f.help[i];
    const fast=pug(a)&&brawler.initiative({profile:u})&&f.round===1&&f.index<f.order.indexOf('enemies');
    const tired=(fist||spell?.psionic||pug(a)||pack(a)||mastermind(a))&&Math.max(m.exhaustion,a.pugilist?.exhaustion||0)>=3;
    const bonus=ordinary?weapon.bonus-penalty+omens.value(s,k,'warrior')+(off?0:sacredBonus(e,u,weapon)):
      spell?.psionic?u.mystic.attack:stored?.attack??casting.attackMod({profile:u},q);
    let roll,rolled=false;
    if(resume){
      detail.nat=resume.n;
      const score=resume.total+(resume.yes&&resume.kind===guided?10:0);
      const crit=resume.n>=u.crit;
      roll={crit,hit:crit||resume.n!==1&&score>=p.ac,total:score};
      if(resume.yes&&resume.kind===smite){
        radiant=total(s,crit?4:2,8);
        if(p.immune.includes('radiant'))radiant=0;
        else if(p.resist.includes('radiant'))radiant=Math.floor(radiant/2);
        if(p.special==='strength')radiant*=2;
      }
    }else if(pack(a)&&e.twenty&&a.cards.blackjack){
      const result=D.step(a.cards,X.profile(u),{kind:'blackjack'});
      a.cards=result.state;delete e.twenty;
      roll={hit:true,crit:true,total:result.effect.nat+result.effect.bonus+bonus};
      detail.nat=result.effect.nat;detail.blackjack=true;
    }else{
      const prone=f.prone?.[i]&&tripBand(s,f,k,i);
      const distracted=f.distracted?.[i]&&f.distracted[i]!==k;
      if(distracted)clearMark(f,'distracted',i);
      const foe=turns.foeId(i),marks=f.marks?.[foe];
      let advantage=exchange?.consume(f,i)||marks?.guided||fieldCasting.at(s,foe,'faerie-fire')&&turns.sees(s,k,i)||ordinary&&stance.reckless(e,weapon)||f.solarBlind?.[i]>f.round||f.mote?.[i]||help||fast||e.vow?.target===i||distracted||prone==='near';
      if(f.mote?.[i])delete f.mote[i];
      if(m.barbsUntil>s.clock){
        advantage=true;delete m.barbsUntil;
        E.effect(rows,'battle.advantage',k,[k],'Silvery Barbs · Attack roll.');
      }
      // A redundant advantage leaves the reservation armed. A hostile
      // save or automatic effect never enters this attack-roll branch.
      if(!advantage&&e.tidesPlan==='attack'){
        check(a.resources['tides-of-chaos']===1);
        a.resources['tides-of-chaos']=0;
        delete e.tidesPlan;
        advantage=true;
      }
      rolled=true;
      if(marks)delete marks.guided;
      const blessing=fieldCasting.bless(s,k);
      if(blessing)detail.blessing=blessing;
      roll=strike(s,bonus+blessing,p.ac,advantage,e.solarBlind>f.round||e.poisoned||E.affected(s,k,'poisoned')||E.affected(s,k,'blinded')||held||!turns.sees(s,k,i)||ranged&&(!f.field||turns.disadvantaged(s,k,i,ordinary?weapon:null))||tired||e.haymaker||prone==='far',
        ordinary&&!fist?u.crit:20,a,detail);
    }
    if(!resume&&ordinary&&!fist){
      const n=roll.total-bonus-(detail.blessing||0);
      const die=cmd.action===precision?E.die(s,8):0;
      if(die){
        roll.total+=die;
        roll.hit=roll.crit||n!==1&&roll.total>=p.ac;
      }
      const use=main&&rolled&&!trained&&a.creator===2&&n>1&&n<u.crit&&mayUseInspiration(s,k);
      const kind=use?song:strikeChoice(a,u,weapon,n,roll.total,p);
      if(kind){
        f.strikeChoice={k,i,action:cmd.action,weapon:weapon.id,kind,n,total:roll.total,...(cmd.rider?{rider:cmd.rider,dice:cmd.dice}:{}),...(detail.blessing?{blessing:detail.blessing}:{}),...(die?{precision:die}:{})};
        return;
      }
    }
    hit=roll.hit;
    detail.crit=roll.crit;detail.total=roll.total;
    if(hit){
      const double=roll.crit?2:1;
      if(ordinary&&pug(a)){
        const unit={...pugUnit(s,k),pugHaymaker:!!e.haymaker};
        amount=weapon.damage-penalty;
        for(let n=0;n<weapon.dice*double;n++)amount+=brawler.damageDie({room:s},unit,weapon,weapon.die);
        amount=Math.max(0,amount);
      }else if(ordinary){
        const extra=e.brute&&weapon.kind==='melee'?e.brute:0;
        if(extra)delete e.brute;
        const benefit=!f.board&&(q==='unarmed'||weapon.id==='unarmed')&&resonance?.consume(s,k,aid,u);
        if(benefit){
          const {stacks,healed}=benefit;
          E.effect(rows,'mystic.resonance',k,[k],'Psionic Resonance · +'+stacks+' damage · '+healed+' HP restored.',benefit);
        }
        const maneuver=maneuverDamage(s,f,i,p,cmd.action,roll.crit,u);
        const mod=off?(weapon.dueling?2:0)+(u.style==='two-weapon-fighting'?0:Math.max(0,u.mods[weapon.ability]-penalty)):0;
        amount=rollDamage(weapon.dice*double,weapon.die,weapon.damage-penalty-mod+maneuver+stance.rageBonus({...e,profile:u},weapon)+
          (benefit?.stacks??0)+(extra?rollDamage(extra*double,6):0),reroll,a);
      }
      else if(spell){
        type=spell.type;
        amount=rollDamage(double*spell.count,spell.sides);
      }
      else{
        type=q==='fire-bolt'?'fire':q==='ray-of-frost'?'cold':'force';
        const level=paid?.cantripLevel||1;
        const dice=1+Number(level>=5)+Number(level>=11)+Number(level>=17);
        const sides=type==='cold'?8:10;
        amount=paid?.maximizeNonAttack?double*dice*sides:rollDamage(double*dice,sides);
      }
      if(ordinary&&!fist&&q!=='unarmed'&&weapon.id&&weapon.id!=='unarmed'&&m.fate?.until?.flame>s.clock){
        const dice=Array.from({length:double},()=>E.die(s,8));
        let fire=dice.reduce((sum,n)=>sum+mysticLuck(a,n),0);
        if(p.immune.includes('fire'))fire=0;
        else if(p.resist.includes('fire'))fire=Math.floor(fire/2);
        else if(p.vulnerable?.includes('fire'))fire*=2;
        flame={dice,fire};
      }
    }
  }
  const selected=resume??cmd;
  if(hit&&selected.rider){
    check(f.field&&ordinary&&['sneak-attack','colossus-slayer'].includes(selected.rider));
    const bonus=stance.riderDamage(e,selected.rider,selected.dice,detail.crit,d=>rollDamage(1,d));
    amount+=bonus;
    E.effect(rows,'battle.'+selected.rider,k,f.party,(selected.rider==='sneak-attack'?'Sneak Attack':'Colossus Slayer')+' +'+bonus+'.');
  }
  const physical=fist&&type==='bludgeoning';
  detail.raw=amount;
  detail.immune=hit&&(p.immune.includes(type)||physical&&p.immune.includes('physical'));
  detail.resist=hit&&(p.resist.includes(type)||physical&&p.resist.includes('physical'));
  if(p.immune.includes(type)||physical&&p.immune.includes('physical'))amount=0;
  else if(p.resist.includes(type)||physical&&p.resist.includes('physical'))amount=Math.floor(amount/2);
  if((fist||spell?.psionic)&&p.vulnerable?.includes(type))amount*=2;
  else if(type==='radiant'&&p.special==='strength')amount*=2;
  detail.net=amount;
  if(resume?.yes&&resume.kind===smite){
    E.effect(rows,'divine-smite',k,f.party,'Divine Smite adds '+radiant+' radiant damage.');
    amount=Math.max(0,amount)+radiant;
  }
  if(flame)amount+=flame.fire;
  if(hit&&detail.kind==="Attack"){
    amount+=fieldCasting.marked(s,k,i,detail.crit,ordinary);
    if(ordinary&&fieldCasting.at(s,k,'divine-favor'))amount+=E.die(s,4)+(detail.crit?E.die(s,4):0);
  }
  f.hp[i]=Math.max(0,f.hp[i]-require('./mystic10/powers-rules.cjs').absorbFoe(f,i,amount));
  // The effects ledger requires a distinct cause per target in this
  // decision, even if a pair of strikes selects the same opponent.
  const index=rows.filter(r=>r.target===k&&/^attack(?:\.|$)/.test(r.cause)).length;
  E.effect(rows,index?'attack.'+(index+1):'attack',k,f.party,
    hit?p.label+' loses '+amount+' HP.'+(flame?' The Flame · '+flame.fire+' fire included.':''):spell?.save?'The target makes its '+spell.save.toUpperCase()+' save.':'The attack misses.',{amount,type,target:i,...(flame?{flame}:{})});
  feedback.grouped(rows,f.party,{...detail,success:detail.kind==='Save'?!hit:hit,amount,
    additional:amount-detail.net,type:radiant||flame?.fire?'':detail.type||type});
  if(f.field&&hit&&amount&&q==='ray-of-frost')(f.turns.slow??={})[i]=true;
  if(hit&&amount)fallenFoe(s,f,i,k,rows);
}
function advance(s,f,p,cmd,rows,startTurn,incapacitated=false){
  const prior=f.round;
  if(incapacitated){
    check(f.field?.unified&&!cmd&&!f.reaction&&!s.sheets[f.order[f.index]].hp);
    next(s,f,rows);
  }
  p=U.profile(f,p,f.reaction?.i??f.strikeChoice?.i??cmd?.key);
  if(f.field&&cmd&&!f.volley){
    check(f===s.fight);
    let offered=false;
    options(s,p,(op,key)=>{if(op==='battle'&&same(key,cmd))offered=true});
    check(offered);
  }
  if(cmd?.action==='field-cast'){
    if(['fireball','scorching-ray','burning-hands'].includes(cmd.spell)&&explosive(s))f.ignition=true;
    fieldCasting.cast(s,p,cmd,rows,{hurt,fallenFoe,endSanctuary});
    return f.hp.every(h=>!h)?'victory':null;
  }
  if(fieldChoice(s,f,p,cmd,rows))return f.hp.every(h=>!h)?'victory':null;
  if(cmd?.action==='end-focus'){
    check(s.fight===f&&same(cmd,carriedAid(s)));
    // Card submenus can temporarily replace the normal action list.
    let offered=false;
    options(s,p,(op,key)=>{if(op==='battle'&&same(key,cmd))offered=true});
    check(offered);
    focus.endFocus(s,s.actor);
    return null;
  }
  if(f.volley||cmd?.action==='aim-release'){
    check(f===s.fight&&cmd?.action==='aim-release'&&!f.board&&!f.strikeChoice);
    const raw=[];
    options(s,p,(op,key,label,verb)=>raw.push({op,key,label,verb}));
    Volley.cast(s,cmd,raw,(i,packet)=>attack(s,f,p,{action:cmd.spell,key:i,slot:cmd.slot},rows,null,packet));
    return f.hp.every(h=>!h)?'victory':null;
  }
  if(f.strikeChoice)return decideStrike(s,f,p,cmd,rows);
  check(![guided,smite,pass,song].includes(cmd?.action));
  if(typeof cmd?.action==='string'&&(equipment(cmd.action)||offhand(cmd.action)||maneuvers.has(cmd.action)))
    return technique(s,f,p,cmd,rows);
  if(bonusPowers.has(cmd?.action))return useBonus(s,f,p,cmd);
  if(cmd?.action==='future-sight')check(f.reaction?.future);
  if(cmd?.action==='protection')check(f.reaction?.protect);
  if(cmd?.action===flare)check(f.reaction?.flare);
  if(martial.has(cmd?.action)){
    check(s.fight===f);
    let legal=false;
    martialOptions(s,p,(action,key)=>{if(same(cmd,{action,key}))legal=true});
    check(legal);
    const k=s.actor,a=s.sheets[k],e=f.effects[k];
    if(cmd.action==='great-weapon-fighting'){
      f.used=true;
      attack(s,f,p,cmd,rows,null,null,null,null,true);
    }else{
      f.bonus=true;
      if(cmd.action==='patient-defense'){
        a.resources.ki--;e.dodge=true;
      }else{
        const war=cmd.action==='war-priest',twice=cmd.action==='flurry-of-blows';
        if(war)a.resources['war-priest']--;
        if(twice)a.resources.ki--;
        const strike={action:war?'strike':'unarmed',key:cmd.key};
        attack(s,f,p,strike,rows);
        if(twice&&f.hp[cmd.key]>0)attack(s,f,p,strike,rows);
      }
    }
    return f.hp.every(h=>!h)?'victory':null;
  }
  if(psionics&&cmd?.action==='mystic')return psionics.advance(psiApi,s,f,p,cmd,rows);
  if(exchange?.personal&&cmd?.action===exchange.personal.action){
    check(s.fight===f&&!s.pending);
    exchange.personal.cast(s,cmd,rows);
    return null;
  }
  if(cmd&&f.bonusSpell&&!f.reaction)
    check(cmd.action!==restoration.id&&cmd.action!==exchange?.id&&cmd.action!=='missile'&&
      !(roomAttacks.handles(cmd.action)&&cmd.slot));
  if(cmd?.action===sacred){
    const k=s.actor,w=sacredWeapon(s);
    check(f===s.fight&&w&&same(cmd,{action:sacred,key:k,weapon:w.id}));
    s.sheets[k].resources[channel]--;
    f.used=true;
    f.effects[k].sacred={weapon:w.id,until:f.round+10};
    E.effect(rows,'battle.sacred-weapon',k,[k],'Sacred Weapon empowers '+w.name+'.');
    return null;
  }
  if(cmd?.action===preserve){
    check(s.fight===f&&preservePlans(s).some(plan=>same(plan,cmd)));
    const k=s.actor;
    s.sheets[k].resources[channel]--;
    f.used=true;
    for(const {id:t,n} of cmd.healing){
      check(aid.heal(s,t,n)===n);
      E.effect(rows,'battle.'+preserve,t,k===t?[k]:[k,t],
        'Preserve Life restores '+n+' HP to '+s.sheets[t].name+'.',{actor:k,target:t,points:n});
    }
    return null;
  }
  if(cmd?.action===layHands){
    check(s.fight===f&&handsPlans(s).some(plan=>same(plan,cmd)));
    const k=s.actor,{key:t,points}=cmd;
    check(aid.heal(s,t,points)===points);
    s.sheets[k].resources[layHands]-=points;
    f.used=true;
    E.effect(rows,'battle.'+layHands,t,k===t?[k]:[k,t],
      'Lay on Hands restores '+points+' HP to '+s.sheets[t].name+'.',{actor:k,target:t,points});
    return null;
  }
  if(images.handles(cmd?.action)){
    check(s.fight===f&&!s.pending);
    images.cast(s,p,cmd,rows);
    if(cmd.action===images.id)f.actionSpell=true;
    return null;
  }
  if(cmd?.action===restoration.id){
    check(s.fight===f&&!s.pending);
    restoration.cast(s,cmd,zone,rows);
    if(exchange?.personal)f.actionSpell=true;
    return null;
  }
  if(exchange&&cmd?.action===exchange.id){
    check(s.fight===f&&!s.pending);
    exchange.cast(s,p,cmd,zone,roomAttacks.feet,rows);
    if(exchange?.personal)f.actionSpell=true;
    return f.hp.every(h=>!h)?'victory':null;
  }
  if(roomAttacks.handles(cmd?.action)){
    check(s.fight===f&&!s.pending);
    roomAttacks.cast(s,cmd,zone,spell=>attack(s,f,p,cmd,rows,null,spell),p);
    if(exchange?.personal&&cmd.slot)f.actionSpell=true;
    f.used=true;
    return f.hp.every(h=>!h)?'victory':null;
  }
  if(cmd?.action===wrath||cmd?.action===destructive)check(f.reaction?.wrath);
  // Preserve the legacy room command shape. Expanded choices include
  // card faces and payer IDs, re-resolved before we change a balance.
  if(cmd&&!f.field){
    const a=s.sheets[s.actor];
    if(pack(a)||pug(a)||mastermind(a)||/^(card-|poker-|pug-|master-|uncanny-|activate-kitty)/.test(cmd.action)||
       Object.hasOwn(cmd,'card')||Object.hasOwn(cmd,'slot')||cmd.action==='missile'||cmd.action==='shield'||
       localSpells.includes(cmd.action)){
      check(!f.board&&s.fight===f&&f.party.includes(s.actor)&&s.members[s.actor].status==='alive');
      let offered=false;
      options(s,p,(op,key)=>{if(same(key,cmd))offered=true});
      check(offered);
    }
  }
  if(f.reaction?.protect){
    check(s.fight===f&&!s.pending);
    let legal=false;
    protectOptions(s,(action,key)=>{if(same(cmd,{action,key}))legal=true});
    check(legal);
    if(cmd.action==='future-sight'){
      psionics.react(C,E,s,rows);f.reaction.guarded=true;
    }else if(cmd.action==='protection'){
      f.reaction.guarded=true;
      f.effects[s.actor].reacted=true;
    }
  }else if(f.reaction?.flare){
    check(s.fight===f&&!s.pending);
    let legal=false;
    flareOptions(s,p,(action,key)=>{if(same(cmd,{action,key}))legal=true});
    check(legal);
    if(cmd.action===flare){
      s.sheets[s.actor].resources[flare]--;
      f.effects[s.actor].reacted=true;
      f.reaction.guarded=true;
    }
  }else if(cmd?.action===barbs||cmd?.action===rebuke){
    check(f.reaction?.spell===cmd.action);
    respond(s,f,p,cmd,rows);
  }else if(f.reaction?.wrath){
    retaliate(s,f,p,cmd,rows);
  }else if(f.reaction){
    const {k}=f.reaction,a=s.sheets[k];
    check(k===s.actor&&cmd?.key===k&&['shield','decline','uncanny-dodge','pug-bloodied'].includes(cmd.action));
    if(f.reaction.spell===rebuke)check(cmd.action==='decline');
    if(cmd.action==='shield'){
      check(shieldReady(s,a));
      if(pack(a))pay(s,k,cmd);
      else a.slots[(cmd.slot??1)-1]--;
      f.effects[k].shield=true;
    }else if(cmd.action==='uncanny-dodge')f.reaction.dodge=true;
    else if(cmd.action==='pug-bloodied'){
      const unit=pugUnit(s,k);
      check(brawler.bloodied(unit,f.reaction.before,true));
      delete s.sheets[k].moxieDebt;
      if(unit.pugilist.tempHp&&s.buffs){
        s.buffs=s.buffs.filter(v=>v.target!==k||!v.hp);
        if(!s.buffs.length)delete s.buffs;
      }
      f.effects[k].reacted=true;
    }
  }else if(f.field&&['dash','disengage','light'].includes(cmd?.action)){
    turns.action(s,cmd,rows);
    return null;
  }else if(cmd&&(!f.field||cmd.action!=='move')){
    const k=s.actor,a=s.sheets[k],e=f.effects[k],m=s.members[k],u=C.profile(a);
    const heal=amount=>{if(s.aid)aid.heal(s,k,amount);else a.hp=Math.min(u.maxHp-m.drain,a.hp+amount)};
    check(f.order[f.index]===k&&a.hp>0);
    if(cmd.action.startsWith('card-')){cardAction(s,f,cmd,u);return null}
    if(cmd.action.startsWith('poker-'))return pokerAction(s,f,p,u,cmd,rows);
    if(pack(a)&&a.cards.latest.length)a.cards=D.step(a.cards,X.profile(u),{kind:'close'}).state;
    if(cmd.action==='withdraw')return 'withdrawal';
    if(cmd.action==='master-help'||cmd.action==='master-help-action'){
      (f.help??={})[cmd.key]=T.other(k);
      if(cmd.action==='master-help')f.bonus=true;else f.used=true;
      return null;
    }
    if(['pug-brace','pug-persona','pug-dig','pug-dread'].includes(cmd.action)){
      pugBenefit(s,k,cmd);return null;
    }
    if(cmd.action==='pug-jab'||cmd.action==='pug-one-two'){
      f.bonus=true;
      if(cmd.fund)a.resources[cmd.fund]--;
      attack(s,f,p,{action:'unarmed',key:cmd.key},rows);
      if(cmd.action==='pug-one-two'&&f.hp[cmd.second])attack(s,f,p,{action:'unarmed',key:cmd.second},rows);
      return f.hp.every(h=>!h)?'victory':null;
    }
    if(['tides-attack','tides-save','tides-hold'].includes(cmd.action)){
      const hold=cmd.action==='tides-hold';
      check(same(cmd,{action:cmd.action,key:k})&&a.resources['tides-of-chaos']===1&&hold===!!e.tidesPlan);
      if(hold)delete e.tidesPlan;
      else e.tidesPlan=cmd.action==='tides-attack'?'attack':'save';
      return null;
    }
    let finish=false;
    switch(cmd.action){
      case 'wake':delete f.effects[cmd.key].sleepUntil;break;
      case 'fireball':
        fields.fireball(s,cmd,rows,{profile:p,hurt,total,endSanctuary});
        if(explosive(s))f.ignition=true;
        if(!f.party.some(id=>s.sheets[id].hp))return 'defeat';
        break;
      case 'recover-key':s.journey.flags.key=true;delete s.journey.keyDrop;break;
      case 'drink-vial':require('./shared-world/components.cjs').use(s,ammunition(s),'drink',rows);break;
      case 'reload':{
        const stock=s.journey.stock[k];
        check(stock.ammo>0);stock.ammo--;stock[cmd.weapon].loading=true;break;
      }
      case 'shoot':{
        const i=cmd.key,data=ammunition(s),gun=data.weapons[cmd.weapon],d=turns.feet(s,k,i);
        const kit=s.journey.stock[k][cmd.weapon];
        check(kit.loaded&&d&&d<=gun.far);kit.loaded=false;
        const distant=d>gun.close,[n,sides]=distant?gun.long:gun.dice;
        const detail={kind:'Attack',source:a.name,target:foeName(f,p,i),dice:[],name:data.pack.components.plans.products[cmd.weapon]};
        const dex=u.mods.dex,bonus=dex+Math.ceil(a.level/4)+1;
        endSanctuary(s,k,rows);
        const roll=strike(s,bonus,p.ac+turns.cover(s,k,i),false,distant||turns.disadvantaged(s,k,i)||E.affected(s,k,'poisoned'),20,a,detail);
        const raw=roll.hit?total(s,n*(roll.crit?2:1),sides,dex,false,a,detail.dice):0;
        const amount=p.immune.includes('physical')?0:p.resist.includes('physical')?Math.floor(raw/2):raw;
        f.hp[i]=Math.max(0,f.hp[i]-amount);
        if(amount)fallenFoe(s,f,i,k,rows);
        E.effect(rows,'attack',k,f.party,roll.hit?p.label+' loses '+amount+' HP.':'The shot misses.',{amount,type:'piercing',target:i});
        feedback.grouped(rows,f.party,{...detail,success:roll.hit,total:roll.total,crit:roll.crit,raw,amount,type:'piercing'});
        if(explosive(s))f.ignition=true;
        break;
      }
      case 'end':next(s,f,rows);finish=true;break;
      case 'wind':a.wind--;heal(E.die(s,10)+a.level);f.bonus=true;break;
      case 'surge':check(a.surge>0&&f.used);a.surge--;f.used=false;break;
      case 'potion':s.counts.healing--;heal(total(s,2,4,2));if(!s.counts.healing)delete s.owners.healing;break;
      case 'dodge':e.dodge=true;break;
      case 'first-aid':
        if(E.test(s,k,'Medicine',10).success)f.effects[cmd.key].pass=3;
        break;
      case 'break':{
        const ability=u.skills.Athletics>=u.skills.Acrobatics?'Athletics':'Acrobatics';
        if(E.test(s,k,ability,p.special==='engulf'?14:13,{disadvantage:p.special==='adhere'}).success){e.grab=false;delete e.grabber}
        break;
      }
      default:{
        const haymaker=cmd.action==='pug-haymaker';
        const command=haymaker||cmd.action==='pug-extra'?{action:'strike',key:cmd.key}:cmd;
        // An Attack action, hit or miss. A spell, Dodge or a bonus
        // strike cannot open another follow-up.
        if(!f.used&&!f.bonus&&['strike','unarmed'].includes(cmd.action)&&
           (u.features.includes('war-priest')||u.features.includes('martial-arts')))e.roomAttack=true;
        if(pug(a)&&['strike','unarmed'].includes(command.action)){
          const w=command.action==='unarmed'?u.attacks.find(v=>v.id==='unarmed'):u.primary;
          e.attacked=true;
          if(w.fisticuffs)e.jab=true;
          if(haymaker)e.haymaker=true;
          if(e.extra)delete e.extra;
          else if(u.features.includes('extra-attack'))e.extra=true;
        }
        attack(s,f,p,command,rows,null,null,null,null,['strike','unarmed'].includes(cmd.action));
        if(exchange?.personal&&cmd.action==='missile')f.actionSpell=true;
      }
    }
    if(!finish&&!['wind','surge'].includes(cmd.action))f.used=true;
    if(f.hp.every(h=>!h))return 'victory';
    if(!finish)return null;
  }
  // Continue a suspended walk only after the previous attack decision.
  if(f.field&&(f.turns.intercept||cmd?.action==='move')){
    turns.walk(s,f,p,rows,opponent,cmd?.key);
    if(f.reaction)return null;
    if(!f.party.some(k=>s.sheets[k].hp&&s.members[k].status==='alive'))return 'defeat';
    if(f.hp.every(h=>!h))return 'victory';
    if(s.sheets[s.actor].hp&&s.members[s.actor].status==='alive'&&!f.effects[s.actor].frozen)return null;
    next(s,f,rows);
  }
  for(let n=0;n<64;n++){
    if(!f.party.some(k=>s.sheets[k].hp&&s.members[k].status==='alive'))return 'defeat';
    if(f.round>prior&&!rows.some(q=>q.cause==='round.'+f.round)){
      E.tick(s,6,rows);
      E.effect(rows,'round.'+f.round,'turn',[],null,{round:f.round});
    }
    const k=f.order[f.index];
    if(!f.reaction&&(k==='enemies'||s.members[k].status==='alive'&&s.sheets[k].hp))
      feedback.turn(rows,f.party,f.round,k==='enemies'?'Opponents':s.sheets[k].name);
    if(k==='enemies'){
      if(opponent(s,f,p,rows))return null;
      if(f.hp.every(h=>!h))return f.party.some(id=>s.sheets[id].hp&&s.members[id].status==='alive')?
        'victory':'defeat';
    }
    else if(s.members[k].status==='alive'){
      const e=f.effects[k],a=s.sheets[k];
      if(e.reckless||e.rageUntil){
        const u=participant(s,k);
        stance.stanceStart(u,f.round,line=>E.effect(rows,'battle.class',k,f.party,line));
        retain(u,e);
      }
      if(s.campaign)for(const name of Object.keys(ammunition(s).weapons)){
        const kit=s.journey.stock[k]?.[name];
        if(kit?.loading){kit.loaded=!!a.hp;delete kit.loading}
      }
      if(f.help)for(const i in f.help)if(f.help[i]!==k)delete f.help[i];
      delete e.reacted;
      delete e.lethargic;
      delete e.twistImmune;
      if(e.twist){delete e.twist;e.twistImmune=true}
      if(e.debt){delete e.debt;e.lethargic=true;e.reacted=true;
        E.effect(rows,'mystic.lethargy',k,f.party,a.name+' is lethargic and skips this turn.')}
      for(const [i,owner] of Object.entries(f.distracted||{}))
        if(owner===k)clearMark(f,'distracted',i);
      if(e.vow&&f.round>=e.vow.until)delete e.vow;
      if(e.sacred&&f.round>=e.sacred.until)delete e.sacred;
      e.dodge=false;e.shield=false;
      if(startTurn&&s.world.returning&&a.hp)startTurn(s,k,rows,'round.'+f.round);
      if(s.members[k].status==='lost'){next(s,f,rows);continue}
      if(a.hp&&a.cls==='mystic')psionics?.turn(C,E,s,k,rows);
      if(!a.hp){
        delete s.members[k].psychicFocus;
        if(e.pass<3&&omens.save(s,k,'death',10,E,rows))e.pass++;
        else if(e.pass<3){
          const m=s.members[k],edge=m.barbsUntil>s.clock;
          if(edge)delete m.barbsUntil;
          const raw=edge||e.twist||e.lifeFocus?Math.max(...E.facesFor(s,2,a.origin==='Halfling')):E.die(s),r=mysticLuck(a,raw);
          if(raw!==r)E.effect(rows,'mystic.luck',k,[k],'Incredible Luck · Death save 1 → 2.',{raw,face:r});
          // As on the board, consume Resistance on the rolled save, even
          // on a natural 1 or 20. Keep face-based outcomes separate.
          const bonus=bridge.deathResistance(s,k,E,rows),total=r===1?1:r+bonus;
          if(r===20){a.hp=1;e.fail=e.pass=0}
          else if(s.psiAuras?require('./mystic10/n109-aura.cjs').death(s,k,total,E,rows,raw):total>=10)e.pass++;
          else e.fail+=r===1?2:1;
          if(e.fail>=3)s.members[k].status='lost';
        }
      }
      if(a.hp){
        if(!e.immune&&(!f.field?p.special==='stench':f.hp.some((hp,i)=>hp&&U.profile(f,p,i).special==='stench'&&adjacent(s,f,k,i)))){
          e.immune=constitutionSave(s,k,10,rows,'Stench').success;e.poisoned=!e.immune;
        }
        if(e.sleepUntil>s.clock){
          E.effect(rows,'sleep.'+f.round,k,f.party,a.name+' sleeps.');
        }else if(e.surprised)e.surprised=false;
        else if(e.frozen){
          if(constitutionSave(s,k,10,rows,'Paralysis').success)e.frozen=0;else e.frozen--;
        }else if(!e.lethargic){s.actor=k;return null}
      }
    }
    next(s,f,rows);
  }
  check(false);
}
return {create,options,advance,hurt,total,endSanctuary};
}
module.exports={...withExchange(),withExchange};
