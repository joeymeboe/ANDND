'use strict';
// N17F authoring only. Never include this file in the app or host.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'../..'),dir=path.join(root,'evidence/production/spells/overnight/mystic-final');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
const json=x=>JSON.stringify(x);
const edits=new Map();
function change(file,key,text){
  const src=edits.get(file)??read(file);
  assert.equal(src.split(key).length,2,'Review '+file+' '+key.slice(0,30));
  edits.set(file,src.replace(key,()=>text));
}

function generate(){
  const battle='campaign/dm-house-battle43.cjs';
  change(battle,'  bridge.initiative(s,order,E,rows);',`  if(psionics)avatarInitiative(s,f,order,rows);
  bridge.initiative(s,order,E,rows);`);
  change(battle,'function create(s,f,p,rows=[]){',`// Avatar of Battle. Use the same measured clear line as room attacks,
 // with the other party member as its endpoint. Never move either mark.
function avatarInitiative(s,f,order,rows){
  if(f.board||order.length!==2)return;
  const ready=k=>{
    const m=s.members[k],a=s.sheets[k];
    return m.place===f.place&&m.status==='alive'&&a.hp>0&&!a.dead&&!m.emerged&&!m.fallen;
  };
  for(const ally of order){
    const source=order.find(x=>x.id!==ally.id)?.id,a=s.sheets[source],k=ally.id;
    if(a?.cls!=='mystic'||a.subclass!=='avatar'||a.level!==3||!ready(source)||!ready(k)||
       !C.profile(a).mystic.features.includes('avatar-of-battle')||!E.canSee(s,k)||
       !f.origins||f.hp.length!==f.origins.length)continue;
    const measured={...f,party:[k],origins:[s.members[source].position,...f.origins],hp:[a.hp,...f.hp]};
    const feet=roomAttacks.feet({...s,actor:k,fight:measured},0,zone);
    if(!feet||feet>30)continue;
    ally.score+=2;
    E.effect(rows,'avatar.initiative',k,[k],'Avatar of Battle · +2 initiative.',{caster:source,bonus:2});
  }
}
function create(s,f,p,rows=[]){`.replace('\n //','\n//'));
  change('game/creator-casting43.js','  function grant(b,u){',`  function grant(b,u){
    // The active Immortal refreshes only its own pool on a living turn.
    // Leave competing sources to their original grant and choice rules.
    const spell='psionic-resilience',p=u.profile;
    if(ward(spell)&&p?.creator===2&&p.level===3&&p.mystic?.order==='immortal'&&
       p.mystic.features.includes(spell)&&u.hp>0&&!u.dead&&!u.heroic&&!u.heroBuffer){
      const prior=pool(u),hp=p.mods.int;
      if(prior?.spell===spell&&prior.hp<hp)prior.hp=hp;
      else if(hp>0&&!prior&&(u.buffs?.length??0)<7)attach(u,{spell,caster:u.id,target:u.id,hp});
    }`);
  change('game/creator-ui.js','Includes Exaltation and Soothing Presence.',
    'Includes Exaltation and Soothing Presence. At level 3 a nearby ally who sees you along a clear, measured room line gains +2 initiative.');
}
function save(){
  let patch='';
  const hashes={},hash=s=>require('node:crypto').createHash('sha256').update(s).digest('hex');
  for(const [file,src] of edits){
    const base=path.join(root,file),exists=fs.existsSync(base),dest=path.join(dir,'stage',file);
    fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,src);
    const out=spawnSync('diff',['-u','--label',exists?'a/'+file:'/dev/null','--label','b/'+file,exists?base:'/dev/null',dest],{encoding:'utf8'});
    assert.equal(out.status,1,file);patch+=out.stdout;
    hashes[file]={before:exists?hash(read(file)):null,after:hash(src)};
  }
  fs.writeFileSync(path.join(dir,'integration.patch'),patch);
  fs.writeFileSync(path.join(dir,'paths.json'),JSON.stringify(hashes,null,2)+'\n');
}
if(require.main===module){generate();save()}
