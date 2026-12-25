// Check a chat-prepared player pack against the same rules used by the offline game.
// Only trusted game source is executed. The input is parsed strictly as data.
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
function prepare(input,output,reviewIndex,planning=false){
 const sources=['area','spell-data','player-content','characters']
   .map(name=>fs.readFileSync(path.join(__dirname,'../game',name+'.js'),'utf8')).join('\n;\n');
 const {P,C,A}=vm.runInNewContext(sources+'\n;({P:PlayerContent,C:Characters,A:Area})',{TextEncoder});
 if(!fs.statSync(input).isFile()||fs.statSync(input).size>65536)throw Error();
 const raw=new TextDecoder('utf-8',{fatal:true}).decode(fs.readFileSync(input));
 const pack=P.read(raw);
 let checks=0;
 for(const entry of pack.options){
   const choices={[entry.kind]:entry.id};
   if(entry.parent)choices[entry.kind==='subrace'?'race':'class']=entry.parent;
   for(const cls of P.independent(pack)?[pack.id]:entry.base?[entry.base]:['wizard','fighter']){
     const custom=P.select(pack,cls,choices);
     if(P.get(custom,entry.kind)?.id!==entry.id)throw Error();
     const d=C.defaults(cls);
     const skills=C.options(cls,d.background,custom).skills.slice(0,2);
     const actor=C.create({...d,custom,skills});
     C.profile(actor);
     C.profile(C.levelUp(actor,cls==='fighter'?'str':undefined));
     checks++;
   }
 }
 const bytes=A.canonical(pack)+'\n';
 P.read(bytes);
 if(reviewIndex){
   if(!fs.statSync(reviewIndex).isFile()||fs.statSync(reviewIndex).size>512*1024)throw Error();
   const index=new TextDecoder('utf-8',{fatal:true}).decode(fs.readFileSync(reviewIndex));
   const result=planning?
     require('./player-advancement.cjs').calculate(A,P,pack,A.parse(index,512*1024,16)):
     require('./player-review.cjs').review(A,P,C,raw,index);
   console.log(JSON.stringify(result,null,2));return;
 }
 if(output)fs.writeFileSync(output,bytes,{flag:'wx',mode:0o600});
 console.log('PASS',pack.options.length,'options,',checks,'eligible builds at levels 5 and 6, SHA-256',A.hash(bytes));
}
if(require.main===module){
 const planning=process.argv[2]==='--plan';
 const review=planning||process.argv[2]==='--review';
 if(review?process.argv.length!==5:process.argv.length<3||process.argv.length>4){
   console.error('Use node campaign/player-pack.cjs draft.json [new-output.json], --review pack.json source-index.json or --plan pack.json choices.json');process.exitCode=2;
 }else try{
   if(review)prepare(process.argv[3],null,process.argv[4],planning);
   else prepare(process.argv[2],process.argv[3]);
 }
 catch{console.error('Cannot prepare pack. Check the data contract, source path and unused output name.');process.exitCode=1}
}
