// In-process transport only. No network, pairing, saved player data or screenshots.
'use strict';
const {chromium}=require('playwright');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {pathToFileURL}=require('node:url'),assert=require('node:assert/strict');
const {assemble}=require('../game/build.cjs'),{openPlaytest}=require('../campaign/session-desktop40.cjs');
(async()=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'classes-client44-'));
 const file=path.join(tmp,'ANDND-Play.html'),url=pathToFileURL(file).href;
 let host,client,stage='assemble',view;
 try{
   fs.writeFileSync(file,assemble());
   const bundle=require('node:child_process').spawnSync(process.execPath,[require.resolve('./quest-bundle.cjs')],{cwd:tmp});
   assert.equal(bundle.status,0,'Bundle rejected');
   stage='connect';
   host=openPlaytest(tmp);
   client=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-gpu']});
   const page=await client.newPage({viewport:{width:320,height:568},offline:true,isMobile:true,hasTouch:true});
   let issues=0;
   page.on('pageerror',()=>issues++);
   page.on('request',r=>{if(r.url()!==url&&!/^(blob|data):/.test(r.url()))issues++});
   page.setDefaultTimeout(4800);
   await page.exposeFunction('localChoice',cmd=>{
     view=host.handle(cmd);
     assert(!/"(?:rng|initialSeed|deck|discard|partyBuild)"\s*:/.test(JSON.stringify(view)));
     return view;
   });
   await page.goto(url);
   await page.evaluate(()=>Object.assign(DMConnect,{available:true,linked:()=>true,play:q=>window.localChoice(q)})&&true);
   const tap=k=>page.locator('#session-'+k).tap();
   const play=async n=>page.waitForFunction(rev=>CampaignApp.screen==='sessionPlay'&&window.received===rev,n);
   await page.evaluate(()=>{const transport=DMConnect.play;DMConnect.play=async q=>{
     const result=await transport(q);window.received=result.revision;return result;
   }});
   const choose=async re=>{
     const i=view.actions.findIndex(a=>re.test(a.label));assert(i>=0,'Missing offer');
     const n=view.revision+1;
     await tap('action-'+i);await play(n);
     assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   };
   stage='new party';
   await tap('new');await tap('tarocchi');await tap('switch-ally');await tap('tab-build');
   await page.locator('#session-class').selectOption('pugilist');await tap('preview');await tap('start');await play(0);
   assert.equal(view.role,'tarocchi');
   stage='draw';
   await page.locator('.cp-powers summary').tap();
   await choose(/^Draw 5/);assert(view.pending);await choose(/^Confirm/);
   stage='inspect hand';
   await choose(/Play or discard/);assert(!view.pending);await choose(/^Return to hand/);assert(!view.pending);
   await choose(/Play or discard/);await choose(/^Light · Action/);assert(view.pending);
   stage='pay and switch';
   await choose(/^Confirm/);assert.equal(view.actions.filter(x=>/Play or discard/.test(x.label)).length,4);
   await choose(/^Control /);assert.equal(view.role,'pugilist');
   assert.equal(issues,0);
   console.log('PASS assembled 320 × 568 client and real local reader · party, paid cast, hand controls, actor switch, bundle boundaries');
 }catch{throw Error('Redacted local client check failed at '+stage)}
 finally{await client?.close();host?.close();fs.rmSync(tmp,{recursive:true,force:true})}
})();
