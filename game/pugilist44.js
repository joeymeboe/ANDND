// Creator 2 only. Pugilist v3.5 pp. 2–7, levels 1–5.
// The host reconstructs training from choices. No play, clock or random source here.
const Pugilist44=(()=>{
  'use strict';
  const own=(o,k)=>Object.hasOwn(o,k);
  const check=(v,why='Invalid Pugilist decision.')=>{if(!v)throw Error(why)};
  const integer=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
  const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>own(o,k));
  const copy=o=>JSON.parse(JSON.stringify(o));
  const labels=keys=>Object.fromEntries(keys.map(k=>[k,k]));
  const words=v=>v.split(' ');
  const catalog=Object.freeze({
    hitDie:8,saves:Object.freeze(['str','con']),count:2,
    skills:Object.freeze(['Athletics','Intimidation','Acrobatics','Deception','Perception','Sleight of Hand','Stealth']),
    armor:Object.freeze(['light']),weapons:Object.freeze(['simple','improvised','whip','hand-crossbow']),
    features:Object.freeze(['fisticuffs','iron-chin']),casting:null,cantrips:0,known:0
  });
  const clubs=Object.freeze({'arena-royale':'Arena Royale','bloodhound-bruisers':'Bloodhound Bruisers',
    'dog-and-hound':'Dog & Hound','hand-of-dread':'Hand of Dread','piss-and-vinegar':'Piss & Vinegar',
    'squared-circle':'The Squared Circle','sweet-science':'The Sweet Science'});
  const artisan=words('alchemist brewer calligrapher carpenter cartographer cobbler cook glassblower jeweler leatherworker mason painter potter smith tinker weaver woodcarver');
  const tools=Object.freeze({...Object.fromEntries(artisan.map(k=>[k,k[0].toUpperCase()+k.slice(1)+'’s '+
    (['alchemist','brewer','painter'].includes(k)?'supplies':k==='cook'?'utensils':'tools')])),
    dice:'Dice set',dragonchess:'Dragonchess set',cards:'Playing cards',ante:'Three-Dragon Ante set',thieves:'Thieves’ tools'});
  const exclude=(options,prior=[])=>Object.fromEntries(Object.entries(options).filter(([k])=>!prior.includes(k)));
  const ranks=[null,[6,0],[6,2],[6,2],[6,3],[8,3]];
  function rank(level){
    check(integer(level,1,ranks.length-1),'Unsupported Pugilist level.');
    const [die,moxie]=ranks[level];
    return {die,moxie,proficiency:2+Math.floor((level-1)/4)};
  }
  function levelOne(result,origin,pick){
    const available=exclude(tools,origin.tools);
    const selected=pick('tool','Tool proficiency',available);
    check(selected.length===1&&own(available,selected[0]));
    result.tools.push(selected[0]);
    result.actions.push('pug-jab','pug-clinch','pug-grapple','pug-topple','pug-push');
    return result;
  }
  function choose(out,picks,key,label,options,n=1){
    const id='growth-'+key;
    const request=Array.isArray(picks[id])?picks[id]:[];
    const chosen=[...new Set([...request.filter(k=>typeof k==='string'&&own(options,k)),...Object.keys(options)])].slice(0,n);
    check(chosen.length===n,'Too few available choices.');
    out.fields.push({id,label,options:{...options},count:n,group:'Class'});
    out.picks[id]=chosen;
    return chosen.slice();
  }
  function asi(scores,picks={}){
    const out={fields:[],picks:{},scores:{...scores}};
    const names={str:'Strength',dex:'Dexterity',con:'Constitution',int:'Intelligence',wis:'Wisdom',cha:'Charisma'};
    check(exact(scores,Object.keys(names))&&Object.values(scores).every(v=>integer(v,1,20)));
    for(const key of ['asi-one','asi-two']){
      const menu=exclude(names,Object.keys(names).filter(k=>out.scores[k]===20));
      const [k]=choose(out,picks,key,'Ability increase',menu);
      out.scores[k]++;
    }
    return out;
  }
  function resolve(prior,level,picks={}){
    const {moxie}=rank(level);
    check(prior?.cls==='pugilist'&&level>=2&&prior.level===level-1&&picks&&typeof picks==='object'&&!Array.isArray(picks));
    check(level<=3?!prior.subclass:own(clubs,prior.subclass),'Check the fight club.');
    const out={fields:[],picks:{},features:[],actions:[],resources:{},subclass:prior.subclass||null,
      skills:[],expertise:[],tools:[],languages:[],bonusCantrips:[],innate:[],rituals:[],casting:null};
    const {features,actions,resources,skills}=out;
    const resource=(id,max=1,reset='short-rest')=>{resources[id]={max,reset}};
    resource('moxie',moxie);
    if(level===2){
      features.push('moxie','street-smart');
      actions.push('pug-brace','pug-one-two','pug-dash','pug-shove','pug-drive');
    }
    if(level===3){
      features.push('bloodied-but-unbowed','fight-club');
      resource('bloodied-but-unbowed');
      const pick=(...args)=>choose(out,picks,...args);
      const trained=prior.trained||prior.skills||[];
      const skillsFrom=(list,count=1)=>{
        const options=exclude(labels(list),trained),n=Math.min(Object.keys(options).length,count);
        if(n)skills.push(...pick('club-skills','Fight club training',options,n));
      };
      out.subclass=pick('subclass','Fight club',clubs)[0];
      switch(out.subclass){
        case 'arena-royale':
          if(!trained.includes('Performance'))skills.push('Performance');
          else skillsFrom(['Intimidation','Persuasion']);
          features.push('persona-libre');actions.push('pug-persona');
          resource('persona',Math.max(1,3+Math.floor((prior.scores.cha-10)/2)),'long-rest');
          break;
        case 'bloodhound-bruisers':
          skillsFrom(['Insight','Investigation','Perception'],2);
          features.push('ever-vigilant','detective-work');
          break;
        case 'dog-and-hound':
          if(!trained.includes('Animal Handling'))skills.push('Animal Handling');
          else skillsFrom(['Perception','Survival']);
          features.push('brawlers-best-friend','mutt-with-moxie');
          actions.push(...commands.map(k=>'pug-hound-'+k));
          break;
        case 'hand-of-dread':
          out.languages=pick('dread-language','Dread language',exclude(labels(['Abyssal','Infernal','Sylvan']),prior.languages));
          out.bonusCantrips.push('blade-ward','eldritch-blast','prestidigitation');
          features.push('black-magic','dread-hand');
          actions.push('pug-dread','pug-three','pug-retry');resource('dread-hand');
          break;
        case 'piss-and-vinegar':
          if(!trained.includes('Intimidation'))skills.push('Intimidation');
          features.push('salty-salute');actions.push('pug-salute');
          break;
        case 'squared-circle':
          features.push('groundwork','compression-lock','quick-pin','to-the-mat');
          actions.push('pug-mat');break;
        case 'sweet-science':features.push('cross-counter');break;
      }
    }
    if(out.subclass==='hand-of-dread')out.casting='con';
    if(out.subclass==='arena-royale'&&level>3)
      resource('persona',Math.max(1,3+Math.floor((prior.scores.cha-10)/2)),'long-rest');
    // Advancement44 owns ASI, Extra Attack, proficiency and permanent score changes.
    if(level===4){features.push('dig-deep');actions.push('pug-dig')}
    if(level===5){features.push('haymaker');actions.push('pug-haymaker')}
    return out;
  }
  const eligibleArmor=(armor,shield)=>!shield&&(!armor||['none','unarmored','leather','padded','studded','studded-leather','light'].includes(armor));
  const ac=(conMod,armor,shield)=>eligibleArmor(armor,shield)?12+conMod:null;
  const brawl=words('unarmed club dagger handaxe javelin light-hammer mace quarterstaff sickle spear whip improvised');
  function attack(row,level,strMod,kit={}){
    const r=rank(level);
    if(row.kind!=='melee'||!brawl.includes(row.id)||kit.finesse&&row.finesse||
      !eligibleArmor(kit.armor,kit.shield)||[kit.held,kit.secondWeapon].some(k=>k&&!brawl.includes(k)))return {...row};
    return {...row,ability:'str',bonus:r.proficiency+strMod,damage:strMod,proficient:true,finesse:false,
      die:Math.max(r.die,row.die||0),dice:1,fisticuffs:true};
  }
  // PHB 2014 wolf. Use the average of all hit dice, rounded down once.
  function houndStats(level){
    check(integer(level,3,5));
    const dice=level-1,p=rank(level).proficiency;
    return {size:'Medium',speed:40,ac:13+p,hitDice:dice,hitDie:8,maxHp:Math.floor(dice*11/2),
      saves:{str:1+p,dex:2+p,con:1+p,int:-4+p,wis:1+p,cha:-2+p},skills:{Perception:3,Stealth:4},
      attack:4+p,damage:2+p,damageType:'piercing',dice:2,die:4,dc:11,reach:5};
  }
  function state(level,subclass=null){
    rank(level);
    check(level<3?subclass===null:own(clubs,subclass));
    const s={tempHp:0,deep:0,dread:0,exhaustion:0,persona:false};
    if(subclass==='dog-and-hound')s.hound={hp:houndStats(level).maxHp,tempHp:0};
    return s;
  }
  function validateState(s,level,subclass=null){
    const blank=state(level,subclass);
    check(exact(s,Object.keys(blank))&&integer(s.exhaustion,0,6)&&integer(s.tempHp,0,level===1?0:rank(level).die+level+5));
    check(integer(s.deep,0,level>=4?60:0)&&integer(s.dread,0,subclass==='hand-of-dread'?60:0));
    check(typeof s.persona==='boolean'&&(!s.persona||subclass==='arena-royale'));
    if(blank.hound)check(exact(s.hound,['hp','tempHp'])&&integer(s.hound.hp,0,blank.hound.hp)&&
      integer(s.hound.tempHp,0,s.hound.hp?rank(level).die+level+5:0));
    return true;
  }
  function advanceState(old,level,subclass=null){
    check(level>=2);
    validateState(old,level-1,level>3?subclass:null);
    const next={...state(level,subclass),...copy(old)};
    if(old.hound?.hp)next.hound.hp+=houndStats(level).maxHp-houndStats(level-1).maxHp;
    validateState(next,level,subclass);
    return next;
  }
  function elapsed(s,seconds){
    check(integer(seconds,0,Number.MAX_SAFE_INTEGER));
    if(s.deep&&seconds>=s.deep)s.exhaustion=Math.min(6,s.exhaustion+1);
    s.deep=Math.max(0,s.deep-seconds);s.dread=Math.max(0,s.dread-seconds);
    return s;
  }
  function rest(s,kind,fed=true){
    check(['short','long','short-rest','long-rest'].includes(kind));
    if(kind.startsWith('long')){
      s.tempHp=0;
      if(fed&&s.exhaustion<6)s.exhaustion=Math.max(0,s.exhaustion-1);
      if(s.hound)s.hound.tempHp=0;
    }
    return s;
  }
  const commands=words('attack dash disengage dodge help');
  const has=(u,feature)=>u?.profile?.creator===2&&u.profile.cls==='pugilist'&&integer(u.profile.level,1,5)&&u.profile.features?.includes(feature)===true;
  const pug=u=>has(u,'fisticuffs');
  const alive=u=>!!u&&u.hp>0&&!u.dead&&!u.incapacitated;
  const mod=(u,k)=>u.profile.mods[k];
  const junior=(u,n)=>pug(u)&&u.profile.level>=n;
  const club=(u,k)=>junior(u,3)&&u.profile.subclass===k;
  const pool=(u,id)=>u.resources?.[id]??0;
  const canPay=(u,id,n)=>junior(u,2)&&pool(u,id)>=n&&(id==='moxie'||id==='persona'&&u.pugilist.persona);
  function pay(u,id,n){
    check(canPay(u,id,n),'Unavailable balance.');
    u.resources[id]-=n;
  }
  // Exploration adapters supply only verified time, audience and skill facts.
  function streetSmart(u,activity,settlement=false,seconds=0,magical=false){
    const trained=has(u,'street-smart'),local=trained&&activity==='carousing'&&settlement===true&&
      integer(seconds,28800,Number.MAX_SAFE_INTEGER);
    return {light:trained&&['carousing','shadowboxing','sparring'].includes(activity),
      publicPlaces:local,orientation:local&&!magical};
  }
  const knowsPersona=witness=>witness?.wasTold===true||witness?.sawAdoption===true;
  function checkBoost(u,ability,skill,passive=false,apply=false){
    if(!alive(u)||passive!==false||typeof apply!=='boolean')return null;
    const persona=ability==='cha'&&club(u,'arena-royale')&&canPay(u,'persona',1);
    const detect=club(u,'bloodhound-bruisers')&&canPay(u,'moxie',1)&&
      (ability==='int'&&skill==='Investigation'||ability==='wis'&&['Perception','Insight'].includes(skill));
    if(!persona&&!detect)return null;
    const resource=persona?'persona':'moxie';
    if(apply)pay(u,resource,1);
    return {resource,advantage:detect,bonus:persona?mod(u,'str'):0};
  }
  function bond(u,seconds,canine,hostile){
    check(alive(u)&&club(u,'dog-and-hound')&&u.pugilist.hound.hp===0&&canine===true&&hostile===false&&
      integer(seconds,28800,Number.MAX_SAFE_INTEGER));
    u.pugilist.hound=state(u.profile.level,'dog-and-hound').hound;
  }
  function houndMode(u,present=true){
    if(!club(u,'dog-and-hound')||!u.pugilist?.hound?.hp)return null;
    return !present?'independent':alive(u)?'command':'protect';
  }
  function houndHurt(u,n){
    check(houndMode(u)&&integer(n,0,Number.MAX_SAFE_INTEGER));
    const dog=u.pugilist.hound,loss=Math.max(0,n-dog.tempHp);
    dog.tempHp=Math.max(0,dog.tempHp-n);dog.hp=Math.max(0,dog.hp-loss);
    return dog.hp;
  }
  const houndPerception=sense=>sense==='hearing'||sense==='smell';
  const houndBite=(u,nearby)=>{
    check(houndMode(u));
    const stats=houndStats(u.profile.level);
    return {...stats,advantage:nearby.some(v=>v.ally===true&&!v.incapacitated&&v.distance>=0&&v.distance<=5)};
  };
  const prices={
    jab:'Bonus action',clinch:'Bonus action',brace:'Bonus action · 1 Moxie',
    'one-two':'Bonus action · 1 Moxie',dash:'Bonus action · 1 Moxie',shove:'Bonus action · 1 Moxie',
    persona:'Bonus action',salute:'Bonus action',dread:'Bonus action · 1 Dread Hand',
    three:'Bonus action · 2 Moxie',retry:'No action',mat:'Bonus action · 1 Moxie',
    dig:'Bonus action · Exhaustion after 1 minute',haymaker:'Attack',grapple:'Attack',topple:'Attack',push:'Attack',drive:'Bonus action · 1 Moxie',
    'keep-ones':'No action','reroll-ones':'No action'
  };
  for(const kind of ['brace','one-two','dash','shove','drive'])prices[kind+'-persona']='Bonus action · 1 persona point';
  for(const op of commands)prices['hound-'+op]='Bonus action';
  for(const suffix of ['first','second','both'])prices['one-two-'+suffix]='Bonus action · 1 Moxie';
  const cost=id=>typeof id==='string'&&id.startsWith('pug-')&&own(prices,id.slice(4))?prices[id.slice(4)]:null;
  function create(api){
    const {M,roll,speed,enemy,strike,attackRow,primary,testRoll,hurt,log,contest}=api;
    const command=api.commandHound;
    function free(b,u){
      const w=primary(u);
      const held=Object.values(b.units).filter(v=>alive(v)&&v.grabbedBy===u.id).length;
      const arms=Number(u.shieldWorn??!!u.profile.shield)+Number(!!u.secondWeapon)+
        (w?.twoHanded?2:Number(!!w&&w.id!=='unarmed'));
      return arms+held<2;
    }
    const ready=(b,a)=>pug(a)&&alive(a)&&b.active===a.id&&b.units[a.id]===a&&!b.pending&&!b.result;
    const hound=(b,u)=>{
      if(houndMode(u)!=='command'||!api.hound||!command)return null;
      const pet=api.hound(b,u);
      return pet?.owner===u.id&&alive(pet)&&pet.hp===u.pugilist.hound.hp?pet:null;
    };
    const hears=(b,t,a,feet)=>api.canHear?api.canHear(b,t,a):!t.deafened&&!M.cell(b,t)?.silence&&
      !M.cell(b,a)?.silence&&(!M.sound||M.sound(a,t,feet));
    const tagKeys=['pugJab','pugAfter','pugHaymaker','pugRetry','pugMiss','pugKeep'];
    function init(u,a){
      if(!pug(u))return;
      check(a.id===u.id&&a.level===u.profile.level&&a.subclass===u.profile.subclass);
      validateState(a.pugilist,a.level,a.subclass);
      u.pugilist=copy(a.pugilist);
    }
    function validate(b,u){
      if(pug(u)){
        const p=u.profile;
        validateState(u.pugilist,p.level,p.subclass);
        const r=rank(p.level);
        const max=p.resourceLimits.moxie?.max??0;
        check(max===r.moxie||max===3*r.moxie);
        const cap={moxie:max,'bloodied-but-unbowed':Number(p.level>=3),
          persona:club(u,'arena-royale')?Math.max(1,3+mod(u,'cha')):0,'dread-hand':Number(club(u,'hand-of-dread'))};
        for(const [key,n]of Object.entries(cap))check(n?integer(u.resources[key],0,n):!own(u.resources,key));
      }else check(!own(u,'pugilist'));
      for(const k of tagKeys)if(own(u,k)){
        check(pug(u)&&u[k]===true);
        if(k!=='pugKeep'&&k!=='pugMiss')check(u.id===b.active);
        if(k==='pugHaymaker')check(junior(u,5));
        if(k==='pugRetry')check(u.pugMiss===true);
        if(['pugAfter','pugJab','pugHaymaker'].includes(k))check(!u.action);
        if(k==='pugMiss'||k==='pugRetry'||k==='pugKeep')check(u.pugilist.dread>0);
      }
      if(own(u,'pugSalute')){
        const v=u.pugSalute;
        check(enemy(u)&&exact(v,['caster','round'])&&club(b.units[v.caster],'piss-and-vinegar')&&
          activeMark(b,v));
      }
      return true;
    }
    function activeMark(b,v){
      const turn=b.order.indexOf(b.active),start=b.order.indexOf(v.caster);
      return start>=0&&turn>=0&&integer(v.round,1,b.round)&&
        (v.round===b.round?turn>=start:v.round===b.round-1&&turn<start);
    }
    function begin(b,u){
      for(const t of Object.values(b.units)){
        delete t.pugMiss;delete t.pugRetry;
        if(t.pugSalute&&(t.pugSalute.caster===u.id||!activeMark(b,t.pugSalute)))delete t.pugSalute;
      }
    }
    function end(b,u){
      delete u.pugJab;delete u.pugAfter;delete u.pugHaymaker;delete u.pugRetry;
    }
    function round(b){
      for(const t of Object.values(b.units)){
        if(pug(t)){
          elapsed(t.pugilist,6);
          if(!t.pugilist.dread){delete t.pugKeep;delete t.pugMiss;delete t.pugRetry}
        }
        if(t.pugSalute?.round<b.round-1)delete t.pugSalute;
      }
    }
    function attacked(a,w){
      if(!pug(a))return;
      a.pugAfter=true;
      if(w?.fisticuffs)a.pugJab=true;
    }
    const initiative=u=>club(u,'bloodhound-bruisers');
    const advantage=(b,a,t)=>initiative(a)&&b.round===1&&b.order.includes(b.active)&&
      b.order.indexOf(t.id)>b.order.indexOf(b.active);
    const disadvantage=(b,a,t,w)=>!!(w&&a.pugHaymaker||a.pugSalute&&a.pugSalute.caster!==t.id);
    function damageDie(b,a,w,die){
      if(a.pugHaymaker&&(w?.fisticuffs||w?.id==='unarmed'))return die;
      const n=roll(b,a,'damage',die);
      if(n===1&&a.pugilist?.dread&&w.id==='unarmed'&&!a.pugKeep)return roll(b,a,'dread-hand',die);
      return n;
    }
    function missed(b,a,t,w){
      if(!a.pugilist?.dread||w?.id!=='unarmed'||a.pugMiss||!alive(a))return false;
      a.pugMiss=true;
      if(a.id===b.active)a.pugRetry=true;
      return true;
    }
    // The writer owns the pending record and the interrupted action. This
    // hook only resolves a response it already offered after a real roll.
    function followUps(b,u){
      const p=b.pending;
      if(!p||p.actorId!==u.id||b.units[u.id]!==u||b.result||!alive(u)||u.reaction)return [];
      const counter=p.kind==='return-blow'&&club(u,'sweet-science');
      const retry=p.kind==='pug-retry'&&u.id!==b.active&&club(u,'hand-of-dread')&&
        u.pugilist.dread>0&&u.pugMiss===true;
      if(!counter&&!retry)return [];
      const rows=[attackRow(u,'unarmed')];
      if(counter){
        const w=primary(u);
        if(w?.fisticuffs&&w.id!=='unarmed')rows.push(w);
      }
      const options=[];
      for(const t of Object.values(b.units)){
        if(!enemy(t)||!alive(t))continue;
        const line=M.sight(b,u,t);
        if(!line.clear||!line.visible)continue;
        for(const w of rows)if(w&&M.distance(u,t)<=(w.reach??5))
          options.push({target:t.id,attackId:w.id});
      }
      return options;
    }
    function takeFollowUp(b,u,choice){
      check(exact(choice,['target','attackId'])&&followUps(b,u).some(o=>
        o.target===choice.target&&o.attackId===choice.attackId));
      const w=choice.attackId==='unarmed'?attackRow(u,'unarmed'):primary(u);
      b.pending=null;
      strike(b,u,b.units[choice.target],false,false,w,false,false,true);
    }
    // 2014 temporary HP never stack. Retain the higher existing pool.
    function buffer(u,n){
      const other=Math.max(u.heroBuffer?.hp||0,u.buffs?.find(f=>f.hp)?.hp||0);
      if(n<=Math.max(other,u.pugilist.tempHp))return false;
      if(other){
        delete u.heroBuffer;
        if(u.buffs){
          u.buffs=u.buffs.filter(f=>!f.hp);
          if(!u.buffs.length)delete u.buffs;
        }
      }
      u.pugilist.tempHp=n;
      return true;
    }
    function absorb(u,n){
      if(!pug(u))return n;
      check(integer(n,0,Number.MAX_SAFE_INTEGER));
      const s=u.pugilist;
      if((u.heroBuffer?.hp||u.buffs?.some(f=>f.hp))&&s.tempHp)s.tempHp=0;
      const lost=Math.min(s.tempHp,n);
      s.tempHp-=lost;
      return n-lost;
    }
    const resists=(u,type)=>!!(pug(u)&&u.pugilist?.deep&&['bludgeoning','piercing','slashing'].includes(type));
    function bloodied(u,before,accept){
      const id='bloodied-but-unbowed';
      const eligible=!!(junior(u,3)&&alive(u)&&u.reaction&&pool(u,id)===1&&
        integer(before,u.hp+1,u.maxHp)&&u.hp*2<=u.maxHp);
      if(accept===true){
        check(eligible);
        u.reaction=false;u.resources[id]=0;u.resources.moxie=u.profile.resourceLimits.moxie.max;
        buffer(u,u.profile.level+mod(u,'con'));
      }
      return eligible;
    }
    function counter(b,u,amount,melee,accept){
      check(integer(amount,0,Number.MAX_SAFE_INTEGER));
      const eligible=!!(alive(u)&&b.units[u.id]===u&&amount>0&&u.reaction&&melee===true&&club(u,'sweet-science')&&canPay(u,'moxie',2));
      if(!accept)return {eligible,damage:amount,riposte:false};
      check(eligible&&accept===true);
      pay(u,'moxie',2);u.reaction=false;
      const reduced=Math.max(0,roll(b,u,'cross-counter',10)+mod(u,'str')+u.profile.level);
      const damage=Math.max(0,amount-reduced);
      return {eligible,damage,riposte:damage===0};
    }
    function compression(b,u,t,escaped,accept){
      const eligible=!!(club(u,'squared-circle')&&alive(u)&&b.units[u.id]===u&&u.reaction&&canPay(u,'moxie',1)&&
        escaped===true&&t?.grabbedBy===u.id&&b.units[t.id]===t&&alive(t)&&enemy(t));
      if(!accept)return eligible;
      check(eligible&&accept===true);
      pay(u,'moxie',1);u.reaction=false;
      return true; // Host repeats only the escaping creature's check once.
    }
    const sizes=['Tiny','Small','Medium','Large','Huge','Gargantuan'];
    function canContest(a,t){
      const ours=sizes.indexOf(a.profile.size||'Medium');
      const theirs=sizes.indexOf(t.profile.size||(t.cls==='wolf'?'Large':'Medium'));
      return ours>=0&&theirs>=0&&theirs<=ours+1;
    }
    function quickPin(b,u,t,provoked,accept){
      const eligible=!!(club(u,'squared-circle')&&alive(u)&&b.units[u.id]===u&&u.reaction&&canPay(u,'moxie',1)&&
        provoked===true&&alive(t)&&enemy(t)&&b.units[t.id]===t&&M.distance(u,t)===5&&free(b,u)&&
        !t.grabbedBy&&canContest(u,t)&&M.sight(b,u,t).visible&&contest);
      if(!accept)return eligible;
      check(eligible&&accept===true);
      pay(u,'moxie',1);u.reaction=false;contest(b,u,t,true,{});
      return true;
    }
    const basic=id=>id==='grapple'||id==='topple'||id==='push'||id==='haymaker';
    const dotted=id=>id.endsWith('-persona')?id.slice(0,-8):id;
    const will=t=>t.profile.saves?.wis??t.profile.wisSave??({armor:-4,wolf:1})[t.cls];
    const houndHit=(key,i)=>key==='one-two-both'||key==='one-two-first'&&i===0||key==='one-two-second'&&i===1;
    function actions(b,a,add,spent,bonus){
      if(!ready(b,a))return;
      const s=a.pugilist,w=primary(a),fist=attackRow(a,'unarmed');
      const normal=spent||!a.action&&'Action spent.',quick=bonus||!a.bonus&&'Bonus action spent.';
      const blocked=basicId=>basic(basicId)?!a.extra&&normal:basicId==='retry'||
        ['keep-ones','reroll-ones'].includes(basicId)?'':quick;
      const offer=(k,label,mode='instant',reason='',opts={})=>{
        add('pug-'+k,label,mode,reason||blocked(k)||'',opts);
      };
      const spend=(k,label,mode,reason,opts)=>{
        const count=k==='three'?2:1;
        offer(k,label,mode,reason||!canPay(a,'moxie',count)&&'Not enough Moxie.',opts);
        if(s.persona&&own(prices,k+'-persona'))
          offer(k+'-persona',label,mode,reason||!canPay(a,'persona',count)&&'No persona points.',opts);
      };
      const hand=!free(b,a)&&'Free one hand.';
      if(contest){
        offer('grapple','Grapple','enemy',hand);
        offer('topple','Shove prone','enemy');
        if(api.displacement)offer('push','Shove back 5 ft','enemy');
      }
      if(a.pugJab&&fist?.fisticuffs){
        offer('jab','Bonus strike','enemy','',{attackId:'unarmed'});
        if(contest)offer('clinch','Bonus grapple','enemy',hand);
      }
      if(junior(a,2)){
        spend('brace','Brace Up','instant');
        spend('dash','Stick and Move · Dash','instant');
        if(contest)spend('shove','Stick and Move · Shove prone','enemy');
        if(contest&&api.displacement)spend('drive','Stick and Move · Push 5 ft','enemy');
        if(a.pugAfter&&fist)spend('one-two','The Old One-Two','multi','',{count:2,attackId:'unarmed'});
      }
      if(club(a,'arena-royale'))offer('persona',s.persona?'Dismiss persona':'Adopt persona');
      if(club(a,'dog-and-hound')){
        const pet=hound(b,a);
        if(pet&&!pet.acted&&hears(b,pet,a)){
          for(const op of commands)offer('hound-'+op,'Hound · '+op,['attack','help'].includes(op)?'enemy':'instant');
          if(a.pugAfter)for(const part of ['first','second','both'])
            spend('one-two-'+part,'The Old One-Two · Hound '+part,'multi','',{count:2});
        }
      }
      if(club(a,'piss-and-vinegar'))offer('salute','Salty Salute','enemy');
      if(club(a,'squared-circle')&&contest)spend('mat','To the Mat','enemy',hand);
      if(club(a,'hand-of-dread')){
        if(!s.dread)offer('dread','Manifest Dread Hand','instant',!a.resources['dread-hand']&&'Spent until rest.');
        else{
          if(a.pugAfter&&fist)spend('three','Dread Hand · Three strikes','multi','',{count:3,attackId:'unarmed'});
          if(a.pugRetry)offer('retry','Dread Hand · Follow up','enemy','',{attackId:'unarmed'});
          offer(a.pugKeep?'reroll-ones':'keep-ones',a.pugKeep?'Reroll damage ones':'Keep damage ones');
        }
      }
      if(junior(a,4))offer('dig','Dig Deep','instant',s.deep?'Already active.':s.exhaustion>=4?'Rest before using again.':'');
      if(junior(a,5)&&w?.kind==='melee')offer('haymaker','Haymaker · '+w.name+' · Disadvantage, maximum eligible die','enemy',
        a.pugHaymaker?'Already active.':'',{attackId:w.id});
    }
    function range(a,id){
      if(!cost(id))return;
      if(id==='pug-salute')return 60;
      if(id==='pug-haymaker')return primary(a)?.reach??5;
      if(id==='pug-hound-help'||id==='pug-hound-attack'||id==='pug-one-two-both')return Number.MAX_SAFE_INTEGER;
      return 5;
    }
    function target(b,a,id,t,p={}){
      if(!cost(id))return;
      if(!ready(b,a)||!alive(t)||b.units[t.id]!==t||!enemy(t))return 'Choose a live opponent.';
      const k=dotted(id.slice(4)),line=M.sight(b,a,t);
      if(!line.visible||!line.clear||!(M.distance(a,t)<=range(a,id)))return 'Choose a clear opponent in range.';
      if(k==='salute'){
        if(!Number.isInteger(will(t)))return 'No verified Wisdom save.';
        if((!M.sight(b,t,a).visible||t.blinded)&&!hears(b,t,a,60))return 'Choose someone who can see or hear you.';
      }
      if(k==='haymaker'&&api.disadvantage?.(b,a,t,null,primary(a)))return 'Cannot start Haymaker with disadvantage.';
      if(['mat','clinch','grapple'].includes(k)&&t.grabbedBy)return 'Already held.';
      if(['mat','clinch','grapple','topple','shove','push','drive'].includes(k)&&!canContest(a,t))
        return 'Opponent is too large.';
      if(k==='push'||k==='drive'){
        const plan=api.displacement?.(b,a,t);
        if(!plan)return 'No open landing behind that opponent.';
        p.landing=plan.to;p.drop=plan.fall;
      }
      if(['topple','shove'].includes(k)&&t.prone)return 'Already prone.';
      if(k.startsWith('hound-')||k.startsWith('one-two-')){
        const pet=hound(b,a);
        if(!pet||pet.acted||!hears(b,pet,a)||M.distance(pet,t)!==5||!M.sight(b,pet,t).visible)
          return 'Hound is out of reach.';
      }
    }
    function salute(b,a,t){
      api.casting43?.endSanctuary?.(b,a,log);
      const dc=8+rank(a.profile.level).proficiency+mod(a,'cha');
      const save=testRoll(b,t,'salty-salute',will(t),false,false).total+(api.blessing?.(b,t)||0);
      if(save>=dc)return;
      t.pugSalute={caster:a.id,round:b.round};
      const n=Math.max(0,roll(b,a,'salty-salute',rank(a.profile.level).die)+mod(a,'cha'));
      if(t.cls!=='armor'&&!t.profile.immunities?.includes('psychic'))
        hurt(b,t,api.resisted?api.resisted(t,n,'psychic'):n,false,a);
    }
    function perform(b,a,x,p={}){
      if(!cost(x.action)){
        if(pug(a)){delete a.pugAfter;delete a.pugRetry}
        return false;
      }
      let picked;
      actions(b,a,(id,label,mode,why,opts)=>{if(id===x.action&&!why)picked={label,mode,...opts}});
      check(picked,'Unavailable class action.');
      const key=x.action.slice(4),k=dotted(key);
      const list=[],approved={};
      if(picked.mode!=='instant'){
        const ids=x.targets??[x.target];
        check(Array.isArray(ids)&&ids.length>0&&ids.length<=(picked.count||1)&&
          (!x.targets||picked.mode==='multi'&&x.target===undefined));
        for(const id of ids){
          check(typeof id==='string'&&own(b.units,id)&&!target(b,a,x.action,b.units[id],approved));
          list.push(b.units[id]);
        }
        while(list.length<picked.count)list.push(list.at(-1));
        if(p.affected)check(p.affected.length===list.length&&list.every((t,i)=>p.affected[i]===t.id));
      }else check(x.target===undefined&&x.targets===undefined);
      const t=list[0],s=a.pugilist;
      if(k==='keep-ones'||k==='reroll-ones'){
        if(k==='keep-ones')a.pugKeep=true;else delete a.pugKeep;
        return true;
      }
      if(k!=='retry')delete a.pugAfter;
      delete a.pugRetry;
      if(basic(k)){
        if(a.extra)a.extra--;else{a.action=false;a.extra=Number(junior(a,5))}
      }else if(k!=='retry')a.bonus=false;
      if(['brace','dash','shove','drive','mat','three'].includes(k)||k.startsWith('one-two'))
        pay(a,key.endsWith('-persona')?'persona':'moxie',k==='three'?2:1);
      const fist=()=>attackRow(a,'unarmed');
      const unarmed=foe=>strike(b,a,foe,false,false,fist(),false,false,true);
      const pet=hound(b,a);
      log?.(b,a.name+' · '+picked.label);
      if(k.startsWith('hound-')){
        command(b,a,k.slice(6),t);
      }else if(k==='jab'||k==='retry')unarmed(t);
      else if(k==='clinch'||k==='grapple'||k==='mat'){
        contest(b,a,t,true,{});
        if(k==='mat'&&t.grabbedBy===a.id)t.prone=true;
        if(k==='grapple')attacked(a,null);
      }else if(['topple','shove','push','drive'].includes(k)){
        contest(b,a,t,false,approved);
        if(basic(k))attacked(a,null);
        else if(pet&&!pet.acted)command(b,a,'dash',undefined,'stick');
      }else if(k.startsWith('one-two')||k==='three'){
        for(const [i,foe]of list.entries())if(alive(foe)&&alive(a)){
          if(houndHit(k,i))command(b,a,'attack',foe,'one-two');
          else unarmed(foe);
        }
      }else if(k==='brace'){
        const n=Math.max(0,roll(b,a,'brace-up',rank(a.profile.level).die)+a.profile.level+mod(a,'con'));
        if(buffer(a,n)&&s.hound?.hp)s.hound.tempHp=Math.max(s.hound.tempHp,n);
      }else if(k==='dash'){
        a.move+=speed(a);
        if(pet&&!pet.acted)command(b,a,'dash',undefined,'stick');
      }else if(k==='persona')s.persona=!s.persona;
      else if(k==='salute')salute(b,a,t);
      else if(k==='dread'){a.resources['dread-hand']--;s.dread=60}
      else if(k==='dig')s.deep=60;
      else if(k==='haymaker'){
        a.pugHaymaker=true;
        strike(b,a,t,false,false,primary(a));
      }else check(false);
      return true;
    }
    return Object.freeze({init,actions,range,target,perform,begin,end,round,validate,attacked,
      advantage,disadvantage,initiative,damageDie,missed,followUps,takeFollowUp,resists,absorb,bloodied,counter,compression,quickPin});
  }
  return Object.freeze({catalog,clubs,tools,rank,levelOne,resolve,asi,ac,attack,houndStats,state,
    advanceState,validateState,elapsed,rest,streetSmart,knowsPersona,checkBoost,
    bond,houndMode,houndHurt,houndPerception,houndBite,cost,create});
})();
if(typeof module!=='undefined'&&module.exports)module.exports=Pugilist44;
