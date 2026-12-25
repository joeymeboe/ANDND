// Local edition only. Scratch files contain decisions, never source pages.
'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const {open,openClubs}=require('../campaign/player-history.cjs');
const {Area:A}=require('../campaign/game-runtime.cjs');
const {digest}=require('../campaign/rules-expansion/record.cjs');
function test(){
  const dir='private/player-content',read=p=>fs.readFileSync(p,'utf8');
  const source=dir+'/Pugilist-3.5.json',trace=dir+'/pugilist-35-source-trace.json';
  const raw=read(source),index=read(trace),data=JSON.parse(index);
  const pages=Array.from({length:11},(_,i)=>read(dir+'/p'+String(i+1).padStart(2,'0')+'.txt'));
  const study='branches',create=()=>openClubs(raw,index,study,pages);
  const api=create(),cold=create(),original=open(raw,index,study);
  const work=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-branches-')),file=name=>path.join(work,name);
  let denied=0,levels=0,grants=0,wrong=0,restored=0;
  const reject=f=>{a.throws(f);denied++};
  const cmd=(s,row)=>({...row,prior:s.head});
  const push=(s,row)=>api.send(s,cmd(s,row));
  const award=[4,8,12,16,19],gains=[['str','str'],['con','str'],['str','con'],['con','con'],['con','wis']];
  const first={level:1,request:'one',scores:{str:16,dex:14,con:15,int:9,wis:13,cha:11},
    skills:['Athletics','Intimidation'],background:'Traveler',kit:'unarmed'};
  const level=n=>({level:n,request:'level'+n,hpRoll:null,...(award.includes(n)?{gains:gains[award.indexOf(n)]}:{})});
  const choices=[{training:['performance']},{training:['investigation','insight']},{training:['animal-handling']},
    {language:'sylvan'},{training:[]},{},{}].map((x,i)=>({...level(3),club:i+1,...x}));
  const probes=[
    {kind:'toggle'},
    {kind:'investigate',skill:'investigation',ability:'int'},
    {kind:'command',vocal:true,order:'dodge'},
    {kind:'form',expand:false,room:true},
    {kind:'provoke',mass:false,targets:[{id:'test',distance:30,sees:true,hears:true,saves:[1],die:3}]},
    {kind:'pin',inRange:true,success:true},
    {kind:'incoming',amount:1,type:'bludgeoning',counter:{melee:true,roll:1,hit:true}}
  ];
  const pair=push(push(api.start(),first),level(2));
  const event=(s,e)=>({request:'action'+s.actions.length,level:s.steps.length,event:e});
  const doEvent=(s,e)=>push(s,event(s,e));
  const checkpoint=(s,name)=>{
    const p=file(name),head=api.save(s,p),text=read(p);
    a.equal(head,s.head);a.equal(fs.statSync(p).mode&0o777,0o600);
    a.deepEqual(Object.keys(JSON.parse(text)).sort(),['commands','format','scope']);
    a(!/maxMoxie|actions|grants|profile|sourceHash|progression/.test(text));
    const state=cold.load(p,head);a.deepEqual(state,s);
    reject(()=>original.restore(text,head));reject(()=>api.save(s,p));restored++;
    return state;
  };
  function corrupt(s,change){
    const cp=api.checkpoint(s),doc=JSON.parse(cp.text);change(doc.commands);
    const text=A.canonical(doc);
    reject(()=>api.restore(text,cp.head));
    reject(()=>api.restore(text,digest(text)));
  }
  const hit={kind:'strike',target:'creature',hit:true,critical:false,haymaker:false,disadvantaged:false,
    rolls:[],knockout:{spend:1,rolls:[1,1,1],remainingHp:20}};
  try{
    reject(()=>openClubs(raw+' ',index,study,pages));
    reject(()=>openClubs(raw,index,study,pages.map((x,i)=>i?x:x+' ')));
    const bad=JSON.parse(index);bad.clubs[0].enabled=true;
    reject(()=>openClubs(raw,JSON.stringify(bad),study,pages));
    reject(()=>doEvent(pair,probes[0]));
    for(const club of [0,8,'1',false,null,1.5])reject(()=>push(pair,{...choices[0],club}));
    for(const choice of [level(3),{...choices[0],training:[]},{...choices[1],training:['insight','perception']},
      {...choices[2],training:['survival']},{...choices[3],language:'unknown'},{...choices[4],training:['intimidation']},
      {...choices[5],language:'sylvan'},{...choices[6],training:[]}])reject(()=>push(pair,choice));
    const alt=push(push(api.start(),{...first,background:'Scholar',skills:['Athletics','Perception']}),level(2));
    reject(()=>push(alt,{...choices[1],training:['perception','insight']}));
    a(push(alt,choices[2]).steps.at(-1).training.includes('animal-handling'));
    a(push(alt,{...choices[4],training:['intimidation']}).steps.at(-1).training.includes('intimidation'));
    const heads=new Set();
    for(const [i,pick] of choices.entries()){
      const branch=i+1,club=data.clubs[i],selected=push(pair,pick);
      heads.add(selected.head);a.equal(selected.playable,false);
      reject(()=>push(selected,{...level(4),club:branch}));
      reject(()=>doEvent(selected,{kind:'training',existing:[],select:[]}));
      reject(()=>doEvent(selected,{kind:'magic',language:'abyssal'}));
      for(const [j,e] of probes.entries())if(i!==j){reject(()=>doEvent(selected,e));wrong++}
      let state=selected;
      for(let n=1;n<=20;n++){
        if(n>3)state=push(state,level(n));
        const step=state.steps[n-1],profile=step.profile;
        // Follow the source parents independently of the filtered level table.
        const expected=data.rows.filter(row=>{
          if(row.firstLevel!==n&&!row.alsoAt?.includes(n))return false;
          let parent=row.requires;
          while(parent!=='base'&&parent!==club.id){
            const next=data.rows.find(r=>r.id===parent);
            if(!next)return false;
            parent=next.requires;
          }
          return true;
        });
        a.deepEqual(step.grants,expected.map(r=>r.id));
        a.equal(step.gate,'table only');
        a.equal(profile.counterCost,branch===7&&n>=3?2:null);
        a.equal(profile.followCost,branch===7&&n>=6?1:null);
        a.equal(profile.counterRefund,+(branch===7&&n>=11));
        a.equal(profile.knockout,branch===7&&n>=17);
        if(n>=3&&(branch!==7||n<17))reject(()=>doEvent(state,hit));
        if(n===17&&branch===7){
          const h=doEvent(state,hit),last=h.actions[0];
          a.deepEqual([last.unconsciousMinutes,last.total,last.damage,last.state.moxie,last.state.attacks],[10,20,0,8,1]);
          const altered=knockout=>({...hit,knockout:{...hit.knockout,...knockout}});
          for(const e of [{...hit,hit:false},{...hit,target:'object'},{...hit,rolls:[1]},
            altered({spend:0}),altered({spend:2}),altered({moxie:8})])reject(()=>doEvent(state,e));
          const miss=doEvent(h,altered({remainingHp:21}));
          a.equal(miss.actions.at(-1).unconsciousMinutes,0);
          a.equal(miss.actions.at(-1).state.moxie,7);
          reject(()=>doEvent(miss,hit));checkpoint(miss,'replacement');
        }
        grants+=expected.length;levels++;
      }
      checkpoint(state,'levels'+branch);
      const firstAction=cmd(selected,event(selected,probes[i])),spent=api.send(selected,firstAction);
      a.equal(api.send(spent,firstAction),spent);
      const restoredState=checkpoint(spent,'cost'+branch);
      const current=restoredState.actions[0].state;
      a.equal(current.moxie,[2,1,2,2,2,1,0][i]);
      a.equal(current.bonus,[false,true,false,false,false,false,true][i]);
      a.equal(current.reaction,branch!==7);
      reject(()=>doEvent(spent,{...probes[i],moxie:2}));
      reject(()=>push(spent,level(4)));
      reject(()=>api.send(spent,{...firstAction,event:probes[(i+1)%7]}));
      reject(()=>{spent.actions[0].state.moxie=200});
      const second=branch===1?{kind:'presence',ability:'cha',timing:'before'}:
        branch===2?probes[i]:branch===7?{kind:'round'}:{kind:'next',turns:1};
      const later=doEvent(spent,second);
      a.deepEqual(cold.send(restoredState,cmd(restoredState,event(restoredState,second))),later);
      if(branch===1)a.equal(later.actions.at(-1).state.reserve,2);
      if(branch===2)reject(()=>doEvent(later,second));
      if(branch===4)reject(()=>doEvent(later,probes[i]));
      if(branch===7)reject(()=>doEvent(later,probes[i]));
      const fresh=doEvent(later,{kind:'rest',duration:'long'});
      a.equal(fresh.actions.at(-1).state.moxie,2);
      checkpoint(doEvent(fresh,probes[i]),'rest'+branch);
      corrupt(later,rows=>{rows[2]={...choices[(i+1)%7],prior:rows[2].prior}});
      corrupt(later,rows=>{rows[1].hpRoll=2});
      corrupt(later,rows=>{rows[3].event=probes[(i+1)%7]});
      corrupt(later,rows=>{rows.at(-1).event=probes[(i+1)%7]});
      corrupt(state,rows=>{rows[3].gains=['wis','dex']});
    }
    a.equal(heads.size,7);
    const cli=(verb,...args)=>spawnSync(process.execPath,
      ['campaign/player-history.cjs',verb,source,trace,study,'--clubs',dir,...args],{encoding:'utf8'});
    const write=(k,v)=>{fs.writeFileSync(file(k),JSON.stringify(v),{mode:0o600});return file(k)};
    const selected=push(pair,choices[1]),after=doEvent(selected,probes[1]);
    a.equal(cli('start',write('start',[first,level(2),choices[1]]),file('a')).status,0);
    a.equal(cli('extend',file('a'),selected.head,write('events',[event(selected,probes[1])]),file('b')).status,0);
    const receipt=cli('verify',file('b'),after.head);
    a.equal(receipt.status,0);a(receipt.stdout.includes(after.head));
    a.equal(read(file('b')),api.checkpoint(after).text);
    a.equal(cli('extend',file('b'),after.head,write('invalid',[event(after,probes[0])]),file('c')).status,1);
    a(!fs.existsSync(file('c')));
    console.log('PASS',heads.size,'choices at the reviewed gate,',levels,'level comparisons and',grants,'grant occurrences.');
    console.log('PASS',restored,'cold checkpoints, all',wrong,'cross-branch pairs refused.',denied,'total rejection checks.');
    console.log('PASS source pins, prior choices, ordered costs, recovery, substitution and CLI replay. Desktop only.');
  }finally{
    for(const name of fs.readdirSync(work))fs.unlinkSync(file(name));
    fs.rmdirSync(work);
  }
}
try{test()}catch(e){
  console.error('Detached branch check failed',e.name,e.stack?.split('\n').filter(s=>s.includes('production-club-history32.cjs')).slice(0,3));
  process.exitCode=1;
}
