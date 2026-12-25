// Offline, paired campaign. Only the desktop resolves choices and stores state.
// This service has no provider, generic command interpreter or network listener.
'use strict';
const path=require('node:path');
const {randomBytes}=require('node:crypto');
const {gzipSync}=require('node:zlib');
const {Area:A,DMLink:L,Characters:C,Tactics}=require('./game-runtime.cjs');
const sight=require('./creature-sight.cjs');
const powers=require('./session-powers43.cjs');
const kit=require('./session-kit43.cjs');
const {valid,keys}=A;
const {mailbox}=require('./dm-desktop.cjs');
const journal=require('./session-journal40.cjs');
const rulePreferences=require('./session-rule-preferences.cjs');
const OptionalRules=require('../game/optional-rules.js');
const {file,zeroTier}=require('./reply-limits.cjs');
const effects=require('./session-effects43.cjs');

// Absence of the discriminator is the legacy format. Never reinterpret a
// new, unsupported or malformed creator version as the original party.
function generation(value){
  if(value==null||!Object.hasOwn(value,'creator'))return 0;
  valid(value.creator===1||value.creator===2);
  return value.creator;
}

// House hashes the complete offer, including its label. Decorate only the
// phone's copy of this exact decision so saved heads and choice IDs replay.
function boardFocus(s,view){
  const b=s.fight?.board,p=s.pending;
  if(!b||view.actor!==s.actor||p?.op!=='board'||view.actions.length!==2)return;
  const u=b.units[view.actor],reaction=b.pending;
  if(u?.profile?.creator!==2||(!u.focus&&!u.fieldFocus))return;
  // Only trusted House spell intents. A reaction belongs to the responder,
  // which need not be the active unit. Declining never casts.
  let aim;
  if(reaction){
    if(reaction.actorId!==u.id||p.key.kind!=='react'||p.key.accept!==true)return;
    if(reaction.kind==='poker-three')aim=p.key.aim;
    else if(['shield','missile-shield','hellish-rebuke','counterspell','feather-fall','absorb-elements','silvery-barbs'].includes(reaction.kind))
      aim={action:reaction.kind==='missile-shield'?'shield':reaction.kind};
  }else if(b.active===u.id&&p.key.kind==='act')aim=p.key.aim;
  if(!aim)return;
  const {SpellPractice,CreatorCasting43:casting}=require('./game-runtime.cjs');
  const id=aim.action,spell=SpellPractice.get(id,u.profile);
  // Drawing and selecting do not end Witch Bolt. Storing an action
  // spell or paying Force a Card spends the action that would sustain it.
  const store=!reaction&&id?.startsWith('card-store-')&&p.label.endsWith(' · Action');
  const force=!reaction&&/^card-force-\d+$/.test(id)&&p.label.endsWith(' · Action · 1 use');
  const packAction=(store||force)&&u.cards&&u.action&&u.focus==='witch-bolt';
  if(!spell&&!packAction)return;
  let old=packAction?'Witch Bolt':Tactics.replacedFocus(u,id);
  // Also warn on guaranteed loss caused by a non-concentration cast.
  // Kitty and Ace in the Hole consume an action even for a bonus spell.
  if(!old&&u.focus==='witch-bolt'&&!reaction&&u.action&&
     (u.kittyFrom||u.cardChoice?.ace||spell.action!=='Bonus action'))old='Witch Bolt';
  if(!old&&u.focus==='invisibility'&&u.invisible&&u.focusTarget===u.id&&!u.focusSecond)
    old='Invisibility';
  if(!old&&u.focus==='true-strike'&&casting.studied(b,u,b.units[u.focusTarget])&&
     (id==='green-flame-blade'?(aim.targets?.[0]??aim.target)===u.focusTarget:
       (aim.targets||[aim.target]).includes(u.focusTarget))&&
     // Split damage and weapon cantrips bypass damageRow but still attack.
     (['fire-bolt','ray-of-frost','scorching-ray','jims-magic-missile','chaos-bolt','ice-knife','booming-blade','green-flame-blade'].includes(id)||u.profile.bonusSpell===spell||
       ['ranged','melee'].includes(casting.damageRow(id)?.[3])))old='True Strike';
  if(!old)return;
  const confirm=view.actions.find(a=>a.verb==='confirm'),cancel=view.actions.find(a=>a.verb==='cancel');
  if(!cancel||!confirm)return;
  const prefix='Confirm · ';
  const [shown]=require('./session-spell-preview.cjs').present(s,[{op:'confirm',label:prefix+p.label}]);
  if(confirm.label!==shown.label)return;
  const start='Replace '+old+(packAction?' · ':' · Cast ');
  const full=start+shown.label.slice(prefix.length);
  if(Buffer.byteLength(full)<=192)confirm.label=full;
  else{
    // Never truncate a card, cost, target or name at the byte boundary.
    // The descriptive line belongs to this decision, not the saved offer.
    view.text=(view.text?view.text+'\n':'')+shown.label.slice(prefix.length);
    confirm.label=start+(packAction?(store?'Store spell':'Force a Card'):spell.name);
  }
  cancel.label='Keep '+old;
}

// Preference changes leave the gameplay cursor intact, but invalidate old
// offers. The first revision retains the ordinary gameplay stamp.
const decision=require('./decision-stamp.cjs');

