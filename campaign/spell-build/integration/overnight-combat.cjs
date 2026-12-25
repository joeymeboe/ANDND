'use strict';
// Join only an explicitly pinned, measured two-seat room. Preserve the
// original reader's quote, review, payment, projection and journal.
const {isDeepStrictEqual:equal}=require('node:util');
const {createHash}=require('node:crypto');
const {Characters:C}=require('../../game-runtime.cjs');
const Battle=require('../../dm-house-battle43.cjs');
const House=require('../../dm-house-events43.cjs');
const Support=require('../../spell-support.cjs');
const Timing=require('../../../game/spell-timing.js');
const Hold=require('./overnight-combat-hold.cjs');
const {admit}=require('../admission.cjs');
const {sceneCapabilities}=require('./world-scene.cjs');
const {count}=require('../../spell-engine/cantrips.cjs');
const {distance}=require('../../spell-world/geometry.cjs');
const {adapt}=require('../../spell-world/scene.cjs');
const check=ok=>{if(!ok)throw Error('Combat choice unavailable.')};
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const ranged=['fire-bolt','guiding-bolt','ray-of-frost','eldritch-blast','scorching-ray','chill-touch'];
const saves=Object.freeze({'acid-splash':'dex','sacred-flame':'dex','toll-the-dead':'wis',
  'poison-spray':'con','word-of-radiance':'con',blight:'con','vicious-mockery':'wis',frostbite:'con'});
const direct=Object.freeze([...ranged.slice(1),'inflict-wounds','primal-savagery','magic-missile',
  'thorn-whip','shocking-grasp',...Object.keys(saves)]);
const ids=Object.freeze([...direct,...Hold.ids]);
function witnessed(s,k,g){
  const id=s.encounter.foeIds[0],u=s.units[id],view=g.observers[k],target=view?.names?.[id];
  if(!view?.ids.includes(id)||typeof target!=='string'||!target.trim()||
     u.kind==='object'||u.hidden||u.dead||u.hp<=0||u.place!==g.id)return null;
  return {id,target,feet:distance(s.units[k].position,u.position)};
}
function policies(library,opponent){
  return direct.map(id=>({id,offers(s,actor,rank,g){
    const foe=witnessed(s,actor,g);
    if(!foe||ranged.includes(id)&&foe.feet<=5)return [];
    const u=s.units[foe.id];
    if(saves[id]&&!Number.isSafeInteger(u.saves?.[saves[id]]))return [];
    if(id==='shocking-grasp'&&typeof u.metalArmor!=='boolean')return [];
    const n=id==='magic-missile'?rank+2:id==='scorching-ray'?rank+1:
      id==='eldritch-blast'?count(s.casters[actor].characterLevel):1;
    const [shape,unit,feet]=library.lookup(id).range;
    check(shape==='point'&&(['touch','self'].includes(unit)||unit==='feet'&&Number.isSafeInteger(feet)));
    const range=unit==='feet'?feet:5;
    const spec={kind:'creature',range,sight:true,min:n,max:n,repeat:n>1};
    const proof=['ray-of-frost','guiding-bolt','chill-touch'].includes(id)?{nextCasterTurn:s.turnNo+3}:{};
    if(id==='vicious-mockery'){
      if(g.revision!==s.revision||typeof g.hearing?.[actor]?.[foe.id]!=='boolean')return [];
      proof.hears=g.hearing[actor][foe.id];
    }
    if(id==='frostbite'&&typeof opponent.weapon!=='boolean')return [];
    if(['shocking-grasp','vicious-mockery','frostbite'].includes(id)){
      const f=s.roomHost.fight;
      proof.nextTargetTurn=s.turnNo+(f.order.indexOf('enemies')-f.index+3)%3;
    }
    if(id==='thorn-whip')proof.pull=0;
    return [{targets:Array(n).fill(foe.id),target:foe.target,proof,
      ...(n>1?{variant:'All '+n+' on this target'}:{}),
      ...(id==='thorn-whip'?{variant:'No pull'}:{}),
      measurement:{needs:['sight','ordered-targets'],spec}}];
  }}));
}

