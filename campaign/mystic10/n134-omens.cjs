'use strict';
// Host-only. Equal 5% card weights, approved for this expansion: one fresh
// writer d20 per draw, in table order. Never filter a result or redraw it.
const {check,integer}=require('../rules-expansion/record.cjs');
const table=[["archwizard","The Archwizard"],["balance","The Balance"],["coin","The Coin"],["exile","The Exile"],["flame","The Flame"],["martyr","The Martyr"],["moon","The Moon"],["oracle","The Oracle"],["reaper","The Reaper"],["scroll","The Scroll"],["slayer","The Slayer"],["storm","The Storm"],["sun","The Sun"],["thief","The Thief"],["tyrant","The Tyrant"],["wanderer","The Wanderer"],["warden","The Warden"],["warrior","The Warrior"],["wave","The Wave"],["witch","The Witch"]],names=Object.fromEntries(table);
const boons={scroll:['checks',10],warrior:['attacks',5],warden:['AC',5],slayer:['critical threshold',-3]};
const timed={oracle:'Automatically pass the next saving throw',flame:'Weapon hits add 1d8 fire',wave:'+15 ft speed · Ignore difficult terrain · No opportunity attacks'};
const supported=new Set([...Object.keys(boons),...Object.keys(timed),'moon','sun','coin','wanderer','archwizard','reaper']);
const owner=a=>a?.cls==='mystic'&&a.subclass==='clairvoyant'&&integer(a.level,1,3);
const day=clock=>Math.floor(clock/86400);
const type=id=>'exp-card-'+id;
const title=id=>names[id]+(id==='archwizard'?' (combat only)':['wanderer','wave','sun','reaper'].includes(id)?' (board only)':supported.has(id)?'':' (play unavailable)');
// Two end-of-owner-turn ticks. Only a combat writer has this boundary.
// A waived price never removes the tier or grants spending-based recovery.
function turns(s,k){
  const f=s.fight;
  return owner(s.sheets[k])&&(f?.board?.units?.[k]??f?.effects?.[k])?.fateTurns||0;
}
function end(u){
  if(u?.fateTurns&&!--u.fateTurns)delete u.fateTurns;
}
function waive(cost,label){
  return 'Archwizard · '+label.replace(/\b\d+ psi/,'tier '+cost)+' · 0 psi';
}
function describe(s,k){
  if(!owner(s.sheets[k])||s.actor!==k)return [];
  const h=read(s.members[k],s.clock,2);
  return ['Omens · '+h.omens+'/2',...(turns(s,k)?['The Archwizard · '+turns(s,k)+' turns left']:[]),...(h.held?['Held · '+title(h.held.card)]:[]),
    ...Object.entries(h.until).map(([id,t])=>names[id]+' · '+(t-s.clock)+'s left')];
}
// The public menu sees the current revision. House confirmation detaches
// history and owns the intermediate selection revision. Cancel is neutral.
const turn=s=>s.revision-2*s.cancelled-(Object.hasOwn(s,'history')?0:1);
function read(m,clock,cap){
  const d=day(clock),old=m.fate;
  if(!old)return {day:d,omens:cap,serial:0,held:null,until:{}};
  check(integer(old.day,0,d)&&integer(old.omens,0,cap)&&integer(old.serial,0,Number.MAX_SAFE_INTEGER)&&
    (!old.held||Object.hasOwn(names,old.held.card)));
  return {...old,day:d,omens:d===old.day?old.omens:cap,
    until:Object.fromEntries(Object.entries(old.until).filter(([,t])=>t>clock))};
}
function bonus(m,clock,id){return m?.fate?.until?.[id]>clock?boons[id][1]:0}
function value(s,k,id){return bonus(s.members?.[k],s.clock,id)}
function oracle(m,clock,skill,dc){
  if(!(m?.fate?.until?.oracle>clock))return null;
  check(typeof skill==='string'&&Number.isSafeInteger(dc));
  delete m.fate.until.oracle;
  return {faces:[],skill,dc,mode:'automatic',total:null,success:true,card:'exp-card-oracle'};
}
function save(s,k,skill,dc,E,rows){
  if(!owner(s.sheets[k]))return null;
  const saved=oracle(s.members[k],s.clock,skill,dc);
  if(saved&&rows)E.effect(rows,'fate.oracle',k,[k],
    'The Oracle · '+skill.toUpperCase()+' save DC '+dc+' · Automatic success.',saved);
  return saved;
}
function clearExpired(s,E,rows){
  for(const k of ['hero','ally']){
    const m=s.members[k];
    if(!m.fate)continue;
    const prior=m.fate;
    m.fate=read(m,s.clock,2);
    if(prior.day!==m.fate.day)E.effect(rows,'fate.day',k,[k],'Omens restored · '+m.fate.omens+'.',{day:m.fate.day});
    for(const id of Object.keys(prior.until))if(!m.fate.until[id])
      E.effect(rows,'fate.end.'+id,k,[k],names[id]+' ends.',{until:prior.until[id]});
  }
}
// An action closure exists only during fresh planning. The client cannot
// submit a draw, choose the next card, supply a d20 or write a balance.
function plans({s,k,m,record,psi,cap,bonusReady,channel,holder,sequence,die,note,emit,resolve}){
  if(!owner(record))return;
  check(cap===2&&record.id===k);
  const clock=s.clock,h=read(m,clock,cap),card=h.held?.card;
  const stamp=channel==='board'?sequence:turn(s);
  const now=card&&h.held.channel===channel&&h.held.next===stamp&&h.held.at===clock;
  function draw(state,at){
    const face=die(20);
    check(integer(face,1,20));
    state.held={card:table[face-1][0],channel,at,next:stamp+(channel==='board'?1:2)};
    state.serial++;
    return face;
  }
  function offer(mode,cost,timing,text,params,run){
    const token={owner:k,draw:h.serial,day:h.day,remaining:h.omens,prior:card??null,...params};
    const label=text+' · '+(timing==='free'?'Free':'Bonus action');
    emit(mode,cost,timing,label,{fate:token},rows=>{
      const state=structuredClone(h);
      const result=run(state,rows);
      m.fate=state;
      note(rows,mode,result,{omens:state.omens,serial:state.serial,held:state.held?type(state.held.card):null});
    });
  }
  if(bonusReady)for(const pay of ['omen','psi']){
    if(pay==='omen'?!h.omens:psi<2||holder?.fateTurns)continue;
    const price=pay==='omen'?'1 Omen ('+h.omens+'/'+cap+')':'2 psi';
    const lost=card?' · Replaces '+title(card):'';
    offer('fate-draw',pay==='psi'?2:0,'bonus','Draw · '+price+lost+' · Some cards cannot be played',{pay},state=>{
      if(pay==='omen')state.omens--;
      const face=draw(state,clock+(channel==='field'?6:0));
      return {face,line:'Drew '+title(state.held.card)+' · '+price+'.'};
    });
  }
  if(!card)return;
  if(now)offer('fate-keep',0,'free','Keep '+title(card)+' for later',{},state=>{
    state.held={card};return {line:'Held '+title(card)+'.'};
  });
  if(!now&&!bonusReady)return;
  const play=(desc,params,apply)=>offer('fate-play',0,now?'free':'bonus',names[card]+' · '+desc,params,(state,rows)=>{
    state.held=null;return apply(state,rows);
  });
  if(Object.hasOwn(timed,card)){
    if(h.until[card]||card==='wave'&&channel!=='board')return;
    const text='Self · '+timed[card]+' · 1 min';
    play(text,{},state=>{
      state.until[card]=clock+60;
      return {line:names[card]+' · '+text+'.',started:card};
    });
  }else if(card==='archwizard'){
    if(!holder||holder.fateTurns)return;
    play('Self · Disciplines cost 0 psi · 2 combat turns',{},()=>{
      holder.fateTurns=2;return {line:'The Archwizard · Free disciplines for two combat turns.'};
    });
  }else if(card==='coin'){
    for(const redraw of [false,true])play('Restore Omens'+(redraw?' and draw again':''),{redraw},state=>{
      state.omens=cap;
      if(!redraw)return {line:'The Coin · Omens restored.'};
      const face=draw(state,clock+(channel==='field'&&!now?6:0));
      return {face,line:'The Coin · Omens restored · Drew '+title(state.held.card)+'.'};
    });
  }else if(Object.hasOwn(boons,card)){
    if(h.until[card])return;
    const [name,n]=boons[card];
    play('Self · '+name+' '+(n>0?'+':'')+n+' · 1 min',{},state=>{
      state.until[card]=clock+60;
      return {line:names[card]+' · '+name+' '+(n>0?'+':'')+n+' for 1 minute.'};
    });
  }else resolve(card,play);
}
// House: only full, visible, adjacent groups in one measured location.
// Area effects never silently omit a potential party member.
function house(C,E,s,adjacent,emit,room=false){
  const k=s.actor,a=s.sheets[k],m=s.members[k],f=s.fight;
  if(!owner(a)||!a.hp||a.dead||m.status!=='alive'||m.fallen||m.emerged||s.pending||s.restChoices||
     s.ending||s.withdrawn||room!==!!f||f?.board||f?.reaction)return;
  const aid=require('../session-aid43.cjs');
  plans({s,k,m,record:a,psi:a.resources.psi,cap:C.profile(a).proficiency,bonusReady:!f?.bonus,
    channel:room?'room':'field',holder:f?.effects?.[k],die:sides=>E.die(s,sides),emit,
    note(rows,id,{line,...result},summary){
      E.effect(rows,'mystic.'+id,k,[k],line,{...result,...summary});
    },
    resolve(card,play){
      if(card!=='moon')return;
      const sight=require('../creature-sight.cjs');
      if(sight.enabled()?!sight.canObserve(s,k):!E.canSee(s,k))return;
      const ids=['hero','ally'].filter(t=>s.members[t].place===m.place);
      if(ids.length!==2||!ids.every(t=>sight.partyVisible(s,k,t)&&s.members[t].status==='alive'&&!s.members[t].fallen&&!s.members[t].emerged&&
         !s.members[t].drain&&s.sheets[t].hp>0&&!s.sheets[t].dead&&(!room||f.party.includes(t))&&
         (t===k||adjacent(s,k,t)===true))||!ids.some(t=>{const v=aid.read(s,t);return v.hp<v.maxHp}))return;
      play('Heal '+ids.map(t=>s.sheets[t].name).join(' and ')+' · 2d10 + '+a.level,{group:ids},(_state,rows)=>{
        const dice=[E.die(s,10),E.die(s,10)],total=dice[0]+dice[1]+a.level;
        for(const id of ids){
          const healed=aid.heal(s,id,total);
          E.effect(rows,'mystic.moon',id,[id],'The Moon · Recovered '+healed+' HP.',{healed});
        }
        return {line:'The Moon · Healing roll '+total+'.',dice};
      });
    }});
}
// Board state is copied by the tactical engine and returned to the member
// only after a successful command. The board tape owns every die here.
function board({s,b,a,speed,record,sequence,M,eligible,lit,add,roll,heal,log,hurt,modify,armor,testRoll,blessing,casting43}){
  if(!owner(record))return;
  const k=a.id,units=b.units,emit=(id,cost,timing,label,params,run)=>add(id,params.fate.recipient??k,cost,timing,label,run,params);
  const before=speed(a);
  plans({s,k,m:a,record,psi:a.resources.psi,cap:a.profile.proficiency,bonusReady:a.bonus,
    channel:'board',holder:a,sequence,die:n=>roll(b,a,'fate-draw',n),emit,
    note(_rows,id,{line,started}){
      a.fateClock=s.clock;
      if(started==='wave')a.move=Math.max(0,a.move+speed(a)-before);
      log(b,a.name+' · '+(id==='fate-draw'||line.includes('Drew ')?'Drew a card.':id==='fate-keep'?'Kept a card.':line))},
    resolve(card,play){
      // The Wanderer picks a terrain cell. The other cards target
      // creatures and check the physical line for each recipient below.
      if((!M.perceives||card==='wanderer')&&!lit())return;
      if(card==='moon'){
        const group=s.fight.party.map(id=>units[id]);
        if(group.length!==2||!group.every(t=>eligible(t)&&!s.members[t.id].drain&&t.hp&&!t.chilled&&!t.fieldAid&&M.sight(b,a,t).visible&&
          M.distance(a,t)<=30)||!group.some(t=>t.hp<t.maxHp)||group.some(t=>t.hound))return;
        play('Heal '+group.map(t=>t.name).join(' and ')+' · 2d10 + '+record.level,{group:group.map(t=>t.id)},()=>{
          const n=roll(b,a,'fate-heal',10)+roll(b,a,'fate-heal',10)+record.level;
          for(const u of group)heal(b,u,n);
          return {line:'The Moon · Healing roll '+n+'.'};
        });
      }
      if(card==='wanderer'&&!a.grabbedBy&&!a.fly&&!a.stationary){
        for(const {cell,feet} of require('./n117-space.cjs').landings(M,b,a,3)){
          play('Move self to '+cell.q+','+cell.r+' · '+feet+' ft',{cell,origin:{q:a.q,r:a.r}},()=>{
            Object.assign(a,cell);
            if(a.profile.mystic.learning.disciplines.includes('nomadic-step'))a.psiWalked=true;
            return {line:'The Wanderer · '+feet+' ft.'};
          });
        }
      }
      if(card==='reaper'){
        // N61 one-minute ruling. This target is a construct, never undead.
        // Use only a witnessed adjacent guardian, no inferred remote range.
        const t=units.guardian;
        if(t?.cls!=='armor'||!t.hp||t.dead||t.fateReaper||!M.perceives&&t.invisible&&!t.outlined||
           a.invisible||casting43.has(a,'sanctuary')||M.distance(a,t)!==5)return;
        const sight=M.sight(b,a,t);
        if(!sight.visible||!sight.clear)return;
        play(t.name+' · No healing · −15 ft speed · Up to 1 min this encounter',
          {recipient:t.id,at:{q:t.q,r:t.r}},()=>{
            t.fateReaper={caster:k,expires:b.round+10};
            return {line:'The Reaper · '+t.name+' cannot heal and loses 15 ft speed.'};
          });
      }
      if(card==='sun'){
        const t=units.guardian;
        const con=t?.cls==='armor'?(armor.conSave??casting43.saveModifier(t,'con')):null;
        if(!Number.isSafeInteger(con)||!t?.hp||t.dead||a.invisible||!M.perceives&&t.invisible&&!t.outlined||!M.sight(b,a,t).visible||M.distance(a,t)>30||
           Object.keys(units).some(id=>id!==t.id&&!s.fight.party.includes(id))||casting43.has(a,'sanctuary'))return;
        const dc=a.profile.mystic.dc;
        play('Radiant · '+t.name+' · 2d10 + '+record.level+' · CON DC '+dc+' half',{group:[t.id]},()=>{
          const luck=require('./n127-orders.cjs').luck;
          const n=luck(record,roll(b,a,'fate-sun',10))+luck(record,roll(b,a,'fate-sun',10))+record.level;
          const save=testRoll(b,t,'con',con,false,t.fatigue>=3).total+blessing(b,t);
          const passed=save>=dc;
          hurt(b,t,modify(passed?Math.floor(n/2):n,'radiant'),false,a);
          return {line:'The Sun · CON '+save+' vs '+dc+' · '+(passed?'Saved for half.':'Failed save.')};
        });
      }
    }});
}
function enter(s,u){
  if(!owner(s.sheets[u.id])||!s.members[u.id].fate)return;
  u.fate=structuredClone(s.members[u.id].fate);u.fateClock=s.clock;
}
function sync(s,k,u){
  if(owner(s.sheets[k])&&u.fate)s.members[k].fate=read(u,s.clock,2);
}
module.exports={oracle,save,turns,end,waive,describe,value,bonus,clearExpired,house,board,enter,sync};
