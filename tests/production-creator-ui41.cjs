// One local, single-document game in disposable offline mobile contexts.
// No shared folder, provider, real campaign, imported file, user profile or build.
'use strict';
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL,fileURLToPath}=require('node:url');
const {chromium}=require('playwright'),{isDeepStrictEqual:equal}=require('node:util');
const root=path.resolve(__dirname,'..');
let stage='document';
const check=ok=>{if(!ok)throw Error('Creator check failed')};
function documentURL(){
 const source=process.env.CREATOR_HTML;
 const target=fs.realpathSync(source?(source.startsWith('file:')?fileURLToPath(source):path.resolve(source)):
   path.join(root,'ANDND-Play.html'));
 check(!target.startsWith(path.join(root,'private')+path.sep)&&/\.html$/i.test(target));
 if(!source){
   const html=fs.readFileSync(target,'utf8');
   const files=['campaign-app.js','session-ui.js','characters.js','campaign.css','creator.css'];
   if(fs.existsSync(path.join(root,'game/creator-ui.js')))files.push('creator-ui.js');
   for(const name of files){
     const src=fs.readFileSync(path.join(root,'game',name),'utf8');
     check(src.split('__APP_VERSION__').every(piece=>html.includes(piece)));
   }
 }
 return pathToFileURL(target).href;
}