// The encounter owns its own squares and initiative. Never position a
// miniature from the exploration map or a grouped foe's initial mark.
// Presentation only. Never mint an offer for a blocked power.
function availability(combat,s,view,scene,grid){
  if(view.pending||view.aiming||combat.reaction||combat.active!==s.actor||!combat.end)return;
  const f=s.fight,b=f.board,k=s.actor,u=b?.units[k],a=s.sheets[k],blocked=[];
  const labels=view.actions.map(x=>x.label);
  const absent=name=>!labels.some(x=>x===name||x.startsWith(name+' · '));
  if(b&&grid){
    const offered=new Set(scene.actions.map(x=>x.target?.aim?.action));
    for(const act of require('./game-runtime.cjs').createTactics(grid).actions(b)){
      if(offered.has(act.id)||['move','end'].includes(act.id)||act.mode==='move')continue;
      if(act.reason||act.mode!=='instant')blocked.push({name:act.label,reason:act.reason||'No valid target in reach or sight.'});
    }
  }
  if(!b){
    const normalize=x=>x.toLowerCase().replace(/[^a-z0-9]/g,'');
    const visible=labels.map(normalize);
    for(const id of new Set([...(a.cantrips||[]),...(a.prepared||[])])){
      if(typeof id!=='string'||visible.some(x=>x.includes(normalize(id))))continue;
      const name=id.split('-').map(w=>w.charAt(0).toUpperCase()+w.slice(1)).join(' ');
      blocked.push({name,reason:C.house43?.inactiveSpell?.(id)?'This spell is not implemented in this version.':f.used?'Action spent or no eligible use this turn.':
        'No legal cast offered here. Check targets, range and spell slots.'});
    }
  }
  const profile=u?.profile??(a.cls==='mystic'?C.profile(a):null);
  const psi=profile?.mystic;
  if(psi){
    const spent=u?!u.action:f.used,bonus=u?!u.bonus:f.bonus;
    const left=(u??a).resources.psi;
    const names={'exp-soul-harvest':'Soul Harvest','exp-soul-grip':'Soul Grip','exp-borrowed-time':'Borrowed Time',
      'exp-twist-of-fate':'Twist of Fate','exp-future-sight':'Future Sight','exp-exaltation':'Exaltation',
      'exp-restore-memory':'Restore Memory','exp-psionic-fists':'Psionic Fists'};
    if(a.subclass==='unbound'&&a.level<3&&psi.learning.disciplines.includes('exp-soul-reaper'))
      blocked.push({name:'Soul Harvest',reason:'Unbound requires level 3 to spend psi.'});
    for(const entry of psi.powers)for(const id of entry.supported){
      if(id==='focus')continue;
      const name=names[id]??id.replace(/^exp-/,'').split('-').map(w=>w[0].toUpperCase()+w.slice(1)).join(' ');
      if(!absent(name)||blocked.some(x=>x.name===name)||scene.actions.some(x=>x.target?.mode===id))continue;
      const isBonus=['exp-vitality-transfer','exp-moonlight','exp-soul-grip','soothing-presence','exp-borrowed-time','frozen-sanctuary'].includes(id);
      const min=id==='exp-repeat-energy-drain'?0:psi.learning.talents.includes(id)?0:['exp-energy-burst','exp-solar-flare'].includes(id)?5:['exp-vitality-transfer','exp-moonlight','exp-soul-grip','exp-twist-of-fate','exp-future-sight','frozen-sanctuary'].includes(id)?3:1;
      const reason=id==='exp-future-sight'?'Requires a reaction trigger.':
        id==='exp-soul-grip'&&b?'Pull unavailable on this battlefield.':
        (isBonus?bonus:spent)?(isBonus?'Bonus action spent.':'Action spent.'):
        left<min?'Requires '+min+' psi.':id==='exp-soul-harvest'?'Requires a visible enemy within 60 ft.':'No eligible target or trigger this turn.';
      blocked.push({name,reason});
    }
  }
  if(blocked.length)combat.unavailable=blocked;
}
// Reasons are display-only and use the same profile and retained equipment
// as the sheet. Never transfer the active actor's conditions to their peer.
function unavailable(state,v,dm){
  const s=state.play,rows=[],phase=v.encounter?'combat':'exploration';
  for(const [actor,h] of [[v.actor,v.sheet],[v.actor==='hero'?'ally':'hero',v.companion?.sheet]]){
    if(h?.creator!==2||s.members[actor].status!=='alive')continue;
    const a=s.sheets[actor],p=C.profile(a),active=actor===v.actor;
    const norm=id=>id.toLowerCase().replaceAll(' ','-');
    const title=id=>id.replace(/^exp-/,'').replaceAll('-',' ').replace(/\b[a-z]/g,c=>c.toUpperCase());
    const reported=new Set();
    function add(id,reason){
      if(!reason||reported.has(id))return;
      reported.add(id);
      rows.push({actor,id,label:a.name+' · '+title(id),phase,reason});
    }
    for(const key of [...h.prepared,...h.cantrips,...(h.innate??[])]){
      const id=norm(key);
      if(C.house43.inactiveSpell(id))add(id,'This spell is not implemented in this version.');
    }
    for(const key of h.rituals??[]){
      const id=norm(key);
      if(C.house43.inactiveSpell(id,true))add('ritual-'+id,'This ritual is not implemented in this version.');
    }
    if(active)for(const row of v.combat?.unavailable??[])add(norm(row.name),row.reason);
    for(const id of h.features)if(C.house43.inactive(id,a.subclass))add(id,'Not implemented for this character.');
    for(const {id,left} of h.counters){
      if(C.house43.inactive(id,a.subclass))add(id,'Not implemented for this character.');
      else if(left===0)add(id,'No uses remaining.');
      else if(id==='arcane-recovery'||id==='natural-recovery'){
        const book=id==='arcane-recovery'?' with your spellbook':'';
        add(id,'After a short rest'+book+', choose spent slots totaling up to '+Math.ceil(a.level/2)+' spell levels.');
      }
    }
    const equipped={...a,inventory:dm.carried?.(state,actor)??a.inventory};
    for(const key of [...h.prepared,...h.cantrips,...(h.rituals??[]),...(h.innate??[])]){
      const id=norm(key);
      add(id,C.house43.missingGear(equipped,id).join('. '));
    }
    if(active&&p.mystic&&!v.pending&&!v.paused&&!v.encounter&&!v.outcome){
      for(const entry of p.mystic.powers)for(const id of entry.supported){
        if(id==='focus'||v.actions.some(a=>a.label.toLowerCase().includes(title(id).toLowerCase())))continue;
        add(id,'No exploration action or eligible trigger at this decision.');
      }
    }
  }
  return rows;
}
function combatProjection(s,scene,view,head,prefs,grid){
  const f=s.fight,b=f.board,actor=s.actor,live=sight.enabled();
  valid(scene.head===head&&scene.play===s.play&&scene.actor===actor&&actor===view.actor&&
    scene.combat&&view.encounter&&!scene.paused&&!scene.concluded&&scene.pending===view.pending&&
    s.revision===view.revision&&view.stamp===decision(L.digest([s.play,s.revision,head]),prefs?.revision));
  if(f.field){
    const combat=require('./encounter-projection.cjs').project(s,scene,view,head,prefs,grid);
    availability(combat,s,view,scene);
    return combat;
  }
  const order=(b??f).order.slice(),active=b?b.active:order[f.index],round=(b??f).round;
  const enemy=b?'guardian':'enemies';
  valid(f.party.includes(actor)&&order.includes(active)&&order.includes(actor)&&order.includes(enemy)&&
    order.length===new Set(order).size&&order.every(id=>id===enemy||
      (id==='hero'||id==='ally')&&f.party.includes(id)));
  const units=[],moves=[],targets=[];
  const combat={v:1,round,active,order,units,moves,targets};
  // A turn change can switch personal floor origins. A shared scene key
  // lets the phone keep only matching, previously drawn static scenery.
  const witness=s.members?.[actor];
  if(witness&&view.together&&view.frame?.floor&&f.party.length===2)
    combat.scenery=L.digest([s.play,witness.place,witness.facts||[],witness.discoveries||[]]);
  const title=view.text.split(' · Round ')[0];
  if(b){
    if(f.spatial||live)grid=require('./combat-space.cjs').grid(f,grid,s);
    // A responder can differ from the unit whose turn is interrupted.
    valid((b.pending?.actorId??active)===actor&&grid.id===b.map&&grid.revision===b.mapVersion);
    if(b.pending&&b.pending.kind!=='tie')combat.reaction=true;
    const viewer=b.units[actor],seen=p=>viewer.hp>0&&grid.sight(b,viewer,p).visible;
    const cells=grid.cells.filter(c=>!c.block&&seen(c)).map(c=>[c.q,c.r]);
    if(cells.length)combat.grid={cells};
    for(const id of order){
      const u=b.units[id],foe=id===enemy;
      const unit={id,name:foe?title:u.name,side:foe?'enemy':'party'};
      const visible=!u.dead&&(live?id===actor||grid.perceives(b,viewer,u):seen(u));
      if(live&&!visible&&id!==actor){
        if(id===active){
          combat.active='unseen';
          units.push({id:'unseen',name:'Unseen participant',side:unit.side,anonymous:true});
        }
        continue;
      }
      if(!foe||visible)Object.assign(unit,{role:u.cls,hp:u.hp,max:u.maxHp});
      if(visible)Object.assign(unit,{q:u.q,r:u.r});
      if(!foe&&active===id&&!b.pending)unit.move=u.move;
      units.push(unit);
    }
  }else{
    if(f.reaction)combat.reaction=true;
    for(const id of order){
      if(id===enemy){units.push({id,name:title,side:'enemy'});continue}
      if(live&&id!==actor&&!sight.partyVisible(s,actor,id)){
        if(id===active){
          combat.active='unseen';
          units.push({id:'unseen',side:'party',name:'Unseen participant',anonymous:true});
        }
        continue;
      }
      const health=id===actor?view.sheet:view.companion;
      const {name,cls}=s.sheets[id];
      units.push({id,name,role:cls,side:'party',...(health?{hp:health.hp,max:health.max}:{})});
    }
  }
  if(live)combat.order=units.map(u=>u.id);
  // Match semantic intents to this exact decision. The public data contains
  // opaque IDs already on the page, never a reusable command or raw key.
  valid(scene.actions.length===view.actions.length);
  scene.actions.forEach(({op,target:key,id,verb},i)=>{
    valid(view.actions[i].id===id&&view.actions[i].verb===verb);
    if(view.pending||verb!=='tactic')return;
    if(b&&op==='board'&&key.kind==='psi'){
      if(key.mode!=='psychic-focus'&&units.some(u=>u.id===key.target&&u.q!==undefined))
        targets.push({id,unit:key.target});
    }else if(b&&op==='board'&&key.kind==='act'){
      const aim=key.aim;
      if(aim.action==='end')combat.end=id;
      else if(aim.action==='move'){
        const {q,r}=aim.cell;
        if(f.spatial||combat.grid?.cells.some(([x,y])=>x===q&&y===r))moves.push({q,r,id});
      }else{
        const unit=aim.target??(new Set(aim.targets).size===1?aim.targets[0]:null);
        if(units.some(u=>u.id===unit&&u.q!==undefined))targets.push({unit,id});
      }
    }else if(!b&&op==='battle'){
      if(key.action==='end')combat.end=id;
      else if(Number.isInteger(key.key)&&f.hp[key.key]>0)targets.push({unit:enemy,id});
      else if(f.party.includes(key.key)&&key.key!==actor&&(!live||combat.order.includes(key.key)))targets.push({unit:key.key,id});
    }
  });
  if(b&&(f.spatial||view.frame?.floor)){
    const locate=view.frame?.floor&&require('./connected-floors.cjs').combatPoints(s,view.frame.floor);
    const space=require('./combat-space.cjs');
    for(const row of [...units,...moves]){
      if(row.anonymous)continue;
      const origin=row.side==='party'?b.units[row.id]:row;
      const point=locate?.(space.world(f,origin));
      if(point)row.point=point;
      else if(live&&row.side)row.offMap=true;
      delete row.q;delete row.r;
    }
    delete combat.grid;
    combat.positioned=true;
  }
  if(live&&b&&!b.pending&&!view.pending&&active===actor&&combat.end){
    const foe=units.find(u=>u.id===enemy),viewer=b.units[actor];
    if(foe&&!targets.some(t=>t.unit===enemy))
      foe.unavailable=!viewer.action?'Action spent':!grid.sight(b,viewer,b.units[enemy]).clear?
        'No clear line':'No legal attack in reach';
  }
  availability(combat,s,view,scene,grid);
  return combat;
}

