'use strict';
const aid=require('./session-aid43.cjs');
const psiWards=()=>Object.hasOwn(C.creator2.classes,'mystic')?require('./mystic10/powers-rules.cjs').titles:{};
const {isDeepStrictEqual:equal}=require('node:util');
const {Characters:C,TarocchiDeck44:D,ExpandedClasses44:X}=require('./game-runtime.cjs');
const {check,fields,integer}=require('./rules-expansion/record.cjs');
const {quiet,restAllowed}=require('./dm-house-lifecycle43.cjs');
const party=['hero','ally'],span={short:3600,long:28800};
const other=k=>k==='hero'?'ally':'hero';
const natural='natural-recovery',arcane='arcane-recovery';
const sign=n=>n>=0?'+'+n:String(n);
const current=(s,k)=>aid.read(s,k).hp;
const classFatigue=a=>a.pugilist?.exhaustion??a.cardFatigue??0;
const pack=a=>a.creator===2&&a.cls==='tarocchi';
const packProfile=a=>X.profile(C.profile(a));
const euchreSeats=s=>[s.actor,other(s.actor)].filter(k=>{
  const a=s.sheets[k];
  return pack(a)&&a.subclass==='euchre'&&a.cards.box!=='destroyed';
});

// Only the owner's discards participate. Group Kings by color and exclude
// Aces. A second menu limits each rank to at most 15 nonempty subsets.
function stacks(a){
  const groups=new Map();
  if(!pack(a))return groups;
  const v=D.view(a.cards,packProfile(a));
  if(!v.stack||v.box!=='intact'||v.choice.length)return groups;
  for(const card of v.discard.sort((x,y)=>x-y)){
    if(card>=48)continue;
    const rank=card<44?D.label(card).slice(0,-1):card<46?'Red Kings':'Black Kings';
    if(!groups.has(rank))groups.set(rank,[]);
    groups.get(rank).push(card);
  }
  return groups;
}
function stackOptions(a,q,offer){
  const groups=stacks(a);
  const apply=cards=>offer('stack','Stack the Deck · Return '+cards.map(D.label).join(' ')+' · 1 use',{cards});
  if(q.stackRank!==undefined){
    const group=groups.get(q.stackRank);
    if(group?.length>1){
      for(let mask=(1<<group.length)-1;mask>0;mask--)apply(group.filter((_,i)=>mask&(1<<i)));
      offer('stack-back','Back to recovery');
    }
    return true;
  }
  for(const [rank,cards] of groups){
    if(cards.length===1)apply(cards);
    else offer('stack-rank','Stack the Deck · Choose from '+cards.map(D.label).join(' '),{rank});
  }
  return false;
}

// Configuring Euchre costs no time. Only the confirmed interval can
// exchange whole ranks for temporary HP, and only after it completes.
function euchreOptions(s,q,push){
  const seats=euchreSeats(s),k=seats[q.turn];
  if(!k||!party.every(id=>{
    const r=q.ranks?.[id];
    return Array.isArray(r)&&r.length<=(seats.includes(id)?7:0)&&
      [...r].every((n,i)=>integer(n,2,8)&&(!i||n>r[i-1]));
  }))return;
  const a=s.sheets[k],ranks=q.ranks[k].slice();
  const {tempHp}=D.step(a.cards,packProfile(a),{kind:'long',ranks}).effect;
  const offer=(id,text,details={})=>push('rest',{kind:'long',at:q.at,id,owner:k,step:q.step,...details},
    a.name+' · Euchre · '+text,'ability');
  for(let rank=2;rank<=8;rank++)
    offer('euchre-rank',(ranks.includes(rank)?'Restore':'Remove')+' all four '+rank+'s',{rank});
  const total=(ranks.length?'Remove '+ranks.join(', '):'Keep all ranks')+' · '+tempHp+' temp HP';
  if(q.turn+1<seats.length)offer('euchre-next',total+' · Next '+s.sheets[seats[q.turn+1]].name,{ranks});
  else offer('euchre-rest',total+' · Long rest · 8 hours',{ranks});
  if(q.turn)offer('euchre-back','Back to '+s.sheets[seats[0]].name);
  offer('euchre-cancel','Cancel · No rest');
}

