'use strict';
// Visual projection of a committed house command. The session owns all costs,
// rolls, witnesses and save data. Only public shapes and relative anchors cross
// the boundary. Do not derive a target, outcome or visibility from an HP delta.
const {createHash}=require('node:crypto');
const {valid}=require('../game/magic-draw.js');
const spells=require('./magic-spells.cjs');
const {resolveBoard}=require('./magic-spells-events.cjs');
const features=new Map();
for(const row of [
  'heal radiant lay-on-hands preserve-life',
  'heal nature eat-berry',
  'heal radiant potion',
  'wave water water-whip water-whip-3',
  'wave air fist-of-unbroken-air fist-of-unbroken-air-3',
  'burst radiant radiance-of-the-dawn divine-smite warding-flare',
  'glyph radiant guided-strike vow-of-enmity',
  'aura radiant sacred-weapon',
  'ward shadow blessing-of-the-trickster dark-ones-blessing',
  'aura psychic bardic-inspiration',
  'glyph psychic fey-charm fey-frighten',
  'aura shadow pug-dread dread-hand',
  'glyph force convert-slot-1 convert-slot-2 create-slot-1 create-slot-2',
  'burst lightning wrath-lightning',
  'burst thunder wrath-thunder'
]){
  const [kind,material,...ids]=row.split(' ');
  for(const id of ids)features.set(id,Object.freeze({kind,material}));
}
function binding(id,variant){
  if(typeof id!=='string')return null;
  if(/^lay-on-hands-(?:[2-9]|1[0-5])$/.test(id))id='lay-on-hands';
  if(id==='missile')id='magic-missile';
  if(id==='missile-shield')id='shield';
  if(id==='sustain-witch-bolt')id='witch-bolt';
  return features.get(id)||spells.select(id,variant);
}
const digest=tuple=>createHash('sha256').update(JSON.stringify(tuple)).digest('hex').slice(0,16);
const bolt=new Set(['missile','magic-missile','ray-of-frost','fire-bolt','sacred-flame','eldritch-blast',
  'acid-splash','inflict-wounds','chromatic-orb','scorching-ray']);
