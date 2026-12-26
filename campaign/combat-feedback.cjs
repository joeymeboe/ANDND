'use strict';
// Display-only sidecar. The frozen rules ledger is also the replay checksum,
// so this indexes the actual result by receipt identity and never writes it
// into the command, snapshot, RNG tape or existing audience lines.
const {SpellPractice,CreatorCasting43}=require('./game-runtime.cjs');
const reports=new WeakMap(),replaced=new WeakSet();
function timeline(rows,actor){
  const events=reports.get(rows)||[],out=[];
  let n=0;
  for(let i=0;i<=rows.length;i++){
    while(events[n]?.at===i){
      const {audience,result}=events[n++];
      if(!actor||audience.includes(actor))out.push({result});
    }
    const row=rows[i];
    if(row?.line&&row.audience?.length&&!replaced.has(row)&&(!actor||row.audience.includes(actor)))out.push({row});
  }
  return out;
}
function read(rows,actor){
  return timeline(rows,actor).flatMap(e=>e.result?.outcome?[e.result]:[]);
}
function turn(rows,party,round,name){
  if(!reports.has(rows))reports.set(rows,[]);
  const line='Round '+round+' · '+name+' to act';
  reports.get(rows).push({at:rows.length,audience:party.slice(),result:{line}});
}
function append(rows,audience,result){
  if(!audience.length)return;
  if(!reports.has(rows))reports.set(rows,[]);
  reports.get(rows).push({at:rows.length,audience:audience.slice(),result});
  const last=rows.at(-1);
  if(last&&/^(attack(\.\d+)?|battle\.hellish-rebuke|wrath-of-the-storm)$/.test(last.cause))replaced.add(last);
  // Retain actual movement, a turn ending, and distinct status changes.
  const turn=rows.find(r=>r.cause==='turn');
  if(turn&&(/^(?:Attack|Ready attack|Offhand|Strike)\b/i.test(turn.line)||
    result.spell&&turn.line.includes(result.spell)))replaced.add(turn);
}
const nameOf=id=>String(id).split('-').map(w=>w.slice(0,1).toUpperCase()+w.slice(1)).join(' ');
// Level-neutral text for spells whose older practice-sheet summary assumes
// a particular character level, and names outside that compact catalogue.
const summaries={
  'fire-bolt':'A ranged spell attack. A hit deals fire damage that increases with character level.',
  'ray-of-frost':'A ranged spell attack. A hit deals cold damage and slows the target by 10 feet until your next turn.',
  'magic-missile':'Darts of force strike their targets automatically. Each dart deals 1d4 + 1 force damage.',
  'cone-of-cold':'A 60-foot cone deals cold damage. A successful Constitution save halves it.',
  'vicious-mockery':'On a failed Wisdom save, the target takes psychic damage and has disadvantage on its next attack.',
  'mind-sliver':'A failed Intelligence save leaves the target more vulnerable to its next save and deals psychic damage.',
  'sacred-flame':'The target makes a Dexterity save without cover bonuses or takes radiant damage.'
};
const types={'fire-bolt':'fire','ray-of-frost':'cold','magic-missile':'force','jims-magic-missile':'force',
  'scorching-ray':'fire',fireball:'fire','armor-of-agathys':'cold','guiding-bolt':'radiant'};
