// Detached class calculations for the owner's reviewed edition. No save importer
// or campaign permission is exposed here. Gameplay still uses Characters.
'use strict';
const abilities=['str','dex','con','int','wis','cha'];
const training=[4,8,12,16,19];
const physical=['str','dex','con'];
// First eligible level for each tracked expenditure, from the reviewed edition.
const limited={bloodied:3,'down-but-not-out':9,spirit:18};
const needs=ok=>{if(!ok)throw Error('Ineligible class calculation')};
const integer=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const mod=n=>Math.floor((n-10)/2);

// A source table alone never selects these rules. The same pack checks as the
// game come first. All inputs are parsed as strict JSON in the caller.
function plan(A,P,pack,request){
  P.validate(pack);
  needs(P.independent(pack)&&pack.id==='pugilist'&&pack.revision===35);
  const [base,club]=pack.options;
  needs(club.id==='sweet-science'&&club.parent===base.id);
  A.keys(request,'level scores improvements','hpRolls');
  const {level,improvements}=request;
  needs(integer(level,1,20));
  A.keys(request.scores,abilities.join(' '));
  const scores={...request.scores};
  needs(abilities.every(a=>integer(scores[a],3,20)));
  const due=training.filter(n=>n<=level);
  needs(Array.isArray(improvements)&&improvements.length===due.length);
  const rolls=Object.hasOwn(request,'hpRolls')?request.hpRolls:Array(level-1).fill(null);
  needs(Array.isArray(rolls)&&rolls.length===level-1&&
    rolls.every(n=>n===null||integer(n,1,base.hitDie)));
  const steps=[];
  let baseHp=base.hitDie;
  for(let n=1;n<=level;n++){
    const [row,proficiency,die,maxMoxie]=base.progression[n-1];
    needs(row===n);
    const index=due.indexOf(n);
    if(index>=0){
      const grant=improvements[index];
      A.keys(grant,'level gains');
      needs(grant.level===n&&Array.isArray(grant.gains)&&grant.gains.length===2);
      for(const a of grant.gains)needs(abilities.includes(a)&&++scores[a]<=20);
    }
    if(n===20)for(const a of ['str','con'])scores[a]=Math.min(22,scores[a]+2);
    const saves=Object.fromEntries(abilities.map(a=>[a,mod(scores[a])+
      (base.saves.includes(a)||n>=7&&a==='dex'?proficiency:0)]));
    // Fixed gains remain the default. Explicit rolls start at level 2.
    // Apply the current Constitution modifier to every earned level.
    if(n>1){
      const gain=rolls[n-2]??(base.hitDie/2+1);
      needs(gain+mod(scores.con)>=1);
      baseHp+=gain;
    }
    const hp=baseHp+n*mod(scores.con);
    steps.push({level:n,scores:{...scores},proficiency,die,maxMoxie,maxHp:hp,
      ac:base.defense+mod(scores.con),attack:proficiency+mod(scores.str),
      damage:mod(scores.str),attacks:n>=5?2:1,magical:n>=6,saves,
      psychicResistance:n>=10,physicalSaveAdvantage:n>=14,
      capacityMultiplier:n>=15?2:1,objectDamageMultiplier:n>=15?2:1,
      standingJumpMatchesRunning:n>=15,club:n>=3,
      counterCost:n>=3?club.counterCost:null,followCost:n>=6?club.followCost:null,
      counterRefund:n>=11?1:0,knockout:n>=17});
  }
  return {format:1,scope:'Class planning only',steps};
}

