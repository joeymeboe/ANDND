'use strict';
// Desktop survey. Inputs and findings are private; visible() is the only
// observer-filtered result. None of these records conveys game authority.
const trace=require('./trace/index.cjs'),contacts=require('./contacts/index.cjs'),
 sections=require('./sections/index.cjs'),sight=require('./sight/index.cjs');
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const issue=(code,cause)=>({code,owner:'chat3',severity:'hold',subject:'survey',cause,suggestedChange:'Review the registered source',evidenceRef:null});
function survey(plan,register,overrides={}){
 try{
  if(!plan||plan.version!==1||typeof plan.room!=='string'||typeof plan.sourceRevision!=='string'||
     !register||register.version!==1||!register.rooms||!register.rooms[plan.room]||
     !Array.isArray(plan.profiles??[]))throw Error('Invalid survey input');
  const frozen=register.rooms[plan.room],candidate=overrides.registered;
  let room=structuredClone(frozen),outline=null,traceFindings=[];
  if(candidate!==undefined){
   if(overrides.approved!==true||overrides.room!==plan.room||overrides.sourceRevision!==plan.sourceRevision||
      !candidate||candidate.id!==plan.room)throw Error('Unapproved room override');
   const a=structuredClone(candidate),b=structuredClone(frozen);
   // These source-reviewed fields may change. Every movement endpoint,
   // sample, neighbor, contact and other room property must remain identical.
   delete a.outline;delete b.outline;delete a.hold;delete b.hold;
   if(!a.registration||!b.registration)throw Error('Missing registration');
   delete a.registration.bounds;delete b.registration.bounds;
   if(!eq(a,b))throw Error('Override changes registered authority');
   const tr=trace.trace({...plan.raster,revision:plan.sourceRevision},candidate,
    {outline:candidate.outline,room:plan.room,approved:true,sourceRevision:plan.sourceRevision});
   if(!tr.value?.outline)throw Error('Invalid reviewed outline');
   room=structuredClone(candidate);outline=tr.value.outline;traceFindings=tr.findings;
  }else if(frozen.outline&&frozen.hold==null){
   outline=structuredClone(frozen.outline);
  }else if(plan.raster){
   const tr=trace.trace({...plan.raster,revision:plan.sourceRevision},frozen);
   traceFindings=tr.findings;
   // Candidate raster results never become approved room geometry.
  }
  const all=contacts.join(register);
  if(all.version!==1||!all.value)throw Error('Contact register refused');
  const local=all.value.filter(c=>c.origin===plan.room);
  const built=sections.build(room,plan.profiles??[],local);
  if(built.version!==1||!built.value)throw Error('Section input refused');
  const prepared=sight.prepare(room);
  if(prepared.version!==1||!prepared.value)throw Error('Sight input refused');
  const relevant=new Set(local.map(c=>c.token));
  return {version:1,value:{room:plan.room,outline,contacts:local,sections:built.value.sections,
   visibility:prepared.value,authority:'survey-only'},findings:[
   ...traceFindings,...all.findings.filter(f=>relevant.has(f.subject)),...built.findings,...prepared.findings]};
 }catch(e){return {version:1,value:null,findings:[issue('invalid-survey',e.message)]}}
}
function visible(result,observation){
 if(!result||result.version!==1||!result.value||!result.value.visibility)
  return {version:1,value:null,findings:[issue('invalid-survey','Survey is unavailable')]};
 return sight.visible({version:1,value:result.value.visibility,findings:[]},observation);
}
module.exports=Object.freeze({survey,visible});
