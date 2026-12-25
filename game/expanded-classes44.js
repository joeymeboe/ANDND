// Choice-only class growth. Each spell rank is distinct from the rank of a
// card funding it. The release policy filters targets independently.
const ExpandedClasses44=(()=>{
  'use strict';
  const words=s=>Object.freeze(s.split(' '));
  const spells=Object.freeze([
    words('light prestidigitation ray-of-frost shocking-grasp chill-touch create-bonfire dancing-lights friends mage-hand mending message minor-illusion produce-flame resistance spare-the-dying thunderclap'),
    words('magic-missile cure-wounds animal-friendship absorb-elements catapult cause-fear chaos-bolt charm-person chromatic-orb color-spray command create-or-destroy-water detect-magic disguise-self feather-fall fog-cloud heroism identify illusory-script ray-of-sickness shield silent-image sleep snare thunderwave witch-bolt'),
    words('misty-step scorching-ray invisibility alter-self arcane-lock augury detect-thoughts enhance-ability enlarge-reduce healing-spirit knock lesser-restoration levitate locate-object mirror-image pyrotechnics ray-of-enfeeblement rope-trick see-invisibility spiritual-weapon suggestion'),
    words('fireball fly counterspell animate-dead bestow-curse catnap clairvoyance dispel-magic glyph-of-warding hypnotic-pattern lightning-bolt remove-curse revivify sending speak-with-dead thunder-step vampiric-touch')
  ]);
  const games=Object.freeze({blackjack:'Hit Me',euchre:'Standard Deck',mau:'Mau Begins Now',poker:'Winning Hand',spades:'Kitty'});
  const label=id=>id.replaceAll('-',' ').replace(/\b[a-z]/g,x=>x.toUpperCase()).replace(/\b(Or|Of|The)\b/g,x=>x.toLowerCase());
  const options=ids=>Object.fromEntries(ids.map(k=>[k,k==='none'?'Keep all known spells':label(k)]));
  // Level tables have room for all twenty steps without granting unearned levels.
  function row(level){
    if(!Number.isInteger(level)||level<1||level>20)throw Error('Invalid character level.');
    return {hand:5+Number(level>=7)+Number(level>=13),cantrips:4+Number(level>=4)+Number(level>=10),
      known:level<=11?level+1:Math.min(15,12+Math.floor((level-11)/2)),slot:Math.min(9,Math.ceil(level/2))};
  }
  function tarocchi(a,level,picks,t,c){
    const select=(target,key,label,options,count=1)=>{
      const id='growth-'+key,chosen=Array.isArray(picks[id])?picks[id]:[];
      const valid=chosen.filter(x=>typeof x==='string'&&Object.hasOwn(options,x));
      const values=[...new Set([...valid,...Object.keys(options)])].slice(0,count);
      if(values.length!==count)throw Error('Choose '+label+'.');
      target.picks[id]=values;
      target.fields.push({id,label,group:target===c?'Spells':'Class',options,count});
      return values;
    };
    if(level===2){
      t.features.push('misdirection','stack-the-deck');
      t.expertise=select(t,'misdirection','Misdirection · expertise',Object.fromEntries(a.trained.map(k=>[k,k])));
    }
    if(level===3){
      t.subclass=select(t,'subclass','Game of Choice',options(Object.keys(games)))[0];
      t.features.push('equivocation','game-of-choice',games[t.subclass].toLowerCase().replaceAll(' ','-'));
    }
    if(level===5)t.features.push('ace-in-the-hole');
    const stats=row(level),pool=spells.slice(1,stats.slot+1).reverse().flat();
    c.casting=a.picks['class-casting'][0];
    if(c.cantrips.length<stats.cantrips)
      c.cantrips.push(...select(c,'spell-cantrip','Additional cantrip',options(spells[0].filter(k=>!c.cantrips.includes(k)))));
    const remove=select(c,'spell-replace','Replace one known spell',options(['none',...a.learned]))[0];
    const retained=a.learned.filter(k=>k!==remove);
    const chosen=select(c,'spell-known','Learn spell',options(pool.filter(k=>!a.learned.includes(k))),stats.known-retained.length);
    c.learned=[...retained,...chosen];c.prepared=c.learned.slice();c.maxPrepared=c.learned.length;
  }
  function resolve(a,level,picks={}){
    if(a.level!==level-1||level<2||level>5)throw Error('Choose a supported next level.');
    let training={fields:[],picks:{},features:[],resources:{},actions:[]};
    const casting={fields:[],picks:{},casting:null,cantrips:a.cantrips.slice(),prepared:[],learned:[],
      alwaysPrepared:[],rituals:[],slots:[0,0,0],maxPrepared:0};
    if(a.cls==='tarocchi')tarocchi(a,level,picks,training,casting);
    else if(a.cls==='pugilist'){
      training=Pugilist44.resolve(a,level,picks);
      casting.casting=training.casting||a.casting||null;
    }else if(a.cls!=='rogue'||a.subclass!=='mastermind'||level<4)throw Error('Unavailable progression.');
    return {training,casting};
  }
  const profile=(p)=>({level:p.level,mod:p.mods[p.casting],charisma:p.mods.cha,subclass:p.subclass,owner:p.id});
  return Object.freeze({spells,games,row,resolve,profile});
})();