// Pure adjudication of individual, already triggered outcomes. The caller owns
// turn order, legal targets, dice, effect durations and actual state commits.
function resolve(A,step,e){
  const n=step.level;
  const points=()=>needs(integer(e.moxie,0,step.maxMoxie));
  function spent(){
    needs(Array.isArray(e.spent)&&e.spent.length<=3&&new Set(e.spent).size===e.spent.length);
    for(const key of e.spent)needs(typeof key==='string'&&Object.hasOwn(limited,key)&&n>=limited[key]);
    return e.spent;
  }
  function damageTrigger(){
    // The encounter supplies the effective maximum after resolving any
    // reductions, including exhaustion. This planner models an unbuffed kit.
    needs(integer(e.maxHp,1,step.maxHp)&&integer(e.before,1,e.maxHp)&&integer(e.after,0,e.before-1));
    const used=spent();
    needs(n>=limited[e.kind]&&!used.includes(e.kind));
    return [...used,e.kind];
  }
  switch(e.kind){
    case 'sequence':
      return require('./player-sequence.cjs').run(A,step,e,action=>resolve(A,step,action));
    case 'loadout':{
      // An equipment tag describes a reviewed game item. A player cannot add
      // a custom category or obtain an item by running the comparison.
      A.keys(e,'kind armor shield hands finesse');
      needs(['none','light','other'].includes(e.armor)&&typeof e.shield==='boolean'&&
        Array.isArray(e.hands)&&e.hands.length<=2&&typeof e.finesse==='boolean');
      const accepted=['simple-melee','improvised','whip'];
      const proficient=[...accepted,'simple-two-handed','simple-ranged','hand-crossbow'];
      needs(e.hands.every(k=>proficient.includes(k)||k==='other'));
      const defense=!e.shield&&e.armor!=='other';
      const eligible=defense&&e.hands.every(k=>accepted.includes(k))&&!e.finesse;
      return {trained:e.hands.map(k=>proficient.includes(k)),classAc:defense?step.ac:null,
        classDie:eligible?step.die:null,bonusAfterUnarmedAttack:eligible};
    }
    case 'exertion':{
      A.keys(e,'kind capacity standing running damage target source');
      needs([e.capacity,e.standing,e.running,e.damage].every(v=>integer(v,0,100000))&&
        e.standing<=e.running&&['creature','object'].includes(e.target)&&
        ['unarmed','melee','other'].includes(e.source));
      return {capacity:e.capacity*step.capacityMultiplier,
        standing:step.standingJumpMatchesRunning?e.running:e.standing,
        damage:e.target==='object'&&e.source!=='other'?e.damage*step.objectDamageMultiplier:e.damage};
    }
    case 'brace':{
      A.keys(e,'kind moxie roll');
      points();needs(n>=2&&e.moxie>0&&integer(e.roll,1,step.die));
      return {bonusAction:1,moxie:e.moxie-1,tempHpOffered:Math.max(0,e.roll+n+mod(step.scores.con))};
    }
    case 'combination':{
      A.keys(e,'kind moxie immediatelyAfterAttack sameTarget hits followHit');
      points();needs(n>=2&&e.moxie>0&&e.immediatelyAfterAttack===true);
      needs(Array.isArray(e.hits)&&e.hits.length===2&&e.hits.every(v=>typeof v==='boolean'));
      needs(typeof e.sameTarget==='boolean'&&(e.followHit===null||typeof e.followHit==='boolean'));
      const canFollow=step.followCost!==null&&e.moxie-1>=step.followCost&&e.sameTarget&&e.hits.every(Boolean);
      const follow=e.followHit!==null;
      needs(!follow||canFollow);
      return {bonusAction:1,moxie:e.moxie-1-(follow?step.followCost:0),attacks:follow?3:2,canFollow,prone:e.followHit===true};
    }
    case 'deep':{
      A.keys(e,'kind');
      needs(n>=4);
      return {bonusAction:1,remaining:60};
    }
    case 'resistance':{
      A.keys(e,'kind remaining elapsed exhaustion type damage');
      needs(integer(e.remaining,0,60)&&(!e.remaining||n>=4)&&integer(e.elapsed,0,Number.MAX_SAFE_INTEGER));
      needs(integer(e.exhaustion,0,5)&&integer(e.damage,0,100000));
      const physicalDamage=['bludgeoning','piercing','slashing'].includes(e.type);
      needs(physicalDamage||['psychic','other'].includes(e.type));
      const remaining=Math.max(0,e.remaining-e.elapsed);
      const expired=e.remaining>0&&remaining===0;
      const resistant=physicalDamage&&remaining>0||e.type==='psychic'&&step.psychicResistance;
      return {remaining,exhaustion:e.exhaustion+Number(expired),resistant,damage:resistant?Math.floor(e.damage/2):e.damage};
    }
    case 'activity':{
      A.keys(e,'kind action');
      needs(['carouse','shadowbox','spar'].includes(e.action));
      return {countsAsLight:n>=2};
    }
    case 'settlement':{
      // Each fact is scoped to a single caller-supplied settlement. Never
      // add hidden places or infer an eight-hour stay from a rest event.
      A.keys(e,'kind place current residentOf carousingSeconds restedCarousing magical skill ability');
      needs(A.id(e.place)&&(e.current===null||A.id(e.current))&&(e.residentOf===null||A.id(e.residentOf)));
      needs(integer(e.carousingSeconds,0,Number.MAX_SAFE_INTEGER)&&typeof e.restedCarousing==='boolean'&&
        typeof e.magical==='boolean'&&abilities.includes(e.ability)&&['Persuasion','Intimidation','other'].includes(e.skill));
      const familiar=n>=2&&e.carousingSeconds>=8*3600;
      const advantage=n>=13&&e.restedCarousing&&e.residentOf===e.place&&e.ability==='cha'&&e.skill!=='other';
      return {knowsPublicLocations:familiar,preventsGettingLost:familiar&&e.current===e.place&&!e.magical,advantage};
    }
    case 'save':{
      A.keys(e,'kind ability effect');
      needs(abilities.includes(e.ability)&&['stunned','unconscious','other'].includes(e.effect));
      return {bonus:step.saves[e.ability],advantage:step.physicalSaveAdvantage&&physical.includes(e.ability)||
        n>=10&&e.effect!=='other'};
    }
    case 'reroll':{
      A.keys(e,'kind moxie failed');
      points();needs(n>=14&&e.failed===true&&e.moxie>0);
      return {moxie:e.moxie-1,keep:'second'};
    }
    case 'shake':{
      A.keys(e,'kind effects remove');
      needs(n>=7&&Array.isArray(e.effects)&&e.effects.length<=64&&integer(e.remove,0,e.effects.length-1));
      needs(e.effects.every(v=>['charmed','frightened','other'].includes(v))&&e.effects[e.remove]!=='other');
      return {action:1,effects:e.effects.filter((_,i)=>i!==e.remove)};
    }
    case 'bloodied':{
      A.keys(e,'kind before after maxHp reaction boost spent');
      const used=damageTrigger();
      needs(e.after>0&&e.after*2<=e.maxHp&&e.reaction===true&&typeof e.boost==='boolean');
      if(e.boost){
        needs(n>=limited['down-but-not-out']&&!used.includes('down-but-not-out'));
        used.push('down-but-not-out');
      }
      // Return an offer so the caller can resolve existing temporary HP.
      return {spent:used,reaction:1,moxie:step.maxMoxie,tempHpOffered:Math.max(0,n+mod(step.scores.con)),
        ...(e.boost?{strikeBonus:step.proficiency,seconds:60}:{})};
    }
    case 'spirit':{
      A.keys(e,'kind before after maxHp exhaustion moxie spent');
      const used=damageTrigger();
      points();needs(e.after===0&&integer(e.exhaustion,0,4));
      return {spent:used,hp:Math.floor(e.maxHp/2),exhaustion:e.exhaustion+1,
        moxie:Math.min(step.maxMoxie,e.moxie+Math.floor(step.maxMoxie/2))};
    }
    case 'rest':{
      A.keys(e,'kind duration hitDice exhaustion','spent');
      needs(['short','long'].includes(e.duration)&&integer(e.hitDice,0,n)&&integer(e.exhaustion,0,5));
      const long=e.duration==='long';
      return {moxie:step.maxMoxie,
        ...(Object.hasOwn(e,'spent')?{spent:spent().filter(k=>!long&&k!=='bloodied')}:{}),
        hitDice:long?Math.min(n,e.hitDice+(n===20?n:Math.max(1,Math.floor(n/2)))):e.hitDice,
        exhaustion:long?Math.max(0,e.exhaustion-(n===20?2:1)):e.exhaustion};
    }
    case 'counter':{
      A.keys(e,'kind moxie incoming roll hit');
      points();
      needs(step.club&&e.moxie>=step.counterCost&&integer(e.incoming,1,100000)&&integer(e.roll,1,10));
      const damage=Math.max(0,e.incoming-Math.max(0,e.roll+step.damage+n));
      needs(e.hit===null||!damage&&typeof e.hit==='boolean');
      return {damage,canCounter:damage===0,moxie:e.moxie-step.counterCost+(e.hit?step.counterRefund:0)};
    }
    case 'knockout':{
      A.keys(e,'kind moxie spend rolls remainingHp');
      points();needs(step.knockout&&integer(e.spend,1,e.moxie)&&integer(e.remainingHp,1,100000));
      needs(Array.isArray(e.rolls)&&e.rolls.length===1+2*e.spend&&e.rolls.every(r=>integer(r,1,12)));
      const total=e.rolls.reduce((v,r)=>v+r,n);
      return {moxie:e.moxie-e.spend,damage:0,total,unconsciousMinutes:total>=e.remainingHp?10:0};
    }
    default: throw Error('Unknown class calculation');
  }
}
function calculate(A,P,pack,input){
  A.keys(input,'build cases');
  const report=plan(A,P,pack,input.build);
  needs(Array.isArray(input.cases)&&input.cases.length<=256);
  return {...report,results:input.cases.map(test=>{
    A.keys(test,'level event');
    needs(integer(test.level,1,report.steps.length));
    return {level:test.level,kind:test.event.kind,...resolve(A,report.steps[test.level-1],test.event)};
  })};
}
module.exports={calculate};
