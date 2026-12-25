// Public, disposable two-member scenes. The tests submit only regenerated
// reader choices, never raw pack commands or a caller-supplied spell price.
'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {Characters:C,TarocchiDeck44:D,ExpandedClasses44:X}=require('../campaign/game-runtime.cjs');
const E=require('../campaign/dm-house-events43.cjs');
const powers=require('../campaign/session-powers43.cjs');
const P=powers.create(E,{
  adjacent:s=>!s.closed,
  targets:(s,k,id)=>!s.hidden&&['mage-hand','detect-magic'].includes(id)?[{label:'Public item',key:'public'}]:[],
  apply(s,k,id,key,rows){
    if(s.veto||key!=='public')return false;
    E.effect(rows,'observe.'+id,k,[k],'Public inspection.');
    return true;
  }
});
const K=C.creator2,copy=structuredClone;
function scene(changes={},game,level=1,partner='tarocchi',seed=248){
  const d=K.defaults('tarocchi');
  const hero=K.adjust({...d,picks:{...d.picks,...changes}});
  const s=E.start({inventory:{entry:'road'}},{play:'a'.repeat(32),seed,
    partyBuild:K.party(hero,{...K.defaults(partner),name:'Other'})});
  s.members.hero.position=[1,0,0];s.members.ally.position=[1,1,0];
  s.members.ally.light={kind:'test',until:99999};
  for(let next=2;next<=level;next++){
    const a=s.sheets.hero,picks=C.growth.options(a,next,{'growth-subclass':[game]}).picks;
    s.sheets.hero=C.growth.apply(a,{level:next,picks});
  }
  return s;
}
function offers(s){
  const before=copy(s),rows=[];
  P.options(s,(...args)=>{
    assert.equal(args.length,4);
    const [op,key,label,verb]=args;
    rows.push({op,key,label,verb,mode:null});
  });
  assert.deepEqual(s,before);
  assert(!/\b(?:rng|seed|deck)\b/i.test(JSON.stringify(rows)));
  return rows;
}
const find=(s,id,match={})=>offers(s).find(c=>c.key.id===id&&Object.entries(match).every(([k,v])=>c.key[k]===v));
function refuse(s,c){
  const before=copy(s),rows=[];
  assert.throws(()=>P.perform(s,c,rows));
  assert.deepEqual(s,before);assert.deepEqual(rows,[]);
}
function use(s,id,match){
  const c=find(s,id,match);assert(c,id);
  const rows=[],cold=JSON.parse(JSON.stringify(s)),again=[];
  P.perform(s,c,rows);P.perform(cold,JSON.parse(JSON.stringify(c)),again);
  assert.deepEqual(again,rows);assert.deepEqual(cold,s);
  C.profile(s.sheets[s.actor]);
  return rows;
}
function select(s,card,ace=false){
  use(s,ace?'cards-ace-menu':'cards-force-menu');
  use(s,'cards-rank',{rank:Math.floor(card/4)});
  use(s,ace?'cards-ace':'cards-force',{card});
  if(!ace)use(s,'cards-select',{card});
}
const raw=s=>s.sheets[s.actor].cards;
const view=s=>D.view(raw(s),X.profile(C.profile(s.sheets[s.actor])));

