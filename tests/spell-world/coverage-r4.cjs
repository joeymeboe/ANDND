'use strict';
// Read-only reconciliation. A recorded cast of one grant is never proof
// for an entire spell, all origins, every context or phone availability.
const A=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'../..'),evidence=path.join(root,'evidence/production/spells');
const pins={},sha=b=>crypto.createHash('sha256').update(b).digest('hex');
function read(name,expected){
  A(!path.isAbsolute(name)&&!name.includes('..'));
  const buf=fs.readFileSync(path.join(evidence,name)),digest=sha(buf);
  if(expected)A.equal(digest,expected,name);
  if(pins[name])A.equal(digest,pins[name]);
  pins[name]=digest;
  return buf;
}
const json=(f,h)=>JSON.parse(read(f,h));
const plan=json('1.8/r5/worklist.json','c359e79b629ffb619f6e52c72ea78e0a222ad29021d363dcf398ef401391a452');
const current=json('1.8/r8/worklist.json','246f88b2ec5cb2ed9d17a4298b8a89a9d48bcd343997d4c31893f48e60ae105d');
const previous=json('6/r15/coverage.json','da66fab9244d1878cafb9fe4f09ba28274f3109ab0e6bc4589cef9019d0b0b7d');
const prior=json('5/world-r28/world.json','4db6c4495ea5e7f1599116881cb0b6d0108377e294029db193e07e31f8648f3a');
const edition='6d41e6897a3c92b87ca28814f474dbaa4b77927757e1885e8fa2b22e1dc73a8f';
for(const a of [plan,current,previous,prior])A.equal(a.edition,edition);
const csv=fs.readFileSync(path.join(root,'design/production/spells-redistribution-r4.csv'));
const roster=sha(csv);
A.equal(roster,'1673a7daef74f9bbd9b9119d7c02b573a743800a521c3f11c1e1332a7f765907');
const transfers=new Map();
for(const line of csv.toString().trim().split(/\r?\n/).slice(1)){
  const [packet,from,to,l,batch,id]=line.split(',');
  if(from!=='2')continue;
  A(!transfers.has(id)&&to==='1'&&['A1','B1','B3','C1'].includes(packet));
  transfers.set(id,{packet,level:+l,batch});
}
A.equal(transfers.size,19);
const groups=[
  ['5.4/world-r35','true-seeing revivify spirit-guardians mass-suggestion scatter word-of-recall transport-via-plants','paid'],
  ['5.6/world-r39-routes','plant-growth speak-with-plants meld-into-stone wind-walk find-the-path','paid'],
  ['4.6/world-r42-recurring','ashardalons-stride call-lightning otilukes-freezing-sphere sunbeam'],
  ['5.5/world-r42-utility','create-food-and-water leomunds-tiny-hut clairvoyance major-image','paid'],
  ['6.4/world-r42-forms','haste slow bestow-curse blink gaseous-form','cases'],
  ['4.7/world-r44-summons','conjure-animals conjure-fey summon-lesser-demons phantom-steed','paid'],
  ['5.7/world-r44-identity','planar-ally magic-jar soul-cage tashas-otherworldly-guise tensers-transformation','cases'],
  ['5.5/world-r44-environment','bones-of-the-earth druid-grove forbiddance galders-tower globe-of-invulnerability guards-and-wards magic-circle'],
  ['4.6/world-r52','aura-of-vitality vampiric-touch'],
  ['5.5/world-r49-lasting','programmed-illusion drawmijs-instant-summons','cases'],
  ['5.5/world-r49-raised','animate-dead create-undead','paid'],
  ['5.5/world-r51-tiny','tiny-servant','paid'],
  ['4.7/world-r51-spirits','summon-fey summon-shadowspawn summon-undead summon-fiend','paid'],
  ['6.4/world-r51-antagonize','antagonize','cases'],
  ['5.5/world-r53','linked-glyphs glyph-of-warding']
];
const proof=new Map();
function pairs(v,id,ranks){
  const got=new Set();
  for(const x of v){
    A(x.id===undefined||x.id===id);
    const rs=x.records??[[x.actor,x.rank]];
    A(rs.length>0);
    for(const [actor,rank] of rs){
      A(['hero','ally'].includes(actor)&&ranks.includes(rank),id);
      if(x.mode!=='ritual')got.add(actor+'/'+rank);
    }
    if(x.slotSpent!==undefined)A.equal(x.slotSpent,x.mode==='ritual'?0:1);
    if(x.debit!==undefined)A.equal(x.debit,x.mode==='ritual'?0:1);
  }
  const expected=ranks.flatMap(r=>['hero/'+r,'ally/'+r]);
  A.deepEqual([...got].sort(),expected.sort(),id);
  return got.size;
}
for(const [dir,names,file] of groups){
  for(const id of names.split(' ')){
    const f=dir+'/'+(file??id)+'.json';
    const values=json(f).filter(v=>!file||v.id===id);
    A(values.length&&!proof.has(id)&&!transfers.has(id),id);
    const row=plan.spells.find(x=>x.id===id);
    const refs=[f];
    for(const extra of ['receipt.md','inputs.sha256','checks.sha256','paid.sha256','results.sha256']){
      const key=dir+'/'+extra;
      if(fs.existsSync(path.join(evidence,key))){read(key);refs.push(key)}
    }
    A(refs.length>1);
    proof.set(id,{refs,seatRanks:pairs(values,id,row.castRanks)});
  }
}
const joins={
  'antagonize':['4.6/world-r55/strike.json'],
  'vampiric-touch':['4.6/world-r55/strike.json','4.6/world-r55/vampiric-touch.json'],
  'aura-of-vitality':['4.6/world-r52/pulse-boundaries.json'],
  'lightning-bolt':['6.4/world-r32/paid.json'],
  'tongues':['5.4/world-r33/tongues.json','5.7/world-r46/denials.json'],
  'speak-with-dead':['5.7/world-r46/denials.json'],
  'sending':['5.7/world-r46/denials.json'],
  'harm':['4.6/world-r52/aura-impact.json'],
  'life-transference':['4.6/world-r52/aura-impact.json'],
  'pulse-wave':['4.6/world-r52/pulse-wave.json'],
  'tidal-wave':['4.6/world-r52/aura-impact.json']
};
for(const k of ['flame','stone','ice','wind'])joins['investiture-of-'+k]=['4.6/world-r47/edges.json'];
const rows=[],all=[],seen=new Set();
for(const x of previous.rows.filter(x=>x.review===2)){
  const {id,level,node,source,batch,writer,grants,keys}=x;
  const old=plan.spells.find(v=>v.id===id),row=current.spells.find(v=>v.id===id);
  const earlier=prior.levels.flatMap(l=>l.result).find(v=>v.id===id);
  A(earlier&&!seen.has(id)&&[3,6].includes(level));seen.add(id);
  for(const k of ['id','batch','owner','source','page','level','castRanks','scenes'])A.deepEqual(row[k],old[k]);
  A.deepEqual([node,source,batch,level],[row.owner,row.source,row.batch,row.level]);
  A.deepEqual(earlier.source,[row.source,row.page]);A.deepEqual(earlier.ranks,row.castRanks);
  const move=transfers.get(id);
  if(move)A.deepEqual([move.level,move.batch],[level,batch]);
  A.equal(writer,move?1:2);A(!x.qualified);
  A.deepEqual([...keys].sort(),row.scenes.flatMap(scene=>(scene.includes('/ritual/')?[level]:row.castRanks).flatMap(r=>['hero','ally'].map(k=>scene+'/'+r+'/'+k))).sort());
  all.push(...keys);
  const newer=proof.get(id);
  A(x.status==='partial'&&x.refs.length||newer,id);
  for(const f of x.refs)read(f,previous.pins[f]);
  for(const f of joins[id]??[])read(f);
  const refs=[...new Set([...(newer?.refs??[]),...(joins[id]??[]),...x.refs])];
  const modulePath='campaign/spell-levels/'+level+'/'+id+'.cjs';
  if(!fs.existsSync(path.join(root,modulePath)))A(['heal','mass-healing-word'].includes(id));
  rows.push({id,level,node,review:2,writer,packet:move?.packet??null,batch,source,page:row.page,
    ranks:row.castRanks,grants,sceneKeys:row.scenes,expected:keys.length,former:x.status,
    additionalSeatRankPairs:newer?.seatRanks??0,refs,status:'partial',qualified:false});
}
A.equal(seen.size,123);A.equal(all.length,2904);A.equal(new Set(all).size,2904);
for(const source of [plan,current])A.deepEqual(source.cases.filter(k=>seen.has(k.split('/')[0])).sort(),[...all].sort());
const levels=[3,6].map(level=>{
  const q=rows.filter(r=>r.level===level);
  const count=k=>q.filter(k).length;
  return {level,ids:q.length,retained:count(x=>x.writer===2),transferred:count(x=>x.writer===1),
    expected:q.reduce((n,r)=>n+r.expected,0),prior:count(r=>r.former==='partial'),
    added:count(r=>r.former!=='partial'),partial:q.length,qualified:0};
});
A.deepEqual(levels.map(x=>[x.ids,x.expected,x.prior,x.added]),[[75,2316,48,27],[48,588,29,19]]);
for(const bad of [[],[{actor:'hero',rank:3}],[{actor:'hero',rank:2}],[{actor:'other',rank:3}],
  [{id:'another',actor:'hero',rank:3}],[{actor:'hero',rank:3,slotSpent:0}]])
  A.throws(()=>pairs(bad,'test',[3]));
const summary={levels,ids:rows.length,expected:all.length,qualified:0,additionalRows:proof.size,
  additionalSeatRankPairs:rows.reduce((n,v)=>n+v.additionalSeatRankPairs,0)};
console.log(JSON.stringify({edition,roster,summary,pins,rows},null,2));