function reader(store,dm,world,policy){
  const {Characters:C,AreaPlay:P,Tactics}=require('./game-runtime.cjs');
  const active=dm.ruleEffects===1;
  const starting=s=>active?Object.fromEntries(Object.entries(s.initialRules?.values??{})
    .filter(([key])=>key==='carry'||key==='racialFeat')):undefined;
  const area=dm.catalog(),creator=generation(area.heroes);
  let encounterGrid;
  const growth=creator===2&&['steps','resolve','member'].some(k=>typeof dm[k]==='function');
  if(growth)valid(['steps','resolve','member'].every(k=>typeof dm[k]==='function')&&L.hex(dm.rules));
  // A durable receipt and its award record always share a single snapshot.
  // Regenerate the ledger from the trusted replay before accepting any grant.
  function verifyEffects(state,play,revision,saved){
    const api=effects.bind({play,edition:dm.revision,rules:dm.rules},header=>dm.resolve(state,header));
    const steps=dm.steps(state);
    valid(Array.isArray(steps)&&steps.length===revision&&(!revision||steps.at(-1).head===dm.head(state)));
    const ledger=saved===undefined?api.rebuild(steps):api.restore(saved,steps);
    for(const id of ['hero','ally']){
      const member=dm.member(state,id),earned=ledger.actors[id];
      valid(member.id===id&&member.creator===2&&member.level===earned.level);
      const {ally,...hero}=state.play.partyBuild;
      const original=id==='hero'?hero:ally;
      valid(Object.keys(original).every(k=>A.canonical(original[k])===A.canonical(member[k])));
      const claims=ledger.events.filter(e=>e.kind==='claim'&&e.target===id).map(e=>e.data);
      valid(A.canonical(claims)===A.canonical(member.advances||[]));
      C.validate(member);
    }
    return ledger;
  }
  let recent=null;
  function checkParty(draft,values){
    valid(generation(draft)===creator);
    if(creator){
      valid(P.canBuild(area,draft,values));
    }else if(draft!==null){
      keys(draft,'cls name origin background scores skills kit prepared');
      C.starting(draft,'hero');
    }
  }
  function checkpoint(play,state,draft,revision){
    // A fresh state may still be in the DM's replay cache. Refuse any
    // transition a cold reader could not load or finish, before writing.
    const p=state.play,b=state.battle;
    valid(p.history.length===p.revision&&p.revision<=A.maxHistory);
    valid(p.revision<A.maxHistory||!p.pending&&!p.trip);
    if(b){
      valid(b.commands.length<=A.maxHistory&&b.board.history.length<=3500);
      const pending=b.review||b.board.walk||b.board.battle;
      valid(!pending||b.commands.length<A.maxHistory&&b.board.history.length<3500);
    }
    return {play,adapter:dm.revision,head:dm.head(state),state,draft,
      ...(growth?{effects:verifyEffects(state,play,revision)}:{})};
  }
  function inspect(play,record,prefs){
    const s=record.snapshot;
    valid(s.play===play&&s.adapter===dm.revision);
    if(Object.hasOwn(s,'initialRules'))
      valid(A.canonical(s.initialRules)===A.canonical(OptionalRules.normalize(s.initialRules)));
    valid(generation(s.draft)===creator);
    // Always read the journal. Only reuse an immutable replay when every
    // byte of its source matches. A restart or changed snapshot replays.
    const source=JSON.stringify(s.state),draft=creator?A.canonical(s.draft):null;
    if(creator===2&&recent?.draft!==draft)checkParty(s.draft,starting(s));
    let state=dm.restore(recent?.source===source?recent.state:s.state,s.head);
    valid(state.play.play===play);
    if(active)valid(A.canonical(state.play.creationRules)===A.canonical(starting(s)));
    if(creator)valid(draft===A.canonical(state.play.partyBuild));
    valid(Object.hasOwn(s,'effects')===growth);
    if(growth)verifyEffects(state,play,record.revision,s.effects);
    if(Object.isFrozen(state))recent={source,state,draft};
    if(active&&dm.psiState)state=dm.psiState(state,!!prefs?.values.triplePsi,!!prefs?.values.tripleMoxie);
    const v=active&&prefs?.values.quickRitual===true?dm.view(state,1):dm.view(state);
    valid(v.head===s.head&&s.head===dm.head(state)&&Array.isArray(v.actions));
    if(creator===2){
      const offers=v.actions.filter(action=>action.verb==='advance');
      valid(!offers.length||growth&&offers.length===1&&!v.paused&&!v.pending&&!v.outcome&&
        !state.battle?.active&&!state.play.fight&&s.effects.actors[v.actor].pending&&dm.member(state,v.actor).hp>0);
    }
    return {state,v};
  }
  function sheet(state,actor,shared=false){
    const board=state.battle?.board;
    const hero=board?.actors[actor]??(growth?dm.member(state,actor):P.character(area,actor,state.play));
    const unit=board?.battle?.units[actor]??(growth?state.play.fight?.board?.units?.[actor]:null);
    const active=unit??hero;
    if(creator===2)valid(hero.id===actor&&hero.creator===creator);
    const p=C.profile(hero);
    const expertise=creator===2?hero.expertise:p.expertise;
    const carried=creator===2&&growth&&dm.carried?dm.carried(state,actor):hero.inventory;
    const extra={};
    if(creator===2){
      // A local consequence may remove a grant without changing the draft.
      // A projection can only omit rows belonging to this character.
      const retained=new Set(carried.map(row=>row.id));
      valid(retained.size===carried.length&&carried.every(row=>hero.inventory.some(
        item=>item.id===row.id&&A.canonical(item)===A.canonical(row))));
      const {supplies,loose,spent}=kit.account(carried,state.play.members?.[actor]?.equipment);
      let load=(unit?.profile?.loadHundredths??p.loadHundredths)-spent;
      const fees=state.play.members?.[actor]?.jimPaid??0;
      valid(Number.isSafeInteger(fees)&&fees>=0&&fees%100===0&&fees<=p.copper);
      load-=2*(fees/100);
      const blessed=state.play.members?.[actor]?.blessedVials;
      if(blessed){
        supplies.push('Holy water from Ceremony × '+blessed);
        load+=100*blessed;
      }
      for(const row of hero.inventory)if(!retained.has(row.id))load-=row.quantity*(row.weightHundredths||0);
      const items=[],worn=[];
      const primary=unit?Tactics.primary(unit):hero.loadout?p.primary:null;
      const second=unit?unit.secondWeapon:hero.loadout?.secondWeapon;
      const guard=carried.find(x=>x.equipped&&['shield','wood-shield'].includes(x.type))??
        carried.find(x=>['shield','wood-shield'].includes(x.type));
      for(const row of carried){
        if(loose.has(row.id))continue;
        let equipped=Number(row.equipped);
        if(primary&&p.attacks.some(w=>w.id===row.type))
          equipped=Number(primary.id===row.type)+Number(second===row.type);
        if(primary&&guard===row)equipped=Number(unit?.shieldWorn??p.shield);
        valid(equipped>=0&&equipped<=row.quantity);
        if(equipped)worn.push(row.name+(equipped>1?' × '+equipped:''));
        const quantity=row.quantity-equipped;
        if(!quantity)continue;
        const max=p.ammoMax?.[row.type];
        if(max){
          const left=active.ammo?.[row.type]??max;
          if(left)items.push(left+' '+row.name.replace(/^\d+ /,''));
        }else items.push(row.name+(quantity>1?' × '+quantity:''));
      }
      valid(Number.isSafeInteger(load)&&load>=0);
      const remaining={...(active.resources??hero.resources),'second-wind':active.wind,'action-surge':active.surge,'arcane-recovery':hero.recovery};
      const counters=Object.entries(p.resourceLimits).map(([id,row])=>({
        id,left:remaining[id],max:row.max
      }));
      // Transfer board-owned timers to the same label formatter as field
      // effects, without changing the board or showing each name twice.
      const timed=dm.ruleEffects===1&&state.play.fight?.board&&unit?.buffs?.filter(b=>b.left>0);
      const field=timed?.length?{...state.play,buffs:[...(state.play.buffs||[]),...timed]}:state.play;
      let statusUnit=timed?.length?{...unit,buffs:unit.buffs.filter(b=>!timed.includes(b))}:unit;
      if(shared&&statusUnit)statusUnit={...statusUnit,cards:null,held:null,tidesPlan:null};
      if(state.play.campaign){
        const src=require('./shared-world/index.cjs').catalog().adventure.source;
        Object.assign(extra,require('./shared-world/components.cjs').summary(state.play,src,actor));
      }
      Object.assign(extra,{creator:2,origin:hero.origin,subclass:p.subclass,cantrips:hero.cantrips,
        rituals:p.rituals,innate:p.innate,
        features:p.features,hitDice:hero.hitDice,hitDie:p.hitDie,maxSlots:p.maxSlots,counters,
        copper:p.copper-fees,loadHundredths:load,capacity:p.capacity,carried:items,equipment:worn,supplies,
        effects:[...powers.describe(field,actor,shared),...(statusUnit?Tactics.status(statusUnit):[]),
          ...(hero.cardTemp?[hero.cardTemp+' temporary HP · Euchre']:[]),
          ...(hero.pugilist?.tempHp?[hero.pugilist.tempHp+' temporary HP · Pugilist']:[]),
          ...(hero.pugilist?.hound?['Hound · '+hero.pugilist.hound.hp+' HP']:[])],
        max:Math.max(0,p.maxHp-(state.play.members?.[actor]?.drain||0)),ac:unit?Tactics.ac(unit):powers.armor(state.play,actor,p)});
      if(state.play.aid){
        const health=require('./session-aid43.cjs').read(state.play,actor);
        extra.hp=unit?.hp??health.hp;
        extra.max=unit?.maxHp??health.maxHp;
        if(health.bonus)extra.effects.push(require('./session-extended-buffs.cjs').aidLabel(state.play,health));
      }
    }
    return {level:hero.level,hp:active.hp,max:p.maxHp,ac:p.ac,
      ...extra,
      slots:active.slots.slice(),skills:p.trained.map(name=>hero.creator?
        name+' '+(p.skills[name]>=0?'+':'')+p.skills[name]+(expertise.includes(name)?' · Expertise':''):name),
      ...(hero.creator?{scores:hero.scores,languages:p.languages,background:hero.background,
        speed:p.speed*5+(creator===2&&(unit?.buffs?.some(row=>row.spell==='longstrider')||powers.buff(state.play,actor,'longstrider'))?10:0),
        tools:creator===2?p.toolNames.map((name,i)=>name+(expertise.includes(p.tools[i])||p.tools[i]==='cards'&&p.features.includes('misdirection')?' · Expertise':'')):
          hero.cls==='rogue'?['Thieves’ tools'+(expertise.includes('thieves')?' · Expertise':'')]:[]}:{}),
      equipment:extra.equipment??carried.filter(x=>x.equipped).map(x=>x.name),
      prepared:hero.prepared.map(x=>x.replaceAll('-',' '))};
  }
  function showLoad(sheet,load){
    sheet.carry=load;
    sheet.loadHundredths=load.load;
    sheet.capacity=load.limit===null?null:load.limit/100;
  }
  function preview(play,record,width,graphics,before,orbit,limits,stride=false,routine=false,prefs){
    const floor=orbit===2&&limits===zeroTier&&growth;
    if(floor)orbit=true;
    const {state,v}=inspect(play,record,prefs);
    const {revision,snapshot:s}=record;
    function log(view){
      if(floor&&dm.gameLog){
        const budget=limits.session-A.size(JSON.stringify(view))-8192;
        if(budget>0){
          const groups=dm.gameLog(state,record.incremental?revision-1:0,budget);
          if(groups.length)view.gameLog=groups;
        }
      }
      return view;
    }
    // An intermediate step still goes through the normal commit, observation
    // and fresh-offer checks. Only rendering and the full page can be skipped.
    if(stride&&floor&&world?.stride&&!v.paused&&!v.pending&&!v.outcome&&
       !state.battle?.active&&!state.play.fight){
      try{
        const stepReceipt=world.stride(state,v);
        if(stepReceipt){
          const result={revision,stamp:decision(L.digest([play,revision,v.head]),prefs?.revision),actor:v.actor,stepReceipt,
            actions:v.actions.filter(a=>a.verb==='step').map(({id,label,verb})=>({id,label,verb}))};
          if(result.actions.length<=512&&A.size(JSON.stringify(result))<=limits.session)return log(result);
        }
      }catch{/* Return the full view if a short receipt is unavailable. */}
    }
    let room=null;
    try{if(!v.paused)room=world?.present(state,orbit===true&&growth?{width,orbit:true}:{width},limits)}catch{
      // Fail closed on all visuals. The independently authenticated reader
      // and its current offers still work without the optional projection.
    }
    if(room)valid(room.head===v.head&&room.actor===v.actor);
    // No catalog, source keys, private scene, seed, transcript or state on the wire.
    const result={revision,stamp:decision(L.digest([play,revision,v.head]),prefs?.revision),
      place:v.place,text:v.text,actor:v.actor,pending:v.pending,
      name:v.name,role:v.role,other:v.other,grouped:v.grouped,together:v.together,
      encounter:!!state.battle?.active||!!(growth&&state.play.fight),paused:!!v.paused,sheet:sheet(state,v.actor),
      people:v.people,items:v.items,bag:v.bag,facts:v.facts,outcome:v.outcome,
      journal:v.journal.map(r=>r.line),
      ...(v.adventure?{adventure:v.adventure}:{}),
      ...(v.contentNeeded?{contentNeeded:v.contentNeeded}:{}),
      actions:v.actions.map(({id,label,verb,exterior,passageKey,atSite,threshold})=>({id,label,verb,...(threshold?{threshold}:{}),...(exterior?{exterior:true}:{}),...(passageKey?{passageKey,atSite}:{})})),
      frame:room?.frame??null,chart:room?.chart??null};
    valid(new Set(result.actions.map(a=>a.id)).size===result.actions.length);
    if(floor&&v.inventoryActions?.length)result.inventoryActions=v.inventoryActions;
    if(dm.volley&&state.play.fight?.volley&&!v.pending&&!v.paused){
      const aiming=dm.volley(state);
      if(aiming?.cancel)result.aiming=aiming;
    }
    if(dm.areaAim&&state.play.fight?.board&&!v.pending&&!v.paused){
      const area=dm.areaAim(state);
      if(area?.groups.length)result.areaAim=area;
    }
    if(active&&prefs){
      result.ruleEffects=1;
      const {load,choices}=dm.carry(state,prefs.values.carry);
      showLoad(result.sheet,load);
      for(const a of result.actions)if(choices[a.id])a.carry=choices[a.id];
    }
    if(active&&routine&&dm.rollers){
      for(const {id,display,atThreshold} of dm.rollers(state)){
        const a=result.actions.find(a=>a.id===id);
        if(!a)continue;
        a.rollers=display;
        // A witnessed check at this threshold can reuse the chooser.
        // Never put a check into the movement or passage authority.
        const chart=result.chart?.chart;
        if(atThreshold&&chart&&limits===zeroTier){
          const links=chart.floors.find(f=>f.id===chart.floor)?.links;
          const {q,r}=chart.active;
          if(links&&links.length<64&&!links.some(l=>l.id===id||l.q===q&&l.r===r))
            links.push({q,r,id,kind:'door',label:a.label});
        }
      }
    }
    if(routine&&dm.routine){
      const ids=new Set(dm.routine(state));
      for(const a of result.actions)if(ids.has(a.id))a.routine=true;
    }
    if(growth&&v.pending){
      const detail=active&&require('./session-spell-preview.cjs').pendingDetail?.(state.play,result);
      if(detail)result.text+='\nPreview · '+detail;
      boardFocus(state.play,result);
    }
    if(growth&&v.actions.some(action=>action.verb==='advance')){
      // The phone needs the current build to preview dependent options. Omit
      // personal notes, the other character, private events and live balances.
      const member=dm.member(state,v.actor);
      const {name,cls,origin,background,ability,picks}=member;
      const clean=Object.fromEntries(Object.entries(picks).map(([k,x])=>[k,k.startsWith('note-')?['']:x]));
      result.advance={...(state.play.ending?{visitComplete:true}:{}),...(active?{creationRules:state.play.creationRules}:{}),
        draft:{creator:2,name,cls,origin,background,ability,picks:clean},
        advances:member.advances||[],preparedAt:member.preparedAt||1};
    }
    // Only the current ZeroTier House reader can replace the observed tiles.
    // Keep the original frame when sight, assets or current controls disagree.
    if(limits===zeroTier&&growth&&room?.chart&&world.furnished){
      try{
        const prepare=floor&&graphics===true&&before?
          require('./magic-map-reply.cjs').begin(result,state,before,dm):undefined;
        result.frame=world.furnished(state,room,result,width,floor?2:orbit===true,prepare)??result.frame;
      }catch{/* Keep the existing map and choices on a failed enhancement. */}
    }
    // A missing or oversized projection should never strand an otherwise
    // legal decision. Text options still carry exactly the same action IDs.
    // Reserve room for the normal view and the current magic cue first.
    const mesh=result.frame?.orbit,picks=result.frame?.picks;
    if(picks)delete result.frame.picks;
    if(mesh)delete result.frame.orbit;
    if(A.size(JSON.stringify(result))>limits.session){
      result.frame=null;
      if(result.text!==v.text&&A.size(JSON.stringify(result))>limits.session)result.text=v.text;
    }
    if(v.paused)valid(!v.actions.length&&!v.pending&&!v.outcome);
    valid(A.size(JSON.stringify(result))<=limits.session&&result.actions.length<=512);
    // Only a negotiated client receives visuals. They are optional and
    // projected after the full, ordinary view has passed its size checks.
    if(graphics===true&&growth){
      try{require('./magic-session.cjs').attach(result,state,before,dm,limits)}catch{}
    }
    if(mesh&&result.frame&&orbit===true){
      result.frame.orbit=mesh;
      if(A.size(JSON.stringify(result))>limits.session)delete result.frame.orbit;
      else if(picks){
        result.frame.picks=picks;
        if(A.size(JSON.stringify(result))>limits.session)delete result.frame.picks;
      }
    }
    if(floor&&result.magic&&result.frame?.orbit)
      require('./magic-map-reply.cjs').observe(result,state,before,dm);
    else if(floor&&before&&result.encounter&&result.magic?.events?.length)
      require('./magic-map-reply.cjs').combat(result,state,before,dm,width);
    // A full modern reply can show the other character even across rooms.
    // Project only display fields, never a second observation or choices.
    // Reserve space for preferences and late cues without displacing the map.
    const peer=v.actor==='hero'?'ally':'hero';
    const concealed=floor&&sight.enabled()&&state.play.members?.[peer]?.status==='alive'&&
      !sight.partyVisible(state.play,v.actor,peer);
    if(concealed)result.other=null;
    if(floor&&!concealed)try{
      const other=peer,shown=sheet(state,other,true);
      if(active&&prefs&&dm.memberLoad)showLoad(shown,dm.memberLoad(state,other,prefs.values.carry));
      const companion={hp:shown.hp,max:shown.max,role:state.play.sheets[other].cls,sheet:shown};
      if(sight.enabled()&&!result.encounter&&!v.paused&&!v.outcome&&result.frame?.floor&&
         result.frame.walk?.party.length===1){
        const point=require('./connected-floors.cjs').companionPoint(state.play,result.frame.floor);
        if(point)companion.point=point;
      }
      if(A.size(JSON.stringify({...result,companion,rulePreferences:prefs}))+2048<=limits.session)
        result.companion=companion;
    }catch{/* A failed secondary sheet cannot block the active player's turn. */}
    if(floor&&state.play.fight&&!v.paused&&!v.outcome)try{
      if(state.play.fight.board&&!encounterGrid){
        const map=require('./house-board-data.cjs').map();
        encounterGrid=require('./game-runtime.cjs').Square.map(map).get(map.encounter.floor);
      }
      const combat=combatProjection(state.play,dm.scene(state),result,v.head,prefs,encounterGrid);
      if(sight.enabled()&&state.play.fight.board?.order.includes(peer)&&!combat.order.includes(peer)){
        delete result.companion;
        result.other=null;
      }
      if(A.size(JSON.stringify({...result,combat,rulePreferences:prefs}))+2048<=limits.session)
        result.combat=combat;
    }catch{/* The ordinary encounter choices are always available. */}
    if(floor&&growth){
      if(dm.unlit?.(state)&&!result.encounter)result.dark=true;
      result.unavailable=unavailable(state,result,dm);
    }
    return log(result);
  }
  function handle(q,current,graphics,orbit,limits,beforeCreate,stride,routine=false,rolls=false,recover=null,prefs,guard){
    const {op,play,width}=q;
    valid(L.hex(play,32)&&[320,390].includes(width));
    const base='op play width';
    if(op==='new'){
      keys(q,base+' draft','optionalRules campaign');
      if(Object.hasOwn(q,'campaign'))valid(active&&q.campaign==='mine');
      const draft=q.draft;
      const initialRules=Object.hasOwn(q,'optionalRules')?OptionalRules.normalize(q.optionalRules):null;
      const creationRules=starting({initialRules});
      checkParty(draft,creationRules);
      policy?.checkParty(draft,creationRules);
      const state=dm.start({play,seed:randomBytes(4).readUInt32BE(),...(draft?{partyBuild:draft}:{}),
        ...(active?{creationRules}:{}),...(q.campaign?{campaign:q.campaign}:{})});
      valid(state.play.campaign===q.campaign);
      const snapshot=checkpoint(play,state,draft,0);
      if(initialRules)snapshot.initialRules=initialRules;
      const view=preview(play,{snapshot,revision:0},width,graphics,null,orbit,limits,false,routine,prefs);
      // Persist the initial selection first. A crash before journal creation
      // can only leave an inert orphan under this unguessable play ID.
      store.create(play,snapshot,beforeCreate?()=>beforeCreate(snapshot):undefined);
      return view;
    }
    const dice=rolls&&growth;
    const retry=dice&&current.revision>0&&(op==='resume'?recover:q.operation);
    const received=retry&&L.hex(retry,32)&&store.hasReceipt(play,current.revision,retry);
    if(op==='resume'||received&&op==='choose'){
      if(op==='resume')keys(q,base);
      const result=preview(play,current,width,graphics,null,orbit,limits,false,routine,prefs);
      if(dice){
        const {state}=inspect(play,current);
        require('./roll-public.cjs').present(result,state,received);
        if(op==='choose'){
          keys(q,base+' stamp choice operation');
          const previous=dm.steps(state).at(-2);
          valid(result.rollResult&&previous&&q.choice===state.play.history.at(-1).id&&
            q.stamp===decision(L.digest([play,current.revision-1,previous.head]),prefs?.revision));
        }
      }
      return result;
    }
    valid(op==='choose');
    keys(q,base+' stamp choice operation',growth?'advance':'');
    const {state,v}=inspect(play,current,prefs);
    valid(L.hex(q.operation,32)&&q.stamp===decision(L.digest([play,current.revision,v.head]),prefs?.revision));
    const selected=v.actions.filter(a=>a.id===q.choice);
    valid(typeof q.choice==='string'&&(selected.length===1||
      !selected.length&&active&&routine&&dm.rollers?.(state).some(p=>p.display.choice===q.choice)));
    // Raw desktop choices cannot initiate grid travel. Batches arrive
    // through the journal engine, which validates each recorded landing.
    if(!v.pending&&!state.play.fight){
      valid(selected[0]?.verb!=='step'&&(selected[0]?.verb!=='go'||selected[0].exterior===true));
    }
    const claim=growth&&selected[0]?.verb==='advance';
    valid(Object.hasOwn(q,'advance')===claim);
    if(claim){
      valid(q.advance?.level===current.snapshot.effects.actors[v.actor].pending.level);
      const member=dm.member(state,v.actor);
      C.growth.apply(member,q.advance,state.play.awards?.members?.[v.actor]);
      policy?.checkAdvance(member,q.advance);
    }
    if(active){
      const action=dm.carry(state,prefs?.values.carry).choices[q.choice];
      if(action)valid(prefs&&!action.blocked);
    }
    const direct=routine&&dm.routine?.(state).includes(q.choice);
    const next=dm.choose(state,{head:v.head,id:q.choice,...(claim?{advance:q.advance}:{}),
      ...(active&&prefs?.values.quickRitual===true?{quickRitual:1}:{}),
      ...(active&&prefs?.values.extendedBuffs===true?{extendedBuffs:1}:{}),
      ...(active&&prefs?.values.triplePsi?{triplePsi:1}:{}),
      ...(active&&prefs?.values.tripleMoxie?{tripleMoxie:1}:{}),
      ...(active&&prefs?.values.houseLevels===true?{houseLevels:1}:{}),
      ...(direct?{routine:1}:{}),...(active&&prefs?.values.carry?{carry:prefs.values.carry}:{})});
    const snapshot=checkpoint(play,next,current.snapshot.draft,current.revision+1);
    if(Object.hasOwn(current.snapshot,'initialRules'))snapshot.initialRules=current.snapshot.initialRules;
    if(growth){
      const history=current.snapshot.effects.events,events=snapshot.effects.events;
      const prior=effects.bind({play,edition:dm.revision,rules:dm.rules},header=>dm.resolve(next,header));
      prior.restore(current.snapshot.effects,dm.steps(next).slice(0,-1));
      const claims=events.slice(history.length).filter(e=>e.kind==='claim');
      valid(claims.length===Number(claim));
      if(claim)valid(claims[0].target===v.actor&&A.canonical(claims[0].data)===A.canonical(q.advance));
    }
    valid(snapshot.head!==v.head);
    const confirmed=state.play.pending&&v.actions.some(a=>a.id===q.choice&&a.verb==='confirm');
    const step=stride===true&&v.actions.some(a=>a.id===q.choice&&a.verb==='step');
    const view=preview(play,{snapshot,revision:current.revision+1,incremental:true},width,graphics,confirmed?state.play:null,orbit,limits,step,routine,prefs);
    if(dice)require('./roll-public.cjs').present(view,next,confirmed);
    store.commit(play,current.revision,q.operation,snapshot,guard);
    if(active&&limits===zeroTier&&!step&&!view.stepReceipt)try{
      const speech=dm.speech?.(state,next,view);
      if(speech&&A.size(JSON.stringify({...view,speech,rulePreferences:prefs}))+2048<=limits.session)
        view.speech=speech;
    }catch{/* A missing performance must never invalidate a committed reply. */}
    return view;
  }
  // Host-only read. Do not expose an inspect command or create preferences
  // on an Ask. Cache only the projection of the verified frozen state.
  let observed;
  function dmSnapshot(play,record,routine,prefs){
    if(!growth)return null;
    const {state}=inspect(play,record,prefs);
    const revision=prefs?.revision;
    if(observed?.state===state&&observed.routine===routine&&observed.revision===revision)return observed.evidence;
    // Capture the scoped stamp before evidence is issued. A copy would
    // lose the host identity check used when selecting an answer.
    const evidence=require('./dm-reasoning/evidence.cjs').snapshot(dm,state,routine,prefs);
    if(Object.isFrozen(state))observed={state,evidence,routine,revision};
    return evidence;
  }
  return {creator,active,handle,dmSnapshot,warm:id=>recent?.state.play.play===id,clear:()=>{recent=null;observed=null}};
}

