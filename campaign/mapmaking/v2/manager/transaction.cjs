'use strict';
// Stage in a disposable host. Only the explicit publish command may touch
// either catalog. Never edit the baseline compiler report to remove holds.
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const C=require('../release/catalog.cjs'),M=require('../release/manage.cjs');
const P=require('../review/reconcile/proof.cjs'),B=require('../index.cjs');
const {compareBundle}=require('../release/compare.cjs');
const manager=require('./index.cjs');

function verify(dir,head,rooms){
  const active=C.current(dir);
  assert.equal(active.head,head);
  assert.deepEqual(active.rooms,rooms);
  const read=C.lookup(dir);
  for(const [id,digest] of Object.entries(rooms))assert.equal(C.hash(read(id)),digest);
}
// Refuse a concurrent writer. Undo only an index we actually switched.
function commit({expected,records,approvals},head,dirs,check=verify){
  const old=C.current(dirs[0]);
  const rooms={...old.rooms,...approvals};
  assert.deepEqual(Object.keys(approvals).sort(),Object.keys(records).sort());
  assert.equal(head,C.hash(Object.fromEntries(Object.keys(rooms).sort().map(id=>[id,rooms[id]]))));
  for(const dir of dirs)verify(dir,expected,old.rooms);
  const changed=[];
  try{
    for(const dir of dirs){
      const result=C.publish(dir,records,approvals,expected);
      if(result.changed)changed.push(dir);
      assert.equal(result.head,head);
      check(dir,head,rooms);
    }
  }catch(error){
    const errors=[error];
    for(const dir of changed.reverse()){
      try{
        if(C.current(dir).head!==head)throw Error('Catalog changed after publication. Inspect current head.');
        C.rollback(dir,head);
        verify(dir,expected,old.rooms);
      }catch(e){errors.push(e)}
    }
    if(errors.length>1)throw new AggregateError(errors,'Recovery requires inspection. Another writer or unreadable catalog prevented rollback.');
    throw error;
  }
  return {head,changed:Object.keys(records).length};
}

async function prepare(file){
  const consent=C.read(file);
  // This recomputes against archived source and current review receipts,
  // rather than relying on the earlier on-disk eligibility summary.
  require('../review/index.cjs').run();
  const current=manager.load(),ids=manager.select(consent,current.draft);
  const {stage,expected,host}=current.report,original=M.release(stage);
  const cache=require('../dress/index.cjs').disk(path.join(B.output,'cache'));
  const build=await B.buildBatch(current.inputs,{}, {register:current.register,cache});
  const approvals={},records={},resolutions=[];
  for(const id of ids){
    const r=current.report.rows.find(v=>v.id===id);
    assert(r.eligible&&!r.published&&r.runtime&&r.clear&&!r.open.length);
    const {row,record}=build.decisions.find(v=>v.row.id===id);
    assert.equal(row.digest,r.digest);
    assert.equal(row.authority,'reviewed-study');
    assert.deepEqual(row.holds,r.original);
    assert(row.holds.every(code=>code==='author-review'?
      r.notes.length&&r.notes.every(n=>n.status==='covered'):Object.hasOwn(r.proofs,code)));
    assert.deepEqual(record,current.records.get(id));
    const visit=P.verify(current.visits.get(id),row,host);
    approvals[id]=row.digest;
    records[id]=record;
    resolutions.push({...r,geometry:current.geometry.get(id),visit});
  }
  assert.equal(C.hash(C.read(file)),C.hash(consent));
  return {expected,approvals,records,original,host,resolutions,consent};
}
async function run(cmd,file){
  assert(['stage','publish'].includes(cmd)&&file);
  const batch=await prepare(file);
  const {expected,host,original,consent,approvals,resolutions}=batch;
  const dir=path.join(manager.root,'staging',C.hash([consent,approvals,host,
    P.sum(require.resolve('../release/compare.cjs')),P.sum(__filename)]));
  fs.mkdirSync(dir,{recursive:true,mode:0o700});
  const pin=path.join(dir,'stage.json');
  let comparison;
  if(fs.existsSync(pin)){
    const cached=C.read(pin);
    comparison=C.read(path.join(dir,'comparison.json'));
    assert(cached.previous===expected&&cached.host===host&&cached.digest===C.hash(comparison));
    assert.equal(cached.proof,C.hash(resolutions));
  }else{
    comparison=compareBundle(batch,dir);
    C.atomic(pin,{previous:expected,host,digest:C.hash(comparison),proof:C.hash(resolutions),resolutions});
  }
  assert.equal(comparison.previous,expected);
  assert.equal(comparison.host,host);
  assert.equal(M.liveName(),consent.stage);
  assert.equal(P.host(original),host);
  assert.equal(C.current(M.catalog(original)).head,expected);
  assert.equal(C.hash(C.read(file)),C.hash(consent));
  if(cmd==='stage')return {staged:resolutions.length,head:comparison.head,published:false};
  const updated=commit(batch,comparison.head,[C.home,M.catalog(original)]);
  C.atomic(path.join(dir,'receipt.json'),{...updated,previous:expected,host});
  return {...updated,published:true};
}
module.exports={commit,run};
