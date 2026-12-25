'use strict';
// Authoring only. Keep the ordinary room event owner responsible for turns.
module.exports=change=>{
  const room='campaign/mystic10/powers-room.cjs',battle='campaign/dm-house-battle43.cjs';
  change(room,'function plans(api,s,foe){',`// A new positive-HP turn can refresh the same pool. Never overwrite
// another source or add two shields together without a replacement choice.
function turn(C,E,s,k,rows){
  const a=s.sheets[k];
  if(a.cls!=='mystic'||a.subclass!=='immortal'||a.level!==3||a.dead||!a.hp||
     s.members[k].status!=='alive'||s.fight.board)return;
  const spell='psionic-resilience',hp=C.profile(a).mods.int;
  const prior=s.buffs?.find(x=>x.target===k&&x.hp>0);
  if(hp<=0||prior&&(prior.spell!==spell||prior.hp>=hp))return;
  if(prior)prior.hp=hp;
  else (s.buffs??=[]).push({spell,caster:k,target:k,hp});
  E.effect(rows,'personal.'+spell,k,[k],'Psionic Resilience · '+hp+' temporary HP.',{actor:k,hp});
}
function plans(api,s,foe){`);
  change(room,'module.exports={options,advance};','module.exports={options,advance,turn};');
  change(battle,'      if(!a.hp){\n        if(e.pass<3){',`      if(a.hp&&a.cls==='mystic')psionics?.turn(C,E,s,k,rows);
      if(!a.hp){
        if(e.pass<3){`);
  // Do not reveal a hidden resistance by offering a different menu.
  change(room,'    const reserve=rules.recovery', '    const reserve=!params.attune&&rules.recovery');
  change(room,'      add(mode??id,i,cost,text,p.timing,rows=>{',`      const allowed=a.subclass==='wu-jen'&&a.level===3&&cost>0&&cost<Math.min(a.resources.psi,sheet.limit);
      for(const attune of allowed?[false,true]:[false]){
        const shown=text+(attune?' · +1 psi if resisted to bypass resistance':'');
        add(mode??id,i,cost,shown,p.timing,rows=>{`);
  change(room,'        let amount=0;', '        let amount=0,extra=0;');
  change(room,'          if(foe.resist.includes(damageType))amount=Math.floor(amount/2);',`          if(foe.resist.includes(damageType)){
            if(attune&&amount>0&&!foe.immune.includes(damageType)){
              rules.spend(C,E,s,rows,1,false);
              extra=1;
            }else amount=Math.floor(amount/2);
          }`);
  change(room,`        E.effect(rows,'mystic.attack',k,f.party,name+' · '+target+' loses '+amount+' HP.',
          {actor:k,target:i,mode:mode??id,cost,type:damageType,rolls,amount,...(ability?{saved}:{})});`,
    `        E.effect(rows,'mystic.attack',k,f.party,name+' · '+target+' loses '+amount+' HP.'+
          (extra?' Elemental Attunement · 1 extra psi.':''),
          {actor:k,target:i,mode:mode??id,cost:cost+extra,type:damageType,rolls,amount,...(ability?{saved}:{})});`);
  change(room,'      },type?{element:type}:{});','        },attune?{attune:true}:type?{element:type}:{});\n      }');
};
