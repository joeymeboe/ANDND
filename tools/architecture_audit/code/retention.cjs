'use strict';
const fs=require('fs'),assert=require('assert/strict'),A=require('internal/deps/acorn/acorn/dist/acorn'),hash=b=>require('crypto').createHash('sha256').update(b).digest('hex');
const root='private/architecture-audit/4.1/',rows=fs.readFileSync(root+'combined.jsonl','utf8').trim().split('\n').map(JSON.parse);
const items=[];
for(const r of rows.filter(x=>x.flags?.includes('authored facts and consequences require retained source'))){
 const bytes=fs.readFileSync(r.path);assert.equal(hash(bytes),r.before);
 const ranges=r.ranges.map(({symbol,start,end,sha256,line})=>{
   const b=bytes.subarray(start,end);assert.equal(hash(b),sha256);
   const s=b.toString(),facts=[];
   for(const t of A.tokenizer(s,{ecmaVersion:'latest',locations:true})){
     const n=line+t.loc.start.line-1;
     if(facts.at(-1)?.line!==n)facts.push({line:n,values:[]});
     if(['name','num','string','template','regexp','true','false','null'].includes(t.type.label))facts.at(-1).values.push([t.type.label,t.value??t.type.label]);
     else if(t.type.binop!=null||t.type.isAssign||t.type.keyword)facts.at(-1).values.push(['context',t.value??t.type.label]);
   }
   return {symbol,start,end,sha256,line,facts:facts.filter(x=>x.values.length)};
 });
 items.push({path:r.path,before:r.before,backup:r.backup,ranges});
}
assert.equal(items.length,6);
const data={items,inert:hash(fs.readFileSync(root+'inert.json')),limits:'Non-executable line facts preserve authored labels, constants, identifiers, outcomes and condition operators. Original grouping, branch semantics, comments and licensed source remain mandatory in 1.5 sealed recovery. No deletion approved.'};
fs.writeFileSync(root+'retained-facts.json',JSON.stringify(data)+'\n');
console.log(items.map(x=>[x.path,x.ranges.length]),hash(fs.readFileSync(root+'retained-facts.json')))
