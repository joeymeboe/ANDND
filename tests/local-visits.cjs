'use strict';
// Optional local-only test. Use a fresh context per prepared area. No trace,
// screenshot, video, filename, book string, save, exception or ID is logged.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path');
const {pathToFileURL}=require('node:url'),{createHash}=require('node:crypto');
const check=x=>{if(!x)throw Error('Mismatch')};
let phase='launch',n=0;
(async()=>{
 const html=path.resolve('ANDND-Play.html'),hash=()=>createHash('sha256').update(fs.readFileSync(html)).digest('hex');
 const expected=fs.readFileSync('evidence/interactive-dm/candidate.sha256','utf8').split(' ')[0];
 check(hash()===expected);
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
   args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-networking']});
 try{
  let crossings=0;
  check(process.argv.length>2);
  for(const arg of process.argv.slice(2)){
    phase='document';const f=fs.realpathSync(arg);
    check(f.startsWith(fs.realpathSync('private/campaigns')+'/stage')&&f.endsWith('.andnd'));
    const data=fs.readFileSync(f);check(data.length<524288);
    const p=await browser.newPage({isMobile:true,hasTouch:true,offline:true,viewport:n%2?{width:844,height:390}:{width:360,height:740}});
    let issues=0;
    p.on('pageerror',()=>++issues);
    p.on('request',r=>{if(!/^(data|file|blob):/.test(r.url()))++issues});
    p.setDefaultTimeout(45000);
    const tap=id=>p.locator('#'+id).tap();
    const screen=name=>p.waitForFunction(n=>AreaUI.screen===n,name);
    const read=()=>p.evaluate(()=>Area.hash(Area.canonical(AreaUI.vault.current)));
    const preserve=()=>p.evaluate(()=>Area.hash(Area.canonical([AreaUI.vault.data.slots[0],
      localStorage.getItem(BellSave.key+'.0'),localStorage.getItem(BellSave.key+'.1')])));
    const pick=async()=>{
       const next=p.waitForEvent('filechooser');await tap('areaImport');
       await(await next).setFiles({name:'fixture.json',mimeType:'application/json',buffer:data});
       await screen('preview');
    };
    phase='isolate';await p.goto(pathToFileURL(html).href);await tap('beginQuest');await tap('pause');await tap('adventures');
    await tap('ferry');await tap('areaMenu');await tap('areaHome');const before=await preserve();
    phase='preview';await pick();await tap('areaCancel');await screen('shelf');check(await preserve()===before);
    await pick();await tap('acceptArea');await screen('read');check(await preserve()===before);
    phase='actor';await tap('actor-ally');await tap('areaAsk');await tap('look');await screen('read');
    check(await p.evaluate(()=>{const b=AreaUI.vault.current;
       return b.play.actor==='ally'&&b.play.tick===0&&!b.play.pending&&b.play.rolls.length===0&&b.play.revision===2}));
    phase='travel';
    if(await p.locator('#areaGroup').count())await tap('areaGroup');
    const index=await p.evaluate(()=>{const b=AreaUI.vault.current;return AreaPlay.options(b.area,b.play)
       .findIndex(x=>x.verb==='go'&&b.area.routes.some(r=>r.id===x.id&&r.back))});
    if(index>=0){
      await tap('choice-'+index);
      const back=await p.evaluate(()=>{const b=AreaUI.vault.current,id=b.play.history.at(-1).action.id;
        return AreaPlay.options(b.area,b.play).findIndex(x=>x.verb==='go'&&x.id===id)});
      check(back>=0);await tap('choice-'+back);crossings+=2;
      check(await p.evaluate(()=>{const b=AreaUI.vault.current;return b.play.at.ally===b.area.entry&&b.play.at.hero===b.area.entry}));
    }
    phase='cold';const h=await read();await p.reload();await screen('read');
    check(await read()===h&&await preserve()===before&&issues===0);
    await p.close();++n;
  }
  check(hash()===expected);
  console.log('PASS',n,'isolated local imports, interrupted previews, two player views, free question,',crossings,'directed movements and cold resumes. No changes to public plays or external requests.');
  console.log('HTML SHA-256',expected);
 }finally{await browser.close()}
})().catch(()=>{console.error('Stopped in phase',phase,'after',n,'completed cases. Details withheld.');process.exitCode=1});
