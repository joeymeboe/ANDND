'use strict';
// N17D supersedes the earlier diff in a separate desktop runtime. Neither
// older class authority nor earlier House heads change in the shared VM.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {createRequire}=require('node:module');
const {check}=require('../character-build/validate.cjs');
const builder=require('./builder-stage.cjs');
const rules=require('./powers-rules.cjs');
const root=path.resolve(__dirname,'../..'),campaign=path.join(root,'campaign');
const read=file=>fs.readFileSync(file,'utf8');
function once(text,anchor,change){
  if(text.split(anchor).length!==2)throw Error('Review changed Mystic insertion '+anchor.slice(0,45));
  return text.replace(anchor,()=>change);
}
// Port only N17C's known version anchor to the reviewed reader. A future
// reader change must stop at the exact-match check in that same overlay.
const priorSource=require('./host-stage.cjs').edits.toString();
const prior=vm.compileFunction('return ('+
    priorSource.replaceAll('house.1.reader.7','house.1.reader.8')+');',
  ['builder','read','path','root','check'])(builder,read,path,root,check);
function edits(){
  const parts=new Map(prior().map(r=>[r.file,r]));
  function add(file,anchor,change){
    const before=read(path.join(root,file));
    const after=once(parts.get(file)?.after??before,anchor,change);
    parts.set(file,{file,before,after});
  }
  const powers='campaign/session-powers43.cjs',dm='campaign/dm-house43.cjs';
  for(const file of [dm,powers])add(file,"require('./mystic/host-rules.cjs')","require('./mystic/powers-rules.cjs')");
  add(dm,'house.1.reader.8.mystic.1','house.1.reader.8.mystic.2');
  const casting='game/creator-casting43.js';
  add(casting,"  const blessingId='dark-ones-blessing';",`  const blessingId='dark-ones-blessing';
  const psi=typeof MysticBuilder==='undefined'?null:MysticBuilder;
  const ward=id=>!!psi?.titles&&Object.hasOwn(psi.titles,id);`);
  add(casting,"[blessingId]:'Dark One’s Blessing'};","[blessingId]:'Dark One’s Blessing',...psi?.titles};");
  add(casting,'      if(row?.spell===blessingId){',`      if(ward(row?.spell)){
        if(++temps>1||!psi.validWard(Characters,row,u,actors))return false;
        continue;
      }
      if(row?.spell===blessingId){`);
  add(casting,'f.spell===blessingId||--f.left>0','f.spell===blessingId||ward(f.spell)||--f.left>0');
  add(casting,'if(f.spell===blessingId)out.push','if(f.spell===blessingId||ward(f.spell))out.push');
  for(const file of ['campaign/dm-house-lifecycle43.cjs','campaign/session-rest43.cjs',powers])
    add(file,"const aid=require('./session-aid43.cjs');",
      "const aid=require('./session-aid43.cjs');\nconst psiWards=()=>Object.hasOwn(C.creator2.classes,'mystic')?require('./mystic/powers-rules.cjs').titles:{};");
  const protectedId="Object.hasOwn(psiWards(),";
  add('campaign/dm-house-lifecycle43.cjs',"if(name==='buffs'&&effect.spell==='dark-ones-blessing'){",
    "if(name==='buffs'&&(effect.spell==='dark-ones-blessing'||"+protectedId+"effect.spell))){" );
  add('campaign/session-rest43.cjs',"filter(v=>v.spell!=='dark-ones-blessing')",
    "filter(v=>v.spell!=='dark-ones-blessing'&&!"+protectedId+"v.spell))");
  add(powers,"    if(row.spell==='dark-ones-blessing')out.push",
`    if(Object.hasOwn(psiWards(),row.spell))
      out.push(psiWards()[row.spell]+' · '+row.hp+' temp HP');
    else if(row.spell==='dark-ones-blessing')out.push`);
  add('campaign/session-room-attacks.cjs','module.exports={ids,handles,options,cast};',
    'module.exports={ids,handles,options,cast,feet};');
  const battle='campaign/dm-house-battle43.cjs';
  add(battle,'function options(s,p,push){',`const psionics=Object.hasOwn(C.creator2.classes,'mystic')?require('./mystic/powers-room.cjs'):null;
const psiApi={C,E,feet:roomAttacks.feet,zone,foeName,endSanctuary,fallenFoe,ward:(s,k)=>powers.buff(s,k,'sanctuary')};
function options(s,p,push){`);
  add(battle,'  if(pack(a)&&cardOptions(s,f,p,C.profile(a),choice))return;',
`  if(a.cls==='mystic')psionics?.options(psiApi,s,p,choice);
  if(pack(a)&&cardOptions(s,f,p,C.profile(a),choice))return;`);
  add(battle,'  if(cmd?.action===restoration.id){',
`  if(psionics&&cmd?.action==='mystic')return psionics.advance(psiApi,s,f,p,cmd,rows);
  if(cmd?.action===restoration.id){`);
  return [...parts.values()];
}
// Reuse the N17C isolated module loader, with this edition's lexical
// binding and overlays. Staged tests may inspect the same loaded reducers.
const source=read(require.resolve('./host-stage.cjs'));
const loader=once(source.slice(source.indexOf('function stage('),source.indexOf('module.exports={stage,')),
  'starter:name=>rules.starter(C,name)','starter:(name,choices)=>rules.starter(C,name,choices),get,runtime');
const withLegacy=once(loader,"open:dir=>get('session-desktop40').open(dir,dm,get('room-house43').open(dm))",
  `open(dir,additional=[]){
      check(Array.isArray(additional)&&additional.every(r=>r.resumeOnly===true));
      return get('session-desktop40').open(dir,dm,get('room-house43').open(dm),additional);
    }`);
const stage=vm.compileFunction(withLegacy+'\nreturn stage;',[
  'fs','path','vm','createRequire','rules','edits','root','campaign','read','check'
])(fs,path,vm,createRequire,rules,edits,root,campaign,read,check);
module.exports={stage,edits};
if(require.main===module)process.stdout.write(JSON.stringify(edits()));
