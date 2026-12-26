'use strict';
// Fast paired-sheet check by default. --webgl includes two real Gear picker
// toggles and matched front/rear attachment probes. --family N narrows probes.
// --capture publishes a fresh private run. --json prints a compact receipt.
const {parseArgs}=require('node:util'),A=require('node:assert/strict');
const {snapshot,prior}=require('../tools/automation_checks/gear-impact.cjs');
const {prepare,webgl:render}=require('../tools/automation_checks/gear-webgl.cjs');
const {publish}=require('../tools/automation_checks/gear-proof.cjs');
async function main(){
 const {values:{webgl,capture,family,json},tokens}=parseArgs({tokens:true,options:{
   webgl:{type:'boolean'},capture:{type:'boolean'},family:{type:'string'},json:{type:'boolean'}
 }});
 A(new Set(tokens.map(t=>t.name)).size===tokens.length,'Pass each option once');
 if(family!==undefined&&(!webgl||!/^[a-z][a-z0-9-]*$/.test(family)))throw Error('Use --webgl --family NAME');
 const catalog=json||webgl||capture?snapshot():null;
 const fixtures=require('../tools/automation_checks/gear.cjs').paired();
 const pairs=fixtures.map(({main,off,board,room})=>({main,off,board,room}));
 const summary='PASS paired roles, Hide main and actor order in '+pairs.length+' board and room cases';
 if(!json)console.log(summary);
 if(!json&&!webgl&&!capture)return;

 const mode=webgl?family?'family':'full':'pairs';
 const report={pairs,mode,family:family??null,registry:catalog.registry};
 const receipt={ok:true,mode,pairs:pairs.length,controls:0,comparisons:0,review:[],visualReviewRequired:!!webgl,
   run:null,image:null,registry:catalog.registry,stale:[]};
 let image,prepared;
 if(webgl||json){
   try{prepared=prepare()}catch(e){
     if(webgl)throw e;
     receipt.stale.push('render-inputs-unverified');
     receipt.error=e.message.split('\n')[0];
   }
   if(prepared)A.equal(prepared.identity.registry,catalog.registry,'Registry changed while preparing gear checks');
   if(json){
     receipt.prior=prior(catalog,prepared?.identity);
     if(!webgl){
       const {state,review,stale}=receipt.prior;
       receipt.stale=[...new Set([...receipt.stale,...stale])];
       receipt.visualReviewRequired=state!=='current'||!!review.length;
     }
   }
 }
 if(webgl){
   const result=await render(fixtures,family,prepared);
   A.deepEqual(prepare().identity,prepared.identity,'Render inputs changed during gear check');
   Object.assign(report,result.report);image=result.image;
   const {rows,review}=report.visibility;
   receipt.controls=report.controls.length;
   receipt.comparisons=rows.reduce((n,r)=>n+r.parts.length*2,0);
   receipt.review=review;
   if(!json)console.log('PASS '+receipt.controls+' actual Hide controls, '+receipt.comparisons+
     ' named-range comparisons. Visual approval required. Review flags',JSON.stringify(review));
 }
 if(capture){
   Object.assign(receipt,publish({catalog,report,image}));
   if(!json)console.log('Saved '+receipt.run+(receipt.image?' · inspect '+receipt.image:''));
 }
 if(json)console.log(JSON.stringify(receipt));
}
main().catch(e=>{
 if(process.argv.includes('--json'))console.log(JSON.stringify({ok:false,error:e.message.split('\n')[0]}));
 else console.error(e.message);
 process.exitCode=1;
});