test('rank and suit menus never disclose draw order or reserve the selected card',()=>{
  const s=scene(),other=copy(s),initial=copy(s);
  K.seedPack(other.sheets.hero,25);
  assert.notDeepEqual(raw(s).deck,raw(other).deck);
  assert.deepEqual(offers(s),offers(other));
  assert(!E.lights(s,'hero').some(([k])=>k==='magic'));
  assert.throws(()=>E.ignite(s,'hero','magic'));
  assert(!find(s,'light'));assert(!find(s,'prestidigitation'));
  for(const state of [s,other])use(state,'cards-force-menu');
  assert.deepEqual(offers(s),offers(other));
  assert.equal(offers(s).filter(c=>c.key.id==='cards-rank').length,13);
  use(s,'cards-rank',{rank:8});
  assert.equal(offers(s).filter(c=>c.key.id==='cards-force').length,4);
  use(s,'cards-ranks');use(s,'cards-cancel');
  assert.deepEqual(s,initial);
  select(s,32);
  assert.equal(view(s).force,3);assert.equal(s.clock,6);
  const paid=find(s,'light');
  const corrupt=copy(paid);corrupt.key.payment.card=33;refuse(s,corrupt);
  use(s,'cards-cancel');refuse(s,paid);
  assert.deepEqual(view(s).hand,[32]);
  use(s,'cards-select',{card:32});use(s,'cards-discard');
  assert.deepEqual(view(s).discard,[32]);assert.equal(s.clock,6);
  use(s,'cards-force-menu');use(s,'cards-rank',{rank:8});assert(!find(s,'cards-force',{card:32}));
});

test('draw count, hand limit, other seat and pending choice never create a free cast',()=>{
  const s=scene(),ally=copy(s.sheets.ally);
  const rows=use(s,'cards-draw',{count:2});
  assert.deepEqual(rows[0].audience,['hero']);
  assert.deepEqual([view(s).hand.length,view(s).remaining,s.clock],[2,50,6]);
  assert(!find(s,'cards-draw',{count:4}));
  use(s,'cards-draw',{count:3});
  assert(!find(s,'cards-draw'));assert(!find(s,'cards-force-menu'));
  use(s,'cards-select',{card:view(s).hand[0]});
  const c=find(s,'light'),before=copy(raw(s));
  for(const state of [{actor:'ally'},{pending:c},{fight:{}},{withdrawn:true},{pursuit:{}}])
    refuse({...s,...state},c);
  const forged=copy(c);delete forged.key.payment;refuse(s,forged);
  assert.deepEqual(raw(s),before);
  use(s,'light');refuse(s,c);
  assert.deepEqual([s.members.hero.light.kind,view(s).hand.length,s.clock],['magic',4,18]);
  assert.deepEqual(s.sheets.ally,ally);
  assert(powers.describe(s,'hero').some(t=>t.startsWith('Hand · ')));
  s.actor='ally';use(s,'cards-draw',{count:1});
  assert.deepEqual([view(s).hand.length,s.sheets.hero.cards.hand.length],[1,4]);
});

test('resistance and both light-producing cantrips consume exactly one owned card',()=>{
  for(const id of ['resistance','produce-flame','prestidigitation']){
    const s=scene({'class-cantrips':['light','message','mage-hand',id]});
    assert(!find(s,id));select(s,0);
    const c=find(s,id);assert.match(c.label,/Play 2♦/);
    use(s,id);refuse(s,c);
    assert.deepEqual(view(s).discard,[0]);
    if(id==='resistance')assert.equal(powers.aids(s)[0].id,id);
    else assert.equal(s.members.hero.light.kind,id==='produce-flame'?id:'candle');
  }
});

test('a paid Message needs a visible, adjacent partner and preserves the free immediate reply',()=>{
  const s=scene({'class-cantrips':['light','message','mage-hand','resistance']});
  assert(!find(s,'message'));select(s,1);
  const c=find(s,'message');assert(c);
  refuse({...s,closed:true},c);
  use(s,'message');assert.deepEqual(view(s).discard,[1]);
  s.actor='ally';s.revision+=3;
  use(s,'message-reply');
  assert.equal(s.clock,12);assert.equal(view(s).remaining,52);
  assert(!find(s,'message-reply'));
});

