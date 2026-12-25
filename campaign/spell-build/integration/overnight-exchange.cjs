'use strict';
// A transient spell transaction inside the ordinary room writer. The room
// journal alone persists commands, actor balances, the dice cursor and HP.
const {createHash}=require('node:crypto');
const {isDeepStrictEqual:same}=require('node:util');
const {Characters:C}=require('../../game-runtime.cjs');
const E=require('../../dm-house-events43.cjs');
const Timing=require('../../../game/spell-timing.js');
const Lists=require('../../dm-spell-lists.cjs');
const Prep=require('../../spell-preparation.cjs');
const Access=require('../../dm-spell-access.cjs');
const Rights=require('../../dm-spell-rights.cjs');
const {fromSheet,funding}=require('../../spell-access.cjs');
const {attach}=require('../../spell-ledger.cjs');
const {room}=require('../../spell-world/encounter.cjs');
const {ledger}=require('./knowledge-eligibility.cjs');
const Dispatch=require('./overnight-dispatch.cjs');
const Session=require('../../spell-session.cjs');
const {options}=require('../../spell-options.cjs');
const seats=['hero','ally'],id='guiding-bolt',target='opponent';
const check=x=>{if(!x)throw Error('Room exchange unavailable.')};
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const turn=f=>(f.round-1)*f.order.length+f.index+1;
const anchor=(_,a)=>({q:a[1],r:a[2],z:0});
const noDie=()=>{throw Error('Unexpected preview roll.')};

// Preserve the actual L1 selection on advancement. Do not fill newly
// available preparation spaces. A changed loadout needs separate provenance.
function history(library,h,k){
  const a=h.sheets[k],{cls,level}=a,p=C.profile(a),mods=p.mods;
  check(a.id===k&&a.creator===2&&level>=1&&level<=3&&level===h.awards.members[k].level);
  const native=fromSheet(library,C,a),cleric=cls==='cleric';
  check(cleric?(library.domains??['life']).includes(a.subclass):cls==='fighter'&&(!a.subclass||a.subclass==='champion'));
  const subclass=cleric?'subclass-phb-cleric-'+a.subclass:null;
  const policy={actor:k,cls,level,subclass,books:[]};
  const record={edition:library.edition,revision:Lists.digest,mods,policy};
  if(cleric){
    const cantrips=a.picks['class-cantrips'];
    if(a.subclass==='nature')record.bonusCantrips=[a.picks['class-nature-cantrip']];
    for(let n=1;n<=level;n++){
      const step={...policy,level:n},view=Lists.view(library,step);
      const actor={...step,mods,cantrips,always:Lists.lists(library,step).always};
      record.book=n===1?Prep.create(view,actor,{prepared:a.picks['class-prepared']}):
        Prep.advance(view,record.book,actor);
    }
    const prepared=[...record.book.prepared,...record.book.actor.always];
    check(same(prepared.sort(),[...a.prepared].sort()));
  }
  // Convert already spent native slots to history offsets before any query.
  const balance=Rights.begin(Access.rebuild(library,record));
  balance.serial=h.revision;
  for(const [pool,b] of Object.entries(native.pools))
    if(b.max>b.remaining)balance.used[pool]={reset:b.reset,n:b.max-b.remaining};
  const caster=Access.restore(library,{records:{[k]:record},balances:{[k]:balance},revision:h.revision},k);
  if(cleric)check(same([...caster.lists.cantrips].sort(),[...a.cantrips].sort()));
  check(same(caster.pools,native.pools)&&same(funding(caster,id),funding(native,id)));
  return {record,balance,caster,p};
}

