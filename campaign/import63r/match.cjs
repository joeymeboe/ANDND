'use strict';
const fs=require('node:fs');
const {createHash}=require('node:crypto');
const {isDeepStrictEqual:equal}=require('node:util');
const {adapt}=require('../reconciliation69/benchmark/atlas.cjs');
const {edge,neighbors}=require('../reconciliation69/measure.cjs');
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const norm=s=>s?.toLowerCase().trim().replace(/[\s_-]+/g,'-');
const rules=hash([fs.readFileSync(__filename,'utf8'),fs.readFileSync(require.resolve('../reconciliation69/measure.cjs'),'utf8')]);
const citation=({id,document,doc,page,line,region,box,raw})=>({id,document,doc,page,line,region,box,raw});
function match(input,text,choose){
  const {atlas,sections={},documents={}}=input;
  const holds=[],routes=[],areas=[],inferences=[],questions=[];
  const stop=(reason,data={})=>holds.push({reason,...data});
  if(atlas){
    if(input.plan||input.options)throw Error('Supply one geometry source');
    for(const reason of atlas.holds??[])stop('Atlas hold',{detail:reason});
    if(!atlas.plan)return {holds:[...holds,{reason:'No atlas plan'}],routes,areas,questions};
  }
  let measured;
  try{measured=atlas?adapt(atlas):structuredClone(input)}
  catch(e){return {holds:[...holds,{reason:'Atlas cannot be measured',detail:e.message}],routes,areas,questions}}
  const {plan,options={}}=measured;
  if(options.placement)stop('External placement cannot grant authority');
  if(atlas&&(plan.floors.length!==atlas.sheets.length||
      plan.floors.some(f=>atlas.sheets.filter(s=>s.id===f.id).length!==1)))
    stop('Atlas sheet mismatch');
  const geometry=hash(atlas??[plan,options,input.places??null]);
  const spans=new Map(text.spans.map(s=>[s.id,s]));
  const sources=Object.fromEntries(text.spans.map(s=>[s.doc,s.document]));
  for(const [doc,pin] of Object.entries(documents))
    if(sources[doc]!==pin)stop('Stale text source',{doc});
  for(const s of text.spans)if(sources[s.doc]!==s.document)stop('Inconsistent document',{doc:s.doc});
  for(const s of atlas?.sheets??[]){
    const doc=input.atlasDocuments?.[s.id]??s.source.doc;
    if(!/^[0-9a-f]{64}$/.test(s.source.sha256)||doc!==undefined&&sources[doc]!==s.source.sha256)
      stop('Disagreeing document versions',{floor:s.id});
  }
  for(const id of Object.keys(input.atlasDocuments??{}))if(!atlas?.sheets.some(s=>s.id===id))
    stop('Unmatched map document',{floor:id});
  if(input.geometryPin&&input.geometryPin!==geometry)stop('Stale map source');
  const floor=id=>plan.floors.find(f=>f.id===id);
  const valid=([id,y,x])=>Number.isInteger(y)&&Number.isInteger(x)&&floor(id)?.rows[y]?.[x]==='.';
  const places=(input.places??plan.floors.map(f=>({floor:f.id,key:f.id}))).map(p=>{
    const id=JSON.stringify([p.floor,norm(p.key)]);
    if(!floor(p.floor)||!p.key||(p.at&&!valid([p.floor,...p.at])))stop('Invalid measured place',{id});
    if(p.document&&p.document!==atlas?.sheets.find(s=>s.id===p.floor)?.source.sha256)
      stop('Unmatched location source',{id});
    const sheet=atlas?.sheets.find(s=>s.id===p.floor);
    return {...p,id,evidence:hash([geometry,p]),...(sheet?{source:sheet.source}:{})};
  });
  if(new Set(places.map(p=>p.id)).size!==places.length)stop('Duplicate measured identity');
  const cite=c=>c.refs.map(r=>citation(spans.get(r)));
  for(const c of text.candidates.filter(c=>c.kind==='area')){
    const citations=cite(c),level=sections[citations[0].raw];
    const possible=places.filter(p=>level===undefined||p.floor===level);
    const keyed=possible.filter(p=>norm(p.key)===norm(c.key));
    const named=possible.filter(p=>p.name&&norm(p.name)===norm(c.title));
    const matches=keyed.length?keyed:named;
    const row={candidate:c.id,key:c.key,title:c.title,citations,alternatives:matches.map(m=>m.id)};
    areas.push(row);
    if(matches.length!==1){stop('Unresolved heading',{candidate:c.id});continue}
    const [place]=matches;
    if(place.name&&norm(place.name)!==norm(c.title))stop('Conflicting place name',{candidate:c.id});
    if(place.derivedFrom?.length)stop('Dependent place evidence',{candidate:c.id});
    Object.assign(row,{place,by:keyed.length?'key':'name'});
  }
  for(const p of places)if(areas.filter(a=>a.place?.id===p.id).length!==1)
    stop('Map place lacks a unique heading',{id:p.id});
  const stairs=plan.stairs??[];
  const allowed=(a,b)=>a.at[0]!==b.at[0]&&a.feet>0&&a.feet===b.feet&&valid(a.at)&&valid(b.at)&&
    (a.direction==='both'&&b.direction==='both'||a.direction==='out'&&b.direction==='in');
  const links=text.candidates.filter(c=>c.kind==='connection');
  for(const c of links){
    const from=areas.find(a=>a.candidate===c.section)?.place;
    const possible=areas.filter(a=>a.place&&(norm(a.key)===norm(c.to)||norm(a.title)===norm(c.to)));
    const row={candidate:c.id,from,to:possible.length===1?possible[0].place:null,
      alternatives:possible.map(a=>a.place.id),citations:cite(c),requires:c.requires};
    routes.push(row);
    if(!from||!row.to||c.evidenceOnly||!Array.isArray(c.requires)){
      stop('Unresolved or unsupported route',{candidate:c.id});continue;
    }
    if(from.floor===row.to.floor){
      const a=[from.floor,...from.at??[]],b=[row.to.floor,...row.to.at??[]];
      const doors=(plan.doors??[]).filter(d=>edge(d.a,d.b)===edge(a,b));
      if(!neighbors(a).some(n=>equal(n,b))||plan.walls?.some(w=>edge(w.a,w.b)===edge(a,b))||
          doors.some(d=>d.oneWay&&!equal(d.a,a))||doors.length>1)
        stop('No compatible measured adjacency',{candidate:c.id});
      else row.support={kind:'adjacent',a,b,door:doors[0]?.id};
    }
  }
  const between=(a,b)=>routes.filter(r=>r.from?.floor===a.at[0]&&r.to?.floor===b.at[0]&&Array.isArray(r.requires));
  // Resolve only the label of an existing measured end. Never draw or move an exit.
  const pending=[];
  for(const b of stairs.filter(s=>s.id===null)){
    const physical=stairs.filter(a=>a.id&&stairs.filter(s=>s.id===a.id).length===1&&
      (allowed(a,b)||allowed(b,a)));
    // A matched stair already consumes the unique directional claim.
    const known=stairs.filter(s=>s.id&&stairs.filter(t=>t.id===s.id).length===2);
    const occupied=(a,b)=>known.some(s=>s.at[0]===a.at[0]&&known.some(t=>t.id===s.id&&
      t.at[0]===b.at[0]&&allowed(s,t)));
    const choices=physical.filter(a=>!occupied(a,b)&&!occupied(b,a)&&
      (!allowed(a,b)||between(a,b).length===1)&&(!allowed(b,a)||between(b,a).length===1));
    const claims=choices.flatMap(a=>[...between(a,b),...between(b,a)]);
    const citations=claims.flatMap(r=>r.citations);
    const independent=!b.derivedFrom?.length&&choices.every(a=>!a.derivedFrom?.length)&&
      new Set(citations.map(c=>c.id)).size===citations.length;
    const id='landing-'+hash([b.at,stairs.indexOf(b)]);
    const row={id,at:b.at,physical:physical.map(a=>a.id),alternatives:choices.map(a=>a.id),
      candidates:claims.map(c=>c.candidate),citations,independent};
    inferences.push(row);
    if(independent&&choices.length===1)row.choice=choices[0].id;
    else if(independent&&choices.length>1){
      questions.push({id,floor:b.at[0],cause:id,candidates:choices.map(a=>({id:a.id,at:a.at})),
        citations:citations.map(({document,...local})=>local),checks:['measured-endpoint','text-direction','gate','bridge'],
        dependencies:{rules,interpreter:text.rules,geometry:hash([b,physical,physical.map(a=>options.access?.[a.id]??null),
          plan.floors.filter(f=>[b,...physical].some(a=>a.at[0]===f.id))]),text:hash(claims.map(({candidate,requires,from,to})=>[candidate,requires,from.id,to.id]))}});
    }else stop(independent?'No independent route':'Copied or circular support',{id});
    pending.push({row,b});
  }
  const answers=choose(questions);
  for(const {row,b} of pending){
    row.choice??=answers.find(a=>a.id===row.id)?.choice;
    if(!row.choice)stop('Unresolved landing',{id:row.id});
    else b.id=row.choice;
  }
  for(const a of stairs){
    if(a.derivedFrom?.length)stop('Dependent stair evidence',{at:a.at});
    if(a.id===null||a.direction==='in')continue;
    const pair=stairs.filter(b=>a!==b&&b.id===a.id&&allowed(a,b));
    if(pair.length!==1){stop('Missing or incompatible stair',{at:a.at});continue}
    const [b]=pair,claims=between(a,b);
    if(claims.length!==1){stop('Unwitnessed stair direction',{at:a.at});continue}
    const [r]=claims;
    if(r.support){stop('Multiple measured crossings',{candidate:r.candidate});continue}
    const reverse=a.direction==='both'&&stairs.indexOf(a)>stairs.indexOf(b);
    const gate=options.access?.[a.id]?.[reverse?'reverseRequires':'requires'];
    if(!equal(gate??[],r.requires))stop('Gate lacks matching measured authority',{candidate:r.candidate});
    r.support={kind:'stair',id:a.id,a:a.at,b:b.at,evidence:hash([geometry,a,b])};
  }
  for(const r of routes)if(!r.support)stop('No measured crossing',{candidate:r.candidate});
  for(const id of Object.keys(options.access??{}))if(!stairs.some(s=>s.id===id))
    stop('Unmatched access condition',{id});
  if(places.length!==plan.floors.length||areas.some(a=>a.key!==a.place?.floor))
    stop('Reader requires one area per matching floor');
  return {plan,options,geometry,sources,places,areas,routes,inferences,holds,questions};
}
module.exports={match,hash};
