'use strict';
// Real confirmation, cold replay and negotiated presentation, on disposable sheets.
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
function house(root){
  const load=id=>require(path.join(root,'campaign',id+'.cjs'));
  const K=load('game-runtime').Characters.house43.creator;
  const mage=K.defaults('wizard');
  Object.assign(mage.picks,{'class-book':['mage-armor','identify','shield','detect-magic','magic-missile','feather-fall'],
    'class-prepared':['mage-armor','shield','detect-magic','magic-missile']});
  const draft=K.party(K.adjust(mage),{...K.defaults('cleric'),name:'Iris'});
  const play='1'.repeat(32),width=320;
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-effects-'));
  const open=()=>load('session-desktop40').openPlaytest(dir);
  let host,view,last;
  function act(verb,title=''){
    const a=view.actions.find(a=>a.verb===verb&&a.label.startsWith(title));
    assert(a,'missing fixture choice '+verb);
    last={op:'choose',play,width,stamp:view.stamp,choice:a.id,operation:(view.revision+2).toString(16).padStart(32,'0')};
    view=host.handle(last,true);
  }
  try{
    host=open();
    view=host.handle({op:'new',play,width,draft},true);
    const initial=view.sheet.slots[0];
    act('ability','Mage Armor');assert(!view.magic);
    act('cancel');assert(!view.magic);assert.equal(view.sheet.slots[0],initial);
    act('ability','Mage Armor');act('confirm');
    const packet=view.magic;
    assert(packet,'no committed visual');
    assert.equal(packet.events.length,1);
    assert.equal(packet.events[0].kind,'ward');
    assert.equal(packet.active.length,1);
    assert.equal(view.sheet.slots[0],initial-1);
    assert.throws(()=>host.handle(last,true));
    host.close();host=open();
    const resume={op:'resume',play,width};
    const {magic,...base}=host.handle(resume,true);
    assert.deepEqual(magic.events,[]);
    assert.deepEqual(magic.active,packet.active);
    assert.deepEqual(host.handle(resume),base);
    const {magic:original,...confirmed}=view;
    assert.deepEqual(base,confirmed);
    act('switch');assert(!view.magic);
    act('switch');assert.deepEqual(view.magic.active,packet.active);
    assert.equal(view.magic.events.length,0);
    return packet;
  }finally{host?.close();fs.rmSync(dir,{recursive:true,force:true})}
}
module.exports={house};
if(require.main===module){
  const packet=house(path.resolve(process.argv[2]||'.'));
  if(process.argv[3])fs.writeFileSync(process.argv[3],JSON.stringify(packet,null,2)+'\n');
  console.log('PASS real disposable House confirmation, cancel, repeated request rejection, cold restore, both seats and prior view.',Buffer.byteLength(JSON.stringify(packet)),'cue bytes');
}
