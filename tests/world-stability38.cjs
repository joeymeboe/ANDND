// Verify the exact isolated public candidate under the original control and
// lifecycle tests. No root build, player profile, or external communication.
'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spawnSync}=require('node:child_process'),{createHash}=require('node:crypto');
const sha=body=>createHash('sha256').update(body).digest('hex');
const out=path.join(__dirname,'../evidence/production/29');
const digest='cd063c4b3cd0e0212b3437053189dad9c88cd59aa1641c475163ef95c9afc224';
a(process.argv.includes('--blocks'));
const {proposal}=require('./world-workload38.cjs');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'world-steady-'));
try{
 const body=proposal(dir),file=path.join(dir,'ANDND-Play.html');a.equal(sha(body),digest);
 fs.writeFileSync(file,body,{flag:'wx',mode:0o600});
 console.log('Isolated page',digest);
 const env={...process.env,SQUARE_HTML:file};delete env.BELL_SHOTS;
 const retention=path.join(out,'returns38.json');
 const tests=[
   ['grid',path.join(__dirname,'square-steady-ui.cjs')],
   ['inside',path.join(__dirname,'interior-controls.cjs')],
   ['returns',path.join(out,'retention31.cjs'),file,path.join(dir,'trace.json')]
 ];
 for(const [id,script,...args] of tests){
   if(!process.argv.includes('--'+id))continue;
   const receipt=path.join(out,id+'-blocks38.log');
   if(fs.existsSync(receipt)){
     const log=fs.readFileSync(receipt,'utf8');
     a(log.startsWith(digest+' '+sha(fs.readFileSync(script))+'\n'));
     if(id==='returns')a.equal(JSON.parse(fs.readFileSync(retention,'utf8')).digest,digest);
     console.log('Cached',id);continue;
   }
   const r=spawnSync(process.execPath,[script,...args],{cwd:dir,env,encoding:'utf8',timeout:150000});
   if(r.status!==0){
     console.error(id,r.status,r.stdout.slice(-600),r.stderr.slice(0,520));throw Error('Failed '+id);
   }
   a.equal(sha(fs.readFileSync(file)),digest);
   if(id==='returns'){
     const trace=fs.readFileSync(args[1],'utf8');a.equal(JSON.parse(trace).digest,digest);
     fs.writeFileSync(retention,trace,{flag:'wx'});
   }
   fs.writeFileSync(receipt,digest+' '+sha(fs.readFileSync(script))+'\n'+r.stdout,{flag:'wx'});
   console.log('PASS',id);
 }
}finally{fs.rmSync(dir,{recursive:true,force:true})}
