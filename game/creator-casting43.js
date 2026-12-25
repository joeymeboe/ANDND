// Edition 2, levels 1–3. PHB (2014) ch. 9–11. A target, a square, an
// immediate action or an explicit reaction. Source material for the rules:
// https://www.dndbeyond.com/sources/dnd/basic-rules-2014/spells
// https://www.dndbeyond.com/sources/dnd/basic-rules-2014/spellcasting
// https://www.dndbeyond.com/monsters/16786-animated-armor
// https://www.dndbeyond.com/monsters/16841-dire-wolf
const CreatorCasting43=(()=>{
  'use strict';
  // Each row gives the level-appropriate starting roll, its damage type,
  // and either an attack roll or the defending ability. Damage dice alone
  // scale with the slot. A shared damage roll applies to simultaneous hits.
  const damage={
    'mind-sliver':[1,6,'psychic','int'],
    'lightning-lure':[1,8,'lightning','str'],'chaos-bolt':[2,8,null,'ranged'],
    'aganazzars-scorcher':[3,8,'fire','dex'],'snillocs-snowball-swarm':[3,6,'cold','dex'],
    'ice-knife':[1,10,'piercing','ranged'],
    gust:[0,0,null,'str'],infestation:[1,6,'poison','con'],
    'primal-savagery':[1,10,'acid','melee'],frostbite:[1,6,'cold','con'],
    thunderclap:[1,6,'thunder','con'],'sword-burst':[1,6,'force','dex'],'word-of-radiance':[1,6,'radiant','con'],
    'toll-the-dead':[1,8,'necrotic','wis'],
    'acid-splash':[1,6,'acid','dex'],
    'chill-touch':[1,8,'necrotic','ranged'],
    'eldritch-blast':[1,10,'force','ranged'],
    'poison-spray':[1,12,'poison','con'],
    'produce-flame':[1,8,'fire','ranged'],
    'sacred-flame':[1,8,'radiant','dex'],
    'shocking-grasp':[1,8,'lightning','melee'],
    'thorn-whip':[1,6,'piercing','melee'],
    'vicious-mockery':[1,4,'psychic','wis'],
    'guiding-bolt':[4,6,'radiant','ranged'],
    'chromatic-orb':[3,8,null,'ranged'],
    'dissonant-whispers':[3,6,'psychic','wis'],
    'hellish-rebuke':[2,10,'fire','dex'],
    bane:[0,0,'curse','cha'],
    'faerie-fire':[0,0,'outline','dex'],
    'witch-bolt':[1,12,'lightning','ranged'],
    'inflict-wounds':[3,10,'necrotic','melee'],
    'ray-of-sickness':[2,8,'poison','ranged'],
    'melfs-acid-arrow':[4,4,'acid','ranged'],
    'arms-of-hadar':[2,6,'necrotic','str'],
    'frost-fingers':[2,8,'cold','con'],
    'burning-hands':[3,6,'fire','dex'],
    thunderwave:[2,8,'thunder','con'],
    shatter:[3,8,'thunder','con']
  };
  const marks={sliver:'mind-sliver',guided:'guiding-bolt',mocked:'vicious-mockery',frostbitten:'frostbite',chilled:'chill-touch',poisoned:'ray-of-sickness',
    warded:'blade-ward',acidArrow:'melfs-acid-arrow'};
  const types={sliver:'Mind Sliver · −1d4 next save',guided:'Guiding Bolt',mocked:'Vicious Mockery',frostbitten:'Frostbite',chilled:'Chill Touch',poisoned:'Poisoned',
    warded:'Blade Ward',acidArrow:'Acid Arrow',divineFavor:'Divine Favor',barkskin:'Barkskin',heroic:'Heroism',blurred:'Blur',
    baned:'Bane',outlined:'Faerie Fire',arced:'Witch Bolt',hexed:'Hex',quarry:'Hunter’s Mark',studied:'True Strike'};
  const feature=(u,id)=>u.profile.features?.includes(id);
  const knows=(u,id)=>u.profile.prepared?.includes(id);
  const innate=(u,id)=>u.profile.creator===2&&!knows(u,id)&&u.profile.innateCasting&&u.profile.innate.includes(id);
  const invocation=(u,id)=>u.profile.creator===2&&
    (id==='mage-armor'&&feature(u,'armor-of-shadows')||id==='false-life'&&feature(u,'fiendish-vigor'));
  const attackMod=(u,id)=>innate(u,id)?u.profile.mods[u.profile.innateCasting]+u.profile.proficiency:u.profile.spellAttack;
  const melee=id=>damage[id]?.[3]==='melee';
  const noCover=id=>isMark(id)||id==='true-strike'||id==='sacred-flame'||['wis','con','cha','int'].includes(damage[id]?.[3]);
  // These targets belong to the encounter. Two characters can concentrate
  // on the same creature, but the creature receives a given effect only once.
  const hostileEffects={bane:'baned','faerie-fire':'outlined','witch-bolt':'arced',hex:'hexed','hunters-mark':'quarry',
    'true-strike':'studied'};
  // The next turn includes the caster's first attack against this target.
  // https://rpg.stackexchange.com/questions/76257/
  const studied=(b,a,t)=>a.focus==='true-strike'&&a.focusTarget===t.id&&b.active===a.id&&b.round===a.expires;
  const isMark=id=>id==='hex'||id==='hunters-mark';
  const ability=stat=>['str','dex','con','int','wis','cha'].includes(stat);
  const offensive=id=>Object.hasOwn(hostileEffects,id);
  function markFocus(a,id,targets,expires,stat){
    if(!targets.length)return;
    a.focus=id;a.focusTarget=targets[0].id;a.expires=expires;
    a.focusGroup=targets.map(t=>t.id);
    if(id==='hex')a.hexAbility=stat??'str';
    for(const t of targets)t[hostileEffects[id]]=true;
  }
  function clearFocus(b,a,id){
    for(const tid of a.focusGroup)if(!Object.values(b.units).some(c=>c!==a&&c.focus===id&&c.focusGroup.includes(tid)))
      delete b.units[tid][hostileEffects[id]];
    delete a.focusGroup;
    delete a.hexAbility;
    delete a.markLost;
  }
  const linked=(M,b,a,t)=>t?.hp&&M.distance(a,t)<=30&&M.sight(b,a,t).clear;
  function checkLinks(M,b,stop){
    for(const a of Object.values(b.units)){
      if(a.focus==='witch-bolt'&&!linked(M,b,a,b.units[a.focusTarget]))stop(b,a);
      if(isMark(a.focus)&&!b.units[a.focusTarget].hp)a.markLost??=turn(b);
    }
  }
  function validFocus(M,b,a,enemy){
    if(a.focus==='hex'?!ability(a.hexAbility):Object.hasOwn(a,'hexAbility'))return false;
    if(isMark(a.focus)&&!b.units[a.focusTarget]?.hp){
      if(!Number.isSafeInteger(a.markLost)||a.markLost>turn(b)||a.markLost<b.order.length)return false;
    }else if(Object.hasOwn(a,'markLost'))return false;
    if(!offensive(a.focus))return !Object.hasOwn(a,'focusGroup');
    const group=a.focusGroup;
    return Array.isArray(group)&&group.length&&group[0]===a.focusTarget&&new Set(group).size===group.length&&
      !Object.hasOwn(a,'focusSeconds')&&!Object.hasOwn(a,'focusSecond')&&
      group.every(k=>typeof k==='string'&&b.order.includes(k)&&b.units[k]?.[hostileEffects[a.focus]]===true&&
        (a.focus==='faerie-fire'||enemy(b.units[k])))&&
      (!(isMark(a.focus)||a.focus==='true-strike')||group.length===1)&&
      (a.focus!=='bane'||group.length<=4)&&
      (a.focus!=='witch-bolt'||group.length===1&&linked(M,b,a,b.units[a.focusTarget]));
  }
  // A dropped target permits a bonus action transfer on a later turn.
  // https://rpg.stackexchange.com/questions/84132/
  const canTransfer=(b,a)=>isMark(a.focus)&&a.markLost<turn(b);
  function transfer(b,a,t,log){
    const {focus,expires,hexAbility}=a;
    clearFocus(b,a,focus);
    markFocus(a,focus,[t],expires,hexAbility);
    a.bonus=false;
    log(b,a.name+' transfers '+types[hostileEffects[focus]]+' to '+t.name+'.');
  }
  // The extra damage comes from the spell. Apply it separately from a
  // mundane weapon's resistance. https://rpg.stackexchange.com/questions/70350/
  const markDice=(b,a,t,crit,dice,weapon=false)=>a.focusTarget===t.id&&
    (a.focus==='hex'||weapon&&a.focus==='hunters-mark')?dice(b,a,a.focus,crit?2:1,6):0;
  const hinder=(b,t,stat)=>Object.values(b.units).some(a=>a.focus==='hex'&&a.focusTarget===t.id&&a.hexAbility===stat);
  function sustain(b,a,dice,hurt,log){
    const t=b.units[a.focusTarget];
    a.action=false;
    log(b,a.name+' sustains Witch Bolt.');
    hurt(b,t,dice(b,a,'witch-bolt',1,12),false,a);
  }
  const round=b=>b.round*b.order.length;
  const time=(b,id)=>round(b)+b.order.indexOf(id);
  const turn=b=>time(b,b.active);
  // Non-concentration effects use the board's existing six-second clock.
  // A package can retain only a single pool of temporary hit points.
  const lengths={'armor-of-agathys':600,'false-life':600,'mage-armor':4800,longstrider:600,shillelagh:10,sanctuary:10,jump:10,darkvision:4800};
  const blessingId='dark-ones-blessing';
  const psi=typeof MysticBuilder==='undefined'?null:MysticBuilder;
  const ward=id=>!!psi?.titles&&Object.hasOwn(psi.titles,id);
  const titles={'armor-of-agathys':'Armor of Agathys','false-life':'False Life','mage-armor':'Mage Armor',
    longstrider:'Longstrider',shillelagh:'Shillelagh',sanctuary:'Sanctuary',jump:'Jump',darkvision:'Darkvision',[blessingId]:'Dark One’s Blessing',...psi?.titles};
  const has=(u,id)=>u.buffs?.find(row=>row.spell===id);
  const pool=u=>u.buffs?.find(row=>row.hp);
  const held=u=>u.readyWeapon??u.profile.primary?.id;
  const wooden=u=>['club','quarterstaff'].includes(held(u));
  function enchanted(u,w){
    if(!w||has(u,'shillelagh')?.weapon!==w.id)return w;
    const ability=innate(u,'shillelagh')?u.profile.innateCasting:u.profile.casting;
    const bonus=Math.max(0,u.profile.mods[ability]-u.profile.mods[w.ability]);
    return {...w,die:8,bonus:w.bonus+bonus,damage:w.damage+bonus,ability:bonus?ability:w.ability,enchanted:true};
  }
  function released(u){
    const row=has(u,'shillelagh');
    if(row&&row.weapon!==held(u))put(u,u.buffs.filter(f=>f!==row));
  }
  function put(u,rows){
    if(rows.length)u.buffs=rows;
    else delete u.buffs;
    if(!has(u,'sanctuary'))delete u.sanctuaryDC;
  }
  // The recipient can travel without the caster. Only the board caches
  // the DC. Recompute it from the trusted caster sheet on every entry.
  function sanctuaryDC(actors,row){
    const a=typeof row.caster==='string'&&Object.hasOwn(actors,row.caster)&&actors[row.caster];
    if(a?.creator!==2||!a.prepared?.includes('sanctuary'))throw Error('Invalid Sanctuary caster.');
    return Characters.profile(a).dc;
  }
  // 2014 PHB p. 273 and 2021 PHB errata, p. 5. Retaliatory damage
  // also ends the effect. https://rpg.stackexchange.com/questions/176343/
  function endSanctuary(b,u,log){
    if(!has(u,'sanctuary'))return;
    put(u,u.buffs.filter(f=>f.spell!=='sanctuary'));
    log(b,u.name+' · Sanctuary ends.');
  }
  function attach(u,row){
    if(row.hp)delete u.heroBuffer;
    put(u,[...(u.buffs||[]).filter(old=>old.spell!==row.spell&&(!row.hp||!old.hp)),row]);
  }
  const blessingMax=u=>Math.max(1,u.profile.level+u.profile.mods.cha);
  function darkBlessing(u,hp){
    if(!feature(u,blessingId)||!Number.isInteger(hp)||hp!==blessingMax(u)||
       hp<=(u.heroBuffer?.hp??pool(u)?.hp??0))return false;
    attach(u,{spell:blessingId,caster:u.id,target:u.id,hp});
    return true;
  }
  function validateBuffs(u,actors){
    if(!Object.hasOwn(u,'buffs'))return !Object.hasOwn(u,'sanctuaryDC');
    if(!Array.isArray(u.buffs)||!u.buffs.length||u.buffs.length>7||u.profile.creator!==2)return false;
    let temps=Number(!!u.heroBuffer);
    const seen=new Set();
    for(const row of u.buffs){
      if(ward(row?.spell)){
        if(++temps>1||!psi.validWard(Characters,row,u,actors))return false;
        continue;
      }
      if(row?.spell===blessingId){
        if(++temps>1||row.target!==u.id||row.caster!==u.id||!feature(u,blessingId)||
           !Number.isInteger(row.hp)||row.hp<1||row.hp>blessingMax(u)||Object.keys(row).length!==4)return false;
        continue;
      }
      if(!row||!Object.hasOwn(lengths,row.spell)||seen.has(row.spell)||row.target!==u.id||
         !Object.hasOwn(actors,row.caster)||actors[row.caster].creator!==2||
         !Number.isInteger(row.left)||row.left<1||row.left>lengths[row.spell])return false;
      seen.add(row.spell);
      const keys=['caster','target','spell','left'];
      if(Object.hasOwn(row,'seconds')){
        if(!Number.isInteger(row.seconds)||row.seconds<1||row.seconds>5)return false;
        keys.push('seconds');
      }
      if(row.spell==='mage-armor'&&u.profile.kit!=='unarmored')return false;
      if(row.spell==='jump'&&!actors[row.caster].prepared?.includes('jump'))return false;
      if(row.spell==='darkvision'&&!actors[row.caster].prepared?.includes('darkvision'))return false;
      if(row.spell==='sanctuary'&&u.sanctuaryDC!==sanctuaryDC(actors,row))return false;
      if(row.spell==='shillelagh'){
        if(row.caster!==u.id||row.weapon!==held(u)||!wooden(u)||(!knows(u,row.spell)&&!innate(u,row.spell)))return false;
        keys.push('weapon');
      }
      if(row.spell==='armor-of-agathys'||row.spell==='false-life'){
        if(++temps>1||row.caster!==u.id||![1,2].includes(row.slot)||!Number.isInteger(row.hp)||
           row.hp<1||row.hp>row.slot*5+(row.spell==='false-life'?3:0))return false;
        keys.push('hp','slot');
      }
      if(Object.keys(row).length!==keys.length||!keys.every(key=>Object.hasOwn(row,key)))return false;
    }
    return seen.has('sanctuary')===Object.hasOwn(u,'sanctuaryDC');
  }
  function resume(b,s){
    if(!s.buffs)return;
    for(const id of s.members){
      const u=b.units[id],rows=s.buffs.filter(f=>f.target===id);
      put(u,rows.map(f=>({...f})));
      released(u);
      const ward=has(u,'sanctuary');
      if(ward)u.sanctuaryDC=sanctuaryDC(s.actors,ward);
      if(!validateBuffs(u,s.actors))throw Error('Invalid spell duration or target.');
    }
    if(s.buffs.some(f=>!Object.hasOwn(s.actors,f.target)))throw Error('Unknown spell recipient.');
  }
  function tick(b){
    for(const u of Object.values(b.units))if(u.buffs)put(u,u.buffs.filter(f=>f.spell===blessingId||ward(f.spell)||--f.left>0));
  }
  function buffs(b){
    if(!b.result||b.result==='defeat')return [];
    const spent=1+b.recoveryHours*600;
    const out=[];
    for(const id of ['hero','ally']){
      const u=b.units[id];
      if(!u||u.dead)continue;
      for(const f of u.buffs||[]){
        if(f.spell==='shillelagh'&&held(u)!==f.weapon)continue;
        if(f.spell===blessingId||ward(f.spell))out.push({...f});
        else if(f.left>spent)out.push({...f,left:f.left-spent});
      }
    }
    return out;
  }
  function grantBuff(b,a,id,slot,targets,dice,speed){
    const common={spell:id,caster:a.id,left:lengths[id]};
    if(id==='shillelagh'){attach(a,{...common,target:a.id,weapon:held(a)});return}
    if(id==='armor-of-agathys'||id==='false-life'){
      const level=slot||1;
      const hp=id==='armor-of-agathys'?level*5:dice(b,a,id,1,4)+4+5*(level-1);
      attach(a,{...common,target:a.id,slot:level,hp});
      return;
    }
    const old=speed(a);
    for(const u of targets){
      attach(u,{...common,target:u.id});
      if(id==='sanctuary')u.sanctuaryDC=a.profile.dc;
    }
    a.move+=speed(a)-old;
  }
  // End-of-turn effects expire just before the next eligible turn begins.
  // An opportunity attack between two normal turns can consume one first.
  function limit(b,key,source,target){
    const id=key==='mocked'||key==='frostbitten'||key==='acidArrow'?target:source;
    const start=time(b,id);
    return start+(start<=turn(b)?b.order.length:0)+(key==='chilled'?0:1);
  }
  function mark(b,t,key,a){t[key]={caster:a.id,until:limit(b,key,a.id,t.id)}}
  function begin(b){
    const now=turn(b);
    for(const u of Object.values(b.units))for(const k in marks)
      if(u[k]?.until<=now)delete u[k];
  }
  function end(b,u,dice,hurt){
    if(!u.acidArrow)return;
    const caster=b.units[u.acidArrow.caster];
    delete u.acidArrow;
    // Delayed damage is a separate event, not another critical hit.
    // https://rpg.stackexchange.com/questions/110569/
    if(!u.dead)hurt(b,u,dice(b,caster,'acid-arrow-delayed',2,4),false,caster);
  }
  const heroism=(a,u)=>a.focus==='heroism'&&(a.focusTarget===u.id||a.focusSecond===u.id);
  const heroismMod=a=>a.focusCard?.spell==='heroism'?
    a.focusCard.attack-2-Math.floor((a.focusCard.level-1)/4):a.profile.mods[a.profile.casting];
  function grant(b,u){
    // The active Immortal refreshes only its own pool on a living turn.
    // Leave competing sources to their original grant and choice rules.
    const spell='psionic-resilience',p=u.profile;
    if(ward(spell)&&p?.creator===2&&[3,4,5].includes(p.level)&&p.mystic?.order==='immortal'&&
       p.mystic.features.includes(spell)&&u.hp>0&&!u.dead&&!u.heroic&&!u.heroBuffer){
      const prior=pool(u),hp=p.mods.int;
      if(prior?.spell===spell&&prior.hp<hp)prior.hp=hp;
      else if(hp>0&&!prior&&(u.buffs?.length??0)<7)attach(u,{spell,caster:u.id,target:u.id,hp});
    }
    if(!u.heroic||!u.hp)return;
    for(const id of b.order){
      const a=b.units[id];
      if(!heroism(a,u))continue;
      const hp=heroismMod(a);
      // Identical effects never stack. Keep the strongest active grant.
      if(hp>(u.heroBuffer?.hp??pool(u)?.hp??0)){
        if(pool(u))put(u,u.buffs.filter(row=>!row.hp));
        u.heroBuffer={caster:id,hp};
      }
    }
  }
  function absorb(t,n){
    const buffer=t.heroBuffer??pool(t);
    if(!buffer)return 0;
    const amount=Math.min(buffer.hp,n);
    buffer.hp-=amount;
    if(!buffer.hp){
      if(buffer===t.heroBuffer)delete t.heroBuffer;
      else put(t,t.buffs.filter(row=>row!==buffer));
    }
    return amount;
  }
  function valid(b,t,s){
    for(const [id,key] of Object.entries(hostileEffects))if(Object.hasOwn(t,key)&&
      (t[key]!==true||!Object.values(b.units).some(a=>a.focus===id&&a.focusGroup?.includes(t.id))))return false;
    if(!validateBuffs(t,s.actors))return false;
    if(Object.hasOwn(t,'heroBuffer')){
      const buf=t.heroBuffer,a=b.units[buf?.caster];
      if(!a||!heroism(a,t)||!t.heroic||!Number.isInteger(buf.hp)||buf.hp<=0||
         buf.hp>heroismMod(a)||Object.keys(buf).length!==2)return false;
    }
    for(const [key,id] of Object.entries(marks))if(Object.hasOwn(t,key)){
      const tag=t[key],a=b.units[tag?.caster];
      if(!a||a.profile.creator!==2||!knows(a,id)&&!innate(a,id)&&!a.cardReceipts?.[id]||
         (key==='warded'?a!==t:!['wolf','armor'].includes(t.cls))||!Number.isInteger(tag.until)||tag.until<=turn(b)||
         tag.until>turn(b)+b.order.length+1||Object.keys(tag).length!==2||
         (tag.until-limit(b,key,a.id,t.id))%b.order.length!==0)return false;
    }
    return true;
  }
  const status=u=>Object.keys(types).filter(k=>u[k]).map(k=>types[k])
    .concat(u.heroBuffer?[u.heroBuffer.hp+' temp HP']:[],
      (u.buffs||[]).map(f=>titles[f.spell]+(f.hp?' · '+f.hp+' temp HP':'')));
  // PHB (2014) p. 282. Declining the pull is always a valid attack.
  // https://rpg.stackexchange.com/questions/70314/
  // Each square must bring the target closer. Prefer the direct line, then
  // a legal diagonal. Respect the board's blocked corners and occupied cells.
  // https://rpg.stackexchange.com/questions/201471/
  function pullPlan(M,b,a,t,feet){
    const size=t.profile.size??(t.cls==='wolf'?'Large':t.cls==='armor'?'Medium':null);
    if(![5,10].includes(feet)||!M.neighbors||!['Tiny','Small','Medium','Large'].includes(size)||
      M.distance(a,t)<=feet||t.stationary)return null;
    const deviation=p=>Math.abs((a.q-t.q)*(p.r-t.r)-(a.r-t.r)*(p.q-t.q));
    function closer(from,left){
      const range=M.distance(a,from)-5;
      const choices=M.neighbors(from).filter(p=>M.distance(a,p)===range&&!M.occupied(b,p)&&
        M.sight(b,a,p).clear&&(!M.height||M.height(p)<=M.height(from)));
      choices.sort((l,r)=>deviation(l)-deviation(r)||l.r-r.r||l.q-r.q);
      for(const p of choices){
        const fall=M.height?M.height(from)-M.height(p):0;
        if(left===5)return {q:p.q,r:p.r,fall};
        if(fall>=10)continue;
        const next=closer(p,left-5);
        if(next)return {...next,via:p};
      }
      return null;
    }
    return closer(t,feet);
  }
  // The 2014 orb attacks one visible creature. A priced diamond is
  // required and stays in its owner's inventory. No extra targets.
  // https://media.wizards.com/2014/downloads/dnd/HoardDragonQueen_Supplement1_PF.pdf#page=24
  const element=value=>['acid','cold','fire','lightning','poison','thunder'].includes(value);
  function orbBlock(M,b,a,t,chosen){
    if(a.profile.orbDiamond!==true)return 'Carry a diamond worth at least 50 gp.';
    if(!element(chosen))return 'Choose a damage type for Chromatic Orb.';
    if(chosen==='poison'&&t.cls==='armor')return 'This construct is immune to poison. Choose another type.';
    if(chosen==='thunder'&&M.cell(b,t)?.silence)return 'Silence prevents thunder damage. Choose another type.';
    return '';
  }
  // TCE p.107, same straight lane as spell-levels/0/lightning-lure.
  // No rounding a corner or following a path more than one square wide.
  function lure(M,b,a,t,feet){
    if(!M.neighbors||!M.measurement||M.tileName!=='square'||t.cls!=='armor'||t.fly||t.stationary||
      ![0,5,10].includes(feet)||M.height(a)!==M.height(t))return null;
    const n=M.distance(a,t)/5;
    if(!Number.isInteger(n)||n<1||n>3||n<=feet/5)return null;
    const dx=(a.q-t.q)/n,dy=(a.r-t.r)/n;
    if(!Number.isInteger(dx)||!Number.isInteger(dy))return null;
    let p=t,via;
    for(let i=0;i<feet/5;i++){
      const next=M.neighbors(p).find(c=>c.q===p.q+dx&&c.r===p.r+dy);
      if(!next||M.occupied(b,next)||M.height(next)!==M.height(t)||!M.sight(b,a,next).clear)return null;
      if(i===1)via=p;
      p=next;
    }
    return via?{...p,via}:p;
  }
  const chaosTypes=['acid','cold','fire','force','lightning','poison','psychic','thunder'];
  function target(M,b,a,t,id,line,pull,chosen){
    if(id==='gust'||id==='infestation'){
      // Restrict to measured, level squares. Neither effect can open a
      // passage, choose a new room or take a speculative step in a preview.
      if(M.tileName!=='square'||!M.measurement||!M.cells.every(p=>p.block||M.height(p)===M.height(t))||
         t.stationary||t.fly)return 'Requires a level square board.';
      if(id==='gust'){
        const dq=Math.abs(a.q-t.q),dr=Math.abs(a.r-t.r);
        if(t.cls!=='armor'||(t.profile.size??'Medium')!=='Medium')return 'Choose a Medium sentinel.';
        if(dq&&dr&&dq!==dr)return 'Line up directly with the target.';
      }
    }
    if(id==='chromatic-orb')return orbBlock(M,b,a,t,chosen);
    if(chosen!==undefined)return 'Only Chromatic Orb accepts a damage type.';
    if(id==='lightning-lure'){
      const arrival=lure(M,b,a,t,pull);
      return arrival&&(pull||M.distance(a,t)===5)?'':'Choose a clear, straight pull toward you.';
    }
    if(id==='chaos-bolt'&&(a.cls!=='sorcerer'||t.cls!=='armor'||M.tileName!=='square'||!M.measurement))
      return 'Requires a sorcerer and a measured sentinel target.';
    if(pull!==undefined){
      if(id!=='thorn-whip'||![0,5,10].includes(pull))return 'Choose a Thorn Whip pull of 0, 5 or 10 ft.';
      if(pull&&!pullPlan(M,b,a,t,pull))return 'No clear pull that far. Choose a shorter pull or just attack.';
    }
    if(id==='mage-armor'){
      if(invocation(a,id)&&a!==t)return 'Armor of Shadows only protects you.';
      if(t.profile.kit!=='unarmored')return 'Choose an unarmored adventurer.';
    }
    if(id==='healing-word'&&!line.visible)return 'Choose someone you can see.';
    if(id==='sanctuary'&&has(t,id))return 'Sanctuary already protects this adventurer.';
    if((id==='healing-word'||id==='cure-wounds')&&t.hp>=t.maxHp)return 'Already at full HP.';
    if(id==='spare-the-dying'&&(t.hp||t.stable))return 'Choose a dying companion.';
    if((id==='vicious-mockery'||id==='dissonant-whispers')&&M.cell(b,t)?.silence)return 'The target cannot hear you.';
    if(id!=='mind-sliver'&&id!=='infestation'&&t.cls==='armor'&&['poison','psychic'].includes(damage[id]?.[2]))return 'This construct is immune.';
    if(id==='dissonant-whispers')return retreat(M,b,a,t).reason||'';
    return '';
  }
  // PHB (2014) p. 234. The reaction pays for movement independently of
  // movement left on the last turn. A grapple can reduce distance to zero.
  // https://rpg.stackexchange.com/questions/125429/
  // Reaction movement can provoke an opportunity attack. The board's walk
  // continuation belongs to the active actor, so decline such routes before
  // a roll or slot charge. https://rpg.stackexchange.com/questions/120959/
  function retreat(M,b,a,t){
    if(!t.reaction||t.disruptedBy)return {react:false};
    if(t.grabbedBy)return {react:true};
    if(t.cls!=='wolf'&&!t.mobile||!M.paths||t.prone)return {reason:'A standing opponent on a square board is required for this retreat.'};
    const speed=Math.max(0,t.profile.speed*5-(t.slow?10:0));
    const choices=[...M.paths(b,t.id).values()].filter(p=>p.cost<=speed&&!M.occupied(b,p.at,t.id));
    const distance=p=>M.distance(a,p.at);
    choices.sort((l,r)=>distance(r)-distance(l)||l.cost-r.cost||l.at.r-r.at.r||l.at.q-r.at.q);
    if(!choices.length)return {react:true};
    const max=distance(choices[0]);
    const party=Object.values(b.units).filter(u=>u.id==='hero'||u.id==='ally');
    for(const choice of choices){
      if(distance(choice)!==max)break;
      let from=t;
      const clear=choice.path.every(p=>{
        if(M.distance(a,p)<M.distance(a,from))return false;
        for(const u of party){
          if(u.focus==='witch-bolt'&&u.focusTarget===t.id&&!linked(M,b,u,{...p,hp:t.hp}))return false;
          if(!u.hp||!u.reaction||u.disruptedBy)continue;
          const w=u.readyWeapon?u.profile.attacks?.find(w=>w.id===u.readyWeapon):u.profile.primary;
          const reach=w?.reach??5;
          if(M.distance(u,from)<=reach&&M.distance(u,p)>reach&&M.sight(b,u,from).visible)return false;
        }
        from=p;
        return true;
      });
      if(clear)return {react:true,at:choice.at};
    }
    return {reason:'This retreat needs an interrupted movement decision. Try casting from farther away.'};
  }
  // The two directional templates use a neighboring square for facing,
  // independently of where the opponent stands. Only clear cells in the
  // projected board count. The actor is on the near face of the cube.
  // A preview uses this same predicate for empty ground. Immunities and
  // sculpting belong to the target calculation, never to the ground.
  function areaCell(M,b,a,x,t){
    if(x.action==='grease'||x.action==='entangle'){
      // Even-width tie follows world-terrain.cjs. Clip to clear, level ground.
      const c=x.cell,h=x.action==='grease'?1:2;
      return !t.block&&M.height(t)===M.height(c)&&Math.abs(t.q-c.q-.5)<h&&
        Math.abs(t.r-c.r-.5)<h&&M.sight(b,c,t).clear;
    }
    const id=x.action,cube=id==='faerie-fire',point=id==='shatter'||id==='snillocs-snowball-swarm'||cube?x.cell:id==='ice-knife'?b.units[x.target]:a;
    const directed=id==='frost-fingers'||id==='tashas-caustic-brew'||id==='burning-hands'||id==='thunderwave'||id==='aganazzars-scorcher';
    const dx=directed?x.cell.q-a.q:0,dy=directed?x.cell.r-a.r:0;
    if(!M.sight(b,point,t).clear)return false;
    if(directed){
      const q=t.q-a.q,r=t.r-a.r,depth=dx*q+dy*r,side=dy*q-dx*r;
      if(id==='tashas-caustic-brew'||id==='aganazzars-scorcher')return depth>=1&&depth<=6&&side===0&&M.distance(a,t)<=30;
      if(depth<1||depth>3||M.distance(a,t)>15)return false;
      // The token method uses 1, 2, 3 squares. Put the middle
      // row's unmatched token to the right when looking outwards.
      // https://rpg.stackexchange.com/questions/209105/
      if(id==='thunderwave'?Math.abs(side)>1:side*2 < -depth||side*2>=depth)return false;
    }else if(cube){
      if(Math.abs(t.q-point.q-.5)>1.5||Math.abs(t.r-point.r-.5)>1.5)return false;
    }else if(M.distance(t,point)>(id==='sword-burst'||id==='thunderclap'||id==='ice-knife'||id==='snillocs-snowball-swarm'?5:10))return false;
    // Thunder damage cannot affect a creature inside magical silence.
    if(damage[id][2]==='thunder'&&M.cell(b,t)?.silence)return false;
    return true;
  }
  function area(M,b,a,x,p,enemy,visible){
    const id=x.action,cube=id==='faerie-fire',point=id==='shatter'||id==='snillocs-snowball-swarm'||cube?x.cell:id==='ice-knife'?b.units[x.target]:a;
    const directed=id==='frost-fingers'||id==='tashas-caustic-brew'||id==='burning-hands'||id==='thunderwave'||id==='aganazzars-scorcher';
    const dx=directed?x.cell.q-a.q:0,dy=directed?x.cell.r-a.r:0;
    if(directed){
      if(!M.neighbors)return 'Choose a square board for this spell.';
      if(Math.abs(dx)+Math.abs(dy)!==1)return 'Choose the next square north, south, east or west.';
    }
    if(cube){
      if(!M.neighbors)return 'Choose a square board for this spell.';
      p.text+=' · 4 × 4 around the selected square’s lower right corner';
    }
    const selected=[];
    // Keep saves in initiative order across journal key sorting. A player's
    // filtered preview can omit a combatant in the underlying order.
    for(const key of b.order){
      const t=b.units[key];
      if(!t)continue;
      if(t.dead||t===a&&point===a||!areaCell(M,b,a,x,t))continue;
      if(id!=='arms-of-hadar'&&id!=='sword-burst'&&id!=='thunderclap'&&feature(a,'sculpt-spells')&&!enemy(t)&&a!==t&&M.sight(b,a,t).visible)continue;
      if(!enemy(t))p.risk=true;
      p.affected.push(t.id);
      if(visible(b,t.id))selected.push(t.name);
    }
    if(!selected.length)return 'Choose an area with a visible target.';
    p.text+=' · '+selected.join(', ')+(p.risk?' · Party at risk!':'');
    return '';
  }
  function push(M,b,a,t,falling,step){
    // Resolve farthest first. Forced motion spends no movement and cannot
    // tunnel through terrain or a second creature. Handle drops as falls.
    const {q,r}=t,dq=q-a.q,dr=r-a.r,span=Math.max(Math.abs(dq),Math.abs(dr));
    const offset=(d,i)=>Math.sign(d)*Math.round(Math.abs(d)*i/span);
    for(let i=1;i<=2;i++){
      const next={q:q+offset(dq,i),r:r+offset(dr,i)};
      if(!M.neighbors(t).some(p=>p.q===next.q&&p.r===next.r)||M.occupied(b,next))break;
      const fall=M.height?M.height(t)-M.height(next):0;
      if(fall<0)break;
      Object.assign(t,next);step?.(b);
      if(fall>=10&&!t.fly){falling(b,t,fall);break}
    }
  }
  // Current square templates have abbreviated saves. Use the 2014 monster
  // ability modifiers only where the host has not supplied its own values.
  // 2014 Animated Armor (MM 19) and Dire Wolf (MM 321), as above.
  // Neither has INT save proficiency. Prefer a bound profile where supplied.
  const monsters={armor:{int:-5,con:1,wis:-4,cha:-5},wolf:{int:-4,con:2,wis:1,cha:-2}};
  const saveModifier=(u,stat,armorIntSave)=>u.profile.saves?.[stat]??u.profile[stat+'Save']??
    (stat==='int'&&u.cls==='armor'?armorIntSave:undefined)??monsters[u.cls]?.[stat];
  function permitsTarget(b,w,t,testRoll,blessing,log){
    if(!has(t,'sanctuary'))return true;
    const mod=w.profile.saves?.wis??w.profile.wisSave??monsters[w.cls]?.wis;
    const dc=t.sanctuaryDC;
    if(!Number.isInteger(mod)||!Number.isInteger(dc)||dc<=0)throw Error('Missing Sanctuary saving throw.');
    if(testRoll.oracle?.(b,w,'Sanctuary',dc))return true;
    const total=testRoll(b,w,'sanctuary-save',mod,false,false).total+blessing(b,w);
    log(b,w.name+' · Sanctuary on '+t.name+' · WIS '+total+' vs '+dc+(total>=dc?' · Passed':' · Failed'));
    return total>=dc;
  }
  function cast(M,b,a,x,targets,ops){
    const {attack,dice,heal,hurt,stable,reveal,log,blessing,testRoll,resists,falling}=ops;
    const {action:id,slot=0}=x,t=targets[0];
    if(isMark(id)||id==='true-strike'){reveal(b,a);return targets}
    if(Object.hasOwn(lengths,id)){reveal(b,a);grantBuff(b,a,id,slot,targets,dice,ops.speed);return}
    if(id==='blade-ward'){reveal(b,a);mark(b,a,'warded',a);return}
    if(id==='spare-the-dying'){reveal(b,a);stable(b,t);return}
    if(id==='healing-word'||id==='cure-wounds'){
      reveal(b,a);
      const extra=feature(a,'disciple-of-life')?2+slot:0;
      const n=dice(b,a,id,slot,id==='healing-word'?4:8)+a.profile.mods[a.profile.casting]+extra;
      if(n>0)heal(b,t,n);
      else log(b,t.name+' recovers no HP.');
      return;
    }
    const [base,sides,damageType,method]=damage[id];
    const level=x.cantripLevel??a.profile.level;
    const count=base+Math.max(0,slot-ops.level)+(ops.level===0?[5,11,17].filter(n=>n<=level).length:0);
    const type=id==='chromatic-orb'?x.element:damageType;
    if(id==='chromatic-orb'){
      const reason=orbBlock(M,b,a,t,type);
      if(reason)throw Error(reason);
      log(b,a.name+' · Chromatic Orb · '+type);
    }
    const die=id==='toll-the-dead'&&t.hp<t.maxHp?12:sides;
    const roll=crit=>dice(b,a,id,count*(crit?2:1),die);
    const deal=(u,n,crit=false,kind=type)=>{
      const raw=n;
      if(resists(u,kind)||u.profile.resistances?.includes(kind))n=Math.floor(n/2);
      else if(ops.elemental)n=ops.elemental(b,u,n,kind);
      ops.report?.(b,{kind:'amount',target:u.id,type:kind,raw,net:n});
      if(method==='melee'&&ops.charged)n+=ops.charged(b,a,u,crit);
      hurt(b,u,n,crit);
    };
    const save=(u,stat)=>{
      if(!u.hp&&(stat==='dex'||stat==='str'))return false;
      const origin=id==='faerie-fire'||id==='snillocs-snowball-swarm'?x.cell:id==='ice-knife'?t:a;
      const cover=stat==='dex'&&!noCover(id)?M.sight(b,origin,u).cover:0;
      const mod=saveModifier(u,stat,M.armorIntSave);
      if(!Number.isFinite(mod))throw Error('Missing saving throw.');
      const adv=ops.ancestryAdvantage?.(u,stat,id==='ice-knife'?'cold':type)||stat==='str'&&!!u.rageUntil||stat==='dex'&&
        (u.dodge||u.hp&&feature(u,'danger-sense')&&M.sight(b,u,a).visible);
      const dis=u.fatigue>=3||id==='shatter'&&u.cls==='armor';
      const dc=8+attackMod(a,id);
      if(testRoll.oracle?.(b,u,stat.toUpperCase(),dc))return true;
      const result=testRoll(b,u,stat,mod+cover,adv,dis).total+blessing(b,u);
      ops.report?.(b,{kind:'save',source:a.id,target:u.id,stat,dc,total:result,spell:id});
      log(b,u.name+' · '+stat.toUpperCase()+' '+result+' vs '+dc);
      return result>=dc;
    };
    if(id==='mind-sliver'){
      // TCE 108. A concentration save from the damage can spend the mark.
      reveal(b,a);
      if(!save(t,'int')){
        mark(b,t,'sliver',a);
        if(t.cls==='armor')log(b,t.name+' · Immune to psychic damage.');
        else deal(t,roll(false));
      }
      return;
    }
    if(id==='lightning-lure'){
      const p=lure(M,b,a,t,x.pull);
      if(!p)throw Error('The pull is no longer available.');
      reveal(b,a);
      if(save(t,'str'))return;
      if(x.pull){
        if(p.via){Object.assign(t,{q:p.via.q,r:p.via.r});ops.groundStep?.(b)}
        t.q=p.q;t.r=p.r;ops.groundStep?.(b);
        log(b,t.name+' is pulled '+x.pull+' ft.');
      }
      if(M.distance(a,t)<=5)deal(t,roll(false));
      return;
    }
    if(id==='bane'||id==='faerie-fire'){
      reveal(b,a);
      return targets.filter(u=>!save(u,method));
    }
    // One immediate step on this board only. Resolve occupancy after
    // the save, without exposing blocked cells in the actor's choices.
    if(id==='gust'||id==='infestation'){
      reveal(b,a);
      if(save(t,method))return;
      let dq=Math.sign(t.q-a.q),dr=Math.sign(t.r-a.r);
      if(id==='infestation'){
        if(t.cls==='armor')log(b,t.name+' · Immune to poison.');
        else deal(t,roll(false));
        if(!t.hp||ops.speed(t)<5)return;
        const side=dice(b,a,'infestation-direction',1,4);
        [dq,dr]=[[0,-1],[0,1],[1,0],[-1,0]][side-1];
      }
      const next=M.neighbors(t).find(p=>p.q===t.q+dq&&p.r===t.r+dr);
      if(!next||M.occupied(b,next)||M.distance(t,next)!==5)return;
      if(id==='infestation'&&M.stepCost(b,t.id,next)>ops.speed(t))return;
      t.q=next.q;t.r=next.r;
      return;
    }
    if(id==='dissonant-whispers'){
      const move=retreat(M,b,a,t);
      if(move.reason)throw Error(move.reason);
      reveal(b,a);
      const saved=save(t,method),n=roll(false);
      deal(t,saved?Math.floor(n/2):n);
      if(!t.hp||saved||!move.react)return;
      t.reaction=false;
      if(move.at&&M.distance(t,move.at)>0){
        log(b,t.name+' retreats using its reaction.');
        t.q=move.at.q;t.r=move.at.r;
      }else log(b,t.name+' spends its reaction but cannot retreat.');
      return;
    }
    if(method==='ranged'||method==='melee'){
      const pull=id==='thorn-whip'&&x.pull?pullPlan(M,b,a,t,x.pull):null;
      if(id==='thorn-whip'&&x.pull&&!pull)throw Error('The chosen pull is no longer available.');
      const hit=attack(b,a,t,id);
      if(id==='chaos-bolt'){
        // XGE p.151. Declare a preference and end the route at the only
        // opponent. Only the original pair sets the type on a critical.
        if(!hit.success)return;
        const one=dice(b,a,id,1,8),two=dice(b,a,id,1,8);
        const n=x.chaosOrder==='low'?Math.min(one,two):Math.max(one,two);
        const kind=chaosTypes[n-1];
        const sum=one+two+(hit.crit?dice(b,a,id,2,8):0)+dice(b,a,id,slot*(hit.crit?2:1),6);
        const immune=['poison','psychic'].includes(kind)||kind==='thunder'&&M.cell(b,t)?.silence;
        log(b,'Chaos Bolt · '+kind+(immune?' · Immune':''));
        if(!immune)deal(t,sum,hit.crit,kind);
        return;
      }
      if(id==='ice-knife'){
        // Only the direct hit can crit. Only the shared cold burst scales with rank.
        if(hit.success)deal(t,dice(b,a,id,hit.crit?2:1,10)+markDice(b,a,t,hit.crit,dice),hit.crit);
        let cold;
        for(const u of targets){
          if(u.dead||save(u,'dex'))continue;
          cold??=dice(b,a,'ice-knife-burst',slot+1,6);
          deal(u,cold,false,'cold');
        }
        return;
      }
      if(!hit.success){
        if(id==='melfs-acid-arrow')deal(t,Math.floor(roll(false)/2));
        return [];
      }
      const add=id==='eldritch-blast'&&feature(a,'agonizing-blast')?a.profile.mods.cha:0;
      deal(t,roll(hit.crit)+add+markDice(b,a,t,hit.crit,dice),hit.crit);
      if(id==='witch-bolt')return t.hp?[t]:[];
      if(!t.hp)return;
      if(pull){
        if(pull.via){Object.assign(t,{q:pull.via.q,r:pull.via.r});ops.groundStep?.(b)}
        t.q=pull.q;t.r=pull.r;ops.groundStep?.(b);
        log(b,t.name+' is pulled '+x.pull+' ft.');
        if(pull.fall>=10&&!t.fly)falling(b,t,pull.fall);
      }
      if(id==='shocking-grasp')t.reaction=false;
      if(id==='chill-touch')mark(b,t,'chilled',a);
      if(id==='guiding-bolt')mark(b,t,'guided',a);
      if(id==='melfs-acid-arrow')mark(b,t,'acidArrow',a);
      if(id==='ray-of-sickness'&&!save(t,'con'))mark(b,t,'poisoned',a);
      return;
    }
    reveal(b,a);
    // Save-only cantrips roll damage on failure. A leveled area spell
    // deals one shared roll for all targets and halves it per success.
    if(id==='thunderclap'&&!M.cell(b,a)?.silence)log(b,'Thunderclap · Audible within 100 ft.');
    const pushable=[];
    let n;
    for(const u of targets){
      const saved=save(u,method);
      if(saved&&!slot)continue;
      n??=roll(false);
      deal(u,saved?Math.floor(n/2):n);
      if(saved||!u.hp)continue;
      if(id==='vicious-mockery')mark(b,u,'mocked',a);
      if(id==='frostbite')mark(b,u,'frostbitten',a);
      if(id==='arms-of-hadar')u.reaction=false;
      if(id==='thunderwave')pushable.push(u);
    }
    for(const u of pushable.sort((l,r)=>M.distance(a,r)-M.distance(a,l)))push(M,b,a,u,falling,ops.groundStep);
  }
  const blessing=(u,d4)=>(u.blessed?d4('bless'):0)-(u.baned?d4('bane'):0);
  return Object.freeze({blessing,push,saveModifier,area,areaCell,target,cast,begin,end,grant,absorb,valid,status,innate,attackMod,melee,noCover,
    // The two Ice Knife rolls are described on the offer, never as one scaling attack.
    damageRow:id=>!['ice-knife','lightning-lure','chaos-bolt'].includes(id)&&Object.hasOwn(damage,id)?damage[id].slice():null,
    invocation,has,pool,buffs,resume,tick,darkBlessing,endSanctuary,permitsTarget,offensive,markFocus,clearFocus,validFocus,checkLinks,sustain,
    ability,canTransfer,transfer,markDice,hinder,wooden,enchanted,released,studied,element});
})();
