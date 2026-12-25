'use strict';
// Data only. A case trace never certifies all branches, all grants or the phone.
const fs=require('node:fs'),path=require('node:path'),a=require('node:assert/strict');
module.exports=function index(root,base,all,missing,receipts){
 const get=file=>JSON.parse(fs.readFileSync(path.join(root,file),'utf8'));
 const house=new Map(get('access88/results.json').registry.map(r=>[r.id,r]));
 const repair=get('initiative/summary.json'),grants=get('grant-join/matrix.json');
 a.equal(base.edition,repair.edition);a.equal(base.edition,grants.edition);
 const entries=[],seen=new Set(),totals={};let settled=0,open=0;
 for(let level=0;level<=7;level++){
  const sheet=get('rank-join/level-'+level+'.json');
  a.equal(sheet.edition,base.edition);
  const paid=new Map(level?get('rank-paid/level-'+level+'.json').rows.map(x=>[x.id,x]):[]);
  for(const [i,r] of sheet.rows.entries()){
   const h=house.get(r.id);a(h&&h.rank===level);
   const cases={};
   function add(key,ref){
    a(!seen.has(key)&&key.startsWith(r.id+'/'));seen.add(key);
    if(level)a.equal(all.get(key),level);
    if(!ref){a(missing.has(key));open++}else settled++;
    cases[key.slice(r.id.length+1)]=ref??null;
   }
   if(level){
    const row=paid.get(r.id);
    for(const lane of ['prior','added','missing'])for(const [j,c] of row[lane].entries()){
     add(c.key,lane==='missing'?receipts.get(c.key):{from:'rank-paid/level-'+level+'.json',id:r.id,lane,index:j});
    }
   }else{
    for(const [j,c] of r.keys.entries())add(c.key,{from:'rank-join/level-0.json',row:i,index:j});
    for(const [key,file] of Object.entries(repair.evidence))if(key.startsWith(r.id+'/'))add(key,{from:'initiative/'+file});
   }
   const groups={};
   for(const [tail,ref] of Object.entries(cases)){
    const group=tail.slice(0,tail.lastIndexOf('/'));
    const seat=tail.split('/').at(-1);a(['hero','ally'].includes(seat));
    (groups[group]??=[]).push(seat);
   }
   for(const pair of Object.values(groups))a.deepEqual(pair.sort(),['ally','hero']);
   totals[h.status]=(totals[h.status]??0)+1;
   const g=grants.classes.filter(v=>v.id===r.id);
   entries.push({id:r.id,level,source:r.source,page:r.page,classes:r.classes,optional:r.optionalClasses,
    reviewedModes:r.reviewedModes,grantCounts:r.grants,priorClassExamples:g.length,
    house:h.status,listed:h.listed,blocked:h.blocked,cases});
  }
 }
 a.equal(new Set(entries.map(r=>r.id)).size,479);
 a.equal(seen.size,all.size+276);a.equal(open,missing.size);
 return {settled,open,houseBaseline:88,houseByStatus:totals,entries};
};
