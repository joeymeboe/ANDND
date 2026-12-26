'use strict';
const {Characters:C}=require('./game-runtime.cjs');
const {check}=require('./rules-expansion/record.cjs');
const T=require('./dm-house-crossings43.cjs');
const E=require('./dm-house-events43.cjs');
const awards=require('./dm-house-awards43.cjs');
const {effect,canSee}=E;
const personal=a=>a.op==='inspect'&&a.needs.startsWith('owns:');
const location=(s,x,i)=>s.spiritAt?.[i]||x.rules.locations.attic;
const speaking=(s,x,i)=>i<2?s.world.wait?x.rules.locations.porch:x.rules.locations.entry:location(s,x,i-2);
const skill=a=>a.on==='wait'?'Persuasion':a.skill;
const onTop=(s,k)=>s.world.dais&&!s.resolution&&s.world.platform?.includes(k);
function carried(s,k){
  return s.sheets[k].inventory.filter(i=>i.id!==s.members[k].spentGrant);
}
// The existing public sheet lists equipped names in projection order.
// Only swap the two held rows on this fresh copy. Keep the stored inventory,
// rule iteration and save format unchanged, including identical pairs.
function sheetInventory(s,k,unit){
  const rows=carried(s,k),actor=s.sheets[k],held=unit??actor.loadout;
  if(!held?.secondWeapon)return rows;
  const main=held.readyWeapon??(unit?unit.profile:C.profile(actor)).primary.id;
  const i=rows.findIndex(x=>x.type===main),j=rows.findIndex(x=>x.type===held.secondWeapon);
  if(j>=0&&i>j)[rows[i],rows[j]]=[rows[j],rows[i]];
  return rows;
}
function grant(s,k,x){
  const a=s.sheets[k],m=s.members[k];
  if(!onTop(s,k)||m.place!==x.rules.locations.chamber||m.status!=='alive'||s.fight||
    !m.facts.includes('dais')||!m.facts.some(v=>v==='demandReligion'||v==='demandInsight')||
    a.background!=='Urchin'||!a.hp||m.spentGrant||
    m.equipment['background-2']!==1)return;
  return carried(s,k).find(i=>i.type==='background-2'&&i.owner===k&&i.name==='Pet mouse'&&
    i.id===k+'-background-2'&&i.quantity===1);
}
function platform(s,x,cmd,rows){
  const k=s.actor,m=s.members[k];
  check(s.world.dais&&!s.resolution&&m.place===x.rules.locations.chamber&&m.status==='alive');
  if(cmd.mode==='join'){
    check(!onTop(s,k)&&canSee(s,k));
    T.include(s.world.platform,k);
    T.include(m.facts,'dais');
    effect(rows,'join',k,[k],x.rules.actions.dais.line,undefined,true);
    return;
  }
  const i=grant(s,k,x);
  check(cmd.mode==='offer'&&i&&cmd.key===i.id);
  m.equipment[i.type]--;m.spentGrant=i.id;
  const proof={owner:k,at:m.place,original:i.id,revision:s.revision+1};
  s.world.fulfillment=proof;
  s.resolution='fulfilled';
  effect(rows,'commitment',k,T.here(s,m.place),
    'The pet dies on the altar. The figures fade. The old chant returns.',proof,true);
  effect(rows,'awareness','world',[],null,{revision:proof.revision},true);
}
function observed(s,x,key){
  if(key==='cabinet'&&s.world['cabinet-open'])return 'The cabinet stands open.';
  if(key==='chest'&&s.completed.includes('take-letter'))return 'The old trap is spent. The visitor is dead.';
  const contents=Object.entries(x.rules.actions).filter(([,a])=>a.op==='take'&&a.needs===key);
  if(contents.some(([id])=>s.completed.includes(id))){
    const left=contents.filter(([id])=>!s.completed.includes(id)).map(([,a])=>x.rules.items[a.grant].label);
    return left.length?'Still here · '+left.join(', ')+'.':'Nothing else remains here.';
  }
  return x.rules.actions[key].line;
}
function available(s,m,k,key,a,x,knock=false){
  if(knock&&(a.skill!=='Thieves'||!a.grant||a.op!=='check'||!canSee(s,k)||
      !require('./session-powers43.cjs').knockSlot(s,k)))return false;
  if(m.status!=='alive'||a.visual&&!canSee(s,k)||s.fight||s.ending)return false;
  if(a.once==='world'&&s.completed.includes(key))return false;
  if(a.once==='actor'&&(m.facts.includes(key)||!knock&&m.attempts.includes(key)))return false;
  if(a.person){
    const idx=x.rules.actors.indexOf(a.person);
    if(idx<0||speaking(s,x,idx)!==m.place)return false;
    if(idx<2){if(s.world.vanish)return false}
    else if(s.spirits[idx-2]!=='present')return false;
  }else if(a.at!==m.place&&!personal(a))return false;
  if(a.on==='vanish'&&(s.world.wait||s.world.vanish))return false;
  if(a.on==='wait'&&(!m.facts.includes('ask')||m.attempts.includes(key)))return false;
  if(a.on==='dais'&&s.resolution)return false;
  if(s.world.returning&&a.minutes)return false;
  if(a.on==='refuse'&&!onTop(s,k))return false;
  if((a.needs==='dais'&&s.resolution)||onTop(s,k)&&a.needs!=='dais')return false;
  if(a.on==='wake'&&(s.cleared.mound||s.pursuit||s.resolution))return false;
  if(a.skill==='Thieves'&&!knock&&!E.trained(s,k))return false;
  if(key==='squeeze'&&(C.profile(s.sheets[k]).size!=='Small'||s.world.rider||
      s.world.liftAt&&s.world.liftAt!==m.place||s.world.returning))return false;
  if(a.grant&&a.op==='check'&&s.world[a.grant])return false;
  if(a.op==='take'&&s.owners[a.grant])return false;
  return a.needs.split('+').every(need=>!need||
    (need.startsWith('owns:')?s.owners[need.slice(5)]===k:
     need.startsWith('won:')?s.cleared[need.slice(4)]&&m.facts.includes(need):
     m.facts.includes(need)||s.world[need]===true&&
       Object.values(x.rules.actions).some(q=>q.at===m.place&&q.grant===need)));
}
function contact(s,x){
  const {locations:L,actors,reviewed}=x.rules;
  const p=s.members[s.actor].place;
  return actors.flatMap((k,i)=>speaking(s,x,i)===p&&
    (i<2?!s.world.vanish:s.spirits[i-2]==='present')?[reviewed[k].conditions.name]:[]);
}
function brief(s,x){
  const k=s.actor,m=s.members[k],r=x.rules.rooms[m.place],seen=canSee(s,k);
  const node=x.content?.nodes[m.place],land=node?.env.land;
  const regions=seen&&land?.tiles&&require('./shared-world/regions.json')[m.place];
  const tile=regions&&m.position&&land.tiles[node.xy(m.position)];
  const material=tile&&[land.anchors.near,land.anchors.far].some(at=>String(at)===String([tile.x,tile.y]))?'deck':tile?.material;
  const region=regions&&(regions[material]??regions.default);
  let text=seen?(region?.line??r.line):'You cannot make out this space in the dark.';
  if(s.world.smoke?.includes(m.place))text='Thick smoke blocks your view.';
  if(m.place===x.inventory.entry&&(s.world.vanish||s.world.wait||s.resolution))text='You are at the threshold.';
  if(r.sound){
    if(s.resolution==='fulfilled')text+=' Many voices resume their chant.';
    else if(s.resolution==='refusal'&&!s.cleared.mound)text+=s.world.firstTurn?
      ' The chant speaks of death.':' The voices call for the sleeper.';
    else if(!s.world.dais)text+=' '+r.sound;
    else if(!s.resolution&&m.place===x.rules.locations.chamber)text+=' The figures repeat their demand.';
  }
  return {place:m.seen.includes(m.place)?(region?.name??r.name):'Unlit space',text,people:contact(s,x),
    items:r.rules.flatMap(key=>{
      const a=x.rules.actions[key];
      return a.op==='take'&&available(s,m,k,key,a,x)?[x.rules.items[a.grant].label]:[];
    }),bag:Object.keys(s.owners).filter(id=>s.owners[id]===k).map(id=>x.rules.items[id].label+
      (s.counts[id]>1?' × '+s.counts[id]:'')+(s.world['age.'+id]?' · '+s.world['age.'+id]:'')),
    facts:m.facts.flatMap(key=>x.rules.actions[key]&&x.rules.actions[key].op!=='take'?
      [m.observations?.[key]??x.rules.actions[key].line]:[]).slice(-12),journal:m.lines.map(line=>({line}))};
}
function localOptions(s,x,push){
  const k=s.actor,m=s.members[k];
  const keys=x.rules.rooms[m.place].rules;
  const extra=Object.keys(x.rules.actions).filter(key=>!keys.includes(key)&&
    (personal(x.rules.actions[key])||x.rules.actions[key].person));
  for(const key of [...keys,...extra]){
    const a=x.rules.actions[key];
    if(a.skill==='Thieves'&&available(s,m,k,key,a,x,true))
      push('interact',key,'Knock · '+a.label+' · Slot '+require('./session-powers43.cjs').knockSlot(s,k)+' · Loud','ability','knock');
    if(!available(s,m,k,key,a,x))continue;
    let label=a.label;
    if(skill(a))label+=' · '+skill(a);
    if(a.minutes)label+=' · '+a.minutes+' min';
    push('interact',key,label,a.op);
  }
  const other=T.other(k);
  if(m.place===x.rules.locations.chamber&&s.world.dais&&!s.resolution){
    if(!onTop(s,k)&&canSee(s,k))push('platform',k,'Climb onto the platform','inspect','join');
    const offered=grant(s,k,x);
    if(offered)push('platform',offered.id,'Offer your pet mouse · Permanent loss','use','offer');
  }
  if(!s.world.rider&&T.here(s,m.place).length===2){
    for(const [id,owner] of Object.entries(s.owners)){
      if(owner===k)push('give',id,'Give '+x.rules.items[id].label+' to '+s.sheets[other].name);
    }
  }
  for(const [id,label] of E.lights(s,k))push('illuminate',id,label,'use');
  if(m.bound)push('dismiss',k,'Assert control · Intimidation','check');
  if(m.inspired)push('inspire',k,m.useInspiration?'Save inspiration for later':'Spend inspiration on next check or save','use');
}
function appear(s,x,rows){
  if(s.world.appeared)return;
  s.world.appeared=true;
  for(let n=0;n<2;n++)if(s.spirits[n]==='hidden')s.spirits[n]='present';
  if(s.spirits.includes('present'))effect(rows,'manifest','local',T.here(s,x.rules.locations.attic),
    'There is movement among the toys. Someone is here.',undefined,true);
}
function release(s,i,rows){
  const m=s.members[s.actor],k=s.actor;
  check(s.owners['remains'+i]===k);
  delete s.owners['remains'+i];
  s.spirits[i]='rested';
  if(s.world.awaitDawn)delete s.world.awaitDawn[i];
  s.delays=s.delays.filter(q=>q.id!=='renew.'+i);
  for(const w of T.actors)if(s.members[w].bound===i+1){
    s.members[w].bound=false;
    effect(rows,'release.'+i,w,[w],'The presence lets go.',undefined,true);
  }
  m.rested=true;
  if(s.spirits.every(v=>v==='rested')){
    for(const id of T.actors)if(s.members[id].status==='alive'){
      s.members[id].inspired=true;
      effect(rows,'inspire',id,[id],'You have inspiration.',undefined,true);
    }
  }
}
function possession(s,x,who,rows){
  let changed=false;
  for(const [i,status]of s.spirits.entries()){
    if(status!=='present'||location(s,x,i)!==s.members[s.actor].place)continue;
    const k=who.find(id=>!s.members[id].bound&&s.members[id].immune[i]<=s.clock);
    if(!k)continue;
    if(require('./session-senses43.cjs').protects(s,k,i)){
      effect(rows,'ward.resist',k,[k],'Your protection prevents possession.');
      continue;
    }
    const result=E.test(s,k,'cha',13,{save:true,rows});
    if(result.success)s.members[k].immune[i]=s.clock+86400;
    else{
      s.members[k].bound=i+1;
      s.spirits[i]='bound';
      changed=true;
    }
    const text=result.success?'You resist the presence.':'You retain control. You cannot willingly leave. '+
      x.rules.reviewed[x.rules.actors[i+2]].conditions.influence;
    effect(rows,'influence.'+i,k,[k],text,result);
  }
  return changed;
}
function interact(s,x,cmd,rows,trigger){
  const k=s.actor,m=s.members[k],p=m.place,key=cmd.key;
  const present=T.here(s,p);
  if(cmd.op==='inspire'){
    check(m.inspired);
    m.useInspiration=!m.useInspiration;
    effect(rows,'inspiration',k,[k],m.useInspiration?'Advantage on your next check or save.':'Inspiration saved.');
    return;
  }
  if(cmd.op==='illuminate'){
    E.ignite(s,k,key);
    effect(rows,'light',k,present,'A light comes on.',{kind:key,until:m.light.until});
    return;
  }
  if(cmd.op==='give'){
    const w=T.other(k);
    check(s.owners[key]===k&&present.includes(w));
    s.owners[key]=w;
    effect(rows,'give.'+key,w,present,s.sheets[w].name+' receives '+x.rules.items[key].label+'.');
    return;
  }
  if(cmd.op==='dismiss'){
    const i=m.bound-1;
    check(i>=0&&s.spirits[i]==='bound');
    const roll=E.test(s,k,'Intimidation',11);
    if(roll.success){
      E.reappear(s,k,i);
    }
    effect(rows,'dismiss.'+i,k,[k],roll.success?'The presence withdraws.':'The presence remains.',roll);
    if(!s.world.returning)E.tick(s,6,rows);
    return;
  }
  const a=x.rules.actions[key];
  const knock=cmd.mode==='knock';
  check(a&&available(s,m,k,key,a,x,knock));
  if(knock)require('./session-powers43.cjs').knock(s,k,E,rows);
  const audience=a.who==='self'?[k]:present.filter(w=>!a.visual||canSee(s,w));
  let result=null;
  if(a.on==='model'||a.on==='appear')appear(s,x,rows);
  if(skill(a)&&!knock){
    result=E.test(s,k,skill(a),a.on==='wait'?10:a.dc,{advantage:a.on==='model'&&m.facts.includes('direction')});
    m.attempts.push(key);
    if(a.minutes)E.tick(s,a.minutes*60,rows);
    if(!result.success){
      if(a.on==='wait'){
        const log=s.npc[a.person]??=[];
        log.push({speaker:k,witnesses:audience.slice(),choice:key,declined:true});
      }
      effect(rows,'attempt.'+key,k,a.on==='wait'?audience:[k],skill(a)+' '+result.total+
        (a.on==='wait'?' · They stay where they are.':' · No success.'),result);
      return;
    }
  }
  if(a.once==='world')s.completed.push(key);
  const line=observed(s,x,key);
  for(const w of audience){
    T.include(s.members[w].facts,key);
    if(line!==a.line)(s.members[w].observations??={})[key]=line;
  }
  if(a.op==='take'){
    s.owners[a.grant]=k;
    s.counts[a.grant]=x.rules.items[a.grant].units;
  }else if(a.grant)s.world[a.grant]=true;
  if(a.person){
    const log=s.npc[a.person]??=[];
    log.push({speaker:k,witnesses:audience.slice(),choice:key});
  }
  effect(rows,'action.'+key,a.once==='world'?'local':k,audience,
    (result?skill(a)+' '+result.total+' · ':'')+line,{actor:k,result},a.once!=='repeat');
  const prior=x.conditions.milestones[0].prior;
  switch(a.on){
    case 'dais':s.world.dais=true;s.world.platform=[k];break;
    case 'wait':case 'vanish':s.world[a.on]=true;break;
    case 'bell':{
      const heard=T.here(s,x.rules.locations.receiver);
      effect(rows,'sound',k,heard,'The bell sounds.',{place:p});break;
    }
    case 'model':
      T.include(s.enabled,prior[1]);
      for(const [id,v]of Object.entries(x.rules.gates)){
        if(['spring','hidden'].includes(v.mode)&&['ground','second','third','attic'].includes(x.rules.rooms[v.fromSide].level))
          T.discover(s,k,id);
      }
      break;
    case 'letter':if(!s.completed.includes('take-letter'))T.include(s.enabled,prior[0]);break;
    case 'rest0':case 'rest1':release(s,+a.on.at(-1),rows);break;
    case 'refuse':
      s.resolution='refusal';
      if(!s.cleared.mound)trigger('mound');
      break;
    case 'wake':trigger('mound');break;
    case 'spirit':case 'swarm':case 'parents':case 'ambush':case 'shadows':trigger(a.on);break;
  }
}
function gate(s,x,cmd,rows,trigger){
  const k=s.actor,m=s.members[k];
  const e=x.inventory.endpoints[cmd.key],g=x.rules.gates[e.route];
  let roll=null;
  const event=T.apply(s,x,{token:cmd.key,op:cmd.mode},canSee,E.trained,(actor,skill,dc,op)=>{
    roll=E.test(s,actor,skill,dc,{advantage:op==='force'&&g.mode==='slab'&&m.equipment.crowbar>0});
    return roll.success;
  });
  if(cmd.mode==='knock')require('./session-powers43.cjs').knock(s,k,E,rows);
  const text={search:'You find an opening.',observe:'You see an open passage.',show:'The opening is now in view.',support:'The support holds.',
    pull:'The opening moves. It needs support.',release:'The opening closes.',signs:'No tracks cross the ground.',
    floor:'An unsafe section breaks the path.',prepare:'You are ready to cross.',lower:'The barrier lowers.'};
  effect(rows,'gate.'+cmd.mode,k,event.who,(roll?roll.skill+' '+roll.total+' · ':'')+
    (event.success?(text[cmd.mode]??'You operate the opening.'):'No success.'),{edge:e.route,roll});
  if(!event.success)return;
  if(cmd.mode==='search'&&g.mode==='access'){
    const q=x.conditions.milestones[0];
    rows.push(...awards.qualify(x.conditions,s.awards,{when:q.when,at:m.place,proof:q.proof,phase:'commit',
      roster:s.members,actor:k,blocked:false,searched:true,facts:s.enabled}));
  }
  if(cmd.mode==='guard')trigger('spirit');
  if(cmd.mode==='contact')trigger('copy');
}
module.exports={available,brief,localOptions,interact,gate,possession,location,carried,sheetInventory,platform,onTop};

