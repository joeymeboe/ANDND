// Private pack reducer, Tarocchi pp. 2–9. The host authorizes actions and
// targets, commits debit + spell effects together and replays the decisions.
// Use view() for the owner, never expose the RNG or the draw order.
const TarocchiDeck44=(()=>{
  'use strict';
  const games=['blackjack','euchre','mau','poker','spades'];
  const faces=['2','3','4','5','6','7','8','9','10','J','Q','K','A'];
  const fresh=()=>Array.from({length:52},(_,i)=>i);
  const sort=ids=>ids.slice().sort((a,b)=>a-b);
  const int=(n,lo,hi)=>Number.isSafeInteger(n)&&n>=lo&&n<=hi;
  const card=id=>int(id,0,53);
  const plain=id=>int(id,0,51);
  const token=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(x);
  const check=(ok,message='Invalid Tarocchi pack.')=>{if(!ok)throw Error(message)};
  const keys=(o,names)=>o&&typeof o==='object'&&!Array.isArray(o)&&
    Object.keys(o).every(k=>names.includes(k));
  const list=(a,fn=card,max=54)=>Array.isArray(a)&&a.length<=max&&
    Object.keys(a).length===a.length&&[...a].every(fn)&&new Set(a).size===a.length;
  const copy=s=>JSON.parse(JSON.stringify(s));
  const rank=id=>plain(id)?2+Math.floor(id/4):0;
  const suit=id=>plain(id)?id%4:-1;
  const handSize=level=>level>=13?7:level>=7?6:5;
  const maximum=level=>Math.min(9,Math.ceil(level/2));
  const forceLimit=p=>Math.max(0,1+(p.charisma??p.mod));
  const aceLimit=level=>level>=18?2:level>=5?1:0;
  function label(id){
    check(card(id));
    return plain(id)?faces[rank(id)-2]+'♦♥♣♠'[suit(id)]:'Joker '+(id-51);
  }
  // A locked court card cannot pay for a lower slot. All cards pay for cantrips.
  function slot(id,level){
    check(card(id)&&int(level,1,20));
    const r=rank(id),n=r===14?6+suit(id):r===13?(suit(id)<2?4:5):Math.max(0,r-9);
    return n<=maximum(level)?n:0;
  }
  function stackRank(id){
    const r=rank(id);
    return r===13?(suit(id)<2?'red-king':'black-king'):r;
  }
  // A separate deterministic stream per owner. Shuffles never consume
  // tactical dice. Replaying after JSON transport preserves every draw.
  function random(s,n){
    let x=s.rng;
    x^=x<<13;x^=x>>>17;x^=x<<5;
    s.rng=x>>>0;
    return Math.floor(s.rng*n/4294967296);
  }
  function shuffle(s){
    for(let i=s.deck.length-1;i>0;i--){
      const j=random(s,i+1);
      [s.deck[i],s.deck[j]]=[s.deck[j],s.deck[i]];
    }
  }
  function reset(owner,rng){
    return {v:1,owner,rng,deck:fresh(),hand:[],discard:[],poker:[],pile:[],high:[],removed:[],
      forced:0,aced:0,stacked:false,equivocated:false,latest:[],choice:[],last:null,kitty:null,
      blackjack:0,turn:null,hits:[],box:'intact'};
  }
  const stateKeys=Object.keys(reset('hero',1));
  function create(seed,owner='hero'){
    check((Number.isSafeInteger(seed)||token(seed))&&token(owner));
    let h=2166136261;
    for(const c of seed+':'+owner)h=Math.imul(h^c.charCodeAt(0),16777619);
    const s=reset(owner,(h>>>0)||1);
    shuffle(s);
    return s;
  }
  const available=s=>sort(s.deck);
  const total=s=>s.pile.reduce((n,id)=>n+(rank(id)===14?
    (s.high.includes(id)?11:1):Math.min(10,rank(id))),0);
  function validate(s,p){
    check(int(p?.level,1,20)&&int(p.mod,-5,10)&&int(p.charisma??p.mod,-5,10));
    const g=p.subclass;
    check(!g||p.level>=3&&games.includes(g));
    check(keys(s,stateKeys)&&Object.keys(s).length===stateKeys.length&&s.v===1&&
      token(s.owner)&&(p.owner===undefined||s.owner===p.owner)&&int(s.rng,1,4294967295));
    check(['intact','destroyed','replaced'].includes(s.box));
    for(const field of ['deck','discard','poker','pile','removed'])check(list(s[field],plain,52));
    check(list(s.hand)&&list(s.high,id=>rank(id)===14&&s.pile.includes(id),4));
    check(s.hand.length<=handSize(p.level)||g==='blackjack');
    check(int(s.forced,0,forceLimit(p))&&int(s.aced,0,aceLimit(p.level)));
    check(typeof s.stacked==='boolean'&&(!s.stacked||p.level>=2)&&
      typeof s.equivocated==='boolean'&&(!s.equivocated||p.level>=3));
    check(list(s.latest,id=>plain(id)&&s.hand.includes(id),handSize(p.level))&&
      (!s.latest.length||!s.equivocated&&p.level>=3));
    check(list(s.choice,plain,2)&&(!s.choice.length||s.choice.length===2&&
      s.hand.includes(s.choice[0])&&s.equivocated));
    check(s.last===null||g==='mau'&&plain(s.last));
    check(!s.poker.length||g==='poker');
    check(!s.removed.length||g==='euchre'&&s.removed.every(id=>rank(id)<=8&&
      s.removed.filter(v=>rank(v)===rank(id)).length===4));
    check(int(s.blackjack,0,60)&&list(s.hits,token,128)&&
      (s.turn===null?!s.hits.length:(int(s.turn,0,Number.MAX_SAFE_INTEGER)||token(s.turn))&&s.hits.length>0));
    check(g==='blackjack'?total(s)<21:!s.pile.length&&!s.blackjack&&!s.hits.length);
    const k=s.kitty;
    if(k!==null){
      check(g==='spades'&&keys(k,['card','holder','spell','slot','level','dc','attack'])&&
        plain(k.card)&&token(k.holder)&&token(k.spell)&&int(k.level,3,p.level)&&
        int(k.attack,-3,16)&&k.dc===8+k.attack&&int(k.slot,0,5)&&
        (!k.slot||k.slot===slot(k.card,k.level)));
    }
    const cards=[...s.deck,...s.hand.filter(plain),...s.pile,...s.poker,...s.removed,...s.discard];
    if(s.choice.length)cards.push(s.choice[1]);
    if(k)cards.push(k.card);
    check(cards.length===52&&new Set(cards).size===52);
    return s;
  }
  function view(s,p){
    validate(s,p);
    return {hand:s.hand.slice(),pile:s.pile.slice(),total:total(s),remaining:s.deck.length,
      discard:s.discard.slice(),discarded:s.discard.length,handSize:handSize(p.level),
      force:forceLimit(p)-s.forced,ace:aceLimit(p.level)-s.aced,
      stack:p.level>=2&&!s.stacked,equivocation:p.level>=3&&!s.equivocated,
      latest:s.latest.slice(),choice:s.choice.slice(),last:s.last,blackjack:s.blackjack,
      kitty:s.kitty&&{...s.kitty},poker:s.poker.slice(),removed:s.removed.slice(),box:s.box};
  }
  function remove(ids,id){
    const pos=ids.indexOf(id);
    check(pos!==-1,'That card is unavailable.');
    ids.splice(pos,1);
  }
  function draw(s,p,count){
    const room=handSize(p.level)-s.hand.length;
    check(room>0,'Hand is full.');
    if(!s.deck.length&&!s.hand.length){
      check(count===undefined||count===2);
      s.hand.push(52,53);
      return;
    }
    const n=count===undefined?Math.min(room,s.deck.length):count;
    check(int(n,1,Math.min(room,s.deck.length)),'No cards to draw.');
    const cards=s.deck.splice(-n);
    s.hand.push(...cards);
    if(p.level>=3&&!s.equivocated&&s.deck.length)s.latest=cards;
  }
  function rest(s,p,c){
    if(c.kind==='long'){
      if(s.box==='destroyed')return {tempHp:0};
      const ranks=c.ranks??[];
      check(list(ranks,r=>int(r,2,8),7)&&(!ranks.length||p.subclass==='euchre'));
      Object.assign(s,reset(s.owner,s.rng));
      s.removed=s.deck.filter(id=>ranks.includes(rank(id)));
      s.deck=s.deck.filter(id=>!ranks.includes(rank(id)));
      shuffle(s);
      const perRank=1+Number(p.level>=5)+Number(p.level>=11)+Number(p.level>=17);
      return {tempHp:ranks.length*perRank};
    }
    const cards=c.cards??[];
    check(list(cards,plain,4));
    if(cards.length){
      check(p.level>=2&&!s.stacked&&cards.every(id=>rank(id)!==14&&
        stackRank(id)===stackRank(cards[0])),'Choose one eligible rank.');
      for(const id of cards)remove(s.discard,id);
      s.stacked=true;
    }
    if(cards.length||s.poker.length){
      s.deck.push(...cards,...s.poker);
      s.poker=[];
      shuffle(s);
    }
    s.equivocated=false;s.blackjack=0;s.hits=[];s.turn=null;
    return {};
  }
  function hit(s,c){
    check(token(c.source)&&(token(c.turn)||int(c.turn,0,Number.MAX_SAFE_INTEGER)));
    if(s.turn!==c.turn){s.hits=[];s.turn=c.turn}
    if(s.hits.includes(c.source))return {};
    s.hits.push(c.source);
    if(!s.deck.length)return {};
    const id=s.deck.pop();
    s.pile.push(id);
    if(rank(id)===14&&(c.high??(total(s)===11)))s.high.push(id);
    const points=total(s);
    if(points>=21){
      if(points===21){s.hand.push(...s.pile);s.blackjack=60}
      else s.discard.push(...s.pile);
      s.pile=[];s.high=[];
    }
    return {points};
  }
  // A winning hand may qualify in more than one way. The caster picks
  // exactly one benefit. Aces play high or low for straights.
  function winning(hand){
    if(!list(hand,plain,5)||hand.length!==5)return [];
    const ranks=sort([...new Set(hand.map(rank))]);
    const sizes=ranks.map(r=>hand.filter(id=>rank(id)===r).length);
    const straight=ranks.length===5&&(ranks[4]===ranks[0]+4||ranks[3]===5&&ranks[4]===14);
    const flush=hand.every(id=>suit(id)===suit(hand[0]));
    const choices=[];
    if(sizes.filter(n=>n>=2).length===2)choices.push('two-pair');
    if(sizes.some(n=>n>=3))choices.push('three-of-a-kind');
    if(straight)choices.push('straight');
    if(flush)choices.push('flush');
    if(sizes.includes(3)&&sizes.includes(2))choices.push('full-house');
    if(sizes.includes(4))choices.push('four-of-a-kind');
    if(straight&&flush)choices.push('straight-flush');
    return choices;
  }
  function payment(id,base,p){
    const n=slot(id,p.level);
    check(int(base,0,n),'Choose an eligible card for this spell.');
    return {slot:base?n:0,cantripLevel:p.level,exhaustion:0};
  }
  function poker(s,p,c,effect){
    const ids=sort(s.hand);
    check(p.subclass==='poker'&&ids.includes(c.card)&&winning(ids).includes(c.poker));
    const matches=id=>ids.filter(other=>rank(id)===rank(other));
    const group=ids.map(matches).find(cards=>cards.length>=3);
    let discarded=[],cost='cast';
    effect.poker=c.poker;
    switch(c.poker){
      case 'two-pair':
        check((c.time??'action')==='action'&&(c.secondTime??'action')==='action'&&ids.includes(c.second)&&
          rank(c.card)!==rank(c.second)&&matches(c.card).length>=2&&matches(c.second).length>=2);
        effect.second=payment(c.second,c.secondSlot,p);
        discarded=[c.card,c.second];cost='action';
        break;
      case 'three-of-a-kind':
        check(c.reaction===true&&['action','bonus'].includes(c.time??'action'));
        discarded=group.slice(0,2);cost='reaction';
        break;
      case 'straight':
        effect.firstSaveDisadvantage=true;
        discarded=rank(ids[3])===5?ids.slice(1,4):ids.slice(-3);
        break;
      case 'flush':
        check(['haste','slow'].includes(c.mode));
        effect.untilNextTurn=c.mode;discarded=ids.slice(-2);
        break;
      case 'full-house':
        check(c.concentration===true);
        effect.ignoreDamageConcentration=true;discarded=group;
        break;
      case 'four-of-a-kind':
        check(c.singleTarget===true);
        effect.extraTargets=3;discarded=group;
        break;
      case 'straight-flush':
        effect.maximizeNonAttack=true;discarded=ids;
        break;
    }
    s.discard.push(...discarded);
    const left=ids.filter(id=>!discarded.includes(id));
    s.hand=c.poker==='full-house'?left:[];
    if(!s.hand.length)s.poker.push(...left);
    return cost;
  }
  function cast(s,p,c){
    check(card(c.card)&&[c.ace,c.kitty,c.poker].filter(Boolean).length<=1);
    const id=c.card,effect=payment(id,c.slot,p);
    if(c.poker)return {effect,cost:poker(s,p,c,effect)};
    if(c.ace){
      check(s.aced<aceLimit(p.level)&&['action','bonus'].includes(c.time??'action'));
      remove(s.deck,id);s.aced++;shuffle(s);
    }else if(s.pile.includes(id)){
      remove(s.pile,id);
      if(s.high.includes(id))remove(s.high,id);
    }else remove(s.hand,id);
    if(c.kitty){
      check(p.subclass==='spades'&&plain(id)&&effect.slot<=5&&token(c.holder)&&token(c.spell));
      if(s.kitty)s.discard.push(s.kitty.card);
      const attack=p.mod+2+Math.floor((p.level-1)/4);
      s.kitty={card:id,spell:c.spell,slot:effect.slot,holder:c.holder,level:p.level,attack,dc:8+attack};
      effect.stored=true;
    }else{
      if(p.subclass==='mau'){
        if(s.last===null||!plain(id)||suit(s.last)===suit(id)||rank(s.last)===rank(id)){
          if(effect.slot)effect.slot=Math.min(maximum(p.level),effect.slot+1);
          else effect.cantripLevel=[5,11,17,21].find(n=>n>p.level);
        }else effect.exhaustion=1;
        if(plain(id))s.last=id;
      }
      if(plain(id))s.discard.push(id);
    }
    return {effect,cost:c.ace?'action':'cast'};
  }
  const fields={
    draw:['count'],force:['card'],discard:['card'],misdirect:['skill'],
    cast:['card','slot','time','ace','poker','second','secondSlot','secondTime','reaction',
      'mode','concentration','singleTarget','kitty','spell','holder'],
    hit:['turn','source','high'],tick:['seconds'],blackjack:[],
    equivocate:['card'],choose:['card'],close:[],luck:[],
    activate:['holder'],transfer:['holder'],short:['cards'],long:['ranks'],
    day:[],destroy:[],replace:[]
  };
  function step(state,p,c){
    validate(state,p);
    const kind=c?.kind;
    check(typeof kind==='string'&&Object.hasOwn(fields,kind)&&keys(c,['kind',...fields[kind]]),
      'Choose a card action.');
    for(const flag of ['high','ace','kitty','reaction','concentration','singleTarget'])
      if(Object.hasOwn(c,flag))check(typeof c[flag]==='boolean');
    check(!state.choice.length||['choose','close','long','destroy','tick','day'].includes(kind),'Choose a card first.');
    check(state.box==='intact'||['long','replace','day','tick'].includes(kind),'The pack is unavailable.');
    const s=copy(state),id=c.card,g=p.subclass;
    let cost='free',effect={};
    if(kind!=='tick'&&kind!=='day')s.latest=[];
    switch(kind){
      case 'draw':
        draw(s,p,c.count);cost='bonus';break;
      case 'force':
        check(s.forced<forceLimit(p)&&s.hand.length<handSize(p.level),'Cannot force another card.');
        remove(s.deck,id);s.hand.push(id);s.forced++;shuffle(s);cost='action';break;
      case 'discard':
        remove(s.hand,id);
        if(plain(id)){
          if(g==='mau')s.discard.unshift(id);
          else s.discard.push(id);
        }
        break;
      case 'cast':
        ({cost,effect}=cast(s,p,c));break;
      case 'misdirect':
        check(p.level>=2&&['Deception','Sleight of Hand'].includes(c.skill));
        effect.skill=c.skill;cost='bonus';break;
      case 'equivocate':
        check(state.latest.includes(id)&&s.deck.length&&!s.equivocated);
        s.choice=[id,s.deck.pop()];s.equivocated=true;break;
      case 'luck':
        check(p.level>=3&&!s.equivocated);
        s.equivocated=true;effect.additionalResult=true;break;
      case 'close':
      case 'choose': {
        if(kind==='close'&&!s.choice.length)break;
        const keep=kind==='close'?s.choice[0]:id;
        check(s.choice.includes(keep));
        const [first,other]=s.choice;
        s.hand[s.hand.indexOf(first)]=keep;
        s.deck.splice(random(s,s.deck.length+1),0,keep===first?other:first);
        s.choice=[];break;
      }
      case 'short':
      case 'long':
        effect=rest(s,p,c);cost='rest';break;
      case 'day':
        s.stacked=false;cost='trigger';break;
      case 'hit':
        check(g==='blackjack');
        effect=hit(s,c);cost='trigger';break;
      case 'blackjack':
        check(g==='blackjack'&&s.blackjack>0);
        s.blackjack=0;effect={nat:20,bonus:1};break;
      case 'tick':
        check(int(c.seconds,0,Number.MAX_SAFE_INTEGER));
        s.blackjack=Math.max(0,s.blackjack-c.seconds);cost='trigger';break;
      case 'transfer':
        check(s.kitty&&token(c.holder)&&s.kitty.holder!==c.holder);
        s.kitty.holder=c.holder;break;
      case 'activate':
        check(s.kitty&&s.kitty.holder===c.holder);
        effect={...s.kitty,cantripLevel:s.kitty.level,exhaustion:0};
        s.discard.push(s.kitty.card);s.kitty=null;cost='action';break;
      case 'destroy':
        Object.assign(s,reset(s.owner,s.rng));s.box='destroyed';cost='trigger';break;
      case 'replace':
        check(s.box==='destroyed');
        s.box='replaced';effect={gold:50*maximum(p.level),seconds:7200*maximum(p.level)};
        cost='rest';break;
    }
    validate(s,p);
    return {state:s,cost,effect};
  }
  return Object.freeze({create,validate,view,available,label,slot,step,winning,handSize,maximum});
})();
