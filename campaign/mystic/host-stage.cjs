'use strict';
// Isolated read-only staging. No shared require cache surgery, no file writes.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {createRequire}=require('node:module');
const {check}=require('../character-build/validate.cjs');
const builder=require('./builder-stage.cjs');
const rules=require('./host-rules.cjs');
const root=path.resolve(__dirname,'../..'),campaign=path.join(root,'campaign');
const read=file=>fs.readFileSync(file,'utf8');
function edits(){
  const parts=new Map(builder.edits().map(e=>[e.file,e]));
  function add(file,match,insert){
    const before=read(path.join(root,file)),source=parts.get(file)?.after??before;
    check(source.split(match).length===2,'Review Mystic staging anchor '+file);
    parts.set(file,{file,before,after:source.replace(match,()=>insert)});
  }
  add('game/creator-growth43.js','  function apply(a,step){',`  function apply(a,step,member){
    if(a.cls==='mystic'&&typeof MysticBuilder!=='undefined')MysticBuilder.authorize(a,step,member);`);
  const dm='campaign/dm-house43.cjs';
  add(dm,"const runVersion='house.1.reader.7';",`const mystic=Object.hasOwn(C.creator2.classes,'mystic')?require('./mystic/host-rules.cjs'):null;
const runVersion=mystic?'house.1.reader.7.mystic.1':'house.1.reader.7';`);
  add(dm,'    check(P.canBuild(area,input.partyBuild));',`    check(P.canBuild(area,input.partyBuild));
    mystic?.party(C,input.partyBuild);`);
  add(dm,'      const updated=C.growth.apply(s.sheets[k],structuredClone(selected));',`      mystic?.choices(C,s,selected);
      const updated=C.growth.apply(s.sheets[k],structuredClone(selected),s.awards.members[k]);`);
  add('campaign/session-desktop40.cjs','      C.growth.apply(member,q.advance);',
    '      C.growth.apply(member,q.advance,state.play.awards?.members?.[v.actor]);');
  add('campaign/session-powers43.cjs','    require(\'./session-utility57.cjs\').collect(E,s,emit,adjacent);',
`    if(a.cls==='mystic'&&subjects&&require('./dm-house-lifecycle43.cjs').quiet(s))
      require('./mystic/host-rules.cjs').collect(C,E,s,emit,adjacent);
    require('./session-utility57.cjs').collect(E,s,emit,adjacent);`);
  return [...parts.values()];
}
function stage({patched=false,fixtureSeed}={}){
  const overlay=new Map(patched?[]:edits().map(e=>[path.resolve(root,e.file),e.after]));
  const source=f=>overlay.get(f)??read(f);
  const gameFile=path.join(campaign,'game-runtime.cjs');
  const loadOrder=read(gameFile);
  const start=loadOrder.indexOf('const files='),end=loadOrder.indexOf('const js=');
  const output=loadOrder.match(/;return (\{TarocchiDeck44,.*?Characters\})}\)\(\)/);
  check(start>=0&&end>start&&output,'Review game runtime exports');
  const files=vm.compileFunction(loadOrder.slice(start,end)+'\nreturn files;')();
  const game=files.map(name=>source(path.join(root,'game',name+'.js'))).join('\n;');
  const runtime=vm.compileFunction('const module=undefined;\n'+game+'\nreturn '+output[1]+';',
    ['MysticBuilder'],{filename:'staged-house.js'})(rules.binding());
  const modules=new Map([[gameFile,{exports:runtime}]]);
  function local(file){
    if(modules.has(file))return modules.get(file).exports;
    const m={exports:{}},base=createRequire(file);
    modules.set(file,m);
    function load(id){
      const dep=base.resolve(id);
      if(id==='node:crypto'&&path.basename(file)==='session-desktop40.cjs'&&fixtureSeed!==undefined){
        check(Number.isInteger(fixtureSeed)&&fixtureSeed>=0&&fixtureSeed<=0xffffffff,'Invalid disposable seed');
        return {...base(id),randomBytes(n){
          check(n===4,'Only a disposable campaign seed');
          const b=Buffer.alloc(4);b.writeUInt32BE(fixtureSeed);return b;
        }};
      }
      if(path.dirname(dep)===campaign&&dep.endsWith('.cjs'))return local(dep);
      return base(id);
    }
    load.resolve=base.resolve;
    vm.compileFunction(source(file),['require','module','exports','__filename','__dirname'],{filename:file})(
      load,m,m.exports,file,path.dirname(file));
    return m.exports;
  }
  const get=n=>local(path.join(campaign,n+'.cjs'));
  const dm=get('dm-house43').open(),C=runtime.Characters;
  return Object.freeze({dm,C,starter:name=>rules.starter(C,name),
    open:dir=>get('session-desktop40').open(dir,dm,get('room-house43').open(dm))});
}
module.exports={stage,edits};
if(require.main===module)process.stdout.write(JSON.stringify(edits()));
