'use strict';
// Opt in with an independently retained digest of the 16 source scripts
// or verify them against the separately pinned 0.39 Android package.
const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const sha=data=>require('node:crypto').createHash('sha256').update(JSON.stringify(data)).digest('hex');
const names=['spell-data','spell-practice','dm-rules','player-content','characters','tactics-map','tactics',
  'square-map','square','area','area-dm','dm-narrator','area-play','dm-tactics','area-store','dm-link'];
async function main(){
  const mode=process.argv[2];
  const candidate=mode==='--candidate';
  a(candidate?process.argv.length===4:mode==='--signed'&&process.argv.length===3);
  const local=names.map(name=>fs.readFileSync(path.join(__dirname,'../game',name+'.js'),'utf8'));
  const digest=sha(local);
  if(candidate)a.equal(digest,process.argv[3]);
  else{
    const html=require('./pinned-android-html.cjs')('0.39');
    const parts=html.slice(html.indexOf('// D&D 5e (2014) spell choices')).split('\n;\n');
    a(local.every(source=>parts.includes(source)));
  }
  const {sections,signed,compare}=require('./production-intro37.cjs');
  const previous=sections('0.38');
  a.deepEqual(names.filter((name,i)=>local[i]!==previous[i]),['area-play','area-store']);
  if(!candidate)a.equal(sha(sections('0.39')),digest);
  const current=candidate?require('../campaign/game-runtime.cjs'):signed('0.39');
  const paths=await compare(current,signed('0.38'));
  const {tag}=require('./production-source/route-matrix.cjs');
  a.deepEqual(paths.map(tag),[
    'de46b4e1624e4672d36e976af52e173a06c25049d9c20938bf8255944e0b2833',
    '5ef37e1a7c064d96d85e81471884b7be417eacf7f0dc7a6f7b95bcd6345c69d9']);
  a.deepEqual(paths.map(p=>p.traces.map(t=>t.rows.length-1)),[[54,9],[57,9]]);
  console.log('PASS',candidate?'0.39 source candidate':'signed 0.39','against signed 0.38. Only area-play and area-store changed across 16 sections.');
  console.log('PASS four trajectories, 129 observations after entry, 24 cold reopens and 24 portable restores per runtime. Both original comparisons matched.');
  console.log('PASS reviewed script digest',digest);
}
main().catch(error=>{
  const lines=String(error.stack).match(/(?:production-room39-runtime|production-intro37|pinned-android-html)\.cjs:\d+/g)||[];
  console.error('HOLD protected runtime comparison',error.name,lines.slice(0,5).join(' '));
  process.exitCode=1;
});
