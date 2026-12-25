// Exercise alternate payments on the current client with an offline relay.
// This fixture supplies both a public spell list and a direct spell entry.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {pathToFileURL}=require('node:url');
const {sample}=require('./spell-options.cjs'),{play,sha}=require('./spell-pilot.cjs');
const {assemble}=require('../game/build.cjs'),{chromium}=require('playwright');
const out=path.join(__dirname,'../evidence/production/spells/7.3/r3');
const record=process.argv.includes('--screens');
async function walk(browser,url,width,actor,cure=false){
  const height=width===320?568:844,errors=[],shots={},trace=[];
  const p=await browser.newPage({hasTouch:true,isMobile:true,offline:true,viewport:{width,height}});
  p.setDefaultTimeout(4000);
  p.on('pageerror',e=>errors.push(e.message));
  p.on('request',r=>{if(r.url()!==url&&!/^(blob|data):/.test(r.url()))errors.push('network')});
  const name=cure?'Greater Restoration':'Detect Magic';
  const fixture=entry=>{
    if(!cure)return sample(actor,'detect-magic',entry);
    const f=sample(actor,'greater-restoration',['exhaustion','private-one','private-two']);
    f.state.units[actor==='hero'?'ally':'hero'].conditions=[
      {kind:'charmed',id:'private-one'},{kind:'petrified',id:'private-two'}];
    return f;
  };
  let current,revision=0,entry;
  const view=()=>{
    const actions=[],user={actor,name:actor==='hero'?'Elara':'Aster',role:cure?'Cleric':'Wizard',sheet:{level:cure?9:3,creator:2,effects:[]},
      place:'Practice yard',text:'Choose how to cast.',journal:[],pending:!!current?.state.review,revision};
    if(!current){
      return {...user,stamp:sha(play+revision),actions:[{id:'sheet',verb:'ability',label:name},
        {id:'actions',verb:'go',label:'Cast '+name}]};
    }
    const m=current.session.menu({state:current.state,revision},play);
    actions.push(...m.actions);
    if(!user.pending)actions.push({id:'done',label:'Return to yard',verb:'go'});
    return {...user,actions,stamp:m.stamp};
  };
  await p.exposeFunction('relay',q=>{
    if(q.op==='hello')return {status:'ready'};
    try{
      assert.equal(q.play,play);assert.equal(q.width,width);
      if(q.op==='choose'){
        const v=view();assert.equal(q.stamp,v.stamp);
        assert(v.actions.some(a=>a.id===q.choice));
        if(!current){
          entry=q.choice;current=fixture(entry);
        }else if(q.choice==='done')current=null;
        else{
          const {state,session}=current;
          const cmd=session.menu({state,revision},play).resolve(q.stamp,q.choice);
          const after=session.execute(state,cmd,()=>assert.fail('draw during preview'));
          current.state=after;
          if(cmd.kind==='cancel')assert.deepEqual(after,fixture(entry).state);
          else assert.deepEqual(after.casters,fixture(entry).state.casters);
        }
        revision++;
      }else assert.equal(q.op,'resume');
      return {status:'ok',view:view()};
    }catch(e){errors.push(e.message);return {status:'denied'}}
  });
  await p.addInitScript(({play,large})=>{
    localStorage.setItem('andnd.campaign.bookmarks.1',JSON.stringify([play]));
    localStorage.setItem('andnd.display.1',JSON.stringify({large,still:true}));
    window.ZeroLink={ready:()=>true,cancel(){},send(id,body){
      window.relay(JSON.parse(body)).then(reply=>window.andndZeroReply(id,JSON.stringify({...reply,id})));
      return true;
    }};
  },{play,large:width===320});
  async function playScreen(){
    await p.waitForFunction(()=>CampaignApp.screen==='sessionPlay');
    assert.deepEqual(errors,[]);
    assert(await p.evaluate(()=>document.querySelector('.ar-page').scrollWidth<=innerWidth+1));
  }
  async function hit(loc){await loc.tap();await playScreen()}
  const button=name=>p.getByRole('button',{name,exact:typeof name==='string'});
  async function expand(){
    const group=p.locator('details.cp-powers');
    if(!await group.evaluate(el=>el.open))await group.locator('summary').tap();
    assert(await p.evaluate(()=>[...document.querySelectorAll('details.cp-powers button')].every(b=>
      b.scrollWidth<=b.clientWidth+1&&b.scrollHeight<=b.clientHeight+1)));
  }
  try{
    await p.goto(url);await p.waitForFunction(()=>DMConnect.linked());
    await hit(p.locator('#session-resume-0'));
    for(const origin of [name,'Cast '+name]){
      await expand();await hit(button(origin));
      const choices=()=>view().actions.filter(a=>a.verb==='ability').map(a=>a.label);
      const labels=choices();
      assert.equal(labels.length,cure?3:4);
      if(cure){
        assert.doesNotMatch(JSON.stringify(view()),/private-/);
        for(const what of ['Reduce exhaustion by 1','End charm','End petrification'])
          assert.equal(labels.filter(x=>x.includes(what)&&x.includes('100 gp')).length,1);
      }
      trace.push(labels);
      for(const i of (cure?[0,2,1]:[0,2,1,3])){
        await expand();
        if(record&&origin===name&&i===0){
          const file=width+'-'+actor+(cure?'-restoration.png':'-payments.png');
          await p.locator('details.cp-powers').evaluate(el=>el.scrollIntoView({block:'start'}));
          shots[file]=sha(await p.screenshot({path:path.join(out,file),animations:'disabled'}));
        }
        await hit(button(labels[i]));
        const confirm=button('Confirm · '+labels[i]);
        assert(await confirm.isVisible());
        assert.equal(view().actor,actor);
        await hit(i%2?button('Cancel'):p.locator('#areaBack'));
        assert.deepEqual(choices(),labels);
      }
      await hit(button('Return to yard'));
    }
    assert.deepEqual(trace[0],trace[1]);
    console.log('PASS',width,actor,name,'two entries,',2*trace[0].length,'free previews');
    return {width,height,actor,name,labels:trace[0],shots};
  }finally{await p.close()}
}
(async()=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-payment-ui-'));
  let browser;
  try{
    const file=path.join(root,'page.html'),html=assemble(),runs=[];
    fs.writeFileSync(file,html);
    browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-gpu']});
    for(const cure of [false,true]){
      const start=runs.length;
      for(const width of [320,390])for(const actor of ['hero','ally'])
        runs.push(await walk(browser,pathToFileURL(file).href,width,actor,cure));
      assert(runs.slice(start).every(r=>JSON.stringify(r.labels)===JSON.stringify(runs[start].labels)));
    }
    if(record)fs.writeFileSync(path.join(out,'phone.json'),JSON.stringify({client:sha(html),runs},null,2)+'\n');
  }finally{await browser?.close();fs.rmSync(root,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
