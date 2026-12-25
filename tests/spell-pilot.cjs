// Pilot 8.3. The production decision reader receives a public, empty room.
// All state, bookmarks and SQLite storage are disposable. No network or pairing.
'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const {compileFunction}=require('node:vm'),{createRequire}=require('node:module');
const {createHash}=require('node:crypto');
const assert=require('node:assert/strict');
const {assemble}=require('../game/build.cjs');
const {Characters:C}=require('../campaign/game-runtime.cjs');
const host=require('../campaign/session-desktop40.cjs');
const {chromium}=require('playwright');
const out=path.join(__dirname,'../evidence/production/spells/8.3/r3');
const record=process.argv.includes('--screens');
const play='d'.repeat(32);
const sha=v=>createHash('sha256').update(v).digest('hex');
const digest=v=>sha(JSON.stringify(v));
const roles=['hero','ally'];

function emptyRoom(subjects){
  // Inject only the public room boundary. Use the actual House decision
  // code for offers, cancellation, payment, effects, hash chain and replay.
  const file=require.resolve('../campaign/dm-house43.cjs'),load=createRequire(file);
  const fixture={
    './dm-house-sources43.cjs':{pins:{test:'empty'},sources:()=>({inventory:{entry:'yard',edition:'test'}})},
    './room-geometry43.cjs':{full:'yard',load:()=>({})},
    './dm-house-crossings43.cjs':{...load('./dm-house-crossings43.cjs'),
      bind:()=>({at:()=>[],steps:()=>[],notice(){}})},
    './dm-house-fittings43.cjs':{bind:()=>({revision:'none',options(){},seated:()=>false})},
    './dm-house-subjects43.cjs':{bind:()=>subjects||{targets:()=>[]}},
    './dm-house-incidents43.cjs':{bind:()=>({revision:'quiet',back:{turn:()=>null},explore(){}})},
    './dm-house-rooms43.cjs':{...load('./dm-house-rooms43.cjs'),localOptions(){},
      brief:s=>({place:'Practice yard',text:'A quiet, empty yard.',people:[],items:[],bag:[],facts:[],
        journal:s.members[s.actor].lines.map(line=>({line}))})}
  };
  const module={exports:{}};
  compileFunction(fs.readFileSync(file,'utf8'),['require','module'],{filename:file})(
    id=>Object.hasOwn(fixture,id)?fixture[id]:load(id),module);
  const dm=module.exports.open();
  return {...dm,start:q=>{
    C.house43.checkParty(q.partyBuild);
    return dm.start({...q,seed:1});
  }};
}

function party(){
  const k=C.house43.creator;
  const druid=name=>{
    const d=k.defaults('druid');
    d.picks['class-cantrips']=['guidance','resistance'];
    d.picks['class-prepared'][0]='goodberry';
    return k.adjust({...d,name});
  };
  return k.party(druid('Robin'),druid('Aster'));
}

