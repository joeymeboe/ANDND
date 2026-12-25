// 2014 PHB ch. 3, levels 1–3. Only the tactical reducer owns dice and turns.
// https://www.dndbeyond.com/sources/dnd/basic-rules-2014/classes
// Attack attempts (including misses) keep Rage active. Flurry needs an
// Attack action, whereas the free follow-up specifically needs martial arts.
// https://rpg.stackexchange.com/questions/188739/
// https://rpg.stackexchange.com/questions/73803/
const CreatorCombat43=(()=>{
  'use strict';
  const own=(o,k)=>Object.hasOwn(o,k);
  const has=(u,k)=>u?.profile.creator===2&&u.profile.features.includes(k);
  const strength=w=>w?.kind==='melee'&&w.ability==='str';
  const monkWeapons=['unarmed','shortsword','club','dagger','handaxe','javelin','light-hammer','mace',
    'quarterstaff','sickle','spear'];
  const physical=['piercing','bludgeoning','slashing'];
  // PHB pp. 73–74. Named choices attach one maneuver to the current
  // attack. Trip, Goad and Distract spend on a hit. Precision and Lunge
  // spend up front, including misses. https://rpg.stackexchange.com/questions/209916/
  const maneuvers={
    'precision-attack':'Precision Attack','lunging-attack':'Lunging Attack',
    'trip-attack':'Trip Attack','goading-attack':'Goading Attack','distracting-strike':'Distracting Strike'
  };
  const prepaid=id=>id==='precision-attack'||id==='lunging-attack';
  const techniques={'fist-of-unbroken-air':'Fist of Unbroken Air','water-whip':'Water Whip'};
  const technique=id=>own(techniques,id)?id:typeof id==='string'&&id.endsWith('-3')&&own(techniques,id.slice(0,-2))?id.slice(0,-2):null;
  const kiBonuses=Object.fromEntries(['flurry-of-blows','flurry-topple','flurry-disrupt',
    'patient-defense','step-of-the-wind','step-disengage'].map(id=>[id,'Bonus action · 1 ki']));
  const bonuses={
    ...kiBonuses,rage:'Bonus action · 1 rage','end-rage':'Bonus action',
    'eagle-dash':'Bonus action','martial-arts':'Bonus action',
    'bardic-inspiration':'Bonus action · 1 inspiration',
    'war-priest':'Bonus action · 1 War Priest use','vow-of-enmity':'Bonus action · Channel Divinity',
    'cunning-dash':'Bonus action','cunning-disengage':'Bonus action',
    'create-slot-1':'Bonus action · 2 sorcery points','create-slot-2':'Bonus action · 3 sorcery points',
    'convert-slot-1':'Bonus action · Level 1 slot','convert-slot-2':'Bonus action · Level 2 slot'
  };
  const costs={
    ...bonuses,'reckless-attack':'Action','preserve-life':'Action · Channel Divinity',
    'radiance-of-the-dawn':'Action · Channel Divinity','sacred-weapon':'Action · Channel Divinity',
    'tides-of-chaos':'Action · Tides of Chaos',
    'tides-attack':'No action · This fight','tides-save':'No action · This fight','tides-hold':'No action',
    'breath-weapon':'Action · 1 breath use',
    'fey-charm':'Action · 1 Fey Presence use','fey-frighten':'Action · 1 Fey Presence use'
  };
  const hands=n=>n===1?'lay-on-hands':'lay-on-hands-'+n;
  const amount=id=>id==='lay-on-hands'?1:/^lay-on-hands-(?:[2-9]|1[0-5])$/.test(id)?Number(id.slice(13)):0;
  function cost(id){
    if(own(maneuvers,id))return 'Action · 1 superiority die'+(prepaid(id)?'':' on hit');
    if(technique(id))return 'Action · '+(id.endsWith('-3')?3:2)+' ki';
    const n=amount(id);
    return n?'Action · '+n+' healing point'+(n===1?'':'s'):own(costs,id)?costs[id]:null;
  }
  const attackChoice=k=>['inspiration','guided-strike','divine-smite'].includes(k);
  const clericChoice=k=>['warding-flare','wrath-of-the-storm','wrath-type','destructive-wrath'].includes(k);
  const hasSymbol=a=>a.inventory.some(i=>i.owner===a.id&&i.quantity>0&&['amulet','emblem','reliquary'].includes(i.type));
  const raging=u=>has(u,'rage')&&!!u.rageUntil;
  const monkKit=(a,w)=>monkWeapons.includes(w.id)&&(!a.secondWeapon||monkWeapons.includes(a.secondWeapon));
  const assassinate=(a,t)=>has(a,'assassinate')&&!!t.surprised;
  const eagle=u=>raging(u)&&has(u,'totem-eagle');
  const resists=(u,type)=>raging(u)&&(physical.includes(type)||has(u,'totem-bear')&&type!=='psychic');
  const resist=(u,n,type)=>resists(u,type)?Math.floor(n/2):n;
  const rageBonus=(u,w)=>raging(u)&&strength(w)?2:0;
  const attackFlags=['attackAction','monkAttack','afterAttack'];
  const within=(n,cap)=>Number.isSafeInteger(n)&&n>0&&n<=cap;
  const limit=(a,k)=>a.profile.resourceLimits[k].max;
  const holy=u=>has(u,'preserve-life')||has(u,'radiance-of-the-dawn');
  const sacred=(a,w)=>w&&a.sacred?.weapon===w.id?Math.max(1,a.profile.mods.cha):0;
  // Combat adapters supply movement units, focus ownership and confirmed
  // attacks. The character rules own eligibility, payments and turn expiry.
  function stanceOptions(a,w,add,spent,bonus,primaryAttack={}){
    const r=a.resources;
      if(has(a,'rage')){
        if(!raging(a))add('rage','Rage','instant',bonus||!r.rage&&'No rages left.'||
          ['ring-mail','mail','splint','plate'].includes(a.profile.kit)&&'Remove heavy armor first.');
        else{
          add('end-rage','End Rage','instant',bonus);
          if(eagle(a))add('eagle-dash','Eagle · Dash','instant',bonus);
        }
        if(has(a,'reckless-attack'))add('reckless-attack','Reckless Attack','enemy',spent||
          !strength(w)&&'Ready a Strength melee attack.',{...primaryAttack,advantage:true});
      }
      if(has(a,'cunning-action')){
        add('cunning-dash','Cunning Action · Dash','instant',bonus);
        add('cunning-disengage','Cunning Action · Disengage','instant',bonus);
      }
  }
  function stepOptions(a,add,bonus){
    if(!has(a,'ki'))return;
    const need=bonus||!a.resources.ki&&'No ki left.';
        add('step-of-the-wind','Step of the Wind · Dash','instant',need);
        add('step-disengage','Step of the Wind · Disengage','instant',need);
  }
  function stopRage(u,log){
    delete u.rageUntil;
    log(u.name+' · Rage ends.');
  }
  function stanceStart(u,round,log){
    if(u.reckless)delete u.reckless;
    if(raging(u)&&round>=u.rageUntil)stopRage(u,log);
  }
  function stanceEnd(u,log){
    if(raging(u)&&!u.engaged)stopRage(u,log);
    delete u.engaged;
  }
  function engagement(u,log){
    if(!has(u,'rage'))return;
    if(!u.hp&&raging(u))stopRage(u,log);
    u.engaged=true;
  }
  function stanceAction(a,id,round,api){
    switch(id){
      case 'rage':a.resources.rage--;api.release();a.rageUntil=round+10;break;
      case 'end-rage':stopRage(a,api.log);break;
      case 'reckless-attack':a.reckless=true;api.attack();break;
      case 'step-of-the-wind':case 'cunning-dash':case 'eagle-dash':api.dash();break;
      case 'step-disengage':case 'cunning-disengage':api.disengage();break;
      default:return false;
    }
    return true;
  }
  function spend(a,id){
    if(own(bonuses,id))a.bonus=false;
    else a.action=false;
    if(own(kiBonuses,id))a.resources.ki--;
  }
  const slayer=(a,t)=>has(a,'colossus-slayer')&&t.hp>0&&t.hp<t.maxHp&&!a.colossusUsed;
  function sneak(a,t,w,adv,dis,near){
    if(a.cls!=='rogue'||!(w?w.kind==='ranged'||w.finesse:a.profile.weapon==='Rapier')||
       a.sneakUsed||!a.hp||!t.hp)return 0;
    return (!!adv!==!!dis?adv:near())?a.profile.sneakDice??Math.ceil(a.profile.level/2):0;
  }
  function riderDamage(a,id,n,crit,die){
    const hunter=id==='colossus-slayer',flag=hunter?'colossusUsed':'sneakUsed';
    if(a[flag]||!n)return 0;
    a[flag]=true;
    let sum=0;
    for(let i=0;i<n*(crit?2:1);i++)sum+=die(hunter?8:6);
    return sum;
  }
  const stance=Object.freeze({slayer,sneak,riderDamage,stanceOptions,stepOptions,stanceStart,stanceEnd,engagement,stanceAction,
    spend,raging,eagle,resists,rageBonus,reckless:(a,w)=>a.reckless&&strength(w)});
  function create({M,check,log,roll,heal,breakFocus,strike,speed,attackRow,primary,party,enemy,testRoll,ac,
    finishAttack,finishStrike,hurt,dice,useLoadout,casting43,enemyAttack,blessing,
    ancestryAdvantage,elemental,resisted,visible,offerRebuke}){
    function init(u,a){
      u.resources={...a.resources};
      if(holy(u))u.holySymbol=hasSymbol(a);
    }
    function checkSource(v,s,target){
      const source=s.actors[v?.caster];
      check(v&&v.caster!==target&&source?.creator===2&&source.cls==='bard'&&
        source.resources['bardic-inspiration']<Characters.profile(source).resourceLimits['bardic-inspiration'].max&&
        within(v.left,100)&&(!own(v,'seconds')||within(v.seconds,5))&&
        Object.keys(v).every(k=>['caster','left','seconds'].includes(k)),'Invalid Bardic Inspiration.');
    }
    function resume(b,s){
      for(const {target,...v} of s.inspirations||[]){
        if(!s.members.includes(target))continue; // Companion waiting on another floor.
        const u=b.units[target];
        check(u.profile.creator===2&&!u.inspiration);
        checkSource(v,s,target);
        u.inspiration={...v};
      }
    }
    function validate(b,u,a,s,same){
      if(a.creator!==2)return;
      check(same(u.resources,a.resources),'Encounter resources differ from sheet.');
      if(holy(u))check(u.holySymbol===hasSymbol(a));
      if(own(u,'inspiration'))checkSource(u.inspiration,s,u.id);
      if(own(u,'rageUntil'))check(raging(u)&&u.hp&&!u.focus&&u.resources.rage<limit(u,'rage')&&
        Number.isSafeInteger(u.rageUntil)&&u.rageUntil>=b.round&&u.rageUntil<=b.round+10);
      if(own(u,'engaged'))check(has(u,'rage')&&u.engaged===true);
      if(own(u,'reckless'))check(has(u,'reckless-attack')&&u.reckless===true);
      if(own(u,'colossusUsed'))check(has(u,'colossus-slayer')&&u.colossusUsed===true);
      if(own(u,'vow'))check(has(u,'vow-of-enmity')&&u.resources['channel-divinity']===0&&
        b.units[u.vow.target]?.hp&&enemy(b.units[u.vow.target])&&Number.isSafeInteger(u.vow.until)&&
        u.vow.until>=b.round&&u.vow.until<=b.round+10);
      if(own(u,'sacred'))check(has(u,'sacred-weapon')&&u.hp&&u.resources['channel-divinity']===0&&
        u.sacred.weapon!=='unarmed'&&attackRow(u,u.sacred.weapon)&&Number.isSafeInteger(u.sacred.until)&&
        u.sacred.until>=b.round&&u.sacred.until<=b.round+10);
      if(own(u,'maneuver'))check(own(maneuvers,u.maneuver)&&has(u,u.maneuver)&&
        b.pending?.kind==='inspiration'&&u.id===b.active&&!u.action);
      check(!own(u,'tides'));
      if(own(u,'tidesPlan'))check(has(u,'tides-of-chaos')&&u.resources['tides-of-chaos']===1&&
        ['attack','save'].includes(u.tidesPlan));
      if(own(u,'attackAction'))check(u.attackAction===true&&u.id===b.active&&!u.action&&
        (has(u,'war-priest')||has(u,'martial-arts')));
      for(const k of ['monkAttack','afterAttack'])if(own(u,k))
        check(has(u,'martial-arts')&&u[k]===true&&u.attackAction===true);
    }
    function begin(b,u){
      // Hunter damage becomes available again on another creature's turn,
      // including an opportunity attack. See https://rpg.stackexchange.com/questions/168337/
      for(const a of party(b))delete a.colossusUsed;
      stanceStart(u,b.round,line=>log(b,line));
      if(u.vow&&b.round>=u.vow.until)delete u.vow;
      if(u.sacred&&b.round>=u.sacred.until)delete u.sacred;
      for(const t of Object.values(b.units))if(t.distracted?.caster===u.id)delete t.distracted;
    }
    function end(b,u){
      stanceEnd(u,line=>log(b,line));
      for(const k of attackFlags)delete u[k];
      for(const t of Object.values(b.units))if(t.disruptedBy===u.id&&b.round>=t.disruptionRound){
        delete t.disruptedBy;delete t.disruptionRound;
      }
      for(const t of Object.values(b.units))if(t.goaded?.caster===u.id&&b.round>=t.goaded.until)delete t.goaded;
      for(const t of Object.values(b.units))if(t.fey?.caster===u.id&&b.round>=t.fey.until)delete t.fey;
    }
    function round(b){
      for(const u of party(b))if(u.inspiration&&!--u.inspiration.left){
        delete u.inspiration;
        log(b,u.name+' · Bardic Inspiration expires.');
      }
      for(const t of Object.values(b.units))if(t.disruptionRound<b.round){
        delete t.disruptedBy;delete t.disruptionRound;
      }
      for(const t of Object.values(b.units))for(const k of ['vow','distracted','goaded','fey'])
        if(t[k]?.until<b.round)delete t[k];
    }
    function damage(b,u,source){
      if(!u.hp)delete u.sacred;
      if(!u.hp&&enemy(u)){
        for(const a of party(b))if(a.vow?.target===u.id)delete a.vow;
        // PHB pp. 109, 198. The creature dealing the killing blow may be
        // taking a reaction or returning cold damage on the enemy's turn.
        if(has(source,'dark-ones-blessing')&&!source.dead){
          const hp=Math.max(1,source.profile.level+source.profile.mods.cha);
          if(casting43.darkBlessing(source,hp))log(b,source.name+' · Dark One’s Blessing · '+hp+' temporary HP.');
        }
      }
      engagement(u,line=>log(b,line));
    }
    function attempt(u){
      if(has(u,'rage'))u.engaged=true;
    }
    function attacked(u,w){
      if(has(u,'war-priest'))u.attackAction=true;
      if(has(u,'martial-arts')){
        u.attackAction=true;u.afterAttack=true;
        if(monkKit(u,w)&&monkKit(u,primary(u))&&attackRow(u,'unarmed')?.die===4)u.monkAttack=true;
      }
    }
    function advantage(b,a,t,w){
      if(t.reckless||b.active===a.id&&stance.reckless(a,w))return true;
      if(a.tides||t.distracted&&t.distracted.caster!==a.id)return true;
      if(a.vow?.target===t.id)return true;
      // Surprise ends on the target's own first turn, independently of
      // whether it acted. https://rpg.stackexchange.com/questions/62920/
      if(has(a,'assassinate')&&b.round===1&&b.order.indexOf(t.id)>b.order.indexOf(b.active))return true;
      return w?.kind==='melee'&&enemy(t)&&party(b).some(u=>u.id!==a.id&&raging(u)&&
        has(u,'totem-wolf')&&M.distance(u,t)<=5);
    }
    function attackBonus(b,a,t,w){
      if(t.distracted&&t.distracted.caster!==a.id)delete t.distracted;
      const extra=a.maneuver==='precision-attack'?roll(b,a,'precision-attack',8):0;
      return extra+sacred(a,w);
    }
    function checkMarks(b,u){
      if(own(u,'fey')){
        const mark=u.fey,a=b.units[mark?.caster];
        check(u.cls==='wolf'&&has(a,'fey-presence')&&!a.resources['fey-presence']&&
          ['fey-charm','fey-frighten'].includes(mark.id)&&[b.round,b.round+1].includes(mark.until));
      }
      for(const [key,id] of [['distracted','distracting-strike'],['goaded','goading-attack']]){
        if(!own(u,key))continue;
        const v=u[key];
        check(enemy(u)&&has(b.units[v?.caster],id)&&[b.round,b.round+1].includes(v.until));
      }
    }
    // The board has two creature templates, an animated armor and a dire
    // wolf. Use their 2014 Con/Wis saves unless overridden by a template.
    function saved(b,t,id,stat,dc,cover=0){
      const bonus=t.profile[stat+'Save']??({armor:{wis:-4,con:1},wolf:{wis:1,con:2}})[t.cls]?.[stat];
      check(Number.isInteger(bonus));
      const total=testRoll(b,t,id+'-save',bonus+cover,false,stat==='dex'&&!!t.ensnared).total+blessing(b,t);
      log(b,t.name+' · '+stat.toUpperCase()+' '+total+' vs '+dc);
      return total>=dc;
    }
    // PHB pp. 60–62. The flare interrupts a visible attack, before the
    // roll. The armor cannot be blinded. Wrath follows the triggering hit,
    // including its damage, and requires a conscious cleric.
    // https://rpg.stackexchange.com/questions/77552/
    const flare='warding-flare',storm='wrath-of-the-storm',maximize='destructive-wrath';
    const canSee=(b,a,w)=>a?.hp&&w?.hp&&enemy(w)&&M.sight(b,a,w).visible;
    const available=(a,id)=>has(a,id)&&a.reaction&&a.resources[id]>0;
    const canMaximize=a=>has(a,maximize)&&a.resources['channel-divinity']>0;
    const silenced=(b,w,type)=>type==='thunder'&&M.cell(b,w)?.silence;
    function offerFlare(b,w,t){
      if(!available(t,flare)||w.cls==='armor'||M.distance(w,t)>30||!canSee(b,t,w))return false;
      b.pending={kind:flare,actorId:t.id,target:w.id,command:b.sequence,
        text:t.name+' · Use Warding Flare to impose disadvantage on this attack?'};
      return true;
    }
    function offerWrath(b,w,t){
      if(!available(t,storm)||M.distance(w,t)>5||!canSee(b,t,w))return;
      b.pending={kind:storm,actorId:t.id,target:w.id,command:b.sequence,
        text:t.name+' · Retaliate for 2d8 lightning or thunder? DEX save for half.'};
    }
    function validateReaction(b,sequence=b.sequence){
      const p=b.pending,a=b.units[p.actorId],w=b.units[p.target],c=b.continuation;
      check(canSee(b,a,w)&&!enemy(a)&&M.distance(w,a)===5&&within(p.command,sequence)&&
        Array.isArray(c?.path)&&M.cell(b,c.from)&&Array.isArray(c.edge)&&
        (c?.stage==='end'&&w.id===b.active&&(c.target===a.id||w.cls==='armor'&&c.slams===0)||
         c?.stage==='walk'&&a.id===b.active&&c.edge.includes(w.id)&&!w.reaction));
      const spent=sequence-p.command;
      if(p.kind===flare)check(!spent&&available(a,flare)&&w.cls!=='armor');
      else{
        check(has(a,storm)&&b.rolls.some(r=>r.actorId===w.id&&r.kind===(w.cls==='armor'?'slam':'bite')&&
          (r.command===p.command||r.command===p.command-1&&has(a,'relentless-endurance')&&
            a.resources['relentless-endurance']===0&&a.hp===1)));
        if(p.kind===storm)check(!spent&&available(a,storm));
        else{
          check(!a.reaction&&a.resources[storm]<limit(a,storm));
          if(p.kind==='wrath-type')check(spent===1);
          else check(p.kind===maximize&&spent===2&&canMaximize(a)&&
            ['lightning','thunder'].includes(p.type)&&!silenced(b,w,p.type));
        }
      }
      return {a,w};
    }
    function reaction(b,yes){
      check(typeof yes==='boolean');
      const {a,w}=validateReaction(b,b.sequence-1),p=b.pending;
      b.pending=null;
      if(p.kind===flare||p.kind===storm){
        if(yes){a.reaction=false;a.resources[p.kind]--}
        if(p.kind===flare){
          if(yes)log(b,a.name+' · Warding Flare');
          enemyAttack(b,w,a,yes,true);
        }else if(yes)b.pending={...p,kind:'wrath-type',text:'Choose Wrath damage.'+
          (silenced(b,w,'thunder')?' Silence blocks thunder damage.':'')};
        else offerRebuke(b,a,w,'wrath');
        return;
      }
      const type=p.type??(yes?'lightning':'thunder');
      if(silenced(b,w,type)){log(b,'Silence blocks Wrath of the Storm.');return}
      if(p.kind==='wrath-type'&&canMaximize(a)){
        b.pending={...p,kind:maximize,type,text:'Use Channel Divinity for 16 '+type+' damage instead of 2d8?'};
        return;
      }
      const max=p.kind===maximize&&yes;
      if(max)a.resources['channel-divinity']--;
      const pass=saved(b,w,storm,'dex',a.profile.dc,M.sight(b,a,w).cover);
      let n=max?16:dice(b,a,storm,2,8);
      if(pass)n=Math.floor(n/2);
      if(w.profile.resistances?.includes(type))n=Math.floor(n/2);
      log(b,a.name+' · Wrath of the Storm · '+n+' '+type);
      hurt(b,w,n,false,a);
    }
    // 2014 PHB pp. 109, 204, 290. Offer square-grid 10-ft cubes that
    // start at a caster's face. Use an ally-safe placement or reject the
    // aim rather than silently excluding another creature in that cube.
    // https://rpg.stackexchange.com/questions/91823/
    const fey=id=>id==='fey-charm'||id==='fey-frighten';
    const charmed=(w,a)=>w.fey?.id==='fey-charm'&&w.fey.caster===a.id;
    function cube(b,a,t){
      for(const [dq,dr] of [[1,0],[-1,0],[0,1],[0,-1]])for(const sign of [-1,1]){
        const inside=u=>{
          const x=u.q-a.q,y=u.r-a.r;
          const forward=x*dq+y*dr,across=sign*(x*dr-y*dq);
          return forward>0&&forward<=2&&across>=0&&across<2&&
            M.distance(a,u)<=10&&M.sight(b,a,u).clear;
        };
        if(!inside(t)||party(b).some(u=>!u.dead&&inside(u)))continue;
        return b.order.filter(id=>b.units[id]?.hp&&enemy(b.units[id])&&inside(b.units[id]));
      }
    }
    function feyPlan(b,w){
      if(!w.fey)return;
      const source=b.units[w.fey.caster];
      if(charmed(w,source)){
        const others=party(b).filter(u=>u!==source&&u.hp&&M.sight(b,w,u).visible);
        if(!others.length)return {target:null,path:[],memory:w.memory??null};
        // Keep the charmer occupying its tile while hiding it from the
        // hostile AI's target selection.
        const seen={...b,units:{...b.units,[source.id]:{...source,invisible:true}}};
        const plan=M.ai(seen,w.id);
        const overlap=plan.path.findIndex(p=>p.q===source.q&&p.r===source.r);
        if(overlap>=0)plan.path=plan.path.slice(0,overlap);
        return plan;
      }
      const plan=M.ai(b,w.id),path=[];
      let last=w;
      for(const p of plan.path){
        if(M.distance(p,source)<M.distance(last,source))break;
        path.push(p);last=p;
      }
      return {...plan,path};
    }
    const afraid=(b,w)=>w.fey?.id==='fey-frighten'&&M.sight(b,w,b.units[w.fey.caster]).visible;
    function maneuverDamage(b,a,t,h){
      const id=a.maneuver;
      if(!id)return 0;
      delete a.maneuver;
      if(!h.success||id==='precision-attack')return 0;
      if(!prepaid(id))a.resources['combat-superiority']--;
      const n=dice(b,a,id,h.crit?2:1,8);
      const dc=8+a.profile.proficiency+Math.max(a.profile.mods.str,a.profile.mods.dex);
      const mark={caster:a.id,until:b.round+1};
      if(id==='distracting-strike')t.distracted=mark;
      if(id==='trip-attack'&&!saved(b,t,id,'str',dc))t.prone=true;
      if(id==='goading-attack'&&!saved(b,t,id,'wis',dc))t.goaded=mark;
      return n;
    }
    function hunterDamage(b,a,t,crit){
      if(!slayer(a,t))return 0;
      const n=riderDamage(a,'colossus-slayer',1,crit,d=>roll(b,a,'colossus-slayer',d));
      log(b,a.name+' · Colossus Slayer +'+n);
      return n;
    }
    // 2014 PHB pp. 34, 196–197. Use the same cardinal token placements
    // as Burning Hands. The 5-ft-wide line occupies six squares. This is
    // an ancestry action, so it neither spends a spell slot nor permits
    // Sculpt Spells to remove a companion from its path.
    // https://www.dndbeyond.com/sources/dnd/basic-rules-2014/races
    // https://rpg.stackexchange.com/questions/209105/
    const breathDC=a=>8+a.profile.mods.con+a.profile.proficiency;
    const immune=(u,type)=>type==='poison'&&u.cls==='armor';
    function previewBreath(b,a,c,p){
      const {damage,save,feet,shape}=a.profile.breath,dx=c.q-a.q,dy=c.r-a.r;
      if(Math.abs(dx)+Math.abs(dy)!==1||M.distance(a,c)>5)
        return 'Choose the next square north, south, east or west.';
      const names=[];
      let usable=false;
      for(const id of b.order){
        const u=b.units[id];
        if(!u||u===a||u.dead||M.distance(a,u)>feet||!M.sight(b,a,u).clear)continue;
        const q=u.q-a.q,r=u.r-a.r,depth=dx*q+dy*r,side=dy*q-dx*r;
        if(depth<1||(shape==='line'?side!==0:side*2 < -depth||side*2>=depth))continue;
        if(immune(u,damage)){
          if(visible(b,id))names.push(u.name+' (immune)');
          continue;
        }
        if(visible(b,id)){names.push(u.name);usable=true}
        if(!enemy(u))p.risk=true;
        p.affected.push(id);
      }
      if(!usable)return names.length?'This construct is immune.':'Aim toward a visible creature.';
      const direction=dx?(dx===1?'east':'west'):(dy===1?'south':'north');
      p.text='Breath Weapon · '+direction+' · '+(shape==='line'?'5 × 30 ft line':'15 ft cone')+
        ' · 2d6 '+damage+' · DC '+breathDC(a)+' '+save.toUpperCase()+' for half · '+
        names.join(', ')+(p.risk?' · Party at risk!':'');
    }
    function breathe(b,a,p){
      const {save,damage}=a.profile.breath,dex=save==='dex',dc=breathDC(a);
      a.resources['breath-weapon']--;
      const raw=dice(b,a,'breath-weapon',2,6);
      for(const id of p.affected){
        const u=b.units[id],line=M.sight(b,a,u);
        let pass=false;
        if((!dex||u.hp)&&testRoll.oracle?.(b,u,save.toUpperCase(),dc))pass=true;
        else if(!dex||u.hp){
          const adv=ancestryAdvantage(u,save,damage,false)||dex&&
            (u.dodge||has(u,'danger-sense')&&M.sight(b,u,a).visible);
          const mod=u.profile[save+'Save']??({wolf:2,armor:1})[u.cls];
          check(Number.isInteger(mod));
          const total=testRoll(b,u,'breath-save',mod+(dex?line.cover:0),adv,u.fatigue>=3).total+blessing(b,u);
          log(b,u.name+' · '+save.toUpperCase()+' '+total+' vs '+dc);
          pass=total>=dc;
        }
        const base=pass?Math.floor(raw/2):raw,net=resisted(u,base,damage);
        hurt(b,u,net===base&&elemental?elemental(b,u,net,damage):net,false,a);
      }
    }
    function actions(b,a,add,spent,bonus){
      if(a.profile.creator!==2)return;
      const w=primary(a),r=a.resources;
      const ammo=w.ammo&&!a.hasAmmo&&'No ammunition.';
      const primaryAttack={attackId:w.id};
      if(has(a,'breath-weapon')&&a.profile.breath&&M.tileName==='square'){
        const {damage,shape}=a.profile.breath;
        add('breath-weapon','Breath Weapon · '+damage+' '+shape,'cell',
          spent||!r['breath-weapon']&&'Breath spent until a short or long rest.');
      }
      if(has(a,'fey-presence')&&M.tileName==='square'){
        const reason=spent||!r['fey-presence']&&'Fey Presence spent.';
        add('fey-charm','Fey Presence · Charm','enemy',reason);
        add('fey-frighten','Fey Presence · Frighten','enemy',reason);
      }
      for(const [id,label] of Object.entries(maneuvers))if(has(a,id))
        add(id,label,'enemy',spent||ammo||!r['combat-superiority']&&'No superiority dice left.'||
          id==='lunging-attack'&&w.kind!=='melee'&&'Ready a melee attack.',primaryAttack);
      for(const [id,label] of Object.entries(techniques))if(has(a,id)){
        for(const n of [2,3])add(id+(n===3?'-3':''),label+' · '+n+' ki','enemy',spent||r.ki<n&&'Not enough ki.');
      }
      if(has(a,'tides-of-chaos'))add('tides-of-chaos','Tides of Chaos · '+w.name,'enemy',
        spent||ammo||!r['tides-of-chaos']&&'Tides of Chaos spent.',{...primaryAttack,advantage:true});
      if(has(a,'tides-of-chaos')&&r['tides-of-chaos']){
        if(a.tidesPlan)add('tides-hold','Cancel Tides · '+(a.tidesPlan==='attack'?'attack':'check or save'));
        else{
          add('tides-attack','Tides · Next eligible attack roll');
          add('tides-save','Tides · Next active check or save');
        }
      }
      stanceOptions(a,w,add,spent,bonus,primaryAttack);
      if(has(a,'martial-arts'))add('martial-arts','Martial Arts · Unarmed strike','enemy',bonus||
        (!a.monkAttack||!monkKit(a,w))&&'Attack unarmed or with a monk weapon first.');
      if(has(a,'ki')){
        const need=bonus||!r.ki&&'No ki left.';
        const flurry=need||!a.afterAttack&&'Use immediately after Attack.';
        add('flurry-of-blows','Flurry of Blows','multi',flurry,{count:2});
        if(has(a,'open-hand-technique')){
          add('flurry-topple','Flurry · Knock prone','multi',flurry,{count:2});
          add('flurry-disrupt','Flurry · Stop reactions','multi',flurry,{count:2});
        }
        add('patient-defense','Patient Defense · Dodge','instant',need);
        stepOptions(a,add,bonus);
      }
      if(has(a,'bardic-inspiration'))add('bardic-inspiration','Bardic Inspiration','ally',
        bonus||!r['bardic-inspiration']&&'No inspiration left.'||M.cell(b,a)?.silence&&'Silence prevents inspiration.');
      if(has(a,'lay-on-hands')){
        const left=r['lay-on-hands'];
        // Each choice is an exact amount. An aim cannot supply a second,
        // unreviewed quantity or draw more than the recipient can use.
        const most=Math.min(left,Math.max(1,...party(b).filter(t=>!t.dead).map(t=>t.maxHp-t.hp)));
        for(let n=1;n<=Math.max(1,most);n++)add(hands(n),'Lay on Hands · '+n+' HP','ally',
          spent||!left&&'No healing left.');
      }
      if(has(a,'vow-of-enmity'))add('vow-of-enmity','Vow of Enmity','enemy',bonus||
        !r['channel-divinity']&&'Channel Divinity spent.'||M.cell(b,a)?.silence&&'Silence prevents a vow.');
      if(has(a,'sacred-weapon'))add('sacred-weapon','Sacred Weapon · '+w.name,'instant',spent||
        !r['channel-divinity']&&'Channel Divinity spent.'||w.id==='unarmed'&&'Ready a weapon first.');
      if(has(a,'radiance-of-the-dawn'))add('radiance-of-the-dawn','Radiance of the Dawn','instant',spent||
        !r['channel-divinity']&&'Channel Divinity spent.'||!a.holySymbol&&'Carry a holy symbol.'||
        !affectedByLight(b,a).length&&'No opponent within 30 ft.');
      if(has(a,'preserve-life'))add('preserve-life','Preserve Life','ally',
        spent||!r['channel-divinity']&&'Channel Divinity spent.'||!a.holySymbol&&'Carry a holy symbol.');
      if(has(a,'war-priest'))add('war-priest','War Priest · '+w.name,'enemy',
        bonus||!r['war-priest']&&'No War Priest uses left.'||!a.attackAction&&'Use Attack first.'||
        ammo,primaryAttack);
      if(has(a,'flexible-casting')){
        const points=r['sorcery-points'];
        // Slots created above the sheet cap need a separate long-rest timer.
        for(const n of [1,2])if(a.profile.maxSlots[n-1]){
          add('convert-slot-'+n,'Convert level '+n+' slot','instant',bonus||!a.slots[n-1]&&'No slot left.'||
            points+n>limit(a,'sorcery-points')&&'Would exceed the sorcery point limit.');
          add('create-slot-'+n,'Restore level '+n+' slot','instant',bonus||
            a.slots[n-1]>=a.profile.maxSlots[n-1]&&'No expended slot.'||points<n+1&&'Not enough sorcery points.');
        }
      }
    }
    function range(a,id){
      if(fey(id))return 10;
      if(id==='lunging-attack')return primary(a).reach+5;
      if(technique(id))return 30;
      if(id==='bardic-inspiration')return 60;
      if(id==='preserve-life')return 30;
      if(id==='vow-of-enmity')return 10;
    }
    const missing=t=>Math.max(0,Math.floor(t.maxHp/2)-t.hp);
    function affectedByLight(b,a){
      return b.order.filter(id=>{
        const t=b.units[id];
        return t&&enemy(t)&&t.hp&&M.distance(a,t)<=30&&M.sight(b,a,t).clear;
      });
    }
    function target(b,a,id,t,p){
      if(fey(id)){
        if(t.cls==='armor')return 'Animated armor is immune.';
        p.cube=cube(b,a,t);
        if(!p.cube)return 'Choose a clear 10-ft cube away from companions.';
      }
      if(id.startsWith('water-whip')&&!M.sight(b,a,t).visible)return 'Choose an enemy you can see.';
      if((amount(id)||id==='preserve-life')&&t.chilled)return 'Chill Touch prevents healing.';
      if(id==='vow-of-enmity'&&!M.sight(b,a,t).visible)return 'Choose an enemy you can see.';
      if(id==='bardic-inspiration'){
        if(a===t)return 'Choose another adventurer.';
        if(!t.hp||M.cell(b,t)?.silence)return 'Choose a companion who can hear you.';
        if(t.inspiration)return 'Already inspired.';
      }
      if(amount(id)&&amount(id)>t.maxHp-t.hp)return 'Choose a smaller healing amount or another adventurer.';
      if(id==='preserve-life'){
        if(!missing(t))return 'Choose someone below half health.';
        p.healing=[];
        let pool=5*a.profile.level;
        for(const u of [t,...party(b).filter(other=>other!==t)]){
          if(u.dead||u.chilled||M.distance(a,u)>30||!M.sight(b,a,u).clear)continue;
          const n=Math.min(pool,missing(u));
          if(n){p.healing.push({id:u.id,n});pool-=n}
        }
      }
    }
    function describe(b,a,id,p){
      if(fey(id)){
        p.affected=p.cube;delete p.cube;
        p.text+=' · 10-ft cube · WIS save · Until the end of your next turn';
      }
      if(id==='rage')p.text+=' · +2 Strength melee damage · Half physical damage'+(a.focus?' · Ends concentration':'');
      if(id==='reckless-attack')p.text+=' · Enemies have advantage against you until your next turn';
      if(id==='sacred-weapon')p.text+=' · Magical attacks +'+Math.max(1,a.profile.mods.cha)+' for one minute';
      if(own(maneuvers,id))p.text+=id==='precision-attack'?' · +1d8 to hit':' · +1d8 damage on hit';
      if(id==='radiance-of-the-dawn'){
        p.affected=affectedByLight(b,a);
        p.text+=' · Enemies within 30 ft · 2d10 + '+a.profile.level+' radiant · CON for half';
      }
      if(technique(id))p.text+=' · '+(id.endsWith('-3')?4:3)+'d10 · Knock prone on a failed save';
      if(p.healing)p.text+=' · '+p.healing.map(({id,n})=>(id===a.id?'You':'Companion')+' +'+n+' HP').join(' · ');
      if(id==='bardic-inspiration')p.text+=' · 1d6 for a weapon attack within 10 minutes';
      if(id==='vow-of-enmity')p.text+=' · Advantage against this enemy for up to one minute';
    }
    function unarmed(b,a,t,id){
      let w=attackRow(a,'unarmed');
      if(!monkKit(a,primary(a))){
        const str=a.profile.mods.str;
        w={...w,bonus:str+a.profile.proficiency,ability:'str',die:0,dice:0,damage:1+str};
      }
      if(!strike(b,a,t,false,false,w,false,false,true)||!t.hp)return;
      if(id==='flurry-disrupt'){
        t.disruptedBy=a.id;t.disruptionRound=b.round+1;
        log(b,t.name+' cannot react until the end of '+a.name+'’s next turn.');
      }else if(id==='flurry-topple'){
        const dc=8+a.profile.proficiency+a.profile.mods.wis;
        const total=testRoll(b,t,'open-hand',t.profile.dexSave,false,false).total+blessing(b,t);
        if(total<dc)t.prone=true;
        log(b,t.name+' · DEX '+total+' vs '+dc+(total<dc?' · Prone':''));
      }
    }
    function perform(b,a,x,p){
      const id=x.action,t=b.units[x.target];
      if(['tides-hold','tides-attack','tides-save'].includes(id)){
        check(has(a,'tides-of-chaos')&&a.resources['tides-of-chaos']===1);
        if(id==='tides-hold')delete a.tidesPlan;
        else a.tidesPlan=id==='tides-attack'?'attack':'save';
        log(b,a.name+' · '+p.text);
        return true;
      }
      if(a.afterAttack)delete a.afterAttack;
      if(a.profile.creator!==2||!cost(id))return false;
      spend(a,id);
      log(b,a.name+' · '+id.replaceAll('-',' '));
      const n=amount(id);
      if(n){a.resources['lay-on-hands']-=n;heal(b,t,n);return true}
      if(fey(id)){
        a.resources['fey-presence']--;
        for(const target of p.affected){
          const u=b.units[target];
          if(u.cls==='armor'||saved(b,u,id,'wis',a.profile.dc))continue;
          u.fey={caster:a.id,id,until:b.round+1};
          log(b,u.name+(id==='fey-charm'?' is charmed.':' is frightened.'));
        }
        return true;
      }
      if(own(maneuvers,id)){
        a.maneuver=id;
        if(prepaid(id))a.resources['combat-superiority']--;
        useLoadout(b,a,t,{id});
        return true;
      }
      // PHB pp. 80–81, 2014 errata. Both use an action. Offer the prone
      // outcome with no displacement, for 2 ki or the additional damage die.
      // https://rpg.stackexchange.com/questions/188938/
      const discipline=technique(id);
      if(discipline){
        const points=id.endsWith('-3')?3:2,dex=discipline==='water-whip';
        a.resources.ki-=points;
        const dc=8+a.profile.proficiency+a.profile.mods.wis;
        const pass=saved(b,t,id,dex?'dex':'str',dc,dex?M.sight(b,a,t).cover:0);
        const damage=dice(b,a,discipline,points+1,10);
        hurt(b,t,pass?Math.floor(damage/2):damage);
        if(t.hp&&!pass)t.prone=true;
        return true;
      }
      if(stanceAction(a,id,b.round,{release:()=>breakFocus(b,a),log:line=>log(b,line),
        attack:()=>useLoadout(b,a,t,{id}),dash:()=>{a.move+=speed(a)},disengage:()=>{a.disengaged=true}}))return true;
      switch(id){
        case 'breath-weapon':breathe(b,a,p);break;
        case 'tides-of-chaos':
          delete a.tidesPlan;
          a.resources[id]--;a.tides=true;useLoadout(b,a,t,{id});delete a.tides;break;
        case 'martial-arts':unarmed(b,a,t,id);break;
        case 'flurry-of-blows':case 'flurry-topple':case 'flurry-disrupt':
          for(const target of p.affected)if(b.units[target].hp)unarmed(b,a,b.units[target],id);
          break;
        case 'patient-defense':a.dodge=true;break;
        case 'bardic-inspiration':
          a.resources[id]--;t.inspiration={caster:a.id,left:100};break;
        case 'preserve-life':
          a.resources['channel-divinity']--;
          for(const v of p.healing)heal(b,b.units[v.id],v.n);
          break;
        case 'vow-of-enmity':
          a.resources['channel-divinity']--;a.vow={target:t.id,until:b.round+10};break;
        case 'sacred-weapon':
          a.resources['channel-divinity']--;a.sacred={weapon:primary(a).id,until:b.round+10};break;
        case 'radiance-of-the-dawn':{
          a.resources['channel-divinity']--;
          const damage=dice(b,a,id,2,10)+a.profile.level;
          for(const target of p.affected){
            const foe=b.units[target];
            const pass=saved(b,foe,id,'con',a.profile.dc);
            hurt(b,foe,pass?Math.floor(damage/2):damage);
          }
          break;
        }
        case 'war-priest':a.resources[id]--;strike(b,a,t,false,false,primary(a),false,false,true);break;
        case 'convert-slot-1':case 'convert-slot-2':{
          const level=Number(id.at(-1));
          a.slots[level-1]--;a.resources['sorcery-points']+=level;
          break;
        }
        case 'create-slot-1':case 'create-slot-2':{
          const level=Number(id.at(-1));
          a.slots[level-1]++;a.resources['sorcery-points']-=level+1;
          break;
        }
        default:throw Error('Unsupported class action.');
      }
      return true;
    }
    // The owner chooses after the d20 but before the outcome is announced.
    // Only an ordinary active Attack can pause here. A reaction or a chain
    // of bonus strikes already has its own continuation.
    const guided=a=>has(a,'guided-strike')&&a.resources['channel-divinity']>0;
    const smites=(a,w)=>has(a,'divine-smite')&&w.kind==='melee'&&w.id!=='unarmed'&&a.slots[0]>0;
    const eligible=(a,w)=>!!a.inspiration||guided(a)||smites(a,w);
    function choose(b,a,t,w,hit,sneak,reroll,after='',command=b.sequence){
      const hold=(kind,text)=>{
        b.pending={kind,actorId:a.id,target:t.id,weapon:w.id,command,hit,sneak,reroll,text};
        return false;
      };
      if(hit.nat>1&&hit.nat<a.profile.crit){
        const score='Attack roll '+hit.total+' · ';
        if(!after&&a.inspiration)return hold('inspiration',score+'Use Bardic Inspiration for +1d6?');
        if(after!=='guided-strike'&&guided(a))return hold('guided-strike',score+'Use Channel Divinity for +10?');
      }
      hit=finishAttack(b,a,t,hit);
      if(hit.success&&smites(a,w))
        return hold('divine-smite','Hit · Spend a level 1 slot for '+(hit.crit?4:2)+'d8 radiant damage?');
      return finishStrike(b,a,t,hit,w,sneak,reroll);
    }
    function validateChoice(b,sequence=b.sequence){
      const p=b.pending,a=b.units[b.active],t=b.units[p.target],w=attackRow(a,p.weapon),h=p.hit;
      check(!b.continuation&&!b.aim&&a.hp&&a.profile.creator===2&&!a.action&&a.id===p.actorId&&
        t?.hp&&enemy(t)&&w&&within(p.command,sequence)&&sequence-p.command<=1&&
        typeof p.reroll==='boolean'&&(!p.reroll||a.profile.style==='great-weapon-fighting'&&w.twoHanded)&&
        (p.sneak===0||a.cls==='rogue'&&!a.sneakUsed&&p.sneak===(a.profile.sneakDice??Math.ceil(a.profile.level/2))));
      const dice=b.rolls.filter(r=>r.command===p.command&&r.actorId===a.id);
      const d20=dice.filter(r=>r.kind==='attack'&&r.sides===20).map(r=>r.value);
      const lucky=dice.filter(r=>r.kind==='lucky'&&r.sides===20);
      if(has(a,'lucky')&&d20.includes(1)){
        check(lucky.length===1);
        d20[d20.indexOf(1)]=lucky[0].value;
      }else check(!lucky.length);
      const precision=dice.find(r=>r.kind==='precision-attack'&&r.sides===8)?.value||0;
      check((p.kind==='inspiration'&&a.maneuver==='precision-attack')===!!precision);
      const bless=dice.find(r=>r.kind==='bless'&&r.sides===4)?.value||0;
      const inspiration=b.rolls.find(r=>r.command===p.command+1&&r.actorId===a.id&&
        r.kind==='inspiration'&&r.sides===6)?.value||0;
      check(d20.length>=1&&d20.length<=2&&d20.includes(h.nat)&&
        h.total===h.nat+w.bonus+bless+inspiration+precision+sacred(a,w));
      if(p.kind==='divine-smite')check(smites(a,w)&&h.success&&h.crit===(h.nat>=a.profile.crit)&&
        h.defense===ac(t)+M.sight(b,a,t).cover&&(h.crit||h.nat!==1&&h.total>=h.defense));
      else check(h.nat>1&&h.nat<a.profile.crit&&
        (p.kind==='inspiration'?a.inspiration&&sequence===p.command:p.kind==='guided-strike'&&guided(a)));
      return {a,t,w};
    }
    function resolve(b,yes){
      check(typeof yes==='boolean');
      const {a,t,w}=validateChoice(b,b.sequence-1);
      const {kind,hit,sneak,reroll,command}=b.pending;
      b.pending=null;
      if(kind==='divine-smite'){
        let extra=0;
        if(yes){
          a.slots[0]--;
          for(let n=hit.crit?4:2;n;n--)extra+=roll(b,a,kind,8);
          log(b,a.name+' · Divine Smite +'+extra+' radiant');
        }
        finishStrike(b,a,t,hit,w,sneak,reroll,false,false,extra);
        return;
      }
      if(yes){
        if(kind==='inspiration'){
          delete a.inspiration;
          const n=roll(b,a,kind,6);hit.total+=n;
          log(b,a.name+' · Bardic Inspiration +'+n);
        }else{
          a.resources['channel-divinity']--;hit.total+=10;
          log(b,a.name+' · Guided Strike +10');
        }
      }
      choose(b,a,t,w,hit,sneak,reroll,kind,command);
    }
    return {init,resume,begin,end,round,validate,damage,attacked,advantage,actions,range,target,describe,perform,
      choose,eligible,resolve,validateChoice,attempt,assassinate,slayer,hunterDamage,
      attackBonus,sacred,maneuverDamage,checkMarks,offerFlare,offerWrath,clericChoice,reaction,validateReaction,
      raging,eagle,resists,resist,rageBonus,attackChoice,charmed,afraid,feyPlan,previewBreath};
  }
  return Object.freeze({cost,create,stance});
})();
