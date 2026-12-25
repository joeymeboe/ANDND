// Cross-check the final signed editions, existing game-owner reports and the
// additional interrupted profile. No browser launch or transfer here.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const log=name=>read('evidence/production/'+name+'.log');
const sha=body=>require('node:crypto').createHash('sha256').update(body).digest('hex');
const pins=require('./production-dm-releases.cjs'),pinned=require('./pinned-android-html.cjs');
const books={},pieces={};
let refusals=0;
function deny(fn){assert.throws(fn);refusals++}
function requireText(body,...needed){for(const value of needed)assert(body.includes(value),value)}
const dex='cf60ea85af6e6c4a2812606a6aea1036a64c4274194cdab2aa60b514736e3b8f';
const signer='df8f40ce2bde171c490678770c8053673cf619f7abb9bbfd3b87e5e294f89c26';
function identity(n,record){
  const v='0.'+n,[apk,html]=pins[v];
  requireText(record,'PASS','Signed APK SHA-256 '+apk,'Game SHA-256 '+html,'DEX SHA-256 '+dex,
    'same single pinned signer SHA-256 '+signer);
  assert.equal((record.match(/Signed APK SHA-256/g)||[]).length,1);
}
for(const n of [27,28,29]){
  const v='0.'+n,[apk,html]=pins[v];
  books[n]=pinned(v);
  pieces[n]=books[n].split('\n;\n');
  assert.equal(pieces[n].length,46);
  const signature=log('31/signed'+n);
  identity(n,signature);
  requireText(log('08/upgrade29'),'PASS '+v+' APK '+apk+' HTML '+html);
  deny(()=>identity(n,signature.replace(dex,'unverified')));
  deny(()=>identity(n,signature.replace(signer,'unverified')));
}
deny(()=>identity(29,log('31/candidate29')));
deny(()=>identity(29,log('31/signed28')));
const [apk,html]=pins['0.29'];
requireText(log('31/delivery29'),'VERIFIED ANDND-0.29.apk',apk);
requireText(log('31/recovery29'),apk,html,'single grant','zero external requests','Back preserved draft');
requireText(log('31/primary27'),...pins['0.27'],'uninterrupted','single grant');
requireText(log('08/mailbox27'),...pins['0.27'],'Two encrypted offline replies');
requireText(log('08/upgrade29'),'Four synthetic slots','one prior acknowledged promise','both earlier backup formats');
function changed(a,b,expected){
  const diff=[];
  for(let i=0;i<pieces[a].length;i++){
    const prev=pieces[a][i],next=pieces[b][i];
    if(i===44||i===45){
      assert.notEqual(prev,next);
      assert(prev.includes('0.'+a));
      assert(prev.replaceAll('0.'+a,'0.'+b)===next);
    }else if(prev!==next)diff.push(i);
  }
  assert.deepEqual(diff,expected);
}
changed(27,28,[37,38]);changed(28,29,[19,27,32]);
for(const [idx,name] of [[37,'dm-tactics'],[38,'dm-tactics-ui']]){
  requireText(log('31/doors28'),pins['0.28'][1],name+' '+sha(pieces[29][idx]));
}
for(const [idx,name] of [[19,'board3d'],[27,'tactics-ui'],[32,'square-ui']]){
  requireText(log('31/patch29'),html,name+' '+sha(pieces[29][idx]));
}
const signatures=[
  ['26/board29','locked model/label/keyboard parity'],
  ['26/focus29','243 control observations','0 gaps','no page errors or external requests'],
  ['26/touch29','320×568','844×390','one spell cost'],
  ['27/casting29','no-preference recovery','reduce recovery'],
  ['27/feedback29','Mid-hit motion toggle','turn reminder']
];
for(const [name,...expected] of signatures)requireText(log(name),html,...expected);
const capture=read('campaign/game-runtime.cjs').match(/const files=\[([^\]]+)\]/);
const names=[...capture[1].matchAll(/'([-a-z]+)'/g)].map(m=>m[1]);
assert.equal(new Set(names).size,16);
for(const name of names){
  const module=read('game/'+name+'.js');
  assert(books[29].includes(module),name);
}
for(const name of ['area','area-play','area-store','area-dm','dm-narrator','dm-link','dm-link-ui']){
  const body=read('game/'+name+'.js');
  assert([27,28,29].every(n=>books[n].includes(body)),name);
}
requireText(log('12/brief29'),'"answers":20','"reopens":20','"outcomes":2');
console.log('PASS signed 0.29 APK',apk,'HTML',html);
console.log('PASS 3 package and HTML pairs. Same recorded DEX and signer. Four-slot browser upgrade spans all three. Final delivery checksum and recovery report match.');
console.log('PASS 0.27 to 0.28 changed two tactical DM scripts. Their reviewed bodies remain in 0.29. Three board presentation scripts changed in 0.29. Five matching presentation reports.');
console.log('PASS 16 desktop game inputs present in signed 0.29, seven reader, narrator and pairing scripts identical in all three. Desktop route brief separate.');
console.log('PASS',refusals,'wrong signer, DEX, prior and candidate package records refused.');
console.log('LIMIT 0.27 uninterrupted primary and mailbox remain earlier observations. Only the alternate journey is verified on 0.29. No physical share, Android install or human observation inferred.');
