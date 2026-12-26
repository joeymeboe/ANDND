'use strict';
const omens=require('./mystic10/n134-omens.cjs');
const {luck:mysticLuck}=require('./mystic10/n127-orders.cjs');
const {Characters:C,DMRules:R,Area:A,Pugilist44:Box,TarocchiDeck44:D,ExpandedClasses44:X}=require('./game-runtime.cjs');
const {check,integer,digest}=require('./rules-expansion/record.cjs');
const T=require('./dm-house-crossings43.cjs');
const bridge=require('./session-focus-bridge.cjs');
const aid=require('./session-aid43.cjs');
const awards=require('./dm-house-awards43.cjs');
const who=T.actors;
const tag=v=>digest(A.canonical(v));
function gear(a){
  const owned={};
  for(const i of a.inventory){
    owned[i.type]=(owned[i.type]||0)+i.quantity;
    for(const q of i.contents??[])
      owned[q.type]=(owned[q.type]||0)+i.quantity*q.quantity;
  }
  return owned;
}
function member(sheet,place){
  return {place,status:'alive',known:[],visited:[place],seen:[place],cells:[],steps:0,
    position:null,facing:null,last:null,prepared:[],discoveries:[],attempts:[],facts:[],lines:[],
    equipment:gear(sheet),light:null,bound:false,rested:false,inspired:false,exhaustion:0,
    immune:[0,0],strain:0,drain:0,injured:false};
}
function start(x,input){
  const partyBuild=structuredClone(input.partyBuild),sheets=C.creator2.members(partyBuild,input.creationRules);
  for(const k of who)C.creator2.seedPack(sheets[k],input.seed);
  const members=Object.fromEntries(who.map(k=>[k,member(sheets[k],x.inventory.entry)]));
  return {play:input.play,seed:input.seed,partyBuild,actor:'hero',sheets,members,revision:0,history:[],
    grouped:false,pending:null,ending:null,withdrawn:false,fight:null,clock:0,dice:0,crossings:0,
    doors:{},support:null,enabled:[],completed:[],owners:{},world:{},npc:{},cleared:{},counts:{},
    awards:awards.initial(),delays:[],resolution:null,spirits:['hidden','hidden'],cancelled:0,pursuit:null,
    started:false,studied:[],initiative:null};
}
function die(s,size=20){
  check(integer(size,2,100));
  const mod=2**32-(2**32%size);
  let r;
  do{r=parseInt(tag([s.play,s.seed,s.dice++]).slice(0,8),16)}while(r>=mod);
  return 1+r%size;
}
function facesFor(s,count,lucky){
  const faces=Array.from({length:count},()=>die(s));
  if(lucky&&faces.includes(1)){
    const index=faces.indexOf(1);
    faces[index]=die(s);
    require('./roll-public.cjs').reroll(faces,index);
  }
  return faces;
}
function test(s,k,skill,dc,options={}){
  const a=s.sheets[k],m=s.members[k];
  let actor;
  if(a.hp)actor=R.fromCharacter(C,a);
  else{
    // A downed traveler can still be subject to an involuntary save.
    // The ordinary sheet adapter requires positive HP for active checks.
    check(options.save&&skill==='con'&&m.status==='alive');
    const p=C.profile(a);
    actor={id:k,level:p.level,scores:{...a.scores},skills:[],saves:[...p.saveProficiencies],
      lucky:a.origin==='Halfling'};
  }
  if(m.strain)actor={...actor,scores:{...actor.scores,str:Math.max(1,a.scores.str-m.strain)}};
  const key=skill==='Thieves'?'dex':R.skills[skill];
  const kind=options.save?'save':options.passive?'passive':R.skills[skill]?'skill':'ability';
  if(options.save&&m.fate?.until?.oracle>s.clock){
    const saved=omens.save(s,k,skill,dc,module.exports,options.rows);
    if(saved)return saved;
  }
  const barbs=!options.passive&&m.barbsUntil>s.clock;
  const inspire=!barbs&&m.inspired&&m.useInspiration&&!options.passive&&a.hp>0;
  if(inspire){m.inspired=false;delete m.useInspiration}
  const effects=m.exhaustion?{exhaustion:m.exhaustion}:{};
  if(options.poisoned||!options.save&&affected(s,k,'poisoned'))effects.poisoned=true;
  const query={kind,ability:key||skill,dc,effects,
    ...(R.skills[skill]?{skill}:skill==='Thieves'?{tool:'thieves'}:{}),
    advantage:+!!(barbs||inspire||options.advantage),disadvantage:+!!options.disadvantage};
  const time=s.fight?.effects?.[k];
  if(options.save&&(time?.twist||time?.borrowed&&skill==='dex'))query.advantage=1;
  if(a.cls==='mystic'&&!options.save&&R.skills[skill]&&m.psychicFocus){
    const psi=require('./mystic10/n75-focus.cjs');
    if(psi.advantage(psi.active(s,k),skill))query.advantage=1;
  }
  bridge.prepareCheck(s,k,query);
  let preview=R.preview(actor,query);
  const u=a.pugilist&&m.classBoost&&!s.fight&&preview.dice&&!options.save?
    {hp:a.hp,resources:a.resources,pugilist:a.pugilist,profile:C.profile(a)}:null;
  let extra=0,spent=null;
  if(u){
    const perk=Box.checkBoost(u,query.ability,skill);
    if(perk&&(!perk.advantage||!query.advantage)){
      spent=Box.checkBoost(u,query.ability,skill,false,true);
      delete m.classBoost;
      if(perk.advantage)query.advantage=1;
      extra=perk.bonus;
      preview=R.preview(actor,query);
    }
  }
  // The room fight's reservation belongs only to this participant and
  // encounter. Board rolls and exploration checks have their own owners.
  const e=s.fight?.effects?.[k];
  const tides=e?.tidesPlan==='save'&&preview.dice>0&&!query.advantage&&
    a.hp>0&&m.status==='alive'&&!s.fight.board&&s.fight.party.includes(k);
  if(tides){
    check(a.resources['tides-of-chaos']===1);
    query.advantage=1;
    preview=R.preview(actor,query);
    a.resources['tides-of-chaos']=0;
    delete e.tidesPlan;
  }
  const blackjack=!s.fight&&preview.dice>0&&m.nextBlackjack&&a.cards?.blackjack&&!a.cards.choice.length;
  if(blackjack){
    a.cards=D.step(a.cards,X.profile(C.profile(a)),{kind:'blackjack'}).state;
    extra++;delete m.nextBlackjack;
  }
  if(barbs&&preview.dice&&!blackjack)delete m.barbsUntil;
  const faces=blackjack?Array(preview.dice).fill(20):facesFor(s,preview.dice,actor.lucky);
  const bonus=preview.dice?bridge.bonuses(s,k,query,die):{};
  const effective=faces.map(n=>mysticLuck(a,n));
  const result=R.resolve(actor,query,{faces:effective,...bonus});
  const aura=options.save&&preview.dice&&s.psiAuras?require('./mystic10/n109-aura.cjs').bonus(s,k,die):0;
  if(aura)bonus.comfortingAura=aura;
  const scroll=!options.save&&preview.dice?omens.value(s,k,'scroll'):0;
  if(scroll)bonus.scroll=scroll;
  const total=result.total===null?null:result.total+extra+aura+scroll;
  return {faces,skill,dc,mode:result.mode,total,success:total!==null&&total>=dc,
    ...(spent?{classBoost:spent}:{}),...(blackjack?{blackjack:true}:{}),
    ...(tides?{tides:true}:{}),
    ...(inspire?{inspiration:true}:{}),...(Object.keys(bonus).length?{bonus}:{})};
}
function sourceOfLight(s,k){
  const m=s.members[k];
  return m.light&&m.light.until>s.clock;
}
function moonlit(s,k){
  const m=s.members[k];
  return Object.keys(s.members).some(id=>{
    const source=s.members[id],f=s.fight;
    if(!(source.moonUntil>s.clock||f?.effects?.[id]?.moonlight>f?.round))return false;
    const a=source.position,b=m.position;
    return a&&b?a[0]===b[0]&&Math.max(Math.abs(a[1]-b[1]),Math.abs(a[2]-b[2]))<=6:m.place===source.place;
  });
}
function affected(s,k,id){return s.members[k]?.conditions?.[id]?.until>s.clock}
function canSee(s,k){
  if(affected(s,k,'blinded'))return false;
  const m=s.members[k];
  if(m.status!=='alive'||s.world.smoke?.includes(m.place))return false;
  if(s.fight?.effects?.[k]?.solarBlind>s.fight?.round)return false;
  if(!m.position||m.ambient||moonlit(s,k))return true;
  if(C.profile(s.sheets[k]).darkvision>0||
    s.buffs?.some(r=>r.spell==='darkvision'&&r.target===k&&r.left>0))return true;
  // The projection has already proved full coverage in a compact room.
  // This is dim light, never carried equipment, fuel, or a bright source.
  if(s.senses?.some(r=>r.id==='dancing-lights'&&r.until>s.clock&&r.place===m.place&&
     s.members[r.caster]?.place===m.place&&s.members[r.caster].status==='alive'&&
     s.sheets[r.caster].hp>0&&!s.fight?.effects?.[r.caster]?.frozen))return true;
  return T.here(s,m.place).some(w=>sourceOfLight(s,w)||
    s.members[w].beacon&&require('./dm-house-subjects43.cjs').beacon(s,w,k));
}
function trained(s,k){
  return C.profile(s.sheets[k]).tools.includes('thieves')&&
    (s.members[k].equipment.thieves>0||s.owners.tools===k);
}
function lights(s,k){
  const {equipment:q}=s.members[k],list=[];
  if(sourceOfLight(s,k))return list;
  const a=s.sheets[k];
  const innate=a.creator===2&&a.inventory.some(i=>i.type==='components'&&i.quantity>0&&
    i.id!==s.members[k].spentGrant)&&C.profile(a).innate.includes('light');
  if(a.cls!=='tarocchi'&&a.cantrips.includes('light')||innate)list.push(['magic','Cast Light']);
  if(q.tinderbox||s.owners.tinder===k){
    if(q.torch||s.owners.torches===k&&s.counts.torches>0)list.push(['torch','Light a torch']);
    if(q.candle||s.owners.candles===k&&s.counts.candles>0)list.push(['candle','Light a candle']);
    if(q.oil&&(q.lantern||q.lamp||s.owners.lamp===k))list.push(['oil','Light the lamp']);
  }
  return list;
}
function ignite(s,k,kind){
  check(lights(s,k).some(([key])=>key===kind));
  const m=s.members[k];
  if(kind!=='magic'){
    if(m.equipment[kind])m.equipment[kind]--;
    else s.counts[kind==='torch'?'torches':'candles']--;
  }
  m.light={kind,until:s.clock+3600*(kind==='oil'?6:1)};
}
function effect(rows,cause,target,audience,line,data,once=false){
  check(typeof cause==='string'&&new Set(audience).size===audience.length);
  rows.push({kind:once?'once':'repeat',cause:cause.toLowerCase(),target,audience:[...audience],
    line:audience.length?line:null,...(data===undefined?{}:{data})});
}
function delay(s,id,at,detail){
  check(integer(at,s.clock+1,Number.MAX_SAFE_INTEGER)&&!s.delays.some(q=>q.id===id));
  s.delays.push({id,at,detail});
  s.delays.sort((a,b)=>a.at-b.at||(a.id<b.id?-1:1));
}
function scheduleRebuild(s){
  check(!s.delays.some(q=>q.id.startsWith('structure.')));
  const days=die(s,10),hours=die(s,6)+die(s,6);
  delay(s,'structure.start',s.clock+days*86400,{hours});
  return {days,hours};
}
function dawn(s,n,at){
  check(s.spirits[n]==='defeated');
  delay(s,'renew.'+n,at,{n});
  if(s.world.awaitDawn)delete s.world.awaitDawn[n];
}
function reappear(s,k,i){
  check(s.spirits[i]==='bound');
  s.spirits[i]='present';
  (s.spiritAt??={})[i]=s.members[k].place;
  s.members[k].bound=false;
  s.members[k].immune[i]=s.clock+86400;
}
function tick(s,seconds,rows){
  check(integer(seconds,0,864000));
  require('./dm-house-lifecycle43.cjs').elapsed(s,seconds);
  const end=s.clock+seconds;
  for(const id of who){
    const light=s.members[id].light;
    if(light&&light.until<=end)delay(s,'light.'+id,light.until,{actor:id});
    const beacon=s.members[id].beacon;
    if(beacon&&beacon.until<=end)delay(s,'beacon.'+id,beacon.until,{actor:id});
    for(const [i,at]of s.members[id].immune.entries()){
      if(at>s.clock&&at<=end)delay(s,'immunity.'+id+'.'+i,at,{actor:id,i});
    }
  }
  while(s.delays.length&&s.delays[0].at<=end){
    const {id,at,detail}=s.delays.shift();
    s.clock=at;
    if(id==='light.'+detail.actor){
      const k=detail.actor,m=s.members[k];
      check(m.light?.until===at);
      m.light=null;
      effect(rows,'light.expired',k,m.status==='alive'?[k]:[],'Your light goes out.',{at});
      continue;
    }else if(id==='beacon.'+detail.actor){
      const k=detail.actor,m=s.members[k];
      check(m.beacon?.until===at);
      delete m.beacon;
      effect(rows,'mystic.beacon-expired',k,m.status==='alive'?[k]:[],'Your Beacon fades.',{at});
      continue;
    }else if(id==='immunity.'+detail.actor+'.'+detail.i){
      s.members[detail.actor].immune[detail.i]=0;
    }else if(id==='structure.start'){
      s.world.structure='rebuilding';
      delay(s,'structure.finish',s.clock+detail.hours*3600,{});
    }else if(id==='structure.finish'){
      s.world.structure='restored';
      s.world.damage=[];
    }else if(id==='renew.'+detail.n){
      if(s.spirits[detail.n]!=='defeated')continue;
      s.spirits[detail.n]='present';
      if(s.spiritAt)delete s.spiritAt[detail.n];
      if(s.world.spiritHp)delete s.world.spiritHp[detail.n];
    }else check(false);
    effect(rows,id,'world',[],null,{at});
  }
  s.clock=end;
  for(const k of who)if(s.members[k].chime?.until<=end)delete s.members[k].chime;
  for(const k of who)if(s.members[k].comprehendUntil<=end)delete s.members[k].comprehendUntil;
  if(!s.fight&&s.senses?.some(r=>(r.id==='dancing-lights'||r.id==='silent-image'||r.id==='protection-from-evil-and-good')&&r.until<=end))bridge.expire(s);
  if(s.members.hero.fate||s.members.ally.fate)omens.clearExpired(s,module.exports,rows);
  if(s.fight&&!s.fight.board)require('./session-images43.cjs').expire(s,rows);
  const down=s.aid?aid.expire(module.exports,s,rows):[];
  for(const id of down)delete s.members[id].psychicFocus;
  // No combat turn exists for a separated recipient. Let the ordinary
  // incident reader resolve recovery as soon as the encounter closes.
  for(const id of down)if(!s.fight?.party.includes(id)){
    (s.aidRecovery??={})[id]=true;
  }
  if(s.psiAuras)require('./mystic10/n109-aura.cjs').expire(s,module.exports,rows);
  if(s.fight&&!s.fight.board)bridge.expire(s);
  return down;
}
function saveLines(s,rows){
  for(const e of rows)for(const k of e.audience){
    const lines=s.members[k].lines;
    lines.push(e.line);
    if(lines.length>12)lines.shift();
  }
}
module.exports={affected,start,tag,die,facesFor,test,canSee,moonlit,trained,lights,ignite,effect,delay,tick,dawn,reappear,scheduleRebuild,saveLines};
