'use strict';
// Apply reviewable inserts to strings only. No file inside game/ is written.
// The desktop creator registration only exists with this bound runtime.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {check}=require('../character-build/validate.cjs');
const {session}=require('./builder.cjs');
const game=path.resolve(__dirname,'../../game');
function insert(js,from,to){
  check(js.split(from).length===2,'Review staging anchor '+from.slice(0,45));
  return js.replace(from,()=>to);
}
function patch(name,js){
  if(name==='creator-rules'){
    if(js.includes("const mystic=typeof MysticBuilder===")){
      for(const line of [
        "    if(mystic&&d.cls==='mystic')return {origins,backgrounds,fields:mystic.start(d).fields};",
        "    if(mystic&&d.cls==='mystic')return mystic.start(d).draft;",
        "    if(mystic&&d.cls==='mystic')return mystic.review(d,id);"
      ])js=insert(js,line,'');
    }else{
    js=insert(js,'  const {classes}=CreatorClasses,{races:origins,backgrounds}=CreatorOrigins;',
`  const mystic=typeof MysticBuilder==='undefined'?null:MysticBuilder;
  const classes=mystic?Object.freeze({...CreatorClasses.classes,mystic:'Mystic'}):CreatorClasses.classes;
  const {races:origins,backgrounds}=CreatorOrigins;`);
    js=insert(js,'  const starters={',`  const starters={
    ...(mystic?{mystic:['Sage','Hermit',[8,14,13,15,12,10]]}:{}),`);
    }
    js=insert(js,'    const training=CreatorClasses.resolve(d,origin);\n    const gear=CreatorGear.resolve(d,',
`    const psi=mystic&&d.cls==='mystic'?mystic.collect(d,id,origin):null;
    const training=psi?.training??CreatorClasses.resolve(d,origin);
    const gear=psi?.gear??CreatorGear.resolve(d,`);
    js=insert(js,'    return {fields,picks,origin,training,gear};',
      '    return {fields,picks,origin,training,gear,psi:psi?.sheet};');
    js=insert(js,'origin:o,training:t,gear:g}=collect(d,id);','origin:o,training:t,gear:g,psi}=collect(d,id);');
    js=insert(js,'    return copy({actor,profile,origin:o,training:t,gear:g});',
`    const row={actor,profile,origin:o,training:t,gear:g};
    return copy(psi?mystic.decorate(row,psi):row);`);
    js=insert(js,'    const result=review(d,id);',`    const result=review(d,id);
    if(mystic&&d.cls==='mystic')mystic.verifyStart(d,result.actor.id);`);
    if(!js.includes('rollFunds:mystic?'))js=insert(js,'rollFunds:CreatorGear.rollFunds,actor,party',`rollFunds:mystic?
      ((cls,draw)=>CreatorGear.rollFunds(cls==='mystic'?'tarocchi':cls,draw)):CreatorGear.rollFunds,actor,party`);
  }
  if(name==='creator-growth43'&&!js.includes('MysticBuilder.authorize(a,step,member)')){
    js=insert(js,'  function options(a,level,picks={}){',`  function options(a,level,picks={}){
    if(a.cls==='mystic'&&typeof MysticBuilder!=='undefined'){
      C.profile(a);
      return MysticBuilder.options(a,level,picks);
    }`);
    js=insert(js,'  function extend(row,step,preparedAt){',`  function extend(row,step,preparedAt){
    if(row.actor.cls==='mystic'&&typeof MysticBuilder!=='undefined')
      return MysticBuilder.extend(row,step,preparedAt);`);
  }
  return js;
}
function stage(options){
  const {bridge,join}=session(options);
  // Reuse the real runtime order. Evaluate the same public scripts with
  // a lexical opt-in. No mutable global or change to the normal VM.
  const text=fs.readFileSync(require.resolve('../game-runtime.cjs'),'utf8');
  const start=text.indexOf('const files='),end=text.indexOf('const js=');
  check(start>=0&&end>start,'Review desktop script list');
  const files=vm.compileFunction(text.slice(start,end)+'\nreturn files;')();
  const src=files.filter(name=>!['mystic-orders10','mystic10'].includes(name)).map(name=>patch(name,fs.readFileSync(path.join(game,name+'.js'),'utf8')));
  const C=vm.compileFunction('const module=undefined;\n'+src.join('\n;')+'\nreturn Characters;',
    ['MysticBuilder'],{filename:'staged-creator.js'})(bridge);
  return join(C);
}
function edits(){
  return ['creator-rules','creator-growth43'].map(name=>{
    const before=fs.readFileSync(path.join(game,name+'.js'),'utf8');
    return {file:'game/'+name+'.js',before,after:patch(name,before)};
  });
}
module.exports={stage,edits};
if(require.main===module)process.stdout.write(JSON.stringify(edits()));