function open(directory,dm,world,policy=dm.ruleEffects===1?C.house43:undefined){
  const store=journal.open(directory),editions=new Map(),starts=new Map();
  // A preferences failure must not make an existing gameplay journal unreadable.
  let preferences=null;
  try{preferences=rulePreferences.open(directory)}catch{}
  try{
    const r=reader(store,dm,world,policy);
    valid(L.hex(dm.revision));
    editions.set(dm.revision,r);
    starts.set(r.creator,r);
  }catch(error){preferences?.close();store.close();throw error}
  const baseline=record=>record.snapshot.initialRules??OptionalRules.defaults();
  function attach(view,values,limits){
    view.rulePreferences=values;
    if(A.size(JSON.stringify(view))>limits.session)view.frame=null;
    valid(A.size(JSON.stringify(view))<=limits.session);
    return view;
  }
  function handle(q,graphics=false,orbit=false,limits=file,stride=false,routine=false,rolls=false,recover=null){
    // Selected only by the desktop transport, never by a field of q.
    valid(limits===file||limits===zeroTier);
    routine=limits===zeroTier&&routine===true;
    rolls=limits===zeroTier&&rolls===true;
    valid(recover===null||rolls&&q?.op==='resume'&&L.hex(recover,32));
    if(q?.op==='rules-capability'){
      keys(q,'op');
      return {rules:preferences?1:0};
    }
    valid(L.hex(q.play,32));
    if(q.op==='rules'){
      keys(q,'op play width stamp revision operation values');
      valid(preferences&&[320,390].includes(q.width)&&L.hex(q.operation,32));
      return store.withCurrent(q.play,current=>{
        const r=editions.get(current.snapshot.adapter);
        valid(r);
        const view=r.handle({op:'resume',play:q.play,width:q.width},current,graphics,orbit,limits,undefined,false,routine);
        valid(q.stamp===decision(view.stamp,r.active?q.revision:0)&&!view.pending&&!view.encounter&&!view.paused);
        preferences.ensure(q.play,baseline(current));
        const values=preferences.change(q.play,q.revision,q.operation,{v:1,values:q.values});
        const updated=r.active?r.handle({op:'resume',play:q.play,width:q.width},current,
          graphics,orbit,limits,undefined,false,routine,false,null,values):view;
        return attach(updated,values,limits);
      });
    }
    // Don't create a play with requested initial choices if they cannot be stored.
    if(q.op==='new'&&Object.hasOwn(q,'optionalRules'))valid(preferences);
    // Select an existing play by its persisted edition alone. Requests
    // cannot override a saved party or interpret old decisions as new.
    const record=q.op==='new'?null:store.read(q.play);
    const r=record?editions.get(record.snapshot.adapter):starts.get(generation(q.draft));
    valid(r);
    const beforeCreate=q.op==='new'&&preferences?snapshot=>
      preferences.prepare(q.play,baseline({snapshot})):undefined;
    let prefs;
    if(r.active&&preferences){
      if(record){
        try{prefs=preferences.ensure(q.play,baseline(record))}catch{/* Resume without optional controls. */}
      }else prefs={...OptionalRules.normalize(q.optionalRules??OptionalRules.defaults()),revision:0};
    }
    // Recheck under the same journal write lock used for changes in rules.
    const guard=prefs&&record?()=>valid(preferences.ensure(q.play,baseline(record)).revision===prefs.revision):undefined;
    const view=r.handle(q,record,graphics,orbit,limits,beforeCreate,stride,routine,rolls,recover,prefs,guard);
    if(r.active)return prefs?attach(view,prefs,limits):view;
    if(preferences){
      try{
        const saved=record??store.read(q.play);
        return attach(view,preferences.ensure(q.play,baseline(saved)),limits);
      }catch(error){
        // A non-default starting request must be recovered by resume if the
        // preferences commit failed after the game journal was created.
        if(q.op==='new'&&Object.hasOwn(q,'optionalRules'))throw error;
      }
    }
    return view;
  }
  function longResume(q){
    if(q?.op!=='resume'||!L.hex(q.play,32))return false;
    const s=store.read(q.play).snapshot;
    const r=editions.get(s.adapter);
    valid(r);
    if(r.warm(q.play))return false;
    const b=s.state.battle;
    return b?.commands.length>300||b?.board.history.length>200||
      (generation(s.draft)===2&&s.state.play.revision>150);
  }
  function dmSnapshot(play,routine=false){
    valid(L.hex(play,32));
    const record=store.read(play);
    const r=editions.get(record.snapshot.adapter);
    const prefs=r?.active&&preferences?preferences.ensure(play,baseline(record)):undefined;
    return r?.dmSnapshot(play,record,routine===true,prefs)??null;
  }
  return {handle,longResume,dmSnapshot,hasReceipt:store.hasReceipt,bookmarks:()=>store.bookmarks(),get ruleEffects(){return !!preferences&&starts.get(2)?.active===true},get rules(){return !!preferences},close:()=>{
    for(const r of editions.values())r.clear();
    preferences?.close();
    store.close();
  }};
}