test('Mage Hand and Detect Magic spend only on an approved first cast',()=>{
  for(const [id,card,follow] of [['mage-hand',1,'move'],['detect-magic',32,'inspect']]){
    const s=scene({'class-cantrips':['light','mage-hand','resistance','message'],
      'class-known':['detect-magic','cure-wounds']});
    assert(!find(s,id));select(s,card);
    const c=find(s,id);assert(c);assert(c.key.payment);
    refuse({...s,hidden:true},c);refuse({...s,veto:true},c);
    use(s,id);refuse(s,c);
    assert.deepEqual(view(s).discard,[card]);assert.deepEqual(s.sheets.hero.slots,[0,0,0]);
    assert.equal(find(s,id).key.method,follow);
    use(s,id);assert.deepEqual(view(s).discard,[card]);
  }
});

test('only unlocked ranks restore HP and refill or empty a real waterskin',()=>{
  const s=scene({'class-known':['cure-wounds','create-or-destroy-water']},'poker',3);
  s.sheets.ally.hp-=3;
  select(s,40);assert(!find(s,'cure-wounds'));assert(!find(s,'create-or-destroy-water'));
  use(s,'cards-cancel');select(s,36);
  const heal=find(s,'cure-wounds');
  assert.equal(heal.key.amount,2);
  const forged=copy(heal);forged.key.amount=3;refuse(s,forged);
  refuse({...s,closed:true},heal);
  assert.equal(use(s,'cure-wounds').at(-1).data.rolls.length,2);
  assert.equal(s.sheets.ally.hp,C.profile(s.sheets.ally).maxHp);
  for(const mode of ['destroy','create']){
    select(s,mode==='destroy'?32:33);
    use(s,'create-or-destroy-water',{mode});
    assert.equal(s.members.hero.equipment.water,mode==='destroy'?0:1);
  }
  assert.deepEqual(view(s).discard,[36,32,33]);
});

test('Identify still needs a pearl, an active spell and one minute, and cannot use Ace',()=>{
  const picks={'class-known':['identify','detect-magic'],'gear-mode':['funds'],
    ...K.rollFunds('tarocchi',()=>4),'gear-buy-1':['pearl-100']};
  const s=scene(picks,'poker',5);
  s.buffs=[{spell:'longstrider',caster:'ally',target:'hero',left:600}];
  select(s,32,true);assert(!find(s,'identify'));use(s,'cards-cancel');
  select(s,32);const cmd=find(s,'identify');assert(cmd);
  const missing=copy(s);missing.members.hero.spentGrant='hero-pearl-100';
  refuse(missing,cmd);refuse({...s,buffs:[]},cmd);
  use(s,'identify');assert.equal(s.clock,66);
  assert.deepEqual(view(s).discard,[32]);assert.deepEqual(s.sheets.hero.slots,[0,0,0]);
  assert.equal(view(s).ace,1);
});

test('Equivocation costs one use and only offers the revealed pair',()=>{
  const s=scene({},'blackjack',3);
  use(s,'cards-draw',{count:2});const card=view(s).hand[0];
  use(s,'cards-select',{card});use(s,'cards-equivocate');
  const pair=view(s).choice;
  assert.deepEqual(offers(s).map(c=>c.key.card),pair);
  assert.equal(pair.length,2);
  use(s,'cards-choose',{card:pair[1]});
  assert.equal(view(s).remaining,50);assert.equal(view(s).hand[0],pair[1]);
  use(s,'cards-select',{card:pair[1]});
  assert(!find(s,'cards-equivocate'));assert.equal(s.clock,6);
});