function paired(directory,width,{draft=party(),subjects}={}){
  const live=path.join(directory,'live'),control=path.join(directory,'control');
  const db=path.join(live,'sessions.sqlite3');
  let session,state,dm,v,lost=null,resumes=0,armed=false;
  const traces=[];
  const straight=host.open(control,emptyRoom(subjects));
  function reopen(){
    session?.close();
    dm=emptyRoom(subjects);
    session=host.open(live,{...dm,view(s){state=s;return dm.view(s)}});
  }
  function capture(){
    const s=state.play;
    const steps=dm.steps(state);
    const events=steps.flatMap(step=>dm.resolve(state,{play,rules:dm.rules,edition:dm.revision,...step}));
    return {revision:v.revision,actor:v.actor,pending:v.pending,clock:s.clock,dice:s.dice,
      slots:roles.map(k=>s.sheets[k].slots[0]),focus:s.checkAids||[],berries:s.berries||[],
      events:events.map(e=>[e.target,e.cause]),eventDigest:digest(events),
      decisionDigest:digest(v),head:dm.head(state)};
  }
  function send(q){
    if(q.op==='hello')return {status:'ready'};
    assert.equal(q.width,width);assert.equal(q.play,play);
    if(lost)assert.equal(q.op,'resume','no resubmission after lost reply');
    if(q.op==='choose')assert(!lost);
    const before=q.op==='resume'?sha(fs.readFileSync(db)):null;
    const next=session.handle(q);
    if(q.op==='resume'){
      assert.deepEqual(next,v);
      assert.equal(sha(fs.readFileSync(db)),before);
      if(lost){
        assert.equal(lost.sqlite,before);
        assert.equal(digest(capture()),lost.digest);
        lost=null;resumes++;
      }
    }else{
      assert.deepEqual(next,straight.handle(q),'uninterrupted control diverged');
      assert.equal(next.revision,(v?.revision??-1)+1);
    }
    v=next;
    const point=capture();
    const drop=q.op==='choose'&&armed;
    traces.push({operation:q.op,lost:drop,...point});
    if(drop){
      assert(!next.pending);
      armed=false;
      lost={sqlite:sha(fs.readFileSync(db)),digest:digest(point)};
      reopen();state=null;
      return null;
    }
    return {status:'ok',view:v};
  }
  reopen();
  send({op:'new',play,width,draft});
  return {send,traces,capture,view:()=>v,resumes:()=>resumes,drop:()=>{armed=true},
    close(){session.close();straight.close()}};
}

async function walk(browser,url,directory,width){
  const height=width===320?568:844,errors=[],shots={};
  const h=paired(directory,width);
  const p=await browser.newPage({hasTouch:true,isMobile:true,offline:true,viewport:{width,height}});
  p.on('pageerror',err=>errors.push(err.message));
  p.on('request',r=>{if(r.url()!==url&&!/^(blob|data):/.test(r.url()))errors.push('unexpected request')});
  p.setDefaultTimeout(4200);
  await p.exposeFunction('relay',q=>{
    try{return h.send(q)}
    catch(e){errors.push(e.message);return {status:'denied'}}
  });
  await p.addInitScript(({play,large})=>{
    localStorage.setItem('andnd.campaign.bookmarks.1',JSON.stringify([play]));
    localStorage.setItem('andnd.display.1',JSON.stringify({large,still:true}));
    window.ZeroLink={ready:()=>true,cancel(){},send(id,body){
      window.relay(JSON.parse(body)).then(reply=>window.andndZeroReply(id,reply?JSON.stringify({...reply,id}):''));
      return true;
    }};
  },{play,large:width===320});
  const screen=async name=>{
    await p.waitForFunction(s=>CampaignApp.screen===s,'session'+name);
    assert.deepEqual(errors,[]);
    assert(await p.evaluate(()=>document.querySelector('.ar-page').scrollWidth<=innerWidth+1));
  };
  const button=label=>p.getByRole('button',{name:label,exact:true});
  async function snap(tag,loc){
    await loc.evaluate(el=>el.scrollIntoView({block:'center'}));
    assert(await loc.isVisible());
    if(record){
      const file=width+'-'+h.view().actor+'-'+tag+'.png';
      shots[file]=sha(await p.screenshot({path:path.join(out,file),animations:'disabled'}));
    }
  }
  const expected={slots:[2,2],clock:0,dice:0,focus:[],berries:[],events:[]};
  function verify(actor){
    const snap=h.capture();
    assert.equal(snap.actor,actor);
    for(const key in expected)assert.deepEqual(snap[key],expected[key],key);
    assert.equal(h.view().sheet.slots[0],expected.slots[roles.indexOf(actor)]);
  }
  const labels={guidance:'Guidance · Next check · 1 minute',
    resistance:'Resistance · Next save · 1 minute · Ends current concentration',
    goodberry:'Goodberry · 10 berries · slot 1'};
  async function decide(actor,spell,cancel=false){
    const details=p.locator('details.cp-powers'),label=labels[spell];
    if(!await details.evaluate(el=>el.open))await details.locator('summary').tap();
    await button(label).tap();await screen('Play');
    verify(actor);assert(h.view().pending);
    const confirm=button(spell==='resistance'?
      'Replace Guidance · Cast Resistance · Next save · 1 minute':'Confirm · '+label);
    await confirm.waitFor();
    if(spell==='resistance'&&!cancel)await snap('replace',confirm);
    const lost=!cancel&&spell!=='guidance',count=h.resumes();
    if(lost)h.drop();
    await (cancel?button(spell==='resistance'?'Keep Guidance':'Cancel'):confirm).tap();
    await screen('Play');
    assert.equal(h.resumes(),count+Number(lost));
    assert(!h.view().pending);
    if(!cancel){
      if(spell==='goodberry'){
        expected.slots[roles.indexOf(actor)]--;
        expected.berries.push({owner:actor,count:10,heal:1,until:expected.clock+86400});
      }else{
        expected.focus=expected.focus.filter(row=>row.caster!==actor);
        expected.focus.push({caster:actor,target:actor,id:spell,until:expected.clock+60});
      }
      expected.events.push([actor,'personal.'+spell]);
      expected.clock+=6;
    }
    verify(actor);
    if(cancel||spell==='goodberry'){
      await p.locator('#session-journal').tap();await screen('Journal');
      const effect=p.getByText(cancel?/^Guidance · concentrating · 54s left$/:/^Resistance · concentrating · 48s left$/);
      await snap(cancel?'kept':'restored',effect);
      if(!cancel){
        await p.getByText(/^Goodberry × 10/).waitFor();
        await p.getByText(/Slots remaining · Level 1 · 1 \/ 2/).waitFor();
      }
      await p.locator('#areaBack').tap();await screen('Play');
      verify(actor);
    }
  }
  try{
    await p.goto(url);await p.waitForFunction(()=>DMConnect.linked());
    await p.locator('#session-resume-0').tap();await screen('Play');
    verify('hero');
    for(const actor of roles){
      if(actor==='ally'){
        await button('Control Aster').tap();await screen('Play');verify('ally');
      }
      await decide(actor,'guidance');
      await decide(actor,'resistance',true);
      await decide(actor,'resistance');
      await decide(actor,'goodberry');
    }
    assert.equal(h.view().revision,17);assert.equal(h.resumes(),4);
    assert.equal(h.traces.filter(r=>r.operation==='resume').length,5);
    assert.deepEqual(errors,[]);
    console.log('PASS',width,height,'· 2 seats, 2 cancellations, 6 casts, 4 cold read-only recoveries, zero rolls');
    return {width,height,shots,traces:h.traces};
  }catch(e){
    console.error('Pilot issue',width,h.view().revision,errors);
    throw e;
  }finally{h.close();await p.close()}
}

