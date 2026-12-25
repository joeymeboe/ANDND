'use strict';
// Build-time only. Certification of an ID, a candidate path and a proved
// entitlement are different things. Never use this index as a spell list.
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {createHash}=require('node:crypto');
const {isDeepStrictEqual:equal}=require('node:util');
const edition='6d41e6897a3c92b87ca28814f474dbaa4b77927757e1885e8fa2b22e1dc73a8f';
const pins={
  grants:'b12bce505b5f547cdfa044bd424e5e85693c07aa1cdb22f68ca7255d3c0954bd',
  book:'0585532f6a05d7d3a5fb1216dd9ee9ecbd3649caa13d91e4e1a3a8cdeab8eab4',
  '1.8/r8/worklist':'246f88b2ec5cb2ed9d17a4298b8a89a9d48bcd343997d4c31893f48e60ae105d',
  '1.6/r8/origins':'ed2e2cbbe9befbfc186bc3a36e6996b5cb217d2eb6c2840ca6396aed4fe910e6',
  '1.6/r6/earned':'99815febda08928e30fdb65ffedc7fae22c970917ea755949f442a4d16ff5e1d',
  '2.8/r58/eligibility':'886cf1603504bff078e50b76f3469ad2b645d2cecf76ac13d285c66bb1014cb8',
  '2.6/r18/activations':'fe027e17482496a6a2118eec776e60ca7cc3de082e49eee3db484cc9925f75c2',
  '6/r59/coverage':'a2cc6d02a405ce4880c2c6207ec361515c20fac7291166fed62172e83cea7a8c'
};
function need(v,where){if(!v)throw Error('Spell access join failed at '+where)}
function read(name){
  const file=name==='book'?'../../dm-spell-sources':name==='grants'?'../../dm-spell-grants':
    '../../../evidence/production/spells/'+name;
  const bytes=readFileSync(join(__dirname,file+'.json'));
  need(createHash('sha256').update(bytes).digest('hex')===pins[name],name);
  return JSON.parse(bytes);
}
function index(rows,key=x=>x.id){
  const out=new Map();
  for(const row of rows){
    const k=key(row);
    need(k&&!out.has(k),'duplicate '+k);
    out.set(k,row);
  }
  return out;
}
function refs(id,actual,expected){
  need(Array.isArray(actual)&&actual.length===expected.length,id+' reference count');
  const keys=actual.map(a=>{
    need(Array.isArray(a)&&a.length===2&&typeof a[0]==='string'&&Number.isSafeInteger(a[1])&&a[1]>=0,
      id+' grant format');
    return a[0]+'/'+(a[1]+1);
  });
  need(new Set(keys).size===keys.length&&equal(keys.sort(),[...expected].sort()),id+' grant identity');
}
const actors=['hero','ally'];
const fields=['candidates','conditional','aliases','held'];
const counts=()=>({spells:0,candidates:0,conditional:0,aliases:0,held:0,earned:0,ranks:0,rituals:0,
  cases:0,fieldOnlyOutsideField:0,priorPartial:0,registered:0,withWorldNeeds:0,unresolved:0,registeredReview:0});
