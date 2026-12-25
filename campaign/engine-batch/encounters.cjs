'use strict';
// Authoring only. Probe representative occupied approaches without invoking
// the campaign, rolling initiative, touching a player or granting a passage.
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const P=require('../encounter-placement.cjs');
const key=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const same=(a,b)=>String(a)===String(b);
function example(row,paired,cleared={}){
  const {id,slot,count,place,cells,anchors,trigger,doors}=row;
  const at=[trigger,...anchors,...doors,...cells].find(q=>q&&cells.some(c=>same(c,q)));
  if(!at)return {ok:false,reason:'no-party-seat',party:[]};
  const second=cells.filter(p=>!same(p,at)).sort((a,b)=>gap(a)-gap(b))[0]??at;
  function gap(p){return Math.abs(at[1]-p[1])+Math.abs(at[2]-p[2])}
  const party=paired?['hero','ally']:['ally'];
  const known=[],seen=[place];
  for(const token of P.travel().at(place)){
    const e=P.travel().side(token);
    if(e.status!=='measured'||!e.reverse)continue;
    known.push(token,e.reverse);seen.push(e.destination);
  }
  const members=Object.fromEntries(party.map((k,i)=>[k,{status:'alive',place,position:i?second:at,
    seen,known,discoveries:[]}]));
  const s={members,actor:party[0],world:{},npc:{},doors:{},enabled:[],cleared,grouped:paired,following:paired};
  const f={id,slot,party,place,hp:Array(count).fill(1)};
  const v=P.inspect(s,f,{count});
  if(v.ok){
    assert(v.origins.length===count&&v.origins.every(Boolean));
    const g=P.grid({field:v.field,place}),used=new Set();
    for(const origin of v.origins){
      assert(g.fits(P.pos(origin),row.footprint));
      for(const p of g.footprint(P.pos(origin),row.footprint)){
        const cell=P.world(p);
        assert(!used.has(String(cell)));
        assert(row.fixed||row.share||!v.party.some(q=>same(q,cell)));
        used.add(String(cell));
      }
    }
  }
  return {ok:v.ok,reason:v.reason||null,party:v.party,origins:v.origins??[],candidates:v.candidates??[],
    alternate:!!v.alternate,shared:!!v.shared};
}
function build(){
  const list=P.inventory(),rows=[];
  let placed=0,checks=0,conditional=0;
  const policies=require('../encounter-policies.json').policies;
  const hazards=list.filter(r=>Number.isInteger(policies[r.id]?.radius));
  for(const row of list){
    const {id,place,slot,count,policy,cells,doors,anchors,footprint}=row;
    const cases=[false,true].map(paired=>{
      const first=example(row,paired);
      if(first.ok)return first;
      // Separate a missing formation from a competing proximity trigger.
      // Keep the original refusal. Never clear anything in the runtime.
      const local=new Set([place,...P.travel().at(place).map(t=>P.travel().side(t).destination)]);
      for(const other of hazards){
        if(other.id===id||!local.has(other.place))continue;
        const retry=example(row,paired,{[other.slot]:true});
        if(!retry.ok)continue;
        conditional++;
        return {...first,after:{requires:key(other.slot),trial:retry}};
      }
      return first;
    });
    const successes=cases.filter(v=>v.ok).length;
    placed+=successes;checks+=cases.length;
    const issues=[...new Set(cases.filter(c=>!c.ok).map(c=>c.reason))].map(code=>({
      code,action:'Inspect the marked approach, blocking cells and current passage grants.'}));
    rows.push({id:key([id,slot,place]).slice(0,20),group:policy??'unknown',
      state:successes===cases.length?'ready':successes?'review':'held',issues,
      data:{count,footprint,cells,doors,anchors,cases,definition:key(id),occurrence:key([slot,place])}});
  }
  return {rows,summary:{definitions:new Set(list.map(r=>r.id)).size,
    slots:new Set(list.map(r=>r.slot)).size,approaches:list.length,checks,placed,conditional,
    blocked:checks-placed,unresolved:checks-placed-conditional}};
}
// Private on-demand overhead diagram. Numeric coordinates and generated
// labels only. No external assets or identifiers from campaign records.
function diagram(row,index=0,after=false){
  const {cells,anchors,doors,cases,footprint}=row.data,v=after?cases[index]?.after?.trial:cases[index];
  assert(v);
  const all=[...cells,...anchors,...v.party,...v.origins,...v.candidates].filter(Boolean);
  const range=i=>all.map(a=>a[i]),min=i=>Math.min(...range(i)),size=i=>Math.max(...range(i))-min(i)+1;
  const unit=40,w=Math.max(440,unit*size(1)+32),h=unit*size(2)+100;
  const x=a=>16+unit*(a[1]-min(1)),y=a=>16+unit*(a[2]-min(2));
  const lines=[`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" font-family="sans-serif" font-size="14"><rect width="100%" height="100%" fill="#102132"/>`];
  for(const a of cells)lines.push(`<rect x="${x(a)}" y="${y(a)}" width="39" height="39" fill="${v.candidates.some(p=>same(a,p))?'#275958':'#37424b'}"/>`);
  function text(a,label,color,dx,dy){lines.push(`<text x="${x(a)+dx}" y="${y(a)+dy}" fill="${color}">${label}</text>`)}
  for(const a of doors)if(a)text(a,'D','#fbc977',25,14);
  for(const a of anchors)text(a,'+','#fff',4,14);
  v.party.forEach((a,i)=>text(a,'P'+(i+1),'#9fe5fd',2,34));
  v.origins.forEach((a,i)=>{
    lines.push(`<rect x="${x(a)+1}" y="${y(a)+1}" width="${unit*footprint-3}" height="${unit*footprint-3}" stroke="#ff957f" stroke-width="2" fill="none"/>`);
    text(a,i+1,'#ff957f',27,34);
  });
  lines.push(`<g fill="white"><text x="16" y="${h-58}">Teal candidates · Gray excluded · D passage · + mark</text><text x="16" y="${h-36}">P party · Red opponent footprint and roster number</text><text x="16" y="${h-14}">${v.ok?'Placed':String(v.reason).replace(/[^a-z0-9-]/g,'')}</text></g></svg>`);
  return lines.join('\n');
}
if(require.main===module){
  const {read,defaultStore,reusable}=require('./run.cjs');
  const [batch,id,party='solo',condition]=process.argv.slice(2);
  const part=read(defaultStore,batch).encounters;
  assert(reusable(part)&&['solo','pair'].includes(party));
  const row=part.rows.find(r=>r.id===id);
  assert(row);
  process.stdout.write(diagram(row,party==='pair'?1:0,condition==='after'));
}
module.exports={build,diagram};
