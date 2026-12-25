// Extract canonical subranges from parsed payloads to share identical code across APKs.
const acorn=require('internal/deps/acorn/acorn/dist/acorn');
const hash=code=>require('node:crypto').createHash('sha256').update(code).digest('hex');
const seen=new Set();
function parse(text){
 const ast=acorn.parse(text,{ecmaVersion:'latest',locations:true,allowHashBang:true}),parts=[];
 function part(node,name,body){
   const {start,end,loc}=node,sha256=hash(body);
   parts.push({start,end,line:loc.start.line,endLine:loc.end.line,name,sha256,body:seen.has(sha256)?undefined:body});
   seen.add(sha256);
 }
 function descend(n,subs){
   if(!n?.type)return;
   if(n.type==='VariableDeclarator'&&n.id.name==='factories'&&n.init?.type==='ObjectExpression'){
     for(const p of n.init.properties){
       if(p.value?.type!=='FunctionExpression')continue;
       // Keep syntactically complete factory as an expression, with virtual enclosing parens.
       const f=p.value;
       part(f,p.key.value,'('+text.slice(f.start,f.end)+')');
       subs.push([f.start,f.end]);
     }
     return;
   }
   for(const v of Object.values(n)){
     if(Array.isArray(v))for(const x of v)descend(x,subs);
     else if(v?.type)descend(v,subs);
   }
 }
 for(const n of ast.body){
   const subs=[];descend(n,subs);
   const fragments=[];let at=n.start;
   for(const [start,end] of subs){
     fragments.push(text.slice(at,start),text.slice(start,end).replace(/[^\r\n]/g,' ').replace(/^ {4}/,'null'));
     at=end;
   }
   fragments.push(text.slice(at,n.end));
   part(n,subs.length?'<factory shell>':'<statement>',fragments.join(''));
 }
 return parts;
}
require('node:readline').createInterface({input:process.stdin}).on('line',line=>{
 try{process.stdout.write(JSON.stringify(parse(JSON.parse(line)))+'\n')}
 catch(e){process.stdout.write(JSON.stringify({failure:e.name,line:e.loc?.line})+'\n')}
});
