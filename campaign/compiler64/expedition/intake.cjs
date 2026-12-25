'use strict';
const {pin}=require('../verify.cjs');
const {verify}=require('./index.cjs');
const assert=require('node:assert/strict');

// Keep #64's complete evidence even where a list looks like a new room.
// Only an author's references may promote a candidate to playable data.
function scan(text){
  const {records,counts,sha256}=require('../intake.cjs').intake(text);
  let group=null,table=null;
  const tables=[],rows=[];
  for(const r of records){
    const line=Number(r.path.slice(4)),s=r.line;
    const numbered=s.match(/^(\d+)[.)]\s+(.+)/);
    const heading=/^#{1,6}\s+|^room\s+[\w-]+\b|^[a-z]?\d+[a-z]?[.):]\s*[^:]{1,70}:\s*/i.test(s);
    const dice=Array.from(s.matchAll(/\b(\d*)d(\d+)\b/gi),m=>[Number(m[1]||1),Number(m[2])]);
    if(heading){group=line;table=null}
    if(/\broll\b/i.test(s)&&dice.length===1){
      table={line,die:dice[0][1],entries:[]};tables.push(table);
    }
    let face;
    if(!heading&&numbered&&table){
      face=Number(numbered[1]);table.entries.push({line,face});
    }
    const counts=Array.from(s.matchAll(/\b(\d+)(?:\s*[-–—]\s*(\d+))?\s+([a-z][\w'-]*)/ig),
      m=>({range:[+m[1],+(m[2]||m[1])],noun:m[3]}));
    const hints=s.match(/\b(?:guard|attack|cast|fight|open|lock|disarm|ignite|inspect|disturb|reveal|move|fill|pour|empty|drain|search|touch|reload|roll|trap|chest|key|door|check|place|placing|inspection)\w*/ig)||[];
    rows.push({...r,lineNumber:line,group,heading,face,dice,counts,hints});
  }
  return {sha256,counts,rows,tables,holds:rows.map(r=>r.path)};
}

function compile(text,sheet){
  const draft=scan(text);
  assert.equal(draft.sha256,sheet.sha256,'source changed');
  const pack=structuredClone(sheet.template),remaining=new Set(draft.holds);
  const refs=new Map(draft.rows.map(r=>[r.lineNumber,r]));
  let generated=0;
  const cited=new Set();
  for(const {from,to=from,area,component,exception,encounter,table,cache} of sheet.bindings){
    assert(refs.has(from)&&refs.has(to)&&to>=from,'invalid citation');
    for(let i=from;i<=to;i++)if(refs.has(i))assert(remaining.delete('raw:'+i),'overlapping citation '+i);
    assert(!cache||(component&&table),'cache needs a table and component');
    if(exception){
      assert(typeof exception==='string'&&exception.trim()&&!area&&!component&&!encounter&&!table,'invalid exception');
      continue;
    }
    assert(Object.hasOwn(pack.areas,area),'missing area '+from);
    const room=pack.areas[area];
    if(refs.get(from).heading){
      assert(!cited.has(area),'duplicate area '+from);cited.add(area);
      assert(room.line===undefined||room.line===from,'room reference '+from);
      room.line=from;generated++;
    }
    if(component){
      const c=pack.components[component];
      assert(c?.area===area&&c.line>=from&&c.line<=to,'component reference '+from);
    }
    if(encounter){
      const match=refs.get(from).counts.filter(c=>c.noun.toLowerCase()===encounter.toLowerCase());
      assert.equal(match.length,1,'ambiguous encounter '+from);
      const range=match[0].range;
      assert(range[0]>0&&range[1]>=range[0],'encounter bounds');
      pack.encounters??={};
      if(Object.hasOwn(pack.encounters,area))assert.deepEqual(pack.encounters[area],range,'encounter '+area);
      pack.encounters[area]=range;generated++;
    }
    if(table){
      const t=draft.tables.find(t=>t.line===from);
      assert(t&&t.die===table&&t.entries.length===table&&t.entries.every((e,i)=>e.face===i+1&&e.line<=to),'table '+from);
      if(cache){
        const c=pack.components[component];
        assert.equal(c.kind,'cache');
        for(const k of ['die','count']){
          assert(c[k]===undefined||c[k]===table,'cache '+k);
          c[k]=table;generated++;
        }
      }
    }
  }
  assert(!remaining.size,'unresolved '+[...remaining].join(','));
  assert(Object.keys(pack.areas).every(id=>cited.has(id)),'uncited area');
  const info=verify(pack,{...sheet.checks,lines:text.split(/\r?\n/)});
  return {pack,summary:{...info,source:draft.sha256,reviewed:draft.rows.length,generated,
    decisions:sheet.bindings.length,exceptions:sheet.bindings.filter(b=>b.exception).length}};
}
function validate(pack){
  return require('./mine.cjs').validate(pack);
}
function mine(text,template){
  const profile=require('./mine.cjs');
  const result=compile(text,{...profile.sheet,template});
  assert.equal(pin(template),pin(result.pack),'production mismatch');
  Object.assign(result.summary,validate(result.pack));
  return result;
}
module.exports={scan,compile,validate,mine};
if(require.main===module){
  const fs=require('node:fs'),[mode,input,folder,json]=process.argv.slice(2);
  const read=f=>fs.readFileSync(f,'utf8');
  try{
    const text=read(input);
    let result;
    if(mode==='scan'){
      const draft=scan(text);
      result={draft,summary:{source:draft.sha256,rows:draft.rows.length,holds:draft.holds.length,tables:draft.tables.length}};
    }else if(mode==='mine')result=mine(text,require('../../../game/expedition65/data.js'));
    else if(mode==='compile')result=compile(text,JSON.parse(read(json)));
    else throw Error('unknown mode');
    fs.mkdirSync(folder,{mode:0o700});
    for(const [key,value] of Object.entries(result))
      fs.writeFileSync(folder+'/'+key+'.json',JSON.stringify(value,null,2)+'\n',{flag:'wx',mode:0o600});
    console.log(JSON.stringify(result.summary));
  }catch(e){
    console.error('Intake blocked. Check source, references, bindings and fresh output directory.');
    process.exitCode=1;
  }
}
