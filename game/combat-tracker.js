// A view of initiative only. The turn, the person making a decision and
// the unit selected for inspection can all be different.
const CombatTracker=(()=>{
 'use strict';
 function node(parent,tag,cls,text){
   const el=document.createElement(tag);
   el.className=cls;
   if(text!=null)el.textContent=text;
   parent.append(el);
   return el;
 }
 // The fallback portrait makes no claim about a creature's anatomy.
 function foeIcon(unit){
   const helm=`
    <path fill="#302e36" d="M0 48V34L7 25 9 11 20 3 34 5 42 15 44 32 48 38V48Z"/>
    <path fill="#736c6a" d="M7 26 10 11 20 3 31 4 36 9 42 15 38 25 17 33Z"/>
    <path fill="#aea195" d="M10 11 20 3 31 4 21 6 14 14 12 23 7 26Z"/>
    <path fill="#504f56" d="M31 4 42 15 38 24 17 32 21 16Z"/>
    <path fill="#8b817a" d="M33 6 22 17 18 31 17 28 20 15Z"/>
    <path fill="#161821" d="M7 25 17 30 42 16 40 29 18 39 8 33Z"/>
    <path fill="#d4403a" d="M10 27 17 31 38 20 33 26 18 34Z"/>
    <path fill="#ffac75" d="M19 31 34 23 30 27 19 32Z"/>
    <path fill="#615b5b" d="M10 30 18 35 40 25 36 39 17 46Z"/>
    <path fill="#46454b" d="M18 35 39 26 32 37 17 46Z"/>
    <path fill="#b0a59b" d="M10 30 18 34 40 25 19 36 17 44 16 36Z"/>
    <path fill="#746c68" d="M0 36 7 30 11 42 0 46ZM27 48 38 35 48 32V48Z"/>
    <path fill="#a59b8e" d="M0 36 7 30 1 39H0ZM27 48 38 35 48 32V35L39 37Z"/>`;
   const hood=`
    <path fill="#281d2b" d="M0 48V42L7 34 9 16 17 6 27 2 39 13 42 33 48 40V48Z"/>
    <path fill="#ae5255" d="M3 40 8 16 17 5 27 2 17 16 12 30Z"/>
    <path fill="#763044" d="M27 2 39 13 44 37 26 16 12 30 17 14Z"/>
    <path fill="#d06a62" d="M27 2 19 14 12 30 16 14ZM27 2 39 13 44 37 36 15Z"/>
    <path fill="#13111c" d="M12 30 25 14 37 28 26 40Z"/>
    <path fill="#ff956c" d="M15 24 23 27 19 28ZM26 27 34 23 30 28Z"/>
    <path fill="#4f2537" d="M0 45 12 31 26 40 38 29 48 43V48H0Z"/>
    <path fill="#963b48" d="M0 45 12 31 28 40 16 38 6 48H0ZM25 48 38 29 48 43 37 38Z"/>`;
   return '<svg viewBox="0 0 48 48" aria-hidden="true">'+(unit.id==='guardian'?helm:hood)+'</svg>';
 }
 function illustrate(faces){
   if(faces.length&&typeof ObjectSession!=='undefined')ObjectSession.illustrate?.(faces);
 }
 // Read only a committed campaign selection. Never reuse a previous
 // party's choice when a legacy or incomplete view lacks preferences.
 function showEnemyHp(p){
   if(p?.v!==1||!Number.isSafeInteger(p.revision)||p.revision<0||
     !p.values||!Object.hasOwn(p.values,'showEnemyHp'))return false;
   try{return OptionalRules.normalize({v:p.v,values:p.values}).values.showEnemyHp===true}
   catch{return false}
 }
 function mount(host,{v,select,play,photos,models}){
   const {active,order,units,round,reaction}=v.combat;
   const numbers=showEnemyHp(v.rulePreferences);
   const byId=new Map(units.map(u=>[u.id,u]));
   const cards=new Map(),faces=[];
   const root=document.createElement('div');
   root.className='ct-tracker';
   const top=node(root,'div','ct-top');
   const place=node(top,'h1','ct-place',v.place);
   place.title=v.place;
   node(top,'span','ct-round','Round '+round);
   const rule=node(root,'div','ct-rule');
   const decision=reaction?'Reaction':v.actor!==active||v.pending?'Decision':null;
   if(decision){
     const name=byId.get(v.actor)?.name??v.name;
     node(rule,'span','ct-decision',decision+' · '+name).setAttribute('role','status');
   }
   const row=node(root,'div','ct-order'+(order.length>3?' ct-many':''));
   row.setAttribute('role','group');
   row.setAttribute('aria-label','Initiative order');
   const looks=typeof HeroAppearance!=='undefined'?HeroAppearance:null;
   models??=looks?.models(play,v);
   let closed=false;
   for(const id of order){
     const u=byId.get(id);
     if(!u||cards.has(id))throw Error('Invalid initiative order');
     if(cards.size&&order.length<=3)node(row,'span','ct-next').setAttribute('aria-hidden','true');
     const enemy=u.side==='enemy',turn=id===active;
     const card=node(row,'button','ct-card'+(enemy?' ct-enemy':''));
     cards.set(id,card);
     card.type='button';
     card.dataset.unit=id;
     card.setAttribute('aria-pressed','false');
     if(turn)card.setAttribute('aria-current','true');
     const face=node(card,'span','ct-face');
     face.setAttribute('aria-hidden','true');
     if(u.anonymous){face.textContent='?';card.disabled=true}
     else if(enemy){
       face.innerHTML=foeIcon(u);
       if(u.number)node(face,'span','ct-number',u.number);
       if(v.combat.positioned&&!u.point&&!u.offMap)card.disabled=true;
     }
     else{
       face.textContent=Array.from(u.name)[0]||'?';
       const model=models?.[id===v.actor?0:1]||looks?.resolve(u.role);
       if(!photos?.showFace?.(face,play,id,u.name)&&model)faces.push({face,model});
     }
     const text=node(card,'span','ct-text');
     node(text,'span','ct-name',id==='guardian'&&u.name==='Animated armor'?'Armor':u.name);
     const known=!u.anonymous&&Number.isFinite(u.hp)&&u.hp>=0;
     const eligible=!enemy||(!v.combat.positioned||u.point)&&
       Number.isSafeInteger(u.hp)&&Number.isSafeInteger(u.max);
     let health;
     if(u.offMap){
       health='Off map'+(known&&!enemy?' · '+u.hp+' HP':'');
       node(text,'span','ct-status',health);
     }else if(known&&eligible&&Number.isFinite(u.max)&&u.max>0){
       const meter=node(text,'span','ct-hp');
       meter.setAttribute('aria-hidden','true');
       const ratio=Math.min(1,u.hp/u.max),fill=node(meter,'span','ct-fill');
       fill.style.width=ratio*100+'%';
       if(enemy){
         // A single fraction drives length and hue. Half-full is amber.
         fill.style.setProperty('--ct-hue',String(ratio*(56+76*ratio)));
         if(ratio>0)fill.style.minWidth='1px';
         if(numbers){
           card.classList.add('ct-numeric');
           node(text,'span','ct-amount',u.hp+'/'+u.max).setAttribute('aria-hidden','true');
           health=u.hp+' of '+u.max+' HP';
         }else health=ratio===1?'Full health':ratio===0?'No health':
           ratio>.5?'Above half health':'Half health or less';
       }else health=u.hp+' of '+u.max+' HP';
     }else{
       health=known&&!enemy?u.hp+' HP':'';
       if(health)node(text,'span','ct-status',health);
     }
     const label=[u.name,enemy?'Enemy':'Party',health,turn?'Current turn':'',
       decision&&id===v.actor?decision:''].filter(Boolean).join(' · ');
     card.setAttribute('aria-label',label);card.title=label;
     card.onclick=()=>{if(!closed&&root.isConnected)select(id)};
   }
   host.replaceChildren(root);
   illustrate(faces);
   function reveal(id){
     const card=cards.get(id);
     if(!card||row.scrollWidth<=row.clientWidth)return;
     const a=card.getBoundingClientRect(),b=row.getBoundingClientRect();
     if(a.left<b.left)row.scrollLeft+=a.left-b.left;
     else if(a.right>b.right)row.scrollLeft+=a.right-b.right;
   }
   reveal(active);
   function highlight(id){
     for(const [unit,card] of cards)card.setAttribute('aria-pressed',String(unit===id));
     if(!reaction)reveal(id);
   }
   function dispose(){
     closed=true;
     for(const card of cards.values())card.onclick=null;
     cards.clear();root.remove();
   }
   return {highlight,dispose};
 }
 return Object.freeze({mount,foeIcon,illustrate});
})();
