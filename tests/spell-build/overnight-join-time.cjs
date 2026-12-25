'use strict';
// Exercise the actual proposal in a disposable module tree. Never patch the shared reader here.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {execFileSync}=require('node:child_process'),{createHash}=require('node:crypto');
const {library}=require('../spell-engine/pilot.cjs'),J=require('./overnight-join.cjs');
const {connect}=require('../../campaign/spell-reader.cjs'),journal=require('../../campaign/session-journal40.cjs');
const root=path.resolve(__dirname,'../..'),pkg='campaign/spell-build/integration';
const policy=require('../../campaign/spell-build/integration/overnight-join-time.cjs');
const ordinary=['feign-death','detect-magic','water-breathing','water-walk'];
const ids=[...policy.ids,...ordinary];
function prepare(tmp){
  const d=path.join(tmp,pkg),files=['overnight-dispatch.cjs','overnight-high-more.cjs'];
  fs.mkdirSync(d,{recursive:true});
  for(const parent of ['campaign','campaign/spell-build',pkg]){
    for(const name of fs.readdirSync(path.join(root,parent))){
      const file=path.join(parent,name),to=path.join(tmp,file);
      if(fs.existsSync(to))continue;
      if(parent===pkg&&files.includes(name))fs.copyFileSync(path.join(root,file),to);
      else fs.symlinkSync(path.join(root,file),to);
    }
  }
  if(!require(path.join(root,pkg,'overnight-dispatch.cjs')).openTimed){
    const patch=fs.readFileSync(path.join(root,'evidence/production/spells/overnight/field-join/integration.patch'),'utf8');
    for(const name of files){
      const file=path.join(pkg,name),hunk=patch.split(/(?=^--- a\/)/m).find(part=>part.startsWith('--- a/'+file+'\n'));
      assert(hunk&&hunk.split('\n')[1]==='+++ b/'+file);
      fs.writeFileSync(path.join(tmp,'scoped.diff'),hunk);
      execFileSync('patch',['--batch','--fuzz=0','-i','scoped.diff',file],{cwd:tmp,stdio:'ignore',timeout:3000});
    }
  }
  return require(path.join(d,'overnight-dispatch.cjs'));
}
function scene(id){
  let z;
  for(const group of ['high-more','high-spells','remaining-field']){
    if(require(path.join(root,pkg,'overnight-'+group+'.cjs')).ids.includes(id)){
      z=require('./overnight-'+group+'.cjs').fixture(id);break;
    }
  }
  if(!z){
    const {s:state,ledger,g,config:options,rank}=J.fixture(id);
    const record=J.group(id)==='added'?require('./overnight-dispatch.cjs').field(id).record:
      J.group(id)==='selector'?require('./overnight-selector.cjs').sample(id).record:null;
    z={rank,g,config:{state,ledger,geometryFor:()=>g,library,selection:[id]},options,reviewed:{record}};
  }
  const {rank,g,config,options,reviewed:{record}}=z,s=config.state;
  if(id==='plant-growth')Object.assign(record,{use:'enrichment',exclude:[],calendarReviewed:true,yearEnds:28800+365*86400});
  if(id==='ceremony')config.intervalFor=t=>{
    assert.equal(t.clock,4200);assert.equal(t.fieldHost.clock,t.clock);assert.equal(t.pending.remaining,0);
    return {actor:'hero',verified:true,revision:t.revision,stamp:g.stamp,token:record.token,place:g.id,
      from:0,through:4200,people:record.people,maxFeet:5};
  };
  if(record)config.approvedFor=t=>[{label:'Reviewed choice',record:{...structuredClone(record),revision:t.revision}}];
  const p=s.casters.hero;
  if(p.cls==='wizard')p.components.items.push({id:'book',type:'book',owner:'hero',quantity:1,copper:0});
  const house={clock:s.clock,revision:1,actor:'hero',members:{},sheets:{},world:{},delays:[],awards:{}};
  for(const k of ['hero','ally']){
    house.members[k]={status:'alive',place:g.id,lines:[],immune:[]};
    house.sheets[k]={hp:s.units[k].hp};
  }
  config.house=house;config.items=Object.fromEntries(p.components.items.map(i=>[i.type,i.type.replaceAll('-',' ')]));
  config.play='e'.repeat(32);config.rules='6'.repeat(64);
  return {rank,config,options};
}
function result(id,n,s){
  const memories=()=>require('../../campaign/spell-rulings/knowledge.cjs').view(n,'hero').memories;
  switch(id){
    case 'plant-growth':{
      const fern=n.places.field.vegetation.fern;
      assert.equal(fern.enrichedUntil,n.clock+365*86400);assert(!fern.overgrown);
      return {kind:'enrichment',until:fern.enrichedUntil};
    }
    case 'ceremony':assert.equal(n.rites.records.length,1);return {kind:'rite'};
    case 'forbiddance':assert(Object.values(n.wards).some(w=>w.spell===id&&w.start===n.clock));return {kind:'ward'};
    case 'find-familiar':assert.equal(n.familiarOwners.hero,'scout');return {kind:'familiar'};
    case 'drawmijs-instant-summons':assert(n.inscribedGems.stone);return {kind:'inscription'};
    case 'commune':case 'contact-other-plane':assert.equal(n.oracles.hero.audiences[0].start,n.clock);return {kind:'audience'};
    case 'divination':case 'augury':assert.equal(n.oracles.hero.count[id],1);assert.equal(memories().length,1);return {kind:'oracle'};
    case 'identify':case 'commune-with-nature':assert(memories().length);return {kind:'memory'};
    case 'locate-animals-or-plants':assert(n.witnesses.hero[0].includes('120'));return {kind:'observation'};
    case 'leomunds-tiny-hut':assert(Object.keys(n.shelters).length);return {kind:'shelter'};
    case 'phantom-steed':assert(Object.keys(n.summons).length);return {kind:'summon'};
    default:return J.assess(id,s,n);
  }
}
function exercise(id,D){
  assert(ids.includes(id));
  const {rank,config,options}=scene(id),ritual=id!=='plant-growth',row=library.lookup(id);
  const [count,unit]=row.casting[ritual?0:1],seconds=(ritual?600:0)+count*({hour:3600,minute:60,action:6}[unit]);
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'field-time-')),draws=[];
  let store,current;
  function open(draw){
    store?.close();store=journal.open(dir);
    return current=ordinary.includes(id)?connect({...config,store,draw,options:{...options,items:config.items}}):D.openTimed({...config,store,draw});
  }
  function request({actor,revision,stamp,actions},verb){
    const matches=actions.filter(a=>a.verb===verb&&(verb!=='ability'||!ritual||a.label.includes('Ritual')));
    assert.equal(matches.length,1,verb+' '+matches.length);
    assert.doesNotMatch(JSON.stringify(actions),/w-[a-f0-9]{64}|field-proof|field-choice|localChoice|spellLedger|private-herb/);
    return {actor,revision,stamp,id:matches[0].id,operation:String(revision+1).padStart(32,'0')};
  }
  try{
    const r=open(d=>{const n=d===20?19:Math.min(3,d);draws.push([d,n]);return n});
    const first=r.start(),start=r.snapshot().state;
    const view=r.choose(request(first,'ability'));
    let reply=r.choose(request(view,'confirm'));
    const held=r.snapshot().state;
    assert.equal(held.pending.remaining,seconds);assert.equal(held.turn.actions,0);
    assert.deepEqual(held.spellLedger,start.spellLedger);assert.deepEqual(held.casters,start.casters);
    const rev=reply.revision,op='f'.repeat(32);
    const retry=h=>h.advance(rev,op);
    if(id==='commune'){
      const approve=config.approvedFor,prior=r.snapshot();
      // Re-open with terminal authorization revoked, then with it restored.
      config.approvedFor=(t,...args)=>t.clock===seconds?[]:approve(t,...args);
      const revoked=open(()=>assert.fail('revoked draw'));
      assert.throws(()=>revoked.advance(rev,'b'.repeat(32)),/Unsupported field authorization/);
      assert.deepEqual(revoked.snapshot(),prior);
      config.approvedFor=approve;
      reply=retry(open(d=>{const n=Math.min(d,3);draws.push([d,n]);return n}));
    }else reply=retry(r);
    const saved=current.snapshot(),paid=saved.state,q=paid.last.choice;
    assert(!paid.pending&&!paid.interrupt);assert.equal(paid.clock,start.clock+seconds);assert.equal(paid.fieldHost.clock,paid.clock);
    assert.equal(q.id,id);assert.equal(q.mode,ritual?'ritual':'slot');assert.equal(q.rank,rank);
    const p=start.casters.hero,n=paid.casters.hero,pools=structuredClone(p.pools),pool=ritual?null:'slot-'+rank;
    if(pool)pools[pool].remaining--;
    assert.deepEqual(n.pools,pools);assert.deepEqual(paid.spellLedger.balances.ally,start.spellLedger.balances.ally);
    if(ritual)assert.deepEqual(paid.spellLedger,start.spellLedger);
    else assert.equal(paid.spellLedger.balances.hero.serial,start.spellLedger.balances.hero.serial+1);
    const spent=p.components.items.filter(i=>i.quantity>(n.components.items.find(x=>x.id===i.id)?.quantity??0)).map(i=>i.type);
    if(id==='forbiddance'){assert.equal(start.wardCalendar.day,1);assert.deepEqual(spent,[])}
    else if(row.consumes)assert(spent.length,'material');
    const outcome=result(id,paid,start);
    const cold=open(()=>assert.fail('cold reroll'));
    assert.deepEqual(retry(cold),reply);assert.deepEqual(cold.snapshot(),saved);
    return {id,rank,cls:p.cls,provider:q.provider,mode:q.mode,seconds,pool,spent,draws,result:outcome,coldRetry:true,
      digest:createHash('sha256').update(JSON.stringify(saved)).digest('hex')};
  }finally{store?.close();fs.rmSync(dir,{recursive:true,force:true})}
}
module.exports={ids,prepare,exercise,scene};
if(require.main===module){
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'timed-check-'));
  try{
    const D=prepare(tmp);
    for(const id of process.argv.slice(2))try{console.log(JSON.stringify(exercise(id,D)))}
    catch(e){console.error(id,e.message.split('\n')[0].slice(0,85),e.stack.split('\n').filter(x=>x.includes('.cjs:')).slice(0,3).map(x=>x.split('/').pop()).join(' '));process.exitCode=1}
  }finally{fs.rmSync(tmp,{recursive:true,force:true})}
}
