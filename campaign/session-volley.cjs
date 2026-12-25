'use strict';
// Derive an ordered selection solely from the ordinary room reader's legal
// attacks. A selection is replayed as menu navigation, never a free cast.
const {isDeepStrictEqual:same}=require('node:util');
const {check}=require('./rules-expansion/record.cjs');
const {feet}=require('./session-room-attacks.cjs');
const ids=new Set(['missile','scorching-ray']);
const navigation=new Set(['aim-start','aim-add','aim-undo','aim-cancel']);
const title=spell=>spell==='missile'?'Magic Missile':'Scorching Ray';
const noun=spell=>spell==='missile'?'dart':'ray';
const count=({spell,slot})=>slot+(spell==='missile'?2:1);
const group=a=>a.spell+'/'+a.slot;
const row=(key,label)=>({op:'battle',key,label,verb:'tactic',mode:null});
const option=(action,b,extra={})=>({action,spell:b.spell,slot:b.slot,...extra});
function sets(s,raw){
  const f=s.fight,out=new Map(),k=s.actor,a=s.sheets[k];
  if(!f||f.board||f.reaction||f.used||f.bonusSpell||f.order[f.index]!==k||a.creator!==2||a.cards||!a.hp)return out;
  for(const r of raw){
    const c=r.key;
    if(r.op!=='battle'||!ids.has(c?.action)||!Number.isInteger(c.key)||!(f.hp[c.key]>0))continue;
    const spell=c.action,slot=c.slot??1;
    if(!a.prepared.includes(spell==='missile'?'magic-missile':spell)||!Number.isInteger(slot)||
       slot<(spell==='missile'?1:2)||slot>7||!(a.slots[slot-1]>0)||
       Object.keys(c).some(k=>!['action','slot','key'].includes(k)))continue;
    const name=r.label.split(' · ')[1];
    if(!name||name.length>64)continue;
    const id=group({spell,slot});
    if(!out.has(id))out.set(id,{spell,slot,rows:new Map(),warning:r.label.includes(' · Ends Sanctuary')});
    out.get(id).rows.set(c.key,name);
  }
  return out;
}
function menu(s,raw){
  const v=s.fight?.volley;
  if(!v&&!raw.some(r=>ids.has(r.key?.action)))return raw;
  const groups=sets(s,raw);
  if(!v){
    const extra=[];
    for(const b of groups.values())if(b.rows.size>1)
      extra.push(row(option('aim-start',b),title(b.spell)+' · Aim '+count(b)+' '+noun(b.spell)+'s · Slot '+b.slot));
    return raw.length+extra.length<=512?raw.concat(extra):raw;
  }
  const out=[row({action:'aim-cancel'},'Cancel aim')],b=groups.get(group(v));
  if(!b||b.rows.size<2||v.actor!==s.actor||v.targets.length>count(b)||!v.targets.every(i=>b.rows.has(i)))return out;
  if(v.targets.length)out.unshift(row({action:'aim-undo'},'Undo last '+noun(v.spell)));
  const n=count(b),next=v.targets.length+1;
  if(next<=n){
    const choices=[];
    for(const [key,name] of b.rows)choices.push(row(option('aim-add',b,{key}),
      'Aim '+noun(v.spell)+' '+next+' of '+n+' · '+name));
    return choices.concat(out);
  }
  const targets=v.targets.slice();
  const label=title(b.spell)+' · '+targets.map(i=>'#'+(i+1)).join(' → ')+
    ' · Slot '+b.slot+' · Action · '+(b.spell==='missile'?'2–5 force per dart':'2–12 fire per hit · Hit chance unknown')+
    (b.warning?' · Ends Sanctuary':'');
  return [row(option('aim-release',b,{targets}),label),...out];
}
function navigate(s,c){
  const k=c.key,f=s.fight;
  check(c.op==='battle'&&navigation.has(k?.action)&&!s.pending&&f&&!f.board);
  switch(k.action){
    case 'aim-start':
      check(!f.volley&&ids.has(k.spell));f.volley={actor:s.actor,spell:k.spell,slot:k.slot,targets:[]};break;
    case 'aim-add':
      check(f.volley?.actor===s.actor&&f.volley.spell===k.spell&&f.volley.slot===k.slot&&f.volley.targets.length<count(k));
      f.volley.targets.push(k.key);break;
    case 'aim-undo':
      check(f.volley?.actor===s.actor&&f.volley.targets.length);f.volley.targets.pop();break;
    case 'aim-cancel':delete f.volley;break;
  }
}
function cast(s,c,raw,resolve){
  const f=s.fight;
  check(!s.pending&&f?.volley&&c.action==='aim-release'&&menu(s,raw).some(x=>same(x.key,c)));
  const {slot,spell,targets}=c;
  s.sheets[s.actor].slots[slot-1]--;
  delete f.volley;
  // Darts land simultaneously. Resolve each target's group once. Rays
  // attack in order and never change targets when an earlier ray drops one.
  if(spell==='missile'){
    for(const i of new Set(targets))resolve(i,{darts:targets.filter(x=>x===i).length});
  }else{
    const {hit}=require('./spell-levels/2/scorching-ray.cjs').spec({rank:slot});
    for(const i of targets)if(f.hp[i]>0)resolve(i,{...hit,ranged:true});
  }
  f.actionSpell=true;f.used=true;
}
// Return only public choice IDs. No raw cells, map bounds or opponent
// statistics. Coarse directions require a clear measured line to each mark.
function present(s,offers,zone){
  const f=s.fight,v=f?.volley;
  if(!v||v.actor!==s.actor||s.pending)return;
  const marks=[],actor=s.members[s.actor];
  for(const c of offers){
    const k=c.key;
    if(k?.action!=='aim-add'||!feet(s,k.key,zone))continue;
    const at=f.origins[k.key];
    marks.push({id:c.id,number:k.key+1,dx:at[1]-actor.position[1],dy:at[2]-actor.position[2]});
  }
  return {spell:title(v.spell),total:count(v),selected:v.targets.map(i=>i+1),marks,
    cancel:offers.find(c=>c.key?.action==='aim-cancel')?.id,undo:offers.find(c=>c.key?.action==='aim-undo')?.id};
}
module.exports={menu,navigate,cast,present,navigation:c=>c.op==='battle'&&navigation.has(c.key?.action)};
