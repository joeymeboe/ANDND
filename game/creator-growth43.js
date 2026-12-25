// 2014 rules. The trusted campaign decision controls which living character
// is entitled to advance. This pure module validates choices and rebuilds a
// sheet. It cannot create an award, commit an operation or advance a clock.
Characters.growth=(()=>{
  'use strict';
  const C=Characters,K=C.creator2;
  const clone=value=>JSON.parse(JSON.stringify(value));
  const own=(o,k)=>Object.hasOwn(o,k);
  const union=(...lists)=>[...new Set(lists.flat())];
  const without=(list,removed=[])=>list.filter(x=>!removed.includes(x));
  const valid=(ok,reason='Check the level choices.')=>{if(!ok)throw Error(reason)};
  const data=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>own(x,k));
  const martial=new Set(['barbarian','fighter','monk','paladin','ranger','rogue']);
  const preparing=new Set(['cleric','druid','paladin','wizard']);
  // Readers predating the expansion can still load their original rules.
  const expansion=typeof Advancement44==='undefined'?null:Advancement44;
  const names={str:'Strength',dex:'Dexterity',con:'Constitution',
    int:'Intelligence',wis:'Wisdom',cha:'Charisma'};
  function improve(a,picks,scores){
    const fields=[],values={};
    const preferred=a.cls==='rogue'?'dex':a.cls==='pugilist'?'str':a.casting;
    for(const key of ['one','two']){
      const id='growth-asi-'+key;
      const available=Object.keys(names).filter(k=>scores[k]<20);
      const options=Object.fromEntries(available.map(k=>[k,names[k]+' · '+scores[k]+' → '+(scores[k]+1)]));
      const choice=Array.isArray(picks[id])?picks[id][0]:null;
      const selected=[choice,preferred,'con',...available].find(k=>available.includes(k));
      if(!selected)throw Error('No ability below 20.');
      fields.push({id,label:key==='one'?'First point':'Second point',
        group:'Ability score improvement',count:1,options});
      values[id]=[selected];
      scores[selected]++;
    }
    return {fields,picks:values};
  }
  const five=(function makeFive(data,improve){
  const title=k=>k.replaceAll('-',' ').replace(/\b[a-z]/g,x=>x.toUpperCase());
  const unique=(...lists)=>[...new Set(lists.flat())];
  const except=(list,old)=>list.filter(id=>!old.includes(id));
  const supports=(cls,path,n)=>[4,5].includes(n)&&Object.hasOwn(data.paths,cls)&&
    (path===null||data.paths[cls].includes(path));
  function resolve(a,level,input,p){
    const {cls,subclass:path}=a;
    if(!path||!supports(cls,path,level)||a.level!==level-1)throw Error('Unsupported class advance.');
    const scores={...a.scores},four=level===4;
    const asi=four?improve(a,input,scores):{fields:[],picks:{}};
    const mod=id=>Math.floor((scores[id]-10)/2);
    const training={subclass:path,...asi,features:four?['ability-score-improvement']:[],
      actions:[],removedFeatures:[],resources:{},rituals:[]};
    const casting={fields:[],picks:{},casting:p.casting,cantrips:a.cantrips.slice(),learned:[],prepared:[],
      alwaysPrepared:a.alwaysPrepared.slice(),slots:[0,0,0],rituals:[],maxPrepared:0};
    const out={training,casting,scores};
    const resource=(id,max,reset='long-rest')=>training.resources[id]={max,reset};
    function pick(name,label,pool,count=1,defaults=[]){
      if(!count)return [];
      const id='growth-'+name,group=name.startsWith('spell-')?'Spells':'Class';
      const prior=Array.isArray(input[id])?input[id]:[];
      const selected=unique(prior,defaults,pool).filter(id=>pool.includes(id)).slice(0,count);
      if(selected.length!==count)throw Error('Insufficient choices for '+label);
      training.fields.push({id,label,count,group,options:Object.fromEntries(pool.map(k=>[k,title(k)]))});
      training.picks[id]=selected;
      return selected.slice();
    }
    if(!four&&['barbarian','fighter','monk','paladin','ranger'].includes(cls))training.features.push('extra-attack');
    if(cls==='barbarian'){
      if(!four)training.features.push('fast-movement');
      training.rituals=p.rituals.slice();
    }
    if(cls==='rogue'&&!four){
      training.removedFeatures.push('sneak-attack-2d6');
      training.features.push('sneak-attack-3d6','uncanny-dodge');
      training.actions.push('uncanny-dodge');
    }
    if(cls==='monk'){
      resource('ki',level,'short-rest');
      training.features.push(...(four?['slow-fall']:['stunning-strike','martial-arts-d6']));
    }
    if(cls==='paladin'){
      resource('lay-on-hands',5*level);resource('divine-sense',Math.max(0,1+mod('cha')));
    }
    if(cls==='bard'){
      resource('bardic-inspiration',Math.max(1,mod('cha')),four?'long-rest':'short-rest');
      if(!four)training.features.push('font-of-inspiration','bardic-inspiration-d8');
    }
    if(cls==='cleric'){
      for(const key of ['warding-flare','wrath-of-the-storm','war-priest'])
        if(p.features.includes(key))resource(key,Math.max(1,mod('wis')));
      if(!four)training.features.push('destroy-undead-cr-half');
    }
    if(cls==='druid'&&four)training.features.push('wild-shape-cr-half-swim');
    if(cls==='sorcerer')resource('sorcery-points',level);
    if(!p.casting)return out;
    const knight=path==='eldritch-knight',pact=cls==='warlock',source=knight?'wizard':cls;
    const progression=data.progression[cls][level-4];
    casting.slots=progression.slots.slice();
    const spells=data.spells[source],rank=progression.rank;
    const old=a.learned;
    const list=spells.slice(1,rank+1).flat();
    if(four&&!knight&&!['paladin','ranger'].includes(cls))
      casting.cantrips.push(...pick('spell-cantrip','Additional cantrip',except(spells[0],a.cantrips)));
    if(pact){
      const prior=a.advances.at(-1).picks['growth-invocations'];
      if(!prior||prior.length!==2||!p.features.includes('pact-of-the-tome'))throw Error('Unavailable pact.');
      const options=['armor-of-shadows','beguiling-influence','eldritch-sight','fiendish-vigor',
        ...(casting.cantrips.includes('eldritch-blast')?['agonizing-blast','eldritch-spear']:[]),'book-of-ancient-secrets'];
      const chosen=pick('invocations','Invocations · replace at most one',options,four?2:3,prior);
      if(!chosen.some(id=>prior.includes(id)))throw Error('Keep at least one invocation.');
      training.removedFeatures=except(prior,chosen);
      training.features.push(...except(chosen,prior));
      if(training.features.includes('beguiling-influence'))
        training.skills=except(['Deception','Persuasion'],p.trained);
      if(training.removedFeatures.includes('beguiling-influence'))
        training.removedSkills=except(['Deception','Persuasion'],[...CreatorOrigins.resolve(a).skills,...a.picks['class-skills']]);
      if(chosen.includes('book-of-ancient-secrets')){
        casting.rituals=prior.includes('book-of-ancient-secrets')?p.rituals.slice():
          pick('spell-rituals','Book of Ancient Secrets',CreatorClasses.ritualSpells,2);
      }
      list.push(...data.bonus[path].filter(r=>r.min<=level).flatMap(r=>r.spells));
    }
    if(knight||['bard','warlock','sorcerer','ranger'].includes(cls)){
      const remove=pick('spell-replace','Replace one known spell',['none',...old])[0];
      const retained=old.filter(id=>id!==remove);
      const gain=knight?Number(four):cls==='ranger'?Number(!four):1;
      const added=pick('spell-learn','Learn spells',except(knight?data.school:unique(list),old),gain);
      // Only the Eldritch Knight's original unrestricted choice can be
      // replaced outside the two schools. Follow that slot across advances.
      let free=knight?a.advances[1].picks['growth-spell-free'][0]:null;
      if(knight&&!four&&a.advances[2].picks['growth-spell-replace'][0]===free)
        free=a.advances[2].picks['growth-spell-swap'][0];
      const swap=remove==='none'?[]:pick('spell-swap','Replacement spell',
        except(knight&&remove!==free?data.school:unique(list),[...old,...added]));
      casting.learned=[...retained,...added,...swap];
      casting.prepared=casting.learned.slice();
    }else{
      const group=cls==='druid'?a.advances[1].picks['growth-land'][0]:path;
      if(!four&&data.bonus[group])casting.alwaysPrepared=unique(casting.alwaysPrepared,
        data.bonus[group].filter(r=>r.min===5).flatMap(r=>r.spells));
      casting.learned=cls==='wizard'?[...old,...pick('spell-book','Add to your spellbook',except(list,old),2)]:
        unique(list,casting.alwaysPrepared);
      const count=Math.max(1,mod(p.casting)+(cls==='paladin'?Math.floor(level/2):level));
      const scheduled=pick('spell-prepared','Prepared spells',except(casting.learned,casting.alwaysPrepared),
        count,a.nextPrepared??a.prepared);
      casting.prepared=[...scheduled,...casting.alwaysPrepared];
    }
    casting.maxPrepared=casting.prepared.length;
    if(['bard','cleric','wizard','druid'].includes(cls))
      casting.rituals=(cls==='wizard'?casting.learned:casting.prepared).filter(id=>data.rituals.includes(id));
    return out;
  }
  function finish(row){
    const {profile:p,actor:a,gear}=row;
    if(a.cls==='barbarian'&&a.level===5&&!['ring-mail','mail','splint','plate'].includes(gear.armor))p.speed+=2;
    if(a.cls==='monk'&&!gear.armor&&!gear.shield){
      p.speed+=2;
      if(a.level===5){
        for(const w of p.attacks)if(w.monk&&w.dice===1)w.die=Math.max(6,w.die);
        p.die=p.primary.die;
      }
    }
  }
  return {supports,resolve,finish,ritual:id=>data.rituals.includes(id)};
})({"paths":{"barbarian":["path-of-the-totem-warrior"],"bard":["college-of-lore"],"cleric":["life","knowledge","nature","light","war","trickery","tempest"],"druid":["circle-of-the-land"],"fighter":["champion","battle-master","eldritch-knight"],"monk":["way-of-the-open-hand","way-of-the-four-elements"],"paladin":["oath-of-devotion","oath-of-vengeance"],"ranger":["hunter"],"rogue":["assassin"],"sorcerer":["wild-magic","draconic-bloodline"],"warlock":["archfey","fiend","great-old-one"],"wizard":["school-of-evocation"]},"spells":{"bard":[["blade-ward","dancing-lights","friends","light","mage-hand","mending","message","minor-illusion","prestidigitation","true-strike","vicious-mockery"],["animal-friendship","bane","charm-person","comprehend-languages","cure-wounds","detect-magic","disguise-self","dissonant-whispers","faerie-fire","feather-fall","healing-word","heroism","identify","illusory-script","longstrider","silent-image","sleep","speak-with-animals","tashas-hideous-laughter","thunderwave","unseen-servant"],["animal-messenger","blindness-deafness","calm-emotions","cloud-of-daggers","crown-of-madness","detect-thoughts","enhance-ability","enthrall","heat-metal","hold-person","invisibility","knock","lesser-restoration","locate-animals-or-plants","locate-object","magic-mouth","phantasmal-force","see-invisibility","shatter","silence","suggestion","zone-of-truth"],["bestow-curse","clairvoyance","dispel-magic","fear","feign-death","glyph-of-warding","hypnotic-pattern","leomunds-tiny-hut","major-image","nondetection","plant-growth","sending","speak-with-dead","speak-with-plants","stinking-cloud","tongues"]],"cleric":[["guidance","light","mending","resistance","sacred-flame","spare-the-dying","thaumaturgy"],["bane","bless","command","create-or-destroy-water","cure-wounds","detect-evil-and-good","detect-magic","detect-poison-and-disease","guiding-bolt","healing-word","inflict-wounds","protection-from-evil-and-good","purify-food-and-drink","sanctuary","shield-of-faith"],["aid","augury","blindness-deafness","calm-emotions","continual-flame","enhance-ability","find-traps","gentle-repose","hold-person","lesser-restoration","locate-object","prayer-of-healing","protection-from-poison","silence","spiritual-weapon","warding-bond","zone-of-truth"],["animate-dead","beacon-of-hope","bestow-curse","clairvoyance","create-food-and-water","daylight","dispel-magic","feign-death","glyph-of-warding","magic-circle","mass-healing-word","meld-into-stone","protection-from-energy","remove-curse","revivify","sending","speak-with-dead","spirit-guardians","tongues","water-walk"]],"druid":[["druidcraft","guidance","mending","poison-spray","produce-flame","resistance","shillelagh","thorn-whip"],["animal-friendship","charm-person","create-or-destroy-water","cure-wounds","detect-magic","detect-poison-and-disease","entangle","faerie-fire","fog-cloud","goodberry","healing-word","jump","longstrider","purify-food-and-drink","speak-with-animals","thunderwave"],["animal-messenger","barkskin","beast-sense","darkvision","enhance-ability","find-traps","flame-blade","flaming-sphere","gust-of-wind","heat-metal","hold-person","lesser-restoration","locate-animals-or-plants","locate-object","moonbeam","pass-without-trace","protection-from-poison","spike-growth"],["call-lightning","conjure-animals","daylight","dispel-magic","feign-death","meld-into-stone","plant-growth","protection-from-energy","sleet-storm","speak-with-plants","water-breathing","water-walk","wind-wall"]],"paladin":[[],["bless","command","compelled-duel","cure-wounds","detect-evil-and-good","detect-magic","detect-poison-and-disease","divine-favor","heroism","protection-from-evil-and-good","purify-food-and-drink","searing-smite","shield-of-faith","thunderous-smite","wrathful-smite"],["aid","branding-smite","find-steed","lesser-restoration","locate-object","magic-weapon","protection-from-poison","zone-of-truth"]],"ranger":[[],["alarm","animal-friendship","cure-wounds","detect-magic","detect-poison-and-disease","ensnaring-strike","fog-cloud","goodberry","hail-of-thorns","hunters-mark","jump","longstrider","speak-with-animals"],["animal-messenger","barkskin","beast-sense","cordon-of-arrows","darkvision","find-traps","lesser-restoration","locate-animals-or-plants","locate-object","pass-without-trace","protection-from-poison","silence","spike-growth"]],"sorcerer":[["acid-splash","blade-ward","chill-touch","dancing-lights","fire-bolt","friends","light","mage-hand","mending","message","minor-illusion","poison-spray","prestidigitation","ray-of-frost","shocking-grasp","true-strike"],["burning-hands","charm-person","chromatic-orb","color-spray","comprehend-languages","detect-magic","disguise-self","expeditious-retreat","false-life","feather-fall","fog-cloud","jump","mage-armor","magic-missile","ray-of-sickness","shield","silent-image","sleep","thunderwave","witch-bolt"],["alter-self","blindness-deafness","blur","cloud-of-daggers","crown-of-madness","darkness","darkvision","detect-thoughts","enhance-ability","enlarge-reduce","gust-of-wind","hold-person","invisibility","knock","levitate","mirror-image","misty-step","phantasmal-force","scorching-ray","see-invisibility","shatter","spider-climb","suggestion","web"],["blink","clairvoyance","counterspell","daylight","dispel-magic","fear","fireball","fly","gaseous-form","haste","hypnotic-pattern","lightning-bolt","major-image","protection-from-energy","sleet-storm","slow","stinking-cloud","tongues","water-breathing","water-walk"]],"warlock":[["blade-ward","chill-touch","eldritch-blast","friends","mage-hand","minor-illusion","poison-spray","prestidigitation","true-strike"],["armor-of-agathys","arms-of-hadar","charm-person","comprehend-languages","expeditious-retreat","hellish-rebuke","hex","illusory-script","protection-from-evil-and-good","unseen-servant","witch-bolt"],["cloud-of-daggers","crown-of-madness","darkness","enthrall","hold-person","invisibility","mirror-image","misty-step","ray-of-enfeeblement","shatter","spider-climb","suggestion"],["counterspell","dispel-magic","fear","fly","gaseous-form","hunger-of-hadar","hypnotic-pattern","magic-circle","major-image","remove-curse","tongues","vampiric-touch"]],"wizard":[["acid-splash","blade-ward","chill-touch","dancing-lights","fire-bolt","friends","light","mage-hand","mending","message","minor-illusion","poison-spray","prestidigitation","ray-of-frost","shocking-grasp","true-strike"],["alarm","burning-hands","charm-person","chromatic-orb","color-spray","comprehend-languages","detect-magic","disguise-self","expeditious-retreat","false-life","feather-fall","find-familiar","fog-cloud","grease","identify","illusory-script","jump","longstrider","mage-armor","magic-missile","protection-from-evil-and-good","ray-of-sickness","shield","silent-image","sleep","tashas-hideous-laughter","tensers-floating-disk","thunderwave","unseen-servant","witch-bolt"],["alter-self","arcane-lock","blindness-deafness","blur","cloud-of-daggers","continual-flame","crown-of-madness","darkness","darkvision","detect-thoughts","enlarge-reduce","flaming-sphere","gentle-repose","gust-of-wind","hold-person","invisibility","knock","levitate","locate-object","magic-mouth","magic-weapon","melfs-acid-arrow","mirror-image","misty-step","nystuls-magic-aura","phantasmal-force","ray-of-enfeeblement","rope-trick","scorching-ray","see-invisibility","shatter","spider-climb","suggestion","web"],["animate-dead","bestow-curse","blink","clairvoyance","counterspell","dispel-magic","fear","feign-death","fireball","fly","gaseous-form","glyph-of-warding","haste","hypnotic-pattern","leomunds-tiny-hut","lightning-bolt","magic-circle","major-image","nondetection","phantom-steed","protection-from-energy","remove-curse","sending","sleet-storm","slow","stinking-cloud","tongues","vampiric-touch","water-breathing"]]},"progression":{"bard":[{"rank":2,"slots":[4,3,0]},{"rank":3,"slots":[4,3,2]}],"cleric":[{"rank":2,"slots":[4,3,0]},{"rank":3,"slots":[4,3,2]}],"druid":[{"rank":2,"slots":[4,3,0]},{"rank":3,"slots":[4,3,2]}],"fighter":[{"rank":1,"slots":[3,0,0]},{"rank":1,"slots":[3,0,0]}],"paladin":[{"rank":1,"slots":[3,0,0]},{"rank":2,"slots":[4,2,0]}],"ranger":[{"rank":1,"slots":[3,0,0]},{"rank":2,"slots":[4,2,0]}],"sorcerer":[{"rank":2,"slots":[4,3,0]},{"rank":3,"slots":[4,3,2]}],"warlock":[{"rank":2,"slots":[0,2,0]},{"rank":3,"slots":[0,0,2]}],"wizard":[{"rank":2,"slots":[4,3,0]},{"rank":3,"slots":[4,3,2]}]},"bonus":{"knowledge":[{"min":1,"spells":["command","identify"]},{"min":3,"spells":["augury","suggestion"]},{"min":5,"spells":["nondetection","speak-with-dead"]}],"life":[{"min":1,"spells":["bless","cure-wounds"]},{"min":3,"spells":["lesser-restoration","spiritual-weapon"]},{"min":5,"spells":["beacon-of-hope","revivify"]}],"light":[{"min":1,"spells":["burning-hands","faerie-fire"]},{"min":3,"spells":["flaming-sphere","scorching-ray"]},{"min":5,"spells":["daylight","fireball"]}],"nature":[{"min":1,"spells":["animal-friendship","speak-with-animals"]},{"min":3,"spells":["barkskin","spike-growth"]},{"min":5,"spells":["plant-growth","wind-wall"]}],"tempest":[{"min":1,"spells":["fog-cloud","thunderwave"]},{"min":3,"spells":["gust-of-wind","shatter"]},{"min":5,"spells":["call-lightning","sleet-storm"]}],"trickery":[{"min":1,"spells":["charm-person","disguise-self"]},{"min":3,"spells":["mirror-image","pass-without-trace"]},{"min":5,"spells":["blink","dispel-magic"]}],"war":[{"min":1,"spells":["divine-favor","shield-of-faith"]},{"min":3,"spells":["magic-weapon","spiritual-weapon"]},{"min":5,"spells":["crusaders-mantle","spirit-guardians"]}],"arctic":[{"min":3,"spells":["hold-person","spike-growth"]},{"min":5,"spells":["sleet-storm","slow"]}],"coast":[{"min":3,"spells":["mirror-image","misty-step"]},{"min":5,"spells":["water-breathing","water-walk"]}],"desert":[{"min":3,"spells":["blur","silence"]},{"min":5,"spells":["create-food-and-water","protection-from-energy"]}],"forest":[{"min":3,"spells":["barkskin","spider-climb"]},{"min":5,"spells":["call-lightning","plant-growth"]}],"grassland":[{"min":3,"spells":["invisibility","pass-without-trace"]},{"min":5,"spells":["daylight","haste"]}],"mountain":[{"min":3,"spells":["spider-climb","spike-growth"]},{"min":5,"spells":["lightning-bolt","meld-into-stone"]}],"swamp":[{"min":3,"spells":["darkness","melfs-acid-arrow"]},{"min":5,"spells":["water-walk","stinking-cloud"]}],"underdark":[{"min":3,"spells":["spider-climb","web"]},{"min":5,"spells":["gaseous-form","stinking-cloud"]}],"oath-of-devotion":[{"min":3,"spells":["protection-from-evil-and-good","sanctuary"]},{"min":5,"spells":["lesser-restoration","zone-of-truth"]}],"oath-of-vengeance":[{"min":3,"spells":["bane","hunters-mark"]},{"min":5,"spells":["hold-person","misty-step"]}],"archfey":[{"min":1,"spells":["faerie-fire","sleep"]},{"min":3,"spells":["calm-emotions","phantasmal-force"]},{"min":5,"spells":["blink","plant-growth"]}],"fiend":[{"min":1,"spells":["burning-hands","command"]},{"min":3,"spells":["blindness-deafness","scorching-ray"]},{"min":5,"spells":["fireball","stinking-cloud"]}],"great-old-one":[{"min":1,"spells":["dissonant-whispers","tashas-hideous-laughter"]},{"min":3,"spells":["detect-thoughts","phantasmal-force"]},{"min":5,"spells":["clairvoyance","sending"]}]},"rituals":["alarm","comprehend-languages","detect-magic","detect-poison-and-disease","find-familiar","identify","illusory-script","purify-food-and-drink","speak-with-animals","tensers-floating-disk","unseen-servant","animal-messenger","augury","beast-sense","gentle-repose","locate-animals-or-plants","magic-mouth","silence","feign-death","leomunds-tiny-hut","meld-into-stone","phantom-steed","water-breathing","water-walk"],"school":["alarm","burning-hands","chromatic-orb","mage-armor","magic-missile","protection-from-evil-and-good","shield","thunderwave","witch-bolt"]},improve);
  function resolve(a,p,level,picks){
    const expanded=expansion?.supported(a,level);
    const core=expansion&&five.supports(a.cls,a.subclass,level);
    valid(a.creator===2&&a.level===level-1&&(core||expanded||[2,3].includes(level)),'Only the next earned level is available.');
    valid(picks&&typeof picks==='object'&&!Array.isArray(picks));
    const prior={...a,trained:p.trained,tools:p.tools,languages:p.languages,fightingStyle:p.style,
      advances:a.advances||[],innate:p.innate,casting:p.casting};
    const extra=core?five.resolve(prior,level,picks,p):expanded?expansion.resolve(prior,level,picks):null;
    const training=extra?.training??(martial.has(a.cls)?CreatorMartial:CreatorCasters).resolve(prior,level,picks);
    const subclass=training.subclass||a.subclass;
    const casting=extra?.casting??CreatorGrowthSpells.resolve(prior,level,subclass,{...picks,...training.picks});
    const fields=[...training.fields,...casting.fields],normalized={...training.picks,...casting.picks};
    return {fields,picks:normalized,training,casting,subclass,scores:extra?.scores};
  }
  function options(a,level,picks={}){
    if(a.cls==='mystic'&&typeof MysticBuilder!=='undefined'){
      C.profile(a);
      return MysticBuilder.options(a,level,picks);
    }
    const {fields,picks:choices}=resolve(a,C.profile(a),level,picks);
    return clone({fields,picks:choices});
  }
  function read(a,p,step){
    valid(data(step,['level','picks']));
    const result=resolve(a,p,step.level,step.picks);
    valid(data(step.picks,Object.keys(result.picks)));
    for(const [id,items] of Object.entries(result.picks)){
      const picked=step.picks[id];
      valid(Array.isArray(picked)&&items.length===picked.length&&Object.keys(picked).length===items.length&&
        items.every((item,i)=>own(picked,i)&&item===picked[i]),'Check '+id+'.');
    }
    return result;
  }
  // Start from maximum balances. Spent balances are applied exactly once,
  // after all permanent benefits of the level have been determined.
  function extend(row,step,preparedAt){
    if(row.actor.cls==='mystic'&&typeof MysticBuilder!=='undefined')
      return MysticBuilder.extend(row,step,preparedAt);
    const {actor:a,profile:p,origin,training:base,gear}=row;
    const {training:t,casting:s,subclass,scores}=read(a,p,step);
    const {level}=step,cls=a.cls;
    if(scores)expansion.applyScores(row,scores,level);
    const priorActions=without(p.actions,[...p.prepared,...(p.rituals||[]).map(k=>'ritual-'+k),...(t.removedFeatures||[])]);
    const features=union(without(p.features,t.removedFeatures),t.features);
    const limits={...p.resourceLimits,...t.resources};
    if(level===3&&p.features.includes('infernal-legacy'))limits['infernal-legacy']={max:1,reset:'long-rest'};
    for(const id of t.removedResources||[])delete limits[id];
    const resources={};
    for(const [k,v] of Object.entries(limits))
      if(!['second-wind','action-surge','arcane-recovery'].includes(k))resources[k]=v.max;
    const maxHp=p.maxHp+Math.max(1,1+p.hitDie/2+p.mods.con)+origin.hpPerLevel+(base.hpPerLevel||0);
    const skills=union(without(a.skills,t.removedSkills),t.skills||[]);
    const trained=union(origin.skills,skills);
    const expertise=union(a.expertise,t.expertise||[]);
    const tools=union(p.tools,t.tools||[]),languages=union(p.languages,t.languages||[]);
    const cantrips=union(s.cantrips,t.bonusCantrips||[]);
    // A fresh Paladin gains their first preparations with Spellcasting.
    // On later levels let already prepared lists stand until a long rest.
    const defer=preparing.has(cls)&&p.casting&&preparedAt<level;
    const prepared=defer?union(a.prepared,s.alwaysPrepared):s.prepared;
    const arcane=cls==='wizard',mod=s.casting?p.mods[s.casting]:0;
    const rituals=union(t.rituals||[],defer&&!arcane?
      prepared.filter(k=>CreatorClasses.ritualSpells.includes(k)||s.rituals.includes(k)):s.rituals);
    const actions=union(priorActions,t.actions||[],prepared,cantrips,rituals.map(k=>'ritual-'+k));
    const jack=cls==='bard',style=t.fightingStyle||p.style;
    const slots=s.slots.slice();
    Object.assign(a,{level,advances:[...(a.advances||[]),clone(step)],preparedAt,
      subclass,skills,expertise,cantrips,prepared,nextPrepared:s.prepared,learned:s.learned,
      alwaysPrepared:s.alwaysPrepared,hp:maxHp,hitDice:level,slots,resources,surge:cls==='fighter'?1:0});
    Object.assign(p,{level,maxHp,subclass,style,features,actions,tools,trained,expertise,languages,rituals,
      toolNames:tools.map(k=>CreatorOrigins.toolOptions[k]||k),resourceLimits:limits,
      prepared:union(cantrips,prepared),maxSlots:slots.slice(),casting:s.casting,
      spellAttack:s.casting?mod+p.proficiency:0,dc:s.casting?8+mod+p.proficiency:0,maxPrepared:s.maxPrepared,
      innate:union(p.innate,t.innate||[],limits['infernal-legacy']?['hellish-rebuke']:[]),jack,initiative:p.mods.dex+(jack?1:0)});
    if(five.supports(cls,subclass,level)&&['cleric','druid'].includes(cls)&&defer){
      p.rituals=prepared.filter(id=>five.ritual(id));
      p.actions=union(priorActions,t.actions||[],prepared,cantrips,p.rituals.map(k=>'ritual-'+k));
    }
    if(t.kiSpells&&Object.keys(t.kiSpells).length)p.kiSpells=t.kiSpells;
    if(features.includes('improved-critical'))p.crit=19;
    if(cls==='monk'&&!gear.armor&&!gear.shield)p.speed=gear.speed/5+2;
    if(cls==='rogue')p.sneakDice=Math.ceil(level/2);
    if(scores){
      expansion.equipment(row);
      if(five.supports(cls,a.subclass,level))five.finish(row);
    }
    else if(style&&style!==base.fightingStyle){
      // Re-evaluate the *same* inventory and hands with the newly earned style.
      const kit=CreatorGear.resolve(a,{...origin,fightingStyle:style,subclass,
        heavyArmor:base.armor.includes('heavy'),martialWeapons:base.weapons.includes('martial')},a.id);
      valid(kit.attack.id===gear.attack.id&&kit.armor===gear.armor&&kit.shield===gear.shield);
      Object.assign(p,{ac:kit.ac,primary:kit.attack,attacks:kit.attacks,attack:kit.attack.bonus,damage:kit.attack.damage});
    }
    for(const [skill,ability] of Object.entries(C.skillAbilities)){
      p.skills[skill]=p.mods[ability]+(expertise.includes(skill)?2*p.proficiency:
        trained.includes(skill)?p.proficiency:jack?Math.floor(p.proficiency/2):0);
    }
    return row;
  }
  // Internal replay path used by creator2.profile. Validate all permanent
  // changes in chronological order, including decisions from lower levels.
  function rebuild(row,history,preparedAt){
    valid(Array.isArray(history)&&history.length>0&&history.length<(expansion?.ceiling??3)&&Object.keys(history).length===history.length);
    valid(Number.isInteger(preparedAt)&&preparedAt>=1&&preparedAt<=history.length+1);
    for(const step of history)extend(row,step,preparedAt);
    // The replay produces a full-strength reference sheet. A newly earned
    // hound belongs on that sheet even before apply restores live balances.
    const a=row.actor;
    if(a.cls==='pugilist')a.pugilist=Pugilist44.state(a.level,a.subclass);
    return row;
  }
  function apply(a,step,member){
    if(a.cls==='mystic'&&typeof MysticBuilder!=='undefined'&&!K.enabled)MysticBuilder.authorize(a,step,member);
    const p=C.profile(a);
    valid(a.creator===2&&a.hp>0&&!a.dead,'Only a living adventurer can claim this level.');
    valid(data(step,['level','picks'])&&step.level===a.level+1);
    const d={creator:a.creator,cls:a.cls,origin:a.origin,background:a.background,
      name:a.name,ability:a.ability,picks:a.picks};
    const history=[...(a.advances||[]),step];
    const {actor:next,profile:q}=rebuild(K.review(d,a.id),history,a.preparedAt||1);
    // Preserve the actual wound deficit across the change in capacity,
    // including any exhaustion penalty on the newly rebuilt level.
    next.hp=K.fatigueMax(q.maxHp,a.pugilist?.exhaustion??a.cardFatigue??0)-(p.maxHp-a.hp);
    next.hitDice-=a.level-a.hitDice;
    if(a.cls==='mystic'){
      if(a.triplePsi){next.triplePsi=true;next.resources.psi*=3}
      if(a.psiDebt){
        const paid=Math.min(a.psiDebt,next.resources.psi-p.mystic.maxPsi);
        next.resources.psi-=paid;
        if(paid<a.psiDebt)next.psiDebt=a.psiDebt-paid;
      }
    }
    if(a.cls==='pugilist'){
      if(a.tripleMoxie){next.tripleMoxie=true;next.resources.moxie*=3}
      if(a.moxieDebt){
        const paid=Math.min(a.moxieDebt,next.resources.moxie-p.resourceLimits.moxie.max);
        next.resources.moxie-=paid;
        if(paid<a.moxieDebt)next.moxieDebt=a.moxieDebt-paid;
      }
    }
    next.wind=a.wind;next.recovery=a.recovery;
    if(a.level>1)next.surge=a.surge;
    for(const [key,remaining] of Object.entries(a.resources)){
      if(own(next.resources,key))next.resources[key]-=p.resourceLimits[key].max-remaining;
    }
    if(a.cls==='warlock'){
      // Pact Magic raises the rank of the same pool of slots.
      const spent=p.maxSlots.reduce((sum,n,i)=>sum+n-a.slots[i],0);
      next.slots[q.maxSlots.findIndex(n=>n>0)]-=spent;
    }else next.slots=q.maxSlots.map((n,i)=>n-p.maxSlots[i]+a.slots[i]);
    for(const key of ['potions','dead','issuedCarry'])if(own(a,key))next[key]=a[key];
    if(own(a,'ammo'))next.ammo={...a.ammo};
    if(own(a,'loadout'))next.loadout={...a.loadout};
    if(a.cls==='mystic'&&own(a,'strengthOfMind'))next.strengthOfMind=clone(a.strengthOfMind);
    if(a.cls==='tarocchi')for(const key of ['cards','cardTemp','cardFatigue'])if(own(a,key))next[key]=clone(a[key]);
    if(a.cls==='pugilist')next.pugilist=Pugilist44.advanceState(a.pugilist,next.level,next.subclass);
    return C.validate(next);
  }
  return Object.freeze({options,apply,rebuild,improve,coreFive:five.supports});
})();
