'use strict';
// Only project() is a reader. All other outputs, including inferred widths
// and visibility tables, are private authoring data.
const {project}=require('./project.cjs');
const {prepare,proposal}=require('./sight.cjs');
const {join}=require('../../survey/contacts/index.cjs');
const {reference,unitsPerSquare:step}=require('../../../room-build/placement/coordinates.cjs');
const {contact}=require('../../../room-build/authoring/register.cjs');
const {isDeepStrictEqual:equal}=require('node:util');
const check=x=>{if(!x)throw Error('Unverified map source')};
const near=(a,b)=>Math.abs(a-b)<1e-6;
const pos=(a,b)=>a.map((n,i)=>n-b[i]);
const same=(a,b)=>a.length===b.length&&a.every((n,i)=>near(n,b[i]));
const stats=()=>({rooms:1,invalid:0,masks:0,outlinesProposed:0,contacts:0,paired:0,transfers:0,
  stairs:0,widthsMatched:0,widthsProposed:0,widthsConflicting:0,widthsUnknown:0,
  positions:0,full:0,partial:0,single:0,withheld:0});

function source(input,register){
  check(register.version===1&&input.id&&Object.hasOwn(register.rooms,input.id));
  const frozen=register.rooms[input.id],room=input.entry?.room??frozen;
  check(room.id===input.id&&room.status==='measured');
  if(room!==frozen){
    // Reuse the first engine's immutable sample, endpoint and action check.
    check(require('../../index.cjs').sameAuthority(frozen,room,register));
    for(const [i,c] of room.contacts.entries()){
      const prev=frozen.contacts[i],a=prev.measure.aperture,b=c.measure.aperture;
      check(c.measure.kind===prev.measure.kind&&equal(c.measure.normal,prev.measure.normal));
      if(a)check(b&&near(a.span,b.span)&&same(pos(a.center,prev.point),pos(b.center,c.point)));
    }
  }
  const {floor,bounds}=room.registration,coord=reference(register.floors[floor],bounds);
  for(const s of room.samples){
    check(equal(coord.center(s.at).slice(0,2),s.point)&&(!s.pixel||same(coord.toPlan([...s.point,0]),s.pixel)));
    for(const at of s.neighbors){
      const t=room.samples.find(p=>equal(p.at,at));
      check(!s.solid&&t&&!t.solid&&t.neighbors.some(p=>equal(p,s.at))&&
        Math.abs(t.point[0]-s.point[0])+Math.abs(t.point[1]-s.point[1])===step);
    }
  }
  return {room,coord};
}

// Retain the baseline for an invalid supplement. The owning row still fails
// on analysis, but the rejected edit cannot contaminate a neighbor.
function reconcile(inputs,register){
  const rooms={...register.rooms},seen=new Set();
  for(const input of inputs){
    check(!seen.has(input.id));seen.add(input.id);
    try{rooms[input.id]=source(input,register).room}catch{}
  }
  return {...register,rooms};
}

function onBoundary(room,edge){
  if(!room.outline||room.hold)return true; // surveyed landing, pending perimeter
  return room.outline.loops.some(loop=>loop.some((a,i)=>{
    const b=loop[(i+1)%loop.length];
    return edge.every(p=>p.every((x,k)=>x>=Math.min(a[k],b[k])&&x<=Math.max(a[k],b[k])));
  }));
}
function consistent(c,back,room){
  if(!c.at||!back.at||c.mode!==back.mode||c.measure.kind!==back.measure.kind)return false;
  const xy=at=>[c.point[0]+step*(c.at[2]-at[2]),c.point[1]+step*(at[1]-c.at[1])];
  const expected=contact({at:c.at,landing:back.at,status:'measured'},{xy});
  return expected.kind===c.measure.kind&&equal(expected.edge,c.measure.edge)&&
    equal(expected.normal,c.measure.normal)&&(!expected.edge||onBoundary(room,expected.edge));
}

