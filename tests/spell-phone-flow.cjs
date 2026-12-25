// Spell plan 7.1. Release document, mock native link, disposable public room.
// Exercise the UI flow without touching a campaign, authorizing a level or sending a network request.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const {createHash}=require('node:crypto');
const {chromium}=require('playwright');
const {assemble}=require('../game/build.cjs');
const {Characters:C,Square:S,createTactics}=require('../campaign/game-runtime.cjs');
const {project}=require('../campaign/dm-house-board43.cjs');
const E=require('../campaign/dm-house-events43.cjs');
const B=require('../campaign/dm-house-battle43.cjs');
const P=require('../campaign/session-powers43.cjs'),field=P.create(E);
const sha=x=>createHash('sha256').update(x).digest('hex');
const output=path.join(__dirname,'../evidence/production/spells/7.6/r3/flow');
const record=process.argv.includes('--screens');
const opponent={label:'Training dummy',dex:0,ac:7,attack:6,multi:1,damage:[1,4,1],
  type:'bludgeoning',immune:[],resist:[]};

function fixture(actor,width){
  // Only the projection envelope, advancement offer and two-phase decision wrapper
  // are simulated. Eligibility, command labels and spell debits come from the rules.
  let s,play,draft,options,tactics,grid,revision=0,resumes=0,commits=[];
  const sheet=()=>s.sheets[actor],stamp=()=>sha(String(revision));
  function view(){
    const a=sheet(),p=C.profile(a),actions=[];
    options=[];
    function push(op,key,label,verb=op){
      actions.push({id:String(options.length),label,verb});
      options.push({op,key,label,verb});
    }
    if(s.pending){
      push('confirm',null,'Confirm · '+s.pending.label);
      push('cancel',null,'Cancel');
    }else if(tactics)project(s.fight,s.sheets,grid,tactics,push);
    else if(s.fight)B.options(s,opponent,push);
    else{
      if(a.level===1)push('advance',actor,'Advance to level 2');
      field.options(s,push);
    }
    return {revision,stamp:stamp(),actor,name:a.name,role:a.cls,
      place:'Practice room',text:a.name+' · '+(s.fight?.reaction?'Incoming hit':s.fight?'Your turn':'At the door'),
      journal:[],bag:[],facts:[],pending:!!s.pending,encounter:!!s.fight,
      ...(a.level===1?{advance:{draft,advances:[],preparedAt:1}}:{}),actions,
      sheet:{creator:2,level:a.level,origin:a.origin,hp:a.hp,max:p.maxHp,
        ac:P.armor(s,actor,p),hitDice:a.hitDice,hitDie:p.hitDie,effects:P.describe(s,actor),
        cantrips:a.cantrips,prepared:a.prepared,maxSlots:p.maxSlots,slots:a.slots,
        skills:[],equipment:[],carried:[],features:p.features,counters:[],
        copper:p.copper,loadHundredths:p.loadHundredths,capacity:p.capacity}};
  }
  function request(q){
    if(q.op==='hello')return {status:'ready'};
    assert.equal(q.width,width);
    if(q.op==='new'){
      assert(!s);
      C.house43.checkParty(q.draft);
      const {ally,...hero}=q.draft;
      draft=actor==='hero'?hero:ally;
      play=q.play;
      s=E.start({inventory:{entry:'road'}},{play:'a'.repeat(32),partyBuild:q.draft,seed:4});
      s.actor=actor;
      assert.equal(sheet().cls,'wizard');
      assert(sheet().prepared.includes('mage-armor'));
    }else if(q.op==='resume'){
      assert.equal(q.play,play);
      resumes++;
    }else{
      assert.equal(q.op,'choose');assert.equal(q.play,play);assert.equal(q.stamp,stamp());
      const action=options[q.choice];
      if(action.op==='advance'){
        C.house43.checkAdvance(sheet(),q.advance);
        s.sheets[actor]=C.growth.apply(sheet(),q.advance);
        commits.push('advance');
      }else if(action.op==='cancel')s.pending=null;
      else if(action.op==='confirm'){
        const old=s.pending;s.pending=null;
        if(old.op==='board'){
          const b=s.fight.board=tactics.step(s.fight.board,actor,old.key);
          sheet().slots=b.units[actor].slots.slice();
          assert.equal(b.units[actor].action,false);
        }else if(old.op==='ability')field.perform(s,old,[]);
        else B.advance(s,s.fight,opponent,old.key,[]);
        commits.push(old.key.id||old.key.action||old.key.aim.action);
      }else s.pending=action;
      revision++;
    }
    assert.equal(s.actor,actor);
    return {status:'ok',view:view()};
  }
  function battle(){
    const f=s.fight={id:'test',slot:'test',place:'road',party:[actor],lead:actor,hp:[200],origins:[],returnable:true};
    B.create(s,f,opponent);
    assert.equal(f.order[0],actor);
    revision++;
  }
  function board(){
    // Independent control with fresh level-one slots. Only the public board is bound.
    const src=require('../campaign/square.json');
    const doc={...src,startLevel:1,rest:true,encounter:{...src.encounter,at:[2,4]}};
    const build=s.partyBuild;
    const scene=S.create(doc,actor==='hero'?21:2,build.cls,build);
    grid=S.map(doc).adapter(scene);
    tactics=createTactics(grid);
    const b=tactics.create(scene,scene.floor,{});
    assert.equal(tactics.owner(b),actor);
    s=E.start({inventory:{entry:'road'}},{play:'a'.repeat(32),partyBuild:build,seed:4});
    s.actor=actor;s.sheets=scene.actors;s.fight={party:scene.members,board:b};
    revision++;
  }
  return {request,battle,board,sheet,state:()=>s,log:()=>({resumes,commits})};
}

