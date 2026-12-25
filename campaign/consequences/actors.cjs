'use strict';
const assert = require('node:assert/strict');
const Roll = require('../spell-engine/rolls.cjs');
const {DMRules} = require('../game-runtime.cjs');
const integer = Number.isSafeInteger;
const key = id => typeof id === 'string' && /^[\w.-]+$/.test(id) && !Object.hasOwn(Object.prototype,id);
const text = s => typeof s === 'string' && s.trim().length > 0;
const patch = (actor,fields) => ({actor,patch:fields});
const ready = a => ['neutral','friendly'].includes(a.status);
const withdrawn = p => p.goal === 'survive' ? 'fled' : 'surrendered';

function stats(p) {
  assert(integer(p.hp) && p.hp > 0 && integer(p.ac) && p.ac > 0);
  assert(integer(p.attack) && integer(p.die) && p.die >= 2 && integer(p.bonus));
  return p;
}
// A stand-alone close exchange. The campaign roster exposes scores and level,
// not the House's HP, spell slots, armor, weapons or transient conditions.
function challenger(member) {
  const {level,scores} = member, str = DMRules.mod(scores.str);
  return stats({hp:Math.max(1,8+DMRules.mod(scores.con)),ac:10+DMRules.mod(scores.dex),
    attack:DMRules.proficiency(level)+str,die:4,bonus:str});
}
function strike(name,attacker,defender,hp,draw,advantage=0) {
  const hit = Roll.resolve({kind:'attack',dc:defender.ac,mod:attacker.attack,advantage},draw);
  const label = name+' · '+hit.die.join('/')+(hit.mod<0?' − ':' + ')+Math.abs(hit.mod)+' = '+hit.total;
  if (!hit.passes) return {hp,text:label+' · miss.'};
  const {sum} = Roll.dice(draw,attacker.die,1,attacker.bonus,hit.crit);
  const damage = Roll.damage({hp,maxHp:defender.hp},[{type:'bludgeoning',sum}]);
  return {hp:damage.afterHP,text:label+(hit.crit?' · critical hit':' · hit')+' · '+damage.damage+' damage.'};
}

