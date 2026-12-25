'use strict';
// Focused harness checks use small synthetic rows and one public preference builder.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {run,read,reusable}=require('../../campaign/engine-batch/run.cjs');
const {report,validate}=require('../../campaign/engine-batch/report.cjs');
const {inspect}=require('../../campaign/engine-batch/inspect.cjs');
const {progression}=require('../../campaign/engine-batch/progression.cjs');
const row=(id,data={},state='ready')=>({id,group:'fixture',state,data,
  issues:state==='ready'?[]:[{code:'failure',action:'Inspect fixture.'}]});

async function test(){
  const store=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-engine-'));
  try{
    const first=await run({only:['preferences'],store,saveAs:'first'});
    assert.deepEqual(first.summary.rebuilt,['preferences']);
    const noBuild=()=>{throw Error('Unexpected build')};
    const next=await run({only:['preferences','magic'],from:'first',store,saveAs:'retry',build:noBuild});
    assert.deepEqual(next.summary.reused,['preferences']);
    assert.equal(next.summary.failed.magic,'Unexpected build');
    assert.equal(next.delta.preferences.unchanged,first.summary.builders.preferences.rows);
    assert(!Object.hasOwn(read(store,'retry'),'magic'));
    const data=read(store,'first').preferences;
    assert(reusable(data));
    assert(!reusable({...data,node:'future'}));
    const inputs={...data.inputs,'game/optional-rules.js':'0'.repeat(64)};
    assert(!reusable({...data,inputs}));
    assert.throws(()=>validate('preferences',{...data,rows:[data.rows[0],data.rows[0]]}));
    await assert.rejects(run({only:['preferences'],store,saveAs:'first'}),/fresh batch/);
    await assert.rejects(run({only:['..'],store}),/builder selection/);
    await assert.rejects(run({only:['preferences'],from:'../x',store}),/batch name/);
    fs.appendFileSync(path.join(store,'first','snapshot.json'),' ');
    assert.throws(()=>read(store,'first'),/Snapshot changed/);

    const spells={rows:[row('s',{live:true,level:1})]};
    const prev={spells,magic:{rows:[row('old',{spells:['s']}),row('sample',{spells:['s']})]}};
    const parts={spells,magic:{rows:[row('sample',{spells:['missing']},'held'),row('other',{spells:[]},'held')]}};
    const diff=report(parts,prev,5);
    assert.deepEqual(diff.delta.magic,{added:['other'],removed:['old'],changed:['sample'],regressed:['sample'],unchanged:0});
    assert.equal(diff.links.dangling.length,1);
    assert.deepEqual(diff.links.unrepresented,['s']);
    assert.deepEqual(diff.links.impacts.find(x=>x.id==='s').changed,['magic/old','magic/sample']);
    assert.equal(diff.groups.find(g=>g.code==='failure').ids.length,2);
    assert.equal(inspect(prev,'spells','s').consumers.length,2);

    const cls=(id,parentKey,entry,levels)=>row(id,{id,parent:parentKey,parentKey,kind:'class',
      route:'custom',levels,entry,examples:levels.map(level=>({level})),allyThrough:levels.at(-1)});
    const base=cls('base',null,1,[1,2,3,4,5]),full=cls('long','base',3,[3,4,5]);
    const short=cls('short','base',3,[3,5]);
    const group=progression([base,full,short],5);
    assert.equal(group.summary.completePreviews,0);
    assert.equal(group.groups[0].best,5);
    assert.equal(group.checks[0].from,4);
    assert.deepEqual(group.checks[0].paths,['short']);
    assert.equal(progression([base,full],12).checks[0].from,6);
    assert.equal(progression([base,full],20).checks[0].cases.at(-1).level,20);
    full.data.allyThrough=null;
    assert.equal(progression([base,full],5).checks[0].from,3);
    console.log('PASS isolated builder, input invalidation, failed sibling, integrity, grouped changes, spell impact and class levels.');
  }finally{fs.rmSync(store,{recursive:true,force:true})}
}
test().catch(e=>{console.error(e);process.exitCode=1});
