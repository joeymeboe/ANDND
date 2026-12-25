// A hound shares its owner's initiative. Its only persistent balances live
// on the class sheet. Project temporary square tokens for spatial queries
// without turning the hound into another player, target seat or save member.
const Hound44=(()=>{
  'use strict';
  const P=Pugilist44;
  const seats=['hero','ally'];
  const live=u=>!!u?.hp&&!u.dead&&!u.incapacitated;
  const pos=u=>({q:u.q,r:u.r});
  const same=(u,v)=>u.q===v.q&&u.r===v.r;
  const check=(ok,message='Invalid hound state.')=>{if(!ok)throw Error(message)};
  function token(u){
    if(!u?.hound||!P.houndMode(u))return null;
    const stats=P.houndStats(u.profile.level);
    return {...u.hound,id:'hound-'+u.id,owner:u.id,name:u.name+'’s hound',cls:'hound',
      hp:u.pugilist.hound.hp,tempHp:u.pugilist.hound.tempHp,maxHp:stats.maxHp,
      profile:{id:'hound-'+u.id,ac:stats.ac,size:stats.size,features:[],prepared:[],resistances:[]}};
  }
  const tokens=b=>seats.map(k=>token(b.units[k])).filter(Boolean);
  function create(api){
    const {M,enemy,roll,log,hurt,attack}=api;
    const hound=(b,u)=>b.units[u.id]===u?token(u):null;
    const find=(b,id)=>tokens(b).find(t=>t.id===id);
    // Keep geometry, difficult terrain, LOS, diagonal restrictions and
    // path costs in the same square adapter as the two player characters.
    function overlay(b){
      if(!b.units.hero?.hound&&!b.units.ally?.hound)return b;
      const units={...b.units};
      for(const pet of tokens(b))units[pet.id]=pet;
      return {...b,units};
    }
    const map={...M};
    for(const key of ['route','paths','occupied','stepCost','sight','ai'])
      if(M[key])map[key]=(b,...args)=>M[key](overlay(b),...args);
    const visible=(b,a,t)=>map.sight(b,a,t).visible;
    const adjacent=(b,a,t)=>M.distance(a,t)===5&&visible(b,a,t);
    const canMove=(b,a)=>P.houndMode(a)==='command'&&a.hound&&b.units[a.id]===a&&
      a.id===b.active&&!b.result&&!b.pending;
    const near=(b,t)=>tokens(b).some(pet=>adjacent(b,pet,t));
    function start(b){
      for(const key of seats){
        const a=b.units[key];
        if(!a?.pugilist?.hound)continue;
        check(!Object.hasOwn(a,'hound'));
        a.hound=null;
        if(!P.houndMode(a)||M.tileName!=='square'||!M.neighbors)continue;
        const at=M.neighbors(a).find(p=>adjacent(b,a,p)&&!map.occupied(b,p)&&
          Number.isFinite(map.stepCost(b,key,p,a)));
        if(!at)continue;
        a.hound={...pos(at),move:0,prone:false,disengaged:false,dodge:false,acted:false,
          reaction:!a.surprised,help:null};
      }
    }
    function begin(b,u){
      if(!hound(b,u))return;
      const protect=!live(u)&&!u.surprised;
      Object.assign(u.hound,{move:u.surprised?0:P.houndStats(u.profile.level).speed,
        disengaged:false,reaction:true,dodge:protect,acted:protect,help:null});
    }
    function validate(b,a){
      check(!Object.hasOwn(b,'hounds')&&!Object.hasOwn(a,'houndHelp'));
      if(!a.pugilist?.hound){check(!Object.hasOwn(a,'hound'));return}
      const s=a.hound;
      if(s===null)return; // No approved landing or the companion fell.
      const fields=['q','r','move','prone','disengaged','dodge','reaction','acted','help'];
      check(s&&M.tileName==='square'&&Object.keys(s).length===fields.length&&fields.every(k=>Object.hasOwn(s,k)));
      const pet=hound(b,a);
      check(pet&&M.walkable(s)&&Number.isInteger(s.move)&&s.move>=0&&s.move<=80&&s.move%5===0);
      for(const key of ['prone','disengaged','dodge','reaction','acted'])check(typeof s[key]==='boolean');
      check(Number(s.dodge)+Number(s.disengaged)+Number(s.help!==null)+Number(s.move>40)<=Number(s.acted));
      if(s.help!==null)check(typeof s.help==='string'&&Object.hasOwn(b.units,s.help)&&enemy(b.units[s.help]));
      const overlap=map.occupied(b,s,pet.id);
      if(overlap)check(!enemy(overlap)&&overlap.id===b.active&&b.continuation?.stage==='walk'&&b.continuation.path?.length);
    }
    function actions(b,a,add){
      if(!canMove(b,a))return;
      const s=a.hound;
      if(s.move)add('hound-move','Move hound','move','',{price:'Hound movement'});
      if(s.prone&&s.move>=20)add('hound-stand','Stand hound','instant','',{price:'20 ft'});
    }
    function threats(b,pet,dest){
      if(pet.disengaged)return [];
      return Object.values(b.units).filter(t=>enemy(t)&&live(t)&&t.reaction&&!t.disruptedBy&&
        adjacent(b,t,pet)&&M.distance(t,dest)>5);
    }
    function preview(b,a,x,p){
      const no=reason=>({...p,reason});
      if(!canMove(b,a)||!x.cell||!M.walkable(x.cell))return no('Choose an open square for your hound.');
      const pet=hound(b,a);
      if(!pet||!pet.move)return no('No hound movement remaining.');
      const view=overlay(b);
      // The adapter charges extra for crawling. This command stands
      // before following the route, so plan it on the upright token.
      view.units[pet.id].prone=false;
      const route=M.route(view,pet.id,x.cell);
      if(!route?.path.length)return no('No clear path for your hound.');
      // Standing uses half speed once. Never silently commit a damaging drop.
      const cost=route.cost+(pet.prone?20:0);
      if(cost>pet.move)return no('Your hound needs '+cost+' ft and has '+pet.move+' ft.');
      let from=pet,risk=false;
      for(const at of route.path){
        if(!M.neighbors(from).some(pos=>same(pos,at))||M.distance(from,at)>5)
          return no('Your hound needs a safe landing.');
        if(threats(b,from,at).length)risk=true;
        from={...pet,...at};
      }
      return {...p,path:route.path,cost,risk,text:'Move hound '+cost+' ft'+
        (pet.prone?' · Includes standing':'')+(risk?' · May provoke a reaction.':'')};
    }
    // The encounter's roll tape only accepts real actor IDs. Hound dice
    // use their owner and distinct labels, never an invented initiative.
    function bite(b,a,t){
      const pet=hound(b,a);
      check(pet&&live(t)&&b.units[t.id]===t&&enemy(t)&&adjacent(b,pet,t));
      const friends=Object.values(overlay(b).units).filter(u=>!enemy(u)&&u.id!==pet.id);
      const stats=P.houndBite(a,friends.map(u=>({ally:true,incapacitated:!live(u),distance:M.distance(u,t)})));
      const adv=stats.advantage||t.ensnared||t.prone||t.guided||t.outlined||advantage(b,pet,t);
      const dis=pet.prone||t.dodge||t.blurred;
      let d=roll(b,a,'hound-attack');
      if(!!adv!==!!dis)d=(adv?Math.max:Math.min)(d,roll(b,a,'hound-attack'));
      consume(b,pet,t);
      delete t.guided;
      const ac=api.ac(t)+map.sight(b,pet,t).cover;
      const hit=d===20||d!==1&&d+stats.attack>=ac;
      log(b,pet.name+' · Bite '+(d+stats.attack)+' vs '+ac+(hit?' · Hit':' · Miss'));
      if(!hit)return;
      let damage=stats.damage;
      for(let i=0;i<stats.dice*(d===20?2:1);i++)damage+=roll(b,a,'hound-bite',stats.die);
      if(t.profile.immuneNonmagical||t.profile.immunities?.includes(stats.damageType))damage=0;
      else if(t.profile.resistNonmagical)damage=Math.floor(damage/2);
      else damage=api.resisted(t,damage,stats.damageType);
      hurt(b,t,damage,d===20,pet);
      if(t.hp&&!t.prone&&!t.profile.immuneProne){
        const str=t.profile.saves?.str??t.profile.strSave;
        check(Number.isInteger(str));
        const result=api.testRoll(b,t,'hound-knockdown',str,false,false).total+api.blessing(b,t);
        if(result<stats.dc)t.prone=true;
        log(b,t.name+' · STR '+result+' vs '+stats.dc+(t.prone?' · Prone':''));
      }
    }
    // Pugilist44 validates commands and pays the bonus action and any
    // Moxie before delegating. One-Two may delegate both strikes here.
    const secondStrike=new WeakMap();
    function commandHound(b,a,op,t,source='command'){
      const pet=hound(b,a);
      check(pet&&canMove(b,a)&&!a.bonus);
      check(source==='command'||source==='one-two'&&op==='attack'||source==='stick'&&op==='dash');
      if(op==='attack'||op==='help')check(live(t)&&enemy(t)&&b.units[t.id]===t&&adjacent(b,pet,t));
      else check(!t&&['dash','disengage','dodge'].includes(op));
      // Both strikes resolve in one transition. Never persist a spare
      // attack token that could be reused on a later turn or after restore.
      if(a.hound.acted){
        check(source==='one-two'&&secondStrike.get(a)===b.sequence);
        secondStrike.delete(a);
      }else if(source==='one-two')secondStrike.set(a,b.sequence);
      a.hound.acted=true;
      if(op==='attack'){bite(b,a,t);return}
      if(op==='help')a.hound.help=t.id;
      else if(op==='dash')a.hound.move+=P.houndStats(a.profile.level).speed;
      else if(op==='disengage')a.hound.disengaged=true;
      else if(op==='dodge')a.hound.dodge=true;
    }
    const helping=(a,t,pet)=>live(a)&&!enemy(a)&&enemy(t)&&pet.help===t.id&&pet.id!==a.id;
    const advantage=(b,a,t)=>tokens(b).some(pet=>helping(a,t,pet));
    function consume(b,a,t){
      for(const pet of tokens(b))if(helping(a,t,pet))b.units[pet.owner].hound.help=null;
    }
    function incoming(b,w,t){
      if(t?.cls!=='hound')return false;
      const a=b.units[t.owner],pet=hound(b,a);
      check(pet&&pet.id===t.id&&live(w)&&enemy(w)&&adjacent(b,w,pet));
      const hit=attack(b,w,pet,null,null);
      if(!hit.success)return true;
      const slam=w.cls==='armor';
      const damage=api.dice(b,w,slam?'slam':'bite',(slam?1:2)*(hit.crit?2:1),6)+(slam?2:3);
      P.houndHurt(a,damage);
      log(b,pet.name+' · '+damage+' damage');
      if(!a.pugilist.hound.hp){a.hound=null;log(b,pet.name+' fell.')}
      else if(!slam&&!pet.prone){
        const result=roll(b,a,'hound-save')+P.houndStats(a.profile.level).saves.str;
        if(result<13)a.hound.prone=true;
      }
      return true;
    }
    function opportunity(b,w,dest){
      if(!enemy(w)||w.disengaged)return;
      for(const pet of tokens(b)){
        if(!w.hp)break;
        if(!pet.reaction||!adjacent(b,pet,w)||M.distance(pet,dest)<=5)continue;
        const a=b.units[pet.owner];
        a.hound.reaction=false;
        bite(b,a,w);
      }
    }
    function perform(b,a,x,p){
      if(x.action==='hound-stand'){
        check(canMove(b,a)&&a.hound.prone&&a.hound.move>=20);
        a.hound.move-=20;a.hound.prone=false;
        return true;
      }
      if(x.action!=='hound-move')return false;
      const plan=preview(b,a,x,p);
      check(!plan.reason);
      const s=a.hound,available=s.move;
      if(s.prone){s.move-=20;s.prone=false}
      let last=pos(s);
      for(const at of plan.path){
        const pet=hound(b,a);
        for(const w of threats(b,pet,at)){
          w.reaction=false;incoming(b,w,pet);
          if(!a.hound||s.prone)break;
        }
        if(!a.hound||s.prone)break;
        const cost=map.stepCost(b,pet.id,at,s);
        check(Number.isFinite(cost)&&cost<=s.move);
        s.move-=cost;Object.assign(s,at);
        if(!map.occupied(b,at,pet.id))last=pos(at);
      }
      if(a.hound)Object.assign(s,last);
      log(b,a.name+' · Hound movement · '+(available-s.move)+' ft spent.');
      return true;
    }
    return Object.freeze({map,start,begin,hound,find,actions,preview,perform,commandHound,
      advantage,consume,opportunity,incoming,validate,near});
  }
  return Object.freeze({tokens,create});
})();
