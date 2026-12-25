// Rest at Post Road Watch, using the actual offline reader in a disposable
// browser. The in-memory lead-in mirrors production-camp26.cjs through 57 s.
'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {pathToFileURL}=require('node:url'),{createHash}=require('node:crypto'),{chromium}=require('playwright');
const {Area:A,AreaPlay:P,AreaStore:V,Square:S,Characters:C}=require('../campaign/game-runtime.cjs');
const {engage,memory}=require('../campaign/autoplay-linked.cjs');
const file=path.resolve(process.argv[2]||process.env.GAME_HTML||'ANDND-Play.html'),html=fs.readFileSync(file,'utf8');
const hash=x=>createHash('sha256').update(x).digest('hex');
const read=f=>fs.readFileSync(path.resolve(__dirname,'..',f),'utf8');
function journey(){
 const version=read('android/AndroidManifest.xml').match(/android:versionName="([0-9.]+)"/)[1];
 for(const k of ['area','area-play','area-store','square','tactics','characters','area-ui'])
   a(html.includes(read('game/'+k+'.js').replace('__AREA_VERSION__',version)),'Build differs from '+k+' source');
 const area=A.read(read('examples/Post-Road-Watch.andnd')),map=area.encounter.map;
 const build={...C.defaults('wizard'),name:'Rowan'},v=V.open(memory());
 const play=P.create(area,{play:'6'.repeat(24),seed:7,rng:2,partyBuild:build});
 v.commit(V.add(v.data,{area,play,board:null,draft:''}));
 const act=(verb,id)=>v.send(P.request(area,v.current.play,id?{verb,id}:{verb}));
 act('group');act('inspect','north.watch');act('take','north.ticket');act('go','north.climb');
 act('go','link.2');act('cancel');act('go','link.2');act('confirm');act('go','south.path');
 const board=S.create(map,v.current.play.seed,build.cls,build);
 v.commit(V.update(v.data,{...v.current,board},'board'));
 const r={get slot(){return v.current},get board(){return v.current.board},
   send(command){
     const next=S.step(map,this.board,{...command,revision:this.board.revision});
     v.commit(V.update(v.data,V.advanceBoard(this.slot,next),'board'));
   }};
 const cross=id=>{r.send({kind:'passage',id});if(r.board.walk)r.send({kind:'finish'})};
 a.equal(engage(r),'victory');cross('enter');r.send({kind:'take'});
 if(r.board.walk)r.send({kind:'finish'});
 cross('ascend');a.equal(engage(r),'victory');cross('descend');cross('leave');
 a.equal(r.board.encounters,2);a(S.complete(map,r.board));a.equal(r.slot.play.elapsed,57);
 a(r.slot.play.cleared);a.notDeepEqual(r.board.actors.hero.slots,board.actors.hero.slots);
 v.commit({...v.data,mode:'read'});V.inspect(r.slot,true);
 return v.data;
}
(async()=>{
 const prepared=journey(),start=prepared.slots[0];
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
   args:['--mute-audio','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
   const p=await browser.newPage({hasTouch:true,isMobile:true,offline:true,viewport:{width:360,height:780}});
   p.setDefaultTimeout(6500);
   const errors=[];
   p.on('pageerror',e=>errors.push(e.message));
   p.on('request',r=>{if(!/^(file|blob|data):/.test(r.url()))errors.push('unexpected request')});
   console.log('Offline 360x780 Chromium '+browser.version()+' · HTML SHA-256 '+hash(html));
   await p.goto(pathToFileURL(file).href);
   await p.locator('#opening').waitFor({state:'hidden'});
   // Import once via the game's real vault writer. All subsequent actions
   // use screen taps. Each reload reads solely from this profile's disk.
   await p.evaluate(data=>{const v=AreaStore.open();if(v.data.slots.length)throw Error('Expected empty test profile');v.commit(data)},prepared);
   const live=()=>p.evaluate(()=>AreaUI.vault.current);
   const cold=async before=>{
     await p.reload();await p.waitForFunction(()=>AreaUI.screen==='read');
     a.deepEqual(await live(),before);
     a.equal(await p.evaluate(()=>AreaUI.vault.recovered),false);
     a.deepEqual(errors,[]);
   };
   const choices=p.locator('#areaRoot [data-area^="choice-"]');
   const text=()=>p.locator('#areaRoot').innerText();
   const tap=async re=>{
     const button=choices.filter({hasText:re});a.equal(await button.count(),1,'Expected '+re+' among '+(await choices.allInnerTexts()).join(' / '));
     const revision=(await live()).play.revision;
     await button.tap();const next=await live();
     a.equal(next.play.revision,revision+1,'One tap must commit one command');
     a.deepEqual(errors,[]);return next;
   };
   await cold(start);
   console.log('PASS Post Road Watch · 45 s lift plus 12 s in two victories, 57 s elapsed. Rest options presented after reload.');
   const short=await tap(/^Short rest/);
   a.equal(short.play.pending.action.id,'short');a.equal(short.play.elapsed,57);
   a.match(await text(),/No Hit Dice spent/);
   const cancelled=await tap(/^Cancel$/);
   a(!cancelled.play.pending);a.equal(cancelled.play.elapsed,57);a.deepEqual(cancelled.board,start.board);
   const preview=await tap(/^Long rest/);
   a.equal(preview.play.pending.action.id,'long');a.equal(preview.play.elapsed,57);a.deepEqual(preview.board,start.board);
   await cold(preview);
   a.match(await text(),/Confirm your choice/i);a.equal(await choices.count(),2);
   a.match(await text(),/Ends concentration/);
   console.log('PASS Short rest preview and Cancel preserved board and clock. Long rest preview showed 8 hours, HP, daily resources and concentration cost and survived reload.');
   const interrupted=await tap(/^Long rest.*8 hours.*Restore HP and daily resources/s);
   a.equal(interrupted.play.elapsed,60);a.equal(interrupted.play.trip.left,28797);
   a.equal(interrupted.board.history.at(-1).seconds,3);a.deepEqual(interrupted.board.actors,start.board.actors);
   a.deepEqual(interrupted.play.scheduled.map(e=>e.id),['bell','merchant']);
   await cold(interrupted);
   a.match(await text(),/Rest interrupted/i);
   a.equal(await choices.count(),2);a.match(await text(),/Stop resting.*no recovery/);
   a.equal(await p.locator('#actor-hero,#actor-ally,#areaAsk,#areaBoard,#areaGroup').count(),0);
   console.log('PASS Confirm → interruption at 60 s. No premature healing. Reload preserved 28,797 s remaining and offered only Continue or Stop for the rest.');
   const completed=await tap(/^Continue resting.*28797/);
   a.equal(completed.play.elapsed,28857);a.equal(completed.play.lastLong,28857);
   a.equal(completed.board.lastLong,28857);a(!completed.play.trip&&!completed.play.pending);
   for(const id of start.board.members)a.deepEqual(completed.board.actors[id],C.longRest(start.board.actors[id]));
   a.deepEqual(completed.play.scheduled.map(e=>e.id),['bell','merchant','change']);
   a.equal(completed.board.history.filter(h=>h.kind==='camp').length,1);
   await cold(completed);
   a.match(await text(),/Long rest complete/i);
   a.equal(await choices.filter({hasText:/Long rest|Continue resting|Stop resting/}).count(),0);
   a.equal(await choices.filter({hasText:/Short rest/}).count(),1);
   a.deepEqual(errors,[]);a.equal(hash(fs.readFileSync(file)),hash(html));
   console.log('PASS Continue → 28,857 s. One long-rest receipt. Both actors matched the recovery rules. Final reload preserved the whole slot, no repeat long rest, short rest available. No page errors or external requests.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
