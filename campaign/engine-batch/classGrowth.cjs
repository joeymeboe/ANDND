'use strict';
// Isolate advancement from ability evidence. Character and account data never
// enter this report. A successful build does not enable an award or feature.
const {Characters:C}=require('../game-runtime.cjs');
const assert=require('node:assert/strict');
const {fingerprint}=require('../rules-expansion/record.cjs');
const growth=require('../character-build/class-engine/growth.cjs');
const {open}=require('../character-build/index.cjs');

function clientOrder(order,actor,max){
  // The two Mystic readers have different choice sets. Measure the actual
  // game draft with its own defaults, never pass a desktop sheet into it.
  const H=C.house43,levels=[];
  const rules=require('../mystic10/powers-rules.cjs');
  const pools=require('../mystic10/n109-pools.cjs');
  const awards=require('../dm-house-awards43.cjs');
  try{
    const draft=H.creator.defaults('mystic');
    draft.picks['mystic-order']=[order];
    let a=C.creator2.review(H.creator.adjust(draft),actor).actor;
    const scenario={actor,awards:awards.initial(),members:{[actor]:{}},sheets:{[actor]:a}};
    const member=scenario.awards.members[actor];
    for(let level=1;level<=max;level++){
      if(level>1){
        const step={level,picks:H.level(a,level,{}).picks};
        member.queue.push({level,cause:'fixture',actor});
        rules.choices(C,scenario,step);
        const prior=a;
        scenario.sheets[actor]=a=C.growth.apply(a,step,member);
        // Default histories never remove an existing discipline.
        pools.advance(C,{effect(){throw Error('Unexpected replacement')}},scenario,actor,prior,[]);
        awards.accept(scenario.awards,actor,step);
        assert(member.level===level&&!member.queue.length);
      }
      assert(a.level===level&&a.id===actor&&a.subclass===order);
      const p=C.profile(a);
      levels.push({level,psi:p.mystic.maxPsi,limit:p.mystic.limit,hp:p.maxHp,dc:p.mystic.dc,
        proficiency:p.proficiency,features:p.mystic.features,
        talents:p.mystic.learning.talents.length,disciplines:p.mystic.learning.disciplines.length,
        learned:p.mystic.powers.map(r=>({id:r.id,supported:r.supported,held:r.held}))});
    }
    return {levels};
  }catch(error){return {levels,stop:levels.length+1,reason:error.message}}
}
function seat(registry,r,actor){
  const level=r.data.levels.at(-1);
  const request={cls:r.parent,path:r.id,actor,level};
  const build=growth.build(registry,request);
  const psi=r.handler==='mystic.preview';
  const levels=build.steps.map(step=>{
    const grants=step.grants;
    const main=grants.find(v=>v.type===(psi?'mystic-sheet':'level'));
    const training=grants.find(v=>v.type==='training');
    const capacity=grants.find(v=>v.type==='psi-capacity');
    const row={level:step.level,hp:psi?main.profile.maxHp:main.maxHp,
      choices:step.options.map(v=>v.id),features:psi?main.profile.features:training.features,
      inactive:training?.inactive??[],removed:training?.removedFeatures??[]};
    if(psi){
      const {talents,disciplines}=grants.find(v=>v.type==='learning');
      Object.assign(row,{psi:capacity.maxPsi,limit:capacity.limit,learned:{talents,disciplines},
        dc:main.profile.dc,proficiency:main.profile.proficiency});
    }
    return row;
  });
  const client=psi?clientOrder(r.data.order,actor,level):null;
  if(client)for(const v of client.levels){
    const step=levels[v.level-1];
    for(const key of ['psi','limit','hp','dc','proficiency'])
      assert.equal(v[key],step[key],r.id+' level '+v.level+' '+key);
    for(const kind of ['talents','disciplines'])
      assert.equal(v[kind],step.learned[kind].length,r.id+' level '+v.level+' '+kind);
    assert.deepEqual([...v.features].sort(),[...step.features].sort(),r.id+' level '+v.level+' features');
  }
  return {levels,client,head:fingerprint(build)};
}
function build({include=()=>true}={}){
  const registry=open(),rows=[];
  const available=registry.rows.filter(r=>r.kind==='class'&&r.parent&&['native','custom'].includes(r.route)&&include(r));
  const summary={scope:'authoring through 5',classes:new Set(available.map(r=>r.parent)).size,
    paths:available.length,levels:0,bothSeats:0,failed:0,clientGaps:0};
  for(const r of available){
    const issues=[],id=r.parent+'/'+r.id+'@'+r.revision;
    const data={cls:r.parent,path:r.id,entry:r.data.levels[0],seats:{},houseAwards:r.data.houseAwards};
    for(const actor of ['hero','ally']){
      try{
        const result=seat(registry,r,actor);
        data.seats[actor]=result;
        summary.levels+=result.levels.length;
      }catch(error){
        data.seats[actor]={error:error.message};
        issues.push({code:'growth-'+actor,action:'Inspect the failed build for this party role.'});
      }
    }
    const {hero,ally}=data.seats;
    if(!issues.length){
      const same=JSON.stringify(hero.levels)===JSON.stringify(ally.levels)&&
        JSON.stringify(hero.client)===JSON.stringify(ally.client);
      if(!same)issues.push({code:'seat-difference',action:'Compare the progression and reader results for both roles.'});
      else{
        summary.bothSeats++;
        const end=hero.levels.at(-1).level;
        data.previewThrough=end;
        data.readerThrough=hero.client?hero.client.levels.length:end;
        data.readerSource=hero.client?'separate-mystic-draft':'native-growth';
        if(data.readerThrough<end){
          summary.clientGaps++;
          issues.push({code:'reader-level-'+(data.readerThrough+1),action:'Implement the first missing game reader step and preserve the earlier history.'});
        }
        if(end<5)issues.push({code:'missing-level-'+(end+1),action:'Implement the first missing authoring level.'});
      }
    }
    if(data.previewThrough===undefined)summary.failed++;
    rows.push({id,group:r.parent,data,issues,state:!issues.length?'ready':data.previewThrough?'review':'held'});
  }
  return {rows,summary};
}
module.exports={build};
