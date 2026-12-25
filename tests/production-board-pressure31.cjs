// Test a disposable source build. Deny an arrival and lose acknowledgement
// after a draft write. Never touch an installed game, a DM service or real data.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto'),{pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const file=path.resolve(process.env.SQUARE_HTML||'ANDND-Play.html'),url=pathToFileURL(file).href;
const html=fs.readFileSync(file,'utf8');
const source=fs.readFileSync(path.resolve(__dirname,'../game/area-ui.js'),'utf8');
const sha=s=>createHash('sha256').update(s).digest('hex');
assert(html.includes(source.replace('__AREA_VERSION__',html.match(/ANDND · ([\d.]+)/)[1])));
let phase='launch';
async function run(){
  console.log('Isolated HTML SHA-256',sha(html));
  console.log('Adventure UI SHA-256',sha(source));
  const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
    args:['--mute-audio','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-networking']});
  try{
    const p=await browser.newPage({offline:true,hasTouch:true,isMobile:true,viewport:{width:360,height:740}});
    p.setDefaultTimeout(14000);
    const errors=[];
    p.on('request',r=>{if(!/^(file|data|blob):/.test(r.url()))errors.push('external')});
    p.on('pageerror',()=>errors.push('script'));
    await p.addInitScript(()=>{
      const draw=crypto.getRandomValues.bind(crypto);
      crypto.getRandomValues=a=>a instanceof Uint32Array&&a.length===1?(a[0]=1832,a):draw(a);
      const set=Storage.prototype.setItem;
      window.injected=0;
      Storage.prototype.setItem=function(k,raw){
        if(!window.fault||!k.startsWith('andnd.area.v1.'))return set.call(this,k,raw);
        const slot=JSON.parse(raw).payload.slots[0];
        if(fault==='arrival'&&slot.board.arrivals===1){
          injected++;throw new DOMException('Synthetic refusal','QuotaExceededError');
        }
        set.call(this,k,raw);
        if(fault==='ack'&&slot.tacticalDraft?.text){
          injected++;throw Error('Synthetic missing acknowledgement');
        }
      };
    });
    const snap=()=>p.evaluate(()=>{
      const vault=AreaStore.open(),b=vault.current;
      AreaStore.inspect(b,true);
      return {rev:b.board.revision,arrivals:b.board.arrivals,walk:!!b.board.walk,
        generation:vault.revision,hash:Area.hash(Area.canonical(b.board)),
        draft:b.tacticalDraft?.text??null};
    });
    const pause=async()=>{
      await p.locator('#areaReload').waitFor();
      assert.deepEqual(await p.evaluate(()=>[AreaUI.screen,SquareUI.active,window.injected,
        document.activeElement.matches('#areaRoot main')]),['error',false,1,true]);
      assert.equal(await p.locator('#areaLane').isVisible(),true);
      assert.deepEqual(errors,[]);
    };
    const reopen=async()=>Promise.all([p.waitForEvent('load'),p.tap('#areaReload')]);
    await p.goto(url);
    for(const id of ['beginQuest','pause','adventures','beacon'])await p.tap('#'+id);
    await p.locator('.sq-board canvas').first().waitFor();
    const start=await snap();
    phase='arrival denied';
    await p.evaluate(()=>window.fault='arrival');
    await p.tap('[data-sq=go-enter]');
    await pause();
    const interrupted=await snap();
    assert(interrupted.walk);assert.equal(interrupted.rev,1);assert.equal(interrupted.arrivals,0);
    assert.equal(interrupted.generation,start.generation+1);
    phase='recover arrival';
    await reopen();
    await p.locator('[data-sq=go-leave]').waitFor();
    const inside=await snap();
    assert.equal(inside.generation,interrupted.generation+1);
    assert.equal(inside.rev,2);assert.equal(inside.arrivals,1);assert(!inside.walk);
    console.log('PASS denied arrival. Focused recovery replaced the board. Reopen completed one pending crossing with one write.');
    phase='lost draft acknowledgement';
    await p.tap('[data-sq=ask]');
    const initial=await snap();
    assert.equal(initial.draft,'');
    const text='Inspect the doorway';
    await p.evaluate(()=>window.fault='ack');
    await p.locator('#sqText').fill(text);
    await pause();
    const pending=await snap();
    assert.deepEqual(pending,{...initial,generation:initial.generation+1,draft:text});
    phase='recover committed draft';
    await reopen();
    assert.equal(await p.inputValue('#sqText'),text);
    assert.deepEqual(await snap(),pending);
    await p.tap('[data-dm=back]');
    await p.tap('[data-sq=go-leave]');
    await p.locator('[data-sq=go-enter]').waitFor();
    const back=await snap();
    assert.equal(back.arrivals,2);
    assert.equal(back.draft,null);
    assert.equal(back.generation,pending.generation+2);
    assert.deepEqual(errors,[]);
    console.log('PASS acknowledgement lost after writing a draft. Reopen restored it without replay or submission. Back and return trip succeeded. No external requests or page errors.');
  }finally{await browser.close()}
}
run().catch(e=>{
  const frame=e.stack?.split('\n').find(line=>line.includes('production-board-pressure31.cjs:'));
  console.error('FAIL',phase,e.name,frame?.match(/cjs:(\d+)/)?.[1],e.message?.split('\n')[0].slice(0,100));
  process.exitCode=1;
});
