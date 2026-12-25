'use strict';
// Build-time extraction from the reviewed offline pilot only. Never deployed.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'../..'),read=f=>fs.readFileSync(path.join(root,f),'utf8');
function pilot(){
  const source=read('campaign/mystic/powers-stage.cjs').replaceAll('house.1.reader.8','house.1.reader.9').replace('ids,handles,options,cast};','ids,handles,options,cast,feet};');
  const mod={exports:{}};
  vm.compileFunction(source,['module','require','__dirname'])(mod,require,__dirname);
  return mod.exports;
}
module.exports={pilot};
const assert=require('node:assert/strict');
const dir=path.join(root,'evidence/production/spells/overnight/mystic-release');
const M=require('../character-build/mystic/index.cjs'),R=require('./powers-rules.cjs');
function extract(app){
  const {C}=app,K=C.house43.creator;
  const labels={avatar:'Avatar',blade:'Blade',faceless:'Faceless',
    'psychic-assault':'Psychic Assault · Psionic Blast','corrosive-metabolism':'Corrosive Metabolism · Corrosive Touch',
    'psionic-restoration':'Psionic Restoration · Mend Wounds','exp-nomadic-legend':'Nomadic Legend · Restore Memory',
    'exp-mantle-of-pride':'Mantle of Pride · Exaltation','mantle-of-joy':'Mantle of Joy · Soothing Presence',
    'mastery-of-ice':'Mastery of Ice · Frozen Sanctuary'};
  const orders=['avatar','faceless','blade'],core=['psionic-restoration','psychic-assault','corrosive-metabolism','exp-nomadic-legend'];
  const wards=['exp-mantle-of-pride','mantle-of-joy'],next=[...core,...wards,'mastery-of-ice'];
  const starts={},rows={},levels={},modes=[{},{},{}],wardsByMode={},catalog={};
  const talents=['energy-beam','mind-thrust'];
  const allowed=['psionic-blast','corrosive-touch','exp-restore-memory','mend-wounds',...Object.keys(R.titles),...talents];
  for(const order of orders){
    const d=starts[order]=app.starter('Sage',{order});
    rows[order]={};levels[order]=[];
    for(const seat of ['hero','ally']){
      const r=rows[order][seat]=K.review(d,seat);
      for(const k of ['training','origin','gear'])r[k].fields=[];
      delete r.profile.mystic.orderHolds;
    }
    let a=K.actor(d);
    for(const n of [1,2,3]){
      if(n>1)a=C.growth.apply(a,{level:n,picks:C.house43.level(a,n).picks},
        {level:n-1,queue:[{level:n,cause:'fixture'}]});
      const p=C.profile(a),m=p.mystic;
      assert.equal(a.scores.int,16);
      levels[order].push({hp:p.maxHp,psi:m.maxPsi,limit:m.limit,features:m.features});
    }
  }
  for(const def of [...M.powers.talents,...M.powers.disciplines]){
    const {id}=def;
    if(!next.includes(id)&&!talents.includes(id))continue;
    for(const level of [1,2,3]){
      const limit=levels.avatar[level-1].limit;
      const row=modes[level-1][id]={id,supported:[],held:def.modes?['focus']:[]};
      for(const mode of def.modes??[def]){
        if((mode.minLevel??1)>level||!mode.costs.some(c=>c<=limit))continue;
        if(!allowed.includes(mode.id)){row.held.push(mode.id);continue}
        row.supported.push(mode.id);
        for(const cost of mode.costs.filter(c=>c<=limit)){
          const sub=def.modes?mode.id:null;
          const q=R.power({level,learning:{talents,disciplines:next},profile:{scores:{int:16}}},id,sub,cost);
          const {name,dc,target,effect}=q.info;
          const key=[id,sub,cost].join('/');
          const value={timing:q.timing,info:{name,dc,target,effect}};
          if(catalog[key])assert.deepEqual(catalog[key],value);
          catalog[key]=value;
          if(effect.temp)(wardsByMode[mode.id]??={id,amounts:{}}).amounts[cost]=effect.temp;
        }
      }
    }
  }
  return {client:{orders,labels,core,wards,next,starts,rows,levels,modes,wardsByMode,titles:R.titles},catalog};
}
function replace(s,key,v){
  assert.equal(s.split(key).length,2,'Check reviewed anchor '+key.slice(0,65));
  return s.replace(key,()=>v);
}
function make(){
  const overlay=pilot(),{client,catalog}=extract(overlay.stage());
  const files=new Map(overlay.edits().filter(r=>r.before!==r.after).map(r=>[r.file,r.after]));
  const add=(file,key,value)=>files.set(file,replace(files.get(file)??read(file),key,value));
  const fresh=(file,data)=>{assert(!fs.existsSync(path.join(root,file)));files.set(file,data)};
  fresh('game/mystic10.js',replace(read('campaign/mystic/release-client.js'),'/* REVIEWED_STARTS */null',JSON.stringify(client)));
  const creator='game/creator-rules.js';
  files.set(creator,read(creator));
  add(creator,'  const {classes}=CreatorClasses,',`  const mystic=typeof MysticBuilder==='undefined'?null:MysticBuilder;
  const classes=mystic?Object.freeze({...CreatorClasses.classes,mystic:'Mystic'}):CreatorClasses.classes;
  const `);
  add(creator,'  const starters={',`  const starters={
    ...(mystic?{mystic:['Sage','Hermit',[8,14,13,15,12,10]]}:{}),`);
  add(creator,'  function options(d){',`  function options(d){
    if(mystic&&d.cls==='mystic')return {origins,backgrounds,fields:mystic.start(d).fields};`);
  add(creator,'  function adjust(d){',`  function adjust(d){
    if(mystic&&d.cls==='mystic')return mystic.start(d).draft;`);
  add(creator,'    const {fields,picks,origin:o,training:t,gear:g}=collect(d,id);',`    if(mystic&&d.cls==='mystic')return mystic.review(d,id);
    const {fields,picks,origin:o,training:t,gear:g}=collect(d,id);`);
  add('game/creator-growth43.js',"    if(a.cls==='mystic'&&typeof MysticBuilder!=='undefined')MysticBuilder.authorize(a,step,member);",
    "    if(a.cls==='mystic'&&typeof MysticBuilder!=='undefined'&&!K.enabled)MysticBuilder.authorize(a,step,member);");
  add('campaign/game-runtime.cjs',"files.push('house-choices43');",`files.push('house-choices43');
if(process.env.ANDND_MYSTIC10==='1')files.splice(files.indexOf('creator-rules'),0,'mystic10');`);
  add('game/build.cjs','  const scripts=modules.map(clientScript);',`  if(release&&process.env.ANDND_MYSTIC10==='1')modules.splice(modules.indexOf('creator-rules'),0,'mystic10');
  const scripts=modules.map(clientScript);`);
  const dm='campaign/dm-house43.cjs',session='campaign/session-desktop40.cjs';
  add(dm,'house.1.reader.9.mystic.2','house.1.reader.10');
  const revision=require('../dm-house43.cjs').open().revision;
  assert.equal(revision,require('../../private/zerotier44/release62a/campaign/dm-house43.cjs').open().revision);
  add(session,'  const previous=[];',`  const previous=[];
  if(Object.hasOwn(C.creator2.classes,'mystic')){
    // The immutable reader 9 owns its journals, prompts and choice IDs.
    const old=path.resolve(__dirname,'../private/zerotier44','release62a','campaign');
    const dm=require(path.join(old,'dm-house43.cjs')).open();
    const policy=require(path.join(old,'game-runtime.cjs')).Characters.house43;
    valid(dm.revision==='${revision}'&&!Object.hasOwn(policy.creator.classes,'mystic'));
    previous.push({dm,world:require(path.join(old,'room-house43.cjs')).open(dm),
      policy,resumeOnly:true,modernRooms:true});
  }`);
  for(const [f,text] of files)files.set(f,text.replaceAll('./mystic/powers-','./mystic10/powers-'));
  const rules=read('campaign/mystic/powers-rules.cjs');
  const slice=(start,end)=>rules.slice(rules.indexOf(start),rules.indexOf(end));
  fresh('campaign/mystic10/powers-rules.cjs',slice("'use strict';","const M=require")+
    'const catalog='+JSON.stringify(catalog)+';\n'+
    slice('const orders=','function power(').replace('M.revision',JSON.stringify(M.revision))+
    `function power(sheet,id,mode,cost){
  const known=mode===null?sheet.learning.talents:sheet.learning.disciplines;
  const row=catalog[[id,mode,cost].join('/')];
  check(row&&known.includes(id)&&integer(cost,0,sheet.limit)&&integer(sheet.level,1,3)&&sheet.profile.scores.int===16);
  return row;
}
`+rules.slice(rules.indexOf('function clear(')).replace('choices,binding,profile','choices,profile'));
  let room=read('campaign/mystic/powers-room.cjs');
  room=replace(room,"const ua=require('../character-build/mystic/ua-powers/index.cjs');",'');
  room=room.slice(0,room.indexOf('        const unit='))+`        // Only the reviewed immediate damage and optional save subset.
        const rolls=[];
        function die(n){const face=E.die(s,n);rolls.push(face);return face}
        const saved=!!ability&&die(20)+saveMod>=dc;
        let amount=0;
        if(!saved||effect.onSave==='half'){
          for(let j=0;j<effect.damage.count;j++)amount+=die(effect.damage.sides);
          if(saved)amount=Math.floor(amount/2);
          if(foe.resist.includes(damageType))amount=Math.floor(amount/2);
          if(foe.immune.includes(damageType))amount=0;
          if(foe.vulnerable?.includes(damageType))amount*=2;
        }
        amount=Math.min(before,amount);
        f.hp[i]=before-amount;
`+room.slice(room.indexOf("        E.effect(rows,'mystic.attack'")).replace('x.save?{saved:x.save.passes}','ability?{saved}');
  fresh('campaign/mystic10/powers-room.cjs',room);
  require('./release-ui.cjs')(add);
  return files;
}
function write(){
  const files=make(),stage=path.join(dir,'stage');
  const hash=data=>require('node:crypto').createHash('sha256').update(data).digest('hex');
  const pins={};
  let patch='';
  for(const [file,data] of files){
    const dest=path.join(stage,file);
    fs.mkdirSync(path.dirname(dest),{recursive:true});
    fs.writeFileSync(dest,data);
    const source=path.join(root,file),exists=fs.existsSync(source);
    const prior=exists?'a/'+file:'/dev/null';
    const result=require('node:child_process').spawnSync('diff',['-u','--label',prior,'--label','b/'+file,
      exists?source:'/dev/null',dest],{encoding:'utf8'});
    assert.equal(result.status,1,file);
    patch+=result.stdout;
    pins[file]={base:exists?hash(read(file)):null,staged:hash(data)};
  }
  fs.writeFileSync(path.join(dir,'reader10.patch'),patch);
  fs.writeFileSync(path.join(dir,'pins.json'),JSON.stringify(pins,null,2)+'\n');
  fs.writeFileSync(path.join(dir,'allowlist.json'),JSON.stringify([...files.keys()].sort(),null,2)+'\n');
}
if(require.main===module)write();
