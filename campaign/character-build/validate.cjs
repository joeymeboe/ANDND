'use strict';
// Catalog entries and requests are data. Inspect descriptors before cloning,
// invoking any getter, or serializing. Bindings are separately imported code.
const {types:{isProxy}}=require('node:util');
const own=Object.hasOwn;
function check(ok,why){if(!ok)throw Error('Character builder: '+why)}
const object=x=>!!x&&typeof x==='object'&&!Array.isArray(x)&&!isProxy(x)&&
  [Object.prototype,null].includes(Object.getPrototypeOf(x));
const name=x=>typeof x==='string'&&!!x.trim()&&x===x.trim()&&
  !['__proto__','prototype','constructor'].includes(x);
const level=x=>Number.isInteger(x)&&x>=1&&x<=20;
const digest=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x);
const strings=x=>Array.isArray(x)&&x.every(name);
const unique=x=>Array.isArray(x)&&new Set(x).size===x.length;
function fields(o,keys){
  check(object(o)&&Object.keys(o).length===keys.length&&keys.every(k=>own(o,k)),
    'expected fields '+keys.join(', '));
}
function plain(x,depth=0){
  if(x===null||typeof x==='string'||typeof x==='boolean')return;
  if(typeof x==='number')return check(Number.isFinite(x)&&!Object.is(x,-0),'invalid number');
  check(depth<48&&typeof x==='object'&&!isProxy(x),'executable, cyclic or deeply nested data');
  const list=Array.isArray(x);
  check(list?Object.getPrototypeOf(x)===Array.prototype:object(x),'unexpected data type');
  const keys=Reflect.ownKeys(x);
  if(list)check(keys.length===x.length+1,'sparse list');
  for(const k of keys){
    if(list&&k==='length')continue;
    check(name(k)&&(!list||String(Number(k))===k&&Number.isInteger(+k)&&+k>=0&&+k<x.length),'invalid field');
    const d=Object.getOwnPropertyDescriptor(x,k);
    check(d.enumerable&&own(d,'value'),'executable or hidden field');
    plain(d.value,depth+1);
  }
}
const keyFields=['kind','id','revision'];
const identity=[...keyFields,'source'];
const definition=[...identity,'parent','route','handler','requires','choices','grants','holds','data','refs'];
const keyOf=({kind,id,revision})=>({kind,id,revision});
const token=({kind,id,revision})=>JSON.stringify([kind,id,revision]);
function key(k){
  fields(k,keyFields);
  check(['class','race','feat'].includes(k.kind)&&name(k.id)&&name(k.revision),'bad key');
  return token(k);
}
function row(r,expected=false){
  plain(r);
  fields(r,expected?identity:definition);
  const k=key(keyOf(r));
  fields(r.source,['edition','locator','digest']);
  check(r.source.edition==='2014'&&name(r.source.locator)&&digest(r.source.digest),'source '+k);
  if(expected)return k;
  check(r.parent===null||name(r.parent),'bad parent '+k);
  check(['template','native','custom','held'].includes(r.route),'unknown route '+k);
  check(['native','custom'].includes(r.route)?name(r.handler):r.handler===null,'handler contract '+k);
  check(['requires','choices','grants','refs'].every(field=>Array.isArray(r[field]))&&
    object(r.data)&&strings(r.holds)&&(r.route!=='held'||r.holds.length>0),'missing fields or hold reason '+k);
  const {levels,heldLevels}=r.data;
  if(r.data.minLevel!==undefined)check(level(r.data.minLevel),'invalid level gate '+k);
  for(const a of [levels,heldLevels])if(a!==undefined)
    check(unique(a)&&a.every(level),'invalid level list '+k);
  if(levels&&heldLevels)check(!levels.some(n=>heldLevels.includes(n)),'overlapping levels '+k);
  const seen=new Set();
  for(const ref of r.refs){
    fields(ref,['group','index']);
    check(name(ref.group)&&Number.isSafeInteger(ref.index)&&ref.index>=0,'invalid spell pointer '+k);
    const id=JSON.stringify([ref.group,ref.index]);
    check(!seen.has(id),'duplicate spell pointer '+k);
    seen.add(id);
  }
  return k;
}
module.exports={check,object,name,level,strings,unique,fields,plain,keyOf,key,token,row};
