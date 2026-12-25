'use strict';
// Read the pinned public HTML in disposable, network-disabled Chromium contexts.
// The only input override is the new board's seed. Never inject a save or a move.
const {chromium}=require('playwright');
const {readFileSync,mkdtempSync,writeFileSync,unlinkSync,rmdirSync}=require('node:fs');
const {mkdirSync,copyFileSync,cpSync,rmSync}=require('node:fs');
const {createHash}=require('node:crypto'),{execFileSync}=require('node:child_process');
const {pathToFileURL}=require('node:url'),path=require('node:path');
const assert=require('node:assert/strict');
const selected=process.argv.slice(2).filter(a=>a.startsWith('--candidate'));
assert.ok(selected.length<=1 && (!selected.length||/^--candidate(22|23|24|25|26|27|28|29|30|31)$/.test(selected[0])),'Choose one pinned release');
const version=selected.length?'0.'+selected[0].slice(11):'0.20';
const pins=require('./production-dm-releases.cjs');
assert.ok(pins[version],'The final signing record has not been pinned for that version');
const [packageHash,documentHash]=pins[version];
const root=path.resolve(__dirname,'..'),apk=path.join(root,'ANDND-'+version+'.apk');
const temp=mkdtempSync(path.join(require('node:os').tmpdir(),'andnd-journey-'));
const file=path.join(temp,'ANDND-Play.html');
const local=process.argv.includes('--local');
const stage=path.join(temp,'source');
process.on('exit',()=>{
  try{unlinkSync(file)}catch{}
  if(local)rmSync(stage,{recursive:true,force:true});
  rmdirSync(temp);
});
const digest=()=>createHash('sha256').update(readFileSync(file)).digest('hex');
const payload=pathToFileURL(file).href;

function freeze(){
  if(local){
    mkdirSync(stage);
    cpSync(path.join(root,'game'),path.join(stage,'game'),{recursive:true});
    for(const dir of ['campaign','android','views'])mkdirSync(path.join(stage,dir));
    const inputs=['campaign/square.json','campaign/lockhouse-map.json','campaign/lockhouse-story.json',
      'android/AndroidManifest.xml',...['talk-p','talk-l','walk-p','hero','wolf'].map(n=>'views/'+n+'.png')];
    for(const pathName of inputs)copyFileSync(path.join(root,pathName),path.join(stage,pathName));
    execFileSync(process.execPath,['game/build.cjs'],{cwd:stage});
    copyFileSync(path.join(stage,'ANDND-Play.html'),file);
    const pin=digest();
    console.log('Isolated public source HTML SHA-256',pin);
    return pin;
  }
  const apkHash=createHash('sha256').update(readFileSync(apk)).digest('hex');
  assert.equal(apkHash,packageHash);
  writeFileSync(file,execFileSync('unzip',['-p',apk,'assets/ANDND-Play.html'],{maxBuffer:16*1024*1024}),
    {flag:'wx',mode:0o600});
  const pin=documentHash;
  assert.equal(digest(),pin,'The candidate changed. Reconcile the build before testing.');
  console.log('Frozen '+version+' APK SHA-256',apkHash);
  console.log('Frozen '+version+' HTML SHA-256',pin);
  return pin;
}

