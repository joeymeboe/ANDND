'use strict';
const assert=require('node:assert/strict');
const {plain}=require('../../validate.cjs');
const {talents,disciplines,preview,resolve}=require('./index.cjs');
const byId=id=>disciplines.find(d=>d.id===id);
const modes=disciplines.flatMap(d=>d.modes);
const printed=modes.filter(m=>m.id!=='grasp-boost'&&m.traits?.length!==2);
const input=(id,mode=null,cost=0,level=5)=>({id,mode,cost,level,intelligence:16});
const view=(...args)=>preview(input(...args));
plain({talents,disciplines});
assert.equal(printed.length,178);
assert.equal(new Set([...talents,...disciplines].map(d=>d.id)).size,52);
assert.equal(talents.length,12);
assert.deepEqual(['avatar','awakened','immortal','nomad','wu-jen'].map(f=>disciplines.filter(d=>d.family===f).length),[8,9,10,5,8]);
assert.deepEqual(modes.filter(m=>m.holds?.length).map(m=>m.id).sort(),[
  'bestial-claws','breath-of-the-black-dragon','find-creature','item-lore','ransack-mind','shadow-beasts','wandering-mind']);
assert.deepEqual(modes.flatMap(m=>m.spellIds??[]),['identify']);
assert.equal(view('nomadic-mind','item-lore',3).effect.onFullDuration.spell.grant,false);

