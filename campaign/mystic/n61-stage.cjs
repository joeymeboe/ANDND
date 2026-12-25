'use strict';
// N61 authoring only. Never include this file in the app or host.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'../..'),dir=path.join(root,'evidence/production/spells/overnight/mystic-final/n61');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
const json=x=>JSON.stringify(x);
const edits=new Map();
function change(file,key,text){
  const src=edits.get(file)??read(file);
  assert.equal(src.split(key).length,2,'Review '+file+' '+key.slice(0,30));
  edits.set(file,src.replace(key,()=>text));
}

function generate(){
  const game='campaign/mystic/final-orders.cjs',h='campaign/mystic/n54-events.cjs';
  const sub=(a,b)=>change(game,a,b);
  const imp="const nested=require('./n61-grants.cjs');\n";
  sub('const extra=require(',imp+'const extra=require(');
  change(h,'const R=require(',imp+'const R=require(');
  change(h,'  const parts=[{type:o.type,sum:o.amount}];',`  if(!flame&&!storm&&!balance&&!martyr){
    const grant=nested.hit(s,o,draw);
    if(grant)return grant;
  }
  const parts=[{type:o.type,sum:o.amount}];`);
  sub('owner:actor,units:', 'owner:actor,maxPsi,claimed:[],reaction:false,units:');
  sub('    check(own(s.units,o.target)&&s.units[o.target].hp>0&&o.targetApproved===true);',
    '    check(nested.live(s,o.target)&&o.targetApproved===true);');
  sub("    fields(event,['d20','roll'],['dice','targets','groupApproved']);",
    `    fields(event,['d20','roll'],['dice','targets','groupApproved','center','centerApproved',
      'spaceApproved','paths','pathsApproved','noRecentAcidOrFire','choice']);`);
  sub('    if(extra.extraSurges.includes(row.roll))',`    if(nested.ids.includes(row.roll))
      Object.assign(result,nested.resolve(s,row,event,stream.draw,profile.dc));
    else if(extra.extraSurges.includes(row.roll))`);
  sub('    if(extra.events.includes(kind))return extra.observe(s,o,actor,draw,floor);',`    if(nested.events.includes(kind))return nested.observe(s,o,draw,profile.dc,level);
    if(extra.events.includes(kind)){
      const expired=kind==='tick'?nested.tick(s,o,draw,profile.dc):[];
      if(kind==='move')check(!nested.incapacitated(s,o.target));
      const result=extra.observe(s,o,actor,draw,floor);
      if(expired.length)nested.afterTick(s,o,expired);
      return result;
    }`);
  sub('      if(!clair)s.surged=false;',`      s.reaction=!skipped;
      if(!clair){s.surged=false;nested.mood(s,o)}`);
  sub("      check(!clair&&!s.active);s.brainRot=false;return {};",`      check(!clair&&!s.active);s.brainRot=false;
      s.buffs=s.buffs.filter(b=>b.mode!=='exp-hubris');return {};`);
  sub("      const buffs=s.buffs.filter(b=>b.target===o.source);",`      const modifiers=nested.roll(s,o);
      const buffs=s.buffs.filter(b=>b.target===o.source);`);
  sub("        return save(s,o.source,o.mod,o.dc,draw);",`        if(!clair)return R.resolve({kind:'save',mod:o.mod,dc:o.dc,advantage:modifiers.advantage,bonus:modifiers.bonus},draw);
        return save(s,o.source,o.mod,o.dc,draw);`);
  sub(`      const roll=R.resolve({kind:o.type,mod:o.mod+bonus,dc:o.dc+ac,advantage:Number(!!unseen),
        disadvantage:Number(!!hidden)},n=>o.source===actor?floor(draw(n),o.type):draw(n));`,
    `      const roll=R.resolve({kind:o.type,mod:o.mod+bonus+modifiers.mod,dc:o.dc+ac+modifiers.ac,
        advantage:Number(!!unseen)+modifiers.advantage,bonus:modifiers.bonus,
        disadvantage:Number(!!hidden)+modifiers.disadvantage},n=>o.source===actor?floor(draw(n),o.type):draw(n));
      if(modifiers.crit)nested.critical(s,o.source,roll);`);
  sub("    check(s.active&&u.hp&&!u.incapacitated","    check(s.active&&u.hp&&!nested.incapacitated(s,actor)&&!u.incapacitated");
  sub("    const ward=p.mode==='frozen-sanctuary'",`    if(nested.paidModes.includes(p.mode)){
      const result=nested.paid(s,p,o,draw,profile.dc);
      if(!clair)result.wild=surge(s);
      result.remaining=s.psi;
      return result;
    }
    const ward=p.mode==='frozen-sanctuary'`);
  sub("    const opts={disadvantage:!!s.heightened&&v.side==='enemy'};",`    if(p.info.effect.save)check(!nested.get(s,o.target,'exp-twist-of-fate')&&!nested.get(s,o.target,'precognitive-hunch'));
    const opts={disadvantage:!!s.heightened&&v.side==='enemy'};`);
  sub("...extra.events].includes", "...extra.events,...nested.events].includes");
  sub("version:2,pin:M.revision","version:3,pin:M.revision");
  sub("check(s.active);s.active=false;", "check(s.active);nested.end(s,o);s.active=false;");
  sub("if(!clair)return R.resolve({kind:'save',mod:o.mod,dc:o.dc,advantage:modifiers.advantage,", "if(!clair)return R.resolve({kind:'save',mod:o.mod+modifiers.mod,dc:o.dc,disadvantage:modifiers.disadvantage,advantage:modifiers.advantage,");
  sub('return Object.freeze({...book,send:', `return Object.freeze({...book,powerChoices(state,seat){
    book.checkpoint(state);
    return nested.choices(state,seat,sheet,offers);
  },send:`);
  restoration();fists();cards(game,h,sub);repeated(sub);cardSpells(sub);
}
function restoration(){
  const game='campaign/mystic10/powers-room.cjs';
  const mode=require('../character-build/mystic/ua-powers/index.cjs').preview({
    id:'psionic-restoration',mode:'restore-health',cost:3,level:3,intelligence:16});
  assert.equal(mode.target.range,'touch');
  assert.equal(mode.timing,'action');
  assert(['paralyzed','poisoned'].every(id=>mode.effect.removeOne.includes(id)));
  change(game,'  rules.support(C,E,s,adjacent,true,add);',`  rules.support(C,E,s,adjacent,true,add);
  // UA Mystic 3 p.23. Reuse native touch geometry and living room effects.
  if(!f.used&&sheet.learning.disciplines.includes('psionic-restoration')&&sheet.limit>=3&&a.resources.psi>=3){
    const {touch}=require('../session-restoration43.cjs');
    for(const t of f.party){
      const other=s.members[t],status=f.effects[t];
      if(!status||other.status!=='alive'||other.place!==f.place||other.emerged||other.fallen||
        !s.sheets[t].hp||s.sheets[t].dead||!touch(s,k,t,zone))continue;
      const conditions=[];
      if(status.poisoned===true)conditions.push('poisoned');
      if(Number.isInteger(status.frozen)&&status.frozen>0)conditions.push('paralyzed');
      for(const condition of conditions){
        const name=condition==='poisoned'?'poisoning':'paralysis';
        const label='Restore Health · '+s.sheets[t].name+' · End '+name+' · 3 psi · Action';
        add('restore-health',t,3,label,'action',rows=>{
          if(condition==='poisoned')status.poisoned=false;
          else status.frozen=0;
          E.effect(rows,'mystic.restore-health',t,t===k?[k]:[k,t],
            'Restore Health ends '+name+' for '+s.sheets[t].name+'.',{actor:k,target:t,condition,cost:3});
        },{condition});
      }
    }
  }`);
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
function fists(){
  const battle='campaign/dm-house-battle43.cjs',room='campaign/mystic10/powers-room.cjs';
  const sub=(a,b)=>change(battle,a,b);
  change('campaign/mystic10/powers-rules.cjs','  a.resources.psi-=cost;',`  a.resources.psi-=cost;
  require('./n61-resonance.cjs').spend(a,s.members[s.actor],cost);`);
  change(room,'  // Keep level 3 off until the Resonance lifetime is adjudicated.',
    "  const resonance=require('./n61-resonance.cjs').current(a,m);");
  change(room,'[1,2].includes(a.level)','[1,2,3].includes(a.level)');
  change(room,"(self.brute?' + '","(resonance?' + '+resonance+' Resonance · Heal up to '+resonance+' HP':'')+(self.brute?' + '");
  sub('const psiApi={C,E,fist', "const resonance=psionics&&require('./mystic10/n61-resonance.cjs');\nconst psiApi={C,E,fist");
  sub("damage,kind:'melee',die:6,dice:1,type", "damage,kind:'melee',die:resonance.die(a),dice:1,type");
  sub("    const weapon=fist??(q==='unarmed'?u.attacks.find(w=>w.id==='unarmed'):u.primary);",
    `    const original=q==='unarmed'?u.attacks.find(w=>w.id==='unarmed'):u.primary;
    const trained=!fist&&ordinary&&!f.board&&resonance?.weapon(a,u,original,m);
    if(trained)e.fists=true;
    const weapon=fist||trained||original;`);
  sub("const penalty=ordinary&&!fist&&","const penalty=ordinary&&!fist&&!trained&&");
  sub("        if(extra)delete e.brute;",`        if(extra)delete e.brute;
        const benefit=!f.board&&(q==='unarmed'||weapon.id==='unarmed')&&resonance?.consume(s,k,aid,u);
        if(benefit){
          const {stacks,healed}=benefit;
          E.effect(rows,'mystic.resonance',k,[k],'Psionic Resonance · +'+stacks+' damage · '+healed+' HP restored.',benefit);
        }`);
  sub("weapon.damage-penalty+(extra?","weapon.damage-penalty+(benefit?.stacks??0)+(extra?");
  change('game/creator-ui.js','Psionic Fists and Brute Strike in room fights at levels 1–2. Resonance and level 3 strikes are unavailable.',
    'Psionic Fists and Brute Strike in room fights. From level 3 each psi spent adds one Resonance, up to 7. Your next unarmed hit spends all stacks for extra damage and healing.');
}
function cards(game,h,sub){
  sub("    if(kind==='attack')hold('natural attack vs Incredible Luck');",
    "    if(!['attack','save','check','damage'].includes(kind))return n;");
  sub('    return result;\n  }\n  function perform',`    if(clair&&g.dieFloor&&o.dice)result.rawDice=o.dice.slice();
    return result;
  }
  function perform`);
  sub('    if(extra.extraCards.includes(row.id))',`    if(row.id==='exp-card-coin'&&o.redraw===true){
      check(e.mayDrawAgain&&s.index<deck.length);
      s.omens=g.omensPerDay;
      s.held={id:deck[s.index++],next:s.revision+1};
      return {...result,omens:s.omens,redraw:s.held.id};
    }
    if(row.id==='exp-card-reaper'){
      legal(s,o);
      check(!extra.find(s,o.target,'card-reaper'));
      // N61 house ruling for this otherwise unspecified lifetime.
      const status={id:row.id,target:o.target,until:s.clock+60,...e};
      s.buffs.push(status);
      return {...result,status};
    }
    if(extra.extraCards.includes(row.id))`);
  sub('      if(!sun)return {id,healed:R.heal(v,roll.sum)};',
    "      if(!sun)return {id,healed:extra.find(s,id,'card-reaper')?0:R.heal(v,roll.sum)};");
  sub('    const damaging=!heal&&!ward;',`    if(heal)check(!extra.find(s,o.target,'card-reaper'));
    const damaging=!heal&&!ward;`);
  sub("      const hidden=attack&&extra.find(s,o.target,'surge-step-from-sight');",
    `      const hidden=attack&&extra.find(s,o.target,'surge-step-from-sight');
      const reaped=attack&&extra.find(s,o.source,'card-reaper');
      if(reaped)check(typeof s.units[o.source].undead==='boolean');`);
  sub('disadvantage:Number(!!hidden)+modifiers.disadvantage',
    'disadvantage:Number(!!hidden)+modifiers.disadvantage+Number(!!reaped&&s.units[o.source].undead)');
  sub('level>=3&&o.adjudicated', 'level>=3&&s.active&&!s.surged&&!nested.incapacitated(s,actor)&&o.adjudicated');
  change(h,"    check((wave||grounded)&&o.routeApproved",`    const reaper=find(s,k,'card-reaper');
    check((wave||grounded||reaper)&&o.routeApproved`);
  change(h,"o.speed+(wave?.speed??grounded.speed)","o.speed+(wave?.speed??grounded?.speed??0)+(reaper?.speed??0)");
  change(h,'    return wave?{speed,','    if(!wave&&!grounded)return {speed};\n    return wave?{speed,');
  change(h,"    // Only the explicitly declined redraw. No timing invented for Coin.","    // The immediate free draw uses the deck owner in final-orders.");
  const controls='campaign/mystic/n54-controls.cjs';
  change(controls,'  return out;\n}',`  if(s.held&&(s.bonus||immediate)){
    if(s.held.id==='exp-card-reaper')out.push({kind:'play',card:s.held.id,timing:immediate?'free':'bonus'});
    if(s.held.id==='exp-card-coin'){
      const play=out.find(x=>x.kind==='play');play.redraw=false;
      out.push({...play,redraw:true});
    }
  }
  return out;
}`);
  change(controls,'grant a free redraw','invent a redraw');
}
function repeated(sub){
  sub('  function surge(s){\n    if(s.surged)return {limited:true};',`  function surge(s,forced=false){
    if(!forced&&s.surged)return {limited:true};`);
  sub('    check(integer(event.d20,1,20));\n    if(event.d20<minimum){',`    if(forced)check(event.forced===true&&event.roll!==1);
    else check(integer(event.d20,1,20)&&!Object.hasOwn(event,'forced'));
    if(!forced&&event.d20<minimum){`);
  sub("fields(event,['d20','roll'],['dice','targets','groupApproved','center'",`fields(event,[forced?'forced':'d20','roll'],['dice','targets','responses','reactionsApproved','noDueSaves','sightApproved','groupApproved','center'`);
  sub('const result={d20:event.d20,minimum,surge:row.id};',
    'const result=forced?{forced:true,surge:row.id}:{d20:event.d20,minimum,surge:row.id};');
  sub('    stream.done();s.surged=true;', '    stream.done();if(!forced)s.surged=true;');
  sub('      s.psi-=loss;return {loss};',`      s.psi-=loss;
      if(!clair&&s.repeat){
        s.repeat--;
        return {loss,forced:surge(s,true)};
      }
      return {loss};`);
  sub('      if(modifiers.crit)nested.critical(s,o.source,roll);',`      if(modifiers.crit)nested.critical(s,o.source,roll);
      if(attack&&!roll.passes&&o.melee===true&&nested.get(s,o.target,'cloak-of-air'))
        roll.wind={source:o.source,target:o.target,mod:o.mod+bonus+modifiers.mod};`);
  sub("if(p.info.effect.save)check(!nested.get(s,o.target,'exp-twist-of-fate')", "if(p.info.effect.save)check(!nested.get(s,o.target,'comforting-aura')&&!nested.get(s,o.target,'exp-twist-of-fate')");
}
function cardSpells(sub){
  sub("const nested=require('./n61-grants.cjs');", "const nested=require('./n61-grants.cjs');\nconst spells=require('./n61-card-spells.cjs');");
  sub("    if(row.id==='exp-card-coin'",`    if(spells.names.includes(row.id))return {...result,...spells.play(s,o,row,profile.dc,draw,legal)};
    if(row.id==='exp-card-coin'`);
  sub("    if(nested.events.includes(kind))",`    if(spells.events.includes(kind))return spells.observe(s,o);
    spells.guard(s,o);
    if(nested.events.includes(kind))`);
  sub("      if(expired.length)nested.afterTick",`      spells.after(s,o,result,profile.dc,draw,floor);
      if(expired.length)nested.afterTick`);
  sub("      const modifiers=nested.roll(s,o);","      const modifiers=nested.roll(s,o);\n      spells.attack(s,o,modifiers);");
  sub("...extra.events,...nested.events].includes","...extra.events,...nested.events,...spells.events].includes");
  const ctl='campaign/mystic/n54-controls.cjs';
  change(ctl,"  if(s.held&&(s.bonus||immediate)){",`  const spells=require('./n61-card-spells.cjs');
  if(spells.current(s))return out.filter(c=>c.kind!=='play');
  if(s.held&&(s.bonus||immediate)){
    if(spells.names.includes(s.held.id)&&!s.buffs.length)
      out.push({kind:'play',card:s.held.id,timing:immediate?'free':'bonus',requires:'verified-card-focus'});`);
}
