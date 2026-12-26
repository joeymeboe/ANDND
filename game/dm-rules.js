// 2014 checks on a host-validated sheet. No state writes or random source.
// Supply a compact sheet or use fromCharacter with the game's Characters API.
const DMRules = (() => {
  'use strict';
  const version='5e-2014.1';
  const abilities=['str','dex','con','int','wis','cha'];
  const skills=Object.freeze({
    Athletics:'str',Acrobatics:'dex','Sleight of Hand':'dex',Stealth:'dex',
    Arcana:'int',History:'int',Investigation:'int',Nature:'int',Religion:'int',
    'Animal Handling':'wis',Insight:'wis',Medicine:'wis',Perception:'wis',Survival:'wis',
    Deception:'cha',Intimidation:'cha',Performance:'cha',Persuasion:'cha'
  });
  const flags=['alternate','expertise','jack','help','poisoned','frightened','restrained',
    'dodge','paralyzed','stunned','blinded','deafened','guidance','resistance','bless','bane','lucky'];
  const extras=['guidance','resistance','bless','bane','inspiration'];
  const own=(obj,key)=>Object.prototype.hasOwnProperty.call(obj,key);
  const valid=(ok,code='invalid')=>{
    if(!ok)throw Object.assign(Error('Unsupported 2014 check.'),{code});
  };
  const identifier=x=>typeof x==='string'&&/^[a-zA-Z][a-zA-Z0-9._-]{0,79}$/.test(x);
  function bounded(n,lo,hi){
    valid(Number.isSafeInteger(n)&&!Object.is(n,-0)&&n>=lo&&n<=hi,'range');
    return n;
  }
  function field(o,k){
    const d=Object.getOwnPropertyDescriptor(o,k);
    valid(d?.enumerable&&own(d,'value'),'fields');
    return d.value;
  }
  function record(o,required,optional=[]){
    valid(o&&typeof o==='object'&&!Array.isArray(o),'fields');
    const prototype=Object.getPrototypeOf(o);
    valid(prototype===null||Object.getPrototypeOf(prototype)===null,'fields');
    for(const k of Reflect.ownKeys(o)){
      valid(required.includes(k)||optional.includes(k),'fields');
      field(o,k);
    }
    valid(required.every(k=>own(o,k)),'fields');
    return o;
  }
  function list(v,min,max){
    valid(Array.isArray(v)&&Reflect.ownKeys(v).length===v.length+1,'list');
    bounded(v.length,min,max);
    return Array.from({length:v.length},(_,i)=>field(v,i));
  }
  function names(v,max,allowed){
    const a=list(v,0,max);
    valid(new Set(a).size===a.length&&a.every(allowed),'training');
    return a;
  }
  const mod=score=>Math.floor((bounded(score,1,30)-10)/2);
  const proficiency=level=>2+Math.floor((bounded(level,1,20)-1)/4);
  function sheet(a){
    record(a,['id','level','scores','skills','saves'],
      ['hp','saveBonus','stealthDisadvantage','tools','expertise','rogueTraining','skillTraining','cardTraining','jack','jackTraining','facelessTraining','lucky','pack']);
    valid(identifier(a.id),'actor');
    proficiency(a.level);
    if(own(a,'hp'))bounded(a.hp,1,1000000);
    record(a.scores,abilities);
    for(const key of abilities)mod(a.scores[key]);
    const trained=names(a.skills,18,x=>typeof x==='string'&&own(skills,x));
    const saves=names(a.saves,6,x=>abilities.includes(x));
    const tools=names(own(a,'tools')?a.tools:[],64,identifier);
    const expertise=names(own(a,'expertise')?a.expertise:[],18,x=>trained.includes(x));
    if(own(a,'rogueTraining'))valid(a.rogueTraining===true&&tools.includes('thieves')&&
      [1,2].includes(expertise.length),'training');
    if(own(a,'skillTraining'))valid(a.skillTraining===true&&!a.rogueTraining&&expertise.length===2,'training');
    if(own(a,'cardTraining'))valid(a.cardTraining===true&&a.level>=2&&tools.includes('cards')&&
      !a.rogueTraining&&!a.skillTraining&&expertise.length===1,'training');
    if(own(a,'jackTraining'))valid(a.jackTraining===true&&a.jack===true&&a.level>=2,'training');
    if(own(a,'facelessTraining'))valid(a.facelessTraining===true&&
      trained.includes('Deception')&&trained.includes('Performance')&&
      saves.includes('int')&&saves.includes('wis')&&!a.rogueTraining&&!a.cardTraining&&!a.jackTraining,'training');
    for(const flag of ['stealthDisadvantage','jack','lucky'])if(own(a,flag))valid(typeof a[flag]==='boolean');
    if(own(a,'saveBonus'))bounded(a.saveBonus,0,1);
    if(own(a,'pack')){
      record(a.pack,['id','revision','choices']);
      valid(identifier(a.pack.id),'pack');
      bounded(a.pack.revision,1,100000000);
      names(a.pack.choices,64,identifier);
    }
    return {trained,saves,tools,expertise,jackTraining:own(a,'jackTraining')};
  }
  // Only an authoritative sheet adapter may attest additional feature ownership.
  function fromCharacter(C,character,traits={}){
    record(traits,[],['tools','expertise','jack','lucky']);
    const p=C.profile(character);
    const worn=type=>character.inventory.some(i=>i.owner===p.id&&i.type===type&&i.equipped);
    const a={id:p.id,level:p.level,hp:character.hp,scores:{...character.scores},
      skills:[...p.trained],saves:[...p.saveProficiencies],saveBonus:worn('cloak')?1:0,
      stealthDisadvantage:worn('mail'),...traits};
    // A campaign can explicitly replace or suppress the default training.
    // Owning another set of tools never adds a second proficiency.
    if(character.creator!==2&&p.cls==='pugilist'&&!own(traits,'tools')&&C.study)a.tools=[C.study.resolveKit(p.kit).training];
    if(character.creator===2){
      valid(!own(traits,'tools')&&!own(traits,'expertise')&&!own(traits,'lucky'),'training');
      a.tools=[...p.tools];
      a.stealthDisadvantage=p.stealthDisadvantage;
      a.saveBonus=0;
      if(character.origin==='Halfling')a.lucky=true;
      if(p.cls==='mystic'&&p.subclass==='faceless'){
        valid(character.cls==='mystic'&&character.subclass==='faceless'&&
          p.mystic?.order==='faceless'&&p.mystic.features.includes('exp-psionic-allure'),'training');
        a.facelessTraining=true;
      }
      // Legacy jack attests eligibility for an explicit effect. Earned Bard
      // training applies automatically even to a check with no effects.
      if(p.jack){
        valid(p.cls==='bard','training');
        a.jack=true;
        a.jackTraining=true;
      }
      if(p.cls!=='rogue'&&p.expertise.length){
        a.expertise=p.expertise.slice();
        if(p.cls==='tarocchi')a.cardTraining=true;
        else a.skillTraining=true;
      }
    }
    if(p.cls==='rogue'){
      valid(!own(traits,'tools')&&!own(traits,'expertise'),'training');
      if(character.creator!==2)a.tools=['thieves'];
      a.expertise=p.expertise.filter(s=>s!=='thieves');
      a.rogueTraining=true;
    }
    if(character.custom){
      const {id,revision,options}=character.custom;
      a.pack={id,revision,choices:options.map(x=>x.id)};
    }
    const verified=sheet(a);
    // Never silently substitute the 2014 progression for a new class table or
    // lose a package-specific check bonus. Those need a reviewed rules change.
    const pb=proficiency(a.level);
    valid(p.proficiency===pb,'profile');
    for(const k of abilities)valid(p.saves[k]===mod(a.scores[k])+
      (a.saves.includes(k)?pb:0)+a.saveBonus,'profile');
    for(const [skill,k] of Object.entries(skills)){
      const stat=a.facelessTraining&&k==='cha'?'int':k;
      valid(p.skills[skill]===mod(a.scores[stat])+(a.skills.includes(skill)?pb:p.jack?Math.floor(pb/2):0)+
        ((a.rogueTraining||a.skillTraining||a.cardTraining)&&a.expertise.includes(skill)?pb:0),'profile');
    }
    if(own(traits,'tools'))a.tools=verified.tools;
    if(own(traits,'expertise'))a.expertise=verified.expertise;
    return a;
  }
  function preview(actor,request){
    const a=sheet(actor);
    const q=record(request,['kind','ability','dc'],
      ['version','skill','tool','helper','combat','advantage','disadvantage','effects']);
    if(own(q,'version'))valid(q.version===version,'version');
    const {kind,ability,dc}=q;
    valid(['ability','skill','save','passive'].includes(kind)&&abilities.includes(ability),'kind');
    bounded(dc,1,30);
    const save=kind==='save',passive=kind==='passive';
    const skill=own(q,'skill')?q.skill:null,tool=own(q,'tool')?q.tool:null;
    valid(passive||own(q,'skill')===(kind==='skill'),'skill');
    if(own(q,'skill'))valid(typeof skill==='string'&&own(skills,skill),'skill');
    if(own(q,'tool'))valid(kind==='ability'&&identifier(tool)&&a.tools.includes(tool),'tool');
    for(const key of ['advantage','disadvantage'])if(own(q,key))bounded(q[key],0,20);
    const e=own(q,'effects')?record(q.effects,[],[...flags,'exhaustion','sense','inspiration']):{};
    for(const k of flags)if(own(e,k))valid(e[k]===true,'effect');
    if(own(e,'sense'))valid(['sight','hearing'].includes(e.sense),'sense');
    if(own(e,'exhaustion'))bounded(e.exhaustion,1,5);
    if(own(e,'inspiration'))valid([6,8,10,12].includes(e.inspiration),'inspiration');
    valid(!!e.alternate===(skill!==null&&skills[skill]!==ability),'pairing');
    if(save)valid(!e.help&&!e.sense&&!e.guidance&&!e.jack&&!e.expertise,'save');
    else valid(!e.resistance&&!e.bless&&!e.bane,'check');
    if(passive)valid(!e.lucky&&!extras.some(k=>e[k]),'passive');
    if(e.dodge)valid(!e.restrained&&!e.stunned&&!e.paralyzed&&!(e.exhaustion>=5),'dodge');
    const specialized=(actor.rogueTraining||actor.skillTraining||actor.cardTraining)&&a.expertise.includes(skill)||
      actor.cardTraining&&tool==='cards'||actor.rogueTraining&&tool==='thieves'&&a.expertise.length===1;
    if(e.expertise)valid(a.expertise.includes(skill)||specialized,'expertise');
    if(e.jack)valid(actor.jack===true,'jack');
    if(e.lucky)valid(actor.lucky===true,'lucky');
    valid(own(q,'helper')===!!e.help,'helper');
    if(own(q,'combat'))valid(q.combat===true&&e.help,'helper');
    const costs=[];
    if(e.help){
      const h=record(q.helper,['actor','canAttempt','cooperative'],['action']);
      const helper=sheet(h.actor);
      valid(h.actor.id!==actor.id&&h.canAttempt===true&&h.cooperative===true,'helper');
      if(tool)valid(helper.tools.includes(tool),'helper-tool');
      valid(own(h,'action')===!!q.combat,'helper-action');
      if(q.combat){
        valid(identifier(h.action),'helper-action');
        costs.push({actor:h.actor.id,resource:'action',id:h.action,amount:1});
      }
    }
    const trained=save?a.saves.includes(ability):tool!==null||a.trained.includes(skill);
    const pb=proficiency(actor.level);
    const half=!save&&(a.jackTraining||e.jack);
    const training=trained?pb*(e.expertise||specialized?2:1):half?Math.floor(pb/2):0;
    // Psionic Allure changes the modifier for ordinary Charisma checks.
    // Keep the requested ability for matching checks, saves and receipts.
    const stat=actor.facelessTraining&&!save&&ability==='cha'&&!tool&&!e.alternate?'int':ability;
    const modifier=mod(actor.scores[stat])+training+(save?(actor.saveBonus??0):0);
    const dex=ability==='dex';
    const good=!!(q.advantage||e.help||(save&&dex&&e.dodge));
    const bad=!!(q.disadvantage||(save?(e.exhaustion>=3||dex&&e.restrained):
      (e.poisoned||e.frightened||e.exhaustion||dex&&skill==='Stealth'&&actor.stealthDisadvantage)));
    const autoFail=!!(save?((dex||ability==='str')&&(e.paralyzed||e.stunned)):
      (e.sense==='sight'&&e.blinded||e.sense==='hearing'&&e.deafened));
    const mode=good===bad?'normal':good?'advantage':'disadvantage';
    return {version,actor:actor.id,kind,ability,skill,tool,dc,modifier,mode,autoFail,
      dice:autoFail||passive?0:mode==='normal'?1:2,costs};
  }
  function resolve(actor,request,faces){
    const p=preview(actor,request),e=request.effects||{};
    const roll=Array.isArray(faces)?{faces}:record(faces,['faces'],p.dice?['reroll',...extras]:[]);
    const dice=list(roll.faces,p.dice,p.dice).map(d=>bounded(d,1,20));
    if(own(roll,'reroll')){
      const r=record(roll.reroll,['index','face']);
      valid(e.lucky&&dice[bounded(r.index,0,dice.length-1)]===1,'reroll');
      dice[r.index]=bounded(r.face,1,20);
    }
    const used=[];
    if(p.autoFail)return {...p,selected:null,total:null,success:false,used};
    const selected=!p.dice?null:p.mode==='advantage'?Math.max(...dice):Math.min(...dice);
    const base=selected??(p.mode==='normal'?10:p.mode==='advantage'?15:5);
    let total=base+p.modifier;
    for(const k of extras){
      if(!own(roll,k)){valid(k!=='bane'||!e.bane,'bane');continue;}
      valid(e[k],'bonus');
      total+=(k==='bane'?-1:1)*bounded(roll[k],1,k==='inspiration'?e[k]:4);
      if(['guidance','resistance','inspiration'].includes(k))used.push(k);
    }
    return {...p,selected,total,success:total>=p.dc,used};
  }
  function joint(entries){
    const seen=new Set(),actions=new Set();
    return list(entries,2,8).map(entry=>{
      const {actor,request,faces}=record(entry,['actor','request','faces']);
      const result=resolve(actor,request,faces);
      valid(!seen.has(result.actor)&&['skill','ability'].includes(result.kind),'participant');
      seen.add(result.actor);
      for(const cost of result.costs){
        const key=JSON.stringify([cost.actor,cost.id]);
        valid(!actions.has(key),'helper-action');
        actions.add(key);
      }
      return result;
    });
  }
  function contest(left,right){
    const results=joint([left,right]);
    for(const r of results){valid(!r.autoFail,'contest');delete r.dc;delete r.success;}
    const diff=results[0].total-results[1].total;
    return {winner:diff===0?'tie':diff>0?'left':'right',results};
  }
  function group(entries){
    const results=joint(entries);
    valid(results.every(r=>['kind','ability','skill','tool','dc'].every(k=>r[k]===results[0][k])),'group');
    const passed=results.filter(r=>r.success).length;
    return {success:passed*2>=results.length,passed,results};
  }
  return Object.freeze({version,skills,mod,proficiency,fromCharacter,preview,resolve,contest,group});
})();
if(typeof module!=='undefined'&&module.exports)module.exports=DMRules;
