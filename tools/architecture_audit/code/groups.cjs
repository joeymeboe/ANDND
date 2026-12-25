'use strict';
const fs=require('fs'),assert=require('assert/strict'),base='private/architecture-audit/',get=f=>JSON.parse(fs.readFileSync(base+f+'.json')),put=(f,x)=>fs.writeFileSync(base+f+'.json',JSON.stringify(x,null,1)+'\n');
const e=get('3.1/expected'),c=e.catalog,a=get('3.2/actions'),B=require(process.cwd()+'/game/expedition65/combat.js');
const rows=new Map(c.owners.map(({id})=>[id,{id,roles:[],earned:[],fields:[],historical:[],prices:[],grantRoutes:[]}]));
function role(id,k){const r=rows.get(id);if(!r)return;if(!r.roles.includes(k))r.roles.push(k);return r}
for(const k of ['classes','races','feats','orders','grants'])for(const x of c[k])role(x.id,k==='grants'?'conditional grant':'build and growth');
for(const id of c.nieb)role(id,'feat source');
for(const f of e.fields){
 const key=f.group==='Story'?'presentation':f.group==='Spells'?'spell selection':f.group==='Equipment'?'equipment choices':'build and growth';
 const r=role(f.key,key);if(r&&!r.fields.includes(f.id))r.fields.push(f.id);
}
for(const [i,s] of e.cases.entries())for(const [k,v] of Object.entries(s.earned))for(const id of v){
 const r=role(id,k==='actions'?'earned action':k==='features'?'feature':k==='subclass'?'build and growth':'spell selection');
 if(r)r.earned.push([i,k]);
}
for(const [cls,ids] of Object.entries(c.historicalActions))for(const id of ids)role(id,'historical offer').historical.push(cls);
for(const [i,p] of c.mrows.entries()){
 for(const k of new Set([p.mode,p.power]))role(k,'psionic').prices.push(i);
}
for(const [i,g] of c.grants.entries())for(const [j,t] of (g.routes||[]).entries())for(const id of (t.spells||[]))rows.get(id)?.grantRoutes.push([i,j]);
function holds(cls,sheet){return B.unavailable({cls,sheet:{cantrips:[],prepared:[],talents:[],disciplines:[],...sheet}})}
for(const [i,s] of c.spells.entries()){
 const r=role(s.id,'spell');r.spell=i;r.held=holds('wizard',{[s.level?'prepared':'cantrips']:[s.id]});
}
for(const p of c.mrows){
 const r=rows.get(p.power);
 r.powerHeld=holds('mystic',{[p.key.includes('/talent/')?'talents':'disciplines']:[p.power]});
}
const groups={},results=[],counts={};
for(const r of rows.values()){
 assert(r.roles.length,r.id);
 const k=['spell','psionic','earned action','historical offer','feature','equipment choices','conditional grant','feat source','spell selection','build and growth','presentation'].find(k=>r.roles.includes(k));
 (groups[k]??=[]).push(r);
 const measured=r.id==='exp-exaltation',held=!!(r.held?.length||r.powerHeld?.length);
 const disposition=measured?'verified loss in exploration and combat':k==='presentation'?'presentation input only':held?'divergent owner with explicit hold':k==='build and growth'||k==='feat source'||k==='conditional grant'||k==='spell selection'?'conditional data, projection authority diverges':'divergent execution owner';
 counts[disposition]=(counts[disposition]||0)+1;
 results.push({id:r.id,group:k,disposition,profiles:[...new Set(r.earned.map(x=>x[0]))],menus:a.menus.flatMap((m,i)=>m.actions.includes(r.id)?[i]:[])});
}
const owner={
 spell:['campaign/spell-session.cjs','game/expedition65/combat.js:531-574'],
 psionic:['campaign/mystic10/powers-room.cjs','game/expedition65/combat.js:558-578,679'],
 action:['campaign/dm-house-battle43.cjs','game/expedition65/combat.js:758'],
 feature:['campaign/game-runtime.cjs','game/party73.js:12-21'],
 equipment:['campaign/game-runtime.cjs','game/party73.js:82-124'],
 growth:['game/creator-growth43.js','game/party73.js:22-74']};
const summary=Object.fromEntries(Object.entries(groups).map(([k,v])=>[k,v.length]));
put('3.1/groups',{summary,groups,links:'Indices into expected.json. earned = [cases index,field], grantRoutes = [catalog.grants index,route], prices = catalog.mrows index. Nonexclusive roles retained. Empty alignment value is presentation.',applicability:'Prices require learned power, mode, level and cost. Spell choices require an applicable grant, selection, target and resources. Restricted choices and historical owners alone do not establish playability.'});
put('3.2/comparison',{counts,owner,results,options:a.options,exclusions:e.exclusions,conditions:c.conditions.length,limits:'Menus index actions.json. Exact labels only. Holds call the actual unavailable() classifier on isolated inputs, not learned grants. Both Mine and Village use these owners. No inference of parity, global support or loss from registration alone. LocalAdventure and field have separate restricted rosters. Linked transfer preserves selected state only.'});
console.log(summary,counts)
