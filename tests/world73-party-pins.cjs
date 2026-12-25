// Match prior writer source lines before changing any reference. Run with
// --update only after the corresponding gameplay comparisons are reviewed.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {verify,pin,sha}=require('../campaign/compiler64/verify.cjs');
const writer=fs.readFileSync(require.resolve('../game/expedition65/world.js'),'utf8');
let prior;
const markers=['// Gunpowder & Goblins by Louis Lucien, adapted','module.exports=Adventure65;\n'];
for(const name of ['vault','powder','cistern']){
 const file=path.join(__dirname,'fixtures/gameplay67',name+'.json');
 const pack=verify(JSON.parse(fs.readFileSync(file)));
 if(pack.sources[0].sha256===sha(writer))continue;
 assert(process.argv.includes('--update'),'Review the changed expedition writer before updating source lines.');
 const html=fs.readFileSync(path.join(__dirname,'../private/world73/baseline/0.152.html'),'utf8');
 const start=html.indexOf(markers[0]);
 prior=html.slice(start,html.indexOf(markers[1],start)+markers[1].length);
 assert.equal(sha(prior),pack.sources[0].sha256);
 const before=prior.split('\n'),after=writer.split('\n');
 const next=JSON.parse(JSON.stringify(pack).replace(/"notes:(\d+)"/g,(_,n)=>{
   const i=+n-1,source=before[i];
   const candidates=after.flatMap((line,j)=>line===source?[j]:[]);
   // Identical repeated offers need unchanged local context.
   if(candidates.length>1){
     const nearest=candidates.filter(j=>Math.abs(j-i)<6);
     assert.equal(nearest.length,1,'ambiguous source line '+n);
     return '"notes:'+(nearest[0]+1)+'"';
   }
   assert.equal(candidates.length,1,'Review source '+n+' '+source);
   return '"notes:'+(candidates[0]+1)+'"';
 }));
 next.sources[0].sha256=sha(writer);next.revision=pin(next);
 fs.writeFileSync(file,JSON.stringify(verify(next),null,2)+'\n');
}
console.log('All three writer fixture references match.');
