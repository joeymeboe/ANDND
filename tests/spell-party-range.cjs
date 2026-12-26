'use strict';
// The four legal ranges come from the separately pinned 2014 catalog.
// Tests use actual player sheets and advancement, and disposable terrain.
const A=require('node:assert/strict');
const {Characters:C}=require('../campaign/game-runtime.cjs'),K=C.creator2;
const E=require('../campaign/dm-house-events43.cjs');
const aid=require('../campaign/session-aid43.cjs');
const powers=require('../campaign/session-powers43.cjs');
const {measuredSupport}=require('../campaign/dm-house-subjects43.cjs');
const {clearLine,messageLine}=require('../campaign/paired-effects.cjs');
const {library}=require('../campaign/spell-build/compile.cjs').catalog();
const spells=['healing-word','sanctuary','aid','prayer-of-healing'];
for(const id of spells)A.deepEqual(library.entries.find(v=>v.id===id).range,
  ['point','feet',id==='healing-word'?60:30]);
A.deepEqual(library.entries.find(v=>v.id==='cure-wounds').range,['point','touch',null]);
const point=(x,y=0)=>[1,x,y],eq=(a,b)=>String(a)===String(b);
function fixture(k='hero'){
  const t=k==='hero'?'ally':'hero',d=K.defaults('cleric'),partner=K.defaults('fighter');
  d.picks['class-prepared'][0]='sanctuary';
  const caster=K.adjust(d),partyBuild=K.party(k==='hero'?caster:partner,{...(k==='hero'?partner:caster),name:'Pip'});
  const s=E.start({inventory:{entry:'hall'}},{play:'a'.repeat(32),seed:248,partyBuild});
  s.actor=k;
  for(const level of [2,3]){
    const a=s.sheets[k],{picks}=C.growth.options(a,level);
    if(level===3)picks['growth-spell-prepared'].splice(0,4,'aid','prayer-of-healing','sanctuary','healing-word');
    s.sheets[k]=C.growth.apply(a,{level,picks});
  }
  s.sheets[k]=C.longRest(s.sheets[k]);
  for(const id of spells)A(s.sheets[k].prepared.includes(id));
  A.deepEqual(s.sheets[k].slots,[4,2,0]);
  for(const key of [k,t]){
    const m=s.members[key];m.position=point(key===k?0:6);
    m.cells=[m.position];m.ambient=true;
    s.sheets[key].hp=1;
  }
  const g={floor:'story',status:'measured',hold:null,barriers:[],cells:[]};
  const geo={places:{hall:g},floors:{story:{fit:{feet:5}}}};
  for(let x=0;x<14;x++)for(let y=0;y<14;y++){
    const neighbors=[[x-1,y],[x,y-1],[x+1,y],[x,y+1]].filter(p=>p.every(n=>n>=0&&n<14)).map(p=>point(...p));
    g.cells.push({at:point(x,y),solid:false,neighbors});
  }
  const nodes={hall:{}};
  const subjects={adjacent:(s,a,b)=>s.members[a].place===s.members[b].place&&
    g.cells.find(c=>eq(c.at,s.members[a].position))?.neighbors.some(n=>eq(n,s.members[b].position)),
    support:(s,a,b,id)=>measuredSupport(geo,nodes,s,a,b,id)};
  const reader=powers.create(E,subjects),options=state=>{
    const result=[];reader.options(state,(op,key,label,verb)=>result.push({op,key,label,verb}));
    return result;
  };
  const get=(state,id,target=t,rank)=>options(state).find(c=>c.key.id===id&&c.key.target===target&&(!rank||c.key.amount===rank));
  const run=(state,choice)=>{
    const rows=[];reader.perform(state,choice,rows);return rows.at(-1).data;
  };
  return {k,t,s,g,geo,nodes,options,get,run};
}
let refusals=0,paid=0;
for(const k of ['hero','ally']){
  const {s,t,get,run,g,geo,nodes}=fixture(k),before=structuredClone(s);
  const at=(x,y=0)=>{s.members[t].position=point(x,y)};
  const offered=()=>spells.filter(id=>get(s,id));
  A.deepEqual(offered(),spells);A.deepEqual(s,before);
  for(const key of ['guidance','cure-wounds'])A(!get(s,key));
  at(1);A(get(s,'cure-wounds'));A(get(s,'guidance'));
  at(6,6);A.deepEqual(offered(),spells);
  at(7);A.deepEqual(offered(),['healing-word']);
  at(12);A.deepEqual(offered(),['healing-word']);
  at(13);A.deepEqual(offered(),[]);
  at(6);
  const dark=structuredClone(s);dark.world.smoke=['hall'];
  const hidden=structuredClone(s);hidden.members[t].invisible=true;
  const blind=structuredClone(s);blind.members[k].conditions={blinded:{until:700}};
  for(const q of [dark,hidden,blind]){
    A(!get(q,'healing-word'));A(!get(q,'prayer-of-healing'));
    A(get(q,'sanctuary'));A(get(q,'aid'));
  }
  const outline=structuredClone(hidden);outline.members[t].moonUntil=590;
  A(get(outline,'healing-word'));A(!get(outline,'prayer-of-healing'));
  const brief=structuredClone(s);brief.members[k].ambient=false;brief.members[k].light={kind:'torch',until:590};
  A(get(brief,'healing-word'));A(!get(brief,'prayer-of-healing'));
  const choices=spells.map(id=>get(s,id));
  const fail=state=>{
    for(const c of choices){
      const prior=structuredClone(state);
      A.throws(()=>run(state,c));A.deepEqual(state,prior);refusals++;
    }
  };
  for(const change of [q=>q.members[t].place='adjacent',q=>q.members[t].position=point(13),
    q=>q.members[t].position=[2,6,0],q=>q.members[t].position=null,q=>q.members[t].fallen=true,
    q=>q.members[k].cells=[],q=>q.members[t].emerged=true,q=>q.sheets[k].slots.fill(0),
    q=>q.actor=t,q=>q.pending={},q=>q.pursuit=true]){
    const q=structuredClone(s);change(q);fail(q);
  }
  const cell=(x,y=0)=>g.cells.find(c=>eq(c.at,point(x,y)));
  const obstruction=()=>{A.deepEqual(offered(),[]);fail(s)};
  g.hold='disputed';obstruction();g.hold=null;
  g.barriers.push({});obstruction();g.barriers.pop();
  g.barriers.push([[3,0],[4,0]]);obstruction();g.barriers.pop();
  g.barriers.push([[3,1],[4,1]]);A.deepEqual(offered(),spells);g.barriers.pop();
  geo.floors.story.fit.feet=10;obstruction();geo.floors.story.fit.feet=5;
  nodes.hall.sight=()=>false;obstruction();delete nodes.hall.sight;
  cell(3).solid=true;obstruction();cell(3).solid=false;
  const neighbors=cell(2).neighbors;
  cell(2).neighbors=neighbors.filter(p=>!eq(p,point(1)));obstruction();cell(2).neighbors=neighbors;
  at(6,6);
  for(const c of [cell(2,3),cell(3,2)]){c.solid=true;obstruction();c.solid=false}
  at(6);
  for(const [id,rank,target,cost] of [['sanctuary',1,t,6],['healing-word',1,t,6],
      ['healing-word',2,t,6],['aid',2,'both',6],['prayer-of-healing',2,'both',600]]){
    const q=structuredClone(s),c=get(q,id,target,rank);
    A(c);A(c.label.includes(target==='both'?'Both characters':q.sheets[t].name));
    const result=run(q,c);
    A.equal(q.clock,cost);
    A.equal(q.sheets[k].slots[rank-1],s.sheets[k].slots[rank-1]-1);
    A.deepEqual(q.sheets[t].slots,s.sheets[t].slots);
    A.deepEqual(q.members[t].position,s.members[t].position);
    if(id==='sanctuary'){
      A.equal(powers.buff(q,t,id).left,9);
      A(!get(q,id));E.tick(q,54,[]);A(!powers.buff(q,t,id));A(get(q,id));
    }else if(id==='healing-word'){
      const total=result.rolls.reduce((a,b)=>a+b,0)+C.profile(q.sheets[k]).mods.wis+2+rank;
      A.equal(result.rolls.length,rank);A(result.rolls.every(r=>r>=1&&r<=4));
      A.equal(result.healed,Math.min(total,aid.read(q,t).maxHp-1));
      A.equal(aid.read(q,t).hp,1+result.healed);
    }else if(id==='aid'){
      for(const u of [k,t]){
        A.equal(aid.read(q,u).hp,6);
        A.equal(aid.read(q,u).maxHp,aid.read(s,u).maxHp+5);
      }
    }else{
      A.equal(result.rolls.length,2);
      for(const {target,healed} of result.restored)A.equal(aid.read(q,target).hp,1+healed);
    }
    paid++;
  }
}
A(!messageLine({position:point(0),place:'hall',cells:[],seen:['hall']},{position:point(1,1),place:'hall'},5,()=>true));
A(!clearLine(point(1),point(2),5,0,()=>true));
// Selected cardinal cuts on an oblique path in opposite directions.
for(const [p,q] of [[point(1),point(2)],[point(1),point(1,1)],[point(2,1),point(3,1)]]){
  const open=(a,b)=>!(eq(a,p)&&eq(b,q));
  A(!clearLine(point(0),point(3,1),5,15,open));
  A(!clearLine(point(3,1),point(0),5,15,open));
}
console.log(JSON.stringify({casters:2,spells:spells.length,paid,refusals,divergentTouch:true,diagonal:true,staleRechecks:true}));
