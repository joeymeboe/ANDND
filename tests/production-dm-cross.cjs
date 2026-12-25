'use strict';
// Create checkpoints with the pinned signed reader. Check every command after
// each restore in a fresh process. All actors and data are synthetic.
const {execFileSync}=require('node:child_process'),path=require('node:path'),os=require('node:os');
const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const sha=x=>crypto.createHash('sha256').update(x).digest('hex');
const {pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..');
function adapter(){
 return function step(slot,cmd,env){
  const {AreaPlay:P,AreaStore:S,Square:Q}=env;
  const {play,area,board}=slot;
  if(cmd.verb){
    const request=P.request(area,play,cmd);
    return {...slot,play:P.step(area,play,request)};
  }
  if(cmd.kind==='return')return slot;
  const map=area.encounter.map;
  if(cmd.kind==='open')return {...slot,board:board||Q.create(map,play.seed,'wizard')};
  return S.advanceBoard(slot,Q.step(map,board,{...cmd,revision:board.revision}));
}
}
async function restore(){
  const step=adapter();
  const {raw,expected,actions,label}=JSON.parse(fs.readFileSync(0,'utf8'));
  const env=require('../campaign/game-runtime.cjs'),{Area:A,AreaStore:V}=env;
  const {floodgate,memory}=require('../campaign/autoplay-linked.cjs');
  const area=floodgate(),disk=memory(),store=V.open(disk);
  let slot=await V.restore(raw,undefined,[area]);
  const same=i=>assert.equal(A.hash(A.canonical(slot)),expected[i],'Divergent checkpoint '+label+' at '+i);
  same(0);
  const damaged=JSON.parse(raw);
  damaged.data=(damaged.data[0]==='Z'?'A':'Z')+damaged.data.slice(1);
  await assert.rejects(V.restore(JSON.stringify(damaged),undefined,[area]));
  await assert.rejects(V.restore(raw,undefined,[]));
  const other=V.fresh(area);
  store.commit(V.add(store.data,other));
  store.commit(V.add(store.data,slot));
  const open=V.open(disk);
  assert.deepEqual(open.current,slot);
  assert.deepEqual(open.data.slots[0],other);
  slot=open.current;
  for(let i=0;i<actions.length;i++){
    slot=step(slot,actions[i],env);
    same(i+1);
  }
  assert.equal(slot.play.ending,'spillway');
  assert.equal(slot.play.history.filter(h=>h.action.verb==='victory').length,1);
  assert.equal(slot.board.itemOwner,'ally');
  V.inspect(slot,true);
  console.log('PASS',label,'recovered,',actions.length,'subsequent receipts matched. Damaged or unavailable content rejected.');
}
async function baseline(){
  const {journey,floodgate}=require('../campaign/autoplay-linked.cjs');
  const {chromium}=require('playwright');
  const file=path.join(root,'ANDND-0.24.apk');
  const [apk,html]=require('./production-dm-releases.cjs')['0.24'];
  assert.equal(sha(fs.readFileSync(file)),apk);
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-checkpoint-'));
  const pageFile=path.join(dir,'index.html'),url=pathToFileURL(pageFile).href;
  let browser;
  try{
    const fd=fs.openSync(pageFile,'wx',0o600);
    try{execFileSync('/usr/bin/unzip',['-p',file,'assets/ANDND-Play.html'],{stdio:['ignore',fd,'ignore']})}
    finally{fs.closeSync(fd)}
    assert.equal(sha(fs.readFileSync(pageFile)),html);
    const area=floodgate(),actions=journey(7,{area,retreat:true,companion:true,ending:'spillway',detour:true}).actions;
    const errors=[];
    browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-background-networking','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
    const p=await browser.newPage({offline:true,viewport:{width:360,height:740},isMobile:true,hasTouch:true});
    p.on('pageerror',()=>errors.push('page'));
    p.on('request',r=>{if(r.url()!==url&&!/^(data|blob):/.test(r.url()))errors.push('external')});
    await p.goto(url);
    // Run the same public command adapter in both versions. No application
    // storage is read by this fixture. The signed writer creates each backup.
    const advance=await p.evaluateHandle(adapter);
    const baseline=await p.evaluate(async({area,actions,advance})=>{
      const env={AreaPlay,AreaStore,Square},saves={},heads=[];
      const play=AreaPlay.create(area,{play:'0'.repeat(24),seed:7,rng:2});
      let slot={area,play,draft:'',board:null};
      for(let i=0;i<200;i++){
        const q={verb:'converse',text:i%2?'Where am I?':'Who is here?'};
        slot=advance(slot,q,env);
      }
      for(const [i,cmd] of actions.entries()){
        slot=advance(slot,cmd,env);
        heads.push(Area.hash(Area.canonical(slot)));
        const b=slot.board;
        const key=b?.walk?'walking':b?.battle?.aim?'target':slot.play.pending?.action.verb==='finish'?'choice':
          b?.outcome==='withdrawal'?'withdrawn':null;
        if(key&&!saves[key]){
          const raw=await AreaStore.backup(slot);
          saves[key]={raw,i};
        }
      }
      return {saves,heads,ending:slot.play.ending};
    },{area,actions,advance});
    assert.deepEqual(errors,[]);
    assert.deepEqual(Object.keys(baseline.saves).sort(),['choice','target','walking','withdrawn']);
    assert.equal(baseline.ending,'spillway');
    await browser.close();browser=null;
    console.log('Baseline 0.24 embedded HTML SHA-256',html);
    for(const [label,{raw,i}] of Object.entries(baseline.saves)){
      const input=JSON.stringify({label,raw,expected:baseline.heads.slice(i),actions:actions.slice(i+1)});
      process.stdout.write(execFileSync(process.execPath,[__filename,'--restore'],{input,stdio:['pipe','pipe','inherit']}));
    }
    console.log('PASS 200 prior local questions,',actions.length,'game commands, one grant, final companion carrier, four fresh processes. No external requests.');
  }finally{await browser?.close();fs.rmSync(dir,{recursive:true,force:true})}
}
(process.argv[2]==='--restore'?restore():baseline()).catch(e=>{console.error(e.message.slice(0,220));process.exitCode=1});
