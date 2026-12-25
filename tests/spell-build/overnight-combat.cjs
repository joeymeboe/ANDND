'use strict';
// The paired host owns the opt-in. Only synthetic characters and temporary journals.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {library}=require('../spell-engine/pilot.cjs');
const Turns=require('../../campaign/spell-house-turns.cjs');
const House=require('../../campaign/dm-house-events43.cjs'),Battle=require('../../campaign/dm-house-battle43.cjs');
const {Characters:C}=require('../../campaign/game-runtime.cjs'),K=C.creator2;
const journal=require('../../campaign/session-journal40.cjs').open;
const {open}=require('../../campaign/spell-house.cjs');
const play='c'.repeat(32),rules='6'.repeat(64),stamp='test.n4';
const anchor=(place,[floor,q,r])=>place==='room'&&floor==='upper'?{q,r,z:0}:null;
const componentsFor=(h,k)=>({armorProficient:true,canSpeak:true,freeHands:1,
  focusTypes:h.sheets[k].cls==='cleric'?['amulet']:[],items:h.sheets[k].inventory
    .filter(i=>['book','amulet'].includes(i.type)).map(({owner,id,type,quantity})=>({owner,id,type,quantity,held:type==='amulet'}))});
function run(id,{ally='cleric',first='ally',hp=60,near=false,damage=[1,2,0],rolls=[]},exercise){
  if(process.argv.length>2&&!process.argv.slice(2).includes(id))return;
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'n4-'));
  const partner=K.defaults(ally);
  if(id==='saves')partner.picks['class-cantrips']=['fire-bolt','light','shocking-grasp'];
  const partyBuild=K.party(K.defaults('cleric'),{...partner,name:'Echo'});
  const h=House.start({inventory:{entry:'room'}},{partyBuild,play,seed:7});
  h.members.hero.position=['upper',1,1];h.members.ally.position=['upper',2,1];
  h.members.hero.light={until:600};
  const foe={id:'sentinel',maxHp:hp,type:'humanoid',ac:12,reviewed:true};
  if(id==='penalty')foe.saves={wis:0};
  if(id==='hold'){
    Object.assign(foe,{saves:{wis:-4},conditionImmunities:[]});
    for(const level of [2,3]){
      const a=h.sheets.ally,picks=C.growth.options(a,level,{'growth-spell-prepared':['hold-person']}).picks;
      h.sheets.ally=C.growth.apply(a,{level,picks});
    }
    h.sheets.ally=C.longRest(h.sheets.ally);
  }
  if(['saves','terminal-save'].includes(id))Object.assign(foe,{saves:{dex:2},metalArmor:true});
  const opponent={label:'PRIVATE BLOCK',dex:2,ac:12,attack:-25,multi:1,damage,type:'cold',immune:[],resist:[]};
  const f=h.fight={party:['hero','ally'],place:'room',hp:[hp],origins:[['upper',near?3:5,1]]};
  Battle.create(h,f,opponent);
  // Pin a synthetic initiative so the order under test is independent of builds.
  f.order=[first,first==='hero'?'ally':'hero','enemies'];h.actor=first;
  const original=structuredClone(h);
  let visible=true,receipt=0,draws=0,store,r,v;
  const geometryFor=(s,k)=>{
    const cells=Object.values(s.units).map(u=>u.position);
    return {mode:'room',id:'room',actor:k,feet:5,cells,stamp,
      ...(id==='penalty'?{revision:s.revision,hearing:{[k]:{sentinel:true}}}:{}),
      observers:{[k]:{ids:Object.keys(s.units).filter(x=>visible||x!==foe.id),cells,names:{sentinel:'Training dummy'}}},
      permitted:{[k]:id==='hold'?['hold-person']:['guidance','bless','shield-of-faith','magic-missile','fire-bolt','ray-of-frost',
        'guiding-bolt','inflict-wounds','eldritch-blast','healing-word','sacred-flame','shocking-grasp','hold-person','vicious-mockery']},
      rays:cells.flatMap(from=>cells.map(to=>({from,to,clear:true,visible:true,cover:id==='saves'&&from.q===1&&to.q===3?5:0})))};
  };
  const opts={library,geometryFor,anchor,opponent,foes:[foe]};
  const config=()=>({...opts,play,rules,store,house:h,place:'Practice',stamp,roomRounds:true,roomCombat:true,componentsFor});
  const terminal=(q,overrides={},change={})=>Turns.terminal({...config(),...overrides},
    {revision:v.revision,operation:q.operation,...change});
  const reopen=()=>{
    store?.close();store=journal(dir);
    r=open({...config(),
      draw:sides=>{const pair=rolls[draws++];assert.equal(pair?.[0],sides);return pair[1]}});
  };
  const state=()=>r.snapshot().state;
  const has=prefix=>v.actions.some(a=>a.label.startsWith(prefix));
  const packet=prefix=>{
    const row=v.actions.find(a=>a.label.startsWith(prefix));
    assert(row,JSON.stringify(v.actions));
    return {op:'choose',play,width:320,stamp:v.stamp,choice:row.id,operation:String(++receipt).padStart(32,'0')};
  };
  const pick=prefix=>{
    const q=packet(prefix);v=r.request(q);
    assert(!JSON.stringify(v).includes('PRIVATE BLOCK'));
    return q;
  };
  const retry=q=>{
    const saved=state(),n=draws;
    reopen();assert.deepEqual(r.request({...q,width:390}),v);
    assert.deepEqual(state(),saved);assert.equal(draws,n);
  };
  const stale=q=>{const n=draws;assert.throws(()=>r.request(q));assert.equal(draws,n)};
  try{
    reopen();v=r.start();
    exercise({state,has,packet,pick,retry,stale,terminal,config,hide:b=>{visible=!b},opts,view:()=>v});
    assert.equal(draws,rolls.length);
    assert.deepEqual(h,original);
  }finally{store?.close();fs.rmSync(dir,{recursive:true,force:true})}
}
run('focus',{},({pick,packet,retry,state,has,view,stale})=>{
  for(const actor of ['ally','hero']){
    assert.equal(view().actor,actor);
    pick('Guidance · Self');pick('Confirm');pick('End turn');
  }
  const before=state(),other=before.effects.find(e=>e.caster==='hero');
  assert(other);assert.equal(before.effects.length,2);
  const target=before.roomHost.sheets.hero.name;
  const select='Shield of Faith · '+target;
  pick(select);
  assert(has('Replace Guidance · Cast '+select+' · Slot 1'));
  const {review,...rest}=state();assert.deepEqual(rest,before);
  assert.deepEqual(review.choice.targets,['hero']);
  const old=packet('Replace Guidance');
  pick('Keep Guidance');assert.deepEqual(state(),before);
  pick(select);stale(old);
  retry(pick('Replace Guidance'));
  const after=state();
  assert.equal(after.turn.active,'ally');assert.equal(after.turn.bonus,false);assert.equal(after.turn.actions,1);
  assert.equal(after.roomHost.sheets.ally.slots[0],1);
  assert.equal(after.roomHost.sheets.hero.slots[0],2);
  assert.deepEqual(after.effects.find(e=>e.caster==='hero'),other);
  assert.deepEqual(after.effects.filter(e=>e.caster==='ally').map(e=>[e.spell,e.target]),[['shield-of-faith','hero']]);
  assert.equal(after.roomHost.dice,before.roomHost.dice);
  pick('Dodge');pick('Cancel');assert.deepEqual(state(),after);
  pick('Dodge');retry(pick('Confirm'));
  assert.equal(state().turn.actions,0);assert(state().roomHost.fight.effects.ally.dodge);
  pick('End turn');assert.equal(view().actor,'hero');assert.equal(view().sheet.ac,before.units.hero.ac+2);
  console.log('PASS N4.2 companion Keep, stale Replace, confirmed slot, separate focus, Dodge and cold retry');
});
run('riders',{first:'hero',ally:'wizard',rolls:[[20,17],[6,1],[6,1],[6,1],[6,1],[20,2],[20,16],[8,6],[4,3]]},
({pick,has,retry,state,view,opts,hide,stale,packet})=>{
  pick('Guiding Bolt · Training dummy');pick('Confirm');pick('End turn');
  assert.equal(view().actor,'ally');
  assert.equal(state().effects[0].spell,'guiding-bolt');
  pick('Ray of Frost · Training dummy');retry(pick('Confirm'));
  assert.deepEqual(state().effects.map(e=>e.spell),['ray-of-frost']);
  assert.equal(state().units.sentinel.hp,50);
  retry(pick('End turn'));assert.equal(state().turnNo,3);
  pick('End turn');assert.equal(state().effects.length,0);
  const before=state();assert.equal(before.turnNo,4);
  pick('Magic Missile · Training dummy · All 3');
  assert(has('Confirm · Magic Missile · Training dummy · All 3 on this target · Slot 1'));
  assert.equal(state().roomHost.sheets.ally.slots[0],2);
  const q=packet('Confirm');
  hide(true);stale(q);hide(false);
  retry(pick('Confirm'));
  const s=state();
  assert.equal(s.roomHost.sheets.ally.slots[0],1);
  assert.deepEqual(s.last.choice.targets,Array(3).fill('sentinel'));
  assert.equal(s.last.events[0].darts.length,3);
  assert.equal(s.units.sentinel.hp,38);assert.deepEqual(s.roomHost.fight.hp,[38]);
  assert.equal(s.encounter.units.sentinel.hp,38);
  for(const edit of [x=>x.roomHost.fight.reaction={k:'hero'},x=>x.roomHost.fight.origins[0][1]++,
    x=>x.turnNo++,x=>x.units.ally.dead=true]){
    const bad=structuredClone(s);edit(bad);
    assert.throws(()=>Turns.preview(bad,opts));assert.throws(()=>Turns.change(bad,opts));
  }
  console.log('PASS N4.3 measured target, advantage, expiry, three darts, replay and held events');
});
run('ordinary',{near:true,damage:[1,10,3]},({pick,retry,state,has,opts})=>{
  assert(!has('Guiding Bolt'));assert(has('Inflict Wounds'));assert(!has('Sacred Flame'));
  const before=state();
  const partial=Turns.combat({...opts,geometryFor:(s,k)=>{
    const g=opts.geometryFor(s,k);
    g.observers[k].cells=g.cells.filter(p=>p.q!==3);
    return g;
  }});
  assert(!partial.actions(before).some(r=>r.label.startsWith('Attack')));
  pick('Attack · Training dummy');assert.equal(state().roomHost.dice,before.roomHost.dice);
  retry(pick('Confirm'));
  const s=state();assert(s.roomHost.dice>before.roomHost.dice);
  assert.equal(s.units.sentinel.hp,s.roomHost.fight.hp[0]);
  assert.equal(s.turn.actions,0);assert(!has('Attack'));
  pick('End turn');assert(!has('End turn'));
  console.log('PASS N4.4 ordinary companion action, House cursor, projected HP and incoming knockout hold');
});
run('knockout',{ally:'wizard',hp:2,rolls:[[4,2]]},({pick,retry,state,view,terminal,config,hide})=>{
  const review=pick('Magic Missile');
  assert.throws(()=>terminal(review));
  const q=pick('Confirm');retry(q);
  const proof=terminal(q);
  assert.equal(proof.result,'victory');assert(Object.isFrozen(proof.after.party.ally.slots));
  assert.deepEqual(proof.targets,['sentinel','sentinel','sentinel']);
  assert.equal(proof.actor,'ally');assert.equal(proof.spell,'magic-missile');
  assert.deepEqual(proof.cost,{mode:'slot',rank:1,pool:'slot-1',action:'action',units:1,before:2,after:1});
  assert.equal(proof.before.foe.hp,2);assert.equal(proof.after.foe.hp,0);
  assert.equal(proof.after.party.ally.slots[0],1);assert.equal(proof.after.party.hero.slots[0],2);
  assert.deepEqual(proof.rolls,[{sides:4,value:2}]);assert.deepEqual(proof.checks,[]);
  assert.equal(proof.before.dice,proof.after.dice);assert.equal(proof.before.clock,proof.after.clock);
  assert.equal(proof.after.turn.actions,0);assert.equal(proof.before.turn.actions,1);
  assert.throws(()=>terminal(review));assert.throws(()=>terminal(q,{},{revision:1}));
  const original=config().store.read(play);
  const bad=structuredClone(original);
  bad.snapshot.record.state.roomHost.sheets.ally.slots[0]++;
  assert.throws(()=>terminal(q,{store:{read:()=>bad}}));
  let reads=0;
  assert.throws(()=>terminal(q,{store:{read:()=>reads++?bad:original}}));
  assert.equal(reads,2);
  hide(true);assert.throws(()=>terminal(q));hide(false);
  assert.deepEqual(config().store.read(play),original);
  assert(!JSON.stringify(view()).includes(proof.journal.digest));
  assert.equal(state().units.sentinel.hp,0);assert.deepEqual(view().actions,[]);
  console.log('PASS N4.4 defeat returns no continuation or duplicate payment');
});
run('saves',{first:'hero',ally:'wizard',near:true,rolls:[[8,5],[20,9],[20,2],[20,18],[8,4]]},
({pick,state,retry,has})=>{
  pick('Sacred Flame · Training dummy');pick('Confirm');
  assert.equal(state().units.sentinel.hp,55); // cover would have prevented this
  pick('End turn');
  assert(!has('Fire Bolt'));
  pick('Shocking Grasp · Training dummy');retry(pick('Confirm'));
  assert.equal(state().units.sentinel.hp,51);
  assert.equal(state().effects[0].through,1);
  pick('End turn');
  assert.equal(state().turnNo,3);assert.deepEqual(state().effects,[]);
  console.log('PASS N4.5 measured save ignoring cover, armor advantage and Grasp expiry');
});
run('hold',{rolls:[[20,1]],damage:[1,10,2]},({state,pick,retry,has,opts})=>{
  pick('Hold Person · Training dummy · Slot 2');
  assert.equal(state().roomHost.sheets.ally.slots[1],2);
  retry(pick('Confirm'));assert.equal(state().roomHost.sheets.ally.slots[1],1);
  assert.equal(state().effects[0].condition,'paralyzed');
  pick('End turn');
  const before=state(),order=before.roomHost.fight.order;
  assert.equal(before.roomHost.dice,3);
  const bad=structuredClone(before);bad.saveTurns={sentinel:2};
  assert.throws(()=>Turns.preview(bad,opts));
  retry(pick('End turn'));
  const first=state();
  assert.equal(first.lastRepeat.turn,2);
  assert.equal(first.lastRepeat.results[0].save.passes,false);
  assert.equal(first.roomHost.dice,4);assert.equal(first.effects.length,1);
  assert.equal(first.clock,6);assert.equal(first.turnNo,3);
  assert.equal(first.revision,before.revision+1);
  assert.deepEqual(first.roomHost.fight.order,order);
  assert.equal(first.roomHost.fight.index,0);
  pick('End turn');retry(pick('End turn'));
  const second=state();assert.equal(second.saveTurns.sentinel,5);
  assert.equal(second.lastRepeat.results[0].save.passes,true);
  assert.equal(second.roomHost.dice,5);assert.deepEqual(second.effects,[]);
  assert.equal(second.clock,12);assert.equal(second.units.hero.hp,before.units.hero.hp);
  pick('End turn');assert(!has('End turn'));
  console.log('PASS N4.6 earned Hold Person, skipped attacks, failed and successful repeat, KO gate restored');
});
run('penalty',{ally:'bard',rolls:[[4,3],[20,1]]},({state,pick,retry,opts})=>{
  const s=state();
  const missing=Turns.combat({...opts,geometryFor:(s,k)=>({...opts.geometryFor(s,k),hearing:undefined})});
  assert(!missing.plans(s,[]).some(p=>p.id==='vicious-mockery'));
  pick('Vicious Mockery · Training dummy');pick('Confirm');
  assert.equal(state().units.sentinel.hp,57);
  pick('End turn');assert.equal(state().effects[0].through,2);
  retry(pick('End turn'));
  const after=state();
  assert.equal(after.roomHost.dice,5);assert.deepEqual(after.effects,[]);
  assert.equal(after.roomHost.fight.effects.hero.dodge,false);
  pick('End turn');pick('End turn');
  assert.equal(state().roomHost.dice,6);
  console.log('PASS N4.7 hearing required, one disadvantaged attack, no persistent Dodge');
});
run('terminal-save',{first:'hero',hp:4,rolls:[[8,5],[20,2]]},({pick,terminal,view})=>{
  pick('Guidance · Self');const active=pick('Confirm');
  assert.throws(()=>terminal(active)); // confirmed support did not end the encounter
  pick('End turn');
  pick('Sacred Flame · Training dummy');const result=terminal(pick('Confirm'));
  assert.equal(result.actor,'ally');assert.equal(result.journal.revision,5);
  assert.equal(result.cost.units,0);assert.equal(result.cost.mode,'cantrip');
  assert.equal(result.before.party.hero.focus.spell,'guidance');
  assert.deepEqual(result.after.party.hero.focus,result.before.party.hero.focus);
  assert.deepEqual(result.after.effects,result.before.effects);
  assert.equal(result.checks[0].kind,'save');assert.equal(result.checks[0].result.passes,false);
  assert.deepEqual(result.rolls,[{sides:8,value:5},{sides:20,value:2}]);
  assert.equal(result.damage[0].damage,5);assert.equal(result.after.foe.hp,0);
  assert.equal(result.after.foe.dead,false); // zero combat HP, no instant death
  assert.deepEqual(view().actions,[]);
  console.log('PASS N4.6 terminal save, prior caster focus, no slot and no inferred death');
});
run('terminal-attack',{ally:'wizard',hp:4,rolls:[[20,18],[10,6]]},({pick,terminal,config})=>{
  pick('Fire Bolt · Training dummy');const q=pick('Confirm');
  const result=terminal(q);
  assert.equal(result.checks[0].kind,'attack');assert.equal(result.checks[0].result.passes,true);
  assert.equal(result.damage[0].before,4);assert.equal(result.damage[0].after,0);
  const bad=config().store.read(play);
  bad.snapshot.record.events.at(-1).rolls[1].value=1;
  assert.throws(()=>terminal(q,{store:{read:()=>bad}}));
  const changed=structuredClone(config().house);changed.dice++;
  assert.throws(()=>terminal(q,{house:changed}));
  console.log('PASS N4.6 witnessed attack, altered damage roll and changed House origin refused');
});