function sceneReview(r,z){
  const {needs,unresolved}=r.world;
  need([needs,unresolved].every(xs=>Array.isArray(xs)&&xs.every(x=>typeof x==='string'&&x.length)),r.id+' world');
  if(needs.length)z.withWorldNeeds++;
  if(unresolved.length){
    z.unresolved++;
    if(r.route!=='held')z.registeredReview++;
  }
  return {needs:needs.slice(),review:unresolved.slice()};
}
function coverage(records){
  const input=index(records),book=index(read('book').spells),grants=read('grants');
  const w=read('1.8/r8/worklist'),o=read('1.6/r8/origins'),h=read('1.6/r6/earned');
  const p=read('2.8/r58/eligibility'),history=read('6/r59/coverage'),changes=read('2.6/r18/activations');
  need([w,o,h,p,history].every(x=>x.edition===edition)&&h.revision===pins.grants&&p.grants===pins.grants&&
    grants.baseSha256===pins.book&&history.pins['1.8/r8/worklist.json']===pins['1.8/r8/worklist'],'edition');
  const work=index(w.spells),prior=index(history.rows),cases=index(h.rows,x=>x.id+'/'+x.actor);
  need([input,work,prior,book].every(t=>t.size===479)&&cases.size===958,'inventory');
  const origins=index(o.rows),samples=index(p.origins),groups=index(grants.groups),routes=new Map();
  need([origins,samples,groups].every(m=>m.size===649),'grant groups');
  const reverse=new Map([...work.keys()].map(id=>[id,[]])),heldReasons={};
  for(const [id,g] of groups){
    const parent=origins.get(id),sample=samples.get(id);
    need(parent?.routes.length===g.routes.length&&sample&&sample.class===g.kind,id);
    g.routes.forEach((route,i)=>{
      const r=parent.routes[i],name=id+'/'+(i+1);
      need(r.key===name&&r.count===route.spells.length&&fields.includes(r.kind)&&!routes.has(name)&&
        new Set(route.spells).size===r.count,name);
      if(r.kind==='held')heldReasons[r.reason]=(heldReasons[r.reason]??0)+r.count;
      routes.set(name,{...r,route,group:id});
      for(const spell of route.spells){
        need(reverse.has(spell),name+' unknown spell');
        reverse.get(spell).push(name);
      }
    });
  }
  const byLevel=Array.from({length:8},(_,level)=>({level,...counts()}));
  const rows=[],heldIds=[];
  for(const [id,b] of book){
    const r=input.get(id),old=prior.get(id),t=work.get(id),level=b.level,z=byLevel[level];
    need(t?.level===level&&old?.level===level&&r?.level===level&&r.book?.id===id&&
      r.book.level===level&&r.book.source===b.source&&r.book.page===b.page&&
      equal(r.book.tags,b.tags)&&Array.isArray(r.world?.needs)&&
      ['template','custom','native','held'].includes(r.route),id+' registration');
    refs(id,r.grantRefs,reverse.get(id));
    const references=[],local={};
    for(const kind of fields){
      const list=t.access[kind];
      need(old.grants[kind]===list.length,id+' '+kind);
      for(const x of list){
        const ref=kind==='aliases'?x[0]:x,route=routes.get(ref);
        need(route?.kind===kind&&route.route.spells.includes(id),id+' '+ref);
        if(kind==='aliases')need(route.reason===x[1]&&routes.get(x[1])?.route.spells.includes(id),id+' alias');
        references.push(ref);
      }
      z[kind]+=list.length;
      local[kind]=list.length;
    }
    need(equal(references.sort(),reverse.get(id).sort()),id+' reverse');
    const ranks=level?Array.from({length:8-level},(_,i)=>i+level):[0];
    need(equal(t.castRanks,ranks)&&t.earned.length===2,id+' ranks');
    const keys=[],earned=[];
    for(const actor of actors){
      const row=cases.get(id+'/'+actor),ritual=b.tags.includes('ritual');
      const saved=t.earned.find(x=>x.actor===actor);
      need(row&&t.access.candidates.includes(row.ref)&&row.ritual===ritual&&equal(row.ranks,ranks)&&
        row.acquired>=(routes.get(row.ref).route.min??1)&&row.acquired<=13&&
        equal(saved,{actor,ref:row.ref,cls:row.cls,ranks,ritual}),id+' '+actor);
      earned.push({actor,ref:row.ref,acquired:row.acquired});
      z.earned++;z.ranks+=ranks.length;z.rituals+=Number(ritual);
      for(const scene of t.scenes){
        const [spell,mode,,unit,context]=scene.split('/');
        need(spell===id&&['room','board','field'].includes(context),id+' scene');
        for(const rank of mode==='ritual'?[level]:ranks){
          keys.push(scene+'/'+rank+'/'+actor);
          if(context!=='field'&&(mode==='ritual'||unit==='minute'||unit==='hour'))z.fieldOnlyOutsideField++;
        }
      }
    }
    need(equal(keys.sort(),[...old.keys].sort())&&new Set(keys).size===keys.length,id+' cases');
    z.spells++;z.cases+=keys.length;
    if(old.status==='partial')z.priorPartial++;
    if(r.route==='held')heldIds.push(id);else z.registered++;
    rows.push({id,level,route:r.route,prior:old.status,...local,earned,cases:keys.length,
      ...sceneReview(r,z),withheld:t.access.held.map(ref=>[ref,routes.get(ref).reason]),
      conditionalRefs:t.access.conditional,aliasRefs:t.access.aliases});
  }
  const totals=counts();
  for(const z of byLevel)for(const k of Object.keys(totals))totals[k]+=z[k];
  need(fields.every(k=>totals[k]===o.summary[k])&&routes.size===1678&&totals.cases===12378,'summary');
  const specialActivations=o.changed.filter(r=>r.hold).map(r=>{
    const group=routes.get(r.ref).group;
    const proof=changes.results.filter(x=>x.id===r.id&&x.group===group);
    need(proof.length===2&&actors.every(k=>proof.some(x=>x.actor===k))&&
      proof.every(x=>r.variants.some(y=>y.units===x.cost)),r.id+' activation');
    return {id:r.id,ref:r.ref,requires:'specialActivations',effectSampled:proof.every(x=>x.effect)};
  });
  const unresolved={heldReasons,heldGroups:p.origins.filter(x=>x.status==='held').map(x=>x.id),
    aliasGroups:p.origins.filter(x=>x.status==='alias').map(x=>x.id),recentSingleSeat:p.singleSeat,
    recentRefusalOnly:p.samples.filter(x=>Array.isArray(x.scope)&&x.scope.every(y=>y.status==='refused')).map(x=>x.id),
    heldIds};
  return {edition,pins:{...pins},totals,groups:groups.size,routes:routes.size,byLevel,
    originEvidence:p.totalsByOrigin,specialActivations,unresolved,rows};
}
module.exports=Object.freeze({coverage,refs,sceneReview});
