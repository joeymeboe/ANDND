'use strict';
const aid=require('./session-aid43.cjs');
// The two present player characters can exchange a short, predefined line.
// These events never speak for an NPC, answer on a player's behalf, change
// travel mode or give either character an action on the other's turn.
const {isDeepStrictEqual:equal}=require('node:util');
const {Characters:C}=require('./game-runtime.cjs');
const {check,fields}=require('./rules-expansion/record.cjs');
const {quiet}=require('./dm-house-lifecycle43.cjs');
const lines={
  together:'Shall we stay together?',healing:'I need healing.',
  agree:'Yes, let’s stay together.',later:'Let’s decide later.',
  heard:'I heard you.',moment:'Give me a moment.'
};
const titles={telepathy:'Telepathy',message:'Message','message-reply':'Whisper back','awakened-mind':'Awakened Mind',
  'thieves-cant':'Thieves’ Cant',druidic:'Druidic'};
const language={'thieves-cant':'Thieves’ Cant',druidic:'Druidic'};
const instruments=['bagpipes','drum','dulcimer','flute','lute','lyre','horn','panflute','shawm','viol'];
const focus=['crystal','orb','rod','staff','wand'];
const able=(s,k)=>{
  const m=s.members[k];
  return m.status==='alive'&&s.sheets[k].hp>0&&!m.fallen&&!m.emerged&&!!m.position;
};
// Message requires ordinary material. A class focus cannot substitute
// for the component of a cantrip granted only by ancestry.
function canCast(a,p,m,payment){
  if(payment?.holder===a.id&&payment.spell==='message')return true;
  const learned=a.cantrips.includes('message');
  if(!learned&&!p.innate.includes('message'))return false;
  if(learned&&a.cls==='tarocchi')return payment?.slot===0&&payment.key.owner===a.id;
  const types=a.cls==='bard'?instruments:['wizard','sorcerer','warlock'].includes(a.cls)?focus:[];
  return a.inventory.some(item=>item.quantity>0&&item.id!==m.spentGrant&&
    (item.type==='components'||learned&&types.includes(item.type)));
}
// dm-house43 publishes the full history but detaches it on confirmation
// after reserving one revision. Bind both passes to the original offer.
const turn=s=>s.revision-(Object.hasOwn(s,'history')?0:1);
const positions=s=>[s.members.hero.position,s.members.ally.position];
// One six-second conversation beat. Cant needs four times as long.
// https://www.dndbeyond.com/sources/dnd/basic-rules-2014/classes
const duration=id=>id==='message-reply'?0:id==='thieves-cant'?24:6;
function create(E,close,mind,message,telepathy){
  function options(s,push,material,payment){
    const k=s.actor,t=k==='hero'?'ally':'hero';
    if(!quiet(s)||!able(s,k)||!able(s,t)||s.members[k].place!==s.members[t].place||
       !E.canSee(s,k)||!E.canSee(s,t))return;
    const nearby=close(s,k,t);
    if(!nearby&&typeof mind!=='function'&&typeof message!=='function'&&typeof telepathy!=='function')return;
    // The direction always starts with the original caster. A reply is
    // neither a new cast nor an authority to inspect the other direction.
    const within=(from,to)=>nearby||message?.(s,from,to)===true;
    const a=s.sheets[k],b=s.sheets[t],p=C.profile(a),other=C.profile(b),m=s.members[k];
    const common=p.languages.some(lang=>other.languages.includes(lang));
    const offer=(id,signal)=>{
      const cost=id==='message-reply'?'Same round · 0s':
        id==='message'?'Action · 6s · Switch next to reply':duration(id)+'s';
      const label=titles[id]+' · '+b.name+' · '+lines[signal]+' · '+cost;
      const witness=id==='telepathy'?{witness:E.tag([s.play,k,t,m.place,positions(s),a.name,b.name])}:{};
      push('ability',{id,target:t,signal,at:s.clock,turn:turn(s),...witness},label,'ability');
    };
    // A single optional reply within the cast's round. Only the immediate
    // control switch after offer + confirmation preserves this choice.
    // https://rpg.stackexchange.com/questions/168603/
    const q=s.whisper;
    if(q&&['together','healing'].includes(q.signal)&&q.from===t&&q.to===k&&
        q.turn===turn(s)&&q.at===s.clock&&q.place===m.place&&
        equal(q.positions,positions(s))&&common&&within(t,k)){
      for(const signal of q.signal==='together'?['agree','later']:['heard','moment'])
        offer('message-reply',signal);
    }
    const {hp,maxHp}=aid.read(s,k);
    const ask=id=>{
      offer(id,'together');
      if(hp<maxHp)offer(id,'healing');
    };
    if(common&&(material===true||payment)&&canCast(a,p,m,payment)&&within(k,t))ask('message');
    if(a.cls==='mystic'&&[2,3,4,5].includes(a.level)&&p.mystic?.features.includes('telepathy')&&
       (other.languages.length||other.mystic?.features.includes('telepathy'))&&telepathy?.(s,k,t)===true)
      ask('telepathy');
    // Awakened Mind sends in one direction. No shared language required.
    // https://rpg.stackexchange.com/questions/51575/
    if(p.features.includes('awakened-mind')&&other.languages.length&&
        (nearby||mind?.(s,k,t)===true))ask('awakened-mind');
    if(!nearby)return;
    for(const [id,lang] of Object.entries(language))
      if([p,other].every(x=>x.features.includes(id)&&x.languages.includes(lang)))ask(id);
  }
  function perform(s,c,rows,payment){
    fields(c,['op','key','label'],['verb','mode']);
    check(c.op==='ability'&&(c.verb===undefined||c.verb==='ability')&&
      (c.mode===undefined||c.mode===null));
    let approved=false;
    options(s,(_,key,label)=>{if(equal(key,c.key)&&label===c.label)approved=true},true,payment);
    check(approved);
    const k=s.actor,{id,target:t,signal}=c.key,seconds=duration(id);
    delete s.whisper;
    if(seconds)E.tick(s,seconds,rows);
    if(id==='message')s.whisper={from:k,to:t,signal,turn:turn(s)+3,at:s.clock,
      place:s.members[k].place,positions:structuredClone(positions(s))};
    const line=s.sheets[k].name+' · '+titles[id]+' · “'+lines[signal]+'”';
    E.effect(rows,'personal.'+id,t,[k,t],line,{actor:k,id,target:t,signal,seconds});
  }
  return {options,perform};
}
// Literal speech uses the existing questions only. No coded language,
// scripted answer, telepathy, custom words or new knowledge of a language.
function literal(s,speaker,listener){
  const from=C.profile(s.sheets[speaker]),to=C.profile(s.sheets[listener]);
  const tongue=['Dwarvish','Elvish','Giant','Gnomish','Goblin','Halfling','Orc']
    .find(id=>from.languages.includes(id)&&!to.languages.includes(id));
  if(!tongue)return null;
  const {hp,maxHp}=aid.read(s,speaker);
  return {tongue,words:(hp<maxHp?['together','healing']:['together']).map(word=>({word,line:lines[word]}))};
}
module.exports={create,literal};
