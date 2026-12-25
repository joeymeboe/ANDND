'use strict';
// Offline price evidence only. No character grants, phone routes or Order features.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const ua=require('../mystic/ua-powers/index.cjs'),expansion=require('../mystic/expansion/index.cjs');
const powers=require('../mystic/powers.cjs');
const talents=require('../../mystic/n181-talents.cjs');
const focus=require('../../mystic10/n75-focus.cjs');
const school=require('../../mystic/n194-wu.cjs');

const root=path.resolve(__dirname,'../../..');
const stages=['201/grasp','201/movement','206','208','211','214','218','222','225','231','235'];
const read=name=>fs.readFileSync(path.join(root,name),'utf8');
const load=name=>JSON.parse(read('evidence/production/spells/overnight/mystic-'+name+'.json'));
const hash=text=>createHash('sha256').update(text).digest('hex');
const key=r=>[r.power,r.mode??'talent',r.cost].join('/');
const held=r=>r.status==='held';

function accepted(){
  const base='disciplines-194/rollup/';
  const inventory=load(base+'inventory'),pins=load(base+'pins');
  const changes=stages.flatMap(id=>[load(id+'/delta'),load(id+'/paths')]);
  // Pin the reviewed sequence, including the exact rows accepted from staged
  // proposals. A new proposal cannot promote itself by editing the evidence.
  assert.equal(hash(JSON.stringify([inventory,pins,...changes])),
    '4e16cfe3fce7e29073d5dd128255a21947252799c1ad1b658ae50296cb4cedf9','Mystic evidence through N235');
  const writers=pins.chain;
  writers['campaign/mystic10/n75-focus.cjs']='4001b0a28808550ed5d980615b4030dc039c191207bc1ef5ef62b71999df47f1';
  const prices=inventory.records.filter(r=>r.kind==='mode');
  const index=new Map(prices.map(r=>[key(r),r]));
  function checkCounts(mark,id){
    const missing=prices.filter(held);
    assert.deepEqual([prices.length-missing.length,missing.length,new Set(missing.map(r=>r.mode)).size],
      [mark.available,mark.held,mark.modesWithHolds],id);
  }
  stages.forEach((id,i)=>{
    const delta=changes[2*i],paths=changes[2*i+1];
    checkCounts(delta.before,id);
    for(const update of delta.updates){
      const row=index.get(key(update)),heads=update.heads??update.classHeads;
      assert(row&&held(row)&&row.minimum===update.minimum,key(update));
      assert(heads.length===2&&heads.every(h=>/^[a-f0-9]{64}$/.test(h)),key(update));
      row.status='accepted';
      if(update.runtimeMinimum)row.runtimeMinimum=update.runtimeMinimum;
    }
    checkCounts(delta.after,id);
    for(const [name,pin] of Object.entries(paths)){
      if(Object.hasOwn(writers,name))assert.equal(writers[name],pin.before,name);
      writers[name]=pin.after;
    }
  });
  // The compact board now takes Knock Back's DC from the rebuilt Mystic
  // sheet. Keep both links in the chain without modifying historic receipts.
  for(const [file,before,after] of [
    ['n89-board','23113d641ec58f8d6bbc93ec19a82f07018a084d7fa4d82c4b28d8fb3d0ebed1',
      'a57c59e2ae5d5642190db7f340686acf1a7b6c63f0628ca06297d0641551676f'],
    ['n206-knock','8ade6fb1cbac80cd3d8b933cd872fbb12410a7511ee63098db3bd75aa524c53a',
      'bc9064f771e39ae60911dbf3ce2701d3237ea7422d2b8ae46f873c3a13f27406']
  ]){
    const name='campaign/mystic10/'+file+'.cjs';
    assert.equal(writers[name],before,name);
    writers[name]=after;
  }
  for(const [name,expected] of Object.entries(writers)){
    assert(/^campaign\/mystic(?:10)?\/[a-z0-9-]+\.cjs$/.test(name),name);
    assert.equal(hash(read(name)),expected,'Mystic writer '+name);
  }
  return inventory;
}

