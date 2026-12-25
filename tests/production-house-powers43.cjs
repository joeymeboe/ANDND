'use strict';
// Real reader and encrypted transport with disposable sheets and journals.
// No requests to a provider. Never print a projection or private exception.
const {isDeepStrictEqual:eq}=require('node:util');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {paired}=require('./production-desktop43.cjs');
const {Characters:{creator2:K}}=require('../campaign/game-runtime.cjs');
const desktop=require('../campaign/session-desktop40.cjs');
const House=require('../campaign/dm-house43.cjs');
const token=i=>i.toString(16).padStart(32,'0');
const check=value=>{if(!value)throw Error('Comparison held')};
let stage='start';
async function create(dir,width,build){
  const play=token(width),d=K.defaults('druid');
  d.picks['class-cantrips']=['druidcraft','guidance'];
  d.picks['class-prepared']=['goodberry','healing-word','faerie-fire','cure-wounds'];
  const draft=build??K.party(K.adjust(d),{...K.defaults('cleric'),name:'Dee'});
  let host,send;
  function close(){host?.close()}
  async function open(){
    close();host=desktop.open(dir,House.open());send=await paired(host);
  }
  try{
    await open();
    const view=await send({op:'new',play,width,draft});
    return {open,close,play,width,view,request:(...args)=>send(...args),reject:q=>{
      try{host.handle(q)}catch{return true}
      return false;
    }};
  }catch(e){close();throw e}
}
async function choose(h,v,verb,prefix='',lost=false){
  const {play,width}=h,rev=v.revision;
  stage=verb+' '+rev;
  const action=v.actions.find(a=>a.verb===verb&&a.label.startsWith(prefix));
  check(action);
  const q={op:'choose',play,width,stamp:v.stamp,choice:action.id,operation:token(50+rev)};
  let next=await h.request(q,lost);
  if(lost){
    await h.open();
    const resume=()=>h.request({op:'resume',play,width});
    next=await resume();
    check(h.reject(q)&&eq(next,await resume()));
  }
  check(next.revision===rev+1);
  return next;
}
async function components(dir){
  const mage=K.defaults('wizard'),healer=K.defaults('cleric');
  Object.assign(mage.picks,{'gear-mode':['funds'],'gear-die-1':['4'],'gear-die-2':['4'],
    'gear-die-3':['4'],'gear-die-4':['4'],'gear-buy-1':['pearl-100'],'gear-buy-2':['wand'],
    'gear-buy-3':['book'],'class-book':['mage-armor','identify','shield','detect-magic','magic-missile','feather-fall'],
    'class-prepared':['mage-armor','shield','detect-magic','magic-missile']});
  Object.assign(healer.picks,{'class-cantrips':['thaumaturgy','guidance','light'],
    'class-prepared':['sanctuary','create-or-destroy-water','guiding-bolt','healing-word'],'gear-pack':['explorer']});
  const h=await create(dir,320,K.party(K.adjust(mage),{...K.adjust(healer),name:'Iris'}));
  let v=h.view;
  const pick=async(...args)=>{v=await choose(h,v,...args)};
  try{
    const inventory=v.sheet.carried;
    check(!v.actions.some(a=>a.label.startsWith('Identify')));
    await pick('ability','Mage Armor');await pick('confirm');
    check(v.actions.filter(a=>a.label.startsWith('Identify')).every(a=>a.label.includes('Ritual')));
    await pick('ability','Identify');await pick('confirm','',true);
    check(eq(inventory,v.sheet.carried)&&v.sheet.slots[0]===1);
    check(v.journal.some(x=>x.includes('Spells affecting you')&&x.includes('mage armor')));
    await pick('switch');
    check(!v.journal.some(x=>x.includes('Spells affecting you')));
    const base=v.sheet.loadHundredths;
    await pick('use','Light a torch');await pick('confirm');
    await pick('ability','Thaumaturgy');await pick('confirm');
    check(v.sheet.effects.some(x=>x.includes('blue flame')));
    await pick('ability','Sanctuary');await pick('confirm','',true);
    check(v.sheet.effects.some(x=>x.includes('Sanctuary')&&x.includes('54s left')));
    check(v.sheet.slots[0]===1);
    await pick('ability','Destroy water');await pick('confirm','',true);
    check(v.sheet.slots[0]===0&&v.sheet.loadHundredths===base-500);
    check(v.sheet.supplies.includes('Full waterskin × 0 / 1'));
    check(v.sheet.effects.some(x=>x.includes('Sanctuary')&&x.includes('48s left')));
    console.log('PASS paired components, unprepared book ritual, personal result, light color, Sanctuary, waterskin, three lost acknowledgments.');
  }finally{h.close()}
}
async function signals(dir){
  const d=K.defaults('wizard');
  d.picks['class-cantrips']=['light','message','fire-bolt'];
  const draft=K.party(K.adjust(d),{...K.defaults('cleric'),name:'Iris'});
  const h=await create(dir,390,draft);
  let v=h.view;
  const next=async(...args)=>{v=await choose(h,v,...args)};
  try{
    const initial=v.sheet.slots;
    for(const op of ['use','confirm','group','go','confirm'])await next(op);
    await next('ability','Message');await next('cancel');
    check(!v.journal.some(line=>line.includes('Shall we stay together?')));
    await next('ability','Message');await next('confirm','',true);
    check(eq(v.sheet.slots,initial));
    await next('switch');
    check(v.actor==='ally'&&v.journal.filter(line=>line.includes('Shall we stay together?')).length===1);
    check(v.actions.filter(a=>a.label.startsWith('Whisper back')).length===2);
    await next('ability','Whisper back');await next('confirm','',true);
    check(!v.actions.some(a=>a.label.startsWith('Whisper back')));
    await next('switch');
    check(v.actor==='hero'&&v.journal.filter(line=>line.includes('Whisper back')).length===1);
    check(eq(v.sheet.slots,initial));
    await next('ability','Message');await next('confirm');await next('switch');
    await next('switch');await next('switch');
    check(!v.actions.some(a=>a.label.startsWith('Whisper back')));
    console.log('PASS paired message, cancel, no automatic answer, one chosen reply, two dropped confirmations and late reply refusal.');
  }finally{h.close()}
}
async function exercise(dir){
  const h=await create(dir,320);
  let v=h.view;
  const resume=()=>h.request({op:'resume',play:h.play,width:h.width});
  const pick=async(...args)=>{v=await choose(h,v,...args)};
  try{
    const initial=v.sheet;
    await pick('ability','Goodberry');check(v.pending&&eq(initial,v.sheet));
    await pick('cancel');check(!v.pending&&eq(initial,v.sheet));
    await pick('ability','Goodberry');await pick('confirm','',true);
    check(v.sheet.slots[0]===initial.slots[0]-1&&v.sheet.effects.some(x=>x.includes('Goodberry × 10')));
    await pick('ability','Guidance');await pick('confirm');
    check(v.sheet.effects.some(x=>x.includes('Guidance')&&x.includes('54s left')));
    const own=v.sheet;
    await pick('switch');check(v.actor==='ally'&&!v.sheet.effects.length);
    await pick('ability','Guidance');await pick('confirm','',true);
    check(v.sheet.effects.length===1&&v.sheet.effects[0].includes('Guidance'));
    await pick('switch');check(v.actor==='hero'&&eq(v.sheet.slots,own.slots));
    check(v.sheet.effects.some(x=>x.includes('48s left')));
    await h.open();check(eq(v,await resume()));
    await pick('ability','Druidcraft');await pick('confirm','',true);
    check(v.sheet.supplies.includes('Torch × 9 / 10')&&v.sheet.loadHundredths===initial.loadHundredths-100);
    check(v.sheet.effects.some(x=>x.startsWith('Light'))&&eq(v.sheet.slots,own.slots));
    await pick('ability','End concentration');await pick('confirm');
    check(!v.sheet.effects.some(x=>x.includes('Guidance')));
    await pick('switch');check(v.sheet.effects.some(x=>x.includes('Guidance')));
    console.log('PASS encrypted personal abilities, 2 actors, 15 decisions, 1 cancel, 3 lost replies, 4 restores, clock, light, supplies and slot ownership.');
  }finally{h.close()}
}
if(require.main===module){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-effects-'));
  exercise(path.join(root,'journal')).then(()=>signals(path.join(root,'signals')))
    .then(()=>components(path.join(root,'components'))).catch(e=>{
    console.error('HOLD ability comparison',stage,e.stack.match(/production-house-powers43.cjs:\d+/g)?.slice(-2));
    process.exitCode=1;
  }).finally(()=>fs.rmSync(root,{recursive:true,force:true}));
}
module.exports={create};
