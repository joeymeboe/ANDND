'use strict';
// The House light slot is personal. Dousing a torch or candle preserves
// only its unused seconds, never a fresh item or an inventory credit.
const {Characters:C}=require('./game-runtime.cjs');
const names={'control-flames':'Control Flames',druidcraft:'Druidcraft',prestidigitation:'Prestidigitation',thaumaturgy:'Thaumaturgy'};
const ordinary=kind=>kind==='torch'||kind==='candle';
const duration=n=>[Math.floor(n/60)?Math.floor(n/60)+'m':'',n%60?n%60+'s':''].filter(Boolean).join(' ');
function collect(E,s,emit){
  const k=s.actor,a=s.sheets[k],m=s.members[k],light=m.light,bank=m.snuffedFlame;
  // Card funding and stored spells have their own authority and payments.
  if(a.cards||s.fight||s.pending||!require('./dm-house-lifecycle43.cjs').quiet(s))return;
  if(!light&&!bank)return;
  const innate=C.profile(a).innate,known=id=>a.cantrips.includes(id)||innate.includes(id);
  const offer=(id,kind,change,seconds,text,apply)=>{
    const key={id,target:k,flame:change,kind,seconds};
    const label=names[id]+' · '+text+' · Action (6s)';
    emit('ability',key,label,'ability',{run(rows){
      apply();
      E.tick(s,6,rows);
      E.effect(rows,'personal.'+id,k,[k],label+'.',{actor:k,...key});
    }});
  };
  for(const id of ['druidcraft','prestidigitation','control-flames']){
    if(id==='control-flames'){
      const feat=s.creationRules?.racialFeat===true&&a.racialAward?.cantrip===id;
      // The other hand holds the light. No other creature's light is a target.
      if(m.bound||a.id!==k||!E.canSee(s,k)||!feat&&(!a.cantrips.includes(id)||C.profile(a).shield))continue;
    }
    if(!known(id))continue;
    if(!bank&&ordinary(light?.kind)&&light.until>s.clock+6){
      const {kind}=light,remaining=light.until-s.clock;
      offer(id,kind,'out',remaining,'Extinguish your '+kind+' · Save '+duration(remaining),()=>{
        m.snuffedFlame={kind,remaining};m.light=null;
      });
    }
    if(id!=='control-flames'&&!light&&ordinary(bank?.kind)&&Number.isSafeInteger(bank.remaining)&&bank.remaining>6&&bank.remaining<=3600){
      const {kind,remaining}=bank;
      offer(id,kind,'relight',remaining,'Relight your '+kind+' · '+duration(remaining)+' of fuel',()=>{
        m.light={kind,until:s.clock+remaining};delete m.snuffedFlame;
      });
    }
  }
  // Change the existing color without creating a second timed effect.
  if(known('thaumaturgy')&&(ordinary(light?.kind)||light?.kind==='oil')&&
     light.until>s.clock+6&&light.tint?.until>s.clock){
    const seconds=Math.min(60,light.until-s.clock);
    for(const color of ['blue','green','violet'])if(color!==light.tint.color){
      offer('thaumaturgy',light.kind,color,seconds,'Change '+light.tint.color+' flame to '+color+' · '+duration(seconds),
        ()=>{light.tint={color,until:s.clock+seconds}});
    }
  }
}
module.exports={collect};
