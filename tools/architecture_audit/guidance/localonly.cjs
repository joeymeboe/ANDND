// Test only extracted dispatch functions, never module initialization.
const assert=require('node:assert/strict'),vm=require('node:vm');
const sources=JSON.parse(require('node:fs').readFileSync(0,'utf8')),results=[];
function extract(code,a,b){const i=code.indexOf(a),j=code.indexOf(b,i);assert(i>=0&&j>i);return code.slice(i,j)}
async function trial(after,op,flags={}){
 const play='synthetic',hits=[];
 const x={boot:Promise.resolve(),broken:false,faults:new Set(),remoteSessions:new Set(),legacy:new Set(),queue:new Set(),playing:0,hosted:0,manifest:flags.manifest?{}:null,ready:!!flags.ready,local:()=>!!flags.saved,reserved:()=>!!flags.reserved,conflict:()=>!!flags.conflict,dm:()=>false,prepare:async()=>{hits.push('import');x.local=()=>true},mark(){},activity(){},notify(){},kick(){},call:async()=>{hits.push('local');return 'local'},host:async()=>{hits.push('host');return 'host'},linked:()=>true,dialog:null,job:null,fail:()=>{throw Error('refused')},L:{token(){hits.push('folder');throw Error('stop at folder')}},key:null,campaignPair:null};
 if(flags.legacy)x.legacy.add(play);if(flags.remote)x.remoteSessions.add(play);if(flags.fault)x.faults.add(play);
 const house=sources['game/house-offline.js'][after],zero=sources['game/zero-link44.js'][after],folder=sources['game/dm-link-ui.js'][after];
 const script=flags.folder?extract(folder,'async function play(','function show('):flags.zero?extract(zero,'async function play(','async function host('):extract(house,'async function route(','async function resolve(');
 if(flags.zero)x.local=null;
 const fn=vm.runInNewContext('('+script+')',x);
 try{await fn({op,play},{},x.host)}catch(e){if(!['refused','stop at folder','LOCAL_SAVE','IMPORT_INTERRUPTED','FORK'].includes(e.message))throw e}
 return hits.join(',');
}
(async()=>{
 async function check(op,f,before,after){
  const pair=await Promise.all([trial(0,op,f),trial(1,op,f)]);
  assert.deepEqual(pair,[before,after]);results.push({op,flags:f,before,after});
 }
 for(const op of ['new','choose','rules','resume']){
  await check(op,{},'host','');await check(op,{zero:true},'host','');
  await check(op,{folder:true},'folder',op==='resume'?'folder':'');
 }
 await check('rules-capability',{folder:true},'folder','folder');
 await check('resume',{legacy:true,manifest:true},'host','host');
 await check('resume',{manifest:true},'import,local','import,local');
 await check('choose',{legacy:true,remote:true},'host','');
 await check('new',{ready:true},'local','local');
 for(const op of ['resume','choose','walk'])await check(op,{ready:true,saved:true},'local','local');
 for(const key of ['reserved','fault'])await check('resume',{legacy:true,[key]:true},'','');
 await check('choose',{saved:true,conflict:true},'','');
 await check('walk',{},'','');
 process.stdout.write(JSON.stringify(results));
})().catch(e=>{console.error(e);process.exitCode=1});
