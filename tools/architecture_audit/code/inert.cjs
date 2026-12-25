'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),sha=b=>require('node:crypto').createHash('sha256').update(b).digest('hex');
const A=require('internal/deps/acorn/acorn/dist/acorn'),read=f=>fs.readFileSync(f,'utf8'),dir='private/architecture-audit/4.1/';
const owners=read(dir+'gameplay-v2.jsonl').trim().split('\n').map(JSON.parse);
const spans=[],tables={},facts=[];
for(const o of owners.filter(o=>['mine','expedition','standard'].includes(o.group))){
 const txt=read(o.path);assert.equal(sha(txt),o.before);
 const data=[],keys=[],comments=[],tree=A.parse(txt,{ecmaVersion:'latest',locations:true,onComment:comments});
 function collect(n,parent){
   if(!n||typeof n!=='object')return;
   if(o.path.endsWith('combat.js')&&n.type==='VariableDeclarator'&&['potions','jewels'].includes(n.id.name)){
      const list=v=>v.type==='ArrayExpression'?v.elements.map(list):(assert.equal(v.type,'Literal'),v.value);
      tables[n.id.name]=list(n.init);
   }
   if(n.type==='CallExpression'&&['mine','expedition'].includes(o.group)){
     const tokens=[];
     (function fact(x){if(!x||typeof x!=='object')return;
       if(['TemplateElement','Literal','Identifier'].includes(x.type))tokens.push(x.name??(x.type==='TemplateElement'?x.value.raw:x.value));
       else for(const y of Object.values(x))if(Array.isArray(y))y.forEach(fact);else if(y?.type)fact(y);
     })(n);
     if(tokens.length<145)facts.push([o.path,n.loc.start.line,n.loc.end.line,tokens]);
   }
   if(n.type==='Literal'||n.type==='TemplateElement'||n.type==='Identifier'&&parent?.key===n){
     const value=n.name??(n.type==='TemplateElement'?n.value.raw:n.value);
     const a=Buffer.byteLength(txt.slice(0,n.start)),b=Buffer.byteLength(txt.slice(0,n.end));
     data.push([n.loc.start.line,a,b,n.type,n.regex||value,o.ranges.findIndex(r=>a>=r.start&&b<=r.end)]);
   }
   for(const v of Object.values(n))if(Array.isArray(v))v.forEach(x=>collect(x,n));else if(v?.type)collect(v,n);
 }
 collect(tree);
 spans.push({path:o.path,sha256:o.before,comments:comments.map(x=>[x.loc.start.line,x.value]),data});
}
const mine=require(process.cwd()+'/game/expedition65/world.js'),pack=require(process.cwd()+'/game/expedition65/data.js');
const save=mine.save(mine.start({seed:718})),sample=mine.save(mine.act(mine.restore(save),'charge'));
const schema={version:{const:1},revision:{const:'mine-2014-v1'},party:{type:'array',minItems:2,maxItems:2},commands:{type:'array',items:{type:'string'}},seed:{type:'integer',minimum:0,maximum:4294967295},expected:{type:'string'}};
const negative={version:0,revision:'wrong',party:[],commands:['unknown-action'],seed:-1,expected:'{}'};
for(const s of [save,sample]){
 const encoded=JSON.stringify(s);assert.deepEqual(JSON.parse(JSON.stringify(mine.save(mine.restore(encoded)))),JSON.parse(encoded));
 assert.deepEqual(Object.keys(s).sort(),Object.keys(schema).sort());
 for(const [key,value] of Object.entries(negative))assert.throws(()=>mine.restore({...s,[key]:value}),key);
}
const combat=require(process.cwd()+'/game/expedition65/combat.js');
tables.starters=combat.party();tables.encounters=[];
for(const [id,[lo,hi]] of Object.entries(pack.encounters))for(let count=lo;count<=hi;count++){
 const list=combat.roster({id,count,positions:pack.areas[id].positions});
 if(id==='den')list[0].carriesKey=true;
 tables.encounters.push({id,count,list});
}
assert.equal(tables.potions.length,12);assert.equal(tables.jewels.length,10);
const record={tables,facts,format:'inert-source-v1',pack,license:read('game/expedition65/data.js').split('\n').slice(0,2),source:sha(read('game/expedition65/data.js')),
 schema:{type:'object',properties:schema,required:Object.keys(schema)},fixtures:[save,sample],negative,
 fields:['line','byteStart','byteEndExclusive','kind','value','v2RangeIndexOrMinusOne'],spans,
 limits:'Literal and key archive only. Control-dependent relationships remain in sealed source. Existing reader verified both exact replay and single-field corruption. Schema alone cannot validate replay.'};
const bytes=JSON.stringify(record);assert.deepEqual(JSON.parse(bytes).fixtures,JSON.parse(JSON.stringify([save,sample])));fs.writeFileSync(dir+'inert.json',bytes+'\n');
console.log(spans.map(x=>[x.path,x.data.length]),Object.keys(pack.areas).length);