async function run(browser,alternate,recovery=false){
  const journal=process.argv.includes('--journal');
  const width=alternate?(journal?340:320):390,height=alternate?(journal?740:568):844;
  const p=await browser.newPage({hasTouch:true,isMobile:true,offline:true,viewport:{width,height}});
  p.setDefaultTimeout(15000);
  const errors=[];
  p.on('pageerror',()=>errors.push('page'));
  p.on('request',r=>{if(r.url()!==payload&&!/^(data|blob):/.test(r.url()))errors.push('external')});
  await p.addInitScript(()=>{
    const draw=crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues=a=>a instanceof Uint32Array&&a.length===1?(a[0]=7,a):draw(a);
  });
  const tap=async selector=>{await p.locator(selector).first().tap();assert.deepEqual(errors,[])};
  const play=()=>p.evaluate(()=>AreaUI.vault.current.play);
  const board=()=>p.evaluate(()=>AreaUI.vault.current.board);
  const legacy=()=>p.evaluate(()=>[0,1].map(i=>localStorage.getItem(BellSave.key+'.'+i)));
  const sq=id=>tap('[data-sq="'+id+'"]');
  const tac=id=>tap('[data-tac="'+id+'"]');
  const active=id=>p.waitForFunction(who=>AreaUI.vault.current.board.battle?.active===who,id);
  const floor=id=>p.waitForFunction(target=>{
    const b=AreaUI.vault.current.board;
    return b.floor===target&&!b.walk&&!b.battle;
  },id);
  async function verifyJournal(stage){
    const prior=await play(),at=await board();
    const v=await p.evaluate(()=>{const {area,play}=AreaUI.vault.current;return AreaPlay.view(area,play)});
    await tap('#areaJournal');
    const rows=await p.locator('#areaRoot .ar-note article,#areaRoot article.ar-note').allTextContents();
    assert.deepEqual(rows,v.journal.slice().reverse().map(e=>e.words+e.line));
    assert.equal(v.journal.length,prior.history.filter(h=>h.audience.includes(prior.actor)).length);
    for(const f of v.facts)assert((await p.locator('#areaRoot').innerText()).includes(f));
    await tap('#areaBack');
    assert.deepEqual(await play(),prior);assert.deepEqual(await board(),at);
    assert.equal(await p.locator('#actor-'+prior.actor).getAttribute('aria-pressed'),'true');
    assert.equal(await p.evaluate(()=>document.activeElement.id),'areaJournal');
    if(stage==='return'){
      assert.equal(at.floor,'quay');assert.equal(at.arrivals,4);assert.equal(prior.cleared,true);
      assert.equal(prior.history.filter(h=>h.action.verb==='victory').length,1);
    }
    console.log('JOURNAL',width,stage,prior.actor,v.journal.length,'permitted entries, actor, position and Back focus preserved');
  }
  async function choose(verb,id){
    const n=await p.evaluate(([verb,id])=>{
      const {area,play}=AreaUI.vault.current;
      return AreaPlay.options(area,play).findIndex(o=>o.verb===verb&&(!id||o.id===id));
    },[verb,id]);
    assert(n>=0,verb);await tap('#choice-'+n);
  }
  const target=()=>tap('.t-field .sq-cell[data-unit=guardian]');
  async function cast(){
    await active('hero');await tac('spells');
    await tap('[data-do=spell][data-id=magic-missile]');
    // The rising sheet moves all of the slot targets. Wait for the actual
    // transition, and prove the visible choice before opening the board.
    const slot=p.locator('[role=dialog] [data-do=choice]:text-is("3rd level")');
    await slot.evaluate(async el=>{
      const dialog=el.closest('[role=dialog]');
      await Promise.all(dialog.getAnimations().map(a=>a.finished));
    });
    await slot.tap();
    assert.equal(await slot.getAttribute('aria-pressed'),'true','Third level must be selected before targeting');
    await tap('[data-do=cast]');await target();
    const before=await board();
    assert.equal(before.battle.aim.slot,3);
    if(alternate){
      await p.reload();await p.waitForSelector('[data-tac=confirm]');
      assert.deepEqual(await board(),before);
    }
    await tac('confirm');
    assert.equal((await board()).actors.hero.slots[2],before.actors.hero.slots[2]-1);
  }
  async function strike(q,r,count=2){
    await active('ally');
    if(q!==undefined){
      await tac('move');
      await tap('.t-field .sq-cell[data-q="'+q+'"][data-r="'+r+'"]');
      await tac('confirm');
    }
    for(let n=0;n<count;n++){await tac('strike');await target();await tac('confirm')}
  }
  async function recover(){
    await strike(3,2,1);
    const hp=(await board()).battle.units.guardian.hp;
    assert.equal(hp,25);
    await tac('pause');await tac('choose-withdraw');await tac('confirm');await floor('quay');
    const left=await board();
    assert.equal(left.foe.hp,hp);assert.equal(left.outcome,'withdrawal');
    assert.equal((await play()).cleared,false);
    await sq('menu');await tap('.sq-layer [data-sq=exit]');await p.waitForSelector('#areaBoard');
    await p.reload();await tap('#areaBoard');await floor('quay');
    assert.deepEqual(await board(),left);
    await sq('engage');await active('hero');
    const next=await board();
    assert.equal(next.battle.units.guardian.hp,hp);assert.deepEqual(next.actors,left.actors);
  }
  async function approach(){
    const before=await board();
    assert.equal(before.selected,'ally');
    await p.evaluate(()=>{
      const samples=[];
      const sample=()=>{
        const {surface:s,state}=SquareUI.current;
        const door=s.targets.find(t=>t.id==='enter');
        const b=document.querySelector('.sq-board').getBoundingClientRect();
        const d=s.cam.xy(door,door.height),c=s.cam.xy(s.xy({q:0,r:2}));
        samples.push({pos:[b.x,b.y,b.width,b.height,d.x,d.y,c.x,c.y],moving:!!state.walk});
        window.recordFrame=requestAnimationFrame(sample);
      };
      window.approachSamples=samples;
      sample();
    });
    await tap('.sq-board .sq-cell[data-q="6"][data-r="2"]');
    await p.waitForFunction(()=>window.approachSamples.some(f=>f.moving));
    await floor('quay');
    const trace=await p.evaluate(()=>{
      cancelAnimationFrame(window.recordFrame);
      return window.approachSamples;
    });
    const max=Math.max(...trace.flatMap(t=>t.pos.map((n,i)=>Math.abs(n-trace[0].pos[i]))));
    assert(max<=0.5,'Camera moved during manual approach');
    const landing=await board();
    assert.equal(landing.arrivals,0);assert.deepEqual(landing.positions.ally,{q:6,r:2});
    assert.deepEqual(landing.actors,before.actors);
    await p.reload();await p.waitForSelector('[data-sq=go-enter]');await floor('quay');
    assert.deepEqual(await board(),landing);
    console.log('PASS withdrawal, cold re-entry, unchanged wounds, companion lead, manual approach and cold landing,',
      trace.length,'frames, maximum drift',max,'CSS px');
  }
  async function passage(id,where,arrivals){
    if(alternate){
      const [x,y]=await p.evaluate(id=>{
        const sf=SquareUI.current.surface,b=document.querySelector('.sq-board').getBoundingClientRect();
        const obj=sf.targets.find(t=>t.id===id),pt=sf.cam.xy(obj,obj.height*.46);
        return [b.x+pt.x,b.y+pt.y];
      },id);
      await p.touchscreen.tap(x,y);
    }else await sq('go-'+id);
    await floor(where);assert.equal((await board()).arrivals,arrivals);
  }
  try{
    await p.goto(payload);await p.locator('#opening').waitFor({state:'hidden'});
    if(await p.locator('#areaLane').isVisible())await tap('#areaLane');
    if(alternate)await tap('#pickFighter');
    await tap('#beginQuest');await tap('#pause');await tap('#adventures');
    const saved=await legacy();
    await tap('#floodgate');await choose('talk','ivo');
    if(journal)await verifyJournal('start');
    if(alternate){
      await tap('#areaAsk');await p.locator('#areaText').fill('What should I do next?');
      if(recovery){
        assert.equal(await p.locator('#desktopDM').count(),0);
        const original=await play();
        await tap('#areaBack');await tap('#areaAsk');
        assert.equal(await p.locator('#areaText').inputValue(),'What should I do next?');
        assert.deepEqual(await play(),original);
      }
      await tap('#sendDM');
      assert.match((await play()).history.at(-1).line,/winch loft/i);
      await choose('take','key');await choose('show','show-key');
      assert((await play()).known.hero.includes('bypass'));
      assert(!(await play()).known.ally.includes('bypass'));
    }
    await tap('#areaBoard');await floor('quay');
    assert.equal((await board()).startSeed,7);
    await sq('engage');
    if(recovery)await recover();
    else{await strike(3,2);await tac('end')}
    await cast();await floor('quay');
    assert.equal((await play()).cleared,false);
    if(recovery)await sq('lead-ally');
    if(alternate){
      await sq('go-enter');await sq('stop');await floor('quay');
      assert.equal((await board()).arrivals,0);
      if(recovery)await approach();
    }
    await passage('enter','works',1);await sq('take');await floor('works');
    assert.equal((await board()).itemOwner,recovery?'ally':'hero');
    await passage('ascend','loft',2);
    await sq('engage');await cast();await tac('end');
    if(recovery)await strike();else await strike(6,3);
    await floor('loft');
    await passage('descend','works',3);await passage('leave','quay',4);
    const won=await board();
    assert.deepEqual(won.effects.map(e=>e.outcome),[...(recovery?['withdrawal']:[]),'victory','victory']);
    if(recovery){
      assert.equal(won.itemOwner,'ally');
      console.log('PASS offline question, Back preserved draft, two victories after setback and companion retained item');
    }
    assert.equal((await play()).history.filter(h=>h.action.verb==='victory').length,1);
    await tap('.sq-actions [data-sq=exit]');await choose('talk','ivo');
    if(journal)await verifyJournal('return');
    if(alternate){
      await choose('finish','market');await choose('cancel');
      assert.equal((await play()).ending,null);
      await p.setViewportSize({width:height,height:width});
    }
    const ending=alternate?'spillway':'market';
    await choose('finish',ending);
    if(alternate){
      const pending=await play();
      await p.reload();await p.waitForSelector('#areaMenu');
      assert.deepEqual(await play(),pending);
    }
    await choose('confirm');await choose('talk','ivo');
    const finished=await play();
    if(journal)await verifyJournal(ending);
    assert.equal(finished.ending,ending);
    await p.reload();await p.waitForSelector('#areaMenu');
    assert.deepEqual(await play(),finished);assert.deepEqual(await board(),won);
    await tap('#areaMenu');await tap('#areaHome');
    assert.deepEqual(await legacy(),saved);
    assert.deepEqual(errors,[]);
    console.log('PASS',width+'x'+height,alternate?'object taps, stop, two aim restores, cancellation, landscape decision restore':'label taps, uninterrupted',
      'two combats, four crossings, single grant, final reload, earlier slot unchanged, zero external requests');
  }finally{await p.close()}
}
(async()=>{
  const pin=freeze();
  const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
    args:['--disable-background-networking','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    if(process.argv.includes('--recovery'))await run(browser,true,true);
    else{
      if(!process.argv.includes('--alternate'))await run(browser,false);
      if(!process.argv.includes('--primary'))await run(browser,true);
    }
    assert.equal(digest(),pin);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
