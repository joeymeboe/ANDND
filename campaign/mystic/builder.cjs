'use strict';
// Desktop-only adapter for the ordinary Creator 2 collector and growth replay.
// All public picks remain arrays of strings. No draft carries a grant.
const {isDeepStrictEqual:equal}=require('node:util');
const {check,fields,plain}=require('../character-build/validate.cjs');
const M=require('../character-build/mystic/index.cjs');
const L=require('../character-build/mystic/learning.cjs');
const core=require('../character-build/mystic/ua-class/index.cjs');
const extra=require('../character-build/mystic/expansion/index.cjs');
const {gear,menu,equipment,title,Origins}=require('./builder-gear.cjs');
const Awards=require('../dm-house-awards43.cjs');
const approved=[core.source.digest,extra.source.digest];
const copy=structuredClone;
const powers=M.powers;
const catalog=new Map([...powers.talents,...powers.disciplines].map(t=>[t.id,t]));
// Scope, not grants. The actual host still needs event, target and price
// decisions. Do not list a power with no handler as a native action.
const channels=new Set(['psionic-blast','mend-wounds','corrosive-touch','energy-beam','mind-thrust',
  'exp-exaltation','exp-soul-harvest',...require('./routes.cjs').review().filter(t=>t.status==='bounded')
    .map(t=>t.id.split('/')[1])]);
