'use strict';
const {Area:A,AreaStore:S,AreaPlay:P,area,disk}=require('./area-lib.cjs');
const assert=require('node:assert/strict');
function prepare(){
 const d=disk(),v=S.open(d);
 for(let i=0;i<2;i++)v.commit(S.add(v.data,S.fresh(area)));
 v.send(P.request(area,v.current.play,{verb:'consult',text:'I climb'}));
 return d;
}
const selectFirst=v=>v.commit({...v.data,active:v.data.slots[0].play.play});
const key=d=>S.open(d).current.play.play;
for(const mode of ['denied','throw','torn','written','lost','full','stale']){
 const d=prepare(),original=S.open(d),old=original.current,other=original.data.slots[0];
 let bad=false;
 const v=S.open({...d,read(i){if(bad)throw Error('unavailable');return d.read(i)},write(i,before,text){
   switch(mode){
     case 'denied':return false;
     case 'throw':throw Error('revoked');
     case 'torn':return d.write(i,before,text.slice(0,-3));
     case 'written':d.write(i,before,text);return false;
     case 'lost':bad=true;return d.write(i,before,text);
     case 'full':throw Error('no space');
     default:return d.write(i,before,text);
   }
 }});
 if(mode==='stale')original.commit({...original.data,large:true});
 assert.throws(()=>selectFirst(v));
 const reopened=S.open(d);
 assert.equal(key(d),['written','lost'].includes(mode)?other.play.play:old.play.play);
 assert.deepEqual(reopened.data.slots,[other,old]);
 if(mode==='torn')assert(reopened.recovered);
 if(reopened.current.play.play!==old.play.play)reopened.commit({...reopened.data,active:old.play.play});
 const cmd=P.request(area,reopened.current.play,{verb:'confirm'});
 const h=reopened.send(cmd);assert.deepEqual(S.open(d).send(cmd),h);
 assert.equal(S.open(d).current.play.revision,2);
 assert.deepEqual(S.open(d).data.slots[0],other);
 console.log('PASS switching under',mode,'one coherent active play, unchanged neighbor and one resumed action');
}
const d=prepare(),v=S.open(d);
for(let i=2;i<12;i++)v.commit(S.add(v.data,S.fresh(area)));
const before=d.rows.slice();
assert.throws(()=>v.commit(S.add(v.data,S.fresh(area))));
assert.throws(()=>v.commit(S.add(v.data,v.current)));
assert.deepEqual(d.rows,before);
const bad=A.copy(v.data);bad.slots[1].board={};
assert.throws(()=>v.commit(bad));assert.deepEqual(d.rows,before);
const broken=disk();broken.rows.splice(0,2,'invalid','truncated');
assert.throws(()=>S.open(broken));assert.deepEqual(broken.rows,['invalid','truncated']);
const conflict=prepare(),other=prepare();
conflict.rows[0]=other.rows[0];assert.throws(()=>S.open(conflict),/conflict/i);
console.log('PASS twelve isolated plays, capacity refusal, bad board, double corruption and divergent generation chain.');
const oversize=A.copy(v.data);
const b=oversize.slots[0];
const sample='🚣'.repeat(175);
const receipt=P.step(area,b.play,P.request(area,b.play,{verb:'consult',text:sample})).history[0];
b.play.history=Array.from({length:1800},(_,i)=>({...receipt,id:'capacity-'+i}));
b.play.revision=b.play.history.length;
assert.throws(()=>v.commit(oversize),/too large/i);assert.deepEqual(d.rows,before);
console.log('PASS UTF-8 staging limit reached before writing either generation.');