module.exports={paired,play,sha};
if(require.main===module)(async()=>{
  process.umask(0o077);
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'spell-pilot-'));
  let browser;
  try{
    if(record)fs.mkdirSync(out,{recursive:true});
    const file=path.join(root,'campaign.html'),html=assemble(),runs=[];
    fs.writeFileSync(file,html);
    browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-gpu']});
    for(const width of [320,390])runs.push(await walk(browser,pathToFileURL(file).href,path.join(root,String(width)),width));
    assert.deepEqual(runs[0].traces,runs[1].traces);
    const inputs={client:sha(html),test:sha(fs.readFileSync(__filename)),party:digest(party())};
    for(const id of ['session-desktop40','session-journal40','session-effects43','dm-house43',
        'dm-house-events43','session-powers43','session-senses43','game-runtime'])
      inputs[id]=sha(fs.readFileSync(require.resolve('../campaign/'+id+'.cjs')));
    if(record)fs.writeFileSync(path.join(out,'pilot.json'),JSON.stringify({inputs,chromium:browser.version(),
      runs:runs.map(({width,height,shots})=>({width,height,shots})),commonTrace:runs[0].traces},null,2)+'\n');
    console.log('PASS decision and event digests identical across phone widths');
  }finally{
    await browser?.close();
    fs.rmSync(root,{force:true,recursive:true});
  }
})().catch(e=>{console.error(e);process.exitCode=1});
