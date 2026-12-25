// A self-contained practice save. Street preferences and the DM journal have separate owners.
const Trials = ((World, Rules) => {
  'use strict';
  const key = 'andnd.lantern.v1';
  const outcomes = ['defeat', 'victory', 'withdrawal', 'negotiated'];
  const pc = battle => battle.actors.find(actor => actor.id === 'pc');
  const integer = n => Number.isSafeInteger(n) && n >= 0;
  function check(ok, reason) { if (!ok) throw Error(reason); }
  

  function restore(raw) {
    check(raw?.version === 1 && integer(raw.revision) && integer(raw.serial), 'Unknown trial save.');
    const world = World.restore(raw.world);
    const battle = raw.battle === null ? null : Rules.restore(raw.battle);
    if (battle) {
      check(raw.serial > 0 && !battle.outcome && pc(battle)?.maxHp === world.pc.maxHp &&
        raw.result === null, 'Encounter and character disagree.');
    }
    const result = raw.result;
    if (result !== null) {
      check(outcomes.includes(result?.outcome) && integer(result.round) &&
        Array.isArray(result.log) && result.log.every(s => typeof s === 'string'), 'Invalid result.');
    }
    return {version:1, revision:raw.revision, serial:raw.serial, world, battle,
      result:result && {outcome:result.outcome, round:result.round, log:[...result.log]}};
  }

  

  

  // The last combat decision and its consequences share one save generation.
  

  // Suggestions are selectors only. The host constructs the actual command from legal choices.
  const norm = s => s.toLowerCase().trim().replace(/[.!,?·]/g,' ').replace(/\s+/g,' ').trim();
  

  // Optional scripted DM adapter. It receives only display labels, never a save or roll stream.
  

  // Two independent generations. setItem replaces only the older slot. Validate on read.
  // This checksum detects interrupted/corrupt storage, it is not an authentication mechanism.
  function digest(body) {
    let hash = 2166136261;
    for (let i=0;i<body.length;i++) hash = Math.imul(hash ^ body.charCodeAt(i),16777619);
    return hash >>> 0;
  }
  function load(storage) {
    const slots = [0,1].map(i=>storage.getItem(key+'.'+i));
    const valid = [];
    for (const [index,text] of slots.entries()) {
      if (text === null) continue;
      try {
        const {body,sum} = JSON.parse(text);
        if (typeof body !== 'string' || digest(body) !== sum) continue;
        const state = restore(JSON.parse(body));
        if (state.revision%2 !== index) continue;
        valid.push({state,token:text});
      } catch { /* Try the last intact generation. */ }
    }
    check(valid.length || slots.every(x=>x===null), 'Neither trial save can be read. Both copies were preserved.');
    const latest = valid.sort((a,b)=>b.state.revision-a.state.revision)[0];
    return latest ? {...latest, recovered:valid.length < slots.filter(s=>s!==null).length} : null;
  }
  
  throw Error('Retired practice controller');
})(typeof module === 'undefined' ? WorldRules : require('./world.js'),
   typeof module === 'undefined' ? EncounterRules : require('./encounter.js'));
if (typeof module !== 'undefined') module.exports = Trials;
