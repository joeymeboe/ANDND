// Mailbox boundaries using public fictional sheets and an in-memory WebCrypto
// key. No key material, campaign state, files, providers or phone connection.
'use strict';
const assert=require('node:assert/strict');
const {Area:A,AreaPlay:P,Characters:C,DMLink:L}=require('../campaign/game-runtime.cjs');
const K=C.creator2;
const size=x=>A.size(A.canonical(x));
const envelope=draft=>({kind:'campaign',id:'a'.repeat(40),pair:'b'.repeat(40),gzip:false,
  request:{op:'new',play:'c'.repeat(32),width:320,draft}});
const cart=['calligrapher','woodcarver','glassblower','bearings','whetstone','light-hammer',
  'fishing','herbalism','piton','travel','chalk','lantern','hide','disguise','backpack',
  'crossbow','panflute','javelin','cartographer','candle'];
function large(seed,rows=20,cls='wizard'){
  const d=K.defaults(cls);
  let code=0x4e00+seed*400;
  const text=n=>Array.from({length:n},()=>String.fromCharCode(code++)).join('');
  d.name=text(30);d.ability=K.rollAbilities(()=>6);
  d.origin=cls==='cleric'?'Half-Elf':'Gnome';d.background='GuildArtisan';
  d.picks={'gear-mode':['funds'],...K.rollFunds(d.cls,()=>4),'note-alignment':['LG'],
    'bg-plan':['custom'],'bg-feature':['GuildMerchant'],'bg-language-count':['1'],
    'bg-tools':['leatherworker'],'bg-skills':['Sleight of Hand','Animal Handling']};
  for(const key of ['personality','ideals','bonds','flaws'])d.picks['note-'+key]=[text(80)];
  cart.slice(0,rows).forEach((type,i)=>{
    d.picks['gear-buy-'+(i+1)]=[type];
    d.picks['gear-count-'+(i+1)]=[['candle','chalk'].includes(type)?'100':'1'];
  });
  if(cls==='cleric')Object.assign(d.picks,{'gear-buy-7':['wood-shield'],'gear-buy-19':['quarterstaff'],
    'gear-ready':['quarterstaff'],'class-subclass':['knowledge'],'origin-skills':['Arcana','History'],
    'class-knowledge':['Arcana','History'],'bg-variant':['GuildMerchant']});
  for(const field of K.options(d).fields){
    if(['class-book','class-cantrips','class-skills','class-knowledge-replacement'].includes(field.id)||
       cls==='cleric'&&field.id==='class-prepared')
      d.picks[field.id]=Object.keys(field.options).sort((a,b)=>b.length-a.length).slice(0,field.count);
  }
  const ready=K.adjust(d),review=K.review(ready,seed?'ally':'hero');
  assert.equal(review.gear.overCapacity,false);
  assert.equal(review.gear.inventory.length,rows);
  if(cls==='wizard'){
    assert.equal(ready.picks['class-book'].length,6);
    assert.equal(ready.picks['class-prepared'].length,6);
  }else{
    assert.equal(ready.picks['class-knowledge-replacement'].length,2);
    assert(review.gear.shield&&review.gear.armor);
  }
  assert.equal(A.size(ready.name),90);
  assert.equal(ready.ability.rolls.length,6);
  for(const key of ['personality','ideals','bonds','flaws'])assert.equal(A.size(ready.picks['note-'+key][0]),240);
  return ready;
}
const aad=direction=>Buffer.from('ANDND.dm.1.'+direction);
async function plaintext(key,wire){
  const bytes=Buffer.from(wire,'base64url');
  const body=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.subarray(0,12),additionalData:aad('ask')},
    key,bytes.subarray(12));
  assert(body.byteLength<=6000);assert(wire.length<8192);
  return A.parse(Buffer.from(body).toString('utf8'),6000,7);
}
// Exercise the receive-side schema checks independently of seal().
async function fixture(key,body,direction='ask'){
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(direction)},key,
    Buffer.from(typeof body==='string'?body:A.canonical(body)));
  return Buffer.concat([iv,Buffer.from(cipher)]).toString('base64url');
}
async function run(){
  const key=await crypto.subtle.generateKey({name:'AES-GCM',length:128},false,['encrypt','decrypt']);
  const party=K.party(large(0),large(1)),message=envelope(party);
  const before=A.canonical(message);
  assert(size(message)>6000);
  const wire=await L.seal(key,'ask',message);
  const packed=await plaintext(key,wire);
  assert.equal(packed.kind,'campaign-start2');
  assert.equal(packed.request.draft.picks['gear-cart'].length,40);
  assert.equal(packed.request.draft.ally.picks['gear-cart'].length,40);
  assert.equal(A.canonical(message),before);
  const restored=await L.open(key,'ask',wire);
  assert.deepEqual(restored,message);
  assert.deepEqual(K.members(restored.request.draft),K.members(party));
  assert(P.canBuild({startLevel:1,heroes:{creator:2,classes:['wizard']}},restored.request.draft));
  const clerics=envelope(K.party(large(0,20,'cleric'),large(1,20,'cleric')));
  assert(size(clerics)>6000);
  const other=await L.seal(key,'ask',clerics);
  await plaintext(key,other);
  assert.deepEqual(await L.open(key,'ask',other),clerics);
  const mixed=envelope(K.party(large(0),large(1,19)));
  mixed.request.width=390;mixed.gzip=true;
  assert(size(mixed)>6000);
  assert.deepEqual(mixed.request.draft.ally.picks['gear-buy-20'],['none']);
  assert.deepEqual(await L.open(key,'ask',await L.seal(key,'ask',mixed)),mixed);
  // A normal start stays byte-for-byte in the classic JSON representation.
  const companion=K.defaults('cleric');companion.ability=K.rollAbilities(()=>5);
  const normal=envelope(K.party(K.defaults('fighter'),K.adjust(companion)));
  const small=envelope(C.creator.party(C.creator.defaults('fighter'),C.creator.defaults('wizard')));
  for(const m of [small,normal,{kind:'campaign-pair',id:'d'.repeat(40),version:1}]){
    const w=await L.seal(key,'ask',m);
    assert.deepEqual(await plaintext(key,w),m);assert.deepEqual(await L.open(key,'ask',w),m);
  }
  const atLimit={text:'x'.repeat(6000-size({text:''}))};
  assert.equal(size(atLimit),6000);
  assert.deepEqual(await L.open(key,'ask',await L.seal(key,'ask',atLimit)),atLimit);
  await assert.rejects(L.seal(key,'ask',{text:atLimit.text+'x'}));
  await assert.rejects(L.seal(key,'reply',message));
  await assert.rejects(L.seal(key,'ask',packed));
  await assert.rejects(L.open(key,'reply',wire));
  await assert.rejects(L.open(key,'ask',await fixture(key,{...packed,kind:'campaign-start3'})));
  // Edition, choice and cost validation stay strict on both ends.
  for(const edit of [
    m=>{m.request.op='resume'},m=>{m.request.width=375},m=>{m.request.extra=0},
    m=>{m.request.draft.creator=1},m=>{m.request.draft.ally.creator=1},
    m=>{m.request.draft.ally.ability.rolls[0][0]=7},m=>{m.request.draft.picks.unknown=['x']},
    m=>{m.request.draft.ally.picks['class-book'].pop()},
    m=>{m.request.draft.ally.name=m.request.draft.name},m=>{m.request.draft.unknown=0}
  ]){
    const bad=structuredClone(message);edit(bad);
    await assert.rejects(L.seal(key,'ask',bad));
    const invalid=structuredClone(packed);edit(invalid);
    await assert.rejects(L.open(key,'ask',await fixture(key,invalid)));
  }
  for(const edit of [
    p=>{p['gear-cart'].push('none')},p=>{p['gear-cart'][0]='plate'},
    p=>{p['gear-cart'].pop()},p=>{p['gear-cart'][1]=1},p=>{p['gear-cart'][3]='-100'},
    p=>{p['gear-cart'][0]=p['gear-cart'][2]},p=>{p['gear-buy-1']=['none']},
    p=>{p['gear-count-20']=['100']},p=>{delete p['gear-cart']},p=>{p['gear-cart']=[[['nested']]]}
  ]){
    const bad=structuredClone(packed);edit(bad.request.draft.ally.picks);
    await assert.rejects(L.open(key,'ask',await fixture(key,bad)));
  }
  const duplicate=A.canonical(packed).replace('"gear-cart":','"gear-cart":[],"gear-cart":');
  await assert.rejects(L.open(key,'ask',await fixture(key,duplicate)));
  const deep=structuredClone(packed);deep.request.draft.ally.ability.rolls[0][0]=[6];
  await assert.rejects(L.open(key,'ask',await fixture(key,deep)),/levels/);
  await assert.rejects(L.open(key,'ask',await fixture(key,{kind:'other',v:[[[[[[0]]]]]]})),/levels/);
  await assert.rejects(L.open(key,'reply',await fixture(key,packed,'reply')));
  console.log('Creator 43 · 2 rolled wizards, 40 purchases, 8 full notes · '+size(message)+' B → '+size(packed)+' B · '+wire.length+' wire characters. Legacy and malformed cases passed.');
}
run().catch(e=>{console.error(e);process.exitCode=1});
