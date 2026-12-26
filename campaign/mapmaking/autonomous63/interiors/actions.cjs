'use strict';
// Reader authority is unchanged. Each row is an explicitly authored,
// one-shot inspection of a measured target. Resolve room-local keys only.
const {plain}=require('../../runner/brief/index.cjs');
const slug=k=>typeof k==='string'&&/^[a-z][a-z0-9_-]{0,63}$/.test(k)&&!Object.hasOwn(Object.prototype,k);
const label=s=>typeof s==='string'&&s.length&&s===s.trim()&&!/[\x00-\x1f]/.test(s);
function inspections(site,level,brief,check){
  const many=Array.isArray(site.inspect);
  const targets=new Map();
  check(brief.actions.length&&(many||brief.actions.length===1),'one named inspection required per target');
  for(const a of brief.actions){
    check(a.verb==='inspect'&&a.prop,'only named inspections supported');
    const {id,kind}=brief.objects.find(o=>o.id===a.prop);
    check(!targets.has(kind),'duplicate inspection target');
    targets.set(kind,id);
  }
  if(!many)return {targets:new Set(targets.values())};
  plain(site.inspect);
  const rows=site.inspect,keys=new Map(),names=new Set();
  for(const r of rows){
    check(r&&Object.getPrototypeOf(r)===Object.prototype&&
      Object.keys(r).every(k=>['key','target','name','text','after','cost'].includes(k)),
      'invalid inspection field');
    check(slug(r.key)&&!keys.has(r.key),'invalid or duplicate inspection key');
    const id=(level?'inspect-upper-':'inspect-')+site.anchor+'-'+r.key;
    check(slug(id),'invalid assembled inspection ID');
    check(targets.has(r.target),'unwitnessed inspection target');
    check(label(r.name)&&label(r.text),'missing inspection label or result');
    const name=r.name.toLowerCase().replace(/\s+/g,' ');
    check(!names.has(name),'duplicate inspection label');
    check(r.cost===undefined||Number.isSafeInteger(r.cost)&&r.cost>=0&&r.cost<=86400,
      'invalid inspection cost');
    check(r.after===undefined||Array.isArray(r.after)&&new Set(r.after).size===r.after.length,
      'invalid inspection prerequisites');
    names.add(name);keys.set(r.key,id);
  }
  for(const target of targets.keys())check(rows.some(r=>r.target===target),'unbound inspection target');
  // Check prior to the layout search. The final semantic verifier separately
  // checks the resulting graph against all routes and events in this campaign.
  const reachable=new Set(),waiting=new Map(),degree=new Map(),ready=[];
  for(const {key,after=[]} of rows){
    degree.set(key,after.length);
    if(!after.length)ready.push(key);
    for(const prior of after){
      check(keys.has(prior),'unknown local inspection prerequisite');
      if(!waiting.has(prior))waiting.set(prior,[]);
      waiting.get(prior).push(key);
    }
  }
  for(const key of ready){
    reachable.add(key);
    for(const child of waiting.get(key)||[]){
      degree.set(child,degree.get(child)-1);
      if(!degree.get(child))ready.push(child);
    }
  }
  check(reachable.size===keys.size,'circular inspection prerequisites');
  const events=rows.map(({key,target,name,text,after=[],cost=1})=>({
    owner:targets.get(target),id:keys.get(key),name,text,cost,requires:after.map(k=>keys.get(k))
  }));
  return {targets:new Set(targets.values()),events};
}
module.exports={inspections};