test('Ace is paid only after a successful cast and Mau advertises exhaustion and upcasting',()=>{
  const s=scene({},'mau',5);
  s.sheets.ally.hp-=3;
  select(s,36,true);
  const cmd=find(s,'cure-wounds');assert.equal(cmd.key.amount,3);
  refuse({...s,closed:true},cmd);
  assert.equal(view(s).ace,1);
  use(s,'cure-wounds');assert.equal(view(s).ace,0);
  assert.deepEqual(view(s).discard,[36]);assert.equal(view(s).remaining,51);
  assert(!find(s,'cards-ace-menu'));
  select(s,1);
  assert.match(find(s,'light').label,/exhaustion/);
  const worn=copy(s),a=worn.sheets.hero,max=C.profile(a).maxHp;
  K.setFatigue(a,3);worn.members.hero.exhaustion=3;
  const drained=copy(worn),lost=copy(worn);
  drained.members.hero.drain=2;drained.sheets.hero.hp-=2;
  use(drained,'light');assert.equal(drained.sheets.hero.hp,Math.floor(max/2)-2);
  lost.members.hero.drain=Math.floor(max/2);lost.sheets.hero.hp=1;
  assert(!find(lost,'light'));
  use(worn,'light');assert.equal(worn.members.hero.exhaustion,4);
  assert.equal(a.cardFatigue,4);assert.equal(a.hp,Math.floor(max/2));
  use(s,'light');assert.equal(s.members.hero.exhaustion,1);
  assert.equal(s.sheets.hero.cardFatigue,1);
});

test('a Kitty transfers only on a confirmed edge, then uses the holder’s reach and the original casting modifier',()=>{
  const s=scene({},'spades',3,'fighter');
  select(s,36);
  const a=s.sheets.hero,other=s.sheets.ally;
  other.hp=1;
  use(s,'cards-store',{spell:'cure-wounds'});
  assert.equal(other.hp,1);assert.equal(s.clock,12);
  assert.equal(a.cards.kitty.holder,'hero');
  assert.deepEqual(a.cards.discard,[]);
  const pass=find(s,'cards-pass');
  refuse({...s,closed:true},pass);
  const far=copy(s);far.members.ally.position=[1,3,0];refuse(far,pass);
  use(s,'cards-pass');refuse(s,pass);
  assert.equal(s.clock,12);
  assert.equal(a.cards.kitty.holder,'ally');
  assert(!find(s,'cure-wounds'));
  s.actor='ally';
  const fromCaster=copy(s);fromCaster.sheets.hero.hp--;
  const target=find(fromCaster,'cure-wounds',{target:'hero'});
  assert(target);refuse({...fromCaster,closed:true},target);
  s.members.ally.position=[1,3,0];assert(!find(s,'cards-pass'));
  const c=find(s,'cure-wounds');
  assert.equal(c.key.target,'ally');assert.equal(c.key.amount,2);
  assert.match(c.label,/Kitty/);
  const wrong=copy(c);wrong.key.payment.owner='ally';refuse(s,wrong);
  const {rolls}=use(s,'cure-wounds').at(-1).data;
  const p=C.profile(a);
  assert.equal(other.hp,Math.min(C.profile(other).maxHp,1+rolls[0]+rolls[1]+p.mods[p.casting]));
  assert.equal(a.cards.kitty,null);
  assert.deepEqual(a.cards.discard,[36]);assert.equal(s.clock,18);
  refuse(s,c);
});

