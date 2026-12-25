'use strict';
const aid=require('./session-aid43.cjs');
// The public reader offers only opaque decisions. Menus live with their
// owner, never reserve a card, and never reveal the order of the draw pile.
const {Characters:C,DMRules:R,TarocchiDeck44:D,ExpandedClasses44:X}=require('./game-runtime.cjs');
const {check}=require('./rules-expansion/record.cjs');
const {focused,endFocus}=require('./session-senses43.cjs');
const applies=a=>a?.creator===2&&a.cls==='tarocchi';
const faces=['2','3','4','5','6','7','8','9','10','Jack','Queen','King','Ace'];
const rank=n=>Math.floor(n/4);
const name=n=>D.label(n);
const title=s=>s.replaceAll('-',' ').replace(/\b[a-z]/g,c=>c.toUpperCase());
// Only include effects the exploration reader can actually resolve.
const utility=new Set(['light','message','prestidigitation','produce-flame','resistance',
  'mage-hand','create-or-destroy-water','cure-wounds','detect-magic','identify']);
const combat=new Set(['ray-of-frost','magic-missile']);
const purpose=id=>combat.has(id)?' · Battle only':'';
const hand=v=>v.hand.length?v.hand.map(name).join(' '):'empty';
function describe(a,profile){
  if(!applies(a))return [];
  const v=D.view(a.cards,X.profile(profile));
  if(v.box!=='intact')return ['Power pack unavailable'];
  const lines=['Hand · '+hand(v)+' · '+v.remaining+' in deck · '+v.discarded+' discarded',
    'Force a Card · '+v.force+' left'];
  if(v.choice.length)lines.push('Equivocation · Choose '+v.choice.map(name).join(' or '));
  if(v.last!==null)lines.push('Mau · Match '+name(v.last));
  if(v.pile.length)lines.push('Twenty-One · '+v.pile.map(name).join(' ')+' · '+v.total);
  if(v.ace)lines.push('Ace in the Hole · '+v.ace+' left');
  return lines;
}
function held(s,k){
  return ['hero','ally'].map(id=>s.sheets[id]).filter(a=>applies(a)&&a.cards.kitty?.holder===k);
}
function heldNames(s,k){
  return held(s,k).map(a=>a.name+'’s Kitty · '+name(a.cards.kitty.card)+' · '+
    title(a.cards.kitty.spell)+purpose(a.cards.kitty.spell));
}
// A stored spell travels with its holder. Only physically passing it needs
// a confirmed adjacent edge. Its original attack modifier is fixed at storage.
function kitty(E,s,emit,recipient){
  const grants=[],k=s.actor;
  for(const a of held(s,k)){
    if(a.cards.choice.length||a.cards.box!=='intact')continue;
    const p=X.profile(C.profile(a)),{card,spell,slot,level,attack}=a.cards.kitty;
    const text=name(card)+' · '+title(spell);
    if(recipient){
      const label='Pass '+a.name+'’s Kitty · '+text+' to '+s.sheets[recipient].name+' · Free'+purpose(spell);
      emit('ability',{id:'cards-pass',target:recipient,owner:a.id,card},label,'ability',{run(rows){
        a.cards=D.step(a.cards,p,{kind:'transfer',holder:recipient}).state;
        E.effect(rows,'personal.cards-pass',recipient,[k,recipient],label+'.',{actor:k,target:recipient,card});
      }});
    }
    if(!utility.has(spell))continue;
    grants.push({spell,slot,holder:k,mod:attack-R.proficiency(level),
      key:{owner:a.id,holder:k,card,kitty:true},
      cost:'Activate '+a.name+'’s Kitty · '+name(card)+(slot?' · Level '+slot:'')+' · 1 action',
      commit(){a.cards=D.step(a.cards,p,{kind:'activate',holder:k}).state}});
  }
  return grants;
}

