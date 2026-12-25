'use strict';
// Standalone, read-only run. One ordinary learning slot proves a power is
// reachable without any Order bonus. Spend only on a disposable turn.
const assert=require('node:assert/strict');
const {mock}=require('node:test');
const {fingerprint}=require('../../rules-expansion/record.cjs');
const {classEngine}=require('../index.cjs');
const {powers}=require('../mystic/index.cjs');
const {Characters:C}=require('../../game-runtime.cjs');
const spec={cls:'mystic',path:'mystic-soul-knife',actor:'hero',level:5};

function field(){
  // Survey input only. Use the real placement, visibility and turn readers.
  const geometry=require('../../room-geometry43.cjs'),at=x=>[0,x,0];
  const cells=[0,1,2].map(x=>({at:at(x),neighbors:(x===1?[0,2]:[1]).map(at)}));
  mock.method(geometry,'load',()=>({floors:[{fit:{extent:[3,1]}}],places:{test:{cells}}}));
  mock.method(geometry,'proximity',()=>({records:{armor:{}}}));
  mock.method(require('../../dm-house-sources43.cjs'),'sources',()=>({}));
  mock.method(require('../../dm-house-crossings43.cjs'),'bind',()=>({}));
  const K=C.creator2,draft=K.defaults('mystic');
  draft.picks['mystic-order']=['soul-knife'];
  const partyBuild=K.party(C.house43.creator.adjust(draft),{...K.defaults('fighter'),name:'Pip'});
  const s=require('../../dm-house-events43.cjs').start({inventory:{entry:'test'}},
    {partyBuild,seed:17,play:'e'.repeat(32)});
  for(let level=2;level<=spec.level;level++){
    const a=s.sheets.hero,award={level,cause:'fixture',actor:a.id};
    const choices=level===4?{'growth-asi-one':['int'],'growth-asi-two':['int']}:{};
    const {picks}=C.growth.options(a,level,choices);
    s.sheets.hero=C.growth.apply(a,{level,picks},{level:a.level,queue:[award]});
  }
  Object.assign(s.members.hero,{position:at(1),light:{kind:'test',until:100}});
  s.members.ally.position=at(0);
  s.sheets.hero.hp=s.sheets.ally.hp=1;
  s.fight={place:'test',party:['hero','ally'],order:['hero','ally','enemies'],index:0,
    field:{places:['test'],links:[],footprint:1},hp:[20],origins:[at(2)]};
  return s;
}

function rehearse(engine,build,scene,cases){
  // Field and effective defenses come from the compact observer. The
  // learning list and actions belong to the desktop build under test.
  const units={hero:{hp:1,maxHp:C.profile(scene.sheets.hero).maxHp},ally:{hp:1,maxHp:C.profile(scene.sheets.ally).maxHp},
    foe1:{hp:20,maxHp:20,saves:{dex:0,con:0,int:0}}};
  assert.equal(scene.sheets.hero.resources.psi,build.sheet.maxPsi);
  const turn=engine.turn(build,{scene,units,draws:Array(8).fill(1)});
  const start=turn.start(),options=turn.options(start),targets={hostile:'foe1',self:'hero',ally:'ally'};
  let sent=0;
  for(const {row,cards,preview} of cases){
    const e=preview.info.effect;
    for(const c of cards)for(const kind of c.target){
      const target=targets[kind],matches=options.filter(o=>o.target===target&&o.feature===c.id&&
        o.cost===row.cost&&o.type===c.type&&o.timing===c.timing);
      assert.equal(matches.length,1,row.id);
      const state=turn.send(start,{offer:matches[0].offer,actor:spec.actor,revision:0,request:'trial'});
      const {result}=state.entries[0],u=state.units[target];
      assert.equal(state.left.psi,start.left.psi-row.cost,row.id);
      assert.equal(state.spent[c.timing],true,row.id);
      assert.equal(result.target,target,row.id);
      if(e.save)assert.equal(result.save.passes,false,row.id);
      if(e.damage){
        assert.equal(result.damage.entries[0].type,c.type??e.damage.type,row.id);
        assert.equal(u.hp,units[target].hp-e.damage.count,row.id);
      }else if(e.heal)assert.equal(u.hp,units[target].hp+e.heal.count,row.id);
      else assert.equal(u.temp,e.temp,row.id);
      sent++;
    }
  }
  return sent;
}

