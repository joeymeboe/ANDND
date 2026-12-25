'use strict';
const {site,point:p,cold,sha,assert}=require('../../dm-spell-ceremony.cjs');
const {paid}=require('../../dm-spell-instant.cjs');
const {advance}=require('../../../campaign/spell-engine/links.cjs');
const Timing=require('../../../game/spell-timing.js');
const h=require('../../../campaign/spell-levels/7/project-image.cjs');
const eq=assert.deepStrictEqual;
function setup(actor,mode){
  const f=site(h,actor,7,mode),{s,other,a}=f,k=actor;
  Object.assign(a,{kind:'projection',origin:'self',site:'hill',replica:'mini'});
  s.casters[k].components.items.push({id:'mini',type:'personal-replica',quantity:1,owner:k,copper:500,depicts:k});
  for(const u of Object.values(s.units))Object.assign(u,{languages:['common'],reads:['common'],speed:5,investigation:2});
  s.imageSites={hill:{position:p(6),place:'room',anchor:p(0),from:'room',measured:true,
    feet:30,seenBy:[k],approved:true}};
  s.blocked=true;
  return f;
}
function test(actor,mode){
  const f=setup(actor,mode),{s,other,q,engine}=f;
  const n=paid(f);
  eq(n.units,s.units);eq(n.casters[actor].components,s.casters[actor].components);
  eq(h.senses(n,actor,2),{personal:true});
  function event(x,who=actor,from=p(6)){
    return {actor:who,caster:actor,stamp:x.sceneStamp,revision:x.revision,place:'room',
      instance:2,from,reviewed:true,perceived:true};
  }
  const copy=h.switchSense(n,{...event(n),origin:'copy'});
  assert(!copy.turn.bonus);eq(h.senses(copy,actor,2),{personal:false,place:'room',position:p(6)});
  assert.throws(()=>h.switchSense(copy,{...event(copy),origin:'self'}));
  const cue={...event(copy),permitted:true,observed:true,channel:'sound',medium:'speech',
    speaker:other,words:'Hello.',language:'common'};
  const hearing=facts=>h.observe(copy,{...event(copy),facts});
  const safe=hearing([cue]);
  eq(safe,{sight:[],sound:['Hello.']});
  const hidden={...cue,words:'Restricted.'};
  eq(hearing([cue,{...hidden,actor:other},{...hidden,from:p(0)},{...hidden,medium:'writing'},
    {...hidden,language:'elvish'},{...hidden,observed:false},{...hidden,revision:0},{...hidden,permitted:false}]),safe);
  const fresh=cold(copy);
  fresh.turn=Timing.next(fresh.turn,actor);fresh.revision++;
  fresh.places.room.performances={call:{approved:true,actor,revision:fresh.revision,instance:2,
    position:p(8),look:'A wave.',speech:{medium:'speech',language:'common',words:'Greetings.',speaker:actor}}};
  const move={...event(fresh),pathApproved:true,currentSpeed:5,path:[p(7),p(8)],cue:'call'};
  assert.throws(()=>h.perform(fresh,{...move,path:[p(7),p(8),p(9)]}));
  const acted=h.perform(fresh,move);eq(h.perform(cold(fresh),cold(move)),acted);
  eq(acted.turn.actions,0);eq(acted.units,s.units);assert(!h.senses(acted,actor,2).personal);
  assert.throws(()=>h.observe(acted,{...event(acted),facts:[cue]}));
  const witness=(x,who=other)=>({...event(x,who,p(8)),sight:true,sound:true});
  const view=(x,who)=>h.view(x,witness(x,who));
  const shown=view(acted);
  eq(shown,{image:'apparent',gesture:'A wave.',voice:'apparent',speech:'Greetings.'});
  const touch=h.discern(acted,{...witness(acted),kind:'contact',physical:true,witnessed:true});
  eq(view(touch).voice,'hollow');eq(view(touch).image,'transparent');eq(view(touch,'guardian'),shown);
  const study=cold(acted);study.turn=Timing.next(study.turn,other);study.revision++;
  const examine=(die)=>h.discern(study,{...witness(study),kind:'examine',fearInSight:false},()=>die);
  eq(view(examine(1)),shown);eq(view(examine(20)).voice,'hollow');eq(examine(1).turn.actions,0);
  const back=h.switchSense(acted,{...event(acted,actor,p(8)),origin:'self'});
  eq(h.senses(back,actor,2),{personal:true});
  const hit={...witness(acted),verifiedHit:true,damage:1};
  assert.throws(()=>h.damage(acted,{...hit,damage:0}));
  const gone=h.damage(acted,hit);eq(gone.effects,[]);eq(gone.units,s.units);
  eq(h.senses(advance(acted,86400),actor,2),{personal:true});
  if(mode==='field'){
    for(const change of [x=>x.imageSites.hill.seenBy=[other],x=>x.imageSites.hill.feet=2640001,
      x=>x.casters[actor].components.items.at(-1).depicts=other,x=>x.casters[actor].components.items.at(-1).copper=499]){
      const bad=cold(s);change(bad);assert.throws(()=>engine.quote(bad,q));
    }
    const far=setup(actor,mode);far.s.places.hall=cold(far.s.places.room);
    Object.assign(far.s.imageSites.hill,{place:'hall',feet:2640000});
    eq(paid(far).effects[0].place,'hall');
  }
  return {actor,mode,rank:7,cast:sha(n),acted:sha(acted),witness:sha(touch),damaged:sha(gone)};
}
console.log(JSON.stringify(['hero','ally'].flatMap(k=>['board','field','room'].map(mode=>test(k,mode)))));

