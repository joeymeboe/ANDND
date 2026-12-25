// Only parse stdin. Never load the sources, run their imports or evaluate generated text.
'use strict';
const acorn=require('internal/deps/acorn/acorn/dist/acorn');
const {createHash}=require('node:crypto');
const hash=x=>createHash('sha256').update(x).digest('hex').slice(0,24);
const short=s=>typeof s==='string'&&/^[\w .@:/$#-]{1,140}$/.test(s)?s:'?';
function ref(n){
 if(!n)return '?';
 switch(n.type){
 case 'Identifier':case 'PrivateIdentifier':return n.name;
 case 'ThisExpression':return 'this';
 case 'Literal':return short(String(n.value));
 case 'AssignmentExpression':return ref(n.left);
 case 'CallExpression':return ref(n.callee)+'()';
 case 'MemberExpression':return ref(n.object)+(n.computed&&n.property.type!=='Literal'?'[?]':'.'+ref(n.property));
 case 'ChainExpression':return ref(n.expression);
 default:return '?';
 }
}
function index({text,lang}){
 const symbols=[],edges=[],regions=[],gaps=[];
 function parse(body,offset,role){
   const lines=text.slice(0,offset).split('\n').length-1;
   let tree,comments=[];
   try{
     const opts={ecmaVersion:'latest',locations:true,allowHashBang:true,allowReturnOutsideFunction:lang==='cjs',onComment:comments};
     try{tree=acorn.parse(body,opts)}
     catch{comments=[];tree=acorn.parse(body,{...opts,sourceType:'module',onComment:comments})}
   }catch(e){gaps.push({kind:'unparsed',role,start:offset,end:offset+body.length,line:lines+(e.loc?.line||1)});return}
   const span=n=>({start:n.start+offset,end:n.end+offset,line:n.loc.start.line+lines,endLine:n.loc.end.line+lines});
   for(const c of comments)regions.push({...span(c),kind:'comment'});
   let scope;
   function edge(n,kind,target,extra={}){
     const e={...span(n),kind,target,source:scope.id,...extra};
     edges.push(e);
     if(target.includes('?')||['inject','reflect'].includes(kind))e.review=true;
   }
   function visit(n,p,k){
     if(!n||!n.type)return;
     let outer=scope,kind,name;
     const type=n.type;
     if(type==='Program'){kind=role;name='<module>'}
     else if(/^(FunctionExpression|FunctionDeclaration|ArrowFunctionExpression|ClassDeclaration|ClassExpression)$/.test(type)){
       kind=type;name=ref(n.id||p.id||p.key||p.left);
       if(name==='?')name='<callback>';
     }else if(type==='VariableDeclarator'){kind='binding';name=ref(n.id)}
     else if(/^(Array|Object)Expression$/.test(type)&&
             (p.type==='Property'||p.type==='AssignmentExpression'||n.end-n.start>140)){
       kind='table';name=ref(p.key||p.left||p.id);
     }else if(p?.type==='Program'){kind='top';name=type}
     if(kind){
       scope={...span(n),id:symbols.length,parent:outer?.id??null,name,kind};
       symbols.push(scope);
     }
     if(/Statement$|Declaration$|SwitchCase|ConditionalExpression|LogicalExpression|CatchClause/.test(type))
       regions.push({...span(n),kind:type,source:scope.id});
     let token=type+(n.operator||'')+(type==='Identifier'?'#':'');
     let literals=[];
     if(type==='Literal'||type==='TemplateElement'){
       const s=String(type==='Literal'?n.value:n.value.cooked);
       literals.push(hash(s));
       if(typeof n.value==='string'&&short(s)!=='?'&&s.length<80&&
          (/^(?:ArrayExpression|SwitchCase|BinaryExpression|Property|CallExpression|NewExpression|ReturnStatement|VariableDeclarator)$/.test(p.type)))
          edge(n,'literal',s);
     }
     if(type==='Identifier'&&k!=='id'&&k!=='params'&&k!=='key'&&k!=='property'&&k!=='callee')
       edge(n,'reference',n.name);
     if(type==='MemberExpression'&&n.computed&&n.property.type!=='Literal')edge(n,'computed',ref(n));
     if(type==='AssignmentExpression'||type==='UpdateExpression'||(type==='UnaryExpression'&&n.operator==='delete')){
       const t=ref(n.left||n.argument);
       edge(n,/\.on\w+$/.test(t)?'event-write':'write',t,{op:n.operator});
     }
     if(type==='ImportDeclaration'||type==='ImportExpression'||type==='ExportAllDeclaration')edge(n,'import',n.source?.type==='Literal'?ref(n.source):'?');
     if(type==='CallExpression'||type==='NewExpression'){
       const t=ref(n.callee),f=t.split('.').at(-1),a=n.arguments[0];
       const label=a?.type==='Literal'?ref(a):'?';
       edge(n,'call',t);
       if(['require','importScripts'].includes(f))edge(n,'import',label);
       if(['Worker','SharedWorker','register'].includes(f))edge(n,'worker',label);
       if(['addEventListener','once','on','bind'].includes(f))edge(n,'event',label,{handler:ref(n.arguments[1])});
       if(['eval','Function','runInContext','runInNewContext','runInThisContext','evaluateJavascript','Script','compileFunction'].includes(f))edge(n,'inject',t);
       if(['apply','call','getOwnPropertyDescriptor','defineProperty'].includes(f))edge(n,'reflect',t);
       if(['setItem','removeItem','writeFileSync','writeFile','appendFileSync','renameSync','put','transaction','persist','save','commit','store','flush','send','postMessage'].includes(f))edge(n,'sink',t);
       if(['assign','push','pop','shift','unshift','set','add','delete','clear','splice','sort','reverse','fill','copyWithin'].includes(f))edge(n,'mutation',f==='assign'?ref(a):t);
     }
     if(type==='IfStatement'||type==='ConditionalExpression'||type==='SwitchStatement')edge(n,'guard',ref(n.test||n.discriminant));
     for(const [key,value] of Object.entries(n)){
       if(key==='loc'||!value||typeof value!=='object')continue;
       for(const v of Array.isArray(value)?value:[value]){
         if(!v?.type)continue;
         const x=visit(v,n,key);
         token+='|'+key+x.shape;
         for(const h of x.literals)literals.push(h);
       }
     }
     const shape=hash(token);
     if(kind){
       scope.shape=shape;scope.literals=hash(literals.join(','));
       scope.exact=hash(body.slice(n.start,n.end));
       scope=outer;
     }
     return {shape,literals};
   }
   visit(tree);
 }
 if(lang==='html'||lang==='svg'){
   for(const s of text.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)){
     if(/\bsrc\s*=/.test(s[1]))gaps.push({kind:'external-script',start:s.index,end:s.index+s[0].length});
     else if(!/application\/(?:ld\+)?json/i.test(s[1]))parse(s[2],s.index+s[0].indexOf('>')+1,'embedded');
   }
   for(const m of text.matchAll(/\bon[a-z]+\s*=\s*(["'])[^"']*?\1|javascript:/gi))
      gaps.push({kind:'inline-handler',start:m.index,end:m.index+m[0].length});
 }else parse(text,0,'module');
 return {symbols,edges,regions,gaps,parser:'acorn-'+acorn.version,units:'UTF-16'};
}
require('node:readline').createInterface({input:process.stdin}).on('line',line=>{
 try{process.stdout.write(JSON.stringify(index(JSON.parse(line)))+'\n')}
 catch(e){process.stdout.write(JSON.stringify({failure:e.name})+'\n')}
});
