'use strict';
const {check,fields,key,integer}=require('../rules-expansion/record.cjs');
const ua=require('../character-build/mystic/ua-class/index.cjs');
const {preview}=require('../character-build/mystic/ua-class/features.cjs');
const {same,point,pos,vacant}=require('./n147-footprint.cjs');
const G=require('../spell-world/geometry.cjs'),R=require('../spell-engine/rolls.cjs'),E=require('./effects.cjs');
const grants=ua.orders.find(r=>r.id==='nomad').features;
const memory=grants.find(r=>r.id==='memory-of-one-thousand-steps'),breadth=grants.find(r=>r.id==='breadth-of-knowledge');
function visit(s,k){
  const a=s.seats[k],u=s.units[k];
  if(!a?.trail||!point(u.position)||!key(u.place))return;
  const {cells}=a.trail,cell=G.key(u.position);
  const row={actor:k,map:u.place,tick:s.revision,cell,position:pos(u.position)};
  a.trail.cells=[...cells.filter(x=>x.map!==row.map||x.cell!==cell),row];
}
function start(s,k){
  const a=s.seats[k],previous=a.trail?.start??s.revision;
  a.trail={start:s.revision,previous,cells:(a.trail?.cells??[]).filter(v=>v.tick>=previous)};
  visit(s,k);
}
function rest(s,o,sheet){
  const k=o.actor,a=s.seats[k],u=s.units[k],chosen=Object.hasOwn(o,'breadth');
  if(chosen)check(o.complete===true&&o.rest==='long'&&sheet?.order==='nomad'&&u.hp&&!u.dead&&!u.incapacitated);
  if(!o.complete||sheet?.order!=='nomad')return;
  delete a.returnUsed;delete a.trail;
  if(o.rest!=='long')return;
  delete a.temporary;
  if(chosen){
    const {choices,languages}=o.breadth;
    const r=preview(sheet.profile,breadth,{rest:o.rest,completed:true,choices,languages});
    a.temporary=r.temporary;
    return r;
  }
}
function step(s,o,sheet,layout,placement){
  const k=o.actor,u=s.units[k];
  check(sheet?.order==='nomad'&&s.active===k&&!s.pending&&o.accepted===true&&o.movementPaid===true&&
    o.place===u.place&&same(o.from,u.position)&&point(o.to)&&
    placement.footprint(s,k,5)?.empty.some(p=>same(p,o.to)));
  const r=layout.rooms.find(v=>v.id===u.place);
  check(r.links?.some(e=>e.walk&&same(o.from,e.from)&&same(o.to,e.to)&&e.feet===o.feet));
  // Mirror a single step already committed by the movement owner.
  u.position=pos(o.to);visit(s,k);
  return {arrived:true};
}
function choices(s,k,sheet,placement){
  const a=s.seats[k],u=s.units[k];
  if(sheet?.order!=='nomad'||!sheet.profile.features.includes(memory.id)||!a.trail||
    a.returnUsed||a.used.includes('reaction')||!u.hp||u.incapacitated||u.dead||u.noTeleport)return [];
  const now=placement.footprint(s,k,10000);
  return a.trail.cells.filter(v=>v.map===u.place&&v.tick>=a.trail.previous&&
    now?.empty.some(p=>same(p,v.position))&&vacant(s,u.place,v.position));
}
function hit(s,o,sheet,placement,draw,damage,offers){
  const k=o.target,t=s.units[k],v=s.units[o.actor],a=s.seats[k];
  check(sheet?.actor===k&&sheet.order==='nomad'&&s.active===o.actor&&o.actor!==k&&o.allowed===true&&
    v.hp&&!v.dead&&!v.incapacitated&&t.hp&&!t.dead&&v.place===t.place&&o.singleSource===true&&
    integer(t.ac,1,100)&&integer(o.mod,-99,99)&&key(o.id)&&key(o.type)&&integer(o.amount,1,1000000)&&
    E.allowedAttack(s,o.actor,k));
  const attack=R.resolve({kind:'attack',mod:o.mod,dc:t.ac,...E.modifiers(s,'attack',o.actor,k)},draw);
  if(!attack.passes)return {attack};
  if(!choices(s,k,sheet,placement).length)return {attack,...damage(s,o,draw)};
  s.pending={kind:'nomad',actor:k,source:o.actor,id:o.id,type:o.type,amount:o.amount,attack};
  // A suspended hit must have a valid exit at its next revision. Check
  // the real resolver on copies, including any required concentration dice.
  const next={...s,revision:s.revision+1};
  const exits=new Set();
  for(const reply of Object.values(offers)){
    if(reply.kind!=='nomad-answer'||reply.event===true||reply.verified!==true||
       reply.actor!==k||reply.revision!==next.revision||reply.id!==o.id)continue;
    try{
      const stream=E.drawStream(reply);
      answer(structuredClone(next),reply,sheet,placement,damage).apply(stream.draw);
      stream.done();exits.add(reply.accept);
    }catch{/* An illegal host alternative cannot keep a reaction window open. */}
    if(exits.size===2)break;
  }
  check(exits.size===2);
  return {attack,pending:true};
}
function answer(s,o,sheet,placement,damage){
  fields(o,['actor','revision','verified','kind','id','accept','dice'],['event','destination']);
  const p=s.pending,k=o.actor,a=s.seats[k],u=s.units[k];
  check(p?.kind==='nomad'&&p.actor===k&&p.id===o.id&&o.kind==='nomad-answer'&&typeof o.accept==='boolean');
  let destination=null;
  if(o.accept){
    fields(o.destination,['q','r'],['z']);
    const row=choices(s,k,sheet,placement).find(v=>same(v.position,o.destination));
    check(row);
    preview(sheet.profile,memory,{pendingHit:true,reaction:true,available:true,vacant:true,previousTurnStart:a.trail.previous,
      now:s.revision,map:u.place,destination:row.cell,visits:a.trail.cells});
    destination=pos(row.position);
  }else check(o.destination===undefined);
  const quote={actor:k,id:memory.id,mode:o.accept?'return':'decline',timing:o.accept?'reaction':'none',
    before:a.psi,after:a.psi,paid:0,replacing:null,recovery:false,nomad:{destination}};
  return {quote,apply(draw){
    delete s.pending;
    if(o.accept){
      u.position=destination;a.returnUsed=true;a.used.push('reaction');visit(s,k);
      return {quote,result:{hit:false,destination}};
    }
    const result=damage(s,{actor:p.source,target:k,type:p.type,amount:p.amount,singleSource:true},draw);
    return {quote,result:{hit:true,...result}};
  }};
}
module.exports={start,rest,step,hit,answer,choices,visit};
