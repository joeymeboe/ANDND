// House reader 10. Static projection of the reviewed XGE spell routes.
// tests/overnight-racial.cjs checks the
// pinned IDs, eligibility, payments and ability against the desktop evaluator.
const RacialFeat10=(()=>{
  'use strict';
  const key='origin-wood-magic',id='feat-xge-wood-elf-magic';
  const digest='b12bce505b5f547cdfa044bd424e5e85693c07aa1cdb22f68ca7255d3c0954bd';
  const cantrips={'produce-flame':'Produce Flame','druidcraft':'Druidcraft',guidance:'Guidance','poison-spray':'Poison Spray',
    resistance:'Resistance','thorn-whip':'Thorn Whip',shillelagh:'Shillelagh',
    'primal-savagery':'Primal Savagery',frostbite:'Frostbite','control-flames':'Control Flames',gust:'Gust',infestation:'Infestation'};
  const long=id+'-longstrider',trace=id+'-pass-without-trace';
  const note='Wood Elf Magic uses Wisdom. Longstrider needs a component pouch in exploration, once per long rest. Pass without Trace is recorded but cannot be cast here.';
  const tips={
    resistance:'Concentrate for up to a minute to help on one save. Needs a pouch.',
    'thorn-whip':'Needs a pouch. Pull only on a tactical board.',
    shillelagh:'In battle, hold a club or quarterstaff and carry a component pouch.',
    'primal-savagery':'Make a melee spell attack within 5 ft.',
    frostbite:'On a tactical board, hinder the next weapon attack on a failed save.',
    gust:'Push a Medium sentinel directly away on a flat tactical board.',
    infestation:'On a flat tactical board, a failed save can move the target at random. Needs a pouch.',
    'control-flames':'Extinguish your own visible torch or candle. This cannot relight it.'
  };
  const explain=spell=>[tips[spell],note].filter(Boolean).join(' ');
  const high='feat-xge-fey-teleportation',dark='feat-xge-drow-high-magic',step=high+'-misty-step';
  const highKey='origin-fey-teleportation',darkKey='origin-drow-high-magic';
  const held=[trace,dark+'-levitate'];
  const highNote='Gain +1 Intelligence or Charisma. Misty Step uses a bonus action on a tactical board once per short or long rest. Learn Sylvan if you do not already know it.';
  const darkNote='Detect Magic at will during exploration, with concentration. Dispel Magic ends one supported spell you cast on yourself in exploration, once per long rest. Levitate is unavailable.';
  const eligible=(d,o)=>d.origin==='Elf'&&!['mystic','tarocchi'].includes(d.cls)&&['High','Drow'].includes(o.subrace);
  function prepare(d,o){
    if(!eligible(d,o))return;
    const fey=o.subrace==='High',field=fey?highKey:darkKey;
    const value=d.picks?.[field];
    if(!Array.isArray(value)||value.length!==1)return;
    const choice=value[0];
    if(fey){
      if(!['int','cha'].includes(choice)||o.scores[choice]>=20)return;
      o.scores[choice]++;o.bonuses[choice]++;
    }else if(choice!=='detect-magic')return;
    o.picks[field]=[choice];
    o.features.push(fey?high:dark);
    o.traits.push(fey?'Fey Teleportation':'Drow High Magic');
  }
  function options(d,origin,training,gear,excluded){
    // The card class has separate casting and payment rules. The locked
    // Mystic starter has no free origin. Neither can use this projection.
    if(d.origin!=='Elf'||origin.subrace!=='Wood'||['tarocchi','mystic'].includes(d.cls))return {};
    const has=type=>gear?.inventory?.some(i=>i.type===type&&i.quantity>0);
    function omit(reason,label){
      if(excluded)(excluded[reason]??=[]).push(label);
      return false;
    }
    return Object.fromEntries(Object.entries(cantrips).filter(([spell,label])=>{
      if(training.cantrips.includes(spell))return omit('known',label);
      // Class focuses do not pay for a feat. Starting kit or purchased
      // components are rechecked by the gear reader on every rebuild.
      const pouch=['resistance','thorn-whip','shillelagh','infestation'].includes(spell)&&!has('components');
      const weapon=spell==='shillelagh'&&!has('quarterstaff')&&!has('club');
      if(pouch)omit('pouch',label);
      if(weapon)omit('weapon',label);
      return !pouch&&!weapon;
    }));
  }
  function select(d,o,t,picks,gear){
    const selected=d.picks?.[key];
    if(!Array.isArray(selected)||selected.length!==1||typeof selected[0]!=='string'||
       !Object.hasOwn(options(d,o,t,gear),selected[0]))return;
    picks[key]=[selected[0]];
    o.spells.push(selected[0]);
    o.casting='wis';
    o.features.push(id);
    o.traits.push('Wood Elf Magic');
  }
  function award(actor,profile){
    const increase=actor.picks[highKey]?.[0];
    if(increase||actor.picks[darkKey]){
      const provider=increase?high:dark;
      const uses=increase?[{spell:'misty-step',rank:2,pool:step}]:
        [{spell:'detect-magic',rank:1,pool:null},{spell:'levitate',rank:2,pool:held[1]},
         {spell:'dispel-magic',rank:3,pool:dark+'-dispel-magic'}];
      actor.racialAward={actor:actor.id,acquisition:'racial-feat-'+actor.id,kind:'racial-feat',
        since:1,revision:'2014',provider,digest,stat:increase?'int':'cha',uses};
      if(increase){
        // Apply the fixed XGE language after class choices so an existing
        // source of Sylvan grants neither a duplicate nor a substitute.
        if(!profile.languages.includes('Sylvan'))profile.languages.push('Sylvan');
        const after=actor.scores[increase];
        actor.racialAward.increase={stat:increase,before:after-1,after};
      }
      for(const {pool} of uses)if(pool){
        profile.resourceLimits[pool]={max:1,reset:increase?'short-rest':'long-rest'};
        actor.resources[pool]=1;
      }
      return;
    }
    const spell=actor.picks[key]?.[0];
    if(!spell)return;
    actor.racialAward={actor:actor.id,acquisition:'racial-feat-'+actor.id,kind:'racial-feat',
      since:1,revision:'2014',provider:id,digest,stat:'wis',cantrip:spell,
      uses:[{spell:'longstrider',pool:long,rank:1},{spell:'pass-without-trace',pool:trace,rank:2}]};
    for(const pool of [long,trace]){
      profile.resourceLimits[pool]={max:1,reset:'long-rest'};
      actor.resources[pool]=1;
    }
  }
  function field(d,sheet,values){
    if(values?.racialFeat!==true)return null;
    if(eligible(d,sheet.origin)){
      const fey=sheet.origin.subrace==='High';
      return {id:fey?highKey:darkKey,label:fey?'Fey Teleportation · Bonus ability':'Drow High Magic · Bonus feat',
        count:1,group:'Origin',racialNote:fey?highNote:darkNote,
        options:{'':'Skip racial feat',...(fey?{int:'+1 Intelligence',cha:'+1 Charisma'}:{'detect-magic':'Drow High Magic'})}};
    }
    const excluded={},choices=options(d,sheet.origin,sheet.training,sheet.gear,excluded);
    const exclusions=[];
    if(excluded.known)exclusions.push('Already learned through your class — '+excluded.known.join(', ')+'.');
    if(excluded.pouch)exclusions.push('A component pouch is required for '+excluded.pouch.join(', ')+'.');
    if(excluded.weapon)exclusions.push('Shillelagh requires a club or quarterstaff.');
    return Object.keys(choices).length?{id:key,label:'Wood Elf Magic · Bonus cantrip',count:1,exclusions,
      options:{'':'Skip racial feat',...choices},group:'Origin'}:null;
  }
  function clear(d){
    if(!d?.picks)return false;
    const recalculate=!!d.picks[highKey];
    for(const id of [key,highKey,darkKey])delete d.picks[id];
    return recalculate;
  }
  function summary(a){
    if(a.provider===high)return ['Fey Teleportation','+1 '+a.increase.stat.toUpperCase()+' · '+highNote];
    if(a.provider===dark)return ['Drow High Magic',darkNote];
    return ['Wood Elf Magic',cantrips[a.cantrip]+' · '+explain(a.cantrip)];
  }
  const innateName=(features,spell)=>features?.includes(id)&&Object.hasOwn(cantrips,spell)?cantrips[spell]:null;
  return Object.freeze({key,id,long,trace,step,high,innateName,held:Object.freeze(held),prepare,select,award,field,clear,note,explain,summary});
})();