// Replace both storage objects before any game script runs. Track every
// write, including values a later screen might clear.
function memoryOnly(){
 const writes=[];
 window.creatorChecks={writes,requests:[],pairings:0,linked:false,failures:[]};
 for(const api of ['localStorage','sessionStorage']){
   const store=Object.create(null);
   Object.defineProperties(store,{
     length:{get:()=>Object.keys(store).length},
     key:{value:i=>Object.keys(store)[i]??null},
     getItem:{value:k=>Object.hasOwn(store,k)?store[k]:null},
     setItem:{value:(k,v)=>{
       if(creatorChecks.noSpace&&k==='andnd.campaign.bookmarks.1')throw new DOMException('Full','QuotaExceededError');
       writes.push(String(v));store[k]=String(v);
     }},
     removeItem:{value:k=>{delete store[k]}},
     clear:{value:()=>{for(const k of Object.keys(store))delete store[k]}}
   });
   Object.defineProperty(window,api,{value:store});
 }
}
function boot(large){
 const mock=window.creatorChecks;
 Object.assign(DMConnect,{
   available:true,linked:()=>mock.linked,recovery:()=>null,close:()=>false,
   disconnect:()=>{mock.linked=false},
   show({review}){
     if(typeof review!=='function'||mock.review)mock.failures.push('pair');
     mock.pairings++;mock.review=review;
   },
   async play(req,signal){
     if(req.op!=='new'||!mock.linked||signal.aborted)mock.failures.push('request');
     mock.requests.push(structuredClone(req));
     const a=Characters.creator.members(req.draft).ally,p=Characters.profile(a);
     const sheet={level:1,hp:a.hp,max:p.maxHp,ac:p.ac,scores:a.scores,languages:p.languages,
       background:a.background,speed:p.speed*5,tools:a.cls==='rogue'?['Thieves’ tools']:[],
       skills:p.trained.map(k=>k+' '+p.skills[k]+(a.expertise.includes(k)?' · Expertise':'')),
       equipment:a.inventory.filter(i=>i.equipped).map(i=>i.name),
       prepared:a.prepared.map(s=>s.replaceAll('-',' ')),slots:a.slots};
     return {revision:0,stamp:'0'.repeat(64),actor:'ally',name:a.name,role:a.cls,sheet,
       place:'Camp',text:'Ready',actions:[],bag:[],facts:[],journal:[],frame:null,chart:null};
   }
 });
 if(large){
   document.getElementById('areaSettings').click();
   document.getElementById('toggle-large').click();
   document.getElementById('areaBack').click();
 }
}
// Run separately when the shared catalog changes. Replay only public drafts
// through the rendered controls, without opening a host or starting a game.
async function catalog(browser,url){
 stage='public choices';
 const rows=JSON.parse(fs.readFileSync(path.join(root,'evidence/production/01/options41.json'),'utf8'));
 const p=await browser.newPage({offline:true,isMobile:true,hasTouch:true,viewport:{width:320,height:568}});
 const errors=[];
 p.on('pageerror',()=>errors.push('script'));
 p.on('request',r=>{if(r.url()!==url&&!/^(data|blob):/.test(r.url()))errors.push('request')});
 try{
   await p.addInitScript(memoryOnly);
   await p.goto(url);await p.evaluate(boot,false);
   check(await p.evaluate(()=>CampaignApp.screen==='sessionHome'));
   const report=await p.evaluate(rows=>{
     const at=id=>document.getElementById('session-'+id),click=id=>at(id).click();
     const back=()=>document.getElementById('areaBack').click();
     const check=ok=>{if(!ok)throw Error('field mismatch')};
     const select=(key,value)=>{
       const node=at(key);
       check([...node.options].some(o=>o.value===value&&!o.disabled));
       if(node.value!==value){
         node.value=value;node.dispatchEvent(new Event('change',{bubbles:true}));
       }
       check(at(key).value===value);
     };
     const cls=Object.keys(Characters.creator.classes);
     const panel=()=>document.querySelector('#areaRoot .ar-page');
     const fits=()=>check(panel().scrollWidth<=panel().clientWidth+1);
     let verified=0,reversed=0,single=0,pairs=0;
     for(const [option,d] of Object.entries(rows)){
       const [role,kind,value]=option.split('/');
       check(role===d.cls&&(Array.isArray(d[kind])?d[kind][0]:d[kind])===value);
       click('new');click(role);
       const fields={background:d.background,language:d.language};
       if(at('kit'))fields.kit=d.kit;
       const names={skills:'skill',prepared:'spell',expertise:'expertise'};
       for(const [key,base] of Object.entries(names))d[key].forEach((x,i)=>{fields[base+i]=x});
       const load=()=>{for(const [k,v] of Object.entries(fields))select(k,v)};
       const verify=()=>{for(const [k,v] of Object.entries(fields))check(at(k).value===v)};
       load();verify();fits();
       const field=names[kind]?names[kind]+'0':kind;
       if(!at(field)){
         check(kind==='kit'&&Object.keys(Characters.creator.options(d).kits).length===1&&
            panel().textContent.includes(Characters.creator.options(d).kits[d.kit]));
         single++;
       }else{
         const other=[...at(field).options].find(o=>!o.disabled&&o.value!==value);
         check(other);select(field,other.value);select(field,value);load();verify();reversed++;
       }
       click('preview');fits();
       const sheet=at('sheet-hero').textContent,actor=Characters.creator.actor(d),profile=Characters.profile(actor);
       check(at('pair')&&sheet.includes(actor.hp+' HP')&&sheet.includes('AC '+profile.ac)&&
         sheet.includes(d.language)&&actor.inventory.every(i=>sheet.includes(i.name))&&
         profile.trained.every(t=>sheet.includes(t+' '+(profile.skills[t]>0?'+':'')+profile.skills[t])));
       back();verify();back();back();verified++;
     }
     for(const hero of cls)for(const ally of cls){
       click('new');click(hero);click('preview');click('edit-ally');
       if(hero==='wizard'&&ally==='wizard'){
         check(at('class').querySelector('option[value=wizard]').disabled);
       }else{
         select('class',ally);
         at('name').value='Lark';at('name').dispatchEvent(new Event('input',{bubbles:true}));
       }
       back();
       if(hero!=='wizard'||ally!=='wizard'){
         check(at('pair')&&at('sheet-ally').textContent.includes('Lark')&&
           at('sheet-ally').textContent.includes(Characters.creator.classes[ally]));
         pairs++;
       }
       back();back();back();
     }
     click('new');click('fighter');click('abilities');select('method','manual');
     at('base-cha').value='';at('base-cha').dispatchEvent(new Event('input',{bubbles:true}));
     back();click('preview');
     check(CampaignApp.screen==='sessionHero'&&at('error').textContent&&!at('pair')&&!at('start'));
     click('abilities');check(at('base-cha').value==='');
     at('base-cha').value='12';at('base-cha').dispatchEvent(new Event('input',{bubbles:true}));
     click('done');click('preview');check(at('pair'));
     check(!creatorChecks.requests.length&&!creatorChecks.pairings&&!creatorChecks.failures.length);
     return {verified,reversed,single,pairs};
   },rows);
   check(!errors.length&&report.verified===Object.keys(rows).length&&report.pairs===8);
   console.log('PASS 320x568',report.verified,'public catalog cases,',report.reversed,'reversals,',
     report.single,'fixed kits,',report.pairs,'party pairs, blocked second wizard, interrupted manual repair, zero submissions');
 }finally{await p.close()}
}
async function run(browser,url,width,height,large){
 stage='open '+width;
 const p=await browser.newPage({offline:true,isMobile:true,hasTouch:true,viewport:{width,height}});
 p.setDefaultTimeout(6500);
 const errors=[];
 p.on('pageerror',()=>errors.push('script'));
 p.on('request',r=>{if(r.url()!==url&&!/^(data|blob):/.test(r.url()))errors.push('request')});
 await p.addInitScript(memoryOnly);
 await p.goto(url);
 await p.evaluate(boot,large);
 const field=id=>p.locator('#session-'+id);
 const value=id=>field(id).inputValue();
 const select=(id,v)=>field(id).selectOption(v);
 const tap=id=>field(id).tap();
 const back=()=>p.locator('#areaBack').tap();
 async function screen(expected){
   stage=width+' '+expected;
   await p.waitForFunction(name=>CampaignApp.screen===name,expected);
   check(!errors.length&&await p.evaluate(()=>{
     const page=document.querySelector('#areaRoot .ar-page');
     if(!page||page.scrollWidth>page.clientWidth+1)return false;
     return [...page.querySelectorAll('button,select,input:not([type=hidden])')].every(el=>{
       if(!el.getClientRects().length)return true;
       const r=el.getBoundingClientRect();
       return r.left>=-1&&r.right<=innerWidth+1&&r.width>=44&&r.height>=44;
     });
   }));
 }
 async function editor(){
   return p.evaluate(()=>Object.fromEntries([...document.querySelectorAll('#areaRoot input,#areaRoot select')]
     .filter(el=>el.id.startsWith('session-')).map(el=>[el.id,el.value])));
 }
 async function swap(a,b){
   const x=await value(a),y=await value(b);
   check(x!==y);await select(a,y);check(await value(a)===y&&await value(b)===x);
 }
 async function preview(){await tap('preview');await screen('sessionReview')}
 async function openNew(){await tap('new');await screen('sessionNew')}
 async function refuse(id){
   const button=field(id);
   if(await button.isEnabled())await button.tap();
   check(await button.isDisabled()||!!(await field('error').innerText()).trim());
   check(await p.evaluate(()=>!creatorChecks.pairings&&!creatorChecks.requests.length));
 }
 async function handoff(wire,edited=null){
   stage=width+' mock pairing';
   check(await p.evaluate(()=>!creatorChecks.requests.length&&!creatorChecks.pairings));
   await tap('pair');
   check(await p.evaluate(()=>{
     const m=creatorChecks,review=m.review;
     if(m.pairings!==1||!review||m.requests.length)return false;
     m.linked=true;m.review=null;review();return true;
   }));
   await screen('sessionReview');
   if(width===320){
     stage='local reservation failure';
     await p.evaluate(()=>{creatorChecks.noSpace=true});
     await tap('start');await screen('sessionReview');
     check((await field('error').textContent()).includes('bookmark')&&
       (await field('sheet-hero').textContent()).includes('Aster')&&
       await p.evaluate(()=>!creatorChecks.requests.length));
     await p.evaluate(()=>{creatorChecks.noSpace=false});
   }
   await tap('start');await screen('sessionPlay');
   check(await p.evaluate(({wire,width,edited})=>{
     const m=creatorChecks,r=m.requests[0];
     if(m.requests.length!==1||r.op!=='new'||r.width!==width||!r.draft||m.failures.length)return false;
     const {hero,ally}=Characters.creator.members(r.draft);
     if(wire)return Area.canonical(r.draft)===wire;
     const {wizard,rogue,rolled}=edited;
     const same=(choices,form,id)=>choices.every((s,i)=>s===form['session-'+id+i]);
     return hero.name==='Vesper'&&hero.cls==='wizard'&&same(hero.prepared,wizard,'spell')&&
       ally.name==='Kestrel'&&ally.cls==='rogue'&&ally.language===rogue['session-language']&&
       same(ally.skills,rogue,'skill')&&same(ally.expertise,rogue,'expertise')&&
       ally.ability.method==='roll'&&Area.canonical(ally.ability.rolls)===Area.canonical(rolled.dice)&&
       Characters.abilities.every((k,i)=>ally.ability.base[k]===rolled.base[i]);
   },{wire,width,edited}));
   await tap('journal');await screen('sessionJournal');
   const journal=await p.locator('.ar-page').innerText();
   check(journal.includes('Speed 30 ft')&&journal.includes('STR ')&&journal.includes('Common')&&
      (width===320?journal.includes('Detect Magic (book only)'):
        journal.includes('Thieves’ tools')&&journal.includes('Expertise')&&journal.includes('Thieves’ Cant')));
   await back();await screen('sessionPlay');
 }
 try{
   await screen('sessionHome');await openNew();
   check(await p.evaluate(flag=>document.getElementById('areaRoot').classList.contains('ar-large')===flag,large));
   if(width===320){
     await tap('fighter');await screen('sessionHero');
     stage='fighter quick choices';
     await field('name').fill('Aster');await select('kit','great');await select('background','Scholar');
     check(await value('name')==='Aster'&&await value('kit')==='great');
     stage='chain mail and expanded training';
     await select('background','Soldier');
     check((await p.locator('.cr-section').innerText()).includes('Athletics and Intimidation')&&
       !await field('skill0').locator('option[value=Athletics]').count());
     await tap('abilities');await select('method','manual');await field('base-str').fill('11');await tap('done');
     check((await p.locator('.cr-reduced').innerText()).includes('Speed 20 ft'));
     await tap('abilities');await select('method','standard');await tap('done');
     check(!await p.locator('.cr-reduced').count());await select('background','Scholar');
     await swap('skill0','skill1');
     const draft=await editor();
     stage='class list and re-entry';
     await select('class','wizard');await preview();
     check((await field('sheet-ally').textContent()).includes('Fighter'));await back();
     await select('class','rogue');await back();await screen('sessionNew');
     await tap('rogue');check(await value('class')==='rogue'&&await value('name')==='Aster');
     await back();await tap('fighter');check(equal(await editor(),draft));
     const expected=await p.evaluate(()=>{
       const K=Characters.creator,get=k=>document.getElementById('session-'+k).value;
       const h={...K.defaults('fighter'),name:get('name'),background:get('background'),kit:get('kit'),
         skills:[get('skill0'),get('skill1')],language:get('language')};
       const a=K.defaults('wizard'),actor=K.actor(h,'hero'),profile=Characters.profile(actor);
       return {wire:Area.canonical(K.party(h,a)),hp:actor.hp,ac:profile.ac,ally:a.name};
     });
     await field('name').fill(expected.ally);await preview();
     check(!!(await field('error').textContent())&&!await field('pair').count()&&!await field('start').count());
     await back();await screen('sessionHero');
     await field('name').fill('Aster');await preview();
     const text=await field('sheet-hero').textContent();
     check(text.includes('Aster')&&text.includes(expected.hp+' HP')&&text.includes('AC '+expected.ac)&&
       text.includes('Greatsword')&&text.includes('Scholar')&&(await field('sheet-ally').textContent()).includes(expected.ally));
     await back();await screen('sessionHero');check(equal(await editor(),draft));
     await preview();await handoff(expected.wire);
     stage='Bell Lane draft';
     await tap('home');await screen('sessionHome');
     await p.evaluate(()=>{
       const config={id:'bell',revision:1,level:5,classes:['wizard'],capacity:2,packs:[]};
       const body={config,draft:{...Characters.defaults('wizard'),name:'Briar'},pack:null};
       localStorage.setItem('andnd.player.build.bell.1',JSON.stringify({body,digest:Area.hash(Area.canonical(body))}));
     });
     await openNew();await tap('draft');await screen('sessionHero');
     check(await value('name')==='Briar');
     await field('name').fill('Edited');await back();await screen('sessionNew');await back();await screen('sessionHome');
     await openNew();await tap('draft');await screen('sessionHero');
     check(await value('name')==='Briar'&&await p.evaluate(()=>PartyLedger.loadDraft().draft.name==='Briar'));
   }else{
     await tap('wizard');await screen('sessionHero');
     stage='wizard assignments';
     check((await field('spell0').locator('option[value=identify]').innerText()).includes('book only'));
     await tap('abilities');await select('method','manual');await field('base-int').fill('8');
     await tap('done');check(await p.locator('select[id^=session-spell]').count()===1);
     await tap('abilities');await select('method','standard');await tap('done');
     check(await p.locator('select[id^=session-spell]').count()===4);
     await field('name').fill('Vesper');await swap('spell0','spell1');
     const wizard=await editor();
     await preview();await tap('edit-ally');await screen('sessionHero');
     stage='companion class and expertise';
     check(await value('class')==='fighter'&&await field('class').locator('option[value=wizard]').evaluate(o=>o.disabled));
     await field('class').press('ArrowDown');
     check(await value('class')!=='wizard');
     if(await value('class')!=='fighter')await select('class','fighter');
     await select('kit','great');await field('name').fill('Sorrel');await select('class','rogue');
     await field('name').fill('Kestrel');await swap('skill0','skill1');await swap('expertise0','expertise1');
     const language=await field('language').evaluate(el=>[...el.options].find(o=>o.value!==el.value&&!o.disabled)?.value);
     check(language);await select('language',language);
     const rogue=await editor();
     await select('class','fighter');check(await value('kit')==='great'&&await value('name')==='Kestrel');
     await select('class','rogue');check(equal(await editor(),rogue));
     await tap('abilities');await screen('sessionAbilities');
     stage='standard and point buy';
     check(await value('method')==='standard');await swap('base-str','base-dex');
     await select('method','point');await screen('sessionAbilities');
     const budget=await field('remaining').innerText();
     check(budget.includes('27')&&await field('less-str').isDisabled());
     await tap('more-str');check((await field('remaining').innerText()).includes('26'));
     await tap('less-str');
     check((await field('remaining').innerText())===budget);
     stage='manual validation';
     await select('method','manual');await field('base-str').fill('2');await refuse('done');
     await field('base-str').fill('14');await back();await screen('sessionHero');
     await tap('abilities');await screen('sessionAbilities');
     check(await value('method')==='manual'&&await value('base-str')==='14');
     stage='retained rolls';
     await select('method','roll');
     check(!await field('base-str').count()&&!await field('done').count());
     await tap('roll');
     const rolls=()=>p.evaluate(()=>({
       base:[...document.querySelectorAll('select[id^=session-base-]')].map(el=>Number(el.value)),
       dice:[...document.querySelectorAll('.cr-rolls li')].map(li=>
         [...li.querySelectorAll('s,span')].map(el=>Number(el.textContent)))
     }));
     const rolled=await rolls();
     check(rolled.base.length===6&&rolled.dice.length===6&&rolled.dice.every((dice,i)=>
       dice.length===4&&dice.every(n=>n>=1&&n<=6)&&dice.reduce((a,b)=>a+b,0)-Math.min(...dice)===rolled.base[i]));
     await select('method','standard');await select('method','roll');check(equal(await rolls(),rolled));
     await tap('done');await screen('sessionHero');await select('class','fighter');
     await tap('abilities');await select('method','roll');
     check(equal(rolled,await rolls())&&!await field('roll').count());
     await back();await select('class','rogue');await tap('abilities');await screen('sessionAbilities');
     check(equal(rolled,await rolls()));await back();await screen('sessionHero');await preview();
     await tap('edit-hero');await screen('sessionHero');check(equal(await editor(),wizard));
     await preview();await tap('edit-ally');await screen('sessionHero');
     check(equal(await editor(),rogue));await preview();
     const text=await p.locator('.ar-page').textContent();
     check(text.includes('Vesper')&&text.includes('Kestrel'));
     await handoff(null,{wizard,rogue,rolled});
   }
   stage=width+' storage';
   check(!errors.length&&await p.evaluate(()=>!creatorChecks.failures.length&&
     !creatorChecks.writes.some(v=>/Aster|Vesper|Sorrel|Kestrel|Edited/.test(v))&&!localStorage.getItem('andnd.area.v1.0')&&!localStorage.getItem('andnd.area.v1.1')));
   console.log('PASS',width+'x'+height,large?'large':'normal',width===320?
     'quick fighter, training, chain speed, re-entry, duplicate names, local reservation failure, exact mock start, journal and saved draft isolation':
     'wizard preparation limits, book-only labels, companion swaps, rogue expertise and language, four ability methods, retained dice, mock start and journal');
 }finally{await p.close()}
}
(async()=>{
 const url=documentURL();
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
   args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
   if(process.argv.includes('--catalog'))await catalog(browser,url);
   else{await run(browser,url,320,568,false);await run(browser,url,390,844,true)}
 }
 finally{await browser.close()}
})().catch(error=>{
 const lines=String(error.stack).match(/production-creator-ui41\.cjs:\d+/g)||[];
 console.error('HOLD',stage,lines.slice(0,3).join(' '));process.exitCode=1;
});
