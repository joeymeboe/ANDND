// Desktop reference for one reviewed, unarmed class. The public planner
// supplies a verified level and isolated effect resolver. Never accepts a
// saved actor, mutable resource totals, camera state or arbitrary commands.
'use strict';
const need=ok=>{if(!ok)throw Error('Ineligible class sequence')};
function run(A,step,input,settle){
  A.keys(input,'kind events');
  const events=input.events;
  need(Array.isArray(events)&&events.length>0&&events.length<=128);
  const s={round:1,hp:step.maxHp,maxHp:step.maxHp,tempHp:0,moxie:step.maxMoxie,hitDice:step.level,
    spent:[],exhaustion:0,deep:0,boost:0,attacks:step.attacks,bonus:true,reaction:true,
    haymaker:false,attacked:false,immediate:false};
  const grant=offer=>{s.tempHp=Math.max(s.tempHp,offer)};
  const consumeBonus=()=>{need(s.bonus);s.bonus=false};
  const exhaustion=value=>{
    s.exhaustion=value;
    s.maxHp=value>=4?Math.floor(step.maxHp/2):step.maxHp;
    s.hp=value===6?0:Math.min(s.hp,s.maxHp);
  };
  function next(duration,rolls=[]){
    need(Array.isArray(rolls)&&rolls.length<=s.hitDice&&(!rolls.length||duration==='short')&&
      rolls.every(roll=>A.integer(roll,1,8)));
    // Finish active durations before applying recovery. A rest here is
    // already adjudicated by the caller and always outlasts either timer.
    const elapsed=duration?60:6;
    if(s.deep>0&&s.deep<=elapsed)exhaustion(s.exhaustion+1);
    s.deep=Math.max(0,s.deep-elapsed);s.boost=Math.max(0,s.boost-elapsed);
    s.round++;s.attacked=s.immediate=s.haymaker=false;
    s.attacks=step.attacks;s.reaction=s.bonus=true;
    if(!duration||!s.hp)return;
    const long=duration==='long';
    const recharge=settle({kind:'rest',duration,exhaustion:s.exhaustion,spent:s.spent,hitDice:s.hitDice});
    s.moxie=recharge.moxie;s.spent=recharge.spent;s.hitDice=recharge.hitDice;
    exhaustion(recharge.exhaustion);
    if(long){s.tempHp=0;s.hp=s.maxHp}
    else for(const die of rolls){
      // The same stop-at-full behavior as the party rest writer. Explicit
      // trailing rolls are never silently charged or held for a later rest.
      if(s.hp===s.maxHp)break;
      s.hp=Math.min(s.maxHp,s.hp+Math.max(0,die+Math.floor((step.scores.con-10)/2)));
      s.hitDice--;
    }
  }
  function strike(e){
    A.keys(e,'kind hit critical disadvantaged haymaker rolls target','knockout');
    const ordinary=e.kind==='strike';
    need([e.hit,e.critical,e.disadvantaged,e.haymaker].every(x=>typeof x==='boolean')&&
      (!e.critical||e.hit)&&['creature','object','resistant','immune'].includes(e.target));
    if(ordinary){
      need(s.attacks>0);
      s.attacks--;s.attacked=true;s.immediate=true;
    }else{
      need(s.attacked);consumeBonus();
    }
    if(Object.hasOwn(e,'knockout')){
      // A confirmed unarmed hit may substitute the reviewed check for
      // damage. Its dice do not stack with a critical or maximized damage.
      need(e.hit&&e.target==='creature'&&!e.haymaker&&Array.isArray(e.rolls)&&!e.rolls.length);
      A.keys(e.knockout,'spend rolls remainingHp');
      const r=settle({kind:'knockout',moxie:s.moxie,...e.knockout});
      s.moxie=r.moxie;
      return {damage:r.damage,total:r.total,unconsciousMinutes:r.unconsciousMinutes};
    }
    if(e.haymaker){
      need(step.level>=5&&!s.haymaker&&!e.disadvantaged&&s.exhaustion<3);
      s.haymaker=true;
    }
    // Hit and critical are adjudicated outcomes. Only damage dice are
    // supplied. A miss or a maximized result must consume no damage dice.
    const count=e.hit?(e.critical?2:1):0;
    need(Array.isArray(e.rolls)&&e.rolls.length===(s.haymaker?0:count)&&
      e.rolls.every(r=>A.integer(r,1,step.die)));
    const dice=s.haymaker?count*step.die:e.rolls.reduce((total,n)=>total+n,0);
    let damage=e.hit?Math.max(0,dice+step.damage+(s.boost?step.proficiency:0)):0;
    if(e.target==='object')damage*=step.objectDamageMultiplier;
    if(!step.magical&&e.target==='resistant')damage=Math.floor(damage/2);
    if(!step.magical&&e.target==='immune')damage=0;
    return {damage,disadvantageSource:s.haymaker||e.disadvantaged||s.exhaustion>=3};
  }
  function incoming(e){
    A.keys(e,'kind amount type','counter bloodied');
    need(A.integer(e.amount,1,100000)&&!(Object.hasOwn(e,'counter')&&Object.hasOwn(e,'bloodied')));
    let amount=e.amount;
    if(Object.hasOwn(e,'counter')){
      // This branch represents a confirmed physical melee hit against the
      // actor. A follow-up result, if any, is against an eligible enemy.
      A.keys(e.counter,'roll hit melee');
      need(s.reaction&&e.counter.melee===true&&['bludgeoning','piercing','slashing'].includes(e.type));
      const r=settle({kind:'counter',moxie:s.moxie,incoming:amount,roll:e.counter.roll,hit:e.counter.hit});
      s.reaction=false;s.moxie=r.moxie;amount=r.damage;
    }
    const hit=settle({kind:'resistance',type:e.type,damage:amount,remaining:s.deep,elapsed:0,exhaustion:s.exhaustion});
    const before=s.hp,absorbed=Math.min(s.tempHp,hit.damage),damage=hit.damage-absorbed;
    need(damage-before<s.maxHp); // Instant-death rulings belong to the encounter.
    s.tempHp-=absorbed;s.hp=Math.max(0,before-damage);
    const trigger={before,after:s.hp,maxHp:s.maxHp,spent:s.spent};
    if(Object.hasOwn(e,'bloodied')){
      A.keys(e.bloodied,'boost');
      const r=settle({...trigger,kind:'bloodied',reaction:s.reaction,boost:e.bloodied.boost});
      s.reaction=false;s.moxie=r.moxie;s.spent=r.spent;grant(r.tempHpOffered);
      if(r.seconds)s.boost=r.seconds;
    }
    if(!s.hp&&step.level>=18&&s.exhaustion<=4&&!s.spent.includes('spirit')){
      const r=settle({...trigger,kind:'spirit',exhaustion:s.exhaustion,moxie:s.moxie});
      s.hp=r.hp;s.moxie=r.moxie;s.spent=r.spent;exhaustion(r.exhaustion);
    }
    return {absorbed,damage};
  }
  function event(e){
    need(s.hp>0);
    const immediate=s.immediate;
    s.immediate=false;
    switch(e.kind){
      case 'round':A.keys(e,'kind');next();break;
      case 'rest':
        A.keys(e,'kind duration','rolls');need(['short','long'].includes(e.duration));next(e.duration,e.rolls);break;
      case 'deep':
        A.keys(e,'kind');need(!s.deep);consumeBonus();s.deep=settle(e).remaining;break;
      case 'brace':{
        A.keys(e,'kind roll');consumeBonus();
        const r=settle({...e,moxie:s.moxie});s.moxie=r.moxie;grant(r.tempHpOffered);break;
      }
      case 'strike':case 'jab':return strike(e);
      case 'clinch':
        A.keys(e,'kind');need(s.attacked);consumeBonus();return {grappleAttempt:true};
      case 'stick':
        A.keys(e,'kind action');
        need(s.moxie>0&&['dash','shove'].includes(e.action));
        consumeBonus();s.moxie--;return {action:e.action};
      case 'combination':{
        A.keys(e,'kind sameTarget hits followHit');consumeBonus();
        const r=settle({...e,moxie:s.moxie,immediatelyAfterAttack:immediate});
        s.moxie=r.moxie;
        return {strikes:r.attacks,prone:r.prone,canFollow:r.canFollow};
      }
      case 'incoming':return incoming(e);
      default:throw Error('Unknown class sequence event');
    }
    return {};
  }
  // Keep the whole bounded trace so that a replay can check every prefix
  // and locate the cost that diverged. No input state is edited.
  const history=events.map(e=>{
    const outcome=event(e);
    return {kind:e.kind,...outcome,state:{...s,spent:[...s.spent]}};
  });
  return {history};
}
module.exports={run};