function run(){
  const engine=classEngine(),{summary,rows}=engine.coverage();
  const base=engine.build(spec),{disciplines,talents,orderById}=powers;
  const banned=orderById.get('clairvoyant');
  assert.deepEqual(banned.fixed,[]);
  const others=[...orderById.values()].filter(o=>o!==banned);
  const unique=banned.features.filter(f=>!others.some(o=>o.features.some(x=>x.id===f.id)));
  const ids=list=>list.map(v=>v.id);
  // Require the complete sourced roster in the non-Clairvoyant ordinary
  // menu. No arbitrary subset or family of disciplines can be dropped.
  for(const [slot,source] of Object.entries({disciplines,talents}))
    assert.deepEqual(base.steps[0].options.find(o=>o.id===slot).options,ids(source));
  const slots=base.sheet.learning;
  const builds=Math.max(Math.ceil(disciplines.length/slots.disciplines.length),
    Math.ceil(talents.length/slots.talents.length));
  const expected=new Map(rows.map(r=>[r.id,r])),checked=[],visited=new Set(),scene=field();
  let aboveLimit=0,offers=0;
  for(let i=0;i<builds;i++){
    const picks=structuredClone(base.steps.map(s=>s.picks));
    for(const [slot,source] of Object.entries({disciplines,talents})){
      let j=i*slots[slot].length;
      for(const p of picks)p[slot]=p[slot].map(()=>source[j++%source.length].id);
    }
    const build=i===0?base:engine.build({...spec,picks:Object.fromEntries(picks.map((p,k)=>[k+1,p]))});
    assert.deepEqual(build.steps.map(s=>s.picks),picks);
    const plan=engine.plan(build); // Independently reconstruct all five levels.
    assert.equal(build.sheet.limit,5);
    assert.equal(build.sheet.maxPsi,27);
    assert(!ids(unique).some(id=>plan.earned.includes(id)));
    const granted=ids(build.sheet.learning.origins);
    assert.deepEqual(ids(plan.powers),ids(rows.filter(r=>granted.includes(r.power))));
    const batch=[];
    const cardCount=plan.powers.filter(r=>r.hasTurnAction).length;
    assert.equal(cardCount,new Set(plan.actions.cards.map(c=>JSON.stringify(c.ref))).size);
    for(const row of plan.powers){
      if(visited.has(row.power))continue; // Padding slots reuse earlier powers.
      const {state,starts,hasTurnAction,...source}=row;
      assert.deepEqual(source,expected.get(row.id));
      assert.equal(state,row.status,row.id);
      assert(starts<=spec.level&&expected.delete(row.id),row.id);
      const ref={id:row.power,mode:row.mode,cost:row.cost};
      const preview=powers.preview(build.sheet,ref);
      assert.deepEqual([preview.id,preview.mode,preview.cost],[row.power,row.mode,row.cost]);
      const cards=plan.actions.cards.filter(c=>c.ref.id===ref.id&&c.ref.mode===ref.mode&&c.ref.cost===ref.cost);
      assert.equal(!!cards.length,hasTurnAction,row.id);
      if(hasTurnAction)assert(state==='supported'&&!preview.reasons.length,row.id);
      if(state==='held')assert(row.reason&&!cards.length,row.id);
      const item={row,preview,cards};
      checked.push(item);
      if(hasTurnAction)batch.push(item);
    }
    for(const d of disciplines.filter(d=>granted.includes(d.id)&&!visited.has(d.id))){
      for(const m of d.modes.filter(m=>!m.costs.length)){
        assert(m.minimumPsi>build.sheet.limit);
        assert.throws(()=>powers.preview(build.sheet,{id:d.id,mode:m.id,cost:m.minimumPsi}),/unavailable psi cost/);
        aboveLimit++;
      }
    }
    for(const id of granted)visited.add(id);
    if(batch.length)offers+=rehearse(engine,build,scene,batch);
  }
  assert.equal(expected.size,0);
  assert.equal(aboveLimit,summary.excluded);
  assert.equal(visited.size,disciplines.length+talents.length);
  const direct=checked.filter(x=>x.cards.length),held=checked.filter(x=>x.row.state==='held');
  const warnings=checked.filter(x=>x.row.state==='supported'&&x.preview.reasons.length);
  const cards=direct.flatMap(x=>x.cards);
  const grouped=(array,key,format)=>Object.fromEntries(Object.entries(Object.groupBy(array,key))
    .map(([name,items])=>[name,format(items)]));
  const queue=items=>items.map(x=>x.row.id);
  const totals=items=>({total:items.length,held:items.filter(x=>x.row.state==='held').length,
    offlineOnly:items.filter(x=>x.row.state==='supported'&&!x.cards.length).length,
    direct:items.filter(x=>x.cards.length).length});
  assert(offers>=cards.length&&cards.length>0);
  return {
    run:'node campaign/character-build/class-engine/mystic-run.cjs',
    scope:'Desktop class engine v2. One legal learning history per shared power. Excludes Order features and gameplay.',
    evidence:summary.through,revision:base.rules[0].revision,...spec,builds,
    disciplines:disciplines.length,talents:talents.length,aboveLimitRefused:aboveLimit,
    excludedOrder:banned.id,excludedOrderFeatures:ids(unique),excludedSharedPowers:0,
    cases:totals(checked),supportedIncludingDirect:checked.length-held.length,modes:summary.modes,
    byKind:grouped(checked,x=>x.row.kind,totals),byFamily:grouped(checked,x=>x.row.family,totals),
    trials:{observerLevel:scene.sheets.hero.level,psi:scene.sheets.hero.resources.psi,
      draws:'All ones, fresh turn per offer',cards:cards.length,offersExecuted:offers,
      actions:grouped(cards,c=>c.name,items=>({costs:[...new Set(items.map(c=>c.cost))],
        targets:items[0].target,types:items.map(c=>c.type).filter(Boolean)}))},
    casesSHA256:fingerprint(checked),
    inspect:'node campaign/character-build/class-engine/inspect.cjs --level 5 --power <id>',
    warningsOnSupported:warnings.length,
    previewWarnings:grouped(warnings,x=>x.preview.reasons.join(' | '),queue),
    heldByReason:grouped(held,x=>x.row.reason,queue)
  };
}
if(require.main===module){
  try{console.log(JSON.stringify(run(),null,2))}
  finally{mock.restoreAll()}
}
