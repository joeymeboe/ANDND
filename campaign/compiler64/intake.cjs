'use strict';
const {parse}=require('../mapmaking/autonomous63/brief.cjs');
const unified=require('../mapmaking/v2/unified/index.cjs');
const {problem}=require('./validate.cjs');
const {sha}=require('./verify.cjs');
const slug=s=>s.toLowerCase().replace(/[^a-z0-9_-]/g,'-').replace(/^(?![a-z])/,'r-');
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function survey(text){
  const plan=JSON.parse(text),built=unified.compile(plan);
  if(!built.ok)problem('survey',built.report.errors.join(', '));
  for(const key of ['inventory','actions','occupants','sealed'])if(plan[key]?.length)
    problem('survey.'+key,'provide geometry only and bind gameplay separately');
  const {geo}=built;
  const address=new Map(),areas=new Map(),links=[];
  // Recover source-sheet coordinates after V2 validates registration and motion.
  for(const [key,place] of Object.entries(geo.places)){
    const f=plan.floors.find(f=>f.id===place.floor);
    const id=slug(key.startsWith('floor:')?f.id:key);
    if(areas.has(id))problem('survey.'+key,'ambiguous room slug '+id);
    const h=f.rows.length,w=f.rows[0].length;
    const grid=f.rows.map(r=>Array(r.length).fill('#'));
    for(const {at} of place.cells){
      const [,i,j]=at;
      const [x,y]=[[w-1-j,i],[i,j],[j,h-1-i],[w-1-i,h-1-j]][(f.rotation||0)/90];
      grid[y][x]='.';
      address.set(String(at),{id,xy:[x,y]});
    }
    areas.set(id,{id,grid:grid.map(r=>r.join('')),spawn:address.get(String(place.cells[0].at)).xy});
  }
  const normal=new Set();
  for(const edge of geo.edges){
    const a=address.get(String(edge.at)),b=address.get(String(edge.landing));
    if(a.id===b.id&&!edge.gate){normal.add([a.id,a.xy,b.xy].join());continue}
    links.push({id:'pass-'+(links.length+1),from:a.id,at:a.xy,to:b.id,arrival:b.xy,gate:edge.gate||null});
  }
  for(const {id,xy:[x,y]} of address.values())for(const [u,v] of [[x+1,y],[x,y+1]]){
    if(areas.get(id).grid[v]?.[u]==='.'&&!normal.has([id,x,y,u,v].join()))
      problem('survey.'+id,'split regions across internal wall or door at '+x+','+y);
  }
  const entry=address.get(String(geo.entry));
  areas.get(entry.id).spawn=entry.xy;
  return {start:entry.id,areas:[...areas.values()],links};
}
function matchSurvey(p,text){
  const map=survey(text);
  if(p.start!==map.start||p.areas.length!==map.areas.length)problem('survey','mismatched entry or area count');
  for(const a of map.areas){
    const got=p.areas.find(r=>r.id===a.id);
    if(!got||!eq(got.grid,a.grid)||a.id===map.start&&!eq(got.spawn,a.spawn))problem('survey.'+a.id,'grid or entry mismatch');
  }
  const left=p.links.slice();
  for(const link of map.links){
    const i=left.findIndex(l=>['from','to','at','arrival'].every(k=>eq(l[k],link[k])));
    if(i<0)problem('survey.'+link.id,'missing crossing '+link.from+' '+link.at+' to '+link.to+' '+link.arrival);
    left.splice(i,1);
  }
  if(left.length)problem(left[0].source,'extra crossing');
}
// A private triage sheet. Recognized nouns and prose are evidence, never player text or permissions.
function intake(text,plan){
  const lines=text.split(/\r?\n/).map(text=>({text}));
  const brief=parse([{doc:'source',page:1,lines}]);
  const claims=new Map();
  for(const o of brief.obligations){
    if(!claims.has(o.source))claims.set(o.source,[]);
    claims.get(o.source).push({type:o.type,status:o.status,clause:o.clause,reason:o.reason});
  }
  const holds=[],records=[],keys=[];
  const first=new Map();
  let key=null,headingIndent=0,list=null;
  for(const e of brief.evidence){
    const line=e.text.trim();
    if(!line)continue;
    const path='raw:'+e.line;
    const match=line.match(/^(?:#{1,6}\s*)?(?:room\s+([\w-]+)(?:\s*[:.)-]|$)|([a-z]?\d+[a-z]?)[.):])\s*(.*)$/i);
    let candidate,review;
    if(match){
      candidate=slug(match[1]||match[2]);
      const indent=e.text.length-e.text.trimStart().length;
      const explicit=!!match[1]||line.startsWith('#');
      const n=Number(match[2]);
      const nested=!explicit&&key&&(indent>headingIndent||
        lines[e.line-2]?.text.trimEnd().endsWith(':')||
        (list&&list.line===e.line-1&&list.indent===indent&&n===list.n+1));
      if(first.has(candidate))review='duplicate heading '+candidate+' first seen at '+first.get(candidate);
      else if(nested)review='possible nested enumeration';
      if(review){
        list=explicit?null:{line:e.line,indent,n};
      }else{
        key=candidate;headingIndent=indent;list=null;
        first.set(key,path);
        keys.push({key,path,heading:match[3]});
      }
    }
    const evidence=claims.get(e.id)||[];
    const reason=review||(!key?'unscoped source':evidence.some(o=>o.status==='held')?'unsupported prose':'confirm scope, placement and gameplay');
    records.push({path,key,line,evidence,...(review?{candidate,review}:{})});
    holds.push({path,reason});
  }
  let map;
  if(plan!==undefined){
    try{map=survey(plan)}catch(e){holds.push(...(e.holds||[{path:'survey',reason:e.message}]))}
  }else holds.push({path:'survey',reason:'supply surveyed map or inline rows'});
  const draft=['Adventure <id> | <title>','Start '+(map?.start||'<room>')];
  for(const a of map?.areas||keys.map(k=>({id:k.key,grid:['<rows>'],spawn:'<x,y>'}))){
    const origin=keys.find(k=>k.key===a.id);
    draft.push('Room '+a.id+' '+a.spawn+' | <name> | <player description>'+(origin?' @'+origin.path.slice(4):''),...a.grid);
    for(const l of map?.links||[])if(l.from===a.id)draft.push('Door '+l.id+' '+l.at+' '+l.to+' '+l.arrival+' | <destination>');
  }
  holds.push({path:'objective',reason:'bind a stated goal and prerequisites'});
  return {sha256:sha(text),surveySha256:plan===undefined?undefined:sha(plan),keys,records,map,holds,
    counts:{sourceLines:records.length,keys:keys.length,claims:brief.obligations.length,
      recognized:brief.obligations.filter(o=>o.status==='supported').length,linesNeedingReview:records.length,
      areas:map?.areas.length||0,crossings:map?.links.length||0},draft:draft.join('\n')};
}
module.exports={intake,matchSurvey};
