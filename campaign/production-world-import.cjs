// Desktop boundary for a future approved regional handoff. Review-only
// inventories have no path through this function. The host retains the grant
// fingerprint independently, separate from both imported documents.
'use strict';
const A=require('../game/area.js');
const World=require('../game/dm-world.js');
const digest=x=>A.hash(A.canonical(x));
function connect(scenarioText,grantText,trustedGrantHead){
  try{
    const requireValue=v=>{if(!v)throw Error();};
    const grant=A.parse(grantText,262144,10);
    const scenario=A.parse(scenarioText,524288,16);
    A.keys(grant,'format authority sourceRevision id revision basis regions routes quests people factions events outcomes unresolved');
    requireValue(grant.format===1&&grant.authority==='approved-for-play'&&digest(grant)===trustedGrantHead);
    requireValue(typeof grant.sourceRevision==='string'&&/^[a-f0-9]{64}$/.test(grant.sourceRevision));
    requireValue(Array.isArray(grant.unresolved)&&grant.unresolved.length===0);
    requireValue(scenario.id===grant.id&&scenario.revision===grant.revision&&digest(scenario)===grant.basis);
    const match=(expected,rows)=>{
      requireValue(Array.isArray(expected)&&expected.length===rows.length);
      const compare=(a,b)=>a.id<b.id?-1:a.id>b.id?1:0;
      requireValue(A.canonical([...expected].sort(compare))===A.canonical(rows.sort(compare)));
    };
    match(grant.regions,scenario.regions.map(({id,entry,revision})=>({id,entry,revision})));
    match(grant.routes,scenario.links.map(({id,from,to,entry,exit,pair})=>({id,from,to,entry,exit,pair})));
    match(grant.quests,scenario.quests.map(({id,revision})=>({id,revision})));
    for(const group of ['people','factions','events','outcomes'])
      match(grant[group],scenario[group].map(({id})=>({id})));
    return World.compile(scenario);
  }catch{
    throw Error('Regional approval or content mismatch.');
  }
}
module.exports={connect};