const focuses=new Set(Object.keys(require('../mystic10/n75-focus.cjs').grants));
function status(id,level){
  const d=catalog.get(id);
  const supported=[],held=[];
  if(d.modes)(focuses.has(id)?supported:held).push('focus');
  for(const m of d.modes??[d]){
    if(!m.costs.length||m.minLevel>level||!m.costs.some(x=>x<=L.table(level).limit))continue;
    (channels.has(m.id)&&(m.id!=='exp-elegy'||level===5)?supported:held).push(m.id);
  }
  return {id,supported,held};
}
function learn(x,level,order,prior){
  const choices=L.menu(level,order,prior,approved),taken=new Set(choices.fixed);
  const label=id=>catalog.get(id).name+(status(id,level).supported.length?' · conditional':' · held');
  const out={replace:null};
  for(const {id,count,options} of choices.groups){
    const defaults=id==='talents'?['mind-thrust','energy-beam']:id==='disciplines'?
      ['psychic-assault','exp-nomadic-guile','psionic-restoration']:['exp-mantle-of-pride','exp-crown-of-regret'];
    out[id]=x.select('mystic-'+id,title(id),options.filter(k=>!taken.has(k)),count,defaults,label);
    out[id].forEach(k=>taken.add(k));
  }
  if(choices.replace?.from.length){
    const from=x.select('mystic-from','Replace a discipline',['none',...choices.replace.from],1,[],
      k=>k==='none'?'Keep current disciplines':label(k))[0];
    if(from!=='none'){
      const [to]=x.select('mystic-to','New discipline',choices.replace.to.filter(k=>!taken.has(k)),1,[],label);
      out.replace={from,to};
    }
  }
  return out;
}
const baseContext=actor=>({actor,seat:actor,pin:M.revision,approved:[...approved],history:[]});
function first(d,actor,o){
  const x=menu(d.picks,'Class');
  const [order]=x.select('mystic-order','Mystic Order',M.orderIds,1,[],id=>powers.orderById.get(id).name);
  const def=powers.orderById.get(order),study=core.orders.find(t=>t.id===order)?.features.find(f=>f.skills);
  const bonuses=extra.orders.some(t=>t.id===order)?extra.profile({actor,order,level:1,picks:{}}).training:{};
  const blocked=[...o.skills,...bonuses.skills??[]];
  const skills=x.select('class-skills','Mystic skills',core.skills.filter(k=>!blocked.includes(k)),2,[],k=>k);
  const orderSkills=study?x.select('mystic-skills','Order skills',study.skills.filter(k=>![...blocked,...skills].includes(k)),
    study.count,[],k=>k):[];
  const gearTraining={armor:['light',...def.features.filter(f=>f.level===1).flatMap(f=>f.armor??[])],
    weapons:['simple',...def.features.filter(f=>f.level===1).flatMap(f=>f.weapons??[])]};
  const selected=gear(d,actor,o,gearTraining);
  const build={origin:d.origin,background:d.background,ability:d.ability,originPicks:o.picks,skills,orderSkills,gear:selected.value};
  const picks={build,order,orderPicks:{},...learn(x,1,def,null)};
  const context=baseContext(actor);
  const acquisition='mystic-'+actor+'-start';
  // Preview rolled choices as entered. Acceptance separately checks the
  // host's roll receipt before constructing a durable actor.
  const sheet=L.next({...context,level:1,acquisition,startingRolls:{ability:d.ability.rolls??[],gear:build.gear.dice??[]}},picks,[]);
  const p=sheet.profile;
  const training={fields:x.fields,picks:x.picks,skills:p.skills.filter(k=>!o.skills.includes(k)),expertise:[],
    tools:[],languages:[],traits:[],cantrips:[],prepared:[],learned:[],features:[],hitDie:p.hitDie,
    saves:p.training.saves,casting:null,slots:[0,0,0],subclass:order,fightingStyle:null,armor:p.training.armor,
    weapons:p.training.weapons,resources:{psi:{max:sheet.maxPsi,reset:'long-rest'}},actions:[],effects:[],
    book:[],alwaysPrepared:[],rituals:[],expanded:[],bonusCantrips:[],slotReset:null};
  return {sheet,training,gear:{...equipment({...d,picks:{...d.picks,...selected.picks}},o,p),
    fields:selected.fields,picks:selected.picks}};
}
function growth(prior,input){
  const level=prior.level+1,x=menu(input,'Class'),{order}=prior;
  const {build,orderPicks}=copy(prior.history.at(-1).picks);
  if(level===4){
    const scores={...prior.profile.scores};
    build.asi=[1,2].map(n=>{
      const [k]=x.select('mystic-asi-'+n,'Ability increase '+n,Object.keys(scores).filter(k=>scores[k]<20),1,['int']);
      scores[k]++;
      return k;
    });
  }
  const picks={build,order,orderPicks,...learn(x,level,powers.orderById.get(order),prior)};
  return {fields:x.fields,picks:x.picks,selection:picks};
}
function decorate(row,sheet){
  const {actor:a,profile:p,origin}=row,{profile:m,learning:l,level,limit,maxPsi}=sheet;
  const kit=level===1?row.gear:equipment(a,origin,m);
  const w=kit.attack;
  Object.assign(a,{scores:m.scores,hp:m.maxHp,level,hitDice:level});
  a.resources.psi=maxPsi;
  p.resourceLimits.psi={max:maxPsi,reset:'long-rest'};
  if(level===3&&origin.features.includes('infernal-legacy')){
    p.resourceLimits['infernal-legacy']={max:1,reset:'long-rest'};
    a.resources['infernal-legacy']=1;p.innate=[...new Set([...p.innate,'hellish-rebuke'])];
  }
  Object.assign(p,{level,maxHp:m.maxHp,proficiency:m.proficiency,mods:m.mods,initiative:m.mods.dex,
    saves:m.saves,strSave:m.saves.str,dexSave:m.saves.dex,conSave:m.saves.con,skills:m.skillBonuses,
    trained:m.skills,ac:m.ac,capacity:kit.capacity,speed:kit.speed/5,primary:w,attacks:kit.attacks,attack:w.bonus,
    damage:w.damage,weapon:w.name,dice:w.dice,die:w.die,
    mystic:{pin:M.revision,order:sheet.order,limit,maxPsi,attack:m.attack,dc:m.dc,training:m.training,
      features:m.features,learning:l,orderHolds:powers.orderById.get(sheet.order).holds,
      powers:[...l.talents,...l.disciplines].map(k=>status(k,level))}});
  return row;
}
const identity=a=>({creator:a.creator,cls:a.cls,name:a.name,origin:a.origin,background:a.background,ability:a.ability,picks:a.picks});
function session({receipts=[],rolls={},fixtures=false}={}){
  const claims=copy(receipts),started=copy(rolls);
  let pending=null;
  function verifyStart(d,k){
    const dice=d.picks['gear-mode'][0]==='funds'?Array.from({length:5},(_,i)=>Number(d.picks['gear-die-'+(i+1)][0])):[];
    if(dice.length||d.ability.method==='roll')
      check(equal(started[k],{ability:d.ability.rolls??[],gear:dice}),'Missing verified starting rolls');
  }
  function advance(prior,base,step){
    fields(step,['level','picks']);
    const {actor,history}=prior,level=prior.level+1;
    check(step.level===level&&level<=5,'Only the next Mystic level through 5');
    const choice=growth(prior,step.picks);
    check(equal(step.picks,choice.picks),'Changed Mystic choices');
    const proof=[...claims,...pending?[pending]:[]].filter(r=>r.actor===actor&&r.level===level);
    const r=proof[0];
    check(proof.length===1&&equal(r.step,step)&&equal(r.base,identity(base))&&
      (r.source==='house'&&level<=3||fixtures&&r.source==='fixture'&&level>=4),'Unverified Mystic level');
    const award={kind:'level',actor,id:r.id,level,source:r.source,verified:true};
    return L.next({...baseContext(actor),history,level,acquisition:r.id,award,spent:history.map(e=>e.acquisition)},
      choice.selection,[]);
  }
  function sheet(a){
    const d=identity(a);
    check(a.cls==='mystic','Not a Mystic');
    verifyStart(d,a.id);
    let result=first(d,a.id,Origins.resolve(d)).sheet;
    for(const step of a.advances??[])result=advance(result,a,step);
    check(result.level===a.level,'Missing Mystic history');
    return result;
  }
  const bridge=Object.freeze({
    collect:first,verifyStart,decorate,
    authorize(a,step){
      check(pending&&pending.actor===a.id&&equal(pending.base,identity(a))&&equal(step,pending.step),'Unclaimed level');
    },
    options(a,level,input){
      check(a.level+1===level&&level<=5,'Only the next Mystic level through 5');
      const {fields,picks}=growth(sheet(a),input);
      return {fields,picks};
    },
    extend(row,step,preparedAt){
      const a=row.actor,result=advance(sheet(a),a,step);
      a.advances=[...(a.advances??[]),copy(step)];
      a.preparedAt=preparedAt;a.nextPrepared=[];
      return decorate(row,result);
    }
  });
  function join(C){
    function claim(a,step,authority){
      plain(step);
      const actor=a.id,level=step.level;
      check(!pending&&a.cls==='mystic'&&a.level+1===level&&level<=5&&
        !claims.some(r=>r.actor===actor&&r.level===level),'Invalid or already claimed level');
      const source=level<=3?'house':'fixture';
      let id,awards;
      if(source==='house'){
        awards=copy(authority);
        const m=awards.members[actor],head=m.queue[0];
        check(m.level===a.level&&head?.level===level&&typeof head.cause==='string'&&head.cause,'Missing House award');
        id='house-'+actor+'-'+head.cause;
      }else{
        check(fixtures&&authority.kind==='fixture'&&authority.actor===actor&&authority.level===level&&
          typeof authority.id==='string'&&authority.id.length>0,'No fixture entitlement');
        id=authority.id;
      }
      const receipt=copy({source,id,actor,level,base:identity(a),step});
      pending=receipt;
      try{
        C.house43.checkAdvance(a,step);
        const next=C.growth.apply(a,step);
        const events=awards?Awards.accept(awards,actor,step):[];
        claims.push(receipt);
        return {actor:next,awards,events};
      }finally{pending=null}
    }
    return Object.freeze({C,claim,receipts:()=>copy(claims),context(a){
      C.validate(a);
      return {...baseContext(a.id),history:sheet(a).history};
    }});
  }
  return {bridge,join};
}
module.exports={session,status};
