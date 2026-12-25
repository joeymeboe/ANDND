// A real offline browser and synthetic document callbacks. No provider, real saves or Android device.
'use strict';
const {chromium}=require('playwright'),path=require('node:path'),{pathToFileURL}=require('node:url');
const assert=require('node:assert/strict'),pack=require('../examples/lantern-player.json');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const p=await browser.newPage({viewport:{width:360,height:780},offline:true,isMobile:true,hasTouch:true});
 p.setDefaultTimeout(7500);
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.on('request',r=>{if(!/^(file|data|blob):/.test(r.url()))errors.push('network')});
 const tap=id=>p.locator('#'+id).tap(),screen=name=>p.waitForFunction(name=>AreaUI.screen===name,name);
 const snapshot=()=>p.evaluate(()=>[0,1].map(i=>localStorage.getItem(AreaStore.key+'.'+i)));
 const choose=async(id,status,text='')=>{
   await p.evaluate(()=>window.pickerTicket=null);
   await tap(id);
   await p.waitForFunction(()=>window.pickerTicket);
   await p.evaluate(({status,text})=>{
     areaDocument(pickerTicket,status,text);
     if(status==='cancel')areaDocument(pickerTicket,'ok',text);
   },{status,text});
 };
 try{
   await p.goto(pathToFileURL(path.resolve('ANDND-Play.html')).href);
   await tap('beginQuest');await tap('pause');await tap('adventures');await tap('ferry');await tap('areaMenu');
   const {raw,matching,slot}=await p.evaluate(async()=>{
     // The vault already uses the isolated browser profile. Only stub the two picker calls.
     window.AreaDisk={exportPlay(id,file){if(JSON.parse(file).backup!==3)return false;window.pickerTicket=id;return true},
       pick(id){window.pickerTicket=id;return true}};
     const {digest,...source}=Area.copy(AreaUI.vault.current.area);
     const matching=Area.pack({...source,campaign:'restore-fixture'}),area=Area.read(matching);
     const slot=AreaStore.fresh(area);
     slot.play=AreaPlay.step(area,slot.play,AreaPlay.request(area,slot.play,{verb:'consult',text:'I climb'}));
     return {matching,raw:await AreaStore.backup(slot),slot};
   });
   assert(slot.play.pending);
   const original=await snapshot();
   await choose('areaBackup','cancel');
   assert.match(await p.locator('#cryptStatus').innerText(),/cancelled/);
   assert.deepEqual(await snapshot(),original);
   await tap('areaHome');
   const shelf=await snapshot();
   await choose('areaRestore','cancel',raw);assert.deepEqual(await snapshot(),shelf);
   await choose('areaRestore','ok',raw);
   await p.getByText(/Import the matching adventure/).waitFor();
   assert.deepEqual(await snapshot(),shelf);
   await choose('areaImport','ok',matching);await screen('preview');await tap('areaCancel');
   assert.deepEqual(await snapshot(),shelf);
   console.log('PASS cancelled export, restore and adventure preview, late callbacks ignored. Missing revision changed neither generation.');
   await choose('areaImport','ok',matching);await tap('acceptArea');await screen('read');
   await tap('areaMenu');await tap('areaHome');
   const before=await p.evaluate(()=>AreaUI.vault.data.slots);
   await choose('areaRestore','ok',raw);await screen('read');
   assert.deepEqual(await p.evaluate(()=>AreaUI.vault.data.slots),[...before,slot]);
   await tap('areaMenu');await tap('areaHome');
   const newFile=await p.evaluate(async()=>{
     const v=AreaUI.vault;
     let data=v.data;
     while(data.slots.length<12)data=AreaStore.add(data,AreaStore.fresh(v.current.area),'shelf');
     v.commit(data);
     return AreaStore.backup(AreaStore.fresh(v.current.area));
   });
   const full=await snapshot();
   await choose('areaRestore','ok',newFile);await p.getByText(/All 12 plays/).waitFor();
   assert.deepEqual(await snapshot(),full);
   console.log('PASS exact adventure reattached, pending play restored beside both originals. Full 12-slot refusal preserved both generations.');
   // Use the public pack to change the installed build default while a reaction is open.
   const proof=await p.evaluate(async pack=>{
     delete window.AreaDisk;
     const first=PlayerContent.validate(pack),draft=pack=>({...Characters.defaults('wizard'),
       custom:PlayerContent.select(pack,'wizard',{class:'keeper',subclass:'lens'})});
     PartyLedger.saveDraft(draft(first),first);
     const scene=Area.read(Area.pack({format:1,campaign:'beacon-watch',area:'quay',revision:1,rules:'5e-2014',title:'Beacon Watch',
       entry:'quay',places:[{id:'quay',name:'Watch post',text:'Look around.'}],
       items:[],people:[],routes:[],events:[],facts:[],clock:null,encounter:{at:'quay',label:'Explore',map:SquareDemo}}));
     const b=AreaStore.fresh(scene);
     b.play=AreaPlay.create(scene,{play:b.play.play,seed:3,rng:2});
     b.board=Square.create(SquareDemo,3,'wizard',PartyLedger.loadDraft().draft);
     for(const action of [{kind:'engage'},{kind:'tactic',actorId:'guardian',intent:{kind:'auto'}}])b.board=Square.step(SquareDemo,b.board,action);
     const raw=await AreaStore.backup(b);
     const next={...first,revision:2};
     PartyLedger.saveDraft(draft(next),next,true);
     const savedNow=Date.now;
     try{
       Date.now=()=>savedNow()+200*86400000;
       const copy=await AreaStore.restore(raw,undefined,[scene]);
       const same=Area.canonical(b)===Area.canonical(copy);
       return [same,copy.board.battle.pending.kind,PartyLedger.loadDraft().draft.custom.revision,
         copy.board.heroBuild.custom.revision,copy.board.actors.hero.custom.options.map(o=>o.id)];
     }finally{Date.now=savedNow}
   },pack);
   assert.deepEqual(proof,[true,'shield',2,1,['keeper','lens']]);
   assert.deepEqual(await snapshot(),full);assert.deepEqual(errors,[]);
   console.log('PASS simulated 200 days, new public build default at revision 2. Restored revision 1 class, subclass and pending Shield exactly without reselecting.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
