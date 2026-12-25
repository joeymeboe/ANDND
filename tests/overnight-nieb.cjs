'use strict';
// Public class defaults and synthetic awards only. No production activation.
const assert=require('node:assert/strict');
const {writeFileSync}=require('node:fs');
const {join}=require('node:path');
const {Characters:C}=require('../campaign/game-runtime.cjs');
const legacy=require('../campaign/character-build/feats/index.cjs');
const {keyOf}=require('../campaign/character-build/validate.cjs');
const {build}=require('../campaign/character-build/templates.cjs');
const {crosswalk}=require('../campaign/character-build/feats/nieb-sources.cjs');
const N=require('../campaign/character-build/feats/nieb.cjs');
const index=crosswalk(),original=legacy.compile();
assert.equal(index.digest,'17262493ca7ba77ceb962c99274710feab6bc9f70f9f3828c06018f5c959e8b9');
assert.equal(index.base.length,42);
assert.equal(index.collection.length,98);
assert.equal(index.collection.reduce((n,r)=>n+r.sections.length,0),99);
assert.equal(index.collection.filter(r=>r.disposition==='outside-phb').length,35);
assert.equal(index.collection.filter(r=>r.disposition==='excluded').length,21);
assert.equal(index.collection.filter(r=>r.disposition==='held').length,40);
assert.deepEqual(index.collection.filter(r=>r.sections.length>1).map(r=>r.slug),['revenant-blade']);
assert.throws(()=>crosswalk(['x'],{general:['x','x!']}));
assert.throws(()=>crosswalk(['x','x'],{general:[]}));
assert.equal(crosswalk(['x'],{general:['renamed-x']}).base[0].disposition,'unlisted');
assert.throws(()=>N.open('missing',N.pins.nieb));
assert.throws(()=>N.open('nieb',N.pins['2014']));
assert.throws(()=>N.open('2014'));
let yes=0,no=0,events=0;
for(const revision of ['2014','nieb']){
  const revised=revision==='nieb',e=N.open(revision,N.pins[revision]);
  assert.equal(e.rows.length,42);
  assert.deepEqual(e.rows.map(r=>r.id).sort(),index.base.map(r=>r.id).sort());
  const approved=e.rows.map(r=>r.source.digest);
  for(const actor of ['hero','ally']){
    let sheet=structuredClone(C.creator2.review(C.house43.creator.defaults('fighter'),actor).actor);
    for(const level of [1,2]){
      if(level===2)sheet=structuredClone(C.growth.apply(sheet,{level,picks:{}}));
      const acquisition=actor+'-test-'+level;
      const c={actor,seat:actor,sheet,level,pin:revision,approved,acquisition,
        award:{kind:'feat',actor,level,id:acquisition,verified:true},owned:[],spent:[],switches:{feats:true}};
      const before=structuredClone(c);
      for(const row of e.rows){
        const key=keyOf(row);
        const picks=row.data.slug==='resilient'?{stat:['wis']}:{};
        function deny(change={},choice=picks){
          const result=e.evaluate(key,{...c,...change},choice);
          assert(!result.eligible&&result.reasons.length);assert.deepEqual(result.grants,[]);no++;
        }
        if(row.route==='held'){deny();continue}
        const preview=e.evaluate(key,c,picks);
        assert(preview.eligible,preview.reasons.join(', '));yes++;
        for(const g of preview.grants){
          assert.equal(g.actor,actor);assert.equal(g.acquisition,acquisition);assert.deepEqual(g.provider,key);
        }
        deny({award:null});deny({owned:[row.id]});deny({spent:[acquisition]});deny({switches:{}});
        deny({seat:actor==='hero'?'ally':'hero'});deny({approved:[]});deny({award:{...c.award,level:20}});
        deny({award:{...c.award,kind:'level'}});deny({pin:revised?'2014':'nieb'});deny({},{...picks,hp:100});
        const effects=preview.grants.map(g=>g.effect);
        // Standalone cap boundary, independent of the House level ceiling.
        const gate=build({...row,grants:[row.grants[0]]});
        const threshold=n=>gate({context:{...c,scores:{con:n,wis:n}},picks});
        assert.equal(threshold(19).grants[0].after,20);
        assert.equal(threshold(20).eligible,false);
        if(row.data.slug==='resilient'){
          deny({},{});deny({},{stat:['hp']});deny({},{stat:['con','int']});
          assert.deepEqual(effects[0],{type:'ability',id:'wis',before:13,after:14,amount:1,modifier:2});
          assert.deepEqual(effects[1],{type:'proficiency',category:'save',id:'wis',added:true,before:1,after:4});
          for(const stat of ['str','dex','con','int','wis','cha']){
            const x=e.evaluate(key,c,{stat:[stat]});
            assert(x.eligible);yes++;
            const save=x.grants[1].effect;
            assert.equal(save.added,!['str','con'].includes(stat));
            assert.equal(save.after,Math.floor((sheet.scores[stat]+1-10)/2)+2);
          }
          assert(!e.event(key,c,picks,{kind:'instant-death',failures:0}).eligible);
          continue;
        }
        assert.equal(row.data.variant,revised?'rework-before-original':'2014');
        assert.equal(effects.length,revised?5:2);
        assert.deepEqual(effects[0],{type:'ability',id:'con',before:15,after:16,amount:1,modifier:3});
        const expect=(event,want)=>{
          assert.deepEqual(e.event(key,c,picks,event),{eligible:true,delta:want});events++;
        };
        expect({kind:'hit-die',face:1,missing:10},{healed:6});
        expect({kind:'hit-die',face:9,missing:14},{healed:12});
        expect({kind:'hit-die',face:9,missing:1},{healed:1});
        if(level===1){
          const draft=C.house43.creator.defaults('wizard');
          Object.assign(draft.ability.base,{str:13,con:8});
          const wizard=structuredClone(C.creator2.review(draft,actor).actor);
          assert.equal(wizard.scores.con,9);
          const result=e.event(key,{...c,sheet:wizard},picks,{kind:'hit-die',face:1,missing:3});
          assert.deepEqual(result,{eligible:true,delta:{healed:2}});events++;
        }
        expect({kind:'death-save',advantage:false,disadvantage:true},{mode:revised?0:-1});
        expect({kind:'death-save',advantage:false,disadvantage:false},{mode:revised?1:0});
        expect({kind:'death-save',advantage:true,disadvantage:false},{mode:1});
        expect({kind:'instant-death',failures:0},revised?{hp:0,failures:1,dead:false}:{dead:true});
        expect({kind:'instant-death',failures:2},revised?{hp:0,failures:3,dead:true}:{dead:true});
        expect({kind:'exhaustion',total:null},{gain:1});
        if(revised){
          expect({kind:'exhaustion',total:14},{gain:1});expect({kind:'exhaustion',total:15},{gain:0});
        }else assert(!e.event(key,c,picks,{kind:'exhaustion',total:15}).eligible);
        assert(!e.event(key,c,picks,{kind:'hit-die',face:11,missing:1}).eligible);
        assert(!e.event(key,{...c,spent:[acquisition]},picks,{kind:'instant-death',failures:0}).eligible);
      }
      assert.deepEqual(c,before);
    }
  }
}
assert.equal(original.length,29);
assert.deepEqual(legacy.compile(),original);
assert.equal(original.filter(r=>r.id==='feat-phb-durable'&&r.route==='held').length,2);
const report={yes,no,events,legacy:original.length,pins:N.pins,index:index.digest};
if(process.argv.includes('--evidence')){
  const dest=join(__dirname,'../evidence/production/spells/overnight/nieb');
  for(const [file,data] of Object.entries({report,index}))
    writeFileSync(join(dest,file+'.json'),JSON.stringify(data,null,2)+'\n');
}
console.log(report);
