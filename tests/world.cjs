// Synthetic Bell Lane campaign. No private files, network, device or global saves.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const W=require('../game/world.js');
const copy=x=>JSON.parse(JSON.stringify(x));
const reload=w=>W.restore(copy(w));
const step=(w,kind,fields={})=>W.apply(w,{id:'r'+w.revision,kind,...fields});
const go=(w,to)=>step(w,'travel',{to});
const wait=(w,minutes)=>step(w,'wait',{minutes});
const encounter=(w,outcome,hp,spent={})=>step(w,'encounter',{
  outcome,hp,spent,encounterId:'round-'+w.revision
});
const memory=(w,npc)=>W.view(w,npc).memories.join('\n');

test('class combinations, level benefits and public sheet survive reload',()=>{
  for(const [role,maxHp,maxSlots] of [['scout',10,1],['warden',12,1],['mystic',8,3]]) {
    const start=W.create({name:'Pip',role});
    assert.equal(start.pc.maxHp,maxHp);
    assert.equal(start.pc.maxSlots,maxSlots);
    assert.throws(()=>step(start,'level'));
    const w=reload(step(encounter(start,'victory',maxHp-1),'level'));
    assert.deepEqual(W.view(w).pc,w.pc);
    assert.deepEqual([w.pc.hp,w.pc.maxHp,w.pc.maxSlots,w.pc.level,w.pc.xp],
                     [maxHp+2,maxHp+3,maxSlots+1,2,0]);
    assert.equal(w.pc.stats[w.pc.focus],15);
    assert.equal(start.pc.level,1);
    W.view(w).pc.items.tonic=99;
    assert.equal(w.pc.items.tonic,1);
  }
  for(const bad of [{role:'constructor'},{name:'  '},{role:'scout',focus:'vigor'},
                    {role:'warden',focus:'agility'},{xp:100},{name:'<b>'}]) {
    assert.throws(()=>W.create(bad));
  }
});

test('atomic trade, ownership, transfer and exact retry after an interrupted save',()=>{
  let w=go(W.create(),'market');
  const saved=copy(w);
  const sale={kind:'buy',item:'lantern',id:'invoice'};
  const after=W.apply(w,sale);
  assert.deepEqual(w,saved);
  assert.deepEqual(W.apply(W.restore(saved),sale),after);
  assert.deepEqual(W.apply(reload(after),sale),after);
  assert.deepEqual([after.shop.items.lantern,after.pc.items.lantern,after.pc.gold,after.shop.gold],[0,1,2,18]);
  assert.throws(()=>W.apply(after,{...sale,item:'tonic'}),/conflict/);
  assert.throws(()=>step(after,'buy',{item:'tonic'}));
  w=step(after,'equip',{item:'lantern'});
  assert.throws(()=>step(w,'sell',{item:'lantern'}));
  w=step(step(w,'unequip',{item:'lantern'}),'sell',{item:'lantern'});
  assert.deepEqual([w.pc.gold,w.shop.gold,w.pc.items.lantern,w.shop.items.lantern],[5,15,0,1]);
  assert.throws(()=>step(w,'give',{who:'mara',item:'tonic'}));
  w=step(w,'give',{who:'ivo',item:'tonic'});
  assert.deepEqual([w.pc.items.tonic,w.people.ivo.items.tonic],[0,1]);
  assert.throws(()=>step(w,'give',{who:'ivo',item:'tonic'}));
  assert.throws(()=>step(w,'consume',{item:'tonic'}));
  w=step(step(w,'buy',{item:'tonic'}),'encounter',{encounterId:'practice',outcome:'withdrawal',hp:4});
  assert.throws(()=>step(w,'buy',{item:'tonic'}));
  w=reload(step(w,'consume',{item:'tonic'}));
  assert.deepEqual([w.pc.hp,w.pc.items.tonic],[8,0]);
});

test('one-shot timer boundaries, expiring and interrupted Glow, interrupted and completed rests',()=>{
  let w=step(W.create(),'cast',{spell:'glow'});
  assert.throws(()=>step(w,'cast',{spell:'glow'}));
  w=wait(w,4);
  assert.equal(w.gateOpen,false);
  w=wait(reload(w),1);
  assert.equal(w.gateOpen,true);
  w=wait(w,4);
  assert.deepEqual(W.view(w).effects,['Glow · 1 min']);
  w=wait(reload(w),1);
  assert.deepEqual(W.view(w).effects,[]);
  assert.throws(()=>step(w,'cast',{spell:'glow'}));
  w=encounter(w,'withdrawal',2,{safeguard:1});
  w=step(w,'rest',{minutes:10});
  assert.equal(w.pc.hp,5);
  w=step(w,'rest',{minutes:60});
  assert.deepEqual([w.minute,w.pc.hp,w.pc.slots,w.pc.safeguard],[30,5,0,0]);
  w=step(reload(w),'rest',{minutes:60});
  assert.deepEqual([w.minute,w.pc.hp,w.pc.slots,w.pc.safeguard],[90,10,1,1]);
  w=wait(step(step(w,'cast',{spell:'glow'}),'dismiss'),100);
  for(const word of ['Glow fades','clear the entrance','ferry left','interrupts your rest']) {
    assert.equal(w.journal.filter(x=>x.includes(word)).length,1);
  }
  assert.equal(w.glowUntil,null);
  assert.throws(()=>wait(w,-1));
});