async function walk(browser,url,width,actor){
  const height=width===320?568:844,host=fixture(actor,width);
  const page=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,offline:true});
  const issues=[],shots={},steps=[];
  page.setDefaultTimeout(4500);
  page.on('pageerror',err=>issues.push(err.message));
  page.on('request',r=>{if(r.url()!==url&&!/^(blob|data):/.test(r.url()))issues.push('unexpected URL')});
  await page.exposeFunction('receive',q=>host.request(q));
  await page.addInitScript(large=>{
    localStorage.setItem('andnd.display.1',JSON.stringify({large,still:true}));
    window.ZeroLink={ready:()=>true,cancel(){},send(id,json){
      window.receive(JSON.parse(json)).then(r=>window.andndZeroReply(id,JSON.stringify({...r,id})));
      return true;
    }};
  },width===320);
  const at=id=>page.locator('#session-'+id);
  const tap=id=>at(id).tap();
  const button=re=>page.getByRole('button',{name:re}).first();
  const expectScreen=async name=>{
    await page.waitForFunction(id=>CampaignApp.screen==='session'+id,name);
    assert.deepEqual(issues,[]);
    assert(await page.evaluate(()=>document.querySelector('.ar-page').scrollWidth<=innerWidth+1));
  };
  const back=async name=>{assert(await page.evaluate(()=>window.briarBack()));await expectScreen(name)};
  const jump=async (what,control)=>{
    await control.evaluate(el=>el.scrollIntoView({block:'center'}));
    assert(await control.isVisible());
    if(record){
      const file=width+'-'+actor+'-'+what+'.png';
      shots[file]=sha(await page.screenshot({path:path.join(output,file),animations:'disabled'}));
    }
  };
  const cold=async()=>{
    await page.goto(url);
    await page.waitForFunction(()=>DMConnect.linked());
    await expectScreen('Home');
  };
  const resume=async()=>{
    await cold();await tap('resume-0');await expectScreen('Play');
  };
  async function cast(name,match,left,group){
    const before=structuredClone(host.state());
    const choose=async()=>{
      if(group&&!await group.evaluate(el=>el.open))await group.locator('summary').tap();
      const action=button(match);
      const cost=await action.innerText();
      if(!steps.some(row=>row.name===name))await jump(name+'-offer',action);
      await action.tap();
      await expectScreen('Play');
      const confirm=button(/^Confirm ·/);
      assert.equal(await confirm.innerText(),'Confirm · '+cost);
      assert.equal(host.sheet().slots[0],left);
      return {cost,confirm};
    };
    const {cost,confirm}=await choose();
    steps.push({name,cost,slots:[left,left-1]});
    await jump(name+'-pending',confirm);
    async function returned(){
      assert.deepEqual(host.state(),before);
      assert(await button(match).evaluate(el=>el===document.activeElement));
    }
    if(width===320)await back('Play');
    else{await page.locator('#areaBack').tap();await expectScreen('Play')}
    await returned();
    await choose();await tap('home');await expectScreen('Home');
    const pending=structuredClone(host.state());
    await resume();
    assert.equal(await button(/^Confirm ·/).innerText(),'Confirm · '+cost);
    assert.deepEqual(host.state(),pending);
    await button(/^Cancel$/).tap();await expectScreen('Play');
    await returned();
    const repeat=await choose();assert.equal(repeat.cost,cost);
    await repeat.confirm.tap();await expectScreen('Play');
    assert.equal(host.sheet().slots[0],left-1);
    const paid=structuredClone(host.state());
    await resume();assert.deepEqual(host.state(),paid);
  }
  try{
    await cold();await tap('new');await tap(actor==='hero'?'wizard':'fighter');
    if(actor==='ally')await tap('switch-ally');
    await tap('tab-spells');
    const book=at('pick-class-book-5'),prepared=at('pick-class-prepared-2');
    await book.selectOption('mage-armor');await prepared.selectOption('mage-armor');
    await at('pick-class-prepared-3').selectOption('burning-hands');
    await tap('save-draft');await back('New');await cold();
    await tap('new');await tap('resume-draft');await expectScreen('Hero');
    assert.equal(await at('switch-'+actor).getAttribute('aria-pressed'),'true');
    assert.equal(await prepared.inputValue(),'mage-armor');
    await tap('preview');await expectScreen('Review');
    const revise=at('revise-'+actor+'-spells');
    await revise.tap();await jump('creation-spells',prepared);
    await back('Review');await jump('creation-return',revise);
    assert.match(await at('sheet-'+actor).innerText(),/Mage Armor/);
    await back('Hero');assert.equal(await prepared.inputValue(),'mage-armor');
    await tap('preview');await tap('start');await expectScreen('Play');
    await tap('action-0');await expectScreen('Growth');
    const pick=at('growth-spell-prepared-4');
    await pick.selectOption('false-life');
    await tap('growth-review');await expectScreen('GrowthReview');
    assert.match(await page.locator('.gr-shell').innerText(),/Prepared after a long rest[\s\S]*False Life/);
    await jump('preparation-review',page.getByText('Prepared after a long rest',{exact:true}));
    await back('Growth');assert.equal(await pick.inputValue(),'false-life');
    await jump('preparation-return',pick);
    await back('Play');assert.equal(host.sheet().level,1);
    await tap('action-0');await tap('growth-cancel');await expectScreen('Play');
    await tap('action-0');await pick.selectOption('false-life');await tap('growth-review');
    await tap('growth-confirm');await expectScreen('Play');await resume();
    assert(host.sheet().nextPrepared.includes('false-life')&&!host.sheet().prepared.includes('false-life'));
    await tap('journal');await expectScreen('Journal');
    const slots=page.getByText(/Slots remaining/);
    assert.match(await slots.innerText(),/Level 1 · 3 \/ 3/);
    await jump('sheet-spells',slots);await back('Play');await jump('sheet-return',at('journal'));
    await cast('field',/^Mage Armor/,3,page.locator('details.cp-powers'));
    assert.equal(host.state().buffs[0].target,actor);
    host.battle();await resume();
    await cast('combat',/^Magic Missile/,2);
    assert.equal(host.state().fight.hp[0],188);
    await button(/^End turn/).tap();await button(/^Confirm · End turn/).tap();await expectScreen('Play');
    assert.equal(host.state().fight.reaction.k,actor);
    const hp=host.sheet().hp;
    await cast('reaction',/^Shield · Reaction/,1);
    assert.equal(host.sheet().hp,hp);assert(!host.state().fight.reaction);
    await tap('journal');await expectScreen('Journal');
    assert.match(await slots.innerText(),/Level 1 · 0 \/ 3/);
    await back('Play');
    host.board();await resume();
    await cast('board',/^Burning Hands to /,2,page.locator('details.cp-targets').filter({hasText:'Burning Hands'}));
    assert.deepEqual(host.log().commits,['advance','mage-armor','missile','end','shield','burning-hands']);
    console.log('PASS',width,height,actor,host.log().resumes,'resumes',Object.keys(shots).length,'screens');
    return {width,height,actor,steps,...host.log(),shots};
  }finally{await page.close()}
}

(async()=>{
  if(record)fs.mkdirSync(output,{recursive:true});
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'spell-phone-')),file=path.join(dir,'client.html');
  const html=assemble(),runs=[];
  let browser;
  try{
    fs.writeFileSync(file,html);
    browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-gpu']});
    for(const width of [320,390])for(const actor of ['hero','ally'])
      runs.push(await walk(browser,pathToFileURL(file).href,width,actor));
    if(record)fs.writeFileSync(path.join(output,'flows.json'),JSON.stringify({
      client:sha(html),test:sha(fs.readFileSync(__filename)),chromium:browser.version(),runs},null,2)+'\n');
  }finally{
    await browser?.close();
    if(fs.existsSync(file))fs.unlinkSync(file);
    fs.rmdirSync(dir);
  }
})().catch(e=>{console.error(e);process.exitCode=1});
