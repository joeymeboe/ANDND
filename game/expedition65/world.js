// Gunpowder & Goblins by Louis Lucien, adapted campaign and staging.
// CC BY-SA 3.0. See data.js for the source. Descriptions and v1 format only.
((pack)=>{
  'use strict';
  const {powder,water,plans,brews}=pack.components;
  const copy=x=>JSON.parse(JSON.stringify(x));
  const room=s=>pack.areas[s.area];
  
  const props=s=>room(s).props.map(p=>{
    if(p.base==='basin'&&s.flags.drained)return {...p,kind:'stairs',name:'Exposed staircase'};
    if(p.base==='keg'&&s.flags.burnt)return {...p,kind:'ore',name:'Charred hoops'};
    if(p.base==='construct'&&s.flags.smith)return {...p,kind:'loot',name:'Broken sentinel'};
    if(p.base==='patrol'&&s.flags.den)return {...p,kind:'loot',name:'Fallen guards'};
    return p;
  });
  const waterText=s=>s.water.map((n,i)=>n+'/'+water.capacities[i]+' gal').join(' · ');
  
  function objective(s){
    const f=s.flags;
    if(s.mode==='complete')return 'Expedition complete';
    if(s.mode==='defeat')return 'The expedition has fallen';
    if(s.mode==='combat')return s.area==='den'?'Fight or reach the vault and escape':'Survive the encounter';
    if(s.approach==='entry')return 'Choose how to pass the rifle guards';
    if(f.treasure)return 'Finish at the chest or explore further';
    if(f.trove)return 'Collect the hoard';
    if(!f.unlocked)return 'Open the dwarven vault';
    if(s.area==='den')return 'Enter the vault';
    if(!f.drained)return s.area==='powder'?'Find the quenching tunnel':f.jugs?'Set 4 gal on the pedestal · '+waterText(s):'Examine the fountain';
    if(s.area==='cistern')return 'Descend the exposed stair';
    if(s.area==='trove')return 'Investigate the chest';
    return 'Explore the workings and find the source of the guns';
  }
  const revision='mine-2014-v1';
  function finalState({initial,commands,...state}){return JSON.stringify(state)}
  function checkEnvelope(json){
    const x=typeof json==='string'?JSON.parse(json):json;
    if(x?.version!==1||x.revision!==revision||typeof x.expected!=='string'||!Array.isArray(x.commands)||!Array.isArray(x.party)||x.party.length!==2||
      !Number.isSafeInteger(x.seed))throw Error('Invalid expedition save');
    throw Error('Retired expedition gameplay');
  }
  throw Error('Retired expedition gameplay');
})(typeof Mine65!=='undefined'?Mine65:require('./data.js'));
