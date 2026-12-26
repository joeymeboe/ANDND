'use strict';
// Existing boards replay on the original landing. New fights bind actual
// exploration squares and surveyed links to the same tactical resolver.
// The active party's actual sheets, resources, initiative and decisions are
// authoritative. The tactical writer owns its own roll stream and reactions.
const {Square:S,createTactics,CreatorCasting43:casting}=require('./game-runtime.cjs');
const {check}=require('./rules-expansion/record.cjs');
const E=require('./dm-house-events43.cjs');
const space=require('./combat-space.cjs');
const T=require('./dm-house-crossings43.cjs');
const L=require('./dm-house-lifecycle43.cjs');
const focus=require('./session-focus-bridge.cjs');
const aid=require('./session-aid43.cjs');
// The rows array identifies the committed receipt without changing its
// contents or digest. Do not retain boards or serialize presentation data.
const visuals=new WeakMap();
function witnessed(rows,actor){
  return (visuals.get(rows)||[]).filter(r=>r.viewer===actor);
}
// Keep exact field deadlines in the House. The tactical copy is only
// responsible for rolls, replacement and loss while participants act.
const involved=(f,row)=>f.party.includes(row.caster)||f.party.includes(row.target)||row.targets?.some(t=>f.party.includes(t));
function carried(s,f){
  focus.expire(s);
  const field=[...(s.checkAids||[]),...(s.senses||[]),...(s.psiAuras||[])].filter(row=>involved(f,row))
    .map(({until,...row})=>({...row,seconds:until-s.clock}));
  for(const row of s.concentrations||[]){
    if(row.wardSlot===undefined||!involved(f,row))continue;
    check(row.targets.length===1&&!row.waiting);
    const {caster,wardSlot}=row;
    let seconds=row.left*6-(row.seconds||0);
    // Several opponents can act before the field clock is settled.
    // Project the earliest certain collapse of an absent caster, so
    // even their first attack after that boundary uses the correct AC.
    if(!f.party.includes(caster)&&s.aid){
      const {bonus,hp}=aid.read(s,caster);
      if(hp<=bonus)for(const {target,until} of s.aid.sources){
        if(target!==caster||until-s.clock>=seconds)continue;
        const after={...s,aid:{...s.aid,sources:s.aid.sources.filter(r=>r.until>until)}};
        if(hp<=bonus-aid.read(after,caster).bonus)seconds=until-s.clock;
      }
    }
    field.push({id:row.spell,caster,target:row.targets[0],wardSlot,seconds});
  }
  return field;
}
function committed(b){
  const p=b.pending;
  if(!['relentless-endurance','absorb-elements'].includes(p?.kind))return b.rolls.length;
  const held=b.sequence-p.answers.length;
  const at=b.rolls.findIndex(r=>r.command>=held);
  return at<0?b.rolls.length:at;
}
function reconcile(s,f,from,rows){
  const b=f.board;
  for(const key of ['checkAids','senses','psiAuras','concentrations']){
    if(!s[key])continue;
    const left=s[key].filter(row=>{
      const ward=key==='concentrations';
      if(!involved(f,row)||ward&&row.wardSlot===undefined)return true;
      const live=b.units[row.caster]?.fieldFocus??b.waitingAid;
      return live?.caster===row.caster&&(ward?
        live.id===row.spell&&live.target===row.targets[0]&&live.wardSlot===row.wardSlot:
        live.id===row.id&&live.target===row.target);
    });
    if(left.length)s[key]=left;else delete s[key];
  }
  // A waiting caster can fall when a timed Aid expires off the board.
  // Its expired field link cannot continue supplying armor to a unit.
  const waiting=b.waitingAid;
  if(waiting?.wardSlot&&!s.concentrations?.some(r=>r.caster===waiting.caster&&r.wardSlot)){
    delete b.units[waiting.target].fieldWard;
    delete b.waitingAid;
  }
  focus.expire(s);
  // No receipt for dice still held behind an Endurance response. Only
  // the recipient gets the bonus, with no identity or location of a giver.
  for(const r of b.rolls.slice(from,committed(b))){
    if(r.kind!=='guidance'&&r.kind!=='resistance')continue;
    const init=r.kind==='guidance';
    E.effect(rows,init?'guidance.initiative':'resistance.save',r.actorId,[r.actorId],
      (init?'Guidance':'Resistance')+' · +'+r.value+(init?' initiative.':' on your save.'),{bonus:r.value});
  }
}
function bind(armor){
  const psi=require('./mystic10/n89-board.cjs');
  const doc=require('./house-board-data.cjs').map();
  const m=S.map(doc),floor=doc.encounter.floor,grid=m.get(floor);
  const [q,r]=grid.links[0].from;
  const [fq,fr]=doc.encounter.at,foe={q:fq,r:fr};
  const secondary=grid.cells.find(c=>!c.block&&grid.distance(c,{q,r})===5&&grid.distance(c,foe)>0);
  function engine(f,observer,s){
    const scene={floor,positions:f.start,foe:f.spatial?.foe??foe};
    const map=space.grid(f,m.adapter(scene),s,f.board?.active);
    // Mirror the field reader's command marker only when expanded
    // reactions could change the recorded turn.
    if(s)map.currentReactions=()=>require('./field-casting.cjs').current(s);
    if(Number.isInteger(armor?.intSave))map.armorIntSave=armor.intSave;
    return createTactics(map,observer,s&&psi.bind(s,armor));
  }
  function sync(s,f){
    for(const k of f.party){
      // Absolute cumulative spend is idempotent when a paused step resumes.
      const u=f.board.units[k];
      if(u.jimPaid!==undefined){
        const prior=s.members[k].jimPaid??0;
        check(Number.isSafeInteger(u.jimPaid)&&u.jimPaid%100===0&&u.jimPaid>=prior&&
          u.jimPaid<=prior+100&&u.jimPaid<=u.profile.copper);
        if(u.jimPaid!==prior){
          check(u.profile.prepared.includes('jims-magic-missile')&&u.cls==='wizard');
          s.members[k].jimPaid=u.jimPaid;
        }
      }
      if(u.resources?.moxie>0)delete s.sheets[k].moxieDebt;
      L.sync(s.sheets[k],f.board.units[k],s.members[k],s);
      psi.sync(s,k,f.board.units[k]);
    }
  }
  function create(s,f,rows=[]){
    check(f.party.includes('hero'));
    const ids=f.party,lead=ids[0];
    if(s.spatial){space.begin(s,f);s.spatial='started'}
    else{
      f.start={[lead]:{q,r}};
      if(ids.length>1)f.start[ids[1]]={q:secondary.q,r:secondary.r};
    }
    // A waiting caster can attest a carried inspiration. Only the present
    // IDs enter initiative or receive tactical commands.
    const incoming=L.enter(s,f);
    // Only this armor board can recover its paid, non-concentration ground.
    // Restore the remaining clock, never another cast or a fresh onset save.
    if(s.armorGrease){
      let rest=s.armorGrease.filter(r=>r.until>s.clock);
      if(f.spatial&&rest.length){
        // A prior withdrawal can predate connected combat. Project only
        // still-reachable ground and recalculate its current clipped footprint.
        const mapped=space.grid(f,grid);
        rest=rest.flatMap(row=>{
          const anchor=s.npc['active.'+f.slot]?.at?row.anchor:space.legacyPoint(row.anchor);
          if(!mapped.walkable(anchor))return [];
          const aim={action:row.id,cell:anchor};
          const cells=mapped.cells.filter(p=>casting.areaCell(mapped,{units:{}},null,aim,p))
            .map(p=>p.q+','+p.r);
          return [{...row,anchor,cells}];
        });
      }
      if(rest.length)incoming.grease=rest.map(({until,...r})=>({...r,
        expires:1+Math.ceil((until-s.clock)/6),partial:(until-s.clock)%6}));
      delete s.armorGrease;
    }
    const field=carried(s,f);
    if(field.length)incoming.fieldFocus=field;
    const actors=Object.fromEntries(Object.keys(s.sheets).map(id=>[id,{...s.sheets[id],potions:0}]));
    // A preview/cancel pair cannot perturb the dice for the same encounter.
    const seed=Number.parseInt(E.tag([s.play,s.seed,s.revision-2*s.cancelled,s.dice++]).slice(0,8),16);
    f.board=engine(f,null,s).create({seed,actors,members:ids,...incoming},floor,{guardian:f.hp[0]});
    for(const k of ids){
      const u=f.board.units[k];
      if(u.cls==='wizard'&&u.profile.prepared.includes('jims-magic-missile'))
        u.jimPaid=s.members[k].jimPaid??0;
    }
    psi.enter(s,f);
    // Initiative is already rolled, even when the first decision is a tie.
    sync(s,f);
    reconcile(s,f,0,rows);
  }
  function options(s,push){
    const f=s.fight;
    project(f,s.sheets,space.grid(f,grid,s,f.board.active),engine(f,null,s),push);
  }
  function advance(s,intent,rows){
    const staged=[];
    const f=s.fight,observe=(viewer,source,target,id,phase,mode)=>{
      if(staged.length<48)staged.push({viewer,source,target,id,phase,mode});
    },start=f.board.round,from=committed(f.board);
    let t=engine(f,observe,s);
    function step(cmd){
      staged.length=0;
      const acting=t.owner(f.board),before=f.board.units[acting]?.resources?.psi;
      const previous=f.board;
      f.board=require('./combat-feedback.cjs').step(rows,f,t,acting,cmd);
      if(f.spatial)space.commit(s,f,space.grid(f,grid,s,previous.active),previous,cmd);
      if(cmd.kind==='psi'){
        const pools=require('./mystic10/n109-pools.cjs');
        const debit=pools.price(s.sheets[acting].level,before,cmd.cost,s.sheets[acting]);
        const powers=require('./mystic10/powers-rules.cjs');
        const refund=cmd.target==='guardian'?powers.soulRefund(cmd,previous.units.guardian.hp,f.board.units.guardian.hp):0;
        check(f.board.units[acting].resources.psi===debit.after+refund);
        pools.report(E,rows,acting,debit);
        powers.reportRefund(E,rows,acting,refund,debit.after+refund);
        if(cmd.mode==='beacon')powers.applyBeacon(E,s,acting,cmd,rows);
        const aura=require('./mystic10/n109-aura.cjs');
        if(cmd.mode===aura.id)aura.start(s,acting,f.board.units[acting].fieldFocus.targets,rows,E);
      }
      // The Endurance prompt replays the held step on resolution.
      if(staged.length&&!['relentless-endurance','absorb-elements'].includes(f.board.pending?.kind))
        visuals.set(rows,(visuals.get(rows)||[]).concat(staged).slice(0,48));
      sync(s,f);
      // A single response can cross initiative boundaries. Resolve each
      // subsequent actor against their own links, including the guardian.
      if(f.spatial&&T.version()>=4&&!f.board.result)t=engine(f,observe,s);
    }
    if(intent)step(intent);
    for(let limit=0;!f.board.result;limit++){
      check(limit<128);
      const id=t.owner(f.board);
      if(f.party.includes(id)&&(f.board.units[id].hp||f.board.pending)){
        s.actor=id;break;
      }
      step({kind:'auto'});
    }
    const b=f.board;
    if(f.spatial)f.place=b.result?space.grid(f,grid).place(b.units.guardian):s.members[s.actor].place;
    const elapsed=b.round-start+Number(!!b.result);
    if(elapsed){
      // A round boundary already applied its Aid delta before the next
      // turn. House time still owns the result interval and any recovery.
      if(s.aid&&b.round>start)f.aidThrough=s.clock+(b.round-start)*6;
      try{E.tick(s,elapsed*6,rows)}
      finally{delete f.aidThrough}
    }
    if(b.recoveryHours)E.tick(s,b.recoveryHours*3600,rows);
    f.hp[0]=b.units.guardian.hp;
    for(const k of f.party){
      const u=b.units[k];
      if(u.dead)s.members[k].status='lost';
    }
    reconcile(s,f,from,rows);
    if(b.result==='withdrawal'){
      const keep=(b.ground||[]).filter(r=>r.id==='grease'&&r.expires>b.round+1)
        .map(({expires,partial,...r})=>({...r,until:s.clock+6*(expires-b.round-2)+(partial||6)}));
      if(keep.length)s.armorGrease=keep;
    }
    if(b.result)L.exit(s,f);
    return b.result;
  }
  function areaAim(s,offers){
    const f=s.fight,b=f?.board;
    // The older area preview is fixed to four columns. A connected map
    // uses the same legal placement offers with relative room labels.
    if(!b||f.spatial||b.pending||s.pending||b.active!==s.actor||!f.party.includes(b.active))return;
    const a=b.units[b.active],t=engine(f);
    return areas(f,space.grid(f,grid),t,offers,a);
  }
  function seesFoe(s){
    const f=s.fight,b=f.board,map=space.grid(f,grid),u=b.units[s.actor],foe=b.units.guardian;
    return !!(u&&foe?.hp&&(map.perceives?map.perceives(b,u,foe):map.sight(b,u,foe).visible));
  }
  return {options,create,advance,areaAim,seesFoe,status:s=>{
    const foe=s.fight.board.units.guardian;
    const b=s.fight.board,u=b.units[s.actor];
    const floor=[...new Set((b.ground||[]).map(r=>r.id==='grease'?'Grease':'Entangle'))];
    const seen=seesFoe(s),legacy=!require('./creature-sight.cjs').enabled();
    const challenger=Object.values(b.units).find(c=>c.focus==='compelled-duel');
    return psi.status(s)+(challenger?(challenger===u?' · Dueling':' · Ally dueling'):'')+
      (u?.barbs?' · Advantage ready':'')+
      (u?.focus==='zephyr-strike'?(u.zephyrUsed?' · Zephyr movement':' · Zephyr ready'):'')+(floor.length?' · Difficult ground · '+floor.join(' + '):'')+
      (u?.brew?' · Coated in acid':'')+(seen&&foe.brew?' · Foe coated in acid':'')+
      (u?.vines?' · Restrained':'')+(u?.prone&&floor.length?' · Prone':'')+(seen&&foe.vines?' · Foe restrained':'')+
      (seen&&foe.slipped?' · Foe prone':'')+((seen||legacy)&&foe?.seared?' · Foe burning':'')+((seen||legacy)&&foe?.ensnared?' · Foe restrained':'');
  },revision:E.tag(doc)};
}
// Return only offered points and witnessed locations. Coordinates refer
// to this encounter board and never to the unrevealed exploration map.
const templates=new Map([
  ['frost-fingers',['Frost Fingers','cone']],['tashas-caustic-brew',['Tasha’s Caustic Brew','line']],
  ['ice-knife',['Ice Knife','sphere']],['aganazzars-scorcher',['Aganazzar’s Scorcher','line']],
  ['snillocs-snowball-swarm',['Snilloc’s Snowball Swarm','sphere']],
  ['burning-hands',['Burning Hands','cone']],['thunderwave',['Thunderwave','front-cube']],
  ['grease',['Grease','cube']],['entangle',['Entangle','cube']],
  ['shatter',['Shatter','sphere']],['faerie-fire',['Faerie Fire','cube']],['fireball',['Fireball','sphere']]
]);
function areas(f,grid,t,offers,a){
  const b=f.board,groups=new Map(),xy=p=>[p.q,p.r];
  if(!a||a.dead||!a.hp)return;
  const known=grid.cells.filter(c=>!c.block&&grid.sight(b,a,c).visible);
  for(const row of offers){
    const x=row.key?.aim;
    const anchor=x?.action==='ice-knife'?b.units[x.target]:x?.cell;
    if(row.op!=='board'||row.key.kind!=='act'||!anchor||!templates.has(x.action))continue;
    const p=t.preview(b,x);
    if(p.reason)continue;
    const [name,shape]=templates.get(x.action),slot=x.slot??0,key=x.action+'/'+slot;
    const friends=[],foes=[];
    for(const id of p.affected){
      const u=b.units[id];
      if(!u||u.dead||!t.visible(b,id)||!grid.perceives&&!grid.sight(b,a,u).visible&&!f.party.includes(id))continue;
      (f.party.includes(id)?friends:foes).push(xy(u));
    }
    const covers=c=>x.action==='fireball'?grid.distance(c,x.cell)<=20:casting.areaCell(grid,b,a,x,c);
    const cells=known.filter(covers).map(xy);
    if(!groups.has(key))groups.set(key,{name,slot,shape,points:[]});
    groups.get(key).points.push({id:row.id,q:anchor.q,r:anchor.r,cells,friends,foes});
  }
  if(groups.size)return {at:xy(a),groups:[...groups.values()]};
}
// Pure projection for both the local board and isolated shared-rule checks.
// The writer always binds the reviewed grid and revalidates the exact choice.
function project({party,board:b},sheets,grid,t,push){
  if(b.pending){
    const p=b.pending;
    if(p.kind==='silvery-barbs'){
      for(const recipient of p.choices)
        push('board',{kind:'react',accept:true,recipient},p.text+' · '+(recipient===p.actorId?'Self':'Companion')+
          ' · Advantage on next attack, check or save · 1 min','tactic');
      push('board',{kind:'react',accept:true},p.text+' · No advantage','tactic');
      push('board',{kind:'react',accept:false},'Decline Silvery Barbs','tactic');
    }else if(p.kind==='poker-three'){
      for(const {intent,label} of t.pokerOptions(b))push('board',intent,label,'tactic');
    }else if(['return-blow','pug-retry'].includes(p.kind)&&b.units[p.actorId]?.pugilist){
      for(const {target,attackId,label} of t.followUps(b))
        push('board',{kind:'react',accept:true,follow:{target,attackId}},
          (p.kind==='return-blow'?'Cross Counter':'Dread Hand')+' · '+label+' · '+b.units[target].name+' · No extra cost','tactic');
      push('board',{kind:'react',accept:false},'Decline follow-up','tactic');
    }else if(p.kind==='tie'){
      for(const id of party)push('board',{kind:'tie',target:id},sheets[id].name+' first','tactic');
    }else if(p.kind==='wrath-type'){
      // Wrath is already paid for. Neither choice declines the reaction.
      push('board',{kind:'react',accept:true},'Lightning','tactic');
      push('board',{kind:'react',accept:false},p.text?.includes('Silence blocks thunder')?
        'Thunder · Blocked by silence':'Thunder','tactic');
    }else if(p.kind==='destructive-wrath'){
      push('board',{kind:'react',accept:true},'Maximize 2d8'+(p.type?' '+p.type:'')+' · Channel Divinity · No action','tactic');
      push('board',{kind:'react',accept:false},'Decline · Roll 2d8','tactic');
    }else if(p.kind==='hellish-rebuke'){
      const cost=p.innate?'Infernal Legacy':'Slot '+p.slot;
      push('board',{kind:'react',accept:true},'Hellish Rebuke · Reaction · '+cost+
        ' · '+(p.innate?3:p.slot+1)+'d10 fire · DEX save for half','tactic');
      push('board',{kind:'react',accept:false},'Decline reaction','tactic');
    }else if(p.kind==='warding-flare'||p.kind==='wrath-of-the-storm'){
      const flare=p.kind==='warding-flare';
      push('board',{kind:'react',accept:true},(p.text||(flare?'Warding Flare':'Wrath of the Storm'))+
        (flare?' · Reaction · 1 Warding Flare use':' · Reaction · 1 Wrath use'),'tactic');
      push('board',{kind:'react',accept:false},'Decline reaction','tactic');
    }else{
      const free=['inspiration','guided-strike','divine-smite','relentless-endurance'].includes(p.kind);
      const text=p.text||(free?'Accept':'React');
      if(p.pin)push('board',{kind:'react',accept:true,pin:true},'Quick Pin · Grapple · Reaction · 1 Moxie','tactic');
      push('board',{kind:'react',accept:true},text+(p.kind==='protection'?' · Reaction':''),'tactic');
      push('board',{kind:'react',accept:false},free?'Decline':'Decline reaction','tactic');
    }
    return;
  }
  for(const {intent,label} of t.psiOptions?.(b)??[])push('board',intent,label,'tactic');
  for(const a of t.actions(b)){
    if(a.reason)continue;
    for(const slot of a.slots||[null]){
      const aim={action:a.id,...(slot===null?{}:{slot})};
      const offer=(extra={},suffix='')=>{
        const intent={kind:'act',aim:{...aim,...extra}};
        const preview=t.preview(b,intent.aim);
        if(preview.reason)return;
        const actor=b.units[b.active];
        const challenger=Object.values(b.units).find(u=>u.focus==='compelled-duel');
        if(a.id==='compelled-duel')suffix+=' · WIS DC '+actor.profile.dc+' · Disadvantage vs ally · Ally harm ends it';
        if(a.id==='zephyr-strike')suffix+=' · No opportunity attacks · Optional attack boost';
        if(preview.zephyrChoice){
          if(!extra.zephyr){
            offer({...extra,zephyr:true},suffix);
            suffix+=' · Keep Zephyr';
          }else suffix+=' · Use Zephyr · '+preview.zephyrEdge+' · +1d8 force on hit · +30 ft speed this turn';
        }
        if(a.id==='move'&&actor.focus==='zephyr-strike')suffix+=' · No opportunity attacks';
        if(a.id==='withdraw'){
          if(challenger)suffix+=' · Ends Compelled Duel';
          if(Object.values(b.units).some(u=>u.focus==='zephyr-strike'))suffix+=' · Ends Zephyr Strike';
        }
        if(challenger&&challenger!==actor&&preview.affected.includes('guardian')&&a.id!=='true-strike')
          suffix+=' · Harm ends duel';
        const cost=a.id==='hound-move'?preview.cost+' ft':a.price||L.cost(a.id)||(a.id==='move'?preview.cost+' ft':a.id==='end'?'End turn':
          ['zephyr-strike','compelled-duel','quick-dash','wind','shield-of-faith','expeditious-retreat','healing-word','searing-smite','ensnaring-strike','thunderous-smite','hail-of-thorns','misty-step','divine-favor',
            'hex','hunters-mark','shillelagh','sanctuary'].includes(a.id)?'Bonus action':
          ['end-focus','surge'].includes(a.id)?'No action':a.id==='stand'?'Half speed':
          a.id==='pick-up'?'Free interaction':'Action');
        const oil=(b.ground||[]).find(r=>r.id==='grease'&&r.cells.includes(b.units[b.active].q+','+b.units[b.active].r));
        if(a.id==='move'&&preview.rough)suffix+=' · Difficult ground'+(preview.slip?' · DEX or prone':'');
        if(a.id==='end'&&oil&&!b.units[b.active].fly)suffix+=' · Grease · DEX DC '+oil.dc+' or prone';
        if(a.id==='withdraw'&&b.ground?.some(r=>r.id==='entangle'))suffix+=' · Release Entangle';
        if(preview.surface){
          const ent=a.id==='entangle';
          suffix+=(ent?' · 20 ft · STR':' · 10 ft · DEX')+' DC '+preview.surface.dc+
            (ent?' or restrained · Difficult terrain · Ends on exit':' or prone · Cast, entry, turn end · Difficult terrain')+
            (preview.risk?' · Party at risk!':'');
        }
        if(a.id==='thunderous-smite'||a.id==='hail-of-thorns')suffix+=' · Release before room combat';
        if(preview.rider==='hail-of-thorns')suffix+=' · Hail of Thorns'+(preview.partyRisk?' · Party at risk!':'');
        if(a.id==='searing-smite'||a.id==='ensnaring-strike')suffix+=' · Release before room combat';
        if(preview.elemental)suffix+=preview.elemental;
        if(preview.rider==='searing-smite')suffix+=' · Searing Smite';
        if(preview.rider==='ensnaring-strike')suffix+=' · Ensnaring Strike';
        if(a.id==='withdraw'&&Object.values(b.units).some(u=>u.ensnared||u.seared))suffix+=' · Release effects on foe';
        if(preview.rider==='thunderous-smite')suffix+=' · Thunderous Smite';
        if(a.id==='lightning-lure')suffix+=preview.lureDetail;
        if(a.id==='ice-knife')suffix+=' · Hit 1d10 piercing · Hit or miss, 5 ft · DEX DC '+(8+casting.attackMod(b.units[b.active],a.id))+' negates '+(slot+1)+'d6 cold';
        if(a.id==='withdraw'&&Object.values(b.units).some(u=>u.brew))suffix+=' · Ends acid';
        if(a.id==='tashas-caustic-brew')suffix+=' · DEX DC '+actor.profile.dc+' or '+(2*slot)+'d4 acid at turn start · Action to scrape';
        if(['frost-fingers','tashas-caustic-brew','ice-knife','aganazzars-scorcher','snillocs-snowball-swarm'].includes(a.id)&&preview.risk)suffix+=' · Party at risk!';
        if(a.id==='booming-blade')suffix+=' · On hit, '+(actor.profile.level>=5?'1d8 thunder plus 2d8':'1d8')+' thunder if foe walks before your next turn';
        if(a.id==='green-flame-blade'&&actor.profile.level>=5)suffix+=' · On hit, +1d8 fire to primary';
        if(a.id==='jims-magic-missile')suffix+=' · 1 gp · 3 attacks · Any kept 1 cancels all, 3 force to you';
        if(a.id==='thunderclap')suffix+=' · Audible 100 ft';
        if(a.id==='sword-burst'||a.id==='thunderclap')suffix+=' · All others within 5 ft'+(preview.risk?' · Party at risk!':'');
        const warning=preview.text?.includes(' · Ends Sanctuary')?' · Ends Sanctuary':'';
        const reserve=a.id==='tides-save'||a.id==='tides-attack'?' · 1 use on roll':'';
        const funding=a.id==='misty-step'&&slot===0?' · Fey Teleportation · 1 use':'';
        push('board',intent,a.label+funding+suffix+(cost==='End turn'?'':' · '+cost)+reserve+ (slot?(a.byCard?' · Level ':' · Slot ')+slot:'')+warning,'tactic');
      };
      if(a.mode==='instant')offer();
      else if(a.mode==='move'||a.mode==='cell'){
        const candidates=grid.offerCells&&a.mode==='move'?
          Array.from(grid.paths(b,b.active).values(),r=>r.at):grid.offerCells??grid.cells;
        for(const cell of candidates)if(!cell.block)
          offer({cell:{q:cell.q,r:cell.r}},' to '+(grid.label?grid.label(b.units[b.active],cell):cell.q+','+cell.r));
      }else for(const u of Object.values(b.units))if(!u.dead&&t.visible(b,u.id)){
        if(a.id==='green-flame-blade'){
          if(party.includes(u.id))continue;
          offer({target:u.id},' · '+u.name+' · No leap');
          // Never infer consent to splash a companion from a primary tap.
          for(const v of Object.values(b.units)){
            if(v===u||v.id===b.active||v.dead||!t.visible(b,v.id))continue;
            const mod=casting.attackMod(b.units[b.active],a.id)-b.units[b.active].profile.proficiency;
            const fire=b.units[b.active].profile.level>=5?'1d8'+(mod>0?'+':'')+(mod||''):Math.max(0,mod);
            if(fire)offer({targets:[u.id,v.id]},' · '+u.name+' · On hit, '+fire+' fire to '+
              (party.includes(v.id)?'ally ':'')+v.name+(party.includes(v.id)?' · Party at risk!':''));
          }
          continue;
        }
        if(a.id==='hex'){
          for(const ability of ['str','dex','con','int','wis','cha'])
            offer({target:u.id,ability},' · '+u.name+' · '+ability.toUpperCase()+' checks');
          continue;
        }
        if(a.id==='chromatic-orb'){
          for(const element of ['acid','cold','fire','lightning','poison','thunder'])
            offer({target:u.id,element},' · '+u.name+' · '+element[0].toUpperCase()+element.slice(1));
          continue;
        }
        if(a.id==='lightning-lure'){
          for(const pull of [0,5,10])offer({target:u.id,pull},' · '+u.name);
          continue;
        }
        if(a.id==='chaos-bolt'){
          for(const chaosOrder of ['low','high'])offer({target:u.id,chaosOrder},' · '+u.name+
            ' · 2d8 + '+slot+'d6 on hit · Type from '+(chaosOrder==='low'?'lower':'higher')+' d8 · No leap');
          continue;
        }
        if(a.id==='thorn-whip'){
          // Preserve the original no-pull command. The board checks the
          // path and destination again for each requested distance.
          offer({target:u.id},' · '+u.name);
          for(const pull of [5,10])
            offer({target:u.id,pull},' · '+u.name+' · Pull '+pull+' ft');
          continue;
        }
        const repeat=(a.id.startsWith('flurry-')||a.id.startsWith('pug-'))&&a.mode==='multi'?a.count:1;
        offer(a.mode==='multi'?{targets:Array(repeat).fill(u.id)}:{target:u.id},' · '+u.name+
          (repeat>1?' × '+repeat:''));
      }
      if(party.length===2&&(a.id==='bless'||a.id==='invisibility'&&slot===3||
        (a.id==='heroism'||a.id==='longstrider')&&slot>=2))
        offer({targets:party.slice()},' · Both adventurers');
    }
  }
}
module.exports={bind,project,witnessed};
