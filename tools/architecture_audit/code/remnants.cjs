'use strict';
const A=require('internal/deps/acorn/acorn/dist/acorn'),fs=require('fs'),hash=b=>require('crypto').createHash('sha256').update(b).digest('hex'),assert=require('assert/strict');
const targets={
 'main':'init hook tick syncStreetFrame save walkFrame tap updatePlan approach showBoard',
 'wolf-duel':'setup useFeature finish cast advance resolveBite bite enemy board',
 'wolf-rules':'setup ready focus injury cast feature maneuver provoke attackRoll bite recover',
 encounter:'create routes choices start finish advance harm cast step ai',
 trials:'create explore select propose save',
 'trials-ui':'createHero explore arena',
 'area-ui':'boot select practice send advance ask startOver',
 'area-play':'arrive elapse battleTime credit roll',
 'area-store':'fresh',
 'bell-ui':'saveWalk enterBakery approachBakery checkpoint finish explore tactic settle saveBypass moveBypass',
 'explore':'travel transfer deploy battle',
 'party':'skillRoll award companion restPlan levelPlan choices',
 'world':'tell reward',
 'square':'recordCast ageTimed elapse passage finish',
 'square-ui':'click tile',
 'gameplay67-engine':'passed hazard',
 'world72':'act'
};
const extra={'main':[380,380],'area-ui':[726,730]};
function walk(n,fn,anc=[]){
 if(!n?.type)return;fn(n,anc);
 for(const [k,v] of Object.entries(n))if(!['loc','start','end'].includes(k))for(const x of Array.isArray(v)?v:[v])if(x?.type)walk(x,fn,[n,...anc]);
}
function parse(s){return A.parse(s,{ecmaVersion:'latest',locations:true,allowHashBang:true,allowReturnOutsideFunction:true})}
function scan(src){
 const ast=parse(src),decl=new Set(),refs=[],calls=[],handlers=[],symbols=[];
 walk(ast,(n,[p])=>{
   if(n.type==='FunctionDeclaration'||n.type==='VariableDeclarator'&&n.id.type==='Identifier'){
     decl.add(n.id.name);if(n.type==='FunctionDeclaration')symbols.push([n.id.name,n.loc.start.line,n.loc.end.line]);
   }
   if(n.type==='Identifier'&&p?.id!==n&&!(p?.key===n&&!p.shorthand)&&!(p?.property===n&&!p.computed))refs.push([n.name,n.loc.start.line]);
   if(n.type==='CallExpression'){
     const name=n.callee.name||n.callee.property?.name;
     if(['setItem','save','persist','commit','write','start','step','advance','send','setState','submit','restore','load','request','open','launch','addEventListener','apply','act','dispatch','sync','setTimeout','setInterval','requestAnimationFrame'].includes(name))calls.push([name,n.loc.start.line]);
   }
 });
 return {decl,refs,calls,symbols};
}
const files=JSON.parse(fs.readFileSync(0,'utf8')),results=[],supp=[];
for(const [path,orig,text,applied] of files){
 const id=path.slice(5,-3),before=scan(orig),after=scan(text);
 const missing=after.refs.filter(([n])=>before.decl.has(n)&&!after.decl.has(n));
 results.push({path,missing,calls:after.calls,symbols:after.symbols});
 if(!targets[id]||applied)continue;
 const ranges=[],names=new Set(targets[id].split(' '));
 function take(start,end,symbol){
   const a=Buffer.byteLength(text.slice(0,start)),b=Buffer.byteLength(text.slice(0,end));
   ranges.push({symbol,start:a,end:b,unit:'byte',line:text.slice(0,start).split('\n').length,endLine:text.slice(0,end-1).split('\n').length,sha256:hash(text.slice(start,end))});
 }
 walk(parse(text),n=>{if(n.type==='FunctionDeclaration'&&names.has(n.id.name)){names.delete(n.id.name);take(n.start,n.end,n.id.name)}});
 if(extra[id]){
    const [lo,hi]=extra[id],lines=orig.match(/[^\n]*\n|[^\n]+$/g),s=lines.slice(lo-1,hi).join(''),i=text.indexOf(s);
    assert(i>=0&&text.lastIndexOf(s)===i);take(i,i+s.length,'registration');
 }
 assert(!names.size,path+' '+[...names]);
 let buf=Buffer.from(text),last=buf.length;const facts=[];
 for(const r of ranges.sort((a,b)=>b.start-a.start)){
  assert(r.end<=last,r.symbol);
  const bytes=buf.subarray(r.start,r.end);
  for(const t of A.tokenizer(bytes.toString(),{ecmaVersion:'latest',locations:true}))if(t.value!==undefined)facts.push([r.line+t.loc.start.line-1,t.type.label,t.value]);
  last=r.start;buf=Buffer.concat([buf.subarray(0,r.start),buf.subarray(r.end)]);
 }
 parse(buf.toString());
 supp.push({path,before:hash(text),after:hash(buf),ranges,facts,approved:false});
}
process.stdout.write(JSON.stringify({results,supp}));