// Optional independent check against a local, page-separated extraction.
// Do not commit the source or log its contents.
if(process.argv[2]){
  const pages=require('node:fs').readFileSync(process.argv[2],'utf8').replaceAll('’',"'")
    .split('\f').map(p=>p.replace(/\s+/g,' '));
  const printedIndex=pages[9].split('Avatar Disciplines ')[1].split('Discipline Descriptions')[0];
  const expected=['Avatar','Awakened','Immortal','Nomad','Wu Jen'].map(name=>{
    const rows=disciplines.filter(d=>d.family===name.toLowerCase().replace(' ','-'));
    return [name+' Disciplines',...rows.map(d=>d.name)];
  }).flat().slice(1).join(' ');
  assert.equal(printedIndex.trim()===expected,true,'UA order index differs');
  for(const t of talents)assert(pages[t.page-1].includes(t.name+' Psionic Talent '),t.id);
  const headings=pages.slice(9,27).join(' ').match(/\([1-7](?:–[67])? psi/g);
  assert.equal(headings.length,printed.length);
  for(const m of printed){
    const key=m.name.replace(/^Grasp /,'')+' (';
    const data=pages[m.page-1].split(key)[m.id==='grasp-move'?2:1];
    const match=data?.match(/^(\d)(?:–([67]))? psi(; conc\.)?/);
    assert(match,m.id);
    assert.equal(Number(match[1]),m.costs[0]??m.minimumPsi,m.id);
    if(m.costs.length){
      assert.equal(!!match[3],m.concentration,m.id);
      const extra={ 'visions-of-despair':5,'step-from-sight':5,'phantom-foe':5,'watery-grasp':5,'water-whip':5 };
      const top=Math.min(5,Number(match[2]??extra[m.id]??match[1]));
      const prices=[1,2,3,4,5].filter(n=>n>=Number(match[1])&&n<=top&&!(m.id==='move'&&n===4));
      assert.deepEqual(m.costs,prices,m.id);
    }
  }
  console.log('PASS UA index, talent pages and 178 printed mode headings including cost and concentration checks');
}

const counts=[];
for(const [i,limit] of [2,2,3,3,5].entries()){
  const level=i+1;
  let tested=0;
  for(const d of disciplines){
    const focus=view(d.id,'focus',0,level);
    assert.equal(focus.concentration,false);
    assert.equal(focus.duration,'focus');
    assert.equal(new Set(d.modes.map(m=>m.id)).size,d.modes.length);
    for(const m of d.modes){
      if(m.excluded){
        assert(m.minimumPsi>5&&!m.costs.length);
        assert.throws(()=>view(d.id,m.id,m.minimumPsi,level));
        continue;
      }
      for(const cost of m.costs){
        if(cost>limit){assert.throws(()=>view(d.id,m.id,cost,level));continue;}
        const r=view(d.id,m.id,cost,level);
        plain(r);
        assert.equal(r.cost,cost);
        assert.equal(r.dc,level===5?14:13);
        assert(r.target&&r.timing&&r.duration&&r.effect&&Object.keys(r.effect).length);
        assert(!/"(?:perPsi|byPsi|talentDice)":/.test(JSON.stringify(r)));
        tested++;
      }
    }
  }
  for(const t of talents){
    const value=view(t.id,null,0,level);
    assert.equal(value.cost,0);
    assert.equal(value.concentration,false);
    if(value.effect.damage)assert.equal(value.effect.damage.count,level===5?2:1);
    assert.throws(()=>view(t.id,'focus',0,level));
    assert.throws(()=>view(t.id,null,1,level));
  }
  counts.push(tested);
}
assert.deepEqual(counts,[123,123,189,189,322]);
assert.equal(modes.filter(m=>m.excluded).length,32);
assert.throws(()=>view('mastery-of-force','move',4));
assert.throws(()=>view('beacon',null,0,6));
assert.throws(()=>view('mastery-of-fire','combustion',1.5));
assert.deepEqual([2,3,5].map(n=>view('mastery-of-force','move',n).target.maxLb),[25,50,250]);
assert.deepEqual([2,3,4,5].map(n=>view('nomadic-mind','wandering-mind',n).effect.onFullDuration.skillCount),[1,1,2,2]);
assert.equal(view('psychic-phantoms','phantom-foe',5).effect.tick.damage.count,3);
assert.equal(view('nomadic-chameleon','step-from-sight',5).target.max,2);
assert.equal(view('mantle-of-awe','focus').effect.chaChecks,1);
assert.equal(view('mastery-of-force','grasp-move',5).requiresMode,'grasp');
const transformations=modes.filter(m=>m.group==='bestial-transformation');
assert.equal(transformations.length,22);
assert.equal(transformations.filter(m=>m.traits.length===2).length,15);
for(const m of transformations){
  assert.equal(m.costs[0],m.traits.reduce((n,t)=>n+t.price,0));
  assert.equal(new Set(m.traits.map(t=>t.name)).size,m.traits.length);
}
const target={hp:18,maxHp:20,temp:3,size:'large',saves:{int:1,dex:1,str:1,con:1,cha:1,wis:1}};
const draw=(...values)=>sides=>{const v=values.shift();assert(v>0&&v<=sides);return v};
const thrust=resolve(input('mind-thrust'),target,draw(1,7,6),{focus:'psychic-assault'});
assert.deepEqual([thrust.damage.damage,thrust.target.hp,thrust.target.temp],[15,6,0]);
assert.equal(resolve(input('mind-thrust'),target,draw(13)).damage,undefined);
assert.equal(resolve(input('energy-beam'),target,draw(2,3,4),{type:'fire',focus:'mastery-of-fire'}).damage.damage,9);
assert.throws(()=>resolve(input('energy-beam'),target,draw(),{type:'force'}),/damage type/);
assert.equal(resolve(input('mind-slam'),target,draw(1,1,1)).condition,'prone');
assert.equal(resolve(input('mind-slam'),{...target,immune:['force']},draw(1,6,6)).condition,undefined);
assert.equal(resolve(input('mind-slam'),{...target,size:'huge'},draw(1,6,6)).condition,undefined);
assert.equal(resolve(input('psychic-hammer'),target,draw(1,6,6)).move.allowLift,false);
assert.equal(resolve(input('psychic-hammer'),{...target,underwater:true},draw(1,6,6)).move.allowLift,true);
const venom=input('corrosive-metabolism','venom-strike',3);
const save=resolve(venom,{...target,resist:['poison']},draw(15,5,5,5));
assert.equal(save.damage.damage,3);
assert.equal(save.condition,undefined);
assert.equal(resolve(venom,target,draw(5,5,5,5)).condition,'poisoned');
assert.equal(resolve(input('crown-of-rage','primal-fury',2),{...target,conditionImmune:['charmed']},draw()).save.automatic,true);
assert.equal(resolve(input('psionic-restoration','mend-wounds',2),target,draw(6,6)).healed,2);
assert.equal(resolve(input('mantle-of-joy','soothing-presence',3),target,draw()).target.temp,9);
assert.equal(resolve(input('mastery-of-ice','frozen-sanctuary',3),{...target,temp:22},draw()).target.temp,22);
assert.throws(()=>resolve(input('nomadic-mind','item-lore',3),target,draw()),/separate decision/);
assert.throws(()=>resolve(input('mastery-of-force','grasp-crush',1),target,draw()),/separate decision/);
assert.deepEqual([target.hp,target.temp],[18,3]);
console.log('PASS 40 UA disciplines, 12 talents, 162 modes in range, level price totals',counts,'and direct roll fixtures');