function compile(core,source={}) {
  const profiles = structuredClone(source), ids = Object.keys(profiles).sort();
  const initial = core.create();
  // One stable owner for party damage across *all* duels in this definition.
  const owner = ids[0];
  for (const id of ids) {
    const p = profiles[id];
    assert(key(id) && Object.hasOwn(initial.actors,id) && text(p.name));
    core.checkCondition(p.when ?? true);
    if (p.relation) core.checkCondition({relation:p.relation,gte:p.minimum ?? 0});
    if (p.combat) stats(p.combat);
    if (p.attackable !== undefined) assert(typeof p.attackable === 'boolean');
    if (p.attackable || p.offenses?.length) assert(p.combat);
    for (const fact of p.offenses ?? []) core.checkEffects([{fact,value:true}]);
    if (p.challenger) stats(p.challenger);
    if (p.witnessFact) core.checkEffects([{fact:p.witnessFact,value:true}]);
    for (const k of ['onDefeat','onSurrender','onFlee']) core.checkEffects(p[k] ?? []);
    assert(integer(p.fear ?? 0) && (p.fear ?? 0) >= 0);
    assert((p.allies ?? []).every(k => ids.includes(k) && k !== id));
    if (p.fallback !== undefined) assert(text(p.fallback));
    const lines = new Set();
    for (const d of p.dialogue ?? []) {
      assert(key(d.id) && !lines.has(d.id) && text(d.label) && text(d.text));
      lines.add(d.id);
      core.checkCondition(d.when ?? true);
      core.checkEffects(d.effects ?? []);
      if (d.check) {
        assert(integer(d.check.dc) && integer(d.check.bonus ?? 0) && text(d.check.failureText));
        core.checkEffects(d.check.failureEffects ?? []);
      }
      if (d.threat || d.check?.failureThreat) assert(p.combat);
      if (d.once === false) assert(!d.effects?.length && !d.check?.failureEffects?.length);
    }
  }
  const active = s => ids.find(id => s.actors[id].fighting);
  const locked = s => !!active(s);
  const wounds = s => s.actors[owner]?.wounds ?? {};
  function validate(s) {
    core.validate(s);
    assert(ids.filter(id => s.actors[id].fighting).length <= 1);
    for (const id of ids) {
      const a = s.actors[id], p = profiles[id];
      assert(text(a.place) && ['neutral','friendly','helping','hostile','fled','surrendered',
        'defeated','absent','dead','unavailable'].includes(a.status));
      if (a.status === 'helping') assert(a.assists && a.assists === active(s));
      if (a.fighting !== undefined) assert(typeof a.fighting === 'boolean');
      if (a.fighting) assert(a.status === 'hostile' && p.combat);
      if (a.hp !== undefined && p.combat) {
        assert(integer(a.hp) && a.hp >= 0 && a.hp <= p.combat.hp);
        assert(a.hp || a.status === 'defeated');
      }
      if (a.said !== undefined) assert(Array.isArray(a.said) && new Set(a.said).size === a.said.length && a.said.every(k => p.dialogue?.some(x => x.id === k)));
    }
    for (const [k,n] of Object.entries(wounds(s))) assert(key(k) && integer(n) && n >= 0);
    return true;
  }
  const present = (s,id,place) => s.actors[id].place === place && core.test(s,profiles[id].when ?? true);
  function available(s,id) {
    const p = profiles[id];
    return ready(s.actors[id]) && (!p?.relation || core.test(s,{relation:p.relation,gte:p.minimum ?? 0}));
  }
  function fit(s,m,p) {
    return !s.actors[owner].knockedOut?.includes(m.id) &&
      (wounds(s)[m.id] ?? 0) < (p.challenger ?? challenger(m)).hp;
  }
  function choices(s,place,party) {
    const result = [], fight = active(s);
    for (const id of fight ? [fight] : ids) {
      const a = s.actors[id], p = profiles[id];
      const add = (verb,label,extra={}) => result.push({id:'npc:'+id+':'+verb,label,actor:id,...extra});
      if (fight || p.attackable && ready(a) && present(s,id,place)) {
        assert(a.place === place);
        party.forEach((m,i) => {
          assert(key(m.id));
          const sheet = p.challenger ?? challenger(m);
          if (fit(s,m,p))
            add(i ? 'attack:'+m.id : 'attack','Strike '+p.name+' · '+m.id,{member:m.id,sheet});
        });
        if (fight) {
          add('escape','Disengage from '+p.name);
          continue;
        }
      }
      if (!present(s,id,place)) continue;
      if (a.status === 'hostile' && p.combat) {
        if (party.some(m => fit(s,m,p)))
          add('engage','Face '+p.name);
        continue;
      }
      if (!available(s,id)) continue;
      const start = result.length;
      for (const d of p.dialogue ?? []) {
        if (d.once !== false && a.said?.includes(d.id)) continue;
        if (core.test(s,d.when ?? true)) add('say:'+d.id,d.label,{line:d});
      }
      if (start === result.length && p.fallback) add('fallback','Speak to '+p.name);
    }
    return result;
  }
  function options(s,place,party) {
    return choices(s,place,party).map(({id,label}) => ({id,label}));
  }
  function aftermath(id,status) {
    const p = profiles[id];
    const extra = {fled:p.onFlee,surrendered:p.onSurrender,defeated:p.onDefeat}[status];
    return [patch(id,{status,fighting:false}),...(extra ?? [])];
  }
  function threaten(s,id,place,effects,fact=profiles[id].witnessFact) {
    const p = profiles[id], witnesses = ids.filter(k => present(s,k,place) && ready(s.actors[k]));
    if (fact) effects.push({fact,value:true},{witness:witnesses,fact});
    const status = p.fear >= 2 ? withdrawn(p) : 'hostile';
    if (status !== 'hostile') effects.push(...aftermath(id,status));
    else effects.push(patch(id,{status,fighting:true}));
    for (const k of witnesses) {
      if (k === id) continue;
      const q = profiles[k];
      if (q.fear >= 2) effects.push(...aftermath(k,withdrawn(q)));
      else if (status === 'hostile' && q.allies?.includes(id))
        effects.push(patch(k,{status:'helping',assists:id,priorStatus:s.actors[k].status}));
    }
    return p.name+' · '+status;
  }
  // Trusted host only. Detection is determined outside this module. A
  // reported offense never grants an absent guard knowledge or initiative.
  function incident(s,place,id,fact) {
    assert(!locked(s) && profiles[id]?.offenses?.includes(fact),'Unknown or interrupted offense');
    assert(ready(s.actors[id]) && present(s,id,place),'Unavailable witness');
    const effects = [];
    return {text:threaten(s,id,place,effects,fact),seconds:0,effects:structuredClone(effects)};
  }
  function resolve(s,place,party,command,roll) {
    const choice = choices(s,place,party).find(c => c.id === command);
    assert(choice,'Unavailable actor choice');
    const {actor:id,line,member,sheet} = choice, p = profiles[id], a = s.actors[id];
    const effects = [], draw = n => roll(n,command);
    const result = (text,seconds=6) => ({text,seconds,effects:structuredClone(effects)});
    if (line) {
      const c = line.check;
      const passed = !c || Roll.resolve({kind:'check',dc:c.dc,
        mod:c.bonus ?? DMRules.mod(party[0].scores.cha)},draw).passes;
      if (line.once !== false) effects.push(patch(id,{said:[...(a.said ?? []),line.id]}));
      effects.push(...((passed ? line.effects : c.failureEffects) ?? []));
      let answer = passed ? line.text : c.failureText;
      if (passed ? line.threat : c.failureThreat) answer += ' '+threaten(s,id,place,effects);
      return result(answer);
    }
    if (!a.fighting && !member) {
      if (a.status !== 'hostile') return result(p.fallback);
      effects.push(patch(id,{fighting:true}));
      return result('Facing '+p.name);
    }
    const helpers = ids.filter(k => s.actors[k].assists === id && s.actors[k].status === 'helping');
    if (!a.fighting) {
      const reaction = threaten(s,id,place,effects);
      if (p.fear >= 2) return result(reaction);
      for (const e of effects) if (e.patch?.assists === id) helpers.push(e.actor);
    }
    function close(status) {
      for (const k of helpers) effects.push(patch(k,{status:s.actors[k].priorStatus ?? s.actors[k].status,assists:null,priorStatus:null}));
      effects.push(...aftermath(id,status));
    }
    if (!member) {
      close('hostile');
      return result('You disengage from '+p.name+'.');
    }
    const enemy = p.combat, before = a.hp ?? enemy.hp;
    const {hp,text:attack} = strike(member,sheet,enemy,before,draw);
    effects.push(patch(id,{hp}));
    if (!hp || p.fear >= 1 && 2*hp <= enemy.hp) {
      const status = hp ? withdrawn(p) : 'defeated';
      close(status);
      return result(attack+' '+p.name+' · '+status);
    }
    const left = sheet.hp-(wounds(s)[member] ?? 0);
    const {hp:after,text:reply} = strike(p.name,enemy,sheet,left,draw,Number(helpers.some(k => present(s,k,place))));
    effects.push(patch(owner,{wounds:{...wounds(s),[member]:sheet.hp-after}}));
    if (!after) {
      effects.push(patch(owner,{knockedOut:[...(s.actors[owner].knockedOut ?? []),member]}));
      close('hostile');
    }
    return result(attack+' '+reply+(!after?' Forced to withdraw.':''));
  }
  validate(initial);
  return {options,resolve,locked,validate,available,incident};
}
module.exports = {compile};
