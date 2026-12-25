'use strict';
// Internal staged effects. Only the transaction owner advances the revision.
// Keep the imports lazy: the condition, attack, save and focus readers call back here.
const {distance}=require('../../spell-world/geometry.cjs');
const int=Number.isSafeInteger;
const check=ok=>{if(!ok)throw Error('Incomplete combat event.')};
const minimum=Object.freeze({'shocking-grasp':0,'absorb-elements':1,'armor-of-agathys':1,
  bane:1,'cause-fear':1,command:1,'compelled-duel':1,'divine-favor':1,hex:1,
  'hunters-mark':1,sanctuary:1,shield:1,'tashas-hideous-laughter':1});
const focused=new Set(['bane','cause-fear','compelled-duel','divine-favor','hex','hunters-mark','tashas-hideous-laughter']);
const mark=id=>id==='hex'||id==='hunters-mark';
function live(s,r){
  return !r.suppressed&&require('../../spell-engine/conditions.cjs').inTime(s,r);
}
function active(s,spell,target,caster){
  return s.effects.findLast(r=>r.spell===spell&&r.target===target&&
    (caster===undefined||r.caster===caster)&&live(s,r));
}
function remove(s,row){
  s.effects=s.effects.filter(r=>!(r.spell===row.spell&&r.instance===row.instance&&
    r.target===row.target&&r.caster===row.caster));
}
function save(s,k,ability,dc,draw,scene,causes=[],advantage=false){
  let view=s;
  if(advantage){
    const u=s.units[k],base=u.saveModifiers?.[ability]??{};
    const mod={...base,advantage:(base.advantage??0)+1};
    view={...s,units:{...s.units,[k]:{...u,saveModifiers:{...u.saveModifiers,[ability]:mod}}}};
  }
  return require('../../spell-levels/5/circle-of-power.cjs').save(view,scene,k,
    {key:ability,dc,cover:0,magical:true,half:false,causes},draw).save;
}
// Unmarked actions cannot consume a ward. Area effects are never directed.
function guard(s,actor,target,draw,scene){
  const r=active(s,'sanctuary',target);
  if(!r||target===actor)return null;
  return save(s,actor,'wis',r.dc,draw,scene);
}
function hostile(s,actor,targets,attack=false){
  if(!s.effects.some(r=>r.spell==='sanctuary'||r.spell==='compelled-duel'))return;
  s.effects=s.effects.filter(r=>{
    if(r.spell==='sanctuary'&&r.target===actor&&live(s,r))return false;
    if(r.spell!=='compelled-duel'||!live(s,r))return true;
    if(actor===r.caster&&targets.some(k=>k!==r.target))return false;
    return !(!attack&&r.allies.includes(actor)&&targets.includes(r.target));
  });
}
// Read-only preflight on each measured, voluntary leg. A failed duel save
// leaves the destination unavailable. Forced displacement ignores both.
function walk(s,e,from=s.units[e.actor].position){
  if(e.kind!=='walk')return true;
  const u=s.units[e.actor];
  for(const r of s.effects){
    if(r.target!==e.actor||!['cause-fear','compelled-duel'].includes(r.spell)||!live(s,r))continue;
    const origin=s.units[r.caster];
    if(origin.place!==u.place)continue;
    const next=distance(origin.position,e.to);
    if(r.spell==='compelled-duel'){
      if(next>30&&(!int(s.turnNo)||r.permittedTurn!==s.turnNo))return false;
    }else if(next<distance(origin.position,from)&&
      require('../../spell-engine/conditions.cjs').list(s,e.actor).some(c=>c.id===r.conditionId))return false;
  }
  return true;
}
function duelPenalty(s,actor,target){
  return Number(s.effects.some(r=>r.spell==='compelled-duel'&&r.target===actor&&r.caster!==target&&live(s,r)));
}
function bane(s,k,kind,prior){
  if(!['save','attack'].includes(kind)||!active(s,'bane',k))return prior;
  return draw=>(prior?.(draw)??0)+draw(4);
}
function resistance(s,id){
  const row=active(s,'absorb-elements',id);
  return row&&s.turnNo<row.through?row.element:null;
}
function extra(s,actor,target,weapon,melee,critical,base,draw){
  const parts=[],{dice}=require('../../spell-engine/rolls.cjs');
  function add(source,type,sides,count=1){
    parts.push({source,type,magical:true,...dice(draw,sides,count,0,critical)});
  }
  if(active(s,'hex',target,actor))add('hex','necrotic',6);
  if(weapon&&active(s,'hunters-mark',target,actor))add('hunters-mark',base,6);
  if(weapon&&active(s,'divine-favor',actor,actor))add('divine-favor','radiant',4);
  if(melee){
    const r=active(s,'absorb-elements',actor,actor);
    if(r&&s.turnNo===r.through&&s.turn.active===actor){
      add(r.spell,r.element,6,r.rank);
      remove(s,r);
    }
  }
  return parts;
}
function frost(s,target){
  const r=active(s,'armor-of-agathys',target);
  return r&&r.remaining>0&&s.units[target].temp===r.remaining?5*r.rank:0;
}
// Each hit gets one damage packet including all eligible additions. Capture
// frost before spending the temporary HP, even on the hit that depletes them.
function hitPacket(s,event,packet,hit,draw){
  const {actor,weapon,melee,critical}=hit;
  const first=Array.isArray(packet)?packet[0]:packet;
  const bonus=extra(s,actor,event.id,weapon,melee,critical,first.type,draw);
  const cold=melee?frost(s,event.id):0;
  if(bonus.length)packet=[...Array.isArray(packet)?packet:[packet],...bonus];
  return {packet,cold,actor};
}
function damaged(s,event,draw,scene,beforeTemp){
  const k=event.id,u=s.units[k];
  if(event.delta.damage<=0)return;
  for(const r of [...s.effects]){
    if(r.target!==k)continue;
    if(r.spell==='armor-of-agathys'&&r.pausedTemp===undefined){
      if(r.remaining!==beforeTemp||!u.temp)remove(s,r);
      else r.remaining=u.temp;
    }
    if(mark(r.spell)&&!u.hp&&r.dropped===undefined)r.dropped=s.turnNo;
    if(r.spell==='tashas-hideous-laughter'&&live(s,r)){
      if(u.dead){remove(s,r);continue}
      const result=save(s,k,'wis',r.dc,draw,scene,['incapacitated'],true);
      (event.laughter??=[]).push({instance:r.instance,save:result});
      if(result.passes)remove(s,r);
    }
  }
}
function afterHit(s,k,meta,draw,scene){
  if(!meta)return;
  const {actor,cold}=meta;
  s.effects=s.effects.filter(r=>r.spell!=='compelled-duel'||r.target!==k.id||!r.allies.includes(actor)||
    !live(s,r)||!k.delta.damage);
  if(!cold||s.units[actor].dead)return;
  const retaliation={id:actor};
  require('../../spell-engine/attacks.cjs').damage(s,retaliation,{type:'cold',sum:cold},{auraScene:scene},draw);
  k.retaliation=retaliation;
}
function clean(before,s){
  const relevant=r=>Object.hasOwn(minimum,r.spell);
  if(!before.effects.some(relevant)&&!s.effects.some(relevant))return s;
  s={...s};
  const old=before.effects.filter(r=>r.spell==='armor-of-agathys');
  function balance(k,temp){
    s.units={...s.units,[k]:{...s.units[k],temp}};
  }
  // Suppression pauses this particular pool. The paused points cannot
  // absorb damage or be mistaken for a replacement of the same amount.
  if(s.effects.some(r=>r.spell==='armor-of-agathys'&&(r.suppressed||r.pausedTemp!==undefined)))
    s.effects=s.effects.map(r=>{
      if(r.spell!=='armor-of-agathys')return r;
      if(r.pausedTemp!==undefined){
        check(!s.units[r.target].temp&&r.pausedTemp===r.remaining);
        if(!r.suppressed){
          const {pausedTemp,...rest}=r;
          balance(r.target,pausedTemp);
          return rest;
        }
      }else if(r.suppressed&&s.units[r.target].temp===r.remaining){
        balance(r.target,0);
        return {...r,pausedTemp:r.remaining};
      }
      return r;
    });
  s.effects=s.effects.filter(r=>{
    if(!relevant(r))return true;
    if(r.through!==undefined){
      check(int(s.turnNo));
      if(r.through<s.turnNo)return false;
    }
    if(r.spell==='armor-of-agathys'&&(r.pausedTemp??s.units[r.target]?.temp)!==r.remaining)return false;
    return true;
  });
  for(const r of old){
    const unit=s.units[r.target];
    if(!s.effects.some(x=>x.spell===r.spell&&x.target===r.target)&&unit?.temp===r.remaining&&
       unit.speechTemp===undefined&&!unit.tempSource)balance(r.target,0);
  }
  return s;
}
module.exports=Object.freeze({minimum,focused,mark,live,active,remove,save,guard,hostile,walk,duelPenalty,
  bane,resistance,hitPacket,damaged,afterHit,clean});