// The Android document bridge caps each encrypted file at 8192 characters.
// A read-only continuation can retrieve only the active response's next page.
function serve({box,key,session,recover=null}){
  valid(recover===null||L.hex(recover,32));
  let closed=false,reading=false,last='',pair='',pages=null;
  async function send(value){
    const body=await L.seal(key,'reply',value);
    if(!closed)box.write(body);
  }
  function part(id,n){
    valid(pages&&pages.next===n&&n<pages.count);
    const {token,count,data,compressed}=pages;
    pages.next++;
    if(pages.next===count)pages=null;
    return send({kind:'page',id,token,n,count,compressed,data:data.slice(n*5200,(n+1)*5200)});
  }
  async function poll(){
    if(closed||reading)return;
    reading=true;
    try{
      const body=box.read();
      if(!body||body===last)return;
      last=body;
      const q=await L.open(key,'ask',body);
      if(closed||!L.hex(q?.id,40))return;
      const {id}=q;
      if(q.kind==='campaign-pair'){
        keys(q,'kind id version');valid(q.version===1);
        pages=null;pair=L.token();
        return await send({kind:'campaign-ready',version:1,id,pair,...(recover?{recover}:{})});
      }
      if(!pair||q.pair!==pair)return;
      if(q.kind==='more'){
        keys(q,'kind id pair token n');
        valid(pages&&q.token===pages.token);
        return await part(id,q.n);
      }
      if(q.kind!=='campaign')return;
      keys(q,'kind id pair request gzip');
      pages=null;
      let view;
      try{
        if(session.longResume?.(q.request))await send({kind:'replaying',id});
        if(closed)return;
        view=session.handle(q.request);
      }catch{
        return await send({kind:'unavailable',id});
      }
      const raw=Buffer.from(JSON.stringify(view));
      const compressed=q.gzip===true&&raw.length>3700;
      const data=(compressed?gzipSync(raw):raw).toString('base64');
      pages={next:0,token:L.token(),count:Math.ceil(data.length/5200),data,compressed};
      await part(id,0);
    }catch{/* Bad or partially written mail never authorizes a command. */}
    finally{reading=false}
  }
  return {poll,close(){closed=true;pages=null;pair='';session.close()}};
}

