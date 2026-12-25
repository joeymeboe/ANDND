// Redacted verification of each advancement boundary and every reloaded
// decision. No source text or class files are staged in the scratch space.
'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const {Area:A,Characters:C}=require('../campaign/game-runtime.cjs');
const {digest}=require('../campaign/rules-expansion/record.cjs');
const {open}=require('../campaign/player-history.cjs');
const source='private/player-content/Pugilist-3.5.json';
const trace='private/player-content/pugilist-35-source-trace.json';
const read=f=>fs.readFileSync(f,'utf8');
function test(){
  const raw=read(source),pack=JSON.parse(raw),index=read(trace),all=JSON.parse(index);
  const id='study',api=open(raw,index,id);
  const awards=[4,8,12,16,19],choices=[['str','str'],['con','str'],['str','con'],['con','con'],['con','wis']];
  const base={str:16,dex:14,con:15,int:9,wis:13,cha:11};
  const draft={scores:base,skills:['Athletics','Intimidation'],background:'Traveler',
    kit:C.study.kitId('dungeon','cook','cards','quarterstaff')};
  const commands=Array.from({length:20},(_,i)=>{
    const level=i+1;
    return {level,request:'level'+level,...(i?{hpRoll:null}:draft),
      ...(level===3?{club:pack.options[1].id}:{}),
      ...(awards.includes(level)?{gains:choices[awards.indexOf(level)]}:{})};
  });
  // Reconstruct the included rows by tracing each parent back to a root,
  // independently from both the progression table and implementation.
  const selected=all.clubs.find(c=>c.enabled);
  const pathRows=all.rows.filter(row=>{
    let p=row.requires;
    while(p!=='base'&&p!==selected.id){
      const parent=all.rows.find(e=>e.id===p);
      if(!parent)return false;
      p=parent.requires;
    }
    return true;
  });
  a.equal(pathRows.length,36);
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-levels-'));
  const file=name=>path.join(directory,name);
  let denied=0,checked=0,total=0;
  const no=f=>{a.throws(f);denied++};
  const cmd=(s,row)=>({...row,prior:s.head});
  const send=(s,row)=>api.send(s,cmd(s,row));
  const omit=(x,k)=>{const copy={...x};delete copy[k];return copy};
  try{
    let state=api.start(),scores={...base};
    const earlier=[];
    for(const command of commands){
      const n=command.level,original=cmd(state,command);
      earlier.push(state);
      no(()=>send(state,{...command,level:n+1}));
      no(()=>send(state,{...command,level:n-1}));
      no(()=>send(state,{...command,grants:[]}));
      no(()=>api.send(state,{...original,prior:'bad'}));
      no(()=>send(state,n===3?omit(command,'club'):{...command,club:pack.options[1].id}));
      no(()=>send(state,command.gains?omit(command,'gains'):{...command,gains:['wis','wis']}));
      no(()=>send(state,n===1?{...command,hpRoll:8}:omit(command,'hpRoll')));
      if(n===3)no(()=>send(state,{...command,club:'other'}));
      if(command.gains){
        no(()=>send(state,{...command,gains:['str']}));
        no(()=>send(state,{...command,gains:['str','other']}));
        no(()=>send(state,{...command,gains:['str','dex','wis']}));
        for(const k of command.gains)scores[k]++;
      }
      if(n===20){scores.str+=2;scores.con+=2}
      const before=state;
      state=api.send(state,original);
      a.equal(api.send(state,original),state);
      no(()=>api.send(state,{...original,level:n+1}));
      no(()=>api.send(structuredClone(before),original));
      no(()=>{state.steps.at(-1).profile.maxHp=999});
      a.equal(state.revision,n);
      const record=state.steps.at(-1),p=record.profile;
      const rows=pathRows.filter(r=>r.firstLevel===n||r.alsoAt?.includes(n));
      total+=rows.length;
      a.deepEqual(record.grants,rows.map(r=>r.id));
      a.equal(record.gate,n===5?'start':n===6?'award required':'table only');
      a.equal(rows.some(r=>r.requires===selected.id),[3,6,11,17].includes(n));
      a.deepEqual(p.scores,scores);
      const mod=k=>Math.floor((scores[k]-10)/2);
      a.equal(p.maxHp,8+5*(n-1)+n*mod('con'));
      a.equal(p.proficiency,2+Math.floor((n-1)/4));
      a.equal(p.maxMoxie,n===20?12:n===1?0:Math.floor(n/2)+1);
      a.equal(p.die,n<5?6:n<11?8:n<17?10:12);
      a.equal(p.saves.dex,mod('dex')+(n>=7?p.proficiency:0));
      a.equal(p.club,n>=3);a.equal(p.counterCost,n>=3?2:null);
      a.equal(p.attacks,n>=5?2:1);a.equal(p.magical,n>=6);
      a.equal(p.followCost,n>=6?1:null);a.equal(p.psychicResistance,n>=10);
      a.equal(p.counterRefund,n>=11?1:0);a.equal(p.physicalSaveAdvantage,n>=14);
      a.equal(p.capacityMultiplier,n>=15?2:1);a.equal(p.knockout,n>=17);
      if(n===5||n===6){
        const actor=C.create({...C.defaults(pack.id,pack),kit:draft.kit});
        const actual=C.profile(n===5?actor:C.levelUp(actor));
        for(const k of ['scores','ac','maxHp','maxMoxie','saves','attack','die','proficiency','magical'])
          a.deepEqual(p[k],k==='scores'?actor.scores:actual[k]);
      }
      const target=file('level-'+n),head=api.save(state,target);
      a.equal(fs.statSync(target).mode&0o777,0o600);
      const text=read(target),fileData=JSON.parse(text);
      a.equal(fileData.commands.length,n);
      a(!/grants|options|progression|profile|features|actors|source|template/.test(text));
      no(()=>api.save(state,target));a.equal(read(target),text);
      const cold=open(raw,index,id);
      a.deepEqual(cold.load(target,head),state);checked++;
    }
    a.equal(total,43);a.equal(new Set(state.steps.flatMap(s=>s.grants)).size,36);
    a.deepEqual([state.steps[18].profile.maxHp,state.steps[19].profile.maxHp],[193,223]);
    no(()=>send(state,{request:'extra',level:21,hpRoll:null}));
    no(()=>api.checkpoint(earlier[0]));
    for(const patch of [{skills:['Athletics','Athletics']},{skills:['Perception','Athletics']},
      {skills:['Other','Stealth']},{skills:['Stealth']},{kit:'unknown'},{scores:{...base,str:18}},
      {background:'Other'},{feat:'other'},{level:5}])
      no(()=>send(earlier[0],{...commands[0],...patch}));
    for(const hpRoll of [9,0,'1',1.5,true])no(()=>send(earlier[1],{...commands[1],hpRoll}));
    no(()=>send(earlier[12-1],{...commands[11],gains:['str','str']}));
    const rolled=send(earlier[1],{...commands[1],hpRoll:8});
    a.equal(rolled.steps[1].profile.maxHp,20);
    no(()=>api.send(rolled,cmd(earlier[2],commands[2])));
    a.equal(send(rolled,{...commands[2],hpRoll:1}).steps[2].profile.maxHp,23);
    const cp=api.checkpoint(state);
    no(()=>api.restore(cp.text,earlier[19].head));
    no(()=>open(raw,index,'other').restore(cp.text,cp.head));
    no(()=>open(raw+' ',index,id));
    no(()=>open(JSON.stringify({...pack,revision:36}),index,id));
    no(()=>open(read('examples/lantern-player.json'),index,id));
    const altered=structuredClone(all);altered.rows[0].requires='missing';
    no(()=>open(raw,JSON.stringify(altered),id));
    for(const change of [
      s=>s.commands.splice(2,1),s=>s.commands.reverse(),s=>s.commands.push(s.commands.at(-1)),
      s=>s.commands[7].gains=['str','str'],s=>s.commands[8].hpRoll=7,s=>s.commands[1].maxHp=999,
      s=>s.commands[2].club='other',s=>s.commands[10].request=s.commands[0].request,
      s=>s.commands[0].kit='unarmed',s=>s.commands[3].level=8,s=>s.scope='changed',s=>s.grants=[]
    ]){
      const data=JSON.parse(cp.text);change(data);
      const edited=A.canonical(data);
      no(()=>api.restore(edited,cp.head));no(()=>api.restore(edited,digest(edited)));
    }
    const write=(name,decisions)=>{fs.writeFileSync(file(name),JSON.stringify(decisions),{mode:0o600});return file(name)};
    const cli=(verb,...args)=>spawnSync(process.execPath,['campaign/player-history.cjs',verb,source,trace,id,...args],{encoding:'utf8'});
    const five=cli('start',write('first',commands.slice(0,5)),file('trial'));
    a.equal(five.status,0);a(five.stdout.includes(earlier[5].head));
    const last=cli('extend',file('trial'),earlier[5].head,write('after',commands.slice(5)),file('final'));
    a.equal(last.status,0);a.equal(read(file('final')),cp.text);
    a.equal(cli('verify',file('final'),cp.head).status,0);
    const fail=cli('extend',file('trial'),cp.head,file('after'),file('wrong'));
    a.equal(fail.status,1);a.equal(fail.stdout,'');a(!fs.existsSync(file('wrong')));denied++;
    a.equal(read(file('trial')),api.checkpoint(earlier[5]).text);
    console.log('PASS',checked,'level checkpoints restored. All',total,'grant occurrences and 36 distinct core and selected-club entries. Five improvement decisions and four club milestones.');
    console.log('PASS both current profiles, fixed and rolled health, Constitution changes, score caps and CLI start, extend and verify.',denied,'invalid, modified or conflicting operations denied. No campaign changes.');
  }finally{
    for(const file of fs.readdirSync(directory))fs.unlinkSync(path.join(directory,file));
    fs.rmdirSync(directory);
  }
}
try{test()}catch(e){
  console.error('Advancement history check failed',e.name,e.stack?.split('\n').filter(s=>s.includes('production-history32.cjs')).slice(0,4));
  process.exitCode=1;
}
