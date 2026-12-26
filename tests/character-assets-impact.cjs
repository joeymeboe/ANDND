'use strict';
const A=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const impact=require('../tools/character-assets/impact.cjs');
const scratch=fs.mkdtempSync(path.join(__dirname,'.asset-impact-'));
const before=path.join(scratch,'before'),now=path.join(scratch,'now');
const piece=(id,color)=>({id,shapes:[{color,sides:6,loft:[[-.03,.06,.06],[.03,.06,.06]]}]});
const use=model=>[{model,socket:'torso'}];
const shared=piece('shared','#123456'),other=piece('separate','#abc123');
const item={id:'badge',label:'Badge',parts:use('shared')};
const figure={id:'travel',label:'Travel',cloth:'#00ff88',parts:use('shared')};
const unrelated={...figure,id:'native',label:'Native',parts:use('separate')};
const put=(dir,name,body)=>fs.writeFileSync(path.join(dir,name+'.json'),JSON.stringify({v:1,rig:'mini-1',...body}));
const diff=()=>impact({before},now);
const command=(type,id)=>'node tools/character-assets/check.cjs --'+type+' '+id;
try{
 for(const dir of [before,now]){
  fs.mkdirSync(dir);
  put(dir,'forms',{models:[shared,other]});
  put(dir,'outfit',{figures:[figure]});
  put(dir,'objects',{items:[item]});
  put(dir,'untouched',{figures:[unrelated]});
 }
 A.deepEqual(diff().checks,[]);
 const targets=[command('figure','travel'),command('item','badge')];
 A.deepEqual(impact({model:['shared','shared']},now).checks,targets);
 A.equal(impact({model:['shared','separate']},now).checks.length,3);
 A.throws(()=>impact({model:['missing']},now),/Unknown model/);
 A.throws(()=>impact({before,model:['shared']},now),/one mode/);
 put(now,'forms',{models:[other,piece('shared','#ff8877')]});
 const change=diff();
 A.deepEqual(change.models,[{id:'shared',file:'forms.json',status:'modified'}]);
 A.deepEqual(change.checks,targets);
 A.deepEqual(change.figures,[{id:'travel',file:'outfit.json',status:'dependent',models:['shared']}]);
 A.equal(change.items[0].file,'objects.json');
 put(now,'forms',{models:[other,{shapes:shared.shapes,id:shared.id}]});
 fs.renameSync(path.join(now,'objects.json'),path.join(now,'badges.json'));
 A.deepEqual(diff().checks,[]);
 A.deepEqual(diff().moved,[{kind:'items',id:'badge',from:'objects.json',to:'badges.json'}]);
 put(now,'badges',{items:[{...item,id:'emblem'}]});
 const rename=diff();
 A.deepEqual(rename.items.map(r=>[r.id,r.status]),[['badge','removed'],['emblem','added']]);
 A.deepEqual(rename.possibleRenames,[{kind:'items',from:'badge',to:'emblem'}]);
 A.deepEqual(rename.checks,[command('item','emblem')]);
 put(now,'badges',{items:[{...item,id:'emblem'},{...item,id:'brooch',label:'Brooch'}]});
 A.equal(diff().possibleRenames.length,1); // only the exact definition
 fs.unlinkSync(path.join(now,'badges.json'));
 put(now,'outfit',{figures:[{...figure,label:'Traveler'}]});
 const drop=diff();
 A.deepEqual(drop.figures[0].label,{from:'Travel',to:'Traveler'});
 A.equal(drop.items[0].status,'removed');A.deepEqual(drop.checks,[command('figure','travel')]);
 put(now,'forms',{models:[other,{...shared,id:'revised'}]});
 A.throws(diff,/Unknown model/);
 put(now,'outfit',{figures:[{...figure,parts:use('revised')}]});
 A.deepEqual(diff().possibleRenames,[{kind:'models',from:'shared',to:'revised'}]);
 A.deepEqual(diff().checks,[command('figure','travel')]);
 console.log(JSON.stringify({sharedChange:change,renamed:rename,removed:drop}));
}finally{fs.rmSync(scratch,{recursive:true,force:true})}
