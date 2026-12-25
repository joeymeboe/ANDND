'use strict';
// N54 authoring only. Never include this file in the app or host.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'../..'),dir=path.join(root,'evidence/production/spells/overnight/mystic-final/n54');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
const json=x=>JSON.stringify(x);
const edits=new Map();
function change(file,key,text){
  const src=edits.get(file)??read(file);
  assert.equal(src.split(key).length,2,'Review '+file+' '+key.slice(0,30));
  edits.set(file,src.replace(key,()=>text));
}

function generate(){
  const engine='campaign/mystic/final-orders.cjs';
  const sub=(k,v)=>change(engine,k,v);
  sub('const M=require(', "const extra=require('./n54-events.cjs');\nconst M=require(");
  sub('const initial=()=>({units:', 'const initial=()=>({owner:actor,units:');
  sub("    if(row.name==='The Wanderer'){",`    if(extra.extraCards.includes(row.id))return {...result,...extra.card(s,o,row,actor,g,legal)};
    if(row.name==='The Wanderer'){`);
  sub("fields(event,['d20','roll'],['dice']);","fields(event,['d20','roll'],['dice','targets','groupApproved']);");
  sub("      fields(event,['d20']);","      fields(event,['d20']);s.surged=true; // At most one initial check in this turn.");
  sub('    switch(row.roll){',`    if(extra.extraSurges.includes(row.roll))
      Object.assign(result,extra.surge(s,actor,row,event,stream.draw,profile.dc));
    else switch(row.roll){`);
  sub('    const kind=o.kind;',`    const kind=o.kind;
    const active=id=>extra.find(s,actor,id);
    if(extra.events.includes(kind))return extra.observe(s,o,actor,draw,floor);`);
  sub('s.buffs=s.buffs.filter(b=>b.until>s.clock);',`s.buffs=s.buffs.filter(b=>b.until===undefined||b.until>s.clock);
      const skipped=active('surge-truant');
      if(skipped){s.actions=0;s.bonus=false;extra.remove(s,skipped)}`);
  sub("      check(clair&&s.active&&own(s.units,o.source)", "      check(s.active&&own(s.units,o.source)");
  sub("      if(o.type==='save')return save(s,o.source,o.mod,o.dc,draw);",`      if(o.type==='save'){
        const blocked=extra.find(s,o.source,'surge-amnesia');
        if(blocked){check(key(o.ability));if(blocked.autoFailSaves.includes(o.ability))return {automatic:true,passes:false}}
        return save(s,o.source,o.mod,o.dc,draw);
      }
      if(o.type==='attack'){
        check(!extra.find(s,o.source,'card-tyrant')&&!extra.find(s,o.source,'surge-panic')&&
          !extra.find(s,o.source,'surge-narcolepsy')&&!extra.find(s,o.target,'surge-narcolepsy'));
        if(extra.find(s,o.target,'surge-return-to-earth'))check(o.dc===10);
      }`);
  sub('      const roll=R.resolve({kind:o.type,mod:o.mod+bonus,dc:o.dc+ac},',`      const attack=o.type==='attack';
      const unseen=attack&&extra.find(s,o.source,'surge-step-from-sight');
      const hidden=attack&&extra.find(s,o.target,'surge-step-from-sight');
      if(unseen||hidden)check(o.ordinarySight===true);
      const roll=R.resolve({kind:o.type,mod:o.mod+bonus,dc:o.dc+ac,advantage:Number(!!unseen),
        disadvantage:Number(!!hidden)},`);
  sub('      const slayer=buffs.find',`      if(unseen)extra.remove(s,unseen);
      const slayer=buffs.find`);
  sub("    check(s.active&&u.hp&&!u.incapacitated&&o.allowed===true);",`    check(s.active&&u.hp&&!u.incapacitated&&o.allowed===true&&!active('surge-narcolepsy')&&
      !active('surge-amnesia'));
    if(kind==='keep'){
      check(clair&&s.held?.next===s.revision);
      return {held:s.held.id};
    }`);
  sub("else{check(o.pay==='psi'&&s.psi>=2);s.psi-=2}", "else{check(o.pay==='psi'&&s.psi>=2&&!active('card-archwizard'));s.psi-=2}");
  const original=read(engine);
  const a=original.indexOf("    if(kind==='beam'){"),b=original.indexOf('  const book=journal');
  assert(a>0&&a<b);
  sub(original.slice(a,b),`    const talent=kind==='beam'||kind==='thrust';
    check(talent||kind==='power');
    const p=M.powers.preview(sheet,talent?{id:kind==='beam'?'energy-beam':'mind-thrust'}:o);
    check(!p.reasons.length&&!p.dependencies.length&&!p.concentration&&!p.requires.length&&!p.requiresMode);
    const ward=p.mode==='frozen-sanctuary',heal=p.mode==='mend-wounds',touch=p.mode==='corrosive-touch';
    check(talent?p.kind==='talent':p.kind==='discipline'&&p.cost>0);
    const v=legal(s,o);
    if(ward)check(o.target===actor&&!v.temp&&p.timing==='bonus'&&s.bonus);
    else{
      check(p.timing==='action'&&s.actions>0);
      if(heal||touch)check(o.inReach===true);
      else check((talent||p.mode==='psionic-blast')&&o.visible===true&&o.target!==actor&&
        integer(o.feet,0,p.info.target.range));
    }
    const free=!!(active('card-archwizard')||active('surge-eureka'));
    const paid=free?0:p.cost;
    check(s.psi>=paid);
    if(ward)s.bonus=false;else s.actions--;
    s.psi-=paid;
    const damaging=!heal&&!ward;
    if(damaging){
      // These combinations require the single hit/redirect adapter.
      check(!extra.find(s,o.target,'card-martyr')&&!extra.find(s,o.target,'card-balance')&&
        !extra.find(s,o.target,'surge-narcolepsy'));
    }
    const opts={disadvantage:!!s.heightened&&v.side==='enemy'};
    if(kind==='beam')opts.type=o.type;
    const {target,record,...out}=UA.resolve({id:p.id,mode:p.mode,cost:p.cost,level,intelligence:profile.scores.int},
      v,n=>!damaging||n===20?draw(n):active('surge-devastating-psionics')?n:floor(draw(n),'damage'),opts);
    Object.assign(v,target);
    delete s.heightened;
    if(damaging&&active('surge-step-from-sight'))extra.remove(s,active('surge-step-from-sight'));
    if(!clair&&!talent)out.wild=surge(s);
    return {...out,paid,remaining:s.psi};
  }
`);
  sub("['start','end','day','combat-end','chaos','roll']", "['start','end','day','combat-end','chaos','roll',...extra.events]");
  sub('version:1,pin:M.revision','version:2,pin:M.revision');
  ascetic();
}
function ascetic(){
  const battle='campaign/dm-house-battle43.cjs',room='campaign/mystic10/powers-room.cjs';
  const sub=(k,v)=>change(battle,k,v);
  sub('  f.used=false;f.bonus=false;\n  delete f.actionSpell;',`  if(e){delete e.fists;delete e.brute}
  f.used=false;f.bonus=false;
  delete f.actionSpell;`);
  sub('const psiApi={C,E,feet:',`const psiApi={C,E,fist(s,p,i,type,rows){
  const f=s.fight,k=s.actor,a=s.sheets[k],u=C.profile(a),m=s.members[k];
  const str=Math.floor((a.scores.str-m.strain-10)/2),dex=u.mods.dex;
  const damage=Math.max(str,dex);
  const fist={ability:dex>=str?'dex':'str',bonus:u.proficiency+damage,
    damage,kind:'melee',die:6,dice:1,type};
  attack(s,f,p,{action:'unarmed',key:i},rows,null,null,fist);
},feet:`);
  sub('function attack(s,f,p,cmd,rows,poker=null,spell=null){','function attack(s,f,p,cmd,rows,poker=null,spell=null,fist=null){');
  sub("    const weapon=q==='unarmed'?u.attacks.find(w=>w.id==='unarmed'):u.primary;",
    `    const weapon=fist??(q==='unarmed'?u.attacks.find(w=>w.id==='unarmed'):u.primary);
    if(fist)type=fist.type;`);
  sub("    const penalty=ordinary&&weapon.ability==='str'?", "    const penalty=ordinary&&!fist&&weapon.ability==='str'?");
  sub("const tired=(pug(a)||pack(a)||mastermind(a))","const tired=(fist||pug(a)||pack(a)||mastermind(a))");
  sub("      }else if(ordinary)amount=total(s,weapon.dice*double,weapon.die,weapon.damage-penalty);",
    `      }else if(ordinary){
        const extra=e.brute&&weapon.kind==='melee'?e.brute:0;
        if(extra)delete e.brute;
        amount=total(s,weapon.dice*double,weapon.die,weapon.damage-penalty+(extra?total(s,extra*double,6):0));
      }`);
  sub("  if(p.immune.includes(type))amount=0;\n  else if(p.resist.includes(type))amount=Math.floor(amount/2);",
    `  const physical=fist&&type==='bludgeoning';
  if(p.immune.includes(type)||physical&&p.immune.includes('physical'))amount=0;
  else if(p.resist.includes(type)||physical&&p.resist.includes('physical'))amount=Math.floor(amount/2);
  if(fist&&p.vulnerable?.includes(type))amount*=2;`);
  change(room,'  if(f.used||!E.canSee(s,k)||!integer(foe.hp,1,1000000)',`  // Keep level 3 off until the Resonance lifetime is adjudicated.
  const self=f.effects[k],u=C.profile(a);
  if(a.subclass==='ascetic'&&[1,2].includes(a.level)&&a.kit==='unarmored'&&!u.shield&&
     u.mystic.features.includes('exp-psionic-fists')&&sheet.learning.disciplines.includes('brute-force')&&
     Number.isInteger(foe.ac)&&Array.isArray(foe.resist)&&Array.isArray(foe.immune)&&E.canSee(s,k)){
    const bonus=f.used&&self.fists&&!f.bonus;
    if(!f.used||bonus)for(const [i,hp] of f.hp.entries()){
      if(!integer(hp,1,foe.hp)||feet(s,i,zone)!==5)continue;
      for(const type of ['bludgeoning','force','psychic']){
        const label='Psionic Fists · '+foeName(f,foe,i)+' · 1d6 '+type+
          (self.brute?' + '+self.brute+'d6':'')+(bonus?' · Bonus action':' · Action')+
          (api.ward(s,k)?' · Ends Sanctuary':'');
        add('exp-psionic-fists',i,0,label,bonus?'bonus':'action',rows=>{
          if(!bonus)self.fists=true;
          api.fist(s,foe,i,type,rows);
        },{element:type,...(bonus?{follow:true}:{})});
      }
    }
    if(!f.used&&!f.bonus&&!self.brute)
      for(let cost=1;cost<=Math.min(sheet.limit,a.resources.psi);cost++)
        add('brute-strike',k,cost,'Brute Strike · Next melee hit this turn +'+cost+'d6 · '+cost+' psi · Bonus action',
          'bonus',rows=>{
            self.brute=cost;
            E.effect(rows,'mystic.brute',k,[k],'Brute Strike · +'+cost+'d6 on your next melee hit this turn.',{actor:k,cost});
          });
  }
  if(f.used||!E.canSee(s,k)||!integer(foe.hp,1,1000000)`);
  change('game/creator-ui.js','   const help=MysticOrders10.help(order)??{avatar:',`   const help=order==='ascetic'?'Unarmored Defence. Psionic Fists and Brute Strike in room fights at levels 1–2. Resonance and level 3 strikes are unavailable.':MysticOrders10.help(order)??{avatar:`);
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
