// Count syntax only, no identifiers, literals, stack traces or source snippets.
const acorn=require('internal/deps/acorn/acorn/dist/acorn');
const lines=require('node:readline').createInterface({input:process.stdin});
for(const name of ['uncaughtException','unhandledRejection'])process.on(name,()=>process.exit(2));
lines.on('line',line=>{
 try {
   const text=JSON.parse(line);
   let ast;try{ast=acorn.parse(text,{ecmaVersion:'latest',allowHashBang:true,allowReturnOutsideFunction:true,locations:true})}catch{ast=acorn.parse(text,{ecmaVersion:"latest",sourceType:"module",locations:true})}
   const spans=[],stack=[ast];
   const counts={nodes:0,imports:0,dynamic:0,evaluation:0,launch:0,functions:0,calls:0};
   while(stack.length){
     const node=stack.pop();
     if(!node||typeof node.type!=='string')continue;
     counts.nodes++;
     if(/Function/.test(node.type)){
       counts.functions++;
       spans.push([node.loc.start.line,node.loc.end.line]);
     }
     if(node.type==='CallExpression'||node.type==='NewExpression'){
       counts.calls++;
       const target=node.callee.name||node.callee.property?.name;
       if(target==='require'){
         counts.imports++;
         if(node.arguments[0]?.type!=='Literal')counts.dynamic++;
       }
       if(['eval','Function','runInNewContext','runInContext','compileFunction'].includes(target))counts.evaluation++;
       if(['spawn','spawnSync','execFile','execFileSync'].includes(target))counts.launch++;
     }
     for(const v of Object.values(node))if(Array.isArray(v)){for(const x of v)stack.push(x)}else if(v&&typeof v==='object')stack.push(v);
   }
   console.log(JSON.stringify({counts,spans,status:'parsed'}));
 }catch(e){
  let n=0;
  try{for(const t of acorn.tokenizer(JSON.parse(line),{ecmaVersion:'latest'}))n++}catch{}
  console.log(JSON.stringify({status:'parser gap',line:e.loc?.line,column:e.loc?.column,tokenCount:n,category:['Unexpected token','Unterminated','Identifier','Invalid'].find(k=>e.message.startsWith(k))||'syntax'}))
 }
});