function create(options,current,turnNumber){
  const {geometryFor,library,opponent}=options;
  const extra=admit(library,geometryFor,[...policies(library,opponent),...Hold.policies(library,witnessed)]);
  function room(s){
    const f=s.roomHost.fight,k=s.turn.active;
    current(s,options);
    const g=geometryFor(s,k);
    check(s.turnNo===turnNumber(f)&&s.places?.[f.place]?.authorized===true&&
      g?.mode==='room'&&g.id===f.place&&g.stamp===s.sceneStamp&&
      (g.actor===undefined||g.actor===k)&&g.observers?.[k]?.ids.includes(k)&&
      (g.revision===undefined||g.revision===s.revision));
    return g;
  }
  function plans(s,base){
    if(s.roomHost.fight.hp.some(hp=>!hp))return [];
    const actor=s.turn.active,g=room(s),foe=witnessed(s,actor,g);
    // Withhold a close ranged attack until the room supplies the adjacent
    // threat's sight and the attack disadvantage together.
    const kept=base.filter(p=>p.id!=='fire-bolt'||foe&&foe.feet>5&&p.target===foe.target&&
      equal(p.targets,[foe.id])&&sceneCapabilities(s,g,{actor,id:p.id,stamp:g.stamp,
        revision:s.revision,targets:p.targets,needs:['sight'],spec:{kind:'creature',range:120,sight:true}}).ready);
    return kept.concat(extra.plans(s));
  }
  // Limit the ordinary menu to authenticated Battle choices. The numeric
  // foe index and the private stat-block name never supply a public label.
  function ordinary(s){
    const h=s.roomHost,f=h.fight,actor=h.actor;
    if(f.used||!f.hp[0])return [];
    const g=room(s),foe=witnessed(s,actor,g),rows=[];
    Battle.options(h,opponent,(op,cmd)=>{
      if(op!=='battle')return;
      let label,target;
      if(cmd.action==='dodge'&&cmd.key===actor){
        label='Dodge · Self · Action';target=actor;
      }else if(cmd.action==='strike'&&cmd.key===0&&foe){
        const u=C.profile(h.sheets[actor]),w=u.primary;
        // Battle does not consume spell attack riders or add Bless. Avoid
        // replacing those rolls with an unmodified ordinary attack.
        if(w.kind!=='melee'||w.ammo||w.reach!==5||foe.feet!==5||!House.canSee(h,actor)||
           u.features.includes('extra-attack')||Support.benefits(s,actor,'attack').length||
           s.effects.some(e=>e.spell==='guiding-bolt'||Hold.ids.includes(e.spell))||
           [opponent.immune,opponent.resist].some(types=>types.includes(w.damageType)))return;
        const scene=adapt(s,g,actor);
        if(!scene.known(actor,foe.id))return;
        const line=scene.ray(s.units[actor].position,s.units[foe.id].position,foe.id);
        if(!line?.clear||!line.visible||line.cover!==0)return;
        // Leave the final blow, including any on-defeat feature, to House.
        if(2*w.dice*w.die+w.damage>=f.hp[0])return;
        target=foe.id;label='Attack · '+foe.target+' · Action';
      }else return;
      const combat={actor,target,revision:s.revision,stamp:s.sceneStamp,turn:s.turnNo,cmd,label};
      rows.push({combat,key:'combat-'+digest(combat)});
    });
    return rows;
  }
  function actions(s){
    if(s.review){
      const c=s.review.boundary?.combat;
      if(!c)return [];
      const {review,...clean}=s;
      const back={key:'combat-cancel',verb:'cancel',label:'Cancel'};
      return ordinary(clean).some(r=>equal(r.combat,c))?
        [{key:'combat-confirm',verb:'confirm',label:'Confirm · '+c.label},back]:[back];
    }
    return ordinary(s).map(({key,combat})=>({key,verb:'ability',label:combat.label}));
  }
  function act(s,key){
    const n=structuredClone(s),c=n.review?.boundary?.combat;
    if(!c){
      check(!n.review);
      const row=ordinary(n).find(r=>r.key===key);
      check(row);
      n.review={boundary:{combat:row.combat}};
      return n;
    }
    delete n.review;
    if(key==='combat-cancel')return n;
    check(key==='combat-confirm'&&ordinary(n).some(r=>equal(r.combat,c)));
    const h=n.roomHost,f=h.fight,rows=[],hp=f.hp[0],dice=h.dice;
    check(!Battle.advance(h,f,opponent,c.cmd,rows)&&f.used&&h.actor===c.actor&&
      f.hp[0]>0&&f.hp[0]<=hp&&!f.reaction&&equal(h.sheets,s.roomHost.sheets));
    if(c.cmd.action==='strike'){
      check(rows.length===1&&rows[0].cause==='attack'&&rows[0].data.target===0&&
        rows[0].data.amount===hp-f.hp[0]&&h.dice>dice);
      n.units[c.target].hp=n.encounter.units[c.target].hp=f.hp[0];
      n.houseResult=rows[0].line==='The attack misses.'?'The attack misses.':'Attack dealt '+(hp-f.hp[0])+' damage.';
      rows[0].line=n.houseResult;
      House.saveLines(h,rows);
    }else{
      check(f.effects[c.actor].dodge&&!rows.length&&h.dice===dice);
      n.houseResult='Dodging until the next turn.';
    }
    n.turn=Timing.use(n.turn,c.actor,'action',0);
    n.encounter.actions=n.turn.actions;
    n.encounter.revision=++n.revision;
    current(n,options);
    return n;
  }
  function join(config){
    const {state,options:o,frame,rules}=config;
    check(state.context==='room'&&frame.mode==='room'&&state.roomHost?.fight&&
      !state.places&&state.turnNo===undefined&&!config.house&&o.library===library&&
      o.geometryFor===geometryFor&&o.houseProjection&&/^[a-f0-9]{64}$/.test(rules));
    const f=state.roomHost.fight;
    const initial={...state,places:{[f.place]:{authorized:true}},turnNo:turnNumber(f)};
    // Refuse unsupported rooms before establishing a journal origin.
    room(require('../../spell-world/encounter.cjs').attach(initial,frame));
    const pin=digest(['house-combat/1',rules,options.foes,opponent,ids]);
    const projection=require('./overnight-combat-terminal.cjs').observe(config.store,o.houseProjection);
    return {...config,state:initial,rules:pin,options:{...o,
      handlers:[...o.handlers,...extra.handlers],plans:s=>plans(s,o.plans(s)),
      transitions(s){
        if(s.review?.boundary?.combat)return actions(s);
        if(!s.roomHost.fight.hp[0])return [];
        return o.transitions(s).concat(actions(s));
      },
      transition:(s,key)=>key.startsWith('combat-')?act(s,key):o.transition(s,key),
      houseProjection:{...projection,view(s,v){
        if(!s.review?.boundary?.combat)return projection.view(s,v);
        const {review,...base}=s;
        return {...projection.view(base,v),text:'Review the action and its cost.'};
      }}
    }};
  }
  return {join,handlers:extra.handlers,plans,actions,act};
}
module.exports={create,ids};