// Return a selected funding source to the spell handlers. Spell choices,
// targets and components still come exclusively from the room's normal rules.
function options(E,s,profile,push){
  const k=s.actor,a=s.sheets[k],m=s.members[k];
  if(!applies(a))return null;
  const p=X.profile(profile),v=D.view(a.cards,p),menu=m.cardMenu;
  const control=(id,title,details={},run)=>push('ability',{id:'cards-'+id,target:k,...details},title,'ability',{run});
  const navigate=(id,title,to,details)=>control(id,title,details,()=>{
    if(to)m.cardMenu=to;else delete m.cardMenu;
  });
  const command=(cmd,title)=>{
    const {kind,...details}=cmd;
    control(kind,title,details,rows=>{
      const result=D.step(a.cards,p,cmd);
      a.cards=result.state;
      delete m.cardMenu;
      if(result.cost!=='free')E.tick(s,6,rows);
      E.effect(rows,'personal.cards-'+kind,k,[k],title+' · Hand '+hand(D.view(a.cards,p))+'.',
        {actor:k,id:'cards-'+kind,cost:result.cost});
    });
  };
  if(v.box!=='intact')return {};
  if(v.choice.length){
    for(const card of v.choice)command({kind:'choose',card},'Equivocation · Keep '+name(card)+' · Free');
    return {};
  }
  const room=v.handSize-v.hand.length,canForce=room>0&&v.force>0&&v.remaining>0;
  const canAce=v.ace>0&&v.remaining>0;
  const price=card=>D.slot(card,p.level)?'up to level '+D.slot(card,p.level):'cantrips only';
  if(!menu){
    const count=Math.min(room,v.remaining);
    if(!v.remaining&&!v.hand.length)command({kind:'draw'},'Draw two Jokers · Bonus action');
    for(let n=count;n>0;n--)command({kind:'draw',count:n},'Draw '+n+' card'+(n>1?'s':'')+' · Bonus action');
    if(canForce)navigate('force-menu','Force a Card · '+v.force+' left · Choose rank',{kind:'force'});
    if(canAce)navigate('ace-menu','Ace in the Hole · '+v.ace+' left · Choose rank',{kind:'ace'});
    for(const card of [...v.hand,...v.pile]){
      const held=v.hand.includes(card);
      navigate('select',name(card)+' · '+(held?'Hand':'Twenty-One')+' · '+price(card)+
        (held?' · Play or discard':' · Play'),{kind:'hand',card},{card});
    }
    return {};
  }
  navigate('cancel','Return to hand · No cost',null);
  const ace=menu.kind==='ace';
  if(ace||menu.kind==='force'){
    if(ace?!canAce:!canForce)return {};
    const searchable=D.available(a.cards);
    if(menu.rank===undefined){
      for(const r of new Set(searchable.map(rank))){
        navigate('rank',faces[r]+' · '+price(4*r),{kind:menu.kind,rank:r},{rank:r,action:menu.kind});
      }
      return {};
    }
    navigate('ranks','Choose another rank',{kind:menu.kind});
    if(menu.card===undefined){
      for(const card of searchable.filter(n=>rank(n)===menu.rank)){
        if(ace)navigate('ace','Ace in the Hole · '+name(card)+' · Choose spell',{...menu,card},{card});
        else command({kind:'force',card},'Force '+name(card)+' · Action · 1 use');
      }
      return {};
    }
    if(!ace||!searchable.includes(menu.card)||rank(menu.card)!==menu.rank)return {};
  }else if(menu.kind==='hand'){
    const {card}=menu;
    if(v.hand.includes(card))command({kind:'discard',card},'Discard '+name(card)+' · Free');
    else if(!v.pile.includes(card))return {};
    if(v.latest.includes(card))command({kind:'equivocate',card},'Equivocation · Compare '+name(card)+' with a new draw · 1 use');
    if(p.subclass==='spades'&&card<52&&v.hand.includes(card)){
      for(const spell of [...a.cantrips,...a.prepared]){
        if(!utility.has(spell)&&!combat.has(spell))continue;
        const slot=X.spells.findIndex(group=>group.includes(spell));
        if(slot<0||slot>D.slot(card,p.level))continue;
        const identify=spell==='identify',seconds=identify?60:6;
        if(identify&&(!a.inventory.some(i=>i.type==='pearl-100'&&i.quantity>0&&i.id!==m.spentGrant)||
            s.delays?.some(d=>d.at<=s.clock+seconds)))continue;
        const text='Store '+title(spell)+' · '+name(card)+(slot?' · Level '+D.slot(card,p.level):'')+
          ' · '+(identify?'1 minute':'Action')+purpose(spell)+
          (identify&&focused(s,k)?' · Ends current concentration':'')+
          (v.kitty?' · Replaces '+name(v.kitty.card):'');
        control('store',text,{card,spell},rows=>{
          const result=D.step(a.cards,p,{kind:'cast',card,slot,spell,kitty:true,holder:k});
          if(identify)endFocus(s,k);
          a.cards=result.state;
          delete m.cardMenu;
          E.tick(s,seconds,rows);
          E.effect(rows,'personal.cards-store',k,[k],text+'.',{actor:k,id:'cards-store',card,spell});
        });
      }
    }
  }else return {};
  return funding(s,p,menu.card,ace);
}
// The room adapter supplies only currently held, selectable cards.
// The exploration menu has separately authorized any Ace search.
function funding(s,p,card,ace){
  const k=s.actor,a=s.sheets[k],m=s.members[k];
  const payment=base=>{
    if(base>D.slot(card,p.level))return null;
    const cmd={kind:'cast',card,slot:base,ace};
    const {effect}=D.step(a.cards,p,cmd);
    // The room reader supports exhaustion through level five. Never offer
    // an unsupported fatal transition as an ordinary spell.
    if(effect.exhaustion&&m.exhaustion>=5)return null;
    const cap=effect.exhaustion&&m.drain?
      C.profile({...a,hp:0,cardFatigue:m.exhaustion+1}).maxHp-m.drain:null;
    // The spell clock advances before card payment. Aid must still cover
    // the new drained maximum at that point, including a weaker fallback.
    const safeAfter=seconds=>{
      if(cap===null||cap>0)return true;
      if(!s.aid)return false;
      const sources=s.aid.sources.filter(r=>r.until>s.clock+seconds);
      return cap+aid.read({...s,aid:{...s.aid,sources}},k).bonus>0;
    };
    if(!safeAfter(0))return null;
    const cost=(ace?'Ace in the Hole · 1 use · ':'')+'Play '+name(card)+
      (effect.slot?' · Level '+effect.slot:'')+(effect.exhaustion?' · +1 exhaustion':'');
    return {slot:effect.slot,cost,safeAfter,key:{owner:k,card,ace},commit(){
      // Re-read the live pack after any elapsed time, preserving timers.
      a.cards=D.step(a.cards,p,cmd).state;
      if(effect.exhaustion){
        const {hp}=aid.read(s,k);
        C.creator2.setFatigue(a,++m.exhaustion);
        aid.write(s,k,hp);
      }
      delete m.cardMenu;
    }};
  };
  return {ace,cantrip:payment(0),leveled:payment(1)};
}
// Movement of an existing hand and repeat inspections are not new casts.
function cast(a,key){
  if(!applies(a)||['inspect','move'].includes(key.method))return null;
  if(a.cantrips.includes(key.id))return 'cantrip';
  if(a.prepared.includes(key.id))return 'leveled';
  return null;
}
module.exports={applies,funding,describe,heldNames,kitty,options,cast};