function blurb(id,profile){
  const def=SpellPractice.get(id,profile??{creator:2});
  return {spell:def?.name||nameOf(id),summary:summaries[id]||def?.summary||def?.detail||nameOf(id)};
}
const signed=n=>n<0?' − '+(-n):' + '+n;
function rollLine(x){
  if(!Number.isFinite(x.total)||!Number.isFinite(x.nat))return;
  const faces=x.faces||[x.nat],name=x.stat?x.stat.toUpperCase()+' ':'';
  let text=name+(x.blackjack?'Blackjack 20':(x.mode?x.mode+' · ':'')+'d20 ('+faces.join(', ')+')');
  if(faces.length>1||faces[0]!==x.nat)text+=' → '+x.nat;
  let remaining=x.total-x.nat;
  const add=(n,label)=>{if(n){text+=signed(n)+' '+label;remaining-=n}};
  const p=x.profile,stat=x.ability;
  if(Number.isInteger(p?.mods?.[stat])){
    add(p.mods[stat],stat.toUpperCase());
    if(x.proficient)add(p.proficiency,'proficiency');
  }
  for(const r of x.extras||[])add(r.value,nameOf(r.kind));
  if(remaining)text+=signed(remaining)+(x.dc?' save modifier':stat?' other modifiers':' attack modifier');
  return text+' = '+x.total+(x.dc?' · DC '+x.dc:'');
}
function damageText(x){
  const bits=[],dice=x.dice||[];
  let sum=0;
  for(let i=0;i<dice.length;){
    const die=dice[i],values=[];
    while(i<dice.length&&dice[i].sides===die.sides&&dice[i].kind===die.kind){
      const d=dice[i++];
      values.push(d.value+(d.used===false?' rerolled':''));
      if(d.used!==false)sum+=d.value;
    }
    bits.push(values.length+'d'+die.sides+' ('+values.join(', ')+')');
  }
  const labels=[],raw=x.raw??x.amount,modifier=raw-sum;
  if(bits.length){
    let roll=bits.join(' + ');
    if(x.half&&raw===Math.floor(sum/2))roll+=' · Save for half → '+raw;
    else if(modifier)roll+=signed(modifier)+' modifiers = '+raw;
    labels.push(roll);
  }else if(raw)labels.push(String(raw));
  if(x.note)labels.push(x.note);
  if(x.count>1)labels.push('× '+x.count+' darts');
  else if(x.immune)labels.push('Immune');
  else if(x.resist)labels.push('Resistance → '+x.net);
  else if(x.net!==undefined&&x.net!==raw)labels.push((x.net<raw?'Reduced':'Increased')+' → '+x.net);
  if(x.additional)labels.push('Additional damage +'+x.additional);
  if(x.temp)labels.push(x.temp+' absorbed by temporary HP');
  if(x.endured)labels.push('Relentless Endurance');
  labels.push('Final damage '+x.amount+(x.type?' '+x.type:''));
  return labels.join(' · ');
}
function format(x){
  const magic=x.spell?blurb(x.spell,x.profile):null;
  let title=[x.source,x.target].filter((name,i)=>name&&(!i||name!==x.source)).join(' → ');
  if(magic||x.name)title+=' · '+(magic?.spell||x.name);
  const save=x.kind==='Save',attack=x.kind==='Attack';
  const result={title,kind:x.kind,outcome:save?(x.success?'Saved':'Failed'):
    attack?(x.success?(x.crit?'Critical hit':'Hit'):'Miss'):x.outcome||'Applied'};
  if(magic)Object.assign(result,magic);
  const line=rollLine(x);
  if(line)result.roll=line;
  if(x.effect)result.effect=x.effect;
  if(x.amount>0){
    result.damage=x.amount+(x.type?' '+x.type:'')+' damage';
    result.breakdown=damageText(x);
  }else if(x.immune||x.temp||x.raw>0||(x.half&&x.raw===0&&x.dice?.length)){
    result.effect=damageText(x);
  }
  return result;
}
function grouped(rows,party,x){append(rows,party,format(x))}
function skip(row){replaced.add(row)}
const modifiers=new Set(['bless','bane','guidance','resistance','comforting-aura','mind-sliver-penalty','precision-attack']);
function describe(rows,f,t,b,events){
  const rolls=b.rolls,tests=[],items=[];
  let cast,prior=f.board.rolls.length;
  const byID=id=>b.units[id];
  function entry(e,kind){
    const source=byID(e.source),target=byID(e.target);
    const item={kind,source:source?.name,target:target?.name,profile:source?.profile,
      sourceId:e.source,targetId:e.target,spell:e.spell,name:e.name,start:prior};
    items.push(item);
    return item;
  }
  for(const e of events){
    if(e.kind==='test'){tests.push(e);continue}
    if(e.kind==='cast'){cast=e;continue}
    if(e.kind==='heal'){
      const item=entry({source:e.source,target:e.target,spell:cast?.spell},'Effect');
      item.outcome='Healed '+e.amount;
      item.effect=e.amount===e.n?'Restored '+e.amount+' HP.':'Rolled '+e.n+' healing. Restored '+e.amount+' HP.';
      continue;
    }
    if(e.kind==='attack'||e.kind==='save'){
      const save=e.kind==='save',user=save?e.target:e.source,category=save?'save':'attack';
      const test=tests.find(d=>d.user===user&&d.category===category&&!d.spent&&(!e.nat||e.nat===d.nat));
      if(test)test.spent=true;
      const start=test?.start??rolls.slice(0,e.at).findLastIndex(d=>d.actorId===user&&d.sides===20);
      const rolled=rolls.slice(Math.max(0,start),e.at).filter(d=>d.actorId===user);
      const item=entry(e,save?'Save':'Attack');
      Object.assign(item,{total:e.total,nat:e.nat??test?.nat,mode:test?.mode,blackjack:test?.blackjack,
        stat:e.stat,dc:e.dc,ability:e.ability,proficient:e.proficient,crit:e.crit,
        success:save?e.total>=e.dc:e.success,
        faces:rolled.filter(d=>d.sides===20&&(!test||d.kind===test.tag||d.kind==='lucky')).slice(0,3).map(d=>d.value),
        extras:rolled.filter(d=>modifiers.has(d.kind)).map(d=>({...d,value:['bane','mind-sliver-penalty'].includes(d.kind)?-d.value:d.value}))});
      if(!item.faces.length)delete item.faces;
      if(!save&&e.spell&&!item.ability&&item.profile?.casting&&
        item.profile.spellAttack===item.total-item.nat){
        item.ability=item.profile.casting;
        item.proficient=true;
      }
      if(test&&start<prior)item.start=start;
    }else if(e.kind==='amount'||e.kind==='hurt'){
      let item=items.findLast(d=>d.targetId===e.target&&d.amount===undefined&&(!e.source||d.sourceId===e.source));
      if(!item)item=entry({source:e.source??cast?.source,target:e.target,spell:cast?.spell},'Effect');
      if(e.kind==='amount'){
        Object.assign(item,{type:e.additional?'':e.type,raw:e.raw,net:e.net,immune:e.immune,additional:e.additional,count:e.count,
          resist:!e.immune&&e.net<e.raw&&e.net===Math.floor(e.raw/2),end:e.at});
        if(e.net===0&&!e.additional)item.amount=0;
        continue;
      }
      item.amount=e.n;
      item.temp=e.dealt-e.n;
      item.endured=e.endured;
      item.end=e.at;
      prior=e.at;
    }
  }
  if(cast&&!items.some(r=>r.spell===cast.spell))
    entry({...cast,target:cast.targets?.length===1?cast.targets[0]:undefined},'Effect');
  for(const item of items){
    // Disclose only witnessed combatants, even when the reaction ended a fight.
    if(![item.sourceId,item.targetId].every(id=>!id||f.party.includes(id)||
      [f.board,b].some(s=>s.units[id]&&(!s.units[id].invisible||s.units[id].outlined)&&t.visible(s,id))))continue;
    if(item.spell&&!item.type&&!item.additional)item.type=types[item.spell]??CreatorCasting43.damageRow(item.spell)?.[2];
    if(item.kind==='Save'&&!item.success){
      const from=f.board.units[item.targetId],to=byID(item.targetId);
      const changes=[['prone','Prone'],['vines','Restrained'],['poisoned','Poisoned'],['seared','Burning'],
        ['outlined','Outlined'],['baned','Bane'],['brew','Coated in acid'],['mocked','Disadvantage on next attack'],
        ['frostbitten','Disadvantage on next weapon attack'],['sliver','Penalty on the next save']];
      const effects=changes.filter(([flag])=>!from[flag]&&to[flag]).map(([,label])=>label);
      if(effects.length)item.effect=effects.join(' · ');
    }
    if(item.end!==undefined){
      item.dice=rolls.slice(item.start,item.end).filter(d=>d.actorId===item.sourceId&&d.sides!==20&&!modifiers.has(d.kind));
      if(!item.dice.length&&item.spell){
        const key=item.spell==='ice-knife'&&item.type==='cold'?'ice-knife-burst':item.spell;
        item.dice=rolls.slice(f.board.rolls.length,item.end).filter(d=>d.actorId===item.sourceId&&d.kind===key&&d.sides!==20);
      }
      item.dice=item.dice.map((d,i,list)=>list[i+1]?.kind==='great-weapon-fighting'?{...d,used:false}:d);
      item.half=item.kind==='Save'&&item.success;
    }
    append(rows,f.party,format(item));
  }
}
function step(rows,f,t,actor,cmd){
  const {board,events}=t.reportedStep(f.board,actor,cmd);
  describe(rows,f,t,board,events);
  if(!board.result&&(board.active!==f.board.active||board.round!==f.board.round)){
    const name=f.party.includes(board.active)?board.units[board.active].name:'Opponents';
    turn(rows,f.party,board.round,name);
  }
  return board;
}
module.exports={timeline,read,step,grouped,turn,skip,blurb};
