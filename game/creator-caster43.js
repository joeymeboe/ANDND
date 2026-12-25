// 2014 PHB ch. 3, pp. 53–55, 58–63, 66–69, 101–104, 106–111, 114–119.
// https://www.dndbeyond.com/sources/dnd/basic-rules-2014/classes
// Class choices and limits only. Spell choices are resolved separately.
// No roll, refill, combat action, rest or grant is performed by this editor.
const CreatorCasters=(()=>{
  'use strict';
  const words=s=>s.split(' ');
  const display={
    'devils-sight':'Devil’s Sight','eyes-of-the-rune-keeper':'Eyes of the Rune Keeper',
    'knowledge-of-the-ages':'Knowledge of the Ages','radiance-of-the-dawn':'Radiance of the Dawn',
    'jack-of-all-trades':'Jack of All Trades','thief-of-five-fates':'Thief of Five Fates'
  };
  const title=id=>display[id]||id.replaceAll('-',' ').replace(/\b[a-z]/g,c=>c.toUpperCase())
    .replace(/\b(Of|The|And)\b/g,x=>x.toLowerCase());
  const names=ids=>Object.fromEntries(ids.map(id=>[id,title(id)]));
  const check=ok=>{if(!ok)throw Error('Check this level’s class choices.')};
  const domains={
    life:'preserve-life',knowledge:'knowledge-of-the-ages',light:'radiance-of-the-dawn',
    nature:'charm-animals-and-plants',tempest:'destructive-wrath',trickery:'invoke-duplicity',war:'guided-strike'
  };
  const schools={
    'school-of-abjuration':'arcane-ward','school-of-conjuration':'minor-conjuration',
    'school-of-divination':'portent','school-of-enchantment':'hypnotic-gaze',
    'school-of-evocation':'sculpt-spells','school-of-illusion':'improved-minor-illusion',
    'school-of-necromancy':'grim-harvest','school-of-transmutation':'minor-alchemy'
  };
  const circles=words('circle-of-the-land circle-of-the-moon');
  const metamagic=words('careful-spell distant-spell empowered-spell extended-spell heightened-spell quickened-spell subtle-spell twinned-spell');
  const unrestricted=words('armor-of-shadows beast-speech beguiling-influence devils-sight eldritch-sight eyes-of-the-rune-keeper fiendish-vigor gaze-of-two-minds mask-of-many-faces misty-visions thief-of-five-fates');
  const blast=words('agonizing-blast eldritch-spear repelling-blast');
  const influence=['Deception','Persuasion'];

  function resolve(a,level,picks={}){
    const {cls}=a;
    check((level===2||level===3)&&a.level===level-1);
    const second=level===2;
    const prior=a.subclass??a.picks?.['class-subclass']?.[0]??null;
    const out={fields:[],picks:{},subclass:prior,features:[],resources:{},actions:[],
      skills:[],expertise:[],tools:[],languages:[],fightingStyle:null,
      casting:null,rituals:[],bonusCantrips:[],innate:[],kiSpells:{},traits:[],
      invocations:[],removedFeatures:[],removedSkills:[],removedResources:[]};
    const {features,resources}=out;
    function pick(name,label,options,count=1,defaults=[]){
      const id='growth-'+name,input=Array.isArray(picks[id])?picks[id]:[];
      const allowed=value=>typeof value==='string'&&Object.hasOwn(options,value);
      const selected=[...new Set([...input.filter(allowed),...defaults.filter(allowed),
        ...Object.keys(options)])].slice(0,count);
      check(selected.length===count);
      out.fields.push({id,label,options:{...options},count,group:'Class'});
      out.picks[id]=selected;
      return selected.slice();
    }
    function choose(label,ids){
      out.subclass=pick('subclass',label,names(ids))[0];
      features.push(out.subclass);
      return out.subclass;
    }
    function resource(id,max,reset='long-rest'){resources[id]={max,reset}}
    switch(cls){
      case 'bard':{
        out.casting='cha';
        if(second){
          features.push('jack-of-all-trades','song-of-rest');
          break;
        }
        const college=choose('Bard college',['college-of-lore','college-of-valor']);
        const trained=a.trained.slice();
        if(college==='college-of-lore'){
          const remaining=CreatorClasses.catalog.bard.skills.filter(skill=>!trained.includes(skill));
          out.skills=pick('skills','College skills',names(remaining),3);
          trained.push(...out.skills);
          features.push('bonus-proficiencies','cutting-words');
        }else{
          features.push('bonus-proficiencies','medium-armor','shields','martial-weapons','combat-inspiration');
        }
        features.push('expertise');
        out.expertise=pick('expertise','Expertise',names(trained.filter(x=>!a.expertise?.includes(x))),2);
        break;
      }
      case 'cleric':{
        out.casting='wis';
        check(Object.hasOwn(domains,prior));
        if(second){
          features.push('channel-divinity','turn-undead',domains[prior]);
          resource('channel-divinity',1,'short-rest');
        }
        break;
      }
      case 'druid':{
        out.casting='wis';
        if(second){
          features.push('wild-shape');
          resource('wild-shape',2,'short-rest');
          if(choose('Druid circle',circles)==='circle-of-the-land'){
            features.push('bonus-cantrip','natural-recovery');
            resource('natural-recovery',1);
          }else features.push('combat-wild-shape','circle-forms');
        }else{
          check(circles.includes(prior));
          if(prior==='circle-of-the-land'){
            const land=pick('land','Circle land',CreatorClasses.terrains)[0];
            features.push('circle-spells','land-'+land);
          }
        }
        break;
      }
      case 'sorcerer':{
        out.casting='cha';
        check(['wild-magic','draconic-bloodline'].includes(prior));
        resource('sorcery-points',level);
        if(second)features.push('font-of-magic','flexible-casting');
        else features.push('metamagic',...pick('metamagic','Metamagic',names(metamagic),2));
        break;
      }
      case 'warlock':{
        out.casting='cha';
        check(Object.hasOwn(CreatorClasses.patrons,prior));
        const base=unrestricted.slice();
        if(a.cantrips.includes('eldritch-blast'))base.push(...blast);
        let old=[];
        const choices=base.slice();
        if(second)features.push('eldritch-invocations');
        else{
          old=a.advances?.find(row=>row.level===2)?.picks?.['growth-invocations'];
          check(Array.isArray(old)&&old.length===2&&new Set(old).size===2&&old.every(id=>base.includes(id)));
          // A newly taken pact can qualify this level's single replacement.
          // https://rpg.stackexchange.com/questions/117166/switching-to-improved-pact-weapon-at-level-3/117171
          const boon=pick('boon','Pact boon',{blade:'Pact of the Blade',chain:'Pact of the Chain',tome:'Pact of the Tome'})[0];
          features.push('pact-boon','pact-of-the-'+boon);
          if(boon==='chain')choices.push('voice-of-the-chain-master');
          if(boon==='tome'){
            choices.push('book-of-ancient-secrets');
            const extra=picks['growth-spell-bonus-cantrips'];
            if(Array.isArray(extra)&&extra.includes('eldritch-blast'))choices.push(...blast);
          }
        }
        const pair=pick('invocations',second?'Eldritch invocations':'Invocations · keep at least one',names(choices),2,old);
        // Keep both slots editable. A single change to either old slot is
        // legal. Invalid double swaps cannot match the canonical claim.
        if(!second&&!pair.some(x=>old.includes(x))){
          pair[0]=old[0];
          out.picks['growth-invocations']=pair.slice();
        }
        out.invocations=pair;
        out.removedFeatures=old.filter(x=>!pair.includes(x));
        const added=pair.filter(x=>!old.includes(x));
        features.push(...added);
        if(added.includes('thief-of-five-fates'))resource('thief-of-five-fates',1);
        if(out.removedFeatures.includes('thief-of-five-fates'))out.removedResources.push('thief-of-five-fates');
        // No free replacement for existing training at level-up. On a swap
        // remove only the proficiencies supplied by the lost invocation.
        // https://rpg.stackexchange.com/questions/170465/
        if(added.includes('beguiling-influence'))out.skills=influence.filter(x=>!a.trained.includes(x));
        if(out.removedFeatures.includes('beguiling-influence')){
          const original=[...CreatorOrigins.resolve(a).skills,...a.picks['class-skills']];
          out.removedSkills=influence.filter(x=>!original.includes(x)&&a.trained.includes(x));
        }
        break;
      }
      case 'wizard':{
        out.casting='int';
        if(second){
          const school=choose('Arcane tradition',Object.keys(schools));
          features.push(school.slice('school-of-'.length)+'-savant',schools[school]);
          if(schools[school]==='portent')resource('portent',2);
          // One ward creation per long rest. Its hit points are a separate
          // effect and cannot be granted before a qualifying spell is cast.
          if(schools[school]==='arcane-ward')resource('arcane-ward',1);
        }else check(Object.hasOwn(schools,prior));
        break;
      }
      default:throw Error('Choose a supported spellcasting class.');
    }
    out.traits=features.map(title);
    return out;
  }
  return Object.freeze({resolve});
})();
