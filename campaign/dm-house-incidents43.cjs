'use strict';
const {Characters:C,Hound44}=require('./game-runtime.cjs');
const {check}=require('./rules-expansion/record.cjs');
const {isDeepStrictEqual:eq}=require('node:util');
const T=require('./dm-house-crossings43.cjs');
const E=require('./dm-house-events43.cjs');
const L=require('./dm-house-lifecycle43.cjs');
const powers=require('./session-powers43.cjs');
const bridge=require('./session-focus-bridge.cjs');
const Battle=require('./dm-house-battle43.cjs');
const aid=require('./session-aid43.cjs');
const awards=require('./dm-house-awards43.cjs');
const {effect}=E;
const U=require('./unified-combat.cjs');
const economy=U.ActionEconomy;
const living=s=>T.actors.filter(k=>s.members[k].status==='alive');
function bind(x,world,fixtures=require('./dm-house-fittings43.cjs').bind(x),partialRound=false){
  const prior=require('./dm-house-board43.cjs').bind(x.profiles.profiles.armor);
  const proximity=require('./room-geometry43.cjs').proximity();
  const {rules:r,conditions}=x,locations=r.locations;
  const placement=require('./encounter-placement.cjs');
  const occupies=(danger,place)=>danger.place===place||danger.places?.includes(place);
  const wisdom=require('./dm-house-sources43.cjs').wisdom(x.profiles);
  const perception=require('./dm-house-sources43.cjs').perception(x.profiles);
  const profiles=Object.fromEntries(Object.entries(x.profiles.profiles).map(([id,p])=>{
    // The pinned perception supplement excludes truesight and tremorsense.
    // Keep source references out of gameplay objects.
    const {source,...traits}=perception[id];
    return [id,{...p,...traits,seesThrough:false,wisSave:wisdom[id].save}];
  }));
  Object.assign(profiles,x.content?.profiles);
  const live=require('./spell-build/integration/overnight-exchange-live.cjs');
  const B=Battle.withExchange(live.bind(x.original??x,proximity,profiles));
  check(proximity.edition===r.edition);
  for(const [id,f] of Object.entries(r.fights))check(profiles[id]&&proximity.records[id].source===f.source);
  const revision=E.tag([prior.revision,proximity.inputs,proximity.full,
    Object.values(proximity.records).map(v=>v.trigger)]);
  function defeat(s,rows,who){
    s.ending='Defeat';s.fight=null;s.grouped=false;
    effect(rows,'result','local',who,'The visit ends in defeat.',undefined,true);
  }
  function losses(s,rows,participants){
    for(const id of participants){
      const a=s.sheets[id],m=s.members[id];
      if(!a.hp||m.status==='lost'){
        m.status='lost';s.grouped=false;
        if(m.bound)E.reappear(s,id,m.bound-1);
        if(s.world.rider===id)s.world.rider=null;
        for(const key of ['mound','shadows']){
          const danger=s.npc['active.'+key];
          if(!danger)continue;
          danger.following=danger.following.filter(w=>w!==id);
          if(!danger.following.length&&s.pursuit===key)s.pursuit=null;
        }
        const audience=participants.filter(k=>s.members[k].place===m.place);
        effect(rows,'loss',id,audience,a.name+' has fallen.',undefined,true);
      }
    }
    const remaining=living(s);
    if(!remaining.length){defeat(s,rows,participants);return false}
    if(!remaining.includes(s.actor))s.actor=remaining[0];
    if(participants.some(k=>s.members[k].status==='lost'))complete(s,rows);
    return true;
  }
  // Convert only at a real incident, after the board writer has synchronized
  // HP, equipment and spell payments. No turn starts or ends at this seam.
  function continueArmor(s,f){
    const b=f.board,k=b.active,u=b.units[k],foe=b.units.guardian;
    check(!b.pending&&f.party.includes(k));
    const space=require('./combat-space.cjs');
    f.origins=[space.world(f,foe)];
    f.order=b.order.map(id=>id==='guardian'?'enemies':id);
    f.index=f.order.indexOf(k);f.round=b.round;
    f.used=!u.action;f.bonus=!u.bonus;
    if(u.levelCast)f.actionSpell=true;
    if(u.bonusCast)f.bonusSpell=true;
    f.effects={};
    for(const id of f.party){
      const a=b.units[id];
      f.effects[id]={surprised:false,dodge:a.dodge,frozen:0,poisoned:false,immune:false,
        grab:false,pass:a.successes,fail:a.failures,reacted:!a.reaction};
      if(a.ammoSpent)(f.spentAmmo??={})[id]={...a.ammoSpent};
    }
    f.field={...f.spatial,version:2,footprint:1,speed:profiles.armor.speed,reach:5,behavior:'pursue'};
    delete f.field.foe;delete f.field.parked;
    f.turns={spent:0,reacted:foe.reaction?{}:{0:true},last:{}};
    // The active turn continues. Preserve its speed and earlier Dashes
    // before reconstructing the unspent distance from the tactical copy.
    if(u.lightStep)f.turns.lightStep=u.lightStep;
    if(u.lightDashes)f.turns.lightDashes=u.lightDashes;
    if(foe.memory)f.turns.last[0]=space.world(f,foe.memory);
    if(foe.prone)f.prone={0:true};
    if(u.disengaged)f.turns.disengaged=true;
    // exit normally deducts the final round. This transfer settles zero
    // rounds. Leave the existing field clock and effect deadlines intact.
    L.exit(s,{...f,board:{...b,result:'withdrawal',round:b.round-1}});
    delete f.board;delete f.spatial;delete f.start;
    const base=require('./encounter-turns.cjs').remaining(s,k);
    f.turns.spent=Math.max(0,base-u.move);
    if(u.move>base)f.turns.extra=u.move-base;
  }
  function join(s,id,rows,section){
    const f=s.fight,slot=section?id+'.'+section:id;
    if(!(f.field??f.spatial)?.unified||f.slot===slot||f.groups?.some(g=>g.slot===slot))return;
    const p=profiles[id],active=s.npc['active.'+slot],place=s.members[s.actor].place;
    const candidate={id,slot,place,lead:s.actor,party:f.party,hp:active?.hp?.slice()??Array(p.count).fill(p.hp)};
    if(!placement.begin(s,candidate,p))return;
    if(f.board)continueArmor(s,f);
    f.groups??=[U.roster(f,profiles[f.id])];
    f.groups.push(U.roster(candidate,p,f.hp.length));
    f.hp.push(...candidate.hp);
    f.origins.push(...candidate.origins);
    effect(rows,'encounter.'+slot,'local',f.party,p.label+' joins the fight.',{number:candidate.hp.filter(Boolean).length});
  }
  function settleGroups(s,f,result,rows){
    for(const g of f.groups){
      if(g.retired)continue;
      const {slot,start,count,id}=g,key='active.'+slot,hp=f.hp.slice(start,start+count);
      if(!hp.some(Boolean)){
        g.retired=true;
        if(id!=='children')s.cleared[slot]=true;
      if(x.content?.encounters[id])T.include(s.journey.done,x.content.encounters[id].action);
        delete s.npc[key];
        if(s.pursuit===id)s.pursuit=null;
        for(const k of f.party)if(s.members[k].status==='alive')T.include(s.members[k].facts,'won:'+slot);
        effect(rows,'resolved.'+slot,'local',f.party,g.profile.label+' defeated.',undefined,id!=='children');
      }else if(result&&id!=='children'){
        const origins=f.origins.slice(start,start+count).map((at,i)=>hp[i]?at:null);
        const map=placement.grid(f),places=[...new Set(origins.filter(Boolean).map(at=>map.place(placement.pos(at))))];
        const hunt=id==='mound'||id==='shadows',following=hunt?f.party.filter(k=>s.members[k].status==='alive'):[];
        s.npc[key]={place:places[0],places,hp,origins,following};
        if(id==='armor')s.npc[key].at=origins[0];
        if(following.length)s.pursuit=id;
        effect(rows,'retreat.'+slot,'local',f.party,g.profile.label+' remains.');
      }
    }
  }
  function finish(s,result,rows){
    const f=s.fight;
    if(f.groups)settleGroups(s,f,result,rows);
    if(!result)return;
    const {id,party,place}=f;
    if(f.field?.unified)require('./field-casting.cjs').exit(s);
    s.fight=null;
    s.actor=f.lead;
    if(f.field&&s.grouped&&s.members.hero.place!==s.members.ally.place){
      s.grouped=false;
      delete s.following;
    }
    if(f.board&&result!=='defeat'){
      for(const id of party)if(!s.sheets[id].hp&&s.members[id].status==='alive'&&
        rows.some(row=>row.target===id&&row.cause.startsWith('aid.expired.')))back.settle(s,id,rows);
    }
    if(result==='victory'&&!f.board){
      for(const id of party){
        const a=s.sheets[id];
        if(a.hp||s.members[id].status==='lost')continue;
        const v=f.effects[id];
        back.settle(s,id,rows,v.pass,v.fail);
      }
    }
    if(result==='defeat'){
      for(const k of party)if(!s.sheets[k].hp)s.members[k].status='lost';
    }
    const slot=f.slot,key='active.'+slot;
    if(f.id==='children'){
      for(const [i,hp] of f.hp.entries())if(f.present.includes(i)){
        (s.world.spiritHp??={})[i]=hp;
        if(!hp){
          s.spirits[i]='defeated';
          (s.world.awaitDawn??={})[i]=s.clock;
        }
      }
    }
    if(!losses(s,rows,party))return;
    const surviving=party.filter(id=>s.members[id].status==='alive');
    if(!surviving.length)s.grouped=false;
    if(f.groups){
      if(result==='victory')L.localVictory(s,f);
    }else if(result==='victory'){
      if(id!=='children')s.cleared[slot]=true;
      if(x.content?.encounters[id])T.include(s.journey.done,x.content.encounters[id].action);
      if(!f.board&&id!=='children')L.localVictory(s,f);
      delete s.npc[key];
      if(s.pursuit===id)s.pursuit=null;
      for(const k of surviving)T.include(s.members[k].facts,'won:'+slot);
      effect(rows,'resolved.'+slot,'local',party,'The encounter is over.',undefined,id!=='children');
    }else{
      if(id!=='children'){
        const hunt=id==='mound'||id==='shadows';
        s.npc[key]={place,hp:f.hp,following:hunt?surviving:[]};
        if(f.spatial)s.npc[key].at=require('./combat-space.cjs').world(f,f.board.units.guardian);
        if(f.field){
          // Keep original indices. A casualty never shifts another creature's
          // hit points to a different token on re-entry.
          const map=placement.grid(f),origins=f.origins.map((at,i)=>f.hp[i]?at:null);
          const places=[...new Set(origins.filter(Boolean).map(at=>map.place(placement.pos(at))))];
          check(places.length&&places.every(Boolean));
          Object.assign(s.npc[key],{place:places[0],places,origins});
        }
        if(hunt&&surviving.length)s.pursuit=id;
      }
      effect(rows,'retreat.'+slot,'local',party,'The threat remains. You can retreat.');
    }
    if(f.spent)back.pass(s,rows,f.spent);
  }
  function run(s,cmd,rows,grant=false){
    const f=s.fight,p=profiles[f.id];
    // A roll may belong to someone other than the actor confirming a
    // reaction. Report the actual debit to its owner, never the proposal.
    const funded=f.party.filter(k=>s.sheets[k].resources?.['tides-of-chaos']===1);
    const moved=(f.field??f.spatial)?.unified&&f.party.map(k=>String(s.members[k].position));
    const crossings=s.crossings;
    const beforeOrigins=f.profiles?f.origins.slice():null;
    const beforeHP=f.profiles?f.hp.slice():null;
    let result=f.board?prior.advance(s,cmd,rows):economy.advance(s,p,B,cmd,rows,back.smoke,grant,eq);
    if(!result&&moved&&!f.board?.pending){
      for(const [i,k] of f.party.entries()){
        const m=s.members[k];
        if(String(m.position)===moved[i]||s.actor!==k)continue;
        if(s.crossings!==crossings){
          f.returnable=true;
          const token=m.last&&world.side(m.last)?.reverse;
          if(token&&back.blade(s,world.side(token))){
            if(f.board)continueArmor(s,f);
            back.checkDoor(s,{token,who:[k]},rows);
          }
        }
        if(U.event(s,f,proximity.records,m.position,m.place)==='pit'&&f.board)continueArmor(s,f);
        near(s,m.place,[m.position],rows);
        if(!s.fight)return;
        if(!s.sheets[k].hp&&f.field?.unified){
          result=B.advance(s,f,p,null,rows,back.smoke,true);
          break;
        }
      }
    }
    if(s.campaign&&f.profiles){
      require('./field-effects.cjs').concentration(s,beforeHP);
      if(f.sleep)for(const i of Object.keys(f.sleep))if(beforeHP[i]>f.hp[i])delete f.sleep[i];
      const roster=x.content.encounters[f.id]?.roster;
      const bearer=roster?.findIndex(v=>v.carriesKey);
      if(bearer>=0&&!f.hp[bearer]&&!s.journey.flags.key&&!s.journey.keyDrop)
        s.journey.keyDrop=f.origins[bearer]??beforeOrigins?.[bearer];
      if(f.ignition){
        delete f.ignition;ignite(s,rows);
        if(!f.party.some(k=>s.sheets[k].hp))result='defeat';
        else if(!f.hp.some(Boolean))result='victory';
      }
    }
    const acting=!f.board&&f.effects?.[f.order[f.index]];
    if(!f.board&&acting?.extraTime===true&&f.used&&!f.strikeChoice&&!f.reaction){
      delete acting.extraTime;f.used=false;delete f.actionSpell;
      effect(rows,'mystic.haste',s.actor,f.party,'Borrowed Time · Extra action available.');
    }
    for(const k of funded)if(s.sheets[k].resources['tides-of-chaos']===0)
      effect(rows,'tides.roll',k,[k],'Tides of Chaos · Combat roll · 1 use spent.');
    // Board settlement already bills the final round. Compelled return has
    // its own pass clock. Never bill a suspended attack or an open menu.
    if(partialRound===true&&!f.board&&!s.world.returning&&
      (result==='victory'||result==='withdrawal'))E.tick(s,6,rows);
    finish(s,result,rows);
    // A recipient may be lost or a caster incapacitated before a full
    // round elapses. Never return a stale grant to the next decision.
    if(!f.board&&!s.fight?.board)bridge.expire(s);
  }
  function ghosts(s,place){
    const R=require('./dm-house-rooms43.cjs');
    return [0,1].filter(i=>s.spirits[i]==='present'&&R.location(s,x,i)===place);
  }
  function trigger(s,id,rows,section){
    const slot=section?id+'.'+section:id;
    if(s.cleared[slot]||s.ending)return;
    if(s.fight)return join(s,id,rows,section);
    delete s.ammoSearch;
    // Both encounter readers now carry field concentration on its original clock.
    const p=profiles[id],lead=s.actor,place=s.members[lead].place;
    const party=T.here(s,place);
    check(p&&party.includes(lead));
    if(id==='rats')check(section&&s.world.damage?.includes(section));
    const present=id==='children'?ghosts(s,place):[];
    if(id==='children')check(present.length);
    const hp=id==='children'?[0,1].map(i=>present.includes(i)?s.world.spiritHp?.[i]||p.hp:0):
      s.npc['active.'+slot]?.hp??Array(p.count).fill(p.hp);
    const origins=x.content?.encounters[id]?[]:proximity.records[id].marks.filter(v=>v.role==='printed-X').map(v=>v.at);
    if(origins.length)check(origins.length===p.count);
    const f=s.fight={id,slot,lead,place,party,hp,present,origins,returnable:!!s.members[lead].last||s.world.returning===true};
    const record=x.content?.encounters[id];
    if(record?.members){
      f.profiles=record.members;
      const gear=s.journey.gear??={};
      gear[slot]??=record.roster.map(q=>{
        const weapon=Object.keys(x.content.adventure.source.weapons).find(id=>q[id]);
        return weapon?{weapon,loaded:true,ammo:q.ammo}:null;
      });
      if(!s.npc['active.'+slot])f.hp=record.members.map(q=>q.hp);
    }
    effect(rows,'encounter.'+slot,'local',party,p.label+' · Roll initiative.',{number:hp.filter(Boolean).length});
    require('./session-extended-buffs.cjs').enter(s);
    const ready=L.tidesReady(s,f);
    if(id==='armor'&&party.includes('hero'))prior.create(s,f,rows);
    else {
      if((s.spatial===2||x.content?.encounters[id])&&placement.begin(s,f,p))s.spatial='positioned';
      if(x.content?.encounters[id])check(f.field);
      // Tactical rider offers include voluntary release before unmeasured combat.
      // Walking away and returning to the board keeps the original clock.
      for(const link of s.concentrations||[]){
        if(!party.includes(link.caster)||!['searing-smite','ensnaring-strike','thunderous-smite','hail-of-thorns'].includes(link.spell))continue;
        require('./session-senses43.cjs').endFocus(s,link.caster);
        effect(rows,'focus.release',link.caster,[link.caster],'Released concentration before room combat.');
      }
      B.create(s,f,p,rows);
    }
    for(const k of ready){
      check(s.sheets[k].resources['tides-of-chaos']===0&&!s.members[k].tidesReady);
      effect(rows,'tides.initiative',k,[k],'Tides of Chaos · Initiative · 1 use spent.');
    }
    run(s,null,rows);
  }
  function exits(s){
    const f=s.fight,k=s.actor,m=s.members[k];
    if(!f?.profiles||f.used||f.reaction||f.strikeChoice||f.volley||f.order[f.index]!==k||
       f.party.some(id=>f.effects[id].grab||!s.sheets[id].hp))return [];
    return world.at(m.place).filter(token=>{
      const q=x.content.links[token]?.row,edge=world.side(token);
      return q&&x.content.visible(s,q)&&eq(edge.at,m.position)&&world.plan({...s,fight:null},token);
    });
  }
  function escape(s,token,rows){
    check(exits(s).includes(token));
    s.fight.lead=s.actor;
    finish(s,'withdrawal',rows);E.tick(s,6,rows);
  }
  function options(s,push){
    const f=s.fight;
    for(const token of exits(s))push('go',token,'Withdraw · '+x.content.links[token].label+' · Action','go');
    if(f.field?.unified&&s.members[s.actor].fallen&&!f.reaction)recover(s,push);
    if(f.board)prior.options(s,push);
    else economy.options(s,profiles[f.id],B,push);
  }
  function status(s){
    const f=s.fight,p=profiles[f.id];
    const hp=s.aid?f.board?.units[s.actor]?.hp??aid.read(s,s.actor).hp:s.sheets[s.actor].hp;
    const pet=f.board&&Hound44.tokens(f.board).find(v=>v.owner===s.actor);
    const live=f.hp.filter(Boolean).length;
    let seen=live;
    if(require('./creature-sight.cjs').enabled()){
      if(f.board)seen=prior.seesFoe(s)?1:0;
      else if(f.field)seen=f.hp.filter((hp,i)=>hp&&require('./encounter-turns.cjs').visible(s,s.actor,i)).length;
    }
    const count=seen===live?' · '+live+' remaining':seen?' · '+seen+' visible':'';
    return (seen&&f.groups?'Joined encounter':seen||!live?p.label:'Encounter')+' · Round '+(f.board?.round??f.round)+' · '+s.sheets[s.actor].name+
      ' · '+hp+' HP'+(f.board?prior.status(s):'')+count+(pet?' · Hound '+pet.hp+'/'+pet.maxHp+' HP at '+pet.q+','+pet.r:'');
  }
  const back=require('./dm-house-return43.cjs').bind(x,world,fixtures,losses);
  const {blade}=back;
  const basement=p=>['upper-dungeon','lower-dungeon'].includes(r.rooms[p].level);
  const center=proximity.records.pit.trigger;
  const gap=p=>p===locations.trap;
  const unsafe=q=>eq(q,center);
  function learned(s,k){return s.members[k].facts.includes('gap')}
  function unsafePath(plan){return gap(plan.from)&&plan.paths.some(line=>line.some(unsafe))}
  function obstacle(s,point){
    const k=s.actor,m=s.members[k];
    return gap(m.place)&&unsafe(point)&&(learned(s,k)||s.world.collapse);
  }
  function fall(s,k,rows){
    const m=s.members[k],present=T.here(s,m.place);
    check(!s.world.collapse);
    s.world.collapse=true;
    m.fallen='prone';s.grouped=false;
    for(const v of present)T.include(s.members[v].facts,'gap');
    const damage=B.hurt(s,k,E.die(s,6),'bludgeoning',rows,[[B.total(s,2,10),'piercing']]);
    effect(rows,'collapse','site',present,s.sheets[k].name+' falls through the floor. '+damage+' HP lost.',{damage},true);
    // Initiative still owns death saves and the companion's recovery turn.
    if(!s.fight?.field?.unified){
      back.settle(s,k,rows);
      if(!s.sheets[k].hp)losses(s,rows,[k]);
    }
  }
  // A saved interrupted crossing can leave a stale approach square.
  // Only repair an otherwise empty climb, using the recorded pit and
  // its actual free neighbors. Never force a move onto the companion.
  function climbOrigin(s){
    const m=s.members[s.actor];
    if(!s.world.collapse||!gap(m.place)||unsafe(m.position)||world.steps(s).length)return s;
    return {...s,members:{...s.members,[s.actor]:{...m,position:center}}};
  }
  function recover(s,push){
    const m=s.members[s.actor];
    if(m.fallen==='prone')push('stand',null,'Stand up');
    if(m.fallen==='climb'){
      const origin=climbOrigin(s.fight?.field?.unified?{...s,fight:null}:s);
      const f=s.fight;
      for(const to of world.steps(origin)){
        if(f?.field?.unified&&f.origins.some((at,i)=>f.hp[i]&&at&&
          placement.grid(f).footprint(placement.pos(at),U.field(f,i).footprint).some(q=>eq(placement.world(q),to))))continue;
        push('climb',to,'Climb out · '+direction(origin.members[s.actor].position,to));
      }
    }
  }
  function direction(from,to){return to[1]<from[1]?'north':to[1]>from[1]?'south':to[2]<from[2]?'east':'west'}
  function canCross(s,plan){
    if(T.version()>=5&&plan.who.length===1){
      const buddy=s.members[T.other(s.actor)];
      if(buddy.status==='alive'&&plan.paths[0].some(at=>eq(at,buddy.position))&&
         U.event(s,{},proximity.records,buddy.position,buddy.place))return false;
    }
    return !unsafePath(plan)||!s.world.collapse&&!plan.who.some(k=>learned(s,k));
  }
  function allows(s,e){
    if(s.ending||s.fight)return false;
    const members=T.movers(s);
    if(e.destination===x.inventory.entry&&members.some(k=>s.members[k].bound))return false;
    if(basement(e.origin)&&!basement(e.destination)&&members.some(k=>s.members[k].bound))return false;
    if(basement(e.origin)&&!basement(e.destination)&&s.resolution==='refusal'&&
      !s.cleared.mound&&!s.pursuit)return false;
    return true;
  }
  function permits(s,e,op){return !s.world.returning||!blade(s,e)||op.op==='observe'||op.op==='show'}
  function explore(s,push){
    const k=s.actor,m=s.members[k],p=m.place;
    if(gap(p)&&canSeeHere()){
      if(!learned(s,k)&&!s.world.collapse){
        push('floor',null,'Search the floor','inspect');
        if(!m.attempts.includes('tracks'))push('tracks',null,'Look for tracks · Perception','check');
      }else{
        const across=jumpLanding(s,k);
        if(across)push('jump',across,'Jump the gap · 10 ft');
      }
    }
    function canSeeHere(){return E.canSee(s,k)&&!m.fallen}
    back.actions(s,push);
    if(ghosts(s,p).length)push('encounter','children','Initiate combat · Spirits','tactic');
    for(const [key,danger]of Object.entries(s.npc))if(key.startsWith('active.')&&occupies(danger,p)){
      const slot=key.slice(7);
      push('encounter',slot,'Re-engage · '+profiles[slot.split('.')[0]].label);
    }
    for(const [id,f] of Object.entries(r.fights)){
      if(s.cleared[id])continue;
      if(!s.npc['active.'+id]&&f.at.includes(p)&&f.label&&E.canSee(s,k))push('encounter',id,f.label);
    }
    for(const t of world.at(p)){
      const e=world.side(t);
      if(blade(s,e)&&T.admits(s,x,e,k)&&!s.studied.includes(k+'.'+e.route)&&E.canSee(s,k)){
        const n=m.study?.id===k+'.'+e.route?m.study.rounds:0;
        const label=m.seen.includes(e.destination)?r.rooms[e.destination].name:'Opening '+(world.at(p).indexOf(t)+1);
        push('study',t,'Study · '+label+' · '+n+'/10 rounds','check');
      }
    }
  }
  function nextBank(m){
    if(!m.position||unsafe(m.position))return null;
    return world.at(m.place).map(t=>world.side(t).at).find(q=>
      q&&q.every((n,i)=>n+m.position[i]===2*center[i]));
  }
  function jumpLanding(s,k){
    const a=s.sheets[k],m=s.members[k],w=s.members[T.other(k)];
    if(!gap(m.place)||m.status!=='alive'||!a.hp||m.fallen||!E.canSee(s,k)||
       !(learned(s,k)||s.world.collapse))return null;
    // Standing long jump across a five-foot span. The spell changes the
    // distance, never the ten feet of movement between the two centers.
    const strength=a.scores.str-m.strain;
    const reach=Math.floor(strength*(powers.buff(s,k,'jump')?3:1)/2);
    if(reach<5||C.profile(a).speed<2)return null;
    const across=nextBank(m);
    return across&&!(w.status==='alive'&&eq(w.position,across))?across:null;
  }
  function perform(s,c,rows,grant=false){
    const k=s.actor,m=s.members[k];
    if(c.op==='floor'){
      T.include(m.facts,'gap');
      effect(rows,'floor',k,[k],'The floor conceals a five-foot gap.',undefined,true);
    }else if(c.op==='tracks'){
      const roll=E.test(s,k,'Perception',15);
      m.attempts.push('tracks');
      effect(rows,'tracks',k,[k],roll.success?'There are no tracks here.':'Nothing stands out.',roll,true);
    }else if(c.op==='stand'){
      m.fallen='climb';
      effect(rows,'stand',k,[k],'You regain your footing.');
    }else if(c.op==='climb'||c.op==='jump'){
      if(c.op==='jump'){
        const landing=jumpLanding(s,k);
        check(landing&&eq(landing,c.key));
        T.locate(m,m.place,c.key,null);
      }else{
        const origin=s.fight?.field?.unified?{...s,fight:null,following:false,grouped:false}:s;
        if(climbOrigin(origin)!==origin)T.locate(m,m.place,center,m.facing);
        world.advance(origin,{at:c.key},E.canSee);
        if(s.fight?.field?.unified)s.fight.turns.spent+=20;
        m.fallen=null;
      }
      effect(rows,c.op,k,[k],'You reach firm ground.',{feet:c.op==='climb'?20:10});
    }else if(c.op==='encounter')trigger(s,c.key.split('.')[0],rows,c.key.split('.')[1]);
    else if(c.op==='study')back.study(s,c.key,rows);
    else if(c.op==='wall')back.breach(s,c,rows,trigger,arrive);
    else if(c.op==='pass')effect(rows,'wait',k,[k],'You wait.');
    else{
      check(c.op==='board'||c.op==='battle');
      effect(rows,'turn',s.actor,s.fight.party,c.label+'.');
      run(s,c.key,rows,grant);
    }
  }
  function near(s,p,points,rows,witness){
    if(gap(p)&&points.some(unsafe)){
      if(witness)T.locate(s.members[s.actor],p,center,null);
      fall(s,s.actor,rows);return true;
    }
    if((s.fight?.field??s.fight?.spatial)?.unified){
      for(const q of points){
        const id=U.event(s,s.fight,proximity.records,q,p);
        if(id&&id!=='pit'){trigger(s,id,rows);return true}
      }
      return false;
    }
    for(const id of ['armor','ambush','pack']){
      if(s.cleared[id]||s.npc['active.'+id])continue;
      const reg=proximity.records[id];
      if(!reg.places.includes(p))continue;
      const [floor,x,y]=reg.trigger;
      const inside=q=>q&&q[0]===floor&&Math.max(Math.abs(q[1]-x),Math.abs(q[2]-y))<=(id==='pack'?0:1);
      if(points.some(inside)){
        const approached=s.spatial===2&&witness?.(inside);
        trigger(s,id,rows);
        if(approached)s.spatial='positioned';
        return true;
      }
    }
    return false;
  }
  function arrive(s,plan,rows){
    if(basement(plan.from)&&!basement(plan.to)&&s.resolution==='refusal'&&!s.world.returning&&!s.journey?.outcome){
      back.begin(s,rows,plan.who);
    }
    if(plan.to===x.inventory.entry){
      if(s.resolution&&!s.journey?.outcome)for(const k of plan.who)s.members[k].emerged=true;
      for(const [item,owner]of Object.entries(s.owners)){
        const state=r.items[item].aging;
        if(state==='intact'||!plan.who.includes(owner)||s.world['age.'+item])continue;
        s.world['age.'+item]=state;
        if(state==='rotted')delete s.owners[item];
        effect(rows,'age.'+item,owner,[owner],r.items[item].label+' · '+state+'.',undefined,true);
      }
    }
    for(const k of plan.who)back.settle(s,k,rows);
    if(plan.who.some(k=>!s.sheets[k].hp)){
      losses(s,rows,plan.who);
      if(s.ending||s.members[s.actor].place!==plan.to)return;
    }
    complete(s,rows);
    if(s.ending)return;
    for(const [id,entry]of Object.entries(s.npc)){
      if(!id.startsWith('active.'))continue;
      const [kind,section]=id.slice(7).split('.');
      if(occupies(entry,plan.to)){trigger(s,kind,rows,section);return}
      if(!entry.following?.some(k=>plan.who.includes(k)))continue;
      if(kind==='mound'&&!basement(plan.to)||plan.to===x.inventory.entry){
        entry.following=entry.following.filter(k=>!plan.who.includes(k)&&s.members[k].status==='alive');
        if(!entry.following.length&&s.pursuit===kind)s.pursuit=null;
      }else{
        // A story pursuit advances the entire group into a different room.
        // Retain wounds, but never apply coordinates from the old floor.
        if(entry.place!==plan.from||entry.places?.length>1){
          delete entry.origins;
          delete entry.places;
        }
        entry.place=plan.from;
        effect(rows,'pursuit.'+kind,'local',plan.who,'You hear pursuit behind you.');
      }
    }
    complete(s,rows);
    if(!s.ending)near(s,plan.to,plan.seats,rows);
  }
  function complete(s,rows){
    const k=s.actor,at=x.inventory.entry;
    if(!s.ending&&s.resolution&&!s.journey?.outcome&&living(s).length&&living(s).every(v=>
        s.members[v].place===at&&!s.members[v].bound&&s.members[v].emerged)){
      const q=conditions.milestones[1];
      const clear=s.resolution==='fulfilled'||s.resolution==='refusal'&&s.world.returning&&!s.pursuit;
      if(!clear)return;
      const audience=living(s);
      rows.push(...awards.qualify(conditions,s.awards,{when:q.when,at,proof:q.proof,
        phase:'commit',roster:s.members,actor:k,blocked:false,crossed:true,returnClear:true,
        facts:[q.prior[s.resolution==='fulfilled'?0:1]]}));
      s.ending=audience.length===1?'One survivor':'Escaped';
      effect(rows,'result','local',audience,'The visit is complete.',undefined,true);
      return;
    }
  }
  function settleAid(s,rows){
    // A recovery can itself advance the second character's deadline.
    while(!s.fight&&s.aidRecovery&&!s.ending){
      const affected=Object.keys(s.aidRecovery);
      delete s.aidRecovery;
      for(const k of affected){
        if(s.sheets[k].hp||rows.some(r=>r.cause==='loss'&&r.target===k))continue;
        if(s.members[k].status==='alive')back.settle(s,k,rows);
        if(!s.sheets[k].hp&&!losses(s,rows,[k]))return;
      }
    }
  }
  function ignite(s,rows){
    const b=s.journey,{powder}=x.content.adventure.source.pack.components;
    if(b.flags[powder.spent])return;
    const place=s.campaign+'-'+powder.area,who=T.here(s,place);
    check(who.length);
    b.flags[powder.spent]=true;
    for(const k of who)if(s.members[k].light?.kind!=='magic')s.members[k].light=null;
    const amount=B.total(s,...powder.damage,0);
    effect(rows,'ignition','local',who,'The powder ignites · '+amount+' fire damage.');
    const f=s.fight;
    if(f)for(const [i,hp] of f.hp.entries()){
      if(!hp||f.origins[i]?.[0]!==s.members[who[0]].position[0])continue;
      const p=U.profile(f,profiles[f.id],i);
      const saved=E.die(s)+p.dex>=powder.dc;
      f.hp[i]=Math.max(0,hp-(saved?Math.floor(amount/2):amount));
      if(!f.hp[i])f.origins[i]=null;
    }
    for(const k of who){
      if(!s.sheets[k].hp)continue;
      const save=E.test(s,k,'dex',powder.dc,{save:true,rows});
      const loss=B.hurt(s,k,amount,'fire',rows,[],{save:'dex',half:true,saved:save.success});
      effect(rows,'blast',k,who,s.sheets[k].name+' · '+loss+' HP lost.',{check:save});
      if(!s.fight&&!s.sheets[k].hp)back.settle(s,k,rows);
    }
    if(!s.fight)losses(s,rows,who);
  }
  function environment(s,c,rows){
    const b=s.journey,place=s.members[s.actor].place,id=b.rosters[place];
    const {pack}=x.content.adventure.source;
    const volatile=place===s.campaign+'-'+pack.components.powder.area;
    const burning=T.here(s,place).some(k=>s.members[k].light&&s.members[k].light.kind!=='magic');
    if(volatile&&burning&&!s.fight&&!s.cleared[id])trigger(s,id,rows);
    if(volatile&&burning){
      ignite(s,rows);
      if(s.fight&&!s.fight.hp.some(Boolean))finish(s,'victory',rows);
    }
    if(!s.fight&&!s.ending&&id&&!s.cleared[id]&&place===x.content.adventure.start&&!b.flags.sneak&&c.op==='step'){
      const at=s.members[s.actor].position,record=x.content.encounters[id];
      if(record.origins.some(q=>Math.max(Math.abs(q[1]-at[1]),Math.abs(q[2]-at[2]))<=1))
        trigger(s,id,rows);
    }
    if(!s.fight&&!s.ending&&id&&!s.cleared[id]&&
      (volatile||c.op==='go'&&(s.npc['active.'+id]||place===x.content.adventure.start)))
      trigger(s,id,rows);
  }
  return {escape,ignite,environment,back,revision,options,areaAim:prior.areaAim,status,trigger,explore,permits,allows,perform,arrive,near,recover,obstacle,canCross,settleAid,
    safeSeat:(s,q)=>!gap(s.members[s.actor].place)||!unsafe(q)};
}
module.exports={bind,ActionEconomy:economy};
