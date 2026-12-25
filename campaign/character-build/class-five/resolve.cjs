'use strict';
// Serialized into the staged growth closure. Only the reviewed core paths
// can pass this boundary. The campaign still decides whether to issue a level.
module.exports=function makeFive(data,improve){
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
};
