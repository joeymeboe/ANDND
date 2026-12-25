'use strict';
const fs=require('fs'),A=require('assert/strict'),path=require('path'),{hash}=require('./policy.cjs');
const {compile}=require('../../../campaign/forge63/compile.cjs'),sample=require('../../../campaign/forge63/compile/example.json');
const {inventoryOf,model}=require('../../../campaign/playtesting70/model.cjs');
const out={samples:[],sources:{},callers:{},rejected:[]};
for(const base of ['campaign/forge63','campaign/import63r','campaign/playtesting70','campaign/exceptions71','campaign/compiler64','campaign/interpretation68','campaign/reconciliation69']){
 for(const rel of fs.readdirSync(base,{recursive:true}).sort()){
  if(!/\.(c?js|py)$/.test(rel)||rel.includes('__pycache__'))continue;
  const id=base+'/'+rel;A.equal(fs.realpathSync(id),path.resolve(id));
  const src=fs.readFileSync(id,'utf8');out.sources[id]=hash(src);
  // No dynamic execution of old controllers, including aliases of removed owners.
  for(const [i,line] of src.split('\n').entries()){
   if(/pack-adventure66|expedition65\/combat|gameplay67-engine|expedition65\/world|\b(?:AreaPlay|Square)\.(?:request|create|act|step)\s*\(/.test(line))out.rejected.push({id,line:i+1});
   if(/playtesting70|\b(?:benchmark|model|reproduce)\(/.test(line))(out.callers[id]??=[]).push(i+1);
  }
 }
}
for(const [left,right,refusal] of [['..','...'],['....','......'],['.','...','needs 2'],['..','.','needs 2'],['..','..','needs 3'],['..','..##','needs 3'],['..','..#.','disconnected']]){
 const x=structuredClone(sample);x.rooms[0].grid=[left];x.rooms[1].grid=[right];
 for(const p of [...x.actions.map(k=>k.at),x.links[0].from,x.links[0].to])p.splice(1,2,0,0);
 const {pack,holds}=compile(x);
 if(refusal){A(!pack);A(holds[0].reason.includes(refusal))}
 else{
  A(pack);A.deepEqual(pack.areas.map(a=>a.grid),[[left],[right]]);
  A.equal(pack.links.length,2);A.equal(pack.encounters.length,1);
  A(inventoryOf(pack).actions.includes('guard'));A.throws(()=>model(pack),/Unregistered/);
  A.throws(()=>model({...pack,id:'mine'}),/revision mismatch/);
  A.throws(()=>model('unregistered'),/Unregistered/);
 }
 out.samples.push({left,right,refusal,revision:pack?.revision});
}
const data=require('../../../campaign/shared-world/mine-data.json'),v=require('../../../campaign/interpretation68/vocabulary.cjs').vocabulary(),g=v.get('goblin').foe;
A.equal(v.get('wharf rat').foe.name.toLowerCase(),'wharf rat');
const profiles=data.encounters.flatMap(e=>e.list).filter(u=>u.cls==='goblin');A(profiles.length);
for(const row of profiles)A(g.hp===row.hp&&g.ac===row.ac);
A.equal(g.attack,data.attacks.goblin[0]);A.equal(g.damage,'1d6+2');
out.data={profiles:profiles.length,source:hash(fs.readFileSync('campaign/shared-world/mine-data.json')),nonMine:true};
console.log(out.samples.length,out.data.profiles,out.rejected);
A.deepEqual(out.rejected,[]);
fs.writeFileSync('private/architecture-audit/5.4/ui/author.json',JSON.stringify(out,null,1));
