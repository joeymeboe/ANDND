// A disposable Bell Lane exercise. Rules, clock and maps are local to this story.
// All state is JSON. The renderer receives view()/actions(), never the save itself.
const WorldRules = (() => {
  'use strict';
  const roles = {
    scout:  {hp:10, slots:1, speed:35, focuses:['agility','insight']},
    warden: {hp:12, slots:1, speed:30, focuses:['vigor','insight']},
    mystic: {hp:8,  slots:3, speed:30, focuses:['insight','agility']}
  };
  const places = {
    lane:['Bell Lane',0], market:['Market',0], hall:['Bell Hall',0],
    loft:['Bell loft',1], cellar:['Old cellar',-1]
  };
  const edges = [['lane','market'], ['lane','hall'], ['hall','loft'],
                 ['hall','cellar'], ['market','cellar']];
  const prices = {tonic:4, lantern:6};
  const objectives = {
    offered:'Talk to Mara in Bell Lane.',
    pledged:'Sound the bell in the loft or arrange a signal with Ivo before minute 30.',
    rung:'You rang the bell in time.',
    arranged:'Ivo sent the signal in time.',
    missed:'The ferry left without a signal.'
  };
  const results = {
    victory:    ['The trial ends in victory.', 3, 2],
    negotiated: ['You agreed on a truce.',     2, 2],
    withdrawal: ['You left the trial.',        0, 0],
    defeat:     ['The trial ended in defeat.', 0, 0]
  };
  const copy = x => JSON.parse(JSON.stringify(x));
  const object = x => x !== null && typeof x === 'object' && !Array.isArray(x);
  const own = (o,k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o,k);
  const fields = (o,keys) => object(o) && Object.keys(o).every(k => keys.includes(k));
  const idOk = id => typeof id === 'string' && /^[\w.:-]{1,128}$/.test(id);
  const nat = n => Number.isSafeInteger(n) && n >= 0;
  function requireRule(ok,message) { if (!ok) throw new Error(message); }
  // JSON objects may have been serialized with a different key order.
  function equal(a,b) {
    if (a === b) return true;
    if (!a || !b || typeof a !== 'object' || typeof b !== 'object' ||
        Array.isArray(a) !== Array.isArray(b)) return false;
    const keys=Object.keys(a);
    return keys.length===Object.keys(b).length && keys.every(k=>own(b,k)&&equal(a[k],b[k]));
  }

  function derive(p) {
    const role=roles[p.role];
    p.stats={agility:10,vigor:10,insight:10};
    p.stats[p.focus]+=4+Math.floor(p.level/2);
    p.maxHp=role.hp+3*(p.level-1);
    p.maxSlots=role.slots+Math.floor(p.level/2);
    p.speed=role.speed;
  }
  
  
  
  // Announcements are audible across the district. Only the closing call
  // interrupts a rest. A missed deadline wins a tie with arrival.
  
  
  // One list of legal commands drives both the menu and input validation.
  // Closures are built on demand. None are persisted in the save.
  

  

  
  // The input log is authoritative. Validate derived state, costs and legal
  // transitions through replay on load, including all one-time results.
  function restore(snapshot) {
    requireRule(object(snapshot)&&snapshot.version===1&&Array.isArray(snapshot.history)&&
                snapshot.history.length===snapshot.revision,'Unsupported world save');
    const requests=new Set(), fights=new Set();
    for(const command of snapshot.history) {
      requireRule(object(command)&&!requests.has(command.id),'Duplicate request');
      requests.add(command.id);
      if(command.kind==='encounter') {
        requireRule(!fights.has(command.encounterId),'Duplicate result');
        fights.add(command.encounterId);
      }
    }
    throw Error('World history requires the original replay reader.');
  }
  
  
  function view(w,viewer='pc') {
    if(viewer==='pc') {
      return {revision:w.revision,minute:w.minute,location:w.location,
              place:places[w.location][0],floor:places[w.location][1],
              quest:objectives[w.quest],pc:copy(w.pc),journal:w.journal.slice(),
              effects:w.glowUntil?['Glow · '+(w.glowUntil-w.minute)+' min']:[]};
    }
    requireRule(own(w.people,viewer),'Unknown viewer');
    const npc=w.people[viewer];
    return {name:npc.name,memories:npc.memories.slice()};
  }
  throw Error('Retired world controller');
})();
if(typeof module!=='undefined' && module.exports) module.exports=WorldRules;
