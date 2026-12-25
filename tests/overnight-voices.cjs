'use strict';
// Original test script. Run --prepare explicitly to replace the public fixture.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {digest:sha}=require('../campaign/rules-expansion/record.cjs');
const {prepare,project}=require('../campaign/session-speech10.cjs');
const dir=path.resolve(__dirname,'../evidence/production/spells/overnight/voices');
const ledger=path.join(dir,'fixture.json'),edition=sha('public pier demo 1');
function render(){
  const {execFileSync}=require('node:child_process');
  const dirTemp=fs.mkdtempSync('/tmp/andnd-public-lines-'),tmp=path.join(dirTemp,'take.wav');
  const host='/run/host/usr',local=fs.existsSync(host+'/bin/espeak-ng');
  const command=local?host+'/lib64/ld-linux-x86-64.so.2':'espeak-ng';
  const args=local?['--library-path',host+'/lib64',host+'/bin/espeak-ng','--path='+host+'/share']:[];
  const engine="eSpeak NG";
  const rows=[
    ['keeper','seat',34,158,'I saved you a seat.'],
    ['keeper','ready',34,158,'The boat is ready.'],
    ['guide','chair',68,178,'I saved you a seat.'],
    ['narrator','reedbank',43,142,'A cold wind stirs the reeds.']
  ].map(([speaker,location,pitch,rate,line])=>{
    const profile={engine,locale:'en-US',pitch,rate};
    execFileSync(command,[...args,'-v','en-us','-p',String(pitch),'-s',String(rate),'-w',tmp,line],{stdio:"inherit"});
    const wav=fs.readFileSync(tmp),clip=sha(wav);
    fs.writeFileSync(path.join(dir,clip+'.wav'),wav);
    return {edition,role:speaker==='narrator'?'narrator':'npc',speaker,location,revision:1,
      voice:sha(JSON.stringify(profile)),profile,locale:profile.locale,line,textDigest:sha(line),
      clip,ms:Math.round((wav.length-44)/44.1),size:wav.length};
  });
  fs.unlinkSync(tmp);fs.rmdirSync(dirTemp);
  fs.writeFileSync(ledger,JSON.stringify(rows,null,2)+'\n');
}
if(require.main===module&&process.argv[2]==='--prepare')render();
const cast=JSON.parse(fs.readFileSync(ledger)).map(r=>({...r,approved:true,bytes:fs.readFileSync(path.join(dir,r.clip+'.wav'))}));
const demo=prepare(cast);
const play='f'.repeat(32);
function sample(i,revision=i+1,actor='hero'){
  const {speaker,location,line,role}=cast[i];
  const before={play,actor,revision:revision-1,members:{[actor]:{place:'pier'}},npc:{}};
  const after=structuredClone(before);after.revision++;
  const view={actor,revision,stamp:sha('decision '+revision),journal:[],text:'The pier.'};
  const rules={rooms:{},actions:{}},rows=[];
  if(role==='npc'){
    rules.actions[location]={line,person:speaker};
    rows.push({line,cause:'action.'+location,audience:[actor]});
    after.npc[speaker]=[{speaker:actor,witnesses:[actor],choice:location}];
    after.members[actor].lines=[line];view.journal.push(line);
  }else{
    after.members[actor].place=location;
    rules.rooms[location]={line};view.text=line;
  }
  return [edition,{rules},before,after,rows,view];
}
function ready(...args){
  const fixture=sample(...args);
  return {...fixture.at(-1),speech:demo(...fixture)};
}
if(require.main===module){
  for(const i of [0,1,2,3]){
    const args=sample(i);
    assert.equal(project(...args),undefined);
    const r=demo(...args);
    assert.equal(r.cue.clip,cast[i].clip);
    assert.deepEqual(Object.keys(r).sort(),['bytes','cue']);
    assert(!JSON.stringify(r.cue).includes(cast[i].line));
    assert.equal(demo(...sample(i,7,'ally')).cue.actor,'ally');
    assert.equal(demo(...args).cue.occurrence,r.cue.occurrence);
    assert.notEqual(demo(...sample(i,7)).cue.occurrence,r.cue.occurrence);
    assert(!demo(sha('stale'),...args.slice(1)));
  }
  assert.equal(ready(0).speech.cue.voice,ready(1).speech.cue.voice);
  assert.notEqual(ready(0).speech.cue.voice,ready(2).speech.cue.voice);
  for(const edit of [a=>a[4][0].audience=[],a=>a[3].npc.keeper[0].declined=true,
    a=>a[3].npc.keeper[0].witnesses=[],a=>a[5].journal.push('Another line.'),
    a=>a[1].rules.actions.seat.person='guide',a=>a[5].actor='ally',a=>a[5].revision++,
    a=>a[5].pending=true,a=>a[3].fight={},a=>a[5].stepReceipt={},a=>a[2].play='a'.repeat(32)]){
    const a=sample(0);edit(a);assert(!demo(...a));
  }
  const passage=sample(3);passage[5].text+=' A new line.';assert(!demo(...passage));
  for(const extra of [{approved:false},{locale:'xx'},{clip:sha('missing')},{bytes:Buffer.alloc(9000)}])
    assert.throws(()=>prepare([{...cast[0],...extra}]));
  assert.throws(()=>prepare([...cast,cast[0]]));
  assert.throws(()=>prepare([cast[0],{...cast[1],voice:cast[2].voice}]));
  console.log('4 public clips, 3 voices, both viewers, identity, revision, audience and registration refusals passed');
}
module.exports={ready,play};