// Only the current House can accept an intent. Older data revisions enter
// through its authenticated history reader, never a second game process.
function openCampaigns(directory,house,policy){
  valid(house&&generation(house.catalog().heroes)===2);
  return open(directory,house,require('./room-house43.cjs').open(house),policy);
}
function openPlaytest(directory){
  valid(C.house43);
  return openCampaigns(directory,require('./dm-house43.cjs').open(),C.house43);
}

async function main(args){
  valid(process.stdin.isTTY&&process.stdout.isTTY);
  let directory=path.resolve(__dirname,'../private/phone-campaigns');
  if(args[0]==='--journal'){
    valid(/^recovered-[a-z0-9][a-z0-9_-]{0,55}$/.test(args[1]));
    directory=path.resolve(__dirname,'../private',args[1]);
    journal.ownerOnly(directory,true);
    journal.ownerOnly(path.join(directory,'sessions.sqlite3'));
    args=args.slice(2);
  }
  if(args.length===1&&args[0]==='--list'){
    const store=journal.open(directory);
    try{
      const choices=store.bookmarks();
      if(!choices.length)console.log('No campaigns saved yet.');
      choices.forEach(({revision},i)=>console.log('Campaign '+(i+1)+' · '+revision+' decisions'));
    }finally{store.close()}
    return;
  }
  valid(args[0]==='--folder'&&(args.length===2||args.length===4&&args[2]==='--recover'&&/^[1-9][0-9]*$/.test(args[3])));
  const box=mailbox(args[1]);
  const session=openPlaytest(directory);
  let recover=null;
  if(args.length===4){
    recover=session.bookmarks()[Number(args[3])-1]?.id;
    valid(L.hex(recover,32));
    session.handle({op:'resume',width:320,play:recover});
    console.log('Offering recovery of campaign '+args[3]+' to this paired phone.');
  }
  const code=randomBytes(16).toString('hex');
  const service=serve({box,key:await L.pairing(code),session,recover});
  console.log('Offline campaign • Adventures → Campaign → Link desktop');
  console.log('Temporary pairing code  '+code.match(/.{4}/g).join('-'));
  console.log('Select the DM folder. Keep this terminal open. Ctrl+C disconnects.');
  const timer=setInterval(service.poll,250);
  function close(){clearInterval(timer);service.close()}
  process.once('SIGINT',close);process.once('SIGTERM',close);process.once('SIGHUP',close);
}
if(require.main===module)main(process.argv.slice(2)).catch(()=>{
  console.error('Offline campaign unavailable. Check the local campaign, shared folder and desktop runtime.');
  process.exitCode=1;
});
module.exports={open,serve,openCampaigns,openPlaytest,combatProjection};
