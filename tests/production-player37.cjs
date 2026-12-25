// Desktop rehearsal only. No storage providers, phone or live player records.
'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {local,open}=require('../campaign/player37.cjs');
const {newRun,play,serialize,resume,demo}=require('../campaign/player37-play.cjs');
const {Area:A,AreaStore:V,AreaPlay:P,Square:S,Characters:C,DMRules:R}=require('../campaign/game-runtime.cjs');
const {memory}=require('../campaign/autoplay-linked.cjs');
const {digest}=require('../campaign/rules-expansion/record.cjs');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const mill=read('examples/The-Mill-Bell.andnd'),river=read('examples/High-Water.andnd');
const wharf=read('examples/The-Mill-Bell-Wharf.andnd');
const disabled=read('examples/Post-Road-Watch.andnd');
const cases=[{training:['performance']},{training:['investigation','insight']},
  {training:['animal-handling']},{language:'abyssal'},{training:[]},{},{}];
const extra=['presence','study','lead','translate','threat','contest','counter'];
const settings={study:'career-trial',seed:23};
let phase='source',denied=0,reloads=0,transfers=0,branches=0,grants=0,saveRetries=0,contestRetries=0;
const reject=f=>{a.throws(f);denied++};
function options(n,club){
  return n===1?{kit:'unarmed',background:'Traveler',skills:['Athletics','Intimidation']}:
    n===3?{club,...cases[club-1]}:[4,8,12,16,19].includes(n)?{gains:['int','dex']}:{};
}
const command=(s,kind,data={})=>({kind,request:'r'+s.revision,prior:s.head,...data});
function issue(api,s,kind,data){
  const request=command(s,kind,data),prior=s.head;
  const next=api.send(s,request);
  a.equal(api.send(next,request),next);
  a.equal(s.head,prior);a.equal(next.revision,s.revision+1);
  return next;
}
function rewind(api,s){
  const cp=api.checkpoint(s),cold=local(settings);
  const restored=cold.restore(cp.text,cp.head);
  a.deepEqual(restored,s);
  a.deepEqual(cold.view(restored),api.view(s));
  a(!/sourceHash|trialProfile|maxMoxie|scopeId|clubStudy|grant|receipt|page|edition/.test(cp.text));
  reloads++;
}
async function transfer(api,s,raw){
  const area=A.read(raw),prior=s.head,bytes=await api.portable(s,raw,'Jess');
  a.equal(s.head,prior);a.equal(V.needsPassword(bytes),false);
  const slot=await V.restore(bytes,undefined,[area]);
  a.equal(slot.play.revision,0);a.equal(slot.board,null);a.deepEqual(slot.play.history,[]);
  a.equal(slot.play.partyBuild.name,'Jess');a.equal(slot.play.partyBuild.cls,'pugilist');
  const wrong=A.read(raw===mill?river:mill);
  await a.rejects(V.restore(bytes,undefined,[wrong]));denied++;
  const disk=memory(),map=area.encounter.map;
  let v=V.open(disk);v.commit(V.add(v.data,slot));
  function send(verb,id){
    const ask=P.request(area,v.current.play,id?{verb,id}:{verb});
    v.send(ask);const prior=v.revision;v.send(ask);a.equal(v.revision,prior);
  }
  if(raw===wharf){
    a.equal(P.view(area,v.current.play).local.familiar,false);
    send('carouse','finish');send('confirm');
    if(v.current.play.trip)send('resumeActivity','finish');
    a(P.view(area,v.current.play).local.familiar);
  }
  if(raw===mill||raw===wharf){
    send('group');send('take','north.ticket');send('go','north.climb');
    send('go','link.2');send('confirm');send('go','south.path');
  }else send('talk','ivo');
  const view=P.view(area,v.current.play);a(view.together&&view.encounter);
  const b=S.create(map,slot.play.seed,'pugilist',slot.play.partyBuild);
  v.commit(V.update(v.data,{...v.current,board:b},'board'));
  const before=v.current;v=V.open(disk);
  a(!v.recovered);a.deepEqual(v.current,before);V.inspect(v.current,true);
  const hero=v.current.board.actors.hero,p=s.career.steps.at(-1).profile;
  a.equal(hero.level,5);a.equal(hero.hp,p.maxHp);a.equal(hero.moxie,p.maxMoxie);
  a.deepEqual(hero.scores,p.scores);a.deepEqual(hero.skills,s.career.commands[0].skills);
  const second=await V.backup(v.current);
  a.deepEqual(await V.restore(second,undefined,[area]),v.current);
  transfers++;return slot.play.play;
}
async function run(){
  const api=local(settings);
  const source=name=>read('private/player-content/'+name);
  const bundle={text:source('Pugilist-3.5.json'),index:source('pugilist-35-source-trace.json'),
    pages:Array.from({length:11},(_,i)=>source('p'+String(i+1).padStart(2,'0')+'.txt'))};
  const bad=JSON.parse(bundle.index);bad.rows.pop();
  reject(()=>open({...bundle,index:JSON.stringify(bad)},settings));
  reject(()=>open({...bundle,text:bundle.text+' '},settings));
  reject(()=>open({...bundle,pages:bundle.pages.slice(1)},settings));
  const initial=api.start();reject(()=>api.send(initial,{...command(initial,'choose'),id:'survey'}));
  reject(()=>issue(api,initial,'advance',{options:{...options(1,7),moxie:8}}));
  reject(()=>issue(api,initial,'advance',{options:{...options(1,7),skills:['Athletics','Athletics']}}));
  const seen=new Set(),modes=new Set(),tried=new Set();
  for(let id=1;id<=7;id++){
    let s=api.start(),after=0;
    const send=(kind,data)=>s=issue(api,s,kind,data);
    for(let n=1;n<=20;n++){
      phase='path '+id+' level '+n;
      a.equal(s.stop,n-1);
      if(n===3)reject(()=>send('advance',{options:{}}));
      const previous=n>1?s.career.steps.at(-1).profile.maxMoxie:0;
      send('advance',{options:options(n,id)});grants++;
      const p=s.career.steps.at(-1).profile;
      a.equal(p.level,n);a.equal(p.proficiency,R.proficiency(n));
      a.equal(s.moxie,after+p.maxMoxie-previous);
      a.equal(p.counterCost,n>=3&&id===7?2:null);
      for(const k of C.abilities){
        const expected=R.mod(p.scores[k])+(['str','con'].includes(k)||n>=7&&k==='dex'?p.proficiency:0);
        a.equal(p.saves[k],expected);
      }
      reject(()=>send('advance',{options:options(n+1,id)}));
      let view=api.view(s);
      a.equal(view.club,n<3?null:id);a.equal(view.exportable,n===5&&id===7);
      const bypass=view.actions.find(x=>x.id==='carry'||x.id==='jump');
      // This build keeps STR at 16 until the final automatic increase.
      a.equal(bypass?.id,n===15?'carry':n===16?'jump':undefined);
      if(n===14||n>=17)for(const action of ['jump','carry'])reject(()=>send('choose',{id:action}));
      if(bypass&&id===7){
        const offered=issue(api,s,'choose',{id:bypass.id});
        const skipped=issue(api,offered,'confirm');
        a.equal(skipped.draws,s.draws);a.equal(skipped.spentHours,s.spentHours+1);
      }
      if(n===3){
        seen.add(s.head);
        a(view.trained.includes('Athletics')&&view.trained.includes('Intimidation'));
        if(id===1)a(view.trained.includes('Performance'));
        if(id===2)a(view.trained.includes('Investigation')&&view.trained.includes('Insight'));
        if(id===3)a(view.trained.includes('Animal Handling'));
        if(id===4)a(!view.trained.includes('abyssal'));
        if(id===5)a.equal(view.trained.filter(k=>k==='Intimidation').length,1);
        for(const action of ['presence','study','translate','threat','contest','counter']){
          if(!view.actions.some(c=>c.id===action))reject(()=>send('choose',{id:action}));
        }
      }
      if(n===5&&id===7){
        const first=await transfer(api,s,mill),second=await transfer(api,s,river),third=await transfer(api,s,wharf);
        a.equal(new Set([first,second,third]).size,3);
        reject(()=>api.draft(s,disabled,'Jess'));
        const other=A.read(mill),{digest:ignore,...body}=other;
        const forged=A.pack({...body,revision:777});
        a(P.canBuild(A.read(forged),api.draft(s,mill,'Jess')));
        reject(()=>api.draft(s,forged,'Jess'));
        reject(()=>api.draft(s,mill,'<invalid>'));
      }else reject(()=>api.draft(s,mill,'Jess'));
      if((id===1||id===2)&&[4,6].includes(n)){
        const hours=s.spentHours,kind=id===1?'long':'short';
        const rest=view.rests.find(r=>r.duration===kind);
        a(rest);send('rest',{duration:kind});
        a.equal(s.spentHours-hours,rest.hours);a.equal(s.moxie,p.maxMoxie);
        if(id===1)a.equal(s.reserve,3);
        reject(()=>send('rest',{duration:kind}));view=api.view(s);
      }
      const choice=n>=3&&view.actions.find(x=>x.id===extra[id-1])||view.actions.find(x=>x.id==='save');
      const key=choice.id;
      if(key===extra[id-1])tried.add(id);
      const before=s;
      if(n===3){
        reject(()=>send('choose',{id:key,faces:[20]}));
        send('choose',{id:key});rewind(api,s);
        reject(()=>send('choose',{id:key}));
        reject(()=>send('confirm',{success:true}));
        send('cancel');
        for(const field of ['draws','spentHours','moxie','reserve','receipts'])a.deepEqual(s[field],before[field]);
        reject(()=>api.send(s,command(before,'confirm')));
        reject(()=>api.send(s,{...command(before,'choose',{id:key}),id:'different'}));
      }
      send('choose',{id:key});
      if(key==='save')a.equal(s.pending.mode,n>=14&&['str','dex','con'].includes(s.pending.save)?'advantage':'normal');
      if(key==='study'||key==='threat')a.equal(s.pending.mode,'advantage');
      if(key==='presence')a.equal(s.pending.extra,p.damage);
      if(key==='translate')a.equal(n%3,0);
      const confirmed=command(s,'confirm');s=api.send(s,confirmed);
      a.equal(before.moxie-s.moxie,choice.cost||0);a.equal(before.reserve-s.reserve,choice.reserve||0);
      a.equal(api.send(s,confirmed),s);
      let retryCost=0;
      if(s.mode==='decision'){
        const waiting=s,first=s.pending.result,draws=s.draws;
        a(!first.success);reject(()=>send('cancel'));
        const accepted=issue(api,s,'accept');a.equal(accepted.moxie,s.moxie);a.equal(accepted.draws,draws);
        if(!modes.has(key)){rewind(api,waiting);modes.add(key)}
        send('retry');retryCost=1;
        const result=s.receipts.at(-1).result;
        a.deepEqual(result.first,first);
        if(key==='contest'){
          a.equal(result.faces[0],first.faces[0]);a.equal(s.draws-draws,1);contestRetries++;
        }else{
          a.equal(key,'save');a(n>=14);a.equal(s.draws-draws,first.faces.length);saveRetries++;
        }
        reject(()=>send('retry'));
      }
      a.equal(s.stop,n);a.equal(s.receipts.length,n);a.equal(s.moxie,before.moxie-(choice.cost||0)-retryCost);
      after=s.moxie;
      const receipt=s.receipts.at(-1);a.equal(receipt.hours,receipt.result.success?1:3);
      if(n===3||n===20)rewind(api,s);
    }
    branches++;a.equal(s.mode,'complete');
    reject(()=>send('advance',{options:{}}));reject(()=>send('choose',{id:'lift'}));
    const cp=api.checkpoint(s),doc=JSON.parse(cp.text);
    const changed=structuredClone(doc);
    changed.commands[2].request=changed.commands[0].request;
    const forged=A.canonical(changed);
    reject(()=>api.restore(forged,cp.head));
    reject(()=>api.restore(forged,digest(forged)));
    reject(()=>local({...settings,seed:24}).restore(cp.text,cp.head));
    reject(()=>api.send({...s,moxie:500},command(s,'rest',{duration:'short'})));
    reject(()=>{s.career.steps[0].profile.scores.str=30});
  }
  a.equal(seen.size,7);a.equal(tried.size,7);a(saveRetries&&contestRetries);a.equal(grants,140);
  console.log('PASS',branches,'club paths,',grants,'ordered levels, shared 2014 checks, distinct training, costs, rest and clock.');
  console.log('PASS',contestRetries,'opponent-only retries and',saveRetries,'failed save retries. Cancel is free, confirmation and level retries are idempotent.');
  phase='rolled progression';
  let t=initial;
  for(let i=1;i<=5;i++){
    const picks=options(i,7);
    if(i===1)picks.kit=C.study.kitId('explorer','dice','carpenter');
    if(i===2)picks.roll=true;
    t=issue(api,t,'advance',{options:picks});
    a(!api.view(t).actions.some(x=>x.id==='tools'));
    if(i<5)t=issue(api,issue(api,t,'choose',{id:'lift'}),'confirm');
  }
  a(Number.isInteger(t.career.commands[1].hpRoll));reject(()=>api.draft(t,mill,'Jess'));
  rewind(api,t);
  phase='terminal';
  let scratch=null,run=newRun(23);
  function io(pick,save){
    const queue=[];
    return {say:line=>{if(line.includes('\n'))queue.push(line)},
      ask:async prompt=>{
        if(prompt.startsWith('New save')||prompt.startsWith('New private'))return 'test';
        const menu=queue.at(-1);
        return String(pick(menu));
      },write:save|| (async(name,ext,data)=>{a.equal(ext,'.relay');scratch=data;return true})};
  }
  const choose=menu=>{
    if(menu.startsWith('Club focus'))return 7;
    if(menu.startsWith('Choose how'))return menu.match(/(\d+)\. Save and leave/)[1];
    return 1;
  };
  await play(run,io(choose));a(scratch);a.equal(scratch,serialize(run).data);
  const receipt=digest(scratch);reject(()=>resume(scratch+' ',receipt));
  const cold=resume(scratch,receipt);
  const finished=await play(cold,io(menu=>menu.startsWith('Club focus')?7:1));
  a.equal(finished.stop,20);a.equal(finished.mode,'complete');a.equal(demo().stop,20);
  phase='custom starter';
  let exported=false;
  const custom=newRun(52);
  const result=await play(custom,io(menu=>{
    if(menu.startsWith('Club focus'))return 7;
    if(/^(Starting choices|Background|Supplies|Carried tools|Tool training|New private save)/.test(menu))return 2;
    if(menu.startsWith('Choose how')){
      if(exported)return menu.match(/(\d+)\. Leave without saving/)[1];
      if(menu.includes('Create a separate'))return menu.match(/(\d+)\. Create a separate/)[1];
      return menu.match(/(\d+)\. Demonstrate/)[1];
    }
    return 1;
  },async(name,ext,bytes)=>{
    a(!exported);a.equal(name,'test');a.equal(ext,'.json');
    const starter=await V.restore(bytes,undefined,[A.read(river)]),d=starter.play.partyBuild;
    a.equal(d.background,'Scholar');a.equal(d.kit,C.study.kitId('dungeon','alchemist','alchemist'));
    a.deepEqual(d.skills,['Acrobatics','Athletics']);a.deepEqual(starter.play.history,[]);
    exported=true;return true;
  }));
  a(exported);a.equal(result.level,5);a.equal(result.stop,4);
  a(custom.s.receipts.every(x=>x.id==='tools'));a.equal(result.maxHp,custom.s.career.steps.at(-1).profile.maxHp);
  console.log('PASS',reloads,'cold app-independent checkpoints, terminal save and return,',denied,'invalid or unsupported inputs refused.');
  console.log('PASS',transfers,'new v3 app saves round-trip through permitted adventures, actual grid creation and cold recovery in memory.');
  console.log('PASS Custom training, tool play, level 15 shortcuts and opt-in starter export. No player history or files changed.');
}
run().catch(e=>{
  console.error('FAIL',phase,e.name,e.stack.split('\n').flatMap(l=>l.match(/(?:player37(?:-play)?|production-player37)\.cjs:\d+/g)||[]).slice(0,5));
  process.exitCode=1;
});
