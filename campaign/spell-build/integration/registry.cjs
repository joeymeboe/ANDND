'use strict';
// Fixed family imports and reviewed ID/level pairs. Never import a module by
// an ID supplied by a save, the book, a journal entry or a phone.
const roster=require('./roster.json');
const loaders={
  pools:()=>require('./pools.cjs'),
  durations:()=>require('./durations.cjs'),
  knowledge:()=>require('./knowledge.cjs'),
  combat:()=>require('./combat.cjs'),
  world:()=>require('./world.cjs')
};
function install(group){
  for(const [family,rows] of Object.entries(roster)){
    const load=loaders[family];
    if(typeof load!=='function')throw Error('Unreviewed family '+family);
    for(const [id,level] of Object.entries(rows)){
      if(![0,1].includes(level))throw Error('Invalid entry level '+id);
      group(level,'pilot',true,[[id,load]]);
    }
  }
}
module.exports={install};
