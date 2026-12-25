// 2014 Mastermind. The Rogue owns base class grants. These helpers have
// no authority to supply a speech sample, identify a speaker or grant a level.
const Mastermind44=(()=>{
  'use strict';
  const own=(o,k)=>Object.hasOwn(o,k);
  const check=(ok,msg='Invalid Mastermind decision.')=>{if(!ok)throw Error(msg)};
  const gaming={dice:'Dice set',dragonchess:'Dragonchess set',cards:'Playing cards',ante:'Three-Dragon Ante set'};
  const standard=['Common','Dwarvish','Elvish','Giant','Gnomish','Goblin','Halfling','Orc'];
  const exclude=(options,prior)=>Object.fromEntries(Object.entries(options).filter(([k])=>!prior.includes(k)));
  function grant(out,prior,pick){
    check(prior.cls==='rogue'&&prior.level===2&&out.subclass==='mastermind'&&!prior.subclass);
    const tools=prior.tools||[],langs=prior.languages||[];
    const games=exclude(gaming,tools);
    const options=exclude(Object.fromEntries(standard.map(k=>[k,k])),langs);
    const take=(key,label,menu,count)=>{
      const items=pick(key,label,menu,count);
      check(Array.isArray(items)&&items.length===count&&new Set(items).size===count&&
        items.every(k=>typeof k==='string'&&own(menu,k)));
      return items;
    };
    // Match CreatorMartial's fixed-tool grants. Do not duplicate a
    // background proficiency or manufacture a replacement at level 3.
    out.tools.push(...['disguise','forgery'].filter(k=>!tools.includes(k)),
      ...take('master-game','Gaming set',games,1));
    out.languages.push(...take('master-languages','Languages',options,2));
    out.features.push('master-of-intrigue','master-of-tactics');
    out.actions.push('master-help','master-help-action');
    return out;
  }
  const sneakDice=level=>{
    check(Number.isInteger(level)&&level>=1&&level<=5);
    return Math.ceil(level/2);
  };
  // Pure reference for consumers outside CreatorMartial. Advancement44
  // merges the general ASI and fifth-level Rogue changes in the host.
  function resolve(a,level,picks={}){
    check(a.cls==='rogue'&&a.level===level-1&&[3,4,5].includes(level));
    const out={features:[],actions:[],resources:{},skills:[],expertise:[],languages:[],tools:[],
      subclass:'mastermind',fields:[],picks:{},casting:null,rituals:[],innate:[],bonusCantrips:[]};
    const pick=(key,label,options,count=1)=>{
      const id='growth-'+key,raw=Array.isArray(picks[id])?picks[id]:[];
      const values=[...new Set([...raw.filter(k=>typeof k==='string'&&own(options,k)),...Object.keys(options)])].slice(0,count);
      out.fields.push({id,label,options:{...options},count,group:'Class'});
      out.picks[id]=values;
      return values;
    };
    if(level===3){
      if(picks['growth-subclass'])check(picks['growth-subclass'].length===1&&picks['growth-subclass'][0]==='mastermind');
      pick('subclass','Roguish archetype',{mastermind:'Mastermind'});
      out.features.push('sneak-attack-2d6');
      grant(out,a,pick);
    }else{
      check(a.subclass==='mastermind');
      if(level===4)out.features.push('ability-score-improvement');
      else{
        out.removedFeatures=['sneak-attack-2d6'];
        out.features.push('sneak-attack-3d6','uncanny-dodge');out.actions.push('uncanny-dodge');
      }
    }
    return out;
  }
  const has=(p,k)=>p?.creator===2&&p.cls==='rogue'&&p.subclass==='mastermind'&&
    [3,4,5].includes(p.level)&&p.features?.includes(k)===true;
  function canMimic(profile,sample){
    return !!(has(profile,'master-of-intrigue')&&sample?.listener===profile.id&&
      typeof sample.speaker==='string'&&sample.speaker.length&&sample.speaker!==profile.id&&
      Number.isSafeInteger(sample.heardSeconds)&&sample.heardSeconds>=60&&
      typeof sample.language==='string'&&profile.languages?.includes(sample.language));
  }
  const cost=id=>id==='master-help'?'Bonus action':id==='master-help-action'?'Action':
    id==='uncanny-dodge'?'Reaction':null;
  function create(api){
    const {M,enemy,party}=api;
    const alive=u=>!!u&&u.hp>0&&!u.dead&&!u.incapacitated;
    const helper=u=>has(u?.profile,'master-of-tactics');
    const assist=id=>id==='master-help'||id==='master-help-action';
    const companion=(b,a)=>party(b).find(u=>u!==a&&alive(u)&&['hero','ally'].includes(u.id));
    const allowed=(b,a)=>helper(a)&&alive(a)&&b.active===a.id&&b.units[a.id]===a&&!b.pending&&!b.result;
    function actions(b,a,add,spent,bonus){
      if(!allowed(b,a))return;
      const why=!companion(b,a)&&'An active companion is required.';
      add('master-help','Help a companion attack','enemy',bonus||why);
      add('master-help-action','Help a companion attack','enemy',spent||why);
    }
    const range=(a,id)=>assist(id)?30:undefined;
    function target(b,a,id,t){
      if(!assist(id))return;
      if(!allowed(b,a)||!(id==='master-help'?a.bonus:a.action))return 'Help is unavailable.';
      const ally=companion(b,a);
      if(!ally||!alive(t)||b.units[t.id]!==t||!enemy(t))return 'Choose an opponent for your companion.';
      if(t.masterHelp)return 'That attack already has help.';
      const distance=M.distance(a,t),line=M.sight(b,a,t);
      if(!line.clear||!line.visible||!(distance>=0&&distance<=30))return 'Choose a clear target within 30 ft.';
      if(distance<=5)return;
      const sees=M.sight(b,t,a).visible&&!t.blinded;
      const hears=api.canHear?api.canHear(b,t,a):!t.deafened&&!M.cell(b,t)?.silence&&
        !M.cell(b,a)?.silence&&(!M.sound||M.sound(a,t,30));
      if(!sees&&!hears)return 'The opponent must see or hear you.';
    }
    function perform(b,a,x){
      if(!assist(x.action))return false;
      const t=b.units[x.target];
      check(!target(b,a,x.action,t));
      const ally=companion(b,a);
      a[x.action==='master-help'?'bonus':'action']=false;
      t.masterHelp={from:a.id,to:ally.id,round:b.round};
      api.log?.(b,a.name+' · Help · '+ally.name);
      return true;
    }
    function current(b,v){
      if(!v||v.from===v.to||!helper(b.units[v.from])||!b.units[v.to])return false;
      const active=b.order.indexOf(b.active),start=b.order.indexOf(v.from);
      // A later helper's grant can span the round boundary, including
      // when their next turn is skipped. A future turn cannot grant Help.
      return start>=0&&active>=0&&b.order.includes(v.to)&&
        (v.round===b.round?active>=start:v.round===b.round-1&&active<start);
    }
    function advantage(b,a,t){
      return !!(t?.masterHelp?.to===a.id&&alive(a)&&b.units[a.id]===a&&
        b.units[t.id]===t&&enemy(t)&&current(b,t.masterHelp));
    }
    function consume(b,a,t){
      if(!advantage(b,a,t))return false;
      delete t.masterHelp;
      return true;
    }
    // The host establishes whether the two actors can attempt this task
    // together. The 30 ft extension applies only to attack Help.
    function helpCheck(b,a,t,skill,bonus,eligible){
      const key=bonus?'bonus':'action';
      check(allowed(b,a)&&eligible===true&&typeof bonus==='boolean'&&a[key]&&t===companion(b,a)&&
        alive(t)&&!t.masterAid&&typeof skill==='string'&&own(t.profile.skills,skill));
      a[key]=false;
      t.masterAid={from:a.id,to:t.id,round:b.round,skill};
    }
    function consumeCheck(b,u,skill){
      if(!alive(u)||b.units[u.id]!==u||u.masterAid?.skill!==skill||!current(b,u.masterAid)||u.masterAid.to!==u.id)return false;
      delete u.masterAid;return true;
    }
    function begin(b,u){
      for(const t of Object.values(b.units))for(const key of ['masterHelp','masterAid'])
        if(t[key]?.from===u.id||t[key]&&!current(b,t[key]))delete t[key];
    }
    function end(b,u){
      if(b.result)for(const t of Object.values(b.units)){delete t.masterHelp;delete t.masterAid}
    }
    function validate(b,u){
      for(const k of ['masterHelp','masterAid'])if(own(u,k)){
        const v=u[k],aid=k==='masterAid';
        check(v&&['hero','ally'].includes(v.from)&&['hero','ally'].includes(v.to)&&
          Number.isInteger(v.round)&&v.round>=1&&current(b,v)&&Object.keys(v).length===(aid?4:3));
        check(aid?u.id===v.to&&typeof v.skill==='string'&&own(u.profile.skills,v.skill):enemy(u));
      }
      return true;
    }
    function canDodge(u,visible,hit){
      return !!(alive(u)&&u.reaction&&visible===true&&hit===true&&has(u.profile,'uncanny-dodge')&&u.profile.level>=5);
    }
    function dodge(u,amount,visible,hit,accept){
      check(Number.isSafeInteger(amount)&&amount>=0&&typeof accept==='boolean');
      if(!accept)return amount;
      check(canDodge(u,visible,hit));
      u.reaction=false;
      return Math.floor(amount/2);
    }
    return Object.freeze({actions,range,target,perform,begin,end,validate,advantage,consume,
      helpCheck,consumeCheck,canDodge,dodge});
  }
  return Object.freeze({grant,resolve,sneakDice,canMimic,cost,create});
})();
if(typeof module!=='undefined'&&module.exports)module.exports=Mastermind44;
