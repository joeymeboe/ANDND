'use strict';
const assert=require('node:assert/strict');
const {Characters:C}=require('../campaign/game-runtime.cjs');
const {library}=require('../campaign/character-build/spells.cjs');
const {digest}=require('../campaign/dm-spell-lists.cjs');
const N=require('../campaign/character-build/feats/nieb-next.cjs');
const M=require('../campaign/character-build/feats/nieb-casting.cjs');
const {keyOf}=require('../campaign/character-build/validate.cjs');
const actor='ally',acquisition='test-only';
const report=[];
for(const revision of ['2014','nieb']){
  const pin=N.snapshot(revision),reader=N.open(pin),newer=revision==='nieb';
  const create=cls=>structuredClone(C.creator2.review(C.house43.creator.defaults(cls),actor).actor);
  const mage=create('wizard'),fighter=create('fighter');
  const ctx={actor,seat:actor,level:1,pin:revision,switches:{feats:true},spent:[],owned:[],
    acquisition,award:{actor,id:acquisition,kind:'feat',verified:true,level:1}};
  function inspect(slug,sheet,picks,event=null,refuse=false,change={}){
    const row=reader.rows.find(r=>r.data.slug===slug);
    const c={...ctx,sheet,approved:[digest,row.source.digest],...change};
    const q=M.read(pin,keyOf(row),c,picks,event);
    assert(!q.eligible&&!q.grants.length);
    assert.equal(q.inspected,!refuse,slug+' '+revision);
    report.push({slug,revision,...q});return q.details;
  }
  const book={ritualBook:{actor,instance:'folio',group:'feat-phb-ritual-caster',present:true,inHand:true}};
  const rituals={list:'wizard',picks:['alarm','identify']};
  const study={revision:3,source:{kind:'spellbook',instance:'source-book',actor,revision:3,verified:true,present:true,
    ref:library.reference('detect-magic')},budget:{minutes:120,copper:5000},
    window:{actor,revision:3,complete:true,verified:true,uninterrupted:true,minutes:120}};
  assert.deepEqual(inspect('ritual-caster',fighter,rituals,study,false,book).after,{minutes:0,copper:0});
  inspect('ritual-caster',fighter,rituals,{...study,budget:{minutes:119,copper:5000}},true,book);
  inspect('ritual-caster',fighter,rituals,study,true,{ritualBook:{...book.ritualBook,inHand:false}});
  const initiate={list:'cleric',picks:['guidance','sacred-flame'],first:'bless'};
  assert.deepEqual(inspect('magic-initiate',mage,initiate).revisedFundedRanks,newer?[1]:[]);
  inspect('magic-initiate',mage,initiate,null,true,{approved:[digest]});
  const sniper={list:'wizard',picks:['chill-touch']};
  const hit={spell:'fire-bolt',cover:'half'};
  const outcome=inspect('spell-sniper',mage,sniper,hit);
  assert.equal(outcome.rangeFeet,240);assert.equal(!!outcome.score,newer);
  inspect('spell-sniper',mage,sniper,{...hit,cover:'total'},true);
  inspect('spell-sniper',fighter,sniper,null,true);
  const pick=newer?{element:'acid',cantrip:'acid-splash',increase:'int',casting:'int'}:{element:'fire'};
  const roll={spell:newer?'acid-splash':'fire-bolt',sides:newer?6:10,faces:[1],treatOnes:true,resistant:true,immune:false};
  assert.deepEqual(inspect('elemental-adept',mage,pick,roll).dice,[2]);
  inspect('elemental-adept',mage,pick,{...roll,spell:'ray-of-frost'},true);
  inspect('elemental-adept',mage,pick,roll,true,{spent:[acquisition]});
}
if(process.argv.includes('--evidence'))require('node:fs').writeFileSync(require('node:path').join(__dirname,
  '../evidence/production/spells/overnight/nieb-next/casting.json'),JSON.stringify(report,null,2)+'\n');
console.log({comparisons:report.filter(x=>x.inspected).length,refusals:report.filter(x=>!x.inspected).length,grants:0});
