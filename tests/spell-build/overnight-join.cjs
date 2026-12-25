'use strict';
// N76. Run only named cases or a specific unproved section. No campaign data.
const assert=require('node:assert/strict');
const {isDeepStrictEqual:equal}=require('node:util');
const path=require('node:path'),os=require('node:os'),fs=require('node:fs');
const {createHash}=require('node:crypto');
const {library}=require('../spell-engine/pilot.cjs');
const F=require('./overnight-dispatch.cjs'),S=require('./overnight-selector.cjs');
const D=require('../../campaign/spell-build/integration/overnight-dispatch.cjs');
const {connect}=require('../../campaign/spell-reader.cjs');
const journal=require('../../campaign/session-journal40.cjs');
const root=path.join(__dirname,'../../evidence/production/spells/overnight');
const data=name=>require(path.join(root,name,'coverage.json'));
const prior=[...['world','area'].flatMap(k=>data(k).paidReplay.map(x=>({...x,path:k}))),
  ...data('selector').paid.map(x=>({...x,path:'selector'})),
  ...[...data('dispatch').checks.paidFields,data('dispatch').checks.cantrip].map(id=>({id,rank:library.lookup(id).level,mode:'field',path:'dispatch'}))];
// Board or room evidence stays credited to its own scene. N2.4's four
// direct settlements omitted the durable store and lost-reply retry.
const reused=prior.filter(x=>x.coldRetry&&x.mode==='field');
const fresh=D.ids.filter(id=>!reused.some(x=>x.id===id));
const group=id=>Object.hasOwn(F.choices,id)?'added':S.table.has(id)?'selector':'direct';
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const actor='hero',foe='guardian',ally='ally';
function fixture(id){
  if(group(id)==='added'){
    const {state:{spellLedger:ledger,...s},g,config,record}=F.field(id);
    return {s,g,config,ledger,rank:record.rank};
  }
  return require('./overnight-join-scenes.cjs').fixture(id);
}
function assess(id,s,n){
  const effects=n.effects.filter(e=>e.spell===id&&e.caster===actor);
  const hp=Object.entries(s.units).flatMap(([k,u])=>Number.isFinite(u.hp)&&n.units[k]?.hp!==u.hp?[[k,n.units[k].hp-u.hp]]:[]);
  const moved=Object.keys(s.units).filter(k=>!equal(s.units[k].position,n.units[k]?.position));
  const changed=Object.keys(n).filter(k=>!['last','revision','turn','spellLedger','casters','localChoice','fieldHost'].includes(k)&&!equal(n[k],s[k]));
  const kind=name=>({kind:name, ...effects.length?{links:effects.length}:{},...hp.length?{hp}:{},...moved.length?{moved}:{}});
  const life=effects.filter(e=>e.until===undefined||e.until===null||e.until>n.clock);
  const damage=hp.filter(([,diff])=>diff<0);
  if(id.startsWith('summon-')||id==='spirit-of-death'){
    const g=n.summons[n.last.local.group];
    assert(g.members.length===1&&g.order==='after-caster'&&life.length);
    const u=n.units[g.members[0]];assert(u.hp>0&&u.position);
    if(id==='summon-fey')assert(u.hp===30&&u.form==='fuming');
    return kind('summon');
  }
  if(id==='shape-water')assert.equal(effects[0].element.color,'#445566');
  if(id==='skill-empowerment')assert.equal(effects[0].skill,'Animal Handling');
  if(id==='healing-spirit')assert.deepEqual(effects[0].surface.center,{q:2,r:4,z:0});
  if(id==='goodberry'){
    const row=n.berries.at(-1);
    assert(row.owner===actor&&row.count===10&&row.until===n.clock+86400);return kind('berries');
  }
  if(id.endsWith('-restoration')){
    assert(s.units.ally.conditions.some(v=>v.id==='affliction'));
    assert(!n.units.ally.conditions.some(v=>v.id==='affliction'));return kind('cure');
  }
  if(id==='gust'||id==='druidcraft'){
    const event=n.last.events[0];assert(event.instant);
    if(id==='gust')assert.equal(event.sound,'Rustle');
    else assert.equal(event.look,'Rain');
    return kind('cue');
  }
  if(id==='lightning-lure'){
    assert.equal(n.last.events[0].pulled,5);assert(damage.length&&moved.includes('guardian'));return kind('pull');
  }
  if(id==='galders-speedy-courier'){assert(n.parcels.dispatches.hero);return kind('dispatch')}
  if(id==='purify-food-and-drink'){assert(!n.provisions.meal[0].poisons.length);return kind('provisions')}
  if(id==='spare-the-dying'){assert(n.units.ally.stable||n.units.ally.deathSaves?.stable);return kind('stable')}
  if(id==='find-traps'){assert(n.witnesses?.hero?.length);return kind('observation')}
  if(id==='create-or-destroy-water'){assert(n.stores.barrel.free===0);return kind('water')}
  if(id==='life-transference'){assert(n.units.hero.hp<s.units.hero.hp&&n.units.ally.hp>s.units.ally.hp);return kind('transfer')}
  if(damage.length)return kind('damage');
  if(hp.some(([,diff])=>diff>0))return kind('healing');
  if(life.length)return kind('effect');
  if(moved.length)return kind('movement');
  throw Error('unverified '+changed.join(',')+' '+Object.keys(n.last.local??{}).join(',')+' '+Object.keys(n.last).join(','));
}
function run(id){
  assert(fresh.includes(id));
  const {s:state,config,ledger,g,rank}=fixture(id),row=library.lookup(id);
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'field-join-')),dice=[];
  let store;
  const items=Object.fromEntries(state.casters.hero.components.items.map(i=>[i.type,i.type.replaceAll('-',' ')]));
  const house={clock:state.clock,revision:1,actor,members:{},sheets:{},world:{},delays:[],awards:{}};
  for(const k of [actor,ally]){
    house.members[k]={status:'alive',place:g.id,lines:[],immune:[]};
    house.sheets[k]={hp:state.units[k].hp};
  }
  function open(draw){
    store?.close();store=journal.open(tmp);
    return connect({state,ledger,house,options:{...config,items},play:'d'.repeat(32),rules:'4'.repeat(64),store,draw});
  }
  function request({actions,actor,revision,stamp},verb){
    const choices=actions.filter(a=>a.verb===verb);
    const x=choices.length===1?choices[0]:choices.find(a=>a.label.includes('Slot '+rank+' ')&&!a.label.includes('Ritual'));
    assert(x,'missing '+verb+' ('+choices.length+')');
    assert.doesNotMatch(x.label,/field-proof|opaque-witness|spellLedger|w-[a-f0-9]{64}/);
    return {actor,revision,stamp,id:x.id,operation:String(revision+1).padStart(32,'0')};
  }
  try{
    const r=open(n=>{
      const hit=id!=='lightning-lure'&&row.attack?.length||['vampiric-touch'].includes(id);
      const v=n===20?(hit?17:2):Math.min(3,n);
      dice.push([n,v]);return v;
    });
    const first=r.start(),start=r.snapshot().state;
    const confirm=request(r.choose(request(first,'ability')),'confirm');
    let response=r.choose(confirm),retry=h=>h.choose(confirm);
    const [[count,unit]]=row.casting,seconds=count*({hour:3600,minute:60,action:0,bonus:0}[unit]);
    if(seconds){
      const hold=r.snapshot().state;
      assert.equal(hold.pending.remaining,seconds);assert.equal(hold.turn.actions,0);
      assert.deepEqual(hold.spellLedger,start.spellLedger);assert.deepEqual(hold.casters,start.casters);
      const rev=response.revision,op='f'.repeat(32);
      retry=h=>h.advance(rev,op);response=retry(r);
    }
    const saved=r.snapshot(),paid=saved.state,q=paid.last.choice;
    assert(!paid.pending&&!paid.interrupt);assert.equal(paid.clock,start.clock+seconds);
    assert.equal(paid.clock,paid.fieldHost.clock);
    assert.equal(q.id,id);assert.equal(q.actor,actor);assert.equal(q.rank,rank);assert.equal(q.mode,rank?'slot':'cantrip');
    if(!seconds){assert.equal(paid.turn.actions,Number(unit==='bonus'));assert.equal(paid.turn.bonus,unit!=='bonus')}
    const old=start.casters.hero,current=paid.casters.hero;
    const expected=structuredClone(old.pools),pool=rank?(old.cls==='warlock'?'pact':'slot-'+rank):null;
    if(pool)expected[pool].remaining--;
    assert.deepEqual(current.pools,expected);assert.equal(paid.spellLedger.balances.hero.serial,start.spellLedger.balances.hero.serial+1);
    assert.deepEqual(paid.spellLedger.balances.ally,start.spellLedger.balances.ally);
    const spent=old.components.items.filter(i=>i.quantity>(current.components.items.find(x=>x.id===i.id)?.quantity??0)).map(i=>i.type);
    if(row.consumes)assert(spent.length,'material');
    const result=assess(id,start,paid);
    const cold=open(()=>assert.fail('retry drew a die'));
    assert.deepEqual(retry(cold),response);assert.deepEqual(cold.snapshot(),saved);
    return {id,rank,level:row.level,group:group(id),cls:old.cls,levelEarned:old.level,provider:q.provider,mode:q.mode,
      action:unit,seconds,pool,spent,targets:q.targets,draws:dice,result,coldRetry:true,digest:hash(saved)};
  }finally{store?.close();fs.rmSync(tmp,{force:true,recursive:true})}
}
module.exports={run,fixture,assess,prior,reused,fresh,group};
if(require.main===module){
  const [groupName,shard,count]=process.argv.slice(2);
  const list=count&&/^\d+$/.test(count)?fresh.filter(id=>group(id)===groupName).filter((_,i)=>i%Number(count)===Number(shard)):process.argv.slice(2);
  assert(list.length);
  for(const id of list)try{console.log(JSON.stringify(run(id)))}catch(e){
    console.error(id,e.message.slice(0,96).split('\n')[0],e.stack.split('\n').filter(x=>x.includes('.cjs:')).slice(0,3).map(x=>x.split('/').pop()).join(' '));process.exitCode=1;
  }
}
