'use strict';
// Derived review bindings for Gunpowder & Goblins, Louis Lucien (2021).
// Adaptation, CC BY-SA 3.0. Source and license URLs below.
const assert=require('node:assert/strict');
const {verify}=require('./index.cjs');
const data=require('../../shared-world/mine-data.json');
const required={den:['patrol','vault','supply'],powder:['keg','sluice'],cistern:['basin','dies'],
  smith:['forge','construct','tools','alcove','deep'],lab:['table'],trove:['hoard','vein']};
const checks={required,gates:['unlocked','drained'],handlers:['camp','supply','patrol','keg','dies','tools','forge','construct','table','vein','hoard']};
const sheet={
  sha256:'2fb5c181b21aabe8db0056db3a32ce52759dbcfa960eea28427da8589b367bb9',checks,
  bindings:[
    {from:1,to:2,exception:'Title and premise adapted to launcher'},
    {from:3,exception:'Weapon dice, range and reload in combat reducer, tested separately'},
    {from:4,area:'den',encounter:'goblins'},
    {from:5,area:'powder',encounter:'goblins',component:'powder'},
    {from:6,to:13,area:'cistern',component:'water'},
    {from:14,area:'smith',encounter:'pickaxes',component:'guardians'},
    {from:15,to:28,area:'lab',component:'brews',table:12,cache:true},
    {from:29,to:41,area:'trove',component:'treasure',table:10},
    {from:42,to:44,exception:'Author and license in pack, contact excluded'}
  ]
};
const components={
  powder:{kind:'ignition',area:'powder',base:'keg',line:5,trapDie:10,damage:[8,6],spent:'burnt',dc:15},
  water:{kind:'measure',area:'cistern',base:'basin',line:6,capacities:[5,3],goal:4,opens:'drained'},
  plans:{kind:'recipe',area:'smith',base:'forge',line:14,requires:'plans',tools:['smith','tinker'],cost:1,seconds:3600,
    products:{rifle:'Long-rifle',blunderbuss:'Blunderbuss'}},
  guardians:{kind:'disturb',area:'smith',base:'construct',line:14,extra:1},
  brews:{kind:'cache',area:'lab',base:'table',line:15,die:12,count:12},
  treasure:{kind:'disturb',area:'trove',base:'hoard',line:29,extra:0}
};
const encounters={den:[5,10],powder:[2,2],smith:[5,10],trove:[1,1]};
const effects='poisoned blinded magnetized mushroom hovering slippery smoke inverted musical golden truthful restore'.split(' ');
const spells='Fire Levitation Charm Health Sleep Ice Teleportation Darkness Lightning Acid'.split(' ');
function validate(pack){
  const info=verify(pack,checks);
  assert.equal(pack.author,'Louis Lucien');
  assert.equal(pack.license,'https://creativecommons.org/licenses/by-sa/3.0/');
  assert.equal(pack.source,'https://friendorfoe.com/d/One%20Page%20Dungeon/1PDC%202021.pdf#page=75');
  for(const {area,from} of sheet.bindings)if(area)assert.equal(pack.areas[area].line,from);
  assert.deepEqual(pack.components,components,'component contract');
  assert.deepEqual(pack.encounters,encounters,'encounter contract');
  for(const [id,bounds] of Object.entries(encounters)){
    for(let count=bounds[0];count<=bounds[1];count++){
      const {list}=data.encounters.find(r=>r.id===id&&r.count===count);
      assert.equal(list.length,count+(id==='smith'?1:0));
      if(id==='smith'){
        assert.equal(list.filter(a=>a.cls==='armor').length,1);
        assert.equal(list.filter(a=>a.cls==='tool'&&a.flying).length,count);
      }else if(id==='trove')assert(list[0].cls==='mage'&&list[0].level===9);
      else assert(list.every(a=>a.cls==='goblin'&&a[id==='den'?'rifle':'blunderbuss']&&a.ammo>0));
    }
  }
  // Catalog admission is data-only. Runtime dispatch and expiration are
  // checked against actual session snapshots by edges54.cjs.
  assert.deepEqual(data.pack,pack);
  assert.equal(data.encounters.length,14);
  assert.deepEqual(data.potions.map(([kind])=>kind),effects);
  assert.deepEqual(data.jewels,spells);
  assert.equal(info.revision,'73393bc0c90841ccd8e2c613c254f4fd2143c9e5f1b44e2de18ea2345400949e','review changed pack');
  return {...info,requirements:Object.values(required).flat().length+Object.keys(components).length+
    Object.keys(encounters).length+effects.length+spells.length};
}
module.exports={sheet,validate};
