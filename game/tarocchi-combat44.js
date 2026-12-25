// Board-side pack controls. Only the public, reconstructed action ID is
// accepted from a player. Recompute its details against the current pack.
const TarocchiCombat44=(()=>{
  'use strict';
  const D=TarocchiDeck44,profile=u=>ExpandedClasses44.profile(u.profile);
  const owned=(u,id)=>u?.cards&&u.profile.prepared.includes(id);
  const shown=(u,n)=>D.label(n)+' · '+(D.slot(n,u.profile.level)?'Rank '+D.slot(n,u.profile.level):'Cantrip');
  const held=u=>[...u.cards.hand,...u.cards.pile];
  const time=s=>s.action==='Reaction'?'reaction':s.action==='Bonus action'?'bonus':'action';
  const pairedSpells=['ray-of-frost','chill-touch','shocking-grasp','magic-missile','scorching-ray'];
  function pairChoices(u,first){
    const hand=u.cards.hand,rank=c=>Math.floor(c/4);
    const hasPair=c=>hand.some(n=>c!==n&&rank(n)===rank(c));
    if(!hasPair(first))return [];
    return hand.filter(n=>rank(n)!==rank(first)&&hasPair(n)).flatMap(second=>
      pairedSpells.filter(id=>owned(u,id)&&SpellPractice.get(id,u.profile).level<=D.slot(second,u.profile.level))
        .map(secondSpell=>({second,secondSpell})));
  }
  function payment(u,spell,react=false){
    if(!owned(u,spell.id)||u.cards.choice.length)return null;
    const p=profile(u),selected=u.cardChoice;
    const cards=react?held(u).sort((a,b)=>D.slot(a,p.level)-D.slot(b,p.level)||a-b):
      selected?[selected.card]:[];
    for(const card of cards){
      if(D.slot(card,p.level)<spell.level)continue;
      const c={kind:'cast',card,slot:spell.level,time:time(spell)};
      if(!react&&selected.ace)c.ace=true;
      if(!react&&selected.poker){
        c.poker=selected.poker;
        if(c.poker==='flush'){
          if(typeof Poker44==='undefined'||!Poker44.canFlush(spell.id,selected.mode))continue;
          c.mode=selected.mode;
        }
        if(c.poker==='two-pair'){
          if(!pairedSpells.includes(spell.id))continue;
          const second=SpellPractice.get(selected.secondSpell,u.profile);
          if(!second||!pairChoices(u,card).some(k=>k.second===selected.second&&k.secondSpell===second.id))continue;
          c.second=selected.second;c.secondSlot=second.level;c.secondTime=time(second);
        }
        if(c.poker==='four-of-a-kind'){
          if(!['ray-of-frost','chill-touch','shocking-grasp'].includes(spell.id))continue;
          c.singleTarget=true;
        }
        if(c.poker==='full-house'){
          if(!['heroism','fly','invisibility','witch-bolt'].includes(spell.id))continue;
          c.concentration=true;
        }
        if(c.poker==='straight'&&!['fireball','thunderwave','ray-of-sickness'].includes(spell.id))continue;
      }
      const result=D.step(u.cards,p,c);
      if(result.effect.exhaustion&&u.fatigue>=5)continue;
      return {...result,card};
    }
    return null;
  }
  function commit(u,spell,slot,react=false){
    const paid=payment(u,spell,react);
    if(!paid||paid.effect.slot!==slot)throw Error('Choose a matching card.');
    u.cards=paid.state;
    delete u.cardChoice;delete u.cardMenu;
    if(paid.effect.exhaustion)u.fatigue=Math.min(6,(u.fatigue||0)+1);
    return paid.effect;
  }
  // Retain the original caster and spell numbers while the holder spends
  // the action and chooses targets. No other card or slot can be substituted.
  const portable=new Set(['light','magic-missile','ray-of-frost','shocking-grasp','chill-touch',
    'misty-step','fireball','scorching-ray','thunderwave','spare-the-dying','cure-wounds',
    'heroism','invisibility','fly','witch-bolt','ray-of-sickness']);
  function kitty(b,u,owner=u.kittyFrom){
    const a=b.units[owner],k=a?.cards?.kitty;
    if(!k||k.holder!==u.id||a.cards.choice.length||!portable.has(k.spell)||!u.action)return null;
    return k;
  }
  function activate(b,u,id){
    const k=kitty(b,u),a=b.units[u.kittyFrom];
    if(!k||k.spell!==id)throw Error('Stored spell unavailable.');
    const d=D.step(a.cards,profile(a),{kind:'activate',holder:u.id});
    a.cards=d.state;delete u.kittyFrom;
    return {...d.effect,owner:a.id};
  }
  // A holder maintaining a released spell need not have learned it. Verify
  // the caster and actual debit again on transitions, including split parties.
  function focusValid(u,s,spell){
    return ['invisibility','heroism','fly','witch-bolt'].includes(spell)&&receiptValid(u,s,spell,u.focusCard);
  }
  function receiptValid(u,s,spell,f){
    if(!f||!portable.has(spell)||
       f.spell!==spell||f.holder!==u.id||!['hero','ally'].includes(f.owner))return false;
    const a=s.actors[f.owner];
    if(!a?.cards||a.subclass!=='spades'||!a.cards.discard.includes(f.card)||
        !Number.isInteger(f.level)||f.level<3||f.level>a.level||f.slot!==(SpellPractice.get(spell,u.profile).level?D.slot(f.card,f.level):0)||
        f.slot<SpellPractice.get(spell,u.profile).level||f.dc!==8+f.attack||!Number.isInteger(f.attack))return false;
    const caster=Characters.profile(a);
    return f.level===a.level?caster.prepared.includes(spell)&&caster.spellAttack===f.attack:
      f.attack>=-3&&f.attack<=16;
  }
  function controls(u,add,b,M){
    if(b&&!u.cardChoice&&!u.cardMenu&&!u.cards?.choice.length){
      if(u.kittyFrom){
        add('card-clear','Cancel stored spell','instant','',{price:'No action',cardOp:{clear:true}});
        return;
      }
      for(const a of Object.values(b.units)){
        const k=a.cards?.kitty;
        if(!k||k.holder!==u.id||a.cards.choice.length)continue;
        if(kitty(b,u,a.id)&&!M?.cell(b,u)?.silence)add('card-release-'+a.id,'Kitty · '+SpellPractice.get(k.spell,u.profile).name+
          ' · '+D.label(k.card),'instant','',{price:'Choose target',cardOp:{release:a.id}});
        const other=b.units[u.id==='hero'?'ally':'hero'];
        if(other?.hp&&!u.loadoutUsed&&M.distance(u,other)===5&&M.sight(b,u,other).visible)
          add('card-pass-'+a.id,'Pass '+D.label(k.card)+' to '+other.name,'instant','',
            {price:'Free interaction',cardOp:{pass:a.id,to:other.id}});
      }
    }
    if(!u.cards)return;
    const p=profile(u),v=D.view(u.cards,p);
    if(v.box!=='intact')return;
    const make=(id,label,cost,op)=>add('card-'+id,label,'instant','',{price:cost,cardOp:op});
    const free=(id,label,op)=>make(id,label,'No action',op);
    const menu=(value,text)=>free('menu-'+value,text,{menu:value});
    if(v.choice.length){
      for(const n of v.choice)free('keep-'+n,'Keep '+D.label(n),{kind:'choose',card:n});
      return;
    }
    const choice=u.cardChoice;
    if(choice||u.cardMenu){
      free('clear','Back to hand',{clear:true});
      if(choice){
        if(!choice.ace&&v.hand.includes(choice.card)){
          free('discard-'+choice.card,'Discard '+D.label(choice.card),{kind:'discard',card:choice.card});
          if(p.subclass==='poker'&&!choice.poker&&u.action){
            for(const poker of D.winning(v.hand)){
              if(poker==='flush'){
                for(const mode of ['haste','slow']){
                  const select={...choice,poker,mode};
                  if(SpellPractice.catalog(u.profile).some(s=>payment({...u,cardChoice:select},s)))
                    free('flush-'+mode,mode==='haste'?'Flush · Haste, then 1 recovery turn':'Flush · Slow · WIS save',{select});
                }
              }else if(poker==='two-pair'){
                for(const q of pairChoices(u,choice.card)){
                  const s=SpellPractice.get(q.secondSpell,u.profile);
                  free(poker+'-'+q.second+'-'+q.secondSpell,'Two pair · Second spell '+s.name+
                    ' · '+D.label(q.second)+' · same target',{select:{...choice,poker,...q}});
                }
              }else if(['straight','full-house','straight-flush','four-of-a-kind'].includes(poker)){
                const select={...choice,poker};
                if(SpellPractice.catalog(u.profile).some(s=>payment({...u,cardChoice:select},s)))
                  free(poker,'Play '+poker.replaceAll('-',' '),{select});
              }
            }
          }
          if(p.subclass==='spades'&&choice.card<52)
            for(const s of SpellPractice.catalog(u.profile)){
              if(!portable.has(s.id)||!owned(u,s.id)||s.action==='Reaction'||s.level>D.slot(choice.card,p.level)||
                  !(s.action==='Bonus action'?u.bonus&&!u.levelCast:u.action&&(!u.bonusCast||!s.level))||
                  s.id==='chromatic-orb'&&!u.profile.orbDiamond)continue;
              make('store-'+s.id,'Store '+s.name+' · '+D.label(choice.card),s.action,
                {kind:'cast',card:choice.card,slot:s.level,time:time(s),spell:s.id,kitty:true,holder:u.id});
            }
        }
        return;
      }
      const [kind,rank]=u.cardMenu.split('-'),ace=kind==='ace';
      const ids=D.available(u.cards);
      if(!rank){
        for(const r of new Set(ids.map(n=>Math.floor(n/4))))
          menu(kind+'-'+r,(ace?'Reserve ':'Find ')+D.label(r*4).slice(0,-1));
      }else for(const n of ids.filter(n=>Math.floor(n/4)===Number(rank))){
        if(ace)free('ace-'+n,'Ace in the Hole · '+shown(u,n),{select:{card:n,ace:true}});
        else if(u.action)make('force-'+n,'Force '+shown(u,n),'Action · 1 use',{kind:'force',card:n});
      }
      return;
    }
    if(v.hand.length<v.handSize){
      if(u.bonus&&(v.remaining||!v.hand.length))make('draw',v.remaining?'Draw to '+v.handSize+' · '+v.remaining+' left':'Draw two jokers','Bonus action',{kind:'draw'});
      if(v.remaining&&u.bonus)for(let n=1;n<Math.min(v.remaining,v.handSize-v.hand.length);n++)
        make('draw-'+n,'Draw '+n+(n===1?' card':' cards'),'Bonus action',{kind:'draw',count:n});
      if(v.remaining&&v.force&&u.action)menu('force','Force a Card · '+v.force+' left');
    }
    if(v.ace&&u.action&&v.remaining)menu('ace','Ace in the Hole · '+v.ace+' left');
    if(v.equivocation&&v.remaining)for(const n of v.latest)
      free('retry-'+n,'Equivocation · '+D.label(n),{kind:'equivocate',card:n});
    for(const n of held(u))free('ready-'+n,(v.pile.includes(n)?'Pile · ':'Play ')+shown(u,n),{select:{card:n}});
    if(v.blackjack)free('blackjack',u.blackjackReady?'Cancel Blackjack':'Blackjack · next d20',{toggle:true});
  }
  function act(b,u,x,addLog,M){
    if(!x.action.startsWith('card-'))return false;
    let op;controls(u,(key,label,mode,reason,item)=>{if(key===x.action)op=item.cardOp},b,M);
    if(!op)throw Error('That card action is unavailable.');
    delete u.cardChoice;delete u.cardMenu;
    delete u.kittyFrom;
    if(op.release)u.kittyFrom=op.release;
    else if(op.pass){
      const a=b.units[op.pass];
      a.cards=D.step(a.cards,profile(a),{kind:'transfer',holder:op.to}).state;
      u.loadoutUsed=true;
      addLog(b,u.name+' passes a stored spell to '+b.units[op.to].name+'.');
    }
    else if(op.menu)u.cardMenu=op.menu;
    else if(op.select)u.cardChoice=op.select;
    else if(op.toggle){if(u.blackjackReady)delete u.blackjackReady;else u.blackjackReady=true}
    else if(!op.clear){
      const result=D.step(u.cards,profile(u),op);
      u.cards=result.state;
      const cost=op.kitty?op.time:result.cost;
      if(cost==='bonus'||cost==='action'){
        if(!u[cost])throw Error('Action spent.');
        u[cost]=false;
      }
      if(op.kitty){if(op.slot)u.levelCast=true;if(cost==='bonus')u.bonusCast=true}
      addLog(b,u.name+' · '+(op.kitty?'Spell stored':op.kind)+' · '+u.cards.hand.length+' in hand');
    }
    return true;
  }
  function hit(b,t,w){
    if(t.cards&&t.profile.subclass==='blackjack'&&!t.cards.choice.length&&t.cards.box==='intact'){
      const turn=b.initialSeed+'-'+b.round+'-'+b.active;
      t.cards=D.step(t.cards,profile(t),{kind:'hit',turn,source:w.id}).state;
    }
  }
  function validate(u,a,same,b,s){
    if(u.cardReceipts)for(const [id,record] of Object.entries(u.cardReceipts))
      if(!receiptValid(u,s,id,record))throw Error('Invalid stored spell receipt.');
    if(u.kittyFrom&&(!kitty(b,u)||u.cardChoice||u.cardMenu||b.active!==u.id))throw Error('Invalid stored spell.');
    if(!u.cards){
      if(a.cards||u.cardChoice||u.cardMenu||u.blackjackReady)throw Error('Missing card state.');
      return;
    }
    if(!same(a.cards,u.cards)||u.cardMenu&&u.cardChoice)throw Error('Card state mismatch.');
    D.validate(u.cards,profile(u));
    if(u.cardMenu||u.cardChoice){
      const v={...u};delete v.cardChoice;delete v.cardMenu;
      let possible=false;
      if(u.cardMenu?.includes('-'))v.cardMenu=u.cardMenu.split('-')[0];
      if(u.cardChoice?.ace)v.cardMenu='ace-'+Math.floor(u.cardChoice.card/4);
      if(u.cardChoice?.poker)v.cardChoice={card:u.cardChoice.card};
      controls(v,(k,l,m,r,item)=>{
        const op=item.cardOp;
        if(u.cardMenu?op.menu===u.cardMenu:op.select&&same(op.select,u.cardChoice))possible=true;
      });
      if(!possible)throw Error('Card choice unavailable.');
    }
  }
  return Object.freeze({act,controls,payment,commit,hit,owned,validate,kitty,activate,focusValid});
})();
