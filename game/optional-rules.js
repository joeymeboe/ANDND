// Keep older campaigns on their saved preference schema. Only an eligible reader activates effects.
const OptionalRules=(()=>{
  'use strict';

  const carryChoices=Object.freeze([
    Object.freeze({value:'standard',label:'Standard'}),
    Object.freeze({value:'increased',label:'Increased'}),
    Object.freeze({value:'unlimited',label:'Unlimited'})
  ]);
  const catalog=Object.freeze([
    {key:'carry',label:'Carry weight',default:'standard',choices:carryChoices,
      activeDescription:'Standard allows 15 lb per Strength point. Increased doubles that limit. Unlimited removes it. Unweighed goods are listed separately.',
      description:'Planned carry weight choices are Standard, Increased, and Unlimited. The increased amount is not decided.'},
    {key:'fastRun',label:'Fast run',default:false,
      activeDescription:'Explore at 2× animation speed from your next walk. Paths, movement limits, game time and combat stay the same. Reduced motion still skips the animation.',
      description:'Fast run is saved for later. This campaign uses standard walking speed.'},
    {key:'racialFeat',label:'Racial feat at creation',default:false,
      activeDescription:'High elves, wood elves and drow can choose one racial feat or skip it. Each choice lists unavailable effects.',
      description:'Planned extra racial feat for a character with an eligible option at creation.'},
    {key:'quickAttune',label:'Quick attunement',default:false,
      description:'Saved for later. This campaign cannot yet verify eligible item bonds. The planned cost is one action to attune and ten minutes to end a bond.'},
    {key:'fiveFootDiagonals',label:'Five-foot diagonals',default:false,
      description:'Standard on square battle maps either way. Each legal diagonal costs 5 feet before modifiers. Blocked corners stay blocked. House walks and hex maps have no diagonal step.'},
    {key:'countercharm',label:'Expanded Countercharm',default:false,
      activeDescription:'Bard or Paladin level 6. Spend one action to end Charmed and Frightened on yourself and friendly party members who hear you within 30 feet. Unavailable at House milestones.',
      description:'Saved for later. Expanded Countercharm requires Bard or Paladin level 6 and a campaign with rule support.'},
    {key:'tripleMoxie',label:'Triple Pugilist Moxie',default:false,
      activeDescription:'Triple Moxie from level 2. Spent points stay spent. Ability costs stay the same.',
      description:'Saved for campaigns supporting triple Pugilist Moxie.'},
    {key:'triplePsi',label:'Triple Mystic Psi Points',default:false,
      activeDescription:'Triple the psi pool for every Mystic. Spent points stay spent. The limit per power stays the same.',
      description:'Saved for campaigns supporting triple Mystic psi points.'},
    {key:'houseLevels',label:'Death House · Accelerated leveling',default:false,
      activeDescription:'Each new encounter won gives the surviving party one level, up to 5. Reach at least level 2 upstairs on the third floor, 3 in the dungeon and 5 before the finale. Explored areas count on your next action. Clairvoyants stop at 3.',
      description:'Saved for Death House campaigns that support accelerated leveling.'},
    {key:'increasedXp',label:'Increased XP',default:false,
      description:'Death House uses milestones. This setting has no effect here. Eligible XP campaigns can double new experience awards.'},
    {key:'quickRitual',label:'One-action rituals outside combat',default:false,
      activeDescription:'Eligible rituals take one action (6 seconds) outside combat. Materials, concentration and spell durations stay the same.',
      description:'Planned one-action casting for eligible rituals outside combat.'},
    {key:'extendedBuffs',label:'Extended buffs outside combat',default:false,
      activeDescription:'New timed spell buffs and detection rituals last until a rest or the first fight. Their normal timers start in that fight and keep running afterward. Concentration still matters.',
      description:'Planned buff duration continues until a rest or combat. The normal countdown starts with combat and continues afterward.'},
    {key:'showEnemyHp',label:'Show enemy HP numbers',default:false,
      description:'Show current and maximum HP beside visible enemy health bars in this campaign. The bars still change color when numbers are off.'}
  ].map(item=>Object.freeze({...item,enabled:false})));

  const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
  function record(value){
    if(!value||typeof value!=='object'||Array.isArray(value))return false;
    const proto=Object.getPrototypeOf(value);
    return proto===Object.prototype||proto===null;
  }
  function fields(value,allowed,required){
    if(!record(value))throw new TypeError('Invalid rule preferences.');
    for(const key of Reflect.ownKeys(value)){
      if(typeof key!=='string'||!allowed.includes(key))throw new TypeError('Invalid rule preferences.');
      const desc=Object.getOwnPropertyDescriptor(value,key);
      if(!desc?.enumerable||!own(desc,'value'))throw new TypeError('Invalid rule preferences.');
    }
    if(!required.every(key=>own(value,key)))throw new TypeError('Invalid rule preferences.');
  }
  function defaults(){return {v:1,values:{}}}
  function normalize(selection){
    fields(selection,['v','values'],['v','values']);
    if(selection.v!==1)throw new TypeError('Unsupported rule preference version.');
    fields(selection.values,catalog.map(item=>item.key),[]);
    const values={};
    for(const item of catalog){
      if(!own(selection.values,item.key))continue;
      const value=selection.values[item.key];
      if(item.choices){
        if(!item.choices.some(choice=>choice.value===value))throw new TypeError('Invalid rule preference value.');
      }else if(typeof value!=='boolean')throw new TypeError('Invalid rule preference value.');
      if(value!==item.default)values[item.key]=value;
    }
    return {v:1,values};
  }
  function equal(a,b){
    return JSON.stringify(normalize(a))===JSON.stringify(normalize(b));
  }
  return Object.freeze({catalog,defaults,normalize,equal});
})();
if(typeof module!=='undefined'&&module.exports)module.exports=OptionalRules;
