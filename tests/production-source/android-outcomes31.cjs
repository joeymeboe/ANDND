// Exercise the frozen private referee cases through a disposable offline
// Android WebView. Only the pristine opener is seeded. Never dump a page.
'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {setTimeout:pause}=require('node:timers/promises');
const {Area:A,AreaPlay:P,AreaStore:V}=require('../../campaign/game-runtime.cjs');
const {guard,runFixture,launch,read,stop,wait}=require('../android-controls.cjs');
const [serial,apk]=process.argv.slice(2),dir=process.env.AVD31;
const adb=(...args)=>require('node:child_process').execFileSync(path.join(process.env.ANDROID_HOME,'platform-tools/adb'),['-s',serial,...args],{timeout:20000}).toString().trim();
const shot=()=>read('AreaUI.vault.current'),hashes=()=>read('AreaUI.vault.data.slots.map(b=>Area.hash(Area.canonical(b)))');
let phase='guard',n=0,at=0;
async function cold(){
 const prior=await hashes();await pause(1400);await stop();a.deepEqual(await hashes(),prior);
}
async function click(...sels){
 const which=await read('('+function(sels){
   for(let k=0;k<sels.length;k++){
     const sel=sels[k],node=document.querySelector(sel)||document.querySelector('.t-overlay > div')?.shadowRoot?.querySelector(sel);
     if(!node||node.disabled||!node.getClientRects().length)return k;
     node.scrollIntoView({block:'center',inline:'nearest'});node.focus({preventScroll:true});
     if(node.getRootNode().activeElement!==node)return k;
     if(node instanceof SVGElement)node.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
     else node.click();
   }
   return -1;
 }.toString()+')('+JSON.stringify(sels)+')');
 if(which!==-1){phase+='-'+which;throw Error('missing control')}
}
const tac=id=>'[data-tac="'+id+'"]',sq=id=>'[data-sq="'+id+'"]';
async function story(area,x){
 const {play:s,board:b}=await shot();
 const exp=P.step(area,s,P.request(area,s,x),b);
 if(x.verb==='group')await click('#areaGroup');
 else if(x.verb==='switch')await click('#actor-'+(s.actor==='hero'?'ally':'hero'));
 else{
   const i=P.options(area,s).findIndex(o=>o.verb===x.verb&&o.id===x.id);
   a(i>=0);await click('#choice-'+i);
 }
 await wait('AreaUI.vault.current.play.revision==='+exp.revision);
 const actual=(await shot()).play;
 if(A.canonical(actual)!==A.canonical(exp)){
   console.error('HALT fields',Object.keys(exp).filter(k=>!require('node:util').isDeepStrictEqual(actual[k],exp[k])));
   throw Error('wrong projection');
 }
}
async function tactics(intent){
 const {kind,aim}=intent;
 if(kind==='auto'){await pause(140);return}
 if(kind==='react'){await click(tac(intent.accept?'accept':'decline'));return}
 a.equal(kind,'act');const id=aim.action,sel=[];
 if(id==='end'){await click(tac('end'));return}
 if(id==='strike')sel.push(tac('strike'));
 else if(aim.slot!==undefined){
   a(aim.slot<=1);
   sel.push(tac('spells'),'[data-do=spell][data-id="'+id+'"]','[data-do=cast]');
 }else sel.push(tac(id==='withdraw'?'pause':'more'),tac('choose-'+id));
 const target=aim.targets?.[0]||aim.target;
 if(target)sel.push('.t-field .sq-cell[data-unit="'+target+'"]');
 await click(...sel);
 const now=(await shot()).board.battle.aim;
 a.deepEqual(now,aim);
 await click(tac('confirm'));
}
function compare(result,expected){
 const b=result.board;
 for(const k of ['actors','positions','effects','arrivals','encounters','floor','outcome','selected','foe','seed','members','waiting','doors','itemOwner'])
   a.deepEqual(b[k],expected.board[k],k);
 const victories=result.play.history.filter(h=>h.action.verb==='victory');
 a.equal(victories.length,b.outcome==='victory'?1:0);
 if(victories.length)a.deepEqual(victories[0].audience,expected.play.history.find(h=>h.action.verb==='victory').audience);
}
async function run(){
 a(/^\/tmp\/andnd31-android\.[\w]+$/.test(dir)&&path.resolve(apk).startsWith(dir+'/fixture/'));
 guard('0.31');a.equal(adb('emu','avd','name').split(/\r?\n/)[0],'ANDND_TEST_31');
 a.equal(adb('shell','settings','get','secure','accessibility_enabled'),'0');
 await launch();
 const {access}=require('../../private/campaigns/production-maps/access31.cjs');
 const area=A.read(JSON.stringify(access().area)),file=path.resolve(__dirname,'../../private/campaigns/stage7/interior/consequence.json');
 const st=fs.lstatSync(file);a(st.isFile()&&st.uid===process.getuid()&&!(st.mode&0o077)&&st.nlink===1);
 const bytes=fs.readFileSync(file);
 a.equal(require('node:crypto').createHash('sha256').update(bytes).digest('hex'),'cd5476f68aacf1fbc47e63b4807fabf470d91eaeb1b5a70789786e0d99dc35bf');
 const all=JSON.parse(bytes);
 const base=await hashes();a(base.length>=6&&base.length<=11);
 for(const [idx,{snapshot:expected}] of all.entries()){
   n=idx+1;at=0;phase='opening';
   const id=('a'+String(n)).repeat(12),first=6+idx;
   // Reuse completed cases only. A failed run can reset only its own last
   // synthetic slot, never one of the pre-existing controls.
   const before=(await hashes()).slice(0,first);
   const storyTape=expected.play.history.map(h=>h.action);
   for(const k of Object.keys(area))if(!['area','revision','digest','rooms'].includes(k))a.deepEqual(area[k],expected.area[k]);
   let skip=0,continued=0;
   if(idx+6<base.length){
     const prior=await read('AreaUI.vault.data.slots['+first+']');
     a.equal(prior.play.play,id);a.equal(prior.area.digest,area.digest);
     if(process.env.START_AT&&n<Number(process.env.START_AT)){
       compare(prior,expected);a.equal(prior.play.ending,expected.play.ending);
       console.log('PASS retained case',n,'previously verified');continue;
     }
     a.equal(first,base.length-1);
     if(prior.board&&!prior.board.battle?.aim){
       V.inspect(prior,true);a.equal(prior.board.startSeed,expected.board.startSeed);
       a.deepEqual(await shot(),prior);skip=prior.play.revision;
       const sequence=prior.board.history.filter(c=>c.intent?.kind!=='aim');
       continued=sequence.length;
       a.deepEqual(sequence.map(c=>c.intent?.kind==='confirm'?'act':c.intent?.kind||c.kind),
         expected.board.history.slice(0,continued).map(c=>c.intent?.kind||c.kind));
     }else if(!prior.board&&prior.play.revision>0){
        let s=P.create(area,{play:id,seed:expected.play.seed,rng:2});
        for(const x of storyTape.slice(0,prior.play.revision))s=P.step(area,s,P.request(area,s,x));
        a.deepEqual(s,prior.play);skip=prior.play.revision;
     }
   }
   const slot={area,play:P.create(area,{play:id,seed:expected.play.seed,rng:2}),draft:'',board:null};
   if(!skip)a(await read('(()=>{const b='+JSON.stringify(slot)+';AreaStore.inspect(b,true);const v=AreaUI.vault;const d=v.data;v.commit(AreaStore.add({...d,slots:d.slots.slice(0,'+first+')},b));return v.current.play.revision===0})()'));
   if(!continued){await cold();await wait('AreaUI.screen==="read"')}
   const index=storyTape.findIndex(x=>x.verb==='victory');
   const cut=index>=0?index:storyTape.findIndex((x,i)=>i>5&&x.verb==='go');
   const stopAt=cut<0?storyTape.length:cut;
   phase='reader';
   for(const x of storyTape.slice(0,stopAt)){at++;if(at>skip)await story(area,x)}
   if(!continued)await click('#areaBoard');await wait('AreaUI.screen==="board"');
   a.equal((await shot()).board.startSeed,expected.board.startSeed);
   const commands=expected.board.history;
   let paused=false;
   for(at=continued;at<commands.length;at++){
     const c=commands[at];phase=c.kind;
     if(c.kind==='passage'){
       const next=commands[at+1]?.kind;
       if(next==='stop'){await click(sq('go-'+c.id),sq('stop'));at++}
       else await click(sq('go-'+c.id));
     }else if(c.kind==='wait'||c.kind==='join')await click(sq('menu'),'.sq-layer '+sq(c.kind));
     else if(c.kind==='finish')await wait('!AreaUI.vault.current.board.walk');
     else if(c.kind==='tactic'){
       const {intent}=c;phase=intent.kind;
       if(intent.kind==='auto'){
         await wait('AreaUI.vault.current.board.history.filter(c=>c.intent?.kind!=="aim").length>'+at);
         continue;
       }
       if(intent.kind==='react'){
         await wait('!!AreaUI.vault.current.board.battle?.pending');
         if(idx===0&&!paused){await cold();paused=true}
       }
       await tactics(intent);
     }else a.fail('unsupported');
   }
   phase='compare-board';const returned=await shot();compare(returned,expected);V.inspect(returned,true);
   await cold();a.deepEqual(await shot(),returned);
   if(expected.board.outcome!=='defeat'){
     phase='return';await click(sq('exit'));await wait('AreaUI.screen==="read"');
     for(const x of storyTape.slice(stopAt+(index>=0?1:0))){
       at++;await story(area,x);
       if(x.verb==='finish'&&idx===0)await cold();
     }
   }
   phase='verdict';
   const final=await shot();compare(final,expected);V.inspect(final,true);
   for(const k of ['known','at','owners','cleared','ending','actor','rolls','grouped'])a.deepEqual(final.play[k],expected.play[k]);
   const expectedView=P.view(expected.area,expected.play),actual=P.view(area,final.play);
   for(const k of ['facts','journal','bag','actions','outcome','pending'])a.deepEqual(actual[k],expectedView[k]);
   a.deepEqual((await hashes()).slice(0,-1),before);
   console.log('PASS case',n,commands.length,'reference commands, effects, positions, initiative outcome, spent resources, authorized knowledge, journal, ending and controls matched.');
 }
 console.log('PASS 5 original frozen cases, 3 wins with one credit each, 1 retreat and 1 defeat without credit. Earlier saves unchanged.');
}
runFixture(async()=>{try{await run()}catch(e){
 console.error('HALT',phase,n,at,e.stack?.split('\n').map(l=>l.match(/android-outcomes31.cjs:(\d+)/)?.[1]).filter(Boolean));process.exitCode=1;
}});
