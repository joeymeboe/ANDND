'use strict';
// Exercise the ordinary growth editor with a generated, uncommitted review.
// No phone, host connection, saved campaign or provider.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
function source(){
 let text=read('game/growth-ui.js');
 if(text.includes('function deferred(e,f)'))return text;
 const patch=read('evidence/production/spells/overnight/prep-live/editor.patch');
 for(const hunk of patch.split(/^@@ .*?@@\n/m).slice(1)){
   const lines=hunk.match(/[^\n]*\n/g);
   const take=skip=>lines.filter(line=>line[0]!==skip).map(line=>line.slice(1)).join('');
   const old=take('+');assert.equal(text.split(old).length,2);
   text=text.replace(old,()=>take('-'));
 }
 return text;
}
const modules=['area','spell-data','dm-rules','player-content','characters','creator-origins',
 'tarocchi-deck44','pugilist44','mastermind44','expanded-classes44','advancement44',
 'creator-classes','creator-gear','creator-rules','creator-martial43','creator-caster43',
 'creator-spells43','creator-growth43','house-choices43'];
const rules=modules.map(k=>read('game/'+k+'.js')).join('\n;');
function bridge(){
 const DMConnect={close:()=>false};
 function CampaignUI(ui){
   const editor=GrowthEditor(ui),H=Characters.house43,K=H.creator;
   ui.settings().large=innerWidth===320;
   const actor=innerWidth===320?'hero':'ally',draft=K.defaults('cleric');
   const a=K.actor(draft,actor),step={level:2,picks:H.level(a,2).picks};
   const v={actor,sheet:{level:2},advance:{draft,advances:[step]}};
   window.sent=[];
   const home=()=>ui.show('sessionPlay',ui.page('Sheet',ui.button('session-level','Level up')),null);
   window.launch=(heldSpells=[])=>editor.open({...v,advance:{...v.advance,heldSpells}},
     x=>window.sent.push(x),home);
   return {home,cleanup(){},back:()=>false,act:key=>key==='level'?launch():editor.act(key)};
 }
 return {DMConnect,CampaignUI};
}
async function run(browser,width){
 const page=await browser.newPage({offline:true,viewport:{width,height:width===320?568:844},hasTouch:true,isMobile:true});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>errors.push(r.url()));
 page.setDefaultTimeout(2500);
 const at=id=>page.locator('#session-'+id),form=i=>at('growth-spell-prepared-'+i);
 await page.setContent('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+
   read('game/campaign.css')+read('game/growth.css')+'</style><div id="areaRoot"></div><template id="campaignSky"></template>');
 await page.addScriptTag({content:rules+'\n;'+source()+'\n;const {DMConnect,CampaignUI}=('+bridge.toString()+')();\n'+read('game/campaign-app.js')});
 await at('level').tap();
 assert.deepEqual(errors,[]);
 assert.match(await page.locator('.gr-shell').innerText(),/To prepare Aid and Prayer of Healing/);
 const options=['aid','prayer-of-healing'];
 for(const [i,id] of options.entries()){
   const opt=form(i).locator('option[value="'+id+'"]');
   assert.match(await opt.textContent(),/Long rest/);
   if(!await opt.evaluate(o=>o.disabled))await form(i).selectOption(id);
   assert(await page.locator('option[value="'+id+'"]:checked').count()===1);
 }
 await at('growth-review').tap();
 const row=label=>page.locator('dl div').filter({has:page.getByText(label,{exact:true})}).innerText();
 assert.doesNotMatch(await row('Prepared now'),/\bAid\b|Prayer of Healing/);
 assert.match(await row('Prepared now'),/Lesser Restoration/);
 assert.match(await row('Require a long rest to prepare'),/Aid.*Prayer of Healing/);
 assert.doesNotMatch(await row('New spells'),/\bAid\b|Prayer of Healing/);
 assert(await page.locator('.ar-page').evaluate(p=>p.scrollWidth<=p.clientWidth+1));
 await page.locator('#areaBack').tap();
 assert.match(await page.locator('.gr-shell').innerText(),/To prepare Aid/);
 await at('growth-cancel').tap();
 assert.deepEqual(await page.evaluate(()=>sent),[]);
 await page.evaluate(()=>launch(['aid','prayer-of-healing']));
 assert.doesNotMatch(await page.locator('.gr-shell').innerText(),/To prepare Aid/);
 for(const id of options){
   const actual=await form(0).locator('option[value="'+id+'"]').evaluate(o=>[o.disabled,o.textContent]);
   assert(actual[0]&&actual[1].includes('Unavailable'),JSON.stringify(actual));
 }
 assert.deepEqual(errors,[]);
 await page.close();
 return {width,review:true,back:true,held:true};
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-gpu','--disable-background-networking']});
 try{console.log(JSON.stringify([await run(browser,320),await run(browser,390)]))}
 finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