const selfGuard=new Set(['shield','missile-shield','warding-flare','counterspell']);
function breath(profile){
  const b=profile?.breath;
  if(!b||!['line','cone'].includes(b.shape)||!['acid','cold','fire','lightning','poison'].includes(b.damage))return null;
  return {kind:b.shape==='line'?'beam':'spray',material:b.damage==='cold'?'ice':b.damage};
}
function roomDarts(before,choice,stored,poker,index){
  if(stored)return 2+stored.slot;
  if(poker){
    const card=index===0?poker.first?.card??choice.key.card:choice.key.card;
    return 2+require('./game-runtime.cjs').TarocchiDeck44.slot(card,before.sheets[before.actor].level);
  }
  // The confirmed card price already accounts for a Mau bonus.
  const quoted=choice.label?.match(/ · Slot ([1-9])(?: · |$)/);
  return quoted?2+Number(quoted[1]):3;
}
function project(view,play,before,rows=[]){
  if(view.paused||view.actor!==play.actor||!['hero','ally'].includes(view.actor))return null;
  const {actor,stamp}=view;
  const events=[],active=[];
  function emit(art,from,to,phase='cast',count=1){
    if(!art||!Number.isSafeInteger(count)||count<1||count>12)return;
    const list=phase==='hold'?active:events;
    if(list.length>=12)return;
    const {kind,material}=art;
    const id=digest([phase==='hold'?'active':stamp,actor,kind,material,from,to,phase,count,list.length]);
    list.push({id,kind,material,phase,from,to,count});
  }
  const me=who=>who===actor?'actor':'target';
  // Reconstruct active self-effects on resume, including switches, from
  // the same typed statuses that supply this character's public sheet.
  const retained=new Set();
  function hold(id){
    if(retained.has(id))return;
    retained.add(id);
    const art=binding(id);
    if(art&&['aura','ward','glyph'].includes(art.kind))emit(art,'actor','actor','hold');
  }
  const m=play.members?.[actor];
  if(m?.light?.until>play.clock){
    if(m.light.kind==='magic')hold('light');
    if(m.light.kind==='produce-flame')hold('produce-flame');
  }
  if(m?.hand?.until>play.clock&&m.hand.place===m.place&&
    m.hand.position?.every((value,i)=>value===m.position?.[i]))hold('mage-hand');
  for(const b of play.buffs||[])if(b.target===actor&&(b.left>0||b.spell==='dark-ones-blessing'&&b.hp>0))hold(b.spell);
  for(const b of play.concentrations||[])if(b.left>0&&b.targets.includes(actor))hold(b.spell);
  for(const b of play.blessings||[])if(b.target===actor&&b.until>play.clock)hold(b.id);
  if(play.inspirations?.some(b=>b.target===actor&&b.left>0))hold('bardic-inspiration');
  if(play.sheets?.[actor]?.pugilist?.dread>0)hold('dread-hand');
  const unit=play.fight?.board?.units?.[actor];
  if(unit){
    if(unit.pokerTime?.mode==='haste')hold('haste');
    for(const [flag,id] of Object.entries({guard:'shield',sacred:'sacred-weapon',vow:'vow-of-enmity',
      inspiration:'bardic-inspiration',invisible:'invisibility',fly:'fly',blessed:'bless',faith:'shield-of-faith',
      light:'light',warded:'blade-ward',divineFavor:'divine-favor',barkskin:'barkskin',blurred:'blur',
      baned:'bane',outlined:'faerie-fire'}))if(unit[flag])hold(id);
    for(const buff of unit.buffs||[])hold(buff.spell);
  }
  const choice=before?.pending;
  if(choice&&!play.pending&&play.revision===before.revision+1){
    const visible=rows.filter(row=>row.audience?.includes(actor)&&row.line);
    const key=choice.key,who=before.actor,from=who===actor?'actor':'source';
    const seen=cause=>visible.some(row=>row.cause===cause);
    if(choice.op==='ability'&&key.id==='mage-hand'&&actor===who&&
      visible.some(r=>r.cause.startsWith('action.')&&r.data?.actor===who)){
      emit(binding('mage-hand'),from,'target');
    }else if(choice.op==='ability'&&(seen('personal.'+key.id)||seen('sense.'+key.id))){
      // A signal, a search result and an unrevealed subject are never visual targets.
      const id=key.id;
      if(!('signal' in key)&&key.method!=='inspect'&&key.tint!=='end'&&key.flame!=='out'){
        const mode=['thaumaturgy','druidcraft','prestidigitation'].includes(id)?'flame':undefined;
        const art=binding(id,{mode});
        const target=key.target??who;
        if(target==='both'){
          emit(art,from,'actor');
          emit(art,from,'target');
        }else emit(art,from,me(target));
      }
    }else if(choice.op==='illuminate'&&key==='magic'&&seen('light')){
      emit(binding('light'),from,from);
    }else if(seen('turn')&&choice.op==='battle'){
      // The local battle reader reports one witnessed attack row per actual
      // resolution. A hit for zero and a miss are different public results.
      const hits=visible.filter(r=>/^attack(?:\.\d+)?$/.test(r.cause)&&r.target===who);
      const stored=key.action==='activate-kitty'?before.sheets[key.owner]?.cards?.kitty:null;
      const poker=key.action==='poker-confirm'?before.fight.effects[who].poker:null;
      for(const [i,r] of hits.entries()){
        const id=stored?.spell??(poker?(i===0||poker.targets?poker.first?.spell:null)??key.spell:key.action);
        if(!bolt.has(id))continue;
        const darts=id==='missile'||id==='magic-missile';
        const miss=r.line==='The attack misses.'||r.line==='The target makes its DEX save.';
        emit(binding(id,{element:key.element}),from,'target',miss?'miss':'hit',darts?roomDarts(before,choice,stored,poker,i):1);
      }
      if(['shield','pug-dread','potion'].includes(key.action))emit(binding(key.action),from,from);
      if(key.action==='hellish-rebuke'&&seen('battle.hellish-rebuke'))
        emit(binding(key.action),from,'target');
      if(key.action==='lesser-restoration'&&seen('battle.lesser-restoration'))
        emit(binding(key.action),from,me(key.key));
    }else if(seen('turn')&&choice.op==='board'){
      // A board turn discloses the cast. It does not publish the board's
      // private attack log. Show a cast without asserting a hit or save.
      const board=before.fight.board;
      const reaction=board.pending;
      const aim=key.kind==='act'?key.aim:null;
      const result=play.fight?.board;
      const witnessed=require('./dm-house-board43.cjs').witnessed(rows,actor);
      const attacks=witnessed.filter(row=>row.mode==='attack'&&row.source===who);
      const approved=result&&resolveBoard(board,result,key,step=>{
        if(step.actor!==who||step.id!==aim?.action||step.mode==='delayed')return null;
        if(step.target!=null&&step.target!==aim.target&&!aim.targets?.includes(step.target))return null;
        return {from,to:step.target!=null?me(step.target):aim.cell?'target':from,phase:'cast'};
      });
      let id=aim?.action;
      if(key.kind==='react'&&reaction?.actorId===who){
        if(reaction.kind==='wrath-type'){
          if(result?.pending?.kind!=='destructive-wrath'&&(key.accept||!reaction.text?.includes('Silence blocks thunder')))
            id=key.accept?'wrath-lightning':'wrath-thunder';
        }else if(reaction.kind==='destructive-wrath'){
          if(['lightning','thunder'].includes(reaction.type))id='wrath-'+reaction.type;
        }else if(key.accept)id=reaction.kind;
      }
      if(attacks.length){
        for(const hit of attacks){
          const mode=hit.id==='produce-flame'?'throw':undefined;
          const element=hit.id==='chromatic-orb'?aim?.element:undefined;
          emit(binding(hit.id,{mode,element}),from,me(hit.target),hit.phase);
          if(hit.id==='melfs-acid-arrow'&&hit.phase==='miss')
            emit(binding(hit.id,{mode:'miss'}),from,me(hit.target),'hit');
        }
      }else if(approved?.length){
        for(const c of approved)emit(c,c.from,c.to,c.phase,c.count);
      }else if(id){
        const mode=id==='produce-flame'?'throw':undefined;
        const art=id==='breath-weapon'?breath(board.units[who].profile):
          id==='quick-dash'&&board.units[who].focus==='expeditious-retreat'?binding('expeditious-retreat'):
          binding(id,{element:aim?.element,mode});
        const directed=aim?.cell||id==='sustain-witch-bolt'||key.kind==='react'&&!selfGuard.has(id);
        const dest=directed?'target':me(aim?.target??aim?.targets?.[0]??who);
        if(['magic-missile','scorching-ray'].includes(id)){
          const count=aim.slot+(id==='magic-missile'?2:1);
          emit(art,from,dest,'cast',count);
        }else if(aim?.targets?.length){
          for(const target of aim.targets)emit(art,from,me(target));
        }else emit(art,from,dest);
      }
      for(const tick of witnessed){
        if(tick.mode==='attack')continue;
        const art=binding(tick.id,tick.mode==='save'?{}:{mode:tick.mode});
        emit(art,tick.source===actor?'actor':'source',me(tick.target),tick.phase);
      }
    }
    for(const r of visible){
      if(r.target===actor&&/^blessing\.\d+\./.test(r.cause))
        emit(binding('dark-ones-blessing'),'actor','actor');
      if(r.cause.startsWith('sanctuary.save.')&&r.target===actor)
        emit(binding('sanctuary'),'actor','actor',r.data?.success?'cast':'block');
      if(r.cause.startsWith('foe.')&&r.data?.cold>0)
        emit(binding('armor-of-agathys',{mode:'retaliate'}),r.target===actor?'actor':'source','target','hit');
    }
  }
  const packet={v:1,stamp,events,active};
  return valid(packet,stamp)?packet:null;
}
function attach(view,state,before,dm,limits=require('./reply-limits.cjs').file){
  try{
    const rows=before?dm.resolve(state,{play:state.play.play,edition:dm.revision,rules:dm.rules,
      revision:state.play.revision,head:dm.head(state)}):[];
    const magic=project(view,state.play,before,rows);
    if(magic&&Buffer.byteLength(JSON.stringify({...view,magic}))<=limits.session)view.magic=magic;
  }catch{/* Preserve the complete ordinary reply even if a visual is unavailable. */}
  return view;
}
module.exports={attach,project,binding};