test('all five connections both ways, two floor changes and concealed route persist',()=>{
  let w=W.create();
  assert.throws(()=>go(w,'hall'));
  assert.throws(()=>go(w,'loft'));
  assert.doesNotMatch(JSON.stringify([W.view(w),W.actions(w)]),/cellar|trapdoor|passage/i);
  w=go(go(w,'market'),'lane');
  assert.equal(w.minute,4);
  w=go(wait(w,1),'hall');
  assert.throws(()=>go(w,'cellar'));
  assert.throws(()=>step(w,'inspect'));
  w=go(w,'loft');
  assert.equal(W.view(w).floor,1);
  w=go(reload(w),'hall');
  w=step(step(w,'cast',{spell:'glow'}),'inspect');
  w=go(reload(w),'cellar');
  assert.equal(W.view(w).floor,-1);
  w=go(go(w,'market'),'cellar');
  w=go(go(w,'hall'),'lane');
  assert.equal(w.location,'lane');
  assert.equal(W.view(w).floor,0);
  assert.equal(w.passage,true);
  assert.throws(()=>go(w,'cellar'));
  assert.deepEqual(reload(w),w);
});

test('witnesses retain separate claims, promises and alternate outcomes after absence',()=>{
  let w=step(step(W.create(),'ask',{who:'mara'}),'promise');
  w=step(go(w,'market'),'ask',{who:'ivo'});
  assert.match(memory(w,'mara'),/promised Mara/);
  assert.doesNotMatch(memory(w,'ivo'),/promised Mara/);
  assert.match(memory(w,'ivo'),/still in fog/);
  assert.doesNotMatch(memory(w,'mara'),/still in fog/);
  assert.match(W.view(w).journal.join('\n'),/mist has lifted/);
  const negotiated=wait(step(reload(w),'signal'),1440);
  assert.equal(negotiated.quest,'arranged');
  assert.equal(negotiated.pc.gold,10);
  assert.match(memory(negotiated,'mara'),/Ivo sent/);
  assert.throws(()=>step(negotiated,'signal'));
  const loft=go(go(wait(go(w,'lane'),1),'hall'),'loft');
  const justInTime=step(wait(loft,29-loft.minute),'signal');
  assert.equal(justInTime.quest,'rung');
  assert.equal(justInTime.pc.gold,12);
  const missed=wait(loft,30-loft.minute);
  assert.equal(missed.quest,'missed');
  assert.throws(()=>step(missed,'signal'));
  assert.equal(wait(W.create(),31).quest,'missed');
  let late=missed;
  for(let i=0;i<125;i++) late=wait(late,1440);
  late=reload(late);
  assert.equal(late.pc.gold,8);
  assert.match(memory(late,'mara'),/promised Mara/);
  assert.doesNotMatch(memory(late,'ivo'),/mist has lifted|promised Mara/);
  assert.throws(()=>W.view(late,'unknown'));
});

test('victory, truce, withdrawal and defeat each settle once with correct witnesses and resources',()=>{
  for(const [outcome,hp,place,gold] of [['victory',5,'lane',11],['negotiated',8,'lane',10],
                                        ['withdrawal',4,'lane',8],['defeat',0,'market',8]]) {
    const w=W.create();
    const c={kind:'encounter',id:'end',encounterId:'trial',outcome,hp,spent:{tonic:1,slots:1,safeguard:1}};
    const next=reload(W.apply(w,c));
    assert.deepEqual([next.pc.hp,next.location,next.pc.gold],[hp,place,gold]);
    assert.deepEqual([next.pc.items.tonic,next.pc.slots,next.pc.safeguard],[0,0,0]);
    assert.equal(next.encounters.length,1);
    const message=next.journal[1];
    assert(W.view(next,'mara').memories.includes(message));
    assert(!W.view(next,'ivo').memories.includes(message));
    assert.deepEqual(W.apply(next,c),next);
    assert.deepEqual(W.apply(next,{...c,id:'retry'}),next);
    assert.throws(()=>W.apply(next,{...c,id:'retry',hp:3}),/conflict/);
    if(hp===0) {
      assert.equal(W.actions(next).length,1);
      assert.equal(W.actions(next)[0].command.kind,'rest');
      assert.throws(()=>encounter(next,'victory',10));
    }
  }
  assert.throws(()=>encounter(W.create(),'victory',11));
  for(const result of ['victory','withdrawal']) {
    const carried=reload(encounter(W.create(),result,0));
    assert.deepEqual([carried.pc.hp,carried.location,carried.encounters[0].outcome],[0,'market',result]);
    const interrupted=W.apply(carried,W.actions(carried)[0].command);
    assert.equal(interrupted.pc.hp,0);
    const rested=W.apply(reload(interrupted),W.actions(interrupted)[0].command);
    assert.equal(rested.pc.hp,rested.pc.maxHp);
    assert.equal(rested.encounters.length,1);
    assert(rested.pc.gold===carried.pc.gold);
  }
  assert.throws(()=>encounter(W.create(),'negotiated',7,{tonic:-1}));
  assert.throws(()=>encounter(W.create(),'withdrawal',5,{slots:2}));
  assert.throws(()=>encounter(W.create(),'fake',5));
});

test('offered choices replay through the same rules and stale or forged inputs fail',()=>{
  const w=W.create();
  for(const choice of W.actions(w)) {
    const next=W.apply(w,choice.command);
    assert.equal(next.revision,1);
    assert.deepEqual(next,reload(next));
  }
  const menu=W.actions(w), after=wait(w,5);
  assert.throws(()=>W.apply(after,menu[0].command));
  assert.throws(()=>step(w,'wait',{minutes:5,gold:9}));
  for(const change of [v=>v.pc.gold++,v=>v.pc.hp=-1,v=>v.history.pop(),
                        v=>v.history.push(...v.history),v=>v.version++,v=>v.hidden=true]) {
    const damaged=copy(after);
    change(damaged);
    assert.throws(()=>W.restore(damaged));
  }
});
