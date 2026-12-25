'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {compile}=require('../campaign/mapmaking/v2/unified/index.cjs');
const {frame}=require('../campaign/mapmaking/v2/unified/preview.cjs');
const {audit}=require('../campaign/mapmaking/autonomous63/visual.cjs');
async function test(){
  const dir=fs.mkdtempSync('/tmp/autonomous63-');
  try{
    const {geo}=compile({version:1,feet:5,entry:['bay',1,0],
      floors:[{id:'bay',height:1,layer:21,rows:['...','...','...']}],
      inventory:[{id:'box',kind:'chest',floor:'bay',zone:[1,1,1,1]}],actions:[{id:'open',prop:'box'}]});
    const before={name:'before',at:geo.entry,visible:['box'],markers:[{id:'open',prop:'box'}]};
    const after={name:'pickup',at:geo.entry,geo:{...geo,placements:[],actions:[]},hidden:['box']};
    const blocked=frame(geo,geo.entry);
    blocked.picks=[];
    const scale=frame(geo,geo.entry);
    for(const point of scale.orbit.xyz)point[2]*=.55;
    const overlap={...geo,placements:[...geo.placements,{...geo.placements[0],id:'seat',kind:'chair'}]};
    const wide=compile({version:1,feet:5,entry:['bay',1,0],
      floors:[{id:'bay',height:1,layer:21,rows:['.......','.......','.......']}],
      inventory:[{id:'box',kind:'chest',floor:'bay',zone:[1,6,1,6]}]}).geo;
    const combat={positioned:true,units:[{id:'guardian',side:'enemy',point:[-.5,2.5,0]}],moves:[],targets:[]};
    const result=await audit(geo,[before,after,{...before,name:'restore'},
      {name:'combat',at:geo.entry,visible:['box'],combat},
      {...before,name:'blocked',frame:blocked},
      {...before,name:'scale',frame:scale},
      {name:'overlap',at:geo.entry,geo:overlap,visible:['seat']},
      {name:'missing',at:geo.entry,visible:['absent']},
      {name:'leak',at:geo.entry,hidden:['box']},
      {name:'far',at:wide.entry,geo:wide,visible:['box']}],dir);
    assert(!result.ok);
    assert(fs.existsSync(dir+'/'+result.output+'.json'));
    for(const width of [320,390]){
      const get=name=>result.frames.find(r=>r.width===width&&r.name===name);
      for(const name of ['before','pickup','restore','combat'])assert.deepEqual(get(name).issues,[]);
      for(const [name,problem] of Object.entries({blocked:'unreachable tap open',scale:'scale or position',
        overlap:'overlap',missing:'missing absent',leak:'hidden prop',far:'clipped'})){
        assert(get(name).issues.some(s=>s.includes(problem)),problem);
        assert(get(name).crop);
      }
      const angles=get('combat').angles;
      assert(angles.length>1&&angles[0].objects[0].pixels<angles.at(-1).objects[0].pixels);
      assert.equal(get('before').angles[0].marked,get('restore').angles[0].marked);
      assert(result.changes.some(c=>c.width===width&&c.to==='pickup'&&c.changed&&c.removed.includes('box')));
    }
    console.log("PASS 320/390 object, marker, pickup, restore, combat turn and six seeded failures per width");
  }finally{fs.rmSync(dir,{recursive:true,force:true})}
}
test().catch(e=>{console.error(e);process.exitCode=1});