// Authored subjects share current actor, normal options, confirmation,
// ability checks, clock, consequences, encounter and receipt writers.
function contextOptions(s,x,push){
  const content=x.content,m=s.members[s.actor],node=content.nodes[m.place];
  if(!node)return;
  for(const id of node.actions){
    const row=content.records.get(id),anchor=node.env.anchors[id];
    if(!content.visible(s,row))continue;
    if(row.op){
      const offer=require('./shared-world/components.cjs').describe(s,content,row);
      push('subject',id,offer.label,offer.verb);
      continue;
    }
    const rule=content.conditions.get(id);
    const verb=rule?.check?'check':row.foe?'fight':anchor.kind==='npc'?'talk':'inspect';
    push('subject',id,row.name+(rule?.check?' · '+rule.check.stat.toUpperCase()+' DC '+rule.check.dc:''),verb);
  }
}
function contextAction(s,x,c,rows,trigger){
  const content=x.content,k=s.actor,m=s.members[k],node=content.nodes[m.place];
  const row=content.records.get(c.key),rule=content.conditions.get(c.key),b=s.journey;
  check(node&&row&&b&&content.visible(s,row));
  if(row.op)return require('./shared-world/components.cjs').resolve(s,content,row,rows,trigger);
  const q=rule?.check,result=q?E.test(s,k,q.stat,q.dc,{rows}):null;
  const success=!result||result.success;
  const effects=success?(rule?.effects??row.effects??[]):rule.failure;
  b.state=content.effects.apply(b.state,{id:'action.'+s.revision,seconds:row.cost,effects});
  T.include(b.used,row.id);
  if(success&&!row.foe)T.include(b.done,row.id);
  E.tick(s,row.cost,rows);
  E.effect(rows,'subject.'+row.id,k,T.here(s,m.place),
    (result?(success?'Success':'Failure')+' · '+result.total+' against '+result.dc+'. ':'')+
    (success?row.text??row.name:row.failure??'The attempt fails.'),result?{check:result}:undefined);
  if(row.foe)trigger('enc-'+row.id);
}
module.exports.contextOptions=contextOptions;
module.exports.contextAction=contextAction;