// Align continuous centers in the two room-local frames via the registered
// landing displacement. Opposite edge orientations must NOT reverse an
// already calibrated shift in east/south coordinates.
function mirror(c,back){
  const a=back.measure.aperture;
  const center=c.point.map((n,i)=>n-step*c.measure.normal[i]+a.center[i]-back.point[i]);
  return {center,span:a.span,authority:'illustrative'};
}
function pairs(register){
  const joined=join(register);
  check(joined.value);
  const bad=new Set(joined.findings.filter(f=>!['unmeasured-width','separate-approach'].includes(f.code))
    .map(f=>f.subject));
  const rows=new Map(),byMode=new Map(),contacts=new Map();
  for(const room of Object.values(register.rooms))for(const c of room.contacts)contacts.set(c.token,c);
  for(const c of contacts.values()){
    const back=contacts.get(c.reverse);
    if(!back||bad.has(c.token)||bad.has(c.reverse)||!consistent(c,back,register.rooms[c.origin])||
       !consistent(back,c,register.rooms[back.origin]))continue;
    const row={back,kind:c.measure.kind};
    if(row.kind==='cardinal'){
      const a=c.measure.aperture,b=back.measure.aperture;
      if(a&&b){
        row.match=near(a.span,b.span)&&same(a.center,mirror(c,back).center);
        if(row.match&&c.token<c.reverse){
          if(!byMode.has(c.mode))byMode.set(c.mode,[]);
          byMode.get(c.mode).push(a.span);
        }
      }
    }
    rows.set(c.token,row);
  }
  for(const list of byMode.values())list.sort((a,b)=>a-b);
  return {rows,byMode};
}

function analyzeRow(input,register,matched){
  const report=stats(),corrections=[],findings=[];
  const hold=(code,subject)=>findings.push({code,subject,severity:'hold',impact:'consequential'});
  const {room,coord}=source(input,register);
  const visibility=prepare(room);
  if(visibility){
    report.masks=1;
    for(const s of visibility.positions){
      if(s.seen.length===visibility.positions.length)report.full++;
      else if(s.seen.length>1)report.partial++;
      else report.single++;
    }
  }else{
    const candidate=proposal(room,coord);
    corrections.push({type:'outline',target:room.id,basis:'calibrated-cells',impact:'consequential',candidate});
    report.outlinesProposed++;
    hold('independent-outline',room.id);
  }
  report.positions=room.samples.filter(s=>!s.solid).length;
  report.withheld=report.positions-(visibility?.positions.length??0);
  for(const c of room.contacts){
    report.contacts++;
    const pair=matched.rows.get(c.token);
    if(!pair){
      hold(c.measure.kind==='named'?'unmeasured-landing':'reverse-or-edge',c.token);
      continue;
    }
    report.paired++;
    if(pair.kind!=='cardinal'){
      report.transfers++;
      if(c.mode==='stairs')report.stairs++;
      continue; // valid reciprocal landings, never a cut or a sight line
    }
    if(pair.match===true){report.widthsMatched++;continue}
    if(pair.match===false){
      report.widthsConflicting++;hold('conflicting-aperture',c.token);continue;
    }
    const {back}=pair;
    const measured=c.measure.aperture?c:back.measure.aperture?back:null;
    const target=measured===c?back:c;
    const spans=matched.byMode.get(c.mode);
    const candidate=measured?mirror(target,measured):spans?.length?{
      center:target.point.map((v,i)=>v-target.measure.normal[i]*step/2),
      span:spans[Math.floor(spans.length/2)],authority:'illustrative'
    }:null;
    if(candidate){
      report.widthsProposed++;
      corrections.push({type:'aperture',target:target.token,impact:'cosmetic',candidate,
        basis:measured?'opposite-edge':'paired-mode-median'});
    }else report.widthsUnknown++;
    // No inferred value can clear a route, fit or visibility decision.
    hold('unverified-aperture',target.token);
  }
  return {version:2,report,corrections,visibility,findings};
}

function refused(){
  return {version:2,report:{...stats(),invalid:1},corrections:[],visibility:null,
    findings:[{code:'source-mismatch',subject:'room',severity:'hold',impact:'consequential'}]};
}
function analyze(input,register){
  try{
    const prepared=reconcile([input],register);
    return analyzeRow(input,prepared,pairs(prepared));
  }catch{return refused()}
}
function batch(inputs,register){
  const prepared=reconcile(inputs,register),matched=pairs(prepared);
  const rows=inputs.map(input=>{
    try{return analyzeRow(input,prepared,matched)}catch{return refused()}
  });
  const report={...stats(),rooms:0};
  for(const row of rows)for(const k of Object.keys(report))report[k]+=row.report[k];
  // A single unmeasured endpoint is encountered from both directions.
  // Offer it once, even when two room authors depend on the correction.
  const unique=new Map(),unresolved=new Map();
  for(const row of rows){
    for(const c of row.corrections)unique.set(JSON.stringify([c.type,c.target]),c);
    for(const f of row.findings){
      if(!unresolved.has(f.code))unresolved.set(f.code,new Set());
      unresolved.get(f.code).add(f.subject);
    }
  }
  const groups=Array.from(unresolved,([code,subjects])=>({code,subjects:[...subjects].sort()}));
  return {version:2,report,rows,corrections:[...unique.values()],groups};
}
module.exports=Object.freeze({analyze,reconcile,batch,project});