function frame(library,h,p,w,feet,i){
  const f=h.fight,k=h.actor,a=h.sheets[k],m=h.members[k];
  check(!h.pending&&!h.ending&&!h.withdrawn&&!h.pursuit&&!h.world.returning&&!h.world.rider&&
    !h.concentrations?.length&&!h.buffs?.length&&!h.inspirations?.length&&
    !f.board&&!f.reaction&&!f.used&&!f.bonus&&!f.help?.[0]&&f.order[f.index]===k&&
    f.party.length===2&&seats.every(x=>f.party.includes(x))&&same([...f.order].sort(),['ally','enemies','hero'])&&
    f.hp[i]>0&&(w?.closeAttack===true?feet===5&&p.special==='paralysis':
      f.hp.length===1&&i===0&&!p.special&&feet>5)&&Array.isArray(p.immune)&&Array.isArray(p.resist)&&
    !p.vulnerable?.length&&a.cls==='cleric'&&a.prepared.includes(id)&&
    !m.bound&&!m.light&&!m.exhaustion&&E.canSee(h,k)&&feet<=120);
  // A walkable line alone never proves visibility, cover or casting hands.
  check(w?.reviewed===true&&w.actor===k&&w.place===f.place&&w.slot===f.slot&&w.index===i&&
    same(w.from,m.position)&&same(w.to,f.origins[i])&&w.visible===true&&w.clear===true&&
    [0,2,5].includes(w.cover)&&w.canSpeak===true&&w.freeHand===true&&w.armorProficient===true&&
    Number.isSafeInteger(w.maxHp)&&w.maxHp>=f.hp[i]&&typeof w.pin==='string'&&w.pin.trim()&&
    typeof p.label==='string'&&p.label.trim()&&Number.isSafeInteger(p.ac));
  // Scope this one-target ticket to its real printed index. The parent
  // fight, including every other opponent, stays with the ordinary writer.
  const view={...h,fight:{...f,hp:[f.hp[i]],origins:[f.origins[i]]}};
  const {units}=room(view,[{id:target,ac:p.ac}],anchor);
  const records={},balances={},casters={},timing=Timing.start(k);
  for(const seat of seats){
    const e=f.effects[seat],b=h.members[seat];
    check(!e.surprised&&!e.poisoned&&!e.grab&&!e.frozen&&b.position[0]===m.position[0]);
    const r=history(library,h,seat);
    if(seat===k)check(!r.p.shield);
    records[seat]=r.record;balances[seat]=r.balance;
    casters[seat]={...r.caster,components:{armorProficient:seat===k,canSpeak:seat===k,
      freeHands:Number(seat===k),focusTypes:[],items:[]}};
    Object.assign(units[seat],{place:f.place,maxHp:r.p.maxHp-b.drain,ac:r.p.ac,conditions:[]});
    timing.reactions[seat]=!e.reacted;
  }
  Object.assign(units[target],{place:f.place,maxHp:w.maxHp,resist:p.resist,immune:p.immune,conditions:[]});
  const active=f.hp.length===1?f.guided:f.guidedByTarget?.[i];
  const effects=active?[active]:[],turnNo=turn(f);
  const stamp=digest([h.play,h.dice,h.clock,k,turnNo,w.pin,f.slot,m.position,i,f.origins,f.hp,
    units,w.cover,records,balances[k].used,effects]);
  const from=units[k].position,to=units[target].position,cells=Object.values(units).map(u=>u.position);
  check(5*Math.max(Math.abs(to.q-from.q),Math.abs(to.r-from.r))===feet);
  const geometry={mode:'room',id:f.place,stamp,actor:k,feet:5,cells,
    observers:{[k]:{ids:[k,target],cells:[from,to]}},permitted:{[k]:[id]},
    rays:[{from,to,clear:true,visible:true,cover:w.cover}]};
  const state=attach(library,{units,casters,context:'room',clock:h.clock,revision:h.revision+1,
    sceneStamp:stamp,turn:timing,turnNo,effects,spellItems:[],spellAwards:[],awardsActive:false,
    ...(w.closeAttack?{attackModifiers:{[k]:{[target]:{disadvantage:1}}}}:{}),
    places:{[f.place]:{authorized:true,cells,links:[]}}},{records,balances});
  return {state,geometry};
}