// 2014 Basic Rules, Adventuring / Resting. Each Hit Die is optional
// after seeing the preceding roll. Slot recovery is one selection.
// https://rpg.stackexchange.com/questions/77485/
// https://rpg.stackexchange.com/questions/93132/
function slots(s,k,offer){
  const a=s.sheets[k],m=s.members[k],p=C.profile(a);
  const wizard=a.cls==='wizard'&&a.recovery>0&&m.equipment.book>0&&
    a.inventory.some(i=>i.type==='book'&&i.id!==m.spentGrant&&i.quantity>0);
  if(!wizard&&!a.resources[natural])return;
  const id=wizard?arcane:natural,title=wizard?'Arcane Recovery':'Natural Recovery';
  const budget=Math.ceil(a.level/2);
  for(let second=0;second<=p.maxSlots[1]-a.slots[1];second++){
    for(let first=0;first<=p.maxSlots[0]-a.slots[0];first++){
      if(first+second===0||first+2*second>budget)continue;
      const text=[first&&first+' × level 1',second&&second+' × level 2'].filter(Boolean).join(', ');
      offer(id,title+' · '+text+' · 1 use',{recover:[first,second,0]});
    }
  }
  // Preserve the order and identities of every previously offered allocation.
  if(budget>=3&&p.maxSlots[2]>a.slots[2])
    offer(id,title+' · 1 × level 3 · 1 use',{recover:[0,0,1]});
}
function reducer(E,permission){
  const mindSaves={wis:'Wisdom',str:'Strength',dex:'Dexterity',con:'Constitution',cha:'Charisma'};
  function mindSeats(s){
    return [s.actor,other(s.actor)].filter(k=>{
      const a=s.sheets[k];
      return a.cls==='mystic'&&a.level>=4&&C.profile(a).mystic.features.includes('strength-of-mind');
    });
  }
  // Offer a replacement only after the interval and regular recovery choices
  // finish. A second Mystic receives a separate, independent selection.
  function afterRest(s,rest){
    delete s.restChoices;
    if(mindSeats(s).length)s.restChoices={kind:'mind',rest,first:s.actor,place:s.members[s.actor].place,
      at:s.clock,turn:0,step:0};
  }
  function permitted(s,kind){
    // Check the interval policy first, even for a purported continuation.
    if(permission(s,kind)!==true||!party.includes(s.actor)||(permission!==restAllowed&&!quiet(s)))return false;
    const place=s.members[s.actor].place;
    return party.every(k=>{
      const m=s.members[k],a=s.sheets[k];
      return a.id===k&&a.creator===2&&integer(a.level,1,5)&&m.status==='alive'&&
        (kind!=='short'||!pack(a)||a.cards.box==='intact'&&!a.cards.choice.length)&&
        !m.fallen&&!m.emerged&&place===m.place&&!a.dead&&integer(current(s,k),1,aid.read(s,k).maxHp);
    });
  }
  function duration(s,kind){
    // Authored downtime includes waiting before the next eligible night.
    const interval=s.journey?.restInterval;
    return kind==='long'&&interval&&s.lastLong!==undefined?Math.max(span.long,s.lastLong+interval-s.clock):span[kind];
  }
  function ready(s,kind){
    return permitted(s,kind)&&integer(s.clock,0,Number.MAX_SAFE_INTEGER-duration(s,kind));
  }
  function options(s,push){
    const q=s.restChoices;
    if(q){
      if(q.at!==s.clock||q.first!==s.actor||q.place!==s.members[s.actor].place||
        !integer(q.turn,0,1)||!integer(q.step,0,Number.MAX_SAFE_INTEGER-1))return;
      if(q.kind==='mind'){
        if(!Object.hasOwn(span,q.rest)||!permitted(s,q.rest))return;
        const owner=mindSeats(s)[q.turn];
        if(!owner)return;
        for(const [save,label] of Object.entries(mindSaves))push('rest',
          {kind:q.rest,id:'strength-of-mind',owner,at:q.at,step:q.step,save},
          s.sheets[owner].name+' · Strength of Mind · '+(save==='wis'?'Keep Wisdom':'Replace Wisdom with '+label),'ability');
        return;
      }
      if(q.kind==='long'?!ready(s,'long'):q.kind!==undefined||!permitted(s,'short'))return;
      if(q.kind==='long')return euchreOptions(s,q,push);
      const k=q.turn?other(q.first):q.first,a=s.sheets[k],p=C.profile(a);
      const offer=(id,label,details={})=>push('rest',
        {kind:'short',at:q.at,id,owner:k,step:q.step,...details},a.name+' · '+label,'ability');
      if(stackOptions(a,q,offer))return;
      if(a.hitDice&&current(s,k)<aid.read(s,k).maxHp)offer('die','Spend 1 Hit Die · 1d'+p.hitDie+sign(p.mods.con)+' HP');
      slots(s,k,offer);
      offer('finish',q.turn?'Finish short rest':'Finish · Next '+s.sheets[other(k)].name);
      return;
    }
    for(const kind of ['short','long']){
      if(!ready(s,kind))continue;
      const long=kind==='long';
      const names=party.map(k=>s.sheets[k].name).join(' + ');
      const wait=duration(s,kind)-span[kind];
      const text=long?'Long rest · 8 hours · '+names+(wait?' · Wait '+Math.ceil(wait/60)+' min first':''):
        'Short rest · 1 hour · '+names+' · Choose recovery afterward';
      push('rest',{kind,at:s.clock,id:'begin',owner:s.actor},text,'ability');
      if(long&&euchreSeats(s).length)push('rest',{kind,at:s.clock,id:'euchre',owner:s.actor},
        'Long rest · Choose Euchre ranks first · 8 hours','ability');
    }
  }
  function interval(s,kind,rows,ranks={}){
    const start=s.clock,end=start+duration(s,kind),first=s.actor,place=s.members[first].place;
    const before=party.map(k=>current(s,k));
    // Advance only to the next actual event. The clock owns expiry and
    // witnesses. An event can remove authorization without ending combat
    // or exposing its cause. Elapsed time survives an interrupted interval.
    while(s.clock<end){
      let at=end;
      const due=t=>{if(t>s.clock&&t<at)at=t};
      due(s.delays?.[0]?.at);
      for(const row of s.aid?.sources||[])if(!row.waiting)due(row.until);
      const bonuses=party.map(k=>aid.read(s,k).bonus);
      for(const k of party){
        due(s.members[k].light?.until);
        s.members[k].immune?.forEach(due);
      }
      const from=s.clock;
      // A scheduled Dig Deep expiry may lower the maximum HP. Only
      // allow the exact cap change, never ignore unrelated damage.
      const expiring=party.map(k=>{
        const p=s.sheets[k].pugilist;
        return p?.deep>0&&p.deep<=at-from&&p.exhaustion===3;
      });
      E.tick(s,at-from,rows);
      check(integer(s.clock,from,at));
      // Only the change in strongest Aid counts, never the full sum of
      // expiring sources. A collapse still fails the quiet interval below.
      for(const [i,k] of party.entries()){
        const {bonus,maxHp}=aid.read(s,k);
        if(expiring[i]&&s.sheets[k].pugilist.exhaustion===4)
          before[i]=Math.min(before[i],maxHp+bonuses[i]-bonus);
        before[i]+=bonus-bonuses[i];
      }
      if(s.clock!==at||s.actor!==first||s.members[first].place!==place||
          party.some((k,i)=>current(s,k)!==before[i])||!permitted(s,kind)){
        E.effect(rows,'rest.interrupted',first,[first],'Rest interrupted. No recovery granted.',
          {kind,start,elapsed:s.clock-start});
        return;
      }
    }
    if(require('./session-extended-buffs.cjs').rest(s)){
      E.tick(s,0,rows);
      // Expiry at the boundary can cause ordinary Aid collapse. Never
      // turn that loss into recovery or allow a dead member to rest.
      if(!permitted(s,kind)){
        E.effect(rows,'rest.interrupted',first,[first],'Rest interrupted. No recovery granted.',
          {kind,start,elapsed:s.clock-start});
        return;
      }
      for(const [i,k] of party.entries())before[i]=current(s,k);
    }
    const long=kind==='long';
    const restored=party.map(k=>{
      const a=s.sheets[k],next=long?C.longRest(a,undefined,{ranks:ranks[k]||[]}):C.shortRest(a);
      // Poker and Stack must shuffle together exactly once. Keep the original
      // pack until the seat selects a subset or finishes without spending it.
      if(!long&&pack(a)&&a.cards.poker.length&&stacks(a).size)next.cards=a.cards;
      // Apply drain and any remaining Aid only after installing the new sheet.
      C.profile(next);
      return next;
    });
    for(const [i,k] of party.entries()){
      const prior=classFatigue(s.sheets[k]),m=s.members[k];
      // Keep any exhaustion imposed independently by the room.
      if(long&&prior)m.exhaustion=Math.max(0,(m.exhaustion||0)-prior)+classFatigue(restored[i]);
      const psi=restored[i].cls==='mystic'?require('./mystic10/n109-pools.cjs').rest(s.sheets[k],restored[i],long):0;
      s.sheets[k]=restored[i];
      aid.write(s,k,long?aid.read(s,k).maxHp:before[i]);
      const hp=current(s,k)-before[i];
      if(pack(restored[i]))delete m.cardMenu;
      E.effect(rows,'rest.'+kind,k,[k],restored[i].name+(long?' · Long rest · 8 hours':' · Short rest · 1 hour')+
        (hp?' · '+hp+' HP restored':'')+(long&&restored[i].cardTemp?' · '+restored[i].cardTemp+' temp HP':'')+
        (psi?' · '+psi+' psi restored':'')+'.',{start,end,hp,...(psi?{psi}:{})});
    }
    if(long){
      s.lastLong=end;
      if(s.buffs){
        const list=s.buffs.filter(v=>v.spell!=='dark-ones-blessing'&&!Object.hasOwn(psiWards(),v.spell));
        if(list.length)s.buffs=list;else delete s.buffs;
      }
      afterRest(s,kind);
    }else s.restChoices={at:end,place,first,turn:0,step:0};
  }
  function perform(s,c,rows){
    fields(c,['op','key'],['label','verb','mode']);
    check(c.op==='rest'&&(c.verb===undefined||c.verb==='ability')&&c.mode==null);
    let label;
    options(s,(op,key,text)=>{if(equal(c.key,key))label=text});
    check(label!==undefined&&(c.label===undefined||c.label===label));
    const {kind,id,owner:k,recover}=c.key;
    if(id==='begin')return interval(s,kind,rows);
    if(id==='euchre'){
      s.restChoices={kind,at:s.clock,first:k,place:s.members[k].place,turn:0,step:0,ranks:{hero:[],ally:[]}};
      return E.effect(rows,'rest.euchre',k,[k],label+'.',{at:s.clock});
    }
    const a=s.sheets[k],q=s.restChoices,data={at:q.at,step:q.step++};
    if(id==='strength-of-mind'){
      const {save}=c.key;
      if(save!=='wis')a.strengthOfMind={rest:kind,completed:true,save};
      data.save=save;
      if(++q.turn>=mindSeats(s).length)delete s.restChoices;
    }else if(kind==='long'){
      if(id==='euchre-rank'){
        const {rank}=c.key,r=q.ranks[k];
        q.ranks[k]=r.includes(rank)?r.filter(n=>n!==rank):[...r,rank].sort((x,y)=>x-y);
      }else if(id==='euchre-next')q.turn++;
      else if(id==='euchre-back')q.turn--;
      else{
        delete s.restChoices;
        if(id==='euchre-rest')return interval(s,kind,rows,q.ranks);
        check(id==='euchre-cancel');
      }
    }else if(id==='stack-rank')q.stackRank=c.key.rank;
    else if(id==='stack-back')delete q.stackRank;
    else if(id==='stack'){
      a.cards=C.shortRest(a,{cards:c.key.cards}).cards;
      delete q.stackRank;
    }else if(id==='finish'){
      if(pack(a)&&a.cards.poker.length)a.cards=C.shortRest(a).cards;
      if(q.turn)afterRest(s,kind);else q.turn=1;
    }else if(id==='die'){
      // Creator shortRest stops rolling at the permanent sheet limit.
      // The interval already refreshed class resources. Only spend the die.
      const p=C.profile(a);
      data.sides=p.hitDie;data.roll=E.die(s,p.hitDie);
      data.hp=aid.heal(s,k,Math.max(0,data.roll+p.mods.con));
      a.hitDice--;
      label+=' · Rolled '+data.roll+' · '+data.hp+' HP restored';
    }else{
      data.slots=recover.slice();
      if(id===arcane){
        const next=C.shortRest(a,{recover});
        a.recovery=next.recovery;a.slots=next.slots;
      }else{
        check(id===natural&&a.resources[natural]===1);
        a.resources[natural]=0;
        a.slots=a.slots.map((n,i)=>n+recover[i]);
      }
    }
    C.profile(a);
    E.effect(rows,'rest.'+id,k,[k],label+'.',data);
  }
  return {options,perform};
}
// Only a test harness can substitute a schedule at factory construction.
// Neither the event adapter nor the command can supply one in production.
const create=E=>reducer(E,restAllowed);
function forTests(E,permission){
  check(typeof permission==='function');
  return reducer(E,permission);
}
module.exports={create,forTests};
