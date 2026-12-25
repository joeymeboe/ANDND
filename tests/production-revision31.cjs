// Disposable browser profile and a locally reviewed class. Do not print
// any draft, save, pack, input document or party ID.
'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const {createHash}=require('node:crypto');
const html=path.resolve(process.argv[2]||'ANDND-Play.html');
const read=f=>fs.readFileSync(f,'utf8'),sha=s=>createHash('sha256').update(s).digest('hex');
let phase='source';
async function run(){
  const body=read(html),file=read('game/area-ui.js');
  a(body.includes(file.replace('__AREA_VERSION__',body.match(/ANDND · ([\d.]+)/)[1])));
  console.log('Isolated HTML SHA-256',sha(body));console.log('Adventure UI SHA-256',sha(file));
  const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
    args:['--mute-audio','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-networking']});
  try{
    const p=await browser.newPage({offline:true,isMobile:true,hasTouch:true,viewport:{width:320,height:568}});
    p.setDefaultTimeout(10000);
    const errors=[];
    p.on('request',r=>{if(!/^(file|blob|data):/.test(r.url()))errors.push('external')});
    p.on('pageerror',()=>errors.push('page'));
    const tap=id=>p.tap('#'+id);
    const screen=name=>p.waitForFunction(expected=>AreaUI.screen===expected,name);
    const home=async()=>{await tap('areaMenu');await tap('areaHome');await screen('shelf')};
    const rows=()=>p.evaluate(()=>[0,1].map(i=>Area.hash(localStorage.getItem(AreaStore.key+'.'+i)||'')));
    const upload=async text=>{
      const [chooser]=await Promise.all([p.waitForEvent('filechooser'),tap('areaImport')]);
      await chooser.setFiles({name:'example.andnd',mimeType:'application/json',buffer:Buffer.from(text)});
    };
    const info=()=>p.evaluate(()=>{
      const v=AreaStore.open();
      return {generation:v.revision,active:v.data.slots.indexOf(v.current),books:v.data.slots.map(b=>{
        AreaStore.inspect(b,true);
        return {digest:Area.hash(Area.canonical(b)),board:Area.hash(Area.canonical(b.board)),
          build:Area.hash(Area.canonical(b.play.partyBuild??null)),area:b.area.revision,
          id:Area.hash(b.play.play),decisions:b.play.revision,actor:b.play.actor};
      })};
    });
    phase='prepare neighboring plays';
    await p.goto(pathToFileURL(html).href);
    await tap('adventures');await screen('shelf');
    const samples=await p.evaluate(raw=>{
      const pack=PlayerContent.read(raw),pin=PartyLedger.pin(pack);
      const story={...LockhouseStory,campaign:'trial-31',encounter:{at:LockhouseStory.entry,
        label:'Enter the lockhouse',map:LockhouseMap,victoryFact:'power-restored'}};
      const document=(revision,packs=[pin])=>Area.pack({...story,revision,title:'Test '+revision,
        heroes:{classes:[pack.id],packs}});
      const a=Area.read(document(1)),v=AreaUI.vault;
      const slot=name=>{
        const build={...Characters.defaults(pack.id,pack),kit:'unarmed-dungeon-dice-carpenter',name};
        const b=AreaStore.fresh(a,build);
        b.play=AreaPlay.step(a,b.play,AreaPlay.request(a,b.play,{verb:'talk',id:'ivo'}));
        b.board=Square.create(a.encounter.map,b.play.seed,build.cls,build);
        return AreaStore.inspect(b,true);
      };
      const first=slot('Iris'),other=slot('Oak');
      const d=AreaStore.add(AreaStore.add(v.data,first),other,'shelf');
      v.commit({...d,active:first.play.play});
      return {approved:document(2),excluded:document(2,[]),later:document(3)};
    },read('private/player-content/Pugilist-3.5.json'));
    await p.reload();await screen('shelf');
    const first=await info(),before=await rows();
    a.equal(first.books.length,2);a.equal(first.active,0);
    phase='permission and cancellation';
    await upload(samples.excluded);
    await p.getByText(/Cannot use this file/).waitFor();
    a.deepEqual(await rows(),before);
    await upload(samples.approved);await screen('preview');
    a.match(await p.locator('#areaRoot').innerText(),/Iris · Revision 1 → 2/);
    a.match(await p.locator('#acceptArea').innerText(),/Save as a separate play/i);
    a.deepEqual(await rows(),before);
    await tap('areaCancel');await screen('shelf');
    a.deepEqual(await rows(),before);
    await upload(samples.approved);await screen('preview');await p.reload();await screen('shelf');
    a.deepEqual(await rows(),before);
    phase='confirm once';
    await upload(samples.approved);await screen('preview');
    await tap('acceptArea');await screen('read');
    await p.reload();await screen('read');
    const after=await info();
    a.equal(after.active,2);a.equal(after.books.length,3);
    a.equal(after.generation,first.generation+1);
    a.deepEqual(after.books.slice(0,2),first.books);
    const revised=after.books[2];
    a.equal(revised.area,2);a.notEqual(revised.id,first.books[0].id);
    for(const k of ['build','board','decisions','actor'])a.equal(revised[k],first.books[0][k]);
    console.log('PASS disabled permission, cancel and interrupted preview preserved both generations. Explicit confirmation added one independent play in one commit. Board, selected build, actor and decisions matched.');
    phase='return to unchanged original';
    await home();await tap('resume-0');await screen('read');await p.reload();await screen('read');
    const back=await info();a.equal(back.active,0);a.deepEqual(back.books,after.books);
    await home();
    const stable=await rows();
    await upload(samples.approved);await p.getByText(/Already imported/).waitFor();
    a.deepEqual(await rows(),stable);
    phase='full vault';
    await p.evaluate(()=>{
      const v=AreaUI.vault;
      let data=v.data;
      while(data.slots.length<12)data=AreaStore.add(data,AreaStore.fresh(Area.read(FerryData)),'shelf');
      v.commit({...data,active:v.current.play.play});
    });
    const full=await rows();
    await upload(samples.later);
    await p.getByText(/All 12 plays/).waitFor();
    a.equal(await p.locator('#acceptArea').count(),0);
    a.deepEqual(await rows(),full);a.deepEqual(errors,[]);
    console.log('PASS rollback by opening the original. Neighbor unchanged. Duplicate revision and full vault both refused with no writes. No external requests or page errors.');
  }finally{await browser.close()}
}
run().catch(e=>{
  const lines=e.stack?.split('\n').filter(line=>line.includes('production-revision31.cjs:')).map(line=>line.match(/cjs:(\d+)/)?.[1]);
  console.error('FAIL',phase,e.name,lines);process.exitCode=1;
});
