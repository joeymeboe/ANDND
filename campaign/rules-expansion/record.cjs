'use strict';
// Shared offline fixture boundary. The authority retains the head independently.
const {createHash}=require('node:crypto');
function check(ok){if(!ok)throw new Error('Invalid fixture or history.');}
function integer(x,min,max){return Number.isSafeInteger(x)&&!Object.is(x,-0)&&x>=min&&x<=max;}
function key(x){return typeof x==='string'&&/^[a-z][a-z0-9_-]{0,79}$/.test(x);}
function data(v,k){
  const d=Object.getOwnPropertyDescriptor(v,k);
  check(d?.enumerable&&Object.hasOwn(d,'value'));
  return d.value;
}
function fields(v,required,optional=[]){
  check(v&&typeof v==='object'&&!Array.isArray(v)&&
    [Object.prototype,null].includes(Object.getPrototypeOf(v)));
  for(const k of Reflect.ownKeys(v)){
    check(required.includes(k)||optional.includes(k));
    data(v,k);
  }
  check(required.every(k=>Object.hasOwn(v,k)));
}
function list(v,min,max){
  check(Array.isArray(v)&&Object.getPrototypeOf(v)===Array.prototype&&
    integer(v.length,min,max)&&Reflect.ownKeys(v).length===v.length+1);
  for(let i=0;i<v.length;i++)data(v,i);
}
// Restrict untrusted in-memory requests to plain JSON, including nested values.
function plain(v,depth=0){
  check(depth<20);
  if(v===null||typeof v==='boolean'||typeof v==='string'&&v.length<=1024)return;
  if(typeof v==='number')return check(Number.isSafeInteger(v)&&!Object.is(v,-0));
  if(Array.isArray(v)){
    list(v,0,1024);
    for(const item of v)plain(item,depth+1);
    return;
  }
  check(v&&typeof v==='object');
  const names=Object.keys(v);
  check(names.length<=64&&!names.includes('__proto__'));
  fields(v,names);
  for(const k of names)plain(v[k],depth+1);
}
const wire=JSON.stringify;
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const fingerprint=value=>digest(wire(value));
function parse(text){
  check(typeof text==='string'&&text.length<=4*1024*1024);
  let v;
  try{v=JSON.parse(text);}catch{check(false);}
  check(wire(v)===text);
  return v;
}
// Step is a pure transition on a fresh state. Never accept a caller's derived
// values. A retry is a no-op only when the original command matches exactly.
function journal(scope,initial,step){
  const basis=fingerprint(scope);
  const start=()=>({format:2,basis,revision:0,entries:[],...initial()});
  function apply(out,cmd){
    plain(cmd);
    check(key(cmd.request)&&integer(cmd.revision,0,511));
    const old=out.entries.find(e=>e.command.request===cmd.request);
    if(old){check(wire(cmd)===wire(old.command));return;}
    check(cmd.revision===out.revision);
    const result=step(out,cmd);
    out.entries.push({command:cmd,result});
    out.revision++;
  }
  function verify(state){
    plain(state);
    check(state.basis===basis&&integer(state.revision,0,512));
    list(state.entries,state.revision,state.revision);
    const out=start();
    for(const e of state.entries)apply(out,structuredClone(e.command));
    check(wire(out)===wire(state));
    return out;
  }
  function send(state,cmd){
    const out=verify(state);
    plain(cmd);
    apply(out,structuredClone(cmd));
    return out;
  }
  function checkpoint(state){
    const text=wire(verify(state));
    check(text.length<=4*1024*1024);
    return {text,head:digest(text)};
  }
  function restore(text,head){
    check(typeof text==='string'&&text.length<=4*1024*1024&&digest(text)===head);
    return verify(parse(text));
  }
  return Object.freeze({start,send,checkpoint,restore});
}
module.exports={check,integer,key,fields,list,plain,wire,digest,fingerprint,parse,journal};