test('stored utility effects are delayed, consumed once by the holder and preserve the holder’s slots',()=>{
  for(const spell of ['light','produce-flame','resistance','mage-hand','message','prestidigitation',
    'detect-magic','identify','create-or-destroy-water']){
    const level=X.spells.findIndex(l=>l.includes(spell));
    const picks=level?{'class-known':[spell,'cure-wounds']}:
      {'class-cantrips':[spell,'chill-touch','ray-of-frost','shocking-grasp']};
    if(spell==='identify')Object.assign(picks,{'gear-mode':['funds'],
      ...K.rollFunds('tarocchi',()=>4),'gear-buy-1':['pearl-100']});
    const s=scene(picks,'spades',3,'fighter');
    select(s,32);
    const member=copy(s.members.ally),a=s.sheets.hero,slots=copy(s.sheets.ally.slots);
    use(s,'cards-store',{spell});
    assert.deepEqual(s.members.ally,member);
    assert.equal(s.clock,spell==='identify'?66:12);
    assert.equal(a.cards.kitty.spell,spell);
    use(s,'cards-pass');s.actor='ally';
    s.members.hero.light={kind:'torch',until:3600};s.members.ally.light=null;
    s.buffs=[{spell:'longstrider',caster:'hero',target:'ally',left:600}];
    assert(powers.describe(s,'ally').some(l=>l.includes('Kitty')));
    const cmd=find(s,spell);
    assert(cmd,spell);assert.equal(cmd.key.payment.holder,'ally');
    use(s,spell);refuse(s,cmd);
    if(spell==='resistance')assert.equal(powers.aids(s)[0].caster,'ally');
    if(spell==='detect-magic')assert.equal(s.senses[0].caster,'ally');
    if(spell==='mage-hand'){
      use(s,'mage-hand',{method:'move'});
      E.tick(s,60,[]);
      assert(!find(s,'mage-hand'));
    }
    if(spell==='light'||spell==='produce-flame')assert(s.members.ally.light);
    assert.deepEqual(s.sheets.ally.slots,slots);
    assert.equal(a.cards.kitty,null);assert.deepEqual(a.cards.discard,[32]);
  }
});

test('replacing a stored card revokes the earlier holder’s offer without an extra cast',()=>{
  const s=scene({},'spades',3,'fighter');
  select(s,32);use(s,'cards-store',{spell:'light'});use(s,'cards-pass');
  s.actor='ally';s.members.ally.light=null;
  const old=find(s,'light');assert(old);
  s.actor='hero';select(s,33);
  assert.match(find(s,'cards-store',{spell:'light'}).label,/Replaces/);
  use(s,'cards-store',{spell:'light'});
  assert.deepEqual(view(s).discard,[32]);
  s.actor='ally';refuse(s,old);
  assert(!find(s,'light'));
});

test('offensive Kitty cards can be passed but never fire on an exploration target',()=>{
  const B=require('../campaign/dm-house-battle43.cjs');
  for(const [spell,card,slot] of [['ray-of-frost',0,0],['magic-missile',36,2]]){
    const s=scene({},'spades',3,'fighter',1);
    select(s,card);
    if(!slot)assert(!find(s,'cards-store',{spell:'magic-missile'}));
    assert.match(find(s,'cards-store',{spell}).label,/Battle only/);
    use(s,'cards-store',{spell});
    assert.match(find(s,'cards-pass').label,/Battle only/);
    use(s,'cards-pass');s.actor='ally';
    const kitty=s.sheets.hero.cards.kitty;
    assert.deepEqual([kitty.holder,kitty.spell,kitty.card,kitty.slot],['ally',spell,card,slot]);
    assert(powers.describe(s,'ally').some(l=>l.includes('Battle only')));
    assert(!offers(s).some(c=>c.key.payment?.kitty));
    assert.equal(s.dice,0);
    // In a subsequent public encounter, the original caster is absent.
    s.members.hero.place='elsewhere';
    const f=s.fight={id:'fixture',place:'road',party:['ally'],hp:[80],origins:[]};
    const stat={dex:0,ac:8,label:'Trial',resist:[],immune:[]};
    B.create(s,f,stat);assert.equal(f.order[0],'ally');
    const actions=[],rows=[];
    B.options(s,stat,(_,key)=>actions.push(key));
    const action=actions.find(c=>c.action==='activate-kitty');assert(action);
    assert.throws(()=>B.advance(s,f,stat,{...action,owner:'ally'},rows));
    B.advance(s,f,stat,action,rows);
    const hit=rows.find(e=>e.cause==='attack').data;
    assert.equal(hit.type,slot?'force':'cold');
    assert.equal(hit.amount,slot?8:6);
    assert.equal(f.hp[0],80-hit.amount);
    assert.equal(s.sheets.hero.cards.kitty,null);assert(f.used);
    assert.throws(()=>B.advance(s,f,stat,action,rows));
  }
});
