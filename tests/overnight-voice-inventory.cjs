'use strict';
// Only the original public N40 script is used here. Every review digest is a
// synthetic fixture. Neither the private ledger nor a real cast is modified.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {inventory,reconcile,binding}=require('../tools/voice-inventory.cjs');
const {digest:sha}=require('../campaign/rules-expansion/record.cjs');
const base=path.resolve(__dirname,'../evidence/production/spells/overnight/voices');
const clips=require(path.join(base,'fixture.json'));
const [npc,,,passage]=clips;
const x={rules:{actors:['keeper'],locations:{entry:'other'},reviewed:{},
  rooms:{reedbank:{line:passage.line}},actions:{
    seat:{line:npc.line,person:'keeper'},unconfirmed:{line:npc.line,person:'unknown'},
    notice:{line:npc.line},check:{line:npc.line,person:'keeper',skill:'Persuasion'}}},
  inventory:{entry:'other'}};
const rows=inventory(x,passage.edition),eligible=rows.filter(r=>!r.reason);
assert.equal(eligible.length,2);
const takes=eligible.map(r=>{
  const c=r.role==='npc'?npc:passage;
  const t={passage:r.passage,revision:r.revision,textDigest:r.textDigest,locale:r.locale,
    role:r.role,speaker:r.speaker,identityReview:sha('demo identity'),consentReview:sha('demo consent'),
    rightsReview:sha('demo rights'),direction:sha('demo delivery'),voice:c.voice,
    voiceRevision:1,clipRevision:1,clip:c.clip};
  t.recording=binding(r,t).recording;
  return t;
});
const read=clip=>fs.readFileSync(path.join(base,clip+'.wav'));
const {summary}=reconcile(rows,takes,read);
assert.equal(summary.holds.listen,2);
assert.equal(summary.holds['unknown-speaker'],1);
assert.equal(summary.holds['conditional-or-mixed'],2);
assert.equal(summary.holds['unclassified-action'],1);
assert.equal(summary.holds['roll-prefixed'],1);
assert.equal(summary.approved,0);
for(const [delta,want] of [[{identityReview:null},'identity'],[{consentReview:null},'rights-or-consent'],
  [{rightsReview:null},'rights-or-consent'],[{clipRevision:2},'unbound-take'],
  [{voiceRevision:2},'unbound-take'],[{revision:sha('different')},'stale-source']]){
  const {summary}=reconcile(rows,[{...takes[0],...delta}],()=>assert.fail('No media access before binding'));
  assert.equal(summary.holds[want],1);
}
const stale=inventory(x,sha('new reader'));
assert.equal(reconcile(stale,takes,()=>assert.fail()).summary.holds['stale-source'],2);
assert.equal(reconcile(rows,takes,()=>null).summary.holds['invalid-media'],2);
assert.throws(()=>reconcile(rows,[takes[0],takes[0]],read));
console.log('Two public pending listens, zero approvals. Reader, author, consent, rights, media and revision holds passed.');
