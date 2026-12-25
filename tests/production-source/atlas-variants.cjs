// Anonymous check parameters on stdin. No scene names, outcomes or player data.
'use strict';
const fs=require('node:fs'),A=require('../../game/area.js'),R=require('../../game/dm-rules.js');
const assert=require('node:assert/strict');
try{
  const src=fs.readFileSync(0,'utf8');
  const rows=A.parse(src,16384,4);
  assert.equal(rows.length,11);
  let comparisons=0,denials=0;
  for(const q of rows){
    const actor={id:'test',level:1,scores:{str:10,dex:10,con:10,int:10,wis:10,cha:10},skills:[],saves:[]};
    for(const trained of [false,true]){
      const prof=trained&&q.kind!=='ability';
      if(prof){
        if(q.kind==='skill')actor.skills.push(q.skill);
        else actor.saves.push(q.ability);
      }
      for(const face of Array.from({length:20},(_,i)=>i+1)){
        const r=R.resolve(actor,q,[face]);
        assert.equal(r.total,face+(prof?2:0));assert.equal(r.success,r.total>=q.dc);
        comparisons++;
      }
      for(const bad of [{...q,approval:true},{...q,dc:-1},{...q,actor:'other'},{...q,dc:1.25}]){
        assert.throws(()=>R.resolve(actor,bad,[10]));denials++;
      }
    }
  }
  console.log('PASS',rows.length,'isolated options,',comparisons,'face and proficiency combinations,',denials,'refusals. No consequences applied.');
}catch{console.error('Private comparison failed.');process.exitCode=1}