function create(library,witnessFor){
  check(typeof witnessFor==='function');
  function exchange(h,p,i,zone,measure){
    const f=h.fight,k=h.actor;
    if(!Number.isInteger(i)||h.sheets[k]?.cls!=='cleric'||!h.sheets[k].prepared.includes(id))return [];
    const feet=measure(h,i,zone);
    if(!feet||!seats.every(seat=>zone(f.place).cells.some(c=>
      !c.solid&&same(c.at,h.members[seat].position))))return [];
    const witness=witnessFor(h,p,i);
    if(!witness)return [];
    const {state,geometry:g}=frame(library,h,p,witness,feet,i);
    const config=Dispatch.create(library,()=>g,[id],{
      approvedFor:(s,actor,spell)=>funding(s.casters[actor],spell).map(({rank})=>({
        label:p.label+(f.hp.length>1?' '+(i+1):''),record:{actor,spell,rank,subjects:[target],reviewed:true,place:g.id,
          stamp:g.stamp,revision:s.revision,nextCasterTurn:s.turnNo+f.order.length}
      }))
    });
    const inventory=ledger(library,config.geometryFor,config.eligibleIds);
    const session=Session.create({...config,inventory,...options({...config,inventory})});
    const menu=s=>session.menu({state:s,revision:s.revision},h.play);
    const v=menu(state);
    return v.actions.map(button=>{
      const command=v.resolve(v.stamp,button.id),q=command.choice;
      check(command.kind==='review'&&q.id===id&&q.actor===k&&q.provider==='class'&&
        q.mode==='slot'&&same(q.targets,[target])&&[1,2].includes(q.rank));
      const key={action:id,key:i,slot:q.rank,proof:g.stamp};
      function commit(draw){
        const selected=session.execute(state,command,noDie),review=menu(selected);
        const confirm=review.resolve(review.stamp,review.actions.find(b=>b.verb==='confirm').id);
        const next=inventory.record(selected,session.execute(selected,confirm,draw),confirm);
        const pool='slot-'+q.rank,remaining=next.casters[k].pools[pool].remaining;
        check(!next.interrupt&&!next.pending&&!next.focusSave&&!next.review&&next.turn.actions===0&&
          next.last.local.id===id&&next.last.events.length===1&&next.last.events[0].id===target&&
          remaining===h.sheets[k].slots[q.rank-1]-1&&
          next.spellLedger.balances[k].serial===state.spellLedger.balances[k].serial+1&&
          same(Access.restore(library,{...next.spellLedger,revision:next.revision},k).pools,next.casters[k].pools));
        const hp=next.units[target].hp,hit=next.last.events[0].attack.passes;
        check(Number.isSafeInteger(hp)&&hp>=0&&hp<=f.hp[i]&&typeof hit==='boolean'&&
          next.effects.length===Number(hit&&hp>0));
        const [mark]=next.effects;
        if(mark)check(mark.spell===id&&mark.caster===k&&mark.target===target&&mark.through===state.turnNo+3);
        return {hp,hit,mark,remaining};
      }
      return {key,label:button.label+' · Action'+
        (witness.closeAttack?(f.guidedByTarget?.[i]?' · Advantage cancels disadvantage':' · Disadvantage'):''),
        commit};
    });
  }
  function offer(h,p,i,zone,measure,choice){
    let list;
    try{list=exchange(h,p,i,zone,measure)}catch{return}
    for(const {key:{action,key,...rest},label} of list)choice(action,key,label,rest);
  }
  function cast(h,p,cmd,zone,measure,rows){
    const plan=exchange(h,p,cmd.key,zone,measure).find(t=>same(t.key,cmd));
    check(plan);
    const cursor={play:h.play,seed:h.seed,dice:h.dice};
    const {hp,hit,mark,remaining}=plan.commit(n=>E.die(cursor,n));
    const f=h.fight,k=h.actor,amount=f.hp[cmd.key]-hp;
    E.effect(rows,'attack',k,f.party,hit?p.label+(f.hp.length>1?' '+(cmd.key+1):'')+' loses '+amount+' HP.'+
      (mark?' The next attack against it has advantage.':''):'Guiding Bolt misses.',
      {amount,type:'radiant',target:cmd.key});
    h.dice=cursor.dice;
    h.sheets[k].slots[cmd.slot-1]=remaining;
    f.hp[cmd.key]=hp;
    f.used=true;
    if(f.hp.length===1){
      if(mark)f.guided=mark;else delete f.guided;
    }else if(mark)(f.guidedByTarget??={})[cmd.key]=mark;
    else clear(f,cmd.key);
  }
  function clear(f,i){
    if(!f.guidedByTarget?.[i])return false;
    delete f.guidedByTarget[i];
    if(!Object.keys(f.guidedByTarget).length)delete f.guidedByTarget;
    return true;
  }
  function expire(f){
    if(f.guided&&turn(f)>f.guided.through)delete f.guided;
    for(const [i,v] of Object.entries(f.guidedByTarget??{}))
      if(!f.hp[i]||turn(f)>v.through)clear(f,i);
  }
  function consume(f,i){
    expire(f);
    if(f.hp.length>1)return clear(f,i);
    if(!f.guided||i!==0)return false;
    delete f.guided;
    return true;
  }
  return Object.freeze({id,offer,cast,consume,expire});
}
module.exports=Object.freeze({create});
