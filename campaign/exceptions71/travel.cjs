'use strict';
// Consumer check for one-row placement caches, including the return trip.
const {reachable}=require('../reconciliation69/index.cjs');
const {width,door,blocked}=JSON.parse(require('node:fs').readFileSync(0,'utf8'));
const at=x=>['strip',0,x];
const a=at(door),b=at(door+1);
const map={
  walkable:Array.from({length:width},(_,i)=>i).filter(i=>!blocked.includes(i)).map(at),
  cuts:[[a,b].map(String).sort().join('/')],
  links:[{a,b,requires:[],reverseRequires:[]}]
};
const can=(start,end)=>reachable(map,[],start).some(p=>String(p)===String(end));
console.log(JSON.stringify({forward:can(a,b),reverse:can(b,a)}));
