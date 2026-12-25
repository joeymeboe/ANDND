const BellQuest = (() => {
  'use strict';
  const check = (ok,msg) => { if(!ok)throw Error(msg); };
  const copy = value => JSON.parse(JSON.stringify(value));
  const start = {x:-.8,y:-1,yaw:2.55};
  const tower = {x:-.3,y:3.6,yaw:.84};
  const lead = 'Mara is waiting outside the bakery on Bell Lane.';
  const promise = 'I promised Mara I’d look for her son near the gate.';
  const discovery = 'I followed the flour prints. Mara’s boy waved from the watchtower.';
  const report = 'I told Mara where to find her son. She’s bringing him a warm loaf.';

  

  
  

  function resources(next,cmd,previous) {
    const d=cmd.battle?.duel;
    const hp=cmd.hp??d?.hp??next.hp, foe=cmd.foe??d?.foe??next.foe;
    const book=cmd.book??d?.book??next.book;
    check((hp<=next.hp || next.version===2 && cmd.kind==='battle') && foe<=next.foe && book.slots.every((n,i)=>n<=next.book.slots[i]),
      'Re-entering the trail cannot restore health or spell slots.');
  }

  

  return Object.freeze({});
})();
