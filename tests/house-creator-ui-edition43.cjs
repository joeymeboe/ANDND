// Offline Android-sized creator handshake. Only a throwaway /tmp client,
// synthetic drafts and an in-process fake receiver can enter this test.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {bridge,out,url}=require('./house-creator-ui43.cjs');
const examples=path.join(__dirname,'../evidence/production/death-house');
const party=JSON.parse(fs.readFileSync(path.join(examples,'party43.json'),'utf8'));
const legacy='andnd.campaign.creator.draft.1',slot='andnd.campaign.creator.draft.2';
const bookmark='andnd.campaign.bookmarks.1',prior='andnd.player.build.bell.1';
const dummy='a'.repeat(32),trace=[];
let phase='',current;
const key=(field,i=0)=>'pick-'+field+'-'+i;
async function setup(browser,width){
 const height=width===320?568:844,large=width===320;
 const p=current=await browser.newPage({viewport:{width,height},offline:true,isMobile:true,hasTouch:true});
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.on('request',r=>{if(r.url()!==url&&!/^(data|blob):/.test(r.url()))errors.push('external')});
 p.setDefaultTimeout(2800);
 await p.addInitScript(bridge,large);
 const field=id=>p.locator('#session-'+id),value=id=>field(id).inputValue();
 const tap=id=>field(id).tap(),change=(id,v)=>field(id).selectOption(v),fill=(id,v)=>field(id).fill(v);
 const back=()=>p.evaluate(()=>window.briarBack());
 const read=id=>p.evaluate(id=>localStorage.getItem(id),id);
 const focus=async id=>assert.equal(await p.evaluate(()=>document.activeElement.id),'session-'+id);
 async function load(){
   await p.goto(url);
   assert(await p.evaluate(()=>Characters.creator2?.enabled===true),'Load the editor-enabled scratch build');
   await p.evaluate(({bookmark,legacy,prior,dummy})=>{
     window.prepareOffline();
     const K=Characters.creator2;
     window.harness.rolls=window.harness.funds=0;
     // These deterministic dice remove random weight failures and count rerolls.
     const rolls=[[6,5,4,2],[2,3,4,6],[2,4,6,4],[1,1,1,6],[5,1,3,4],[3,3,2,4]];
     Characters.creator2=Object.freeze({...K,
       rollAbilities(){harness.rolls++;return {method:'roll',rolls:structuredClone(rolls),base:{str:15,dex:13,con:14,int:8,wis:12,cha:10}}},
       rollFunds(cls){harness.funds++;return Object.fromEntries(Object.keys(K.rollFunds(cls)).map(k=>[k,['3']]))}});
     if(localStorage.getItem(bookmark)===null){
       localStorage.setItem(bookmark,JSON.stringify([dummy]));
       localStorage.setItem(legacy,'untouched earlier draft');
       localStorage.setItem(prior,'untouched earlier blueprint');
     }
   },{bookmark,legacy,prior,dummy});
   assert.deepEqual(errors,[]);await tap('new');
 }
 async function verify(label,screen='sessionHero'){
   phase=width+' '+label;
   const sample=await p.evaluate(()=>{
     const area=document.querySelector('.ar-page'),nodes=[...area.querySelectorAll('button,input,select,textarea')],issues=[];
     if(area.scrollWidth>area.clientWidth+1)issues.push('horizontal overflow');
     for(const node of nodes){
       const r=node.getBoundingClientRect();
       if(!node.getClientRects().length)continue;
       if(r.width<44||r.height<44||r.left < -1||r.right>innerWidth+1)issues.push(node.id);
     }
     const action=area.querySelector('#session-preview,#session-pair,#session-start,#session-done');
     if(action){
       const r=action.getBoundingClientRect();
       if(r.top<0||r.bottom>innerHeight+1||!action.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))
         issues.push('unreachable '+action.id);
     }
     return {screen:CampaignApp.screen,issues,focus:document.activeElement.id,role:area.querySelector('.cr-members [aria-pressed=true]')?.id,
       tab:area.querySelector('.cr-tabs [aria-pressed=true]')?.id,
       values:Object.fromEntries(nodes.filter(x=>x.matches('input,select,textarea')).map(el=>[el.id.replace('session-',''),el.value])),
       corrections:[...area.querySelectorAll('.cr-notice button')].map(el=>el.textContent)};
   });
   assert.deepEqual(errors,[]);assert.equal(sample.screen,screen);assert.deepEqual(sample.issues,[]);
   trace.push({width,height,large,label,...sample});return sample;
 }
 async function shot(name){
   await p.evaluate(async()=>{await document.fonts.ready;document.querySelector('.ar-page').scrollTop=0});
   await p.screenshot({path:path.join(out,'creator-ui43-'+width+'-'+name+'.png')});
 }
 async function unchanged(){
   assert.equal(await read(legacy),'untouched earlier draft');
   assert.equal(await read(prior),'untouched earlier blueprint');
   assert.equal(await read(bookmark),JSON.stringify([dummy]));
   assert.equal(await p.evaluate(()=>harness.starts.length),0);
 }
 await load();
 return {p,width,field,value,tap,change,fill,back,read,focus,load,verify,shot,unchanged};
}
async function matrix(t){
 const {p,verify,shot}=t;
 await verify('Class picker','sessionNew');await shot('picker');
 const results=await p.evaluate(()=>{
   const K=Characters.creator2,click=k=>document.getElementById('session-'+k).click();
   const get=k=>document.getElementById('session-'+k);
   const faults=[],seen=[];
   for(const cls of Object.keys(K.classes)){
     click(cls);
     const visible=new Set(),tabs=[...document.querySelectorAll('.cr-tabs button')].map(el=>el.id.slice(8));
     for(const section of tabs){
       if(section==='tab-scores')continue;
       click(section);
       const page=document.querySelector('.ar-page');
       if(page.scrollWidth>page.clientWidth+1)faults.push('overflow '+cls+' '+section);
       for(const el of page.querySelectorAll('[id^=session-pick-]')){
         const r=el.getBoundingClientRect();
         if(r.width<44||r.height<44||r.left < -1||r.right>innerWidth+1)faults.push(el.id);
         visible.add(el.id.slice(13));
       }
     }
     click('tab-build');
     const vals={};
     // A deliberate class change keeps the original role's scores and background.
     // Compare the actual, carried draft, not an unrelated quick default.
     click('save-draft');
     if(get('replace-draft'))click('replace-draft');
     const draft=JSON.parse(localStorage.getItem('andnd.campaign.creator.draft.2')).body.hero.value;
     if(draft.cls!==cls)faults.push('class '+cls);
     for(const f of K.options(draft).fields){
       vals[f.id]=f.count;
       for(let i=0;i<f.count;i++)if(!visible.delete(f.id+'-'+i))faults.push(cls+' missing '+f.id+'-'+i);
     }
     if(visible.size)faults.push('extra '+[...visible].join(' '));
     seen.push({cls,tabs,counts:vals});
     window.briarBack();
   }
   return {seen,faults};
 });
 assert.deepEqual(results.faults,[]);assert.equal(results.seen.length,12);
 trace.push({width:t.width,matrix:results.seen});
 await verify('All class tabs','sessionNew');
 const bad=await p.evaluate(slot=>{
   const old=JSON.parse(localStorage.getItem(slot));old.body.hero.value.cls='unavailable';
   const damaged=JSON.stringify(old);localStorage.setItem(slot,damaged);return damaged;
 },slot);
 await t.load();
 assert.equal(await t.field('resume-draft').count(),0);
 assert.match(await p.locator('.cr-shell').innerText(),/could not read/);
 assert.equal(await t.read(slot),bad);await t.unchanged();
 console.log('PASS',t.width,'all 12 classes, visible tabs, exact field counts, touch targets');
}
async function transitions(t){
 const {p,width,field,value,tap,change,fill,back,focus,verify,load,read,shot,unchanged}=t;
 await tap('fighter');await verify('Fighter');await shot('build');
 assert.equal(await field('tab-spells').count(),0);
 await change('background','GuildArtisan');await change(key('bg-variant'),'GuildMerchant');
 await change(key('bg-trade'),'language');await verify('Variant language option');
 assert.equal(await field(key('bg-languages',1)).count(),1);
 await change('background','Soldier');assert.equal(await field(key('bg-variant')).count(),0);
 await change('origin','Half-Elf');await change(key('origin-abilities'),'con');
 await tap('tab-scores');assert.equal(await field('bonus-con').innerText(),'+1');await back();
 await change('origin','Human');await change(key('origin-language'),'Elvish');
 await change('origin','Elf');await verify('Elf gains a cantrip and the replacement language');
 await focus('origin');assert.equal(await value(key('origin-language')),'Dwarvish');
 await tap('check-'+key('origin-language'));await focus(key('origin-language'));
 await change(key('origin-language'),'Giant');
 await change(key('origin-subrace'),'Wood');await verify('Wood Elf');
 assert.equal(await field(key('origin-cantrip')).count(),0);assert.equal(await field('tab-spells').count(),0);
 assert.match(await p.locator('.cr-vitals').innerText(),/35 ft/);
 await change(key('origin-subrace'),'High');await change(key('origin-cantrip'),'light');
 await change('background','Soldier');await change(key('bg-plan'),'custom');
 await change(key('bg-language-count'),'1');await verify('Custom training, one tool and one language');
 assert.equal(await field(key('bg-tools',1)).count(),0);
 await change(key('bg-tools'),'brewer');await change(key('bg-languages'),'Gnomish');
 await tap('tab-skills');await verify('Fighter choices');
 const overlap=await value(key('class-skills'));
 await change(key('bg-skills'),overlap);
 const corrected=await verify('Class skill overlap');
 assert(corrected.corrections.some(q=>q.includes('Class skills changed because')));
 await tap('check-'+key('class-skills'));await focus(key('class-skills'));
 assert.notEqual(await value(key('class-skills')),overlap);
 await change(key('class-style'),'dueling');
 await tap('tab-build');await change('class','cleric');await tap('tab-skills');
 await change(key('class-subclass'),'knowledge');await verify('Knowledge domain');
 assert.equal(await field(key('class-knowledge',1)).count(),1);
 await change(key('class-subclass'),'life');
 assert.equal(await field(key('class-knowledge')).count(),0);
 await tap('tab-spells');await verify('Cleric cantrips and eligible prepared spells');
 assert.match(await p.locator('.cr-shell').innerText(),/Always prepared/i);
 await tap('tab-build');await change('class','wizard');
 await tap('tab-spells');await verify('Wizard spellbook');
 assert.equal(await field(key('class-book',5)).count(),1);
 assert.equal(await field(key('class-book',6)).count(),0);
 await change(key('class-book'),'sleep');await verify('Prepared selection repaired after replacing a book spell');
 assert.notEqual(await value(key('class-prepared')),'magic-missile');
 await tap('tab-scores');await verify('Standard with racial modifiers','sessionAbilities');
 await change('method','point');await tap('more-str');await verify('Point buy','sessionAbilities');await shot('scores');
 await change('method','roll');await tap('roll');
 await verify('Six rolled scores','sessionAbilities');
 const dice=()=>p.locator('.cr-rolls li').allTextContents(),rows=await dice();assert.equal(rows.length,6);
 await change('method','manual');await fill('base-int','18');await tap('done');
 await verify('High Intelligence allows more prepared spells');
 assert.equal(await field(key('class-prepared',4)).count(),1);
 await tap('tab-scores');await change('method','point');assert.equal(await field('base-str').innerText(),'9');
 await change('method','roll');assert.deepEqual(await dice(),rows);await tap('done');
 assert.equal(await field(key('class-prepared',1)).count(),0);
 await tap('tab-build');await change('class','fighter');
 await tap('tab-scores');assert.deepEqual(await dice(),rows);await back();await focus('tab-scores');
 await tap('tab-skills');assert.equal(await value(key('class-style')),'dueling');
 await tap('tab-gear');
 await p.locator('.cr-included > summary').first().tap();
 await p.locator('.cr-included .cr-included > summary').first().tap();
 assert.match(await p.locator('.cr-included').first().innerText(),/Rations/);
 await change(key('gear-armor'),'leather');await verify('Lighter kit');
 await change(key('gear-mode'),'funds');await tap('roll-funds');
 const funds=await verify('Rolled funds');
 for(let i=1;i<=5;i++)assert.equal(funds.values[key('gear-die-'+i)],'3');
 await change(key('gear-buy-1'),'club');await verify('Purchase and remaining gold');
 assert.match(await p.locator('.cr-speed').innerText(),/149 gp 9 sp/);
 await change(key('gear-mode'),'kit');await change(key('gear-mode'),'funds');
 assert.equal(await value(key('gear-die-1')),'3');
 await tap('tab-story');await change(key('note-alignment'),'NG');
 await fill(key('note-bonds'),'The bridge');await fill(key('note-flaws'),'<plain>');
 await tap('preview');await verify('Invalid note','sessionReview');
 assert.equal(await field('pair').count(),0);
 await tap('fix-hero');await focus(key('note-flaws'));await fill(key('note-flaws'),'Too trusting');
 await tap('tab-build');await fill('name','Ivy');await tap('switch-ally');await fill('name','IVY');
 await tap('preview');await verify('Duplicate names','sessionReview');
 assert.equal(await field('pair').count(),0);
 await tap('fix-ally');await focus('name');await fill('name','Brook');
 await tap('tab-gear');await change(key('gear-pack'),'explorer');
 await tap('tab-scores');await change('method','manual');await fill('base-str','3');await tap('done');
 await tap('preview');await verify('Overweight companion','sessionReview');
 assert.equal(await field('pair').count(),0);await tap('fix-ally');await focus(key('gear-mode'));
 await tap('tab-scores');await fill('base-str','');await tap('done');
 await focus('base-str');await back();await verify('Interrupted scores');
 await unchanged();assert.equal(await read(slot),null);
 await tap('save-draft');
 const saved=await read(slot);assert(saved,'Incomplete party must survive a restart');
 const body=JSON.parse(saved).body;assert.equal(body.who,'ally');assert(body.ally.unfinished);
 assert.equal(body.hero.value.picks['note-bonds'][0],'The bridge');
 assert.equal(body.hero.value.picks['bg-tools'][0],'brewer');
 assert.equal(body.hero.value.picks['bg-languages'][0],'Gnomish');
 assert.equal(body.hero.value.picks['origin-cantrip'][0],'light');
 assert.deepEqual(await p.evaluate(()=>[harness.rolls,harness.funds]),[1,1]);
 await load();await tap('resume-draft');
 assert.equal((await verify('Restored companion')).role,'session-switch-ally');
 await tap('preview');await verify('Unfinished score refusal','sessionReview');assert.equal(await field('pair').count(),0);
 await tap('fix-ally');await focus('base-str');assert.equal(await value('base-str'),'');await fill('base-str','12');await tap('done');
 await tap('edit-ally');
 await tap('switch-hero');await tap('tab-scores');assert.deepEqual(await dice(),rows);await tap('done');
 await tap('tab-gear');assert.equal(await value(key('gear-die-2')),'3');
 await tap('preview');await verify('Restored party review','sessionReview');
 await tap('revise-hero-scores');assert.deepEqual(await dice(),rows);await back();await focus('revise-hero-scores');
 await tap('pair');await back();assert.equal(await p.evaluate(()=>harness.modal),false);
 await verify('Link canceled','sessionReview');await unchanged();
 await tap('pair');await p.evaluate(()=>harness.reject());await verify('Link failed','sessionReview');await unchanged();
 assert.match(await field('error').textContent(),/unavailable/);
 await tap('pair');await p.evaluate(()=>harness.accept());
 // A refusal to save the bookmark must prevent any request and preserve edits.
 await p.evaluate(bookmark=>{
   const save=Storage.prototype.setItem;
   Storage.prototype.setItem=function(k,v){if(k===bookmark)throw Error('full');return save.call(this,k,v)};
   harness.restore=()=>{Storage.prototype.setItem=save};
 },bookmark);
 await tap('start');await verify('Bookmark storage failure','sessionReview');await unchanged();
 assert.match(await field('error').textContent(),/bookmark/);await p.evaluate(()=>harness.restore());
 assert.equal(await read(slot),saved);assert.deepEqual(await p.evaluate(()=>[harness.rolls,harness.funds]),[0,0]);
 await tap('start');await verify('Started after correction','sessionPlay');
 const starts=await p.evaluate(()=>harness.starts);
 body.ally.methods.manual.base.str=12;
 assert.equal(starts.length,1);assert.deepEqual(starts[0],{...body.hero.value,ally:{...body.ally.value,ability:body.ally.methods.manual}});
 assert.equal(await read(slot),saved);
 console.log('PASS',width,'dependent controls, corrections, grants, score methods, gold, load, notes, restart and refused link');
}
async function fixture(t){
 const {p,width,field,tap,change,fill,value,focus,verify,read,load,shot,back,unchanged}=t;
 const {draft,expected,revision}=party;
 const {ally,...hero}=draft;
 await tap(hero.cls);
 await fill('name','Alternate');
 await change(key('origin-language'),'Dwarvish');await change(key('origin-language'),hero.picks['origin-language'][0]);
 await fill('name',hero.name);
 await tap('switch-ally');await change('class',ally.cls);await change('background',ally.background);
 await fill('name',hero.name);await tap('preview');await verify('Fixture duplicate name','sessionReview');
 assert.equal(await field('pair').count(),0);await tap('fix-ally');await focus('name');await fill('name',ally.name);
 await tap('tab-scores');
 for(const [k,v] of Object.entries(ally.ability.base))if(await value('base-'+k)!==String(v))await change('base-'+k,String(v));
 await tap('done');
 await tap('tab-skills');
 for(const id of ['class-skills','class-expertise']){
   for(const [i,v] of ally.picks[id].entries())if(await value(key(id,i))!==v)await change(key(id,i),v);
 }
 await verify('Fixture skills and expertise');
 await tap('tab-gear');
 for(const [id,[v]] of Object.entries(ally.picks))if(id.startsWith('gear-')&&await value(key(id))!==v)await change(key(id),v);
 await verify('Fixture kit');
 await tap('preview');await verify('Fixture corrected party','sessionReview');
 await tap('save-draft');const saved=await read(slot);
 assert(saved);const body=JSON.parse(saved).body;
 assert.deepEqual(body.hero.value,hero);assert.deepEqual(body.ally.value,ally);
 await load();await tap('resume-draft');await verify('Fixture restart');
 await tap('preview');await verify('Fixture review','sessionReview');await shot('party');
 const visible=await p.evaluate(()=>Object.fromEntries(['hero','ally'].map(role=>{
   const root=document.getElementById('session-sheet-'+role);
   return [role,{name:root.querySelector('h2').innerText,vitals:root.querySelector('.cr-vitals').innerText,
     scores:Object.fromEntries([...root.querySelectorAll('.cr-stats div')].map(row=>[row.querySelector('span').innerText.toLowerCase(),Number(row.querySelector('strong').innerText)])),
     fields:Object.fromEntries([...root.querySelectorAll('.cr-line')].map(row=>[row.querySelector('dt').innerText,row.querySelector('dd').innerText])),
     gear:root.querySelector('.cr-speed').innerText}];
 })));
 const signed=v=>v>0?'+'+v:String(v);
 for(const role of ['hero','ally']){
   const sheet=visible[role],e=expected[role];
   assert.equal(sheet.name,role==='hero'?hero.name:ally.name);
   assert.deepEqual(sheet.scores,e.scores);
   for(const v of [e.maxHp+' HP','AC '+e.ac,e.speed*5+' ft','Initiative '+signed(e.initiative)])assert(sheet.vitals.includes(v),v);
   for(const [k,v] of Object.entries(e.saves))assert(sheet.fields['Saving throws'].includes(k.toUpperCase()+' '+signed(v)));
   for(const name of e.trained)assert(sheet.fields.Skills.includes(name));
   for(const name of e.expertise)assert(sheet.fields.Expertise.includes(name));
   assert(sheet.fields.Attack.includes(e.weapon+' '+signed(e.attack)));
   assert(sheet.fields.Attack.includes(signed(e.damage)+' damage'));
   if(role==='hero')assert.equal(sheet.fields['Class features'].match(/Fighting Style/g)?.length,1);
   assert(sheet.gear.includes(e.load+' / ')&&sheet.gear.includes(e.copper/100+' gp'));
   assert.equal(sheet.fields['Level 1 slots'],undefined);assert.deepEqual(e.slots,[0,0,0]);
 }
 await p.evaluate(()=>document.getElementById('session-sheet-ally').scrollIntoView({block:'start'}));
 await p.screenshot({path:path.join(out,'creator-ui43-'+width+'-companion.png')});
 await tap('pair');await back();await unchanged();
 await tap('pair');await p.evaluate(()=>harness.accept());await unchanged();
 await tap('start');await verify('Fixture mock start','sessionPlay');
 const requests=await p.evaluate(()=>harness.starts);
 assert.equal(requests.length,1);assert.deepEqual(requests[0],draft);
 assert.equal(await read(slot),saved);
 assert.equal(JSON.parse(await read(bookmark))[0],dummy);
 fs.writeFileSync(path.join(out,'creator-ui43-'+width+'-party.json'),JSON.stringify({revision,visible,requests},null,2)+'\n');
 console.log('PASS',width,revision,'Rowan and Vale, all reference sheet values, restart, canceled link, one exact choice-only request');
}
async function casters(t){
 const {p,width,field,tap,change,fill,verify,back,focus,read,load,unchanged}=t;
 await tap('wizard');await change('origin','Gnome');await change(key('origin-subrace'),'Rock');
 await tap('tab-spells');await change(key('class-book'),'sleep');await change(key('class-prepared'),'sleep');
 const spells=await verify('Gnome Wizard spells');
 await tap('switch-ally');await change('class','wizard');await fill('name','Bran');await change('origin','Elf');
 await change('background','Sage');await tap('tab-spells');await change(key('class-book'),'alarm');
 const second=await verify('Elf Wizard spells');
 assert.notDeepEqual(spells.values,second.values);
 await tap('preview');await verify('Two Wizards','sessionReview');
 await tap('revise-hero-spells');assert.deepEqual((await verify('First caster retained')).values,spells.values);
 await back();await focus('revise-hero-spells');await tap('revise-ally-spells');
 assert.deepEqual((await verify('Second caster retained')).values,second.values);
 await tap('save-draft');const original=await read(slot);assert(original);
 await tap('tab-story');await fill(key('note-bonds'),'Chosen family');
 await tap('save-draft');await tap('cancel-save');await focus('save-draft');
 assert.equal(await read(slot),original);
 await load();await tap('resume-draft');assert.deepEqual((await verify('Restored spells')).values,second.values);
 await tap('preview');await verify('Restored two Wizards','sessionReview');
 assert.equal(await field('pair').count(),1);
 await unchanged();await tap('pair');await p.evaluate(()=>harness.accept());await tap('start');
 const starts=await p.evaluate(()=>harness.starts),b=JSON.parse(original).body;
 assert.deepEqual(starts,[{...b.hero.value,ally:b.ally.value}]);
 console.log('PASS',width,'two non-Human Wizards, separate spells, explicit save cancellation and exact start');
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium'});
 try{
   for(const width of [320,390]){
     const t=await setup(browser,width);await matrix(t);await t.p.close();
     for(const test of [transitions,fixture,casters]){const edit=await setup(browser,width);await test(edit);await edit.p.close()}
   }
   fs.writeFileSync(path.join(out,'creator-ui43-extended.json'),JSON.stringify(trace,null,2)+'\n');
 }catch(e){
   if(current&&!current.isClosed()){
     console.error('HOLD',phase,await current.evaluate(()=>document.querySelector('.ar-page')?.innerText.slice(0,240)));
     await current.screenshot({path:path.join(out,'creator-ui43-hold.png')});
   }
   throw e;
 }finally{await browser.close()}
})().catch(e=>{console.error(e.stack.slice(0,1100));process.exitCode=1});