function coverage(){
  const {sources,records,excluded}=accepted(),rows=[];
  const readers={UA:ua,expansion};
  const projection=Object.values(readers).map(({source,talents,disciplines})=>({source,talents,disciplines}));
  assert.equal(hash(JSON.stringify(projection)),
    '9866d58a6ced6cdfeeb7e02c397117fbfcbc1518969ba8fe14e41b2b3a0b3769','Mystic source definitions');
  assert.deepEqual(powers.limits,[2,2,3,3,5]);
  assert.deepEqual(powers.disciplines,projection.flatMap(p=>p.disciplines));
  assert.deepEqual(powers.talents,projection.flatMap(p=>p.talents));
  const index=new Map(records.map(r=>[key(r),r])),outside=[];
  assert.equal(index.size,records.length);
  const tiers=new Map(powers.tiers.map(t=>[t.power+'/'+t.mode,t]));
  assert.equal(tiers.size,powers.tiers.length);
  for(const [source,reader] of Object.entries(readers)){
    assert.equal(reader.source.digest,sources[source]);
    function add(def,kind,item,mode){
      const family=def.family??'talents',power=def.id,owner=power+'/'+mode;
      const costs=kind==='focus'?[0]:item.costs;
      const levels=powers.limits.map((limit,i)=>i+1<(item.minLevel??1)?[]:costs.filter(c=>c<=limit));
      if(kind!=='focus'){
        const tier=tiers.get(owner);
        assert(tier&&tiers.delete(owner),owner);
        assert.deepEqual(tier.costs,costs,owner);
        assert.deepEqual(tier.levels,levels,owner);
      }
      if(!costs.length){
        assert(item.minimumPsi>5&&item.excluded,owner);
        outside.push({source,family,power,mode,reason:item.excluded,minimumPsi:item.minimumPsi});
      }
      for(const cost of costs){
        const k=key({power,mode,cost}),entry=index.get(k),minimum=levels.findIndex(a=>a.includes(cost))+1;
        assert(entry&&index.delete(k)&&minimum>0,k);
        assert.deepEqual([entry.source,entry.family,entry.kind,entry.minimum],[source,family,kind,minimum],k);
        const status=held(entry)?'held':'supported';
        const row={id:'mystic/'+kind+'/'+k,source,family,power,mode,cost,minimum,kind,status};
        if(held(entry)){
          assert(entry.reason,k);
          row.reason=entry.reason;
        }
        if(entry.runtimeMinimum>minimum)row.runtimeMinimum=entry.runtimeMinimum;
        rows.push(row);
      }
    }
    for(const t of reader.talents)add(t,'talent',t,null);
    for(const d of reader.disciplines){
      add(d,'focus',d.focus,'focus');
      for(const m of d.modes)add(d,'mode',m,m.id);
    }
  }
  assert.equal(index.size+tiers.size,0,'Unmatched Mystic evidence or tiers');
  assert.deepEqual(outside,excluded);
  const of=kind=>rows.filter(r=>r.kind===kind);
  const active=kind=>of(kind).filter(r=>!held(r));
  assert.deepEqual(new Set(active('talent').map(r=>r.power)),talents.ids);
  assert.deepEqual(new Set(active('focus').map(r=>r.power)),new Set([...school.focuses,...Object.keys(focus.grants)]));
  // The original dispatcher and the three special writers sit outside school.modes.
  const direct=records.filter(r=>r.writer==='index.cjs').map(r=>r.mode);
  const supported=new Set(active('mode').map(r=>r.mode));
  assert.deepEqual(supported,new Set([...school.modes,...direct,'grasp-boost','mighty-leap','wind-step','knock-back']));
  const missing=new Set(of('mode').filter(held).map(r=>r.mode));
  const partial=[...missing].filter(m=>supported.has(m)).length;
  const counts=kind=>({total:of(kind).length,supported:active(kind).length,held:of(kind).filter(held).length});
  const modes={total:supported.size+missing.size-partial,supported:supported.size-partial,
    partial,held:missing.size-partial,withHolds:missing.size};
  return {summary:{scope:'offline',through:'mystic-235',maxLevel:5,prices:counts('mode'),
    focus:counts('focus'),talents:counts('talent'),modes,excluded:outside.length},rows};
}
module.exports={coverage};
