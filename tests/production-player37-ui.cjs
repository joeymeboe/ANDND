// Bridge an earned rehearsal build to the game's actual Restore save control.
// A disposable browser gets only the selected starter, never the source pages.
'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const {newRun}=require('../campaign/player37-play.cjs');
const {digest}=require('../campaign/rules-expansion/record.cjs');
let phase='build';
async function main(){
  const {api,s:initial}=newRun(754);
  let s=initial;
  function step(kind,fields={}){
    s=api.send(s,{kind,request:'cmd-'+s.revision,prior:s.head,...fields});
  }
  for(let n=1;n<=5;n++){
    const options=n===1?{background:'Traveler',skills:['Acrobatics','Athletics'],kit:'unarmed'}:
      n===3?{club:7}:n===4?{gains:['wis','con']}:{};
    step('advance',{options});
    if(n<5){step('choose',{id:'lift'});step('confirm')}
  }
  a.equal(s.stop,4);
  const file=path.resolve(process.env.GAME_HTML||'ANDND-Play.html');
  const hash=digest(fs.readFileSync(file));
  const water=fs.readFileSync('examples/High-Water.andnd','utf8');
  const raw=await api.portable(s,water,'Kit');
  const draft=api.draft(s,water,'Kit');
  phase='browser';
  const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
    args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const p=await browser.newPage({offline:true,isMobile:true,hasTouch:true,viewport:{width:360,height:780}});
    let errors=0;
    p.on('pageerror',()=>errors++);
    p.on('request',r=>{if(!/^(file|data|blob):/.test(r.url()))errors++});
    p.setDefaultTimeout(7000);
    const screen=name=>p.waitForFunction(n=>AreaUI.screen===n,name);
    const tap=id=>p.locator('#'+id).tap();
    const choose=async(id,name,text)=>{
      const [picker]=await Promise.all([p.waitForEvent('filechooser'),tap(id)]);
      await picker.setFiles({name,mimeType:'application/json',buffer:Buffer.from(text)});
    };
    const slots=()=>p.evaluate(()=>AreaUI.vault.data.slots);
    phase='shelf';
    await p.goto(pathToFileURL(file).href);
    await p.locator('#opening').waitFor({state:'hidden'});
    if(await p.locator('#areaLane').isVisible())await tap('areaLane');
    await tap('beginQuest');await tap('pause');await tap('adventures');await screen('shelf');
    const original=await slots();
    phase='missing adventure';
    await choose('areaRestore','Kit.json',raw);
    await p.getByText(/Import the matching adventure/).waitFor();
    a.deepEqual(await slots(),original);
    phase='import adventure';
    await choose('areaImport','High-Water.andnd',water);
    await tap('acceptArea');await screen('read');
    await tap('areaMenu');await tap('areaHome');await screen('shelf');
    const first=await slots();a.equal(first.length,original.length+1);
    phase='restore starter';
    await choose('areaRestore','Kit.json',raw);await screen('read');
    const restored=await slots();
    a.deepEqual(restored.slice(0,-1),first);
    const starter=restored.at(-1);
    a.equal(starter.play.revision,0);a.deepEqual(starter.play.partyBuild,draft);
    a.equal(starter.board,null);
    phase='talk and enter';
    await p.locator('.ar-list button').filter({hasText:'Talk to Ivo'}).tap();
    await tap('areaBoard');await screen('board');
    const before=await slots(),board=before.at(-1).board;
    a.deepEqual(before.slice(0,-1),first);
    a.deepEqual(board.heroBuild,draft);a.equal(board.actors.hero.name,'Kit');
    a.equal(board.actors.hero.level,5);a.equal(board.actors.hero.hp,api.view(s).maxHp);
    phase='cold reload';
    await p.reload();await screen('board');a.deepEqual(await slots(),before);
    a.equal(errors,0);a.equal(digest(fs.readFileSync(file)),hash);
    console.log('PASS 360×780 offline file chooser. Missing edition preserved the shelf. High Water import, separate starter, dialogue, map and cold reload preserved both slots.');
    console.log('HTML SHA-256',hash);
  }finally{await browser.close()}
}
main().catch(e=>{console.error('FAIL',phase,e.name);process.exitCode=1});
