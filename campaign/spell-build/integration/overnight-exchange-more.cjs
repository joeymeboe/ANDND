'use strict';
// N2.7. Enumerate host-owned personal spell plans against the current turn.
// Only a journal command crosses the boundary. Never retain a payment closure.
const {isDeepStrictEqual:same}=require('node:util');
const {Characters:C}=require('../../game-runtime.cjs');
const E=require('../../dm-house-events43.cjs');
const {touch}=require('../../session-restoration43.cjs');
const Timing=require('../../../game/spell-timing.js');
const powers=require('../../session-powers43.cjs');
const action='room-spell';
const extended=Object.hasOwn(C.creator2.classes,'mystic')?require('../../session-exchange-next.cjs'):null;
const cantrips=new Set([...(extended?.cantrips??[]),'guidance','resistance','produce-flame','druidcraft','prestidigitation','thaumaturgy']);
const spells=new Set(['cure-wounds','healing-word','sanctuary','false-life','armor-of-agathys',
  'mage-armor','goodberry','jump','longstrider','create-or-destroy-water']);
const bonus=id=>id==='healing-word'||id==='sanctuary';
function bind(geo){
  const zone=place=>geo.places[place];
  const field=powers.create(E,{adjacent:(s,k,t)=>s.fight.party.includes(t)&&
    !s.members[t].emerged&&s.members[t].status==='alive'&&touch(s,k,t,zone)});
  function plans(s,emit){
    const f=s.fight,k=s.actor,m=s.members[k],a=s.sheets[k],e=f?.effects?.[k];
    const measured=!!f?.field?.unified;
    const wood=s.creationRules?.racialFeat===true&&a.racialAward?.provider==='feat-xge-wood-elf-magic'&&
      ['guidance','resistance','druidcraft','produce-flame'].includes(a.racialAward.cantrip)?a.racialAward.cantrip:null;
    if(!e||f.board||f.reaction||s.pending||s.ending||s.withdrawn||s.pursuit||
       s.world.returning||s.world.rider||f.order[f.index]!==k||!f.party.includes(k)||
       e.frozen||e.grab||e.surprised||m.bound||m.fallen||m.emerged||m.status!=='alive'||
       !measured&&m.place!==f.place||!a.hp||a.creator!==2||a.id!==k||
       (extended?!extended.available(s):Object.values(s.sheets).some(sheet=>sheet.cards))||
       a.level!==s.awards?.members?.[k]?.level||a.level<1||!measured&&a.level>3||
       !(measured||wood||a.cantrips.some(id=>cantrips.has(id))||a.prepared.some(id=>spells.has(id))))return;
    const g=zone(f.place);
    if(measured){
      const P=require('../../encounter-placement.cjs');
      if(!m.position||P.grid(f,s,k).place(P.pos(m.position))!==m.place||e.rageUntil)return;
    }else if(g?.status!=='measured'||g.hold||!g.cells.some(c=>!c.solid&&same(c.at,m.position)))return;
    C.validate(a);
    const p=C.profile(a);
    const full=p.shield||p.primary.twoHanded||a.picks['gear-grip']?.[0]==='two'||
      a.inventory.some(i=>i.equipped&&['shield','wood-shield'].includes(i.type))||
      ['torch','candle','oil','produce-flame'].includes(m.light?.kind);
    const turn={...Timing.start(k),actions:f.used?0:1,bonus:!f.bonus,
      bonusCast:!!f.bonusSpell,otherCast:!!f.actionSpell};
    const visit=(key,label,run)=>{
      const {id,target,amount:slot,...params}=key;
      if(!!key.payment!==!!a.cards||key.payment&&(key.payment.owner!==k||key.payment.ace))return;
      if(measured&&['lay-on-hands','preserve-life'].includes(id)){
        if(!f.used&&!a.cards)emit({action,key:target,spell:id,amount:slot},label+' · Action',rows=>{run(rows);f.used=true});
        return;
      }
      const invocation=measured&&slot===0&&(id==='mage-armor'&&p.features.includes('armor-of-shadows')||
        id==='false-life'&&p.features.includes('fiendish-vigor'));
      if(cantrips.has(id)){
        if(slot!==0||!a.cantrips.includes(id)&&!(wood===id&&p.innate.includes(id)))return;
      }else if(!invocation&&(!spells.has(id)||!a.prepared.includes(id)||!p.prepared.includes(id)||
        !Number.isInteger(slot)||slot<1||(!a.cards&&!(a.slots[slot-1]>0&&a.slots[slot-1]<=p.maxSlots[slot-1]))))return;
      // Healing Word and the flame-colour variant are verbal only.
      if(full&&!measured&&id!=='healing-word'&&id!=='thaumaturgy')return;
      if(target!==k&&(s.world.smoke?.includes(m.place)||!measured&&g.barriers.length))return;
      const quick=bonus(id);
      if(quick?(!turn.bonus||turn.otherCast):(!turn.actions||turn.bonusCast&&(slot||invocation)))return;
      const next=Timing.use(turn,k,quick?'bonus':'action',invocation?1:slot);
      const cost=quick?'Bonus action':'Action';
      const text=label.replace(' · slot ',' · Slot ')+(label.includes(' · '+cost)?'':' · '+cost)+
        (slot||invocation?'':' · Cantrip');
      emit({action,key:target,spell:id,slot,...params},text,rows=>{
        run(rows);
        if(quick)f.bonus=f.bonusSpell=true;
        else f.used=true;
        if(next.otherCast)f.actionSpell=true;
      });
    };
    if(extended)extended.enumerate(s,p,field,zone,visit);
    else field.room(s,visit);
  }
  function offer(s,choice){
    plans(s,({action,key,...params},label)=>choice(action,key,label,params));
  }
  function cast(s,cmd,rows){
    let apply;
    plans(s,(key,_,run)=>{if(same(cmd,key))apply=run});
    if(!apply)throw Error('Unavailable room spell.');
    apply(rows);
  }
  return Object.freeze({action,offer,cast});
}
module.exports=Object.freeze({bind});
