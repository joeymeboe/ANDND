'use strict';
const fs=require('node:fs'),path=require('node:path');
const {Area:A,AreaPlay:P}=require('./game-runtime.cjs');
const {check,digest,fields,plain}=require('./rules-expansion/record.cjs');
const {limits}=require('./dm-capacity40.cjs');
const tag=x=>digest(A.canonical(x));
const source='71708ff021b7e86f8613cea86a08163a9d6711ff83fc523b50bd7ad76dee8c8a';
const controls='832ee94ff2a0ac0dc656930dadfb3b727f844838aaca69293390468b9bd8978e';
const root=path.resolve(__dirname,'../private');
function read(name,pin){
  const file=path.join(root,'campaigns',name);
  check(fs.realpathSync(file)===file);
  for(let p=file;p!==path.dirname(root);p=path.dirname(p)){
    const m=fs.lstatSync(p);
    check(m.uid===process.getuid()&&!(m.mode&0o077)&&(p===file?m.isFile()&&m.nlink===1:m.isDirectory()));
  }
  const raw=fs.readFileSync(file);
  check(digest(raw)===pin);
  return raw.toString('utf8');
}
function guarded(fn){
  return (...args)=>{try{return fn(...args)}catch{throw Error('Campaign choice unavailable.')}};
}
function open({creator=false}={}){
  const {digest:original,...body}=A.read(read('production-maps/intro.andnd',source));
  const refs=JSON.parse(read('production-source/optical-v1/intro-reference34.json',controls));
  const moves=Object.values(refs.controls);
  const admissionPin='c84b9f085d7b42a16733320ede38b6dd34fe73dd38c3d915089fa6049642925e';
  const registry=JSON.parse(read('production-source/session40/admission.json',admissionPin));
  const spec=JSON.parse(read('production-source/introductory-review.json',registry.sources[3]));
  check(registry.sources[1]===source&&registry.sources[5]===controls&&registry.scene===refs.scene);
  check(registry.milestones.every(m=>m.readerFact===null)&&!registry.permissions.length);
  check(typeof creator==='boolean');
  const heroes=creator?{creator:1,classes:['fighter','wizard','rogue'],packs:[]}:
    {classes:['fighter','wizard'],packs:[]};
  const a=A.read(A.pack({...body,revision:body.revision+(creator?2:1),heroes}));
  check(a.startLevel===1&&!a.clock&&!a.journey&&a.routes.length===16&&a.places.length===16);
  const revision=tag(['andnd.session.2',source,controls,original,a.digest,admissionPin]);
  const cache=new WeakMap();
  function freeze(s,battle){
    limits(s,battle);
    const state=A.freeze({revision,play:s,...(battle?{battle}:{})});
    cache.set(state,tag(state));
    return state;
  }
  
  
  
  function restore(saved,expected){
    if(cache.has(saved)){check(cache.get(saved)===expected);return saved}
    fields(saved,['revision','play'],['battle']);
    check(saved.revision===revision&&tag(saved)===expected);
    const {play,seed,partyBuild,history}=saved.play;
    check(Array.isArray(history)&&history.length<=A.maxHistory);
    const commands=saved.battle?.commands??[];
    check(Array.isArray(commands)&&commands.length<=A.maxHistory);
    throw Error('Campaign choice unavailable.');
  }
  function current(state){return cache.has(state)?state:restore(state,tag(state))}
  function head(state){return cache.get(current(state))}
  
  
  return Object.freeze({revision,head:guarded(head),restore:guarded(restore)});
}
module.exports={open(){throw Error('Campaign choice unavailable.')}};
