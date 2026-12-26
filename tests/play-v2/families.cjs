'use strict';
// Small independent contracts for systems without a reusable isolated example.
const A=require('node:assert/strict');
const {createHash}=require('node:crypto');
const hash=text=>createHash('sha256').update(text).digest('hex');
const checks={
  gates(){
    const {reachable}=require('../../campaign/reconciliation69/index.cjs');
    const a=['out',0,0],b=['in',0,0],c=['in',1,0];
    const r={plan:{entry:a},walkable:[a,b,c],cuts:[],links:[
      {a,b,oneWay:true,requires:['ticket'],reverseRequires:[]}]};
    for(const keys of [[],['wrong'],['ticket']]){
      A.deepEqual(reachable(r,keys),keys.includes('ticket')?[a,b,c]:[a]);
      A.deepEqual(reachable(r,keys,c),[c,b]);
    }
  },
  dice(){
    const roll=require('../../campaign/roll-public.cjs');
    for(let i=1;i<=20;i++)for(let j=1;j<=20;j++)for(const high of [true,false]){
      const faces=[i,j],kept=high?Math.max(i,j):Math.min(i,j);
      const p=roll.checkResult({mode:high?'advantage':'disadvantage',faces,total:kept+5,bonus:{guidance:2}});
      A.equal(p.modifier,3);A.equal(p.total,kept+5);
      A.deepEqual(p.dice.filter(x=>x.kept).map(x=>x.face),[kept,2]);
      A.deepEqual(faces,[i,j]);
    }
    A.equal(roll.checkResult({mode:'normal',faces:[21],total:21}),null);
  },
  actors(){
    const feat=require('../../campaign/character-build/feats/index.cjs');
    const race=require('../../campaign/character-build/races/index.cjs');
    const key=r=>[r.kind,r.id,r.revision,r.source.digest].join('/');
    A.deepEqual(feat.compile().map(key).sort(),feat.inventory().map(key).sort());
    for(const [builder,count] of [[feat,29],[race,92]]){
      const rows=builder.inventory();
      A.equal(new Set(rows.map(key)).size,count);
      A.equal(rows.length,count);A(rows.every(r=>/^[a-f0-9]{64}$/.test(r.source.digest)));
    }
  },
  packs(){
    const P=require('../../campaign/content-packs/compat.cjs');
    A.deepEqual(P.orderFor(['a','b'],id=>id==='a'?['b']:[]),['b','a']);
    A.throws(()=>P.orderFor(['a'],id=>[id]));
    A.equal(P.isResolved({}),false);
    A.throws(()=>P.resolve({campaign:'here',roots:[],manifests:{},objects:{}},{campaign:'there'}));
    const catalog=require('../../campaign/catalog66/index.cjs').catalog();
    for(const [id,reader] of [['death-house','house'],['mine','mine-2014']])
      A.deepEqual(catalog.filter(m=>m.id===id).map(m=>m.reader),[reader]);
  },
  memory(){
    const W=require('../../campaign/dm-witness.js');
    const packet={play:'demo',actor:'hero',speaker:'keeper',name:'Guide',tone:'neutral',
      revision:1,audience:['hero'],traits:[],claims:[],promises:[{text:'Meet tomorrow',status:'open',revision:1}]};
    const prepare=p=>W.prepare({basis:'b'.repeat(64),packet:()=>p},{head:'c'.repeat(64)},'keeper','What now?');
    const {text,expected}=prepare(packet);
    A.equal(W.read(text,expected).actor,'hero');
    A.throws(()=>prepare({...packet,audience:['hero','ally']}));
    A.throws(()=>W.read(text.replace('tomorrow','today'),expected));
    A.throws(()=>W.read(text,prepare({...packet,revision:2}).expected));
  },
  cues(){
    const S=require('../../game/scene-score.js');
    for(const [place,cue] of [['Library','fire'],['Garden','open'],['Crypt','stone']]){
      A.deepEqual([false,true,false].map(encounter=>S.cue({place,encounter})),[cue,'clash',cue]);
    }
    // A short silent synthetic clip. No voice recordings, assets or services.
    const voice=require('../../campaign/session-speech10.cjs');
    const bytes=Buffer.alloc(4454);
    for(const [offset,value] of [[0,'RIFF'],[8,'WAVEfmt '],[36,'data']])bytes.write(value,offset);
    for(const [offset,value] of [[4,4446],[16,16],[24,22050],[28,44100],[40,4410]])bytes.writeUInt32LE(value,offset);
    for(const [offset,value] of [[20,1],[22,1],[32,2],[34,16]])bytes.writeUInt16LE(value,offset);
    const edition=hash('fixture'),line='The room is quiet.',entry={edition,approved:true,locale:'en-US',role:'narrator',
      speaker:'narrator',location:'hall',revision:1,voice:hash('voice'),bytes,clip:hash(bytes),textDigest:hash(line)};
    const project=voice.prepare([entry]),state=(revision,place)=>({revision,actor:'hero',play:'demo',members:{hero:{place}}});
    const view={revision:1,actor:'hero',text:line,stamp:hash('stamp')};
    const inputs=[edition,{rules:{rooms:{hall:{line}}}},state(0,'street'),state(1,'hall'),[]];
    A.equal(project(...inputs,view).cue.clip,entry.clip);
    for(const change of [{text:'Edited line'},{pending:true},{actor:'ally'},{revision:2}])
      A.equal(project(...inputs,{...view,...change}),undefined);
    A.throws(()=>voice.prepare([{...entry,approved:false}]));
  }
};
const id=process.argv[2];
A(Object.hasOwn(checks,id));
checks[id]();
console.log('PASS family',id);
