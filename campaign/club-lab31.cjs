// Isolated arithmetic examples for six unselectable branches. No actor,
// campaign, pack importer, engine hooks, or caller-supplied executable rules.
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {createHash}=require('node:crypto');
const {review}=require('./player-review.cjs'),{calculate}=require('./player-advancement.cjs');
const need=ok=>{if(!ok)throw Error('Ineligible branch example')};
const mod=x=>Math.floor((x-10)/2);
const unique=list=>new Set(list).size===list.length;
const flag=x=>typeof x==='boolean';
const member=(x,choices)=>choices.split(' ').includes(x);
const int=(x,min=0,max=100000)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
function prepare({text,index,pages}){
 const source=['area','spell-data','player-content','characters'].map(k=>
   fs.readFileSync(path.join(__dirname,'../game',k+'.js'),'utf8')).join('\n;');
 const {A,P,C}=vm.runInNewContext(source+'\n;({A:Area,P:PlayerContent,C:Characters})',{TextEncoder});
 // The pinned review checks the selected edition and the full dependency graph.
 review(A,P,C,text,index);
 const trace=A.parse(index),pack=P.read(text);
 need(Array.isArray(pages)&&pages.length===11&&pages.every(p=>typeof p==='string')&&
   createHash('sha256').update(pages.join('\0')).digest('hex')===trace.extractionHash);
 const paths=trace.clubs.filter(c=>!c.enabled).map(c=>({
   level:c.firstLevel,
   grants:trace.rows.filter(row=>row.requires===c.id).map(row=>row.firstLevel)
 }));
 need(JSON.stringify(paths.map(v=>v.grants.length))==='[5,5,7,5,5,4]');
 return function run(input){
   if(typeof input==='string')input=structuredClone(A.parse(input,65536,12));
   A.keys(input,'build branch events');
   const {branch,build,events}=input;
   need(int(branch,1,paths.length)&&Array.isArray(events)&&int(events.length,1,128));
   // Reuse HP and score progression. Never copy another branch's actions.
   const profile=calculate(A,P,pack,{build,cases:[]}).steps.at(-1);
   need(profile.level>=paths[branch-1].level);
   const resolve=event=>calculate(A,P,pack,{build,cases:[{level:profile.level,event}]}).results[0];
   return session(A,profile,branch,paths[branch-1].grants,events,resolve);
 };
}
function local(){
 const read=k=>fs.readFileSync(path.join(__dirname,'../private/player-content',k),'utf8');
 return prepare({text:read('Pugilist-3.5.json'),index:read('pugilist-35-source-trace.json'),
   pages:Array.from({length:11},(_,i)=>read('p'+String(i+1).padStart(2,'0')+'.txt'))});
}
function session(A,profile,branch,grants,events,resolve){
 const {level,scores,proficiency:prof,die,maxMoxie,attacks}=profile;
 const str=mod(scores.str),cha=mod(scores.cha),con=mod(scores.con);
 const dc=8+prof+(branch===5?cha:str);
 const reserve=branch===1?Math.max(1,3+cha):0;
 const s={turn:1,moxie:maxMoxie,reserve,moves:attacks,bonus:true,reaction:true,partnerReaction:true,
   exhaustion:0,active:false,settlement:null,training:null,used:[],marked:[],returned:[]};
 let miss=false,prior=null,lastEffect=null,damaged=null,focus=null,signature=0,form=0,large=false,senses=0,publicEffect=null;
 const use=(group,n)=>need(branch===group&&level>=grants[n-1]);
 const spend=(cost=1)=>{need(s.moxie>=cost);s.moxie-=cost};
 const point=pool=>{
   need(member(pool,'reserve moxie'));
   if(pool==='moxie')spend();
   else {use(1,2);need(s.active&&s.reserve>0);s.reserve--}
 };
 const gain=()=>{s.moxie=Math.min(maxMoxie,s.moxie+1)};
 const consume=k=>{need(s[k]);s[k]=false};
 const action=()=>{need(s.moves===attacks);s.moves=0};
 const once=k=>{need(!s.used.includes(k));s.used.push(k)};
 const save=x=>{need(int(x,-100,1000));return x>=dc};
 const trained=(skill,list)=>list.includes(skill);
 const checkSense=(v,range)=>need(int(v.distance,0,range)&&flag(v.sees)&&flag(v.hears)&&(v.sees||v.hears));
 const audience=(targets,condition)=>{
   need(Array.isArray(targets)&&targets.length<=64&&unique(targets.map(t=>t.id)));
   const failed=[];
   for(const t of targets){
     A.keys(t,'id distance sees save');
     need(A.id(t.id)&&int(t.distance)&&flag(t.sees));
     if(t.distance>30||!t.sees)need(t.save===null);
     else if(!save(t.save))failed.push(t.id);
   }
   publicEffect={failed,condition,until:s.turn+10};
   return {condition,failed:[...failed],dc,turns:10};
 };
 const investigation=['insight','investigation','perception'];
 const skillAbility={insight:'wis',investigation:'int',perception:'wis'};
 function turn(count){
   s.turn+=count;s.moves=attacks;s.bonus=s.reaction=s.partnerReaction=true;
   s.marked=[];s.returned=[];miss=false;
   if(focus&&focus.until<=s.turn)focus=null;
   if(publicEffect&&publicEffect.until<=s.turn)publicEffect=null;
   if(large&&form<=s.turn){s.exhaustion++;large=false}
 }
 function trickSave(t){
   need(Array.isArray(t)&&int(t.length,1,2));
   if(t.length===2){use(5,4);consume('reaction');spend()}
   const results=t.map(save);
   return results.every(Boolean);
 }
 function step(e){
   const fields=(names='')=>A.keys(e,'kind'+(names?' '+names:''));
   switch(e.kind){
     case 'next':
       fields('turns');need(int(e.turns,1,100));turn(e.turns);return {};
     case 'rest':{
       fields('duration');need(member(e.duration,'short long'));
       turn(600);if(s.exhaustion>=6)return {incapacitated:true};
       s.moxie=maxMoxie;
       s.used=s.used.filter(x=>!member(x,'form slow fall blind'));
       if(e.duration==='long'){
         s.used=[];s.reserve=reserve;signature=0;
         s.exhaustion=Math.max(0,s.exhaustion-(level===20?2:1));
       }
       return {};
     }
     case 'retry':
     case 'attack':{
       fields('source target hit damage');need(member(e.source,'unarmed class other')&&A.id(e.target)&&
         flag(e.hit)&&int(e.damage)&&(e.hit||!e.damage));
       if(e.kind==='retry'){
         use(4,2);need(prior?.kind==='attack'&&lastEffect?.repeat===true&&e.source==='unarmed');
       }else {need(s.moves>0);s.moves--}
       if(e.source==='unarmed'&&e.damage>0)damaged=e.target;
       const repeat=branch===4&&form>s.turn&&e.source==='unarmed'&&!e.hit&&!miss;
       if(repeat)miss=true;
       return {repeat};
     }
     case 'training':{
       fields('existing select');
       need(!s.training&&Array.isArray(e.existing)&&e.existing.every(x=>A.id(x))&&unique(e.existing)&&
         Array.isArray(e.select)&&unique(e.select)&&e.select.every(x=>!trained(x,e.existing)));
       if(branch===2){
         use(2,2);need(e.select.length===2&&e.select.every(x=>investigation.includes(x)));
       }else{
         const groups={1:['performance','intimidation','persuasion'],3:['animal-handling','perception','survival'],5:['intimidation']};
         use(branch,1);need(Object.hasOwn(groups,branch));
         const [first,...other]=groups[branch],duplicate=trained(first,e.existing);
         const allowed=duplicate?other:[first];
         need(e.select.length===(allowed.length?1:0)&&e.select.every(x=>allowed.includes(x)));
       }
       s.training=[...e.existing,...e.select];return {added:[...e.select]};
     }
     case 'guard':{
       fields('die pool');consume('bonus');point(e.pool);
       const points=resolve({kind:'brace',moxie:1,roll:e.die}).tempHpOffered;
       return {points,shared:branch===3?points:0};
     }
     case 'quickMove':
       fields('pool choice');need(member(e.choice,'dash shove'));
       consume('bonus');point(e.pool);return {choice:e.choice,partnerDash:branch===3};
     case 'pair':
       fields('pool');need(prior?.kind==='attack'||branch===4&&member(prior?.kind,'retry reroll'));
       consume('bonus');point(e.pool);s.moves=0;return {self:2};
     case 'toggle':
       fields();use(1,2);consume('bonus');s.active=!s.active;return {};
     case 'presence':
       fields('ability timing');use(1,2);
       need(s.active&&s.reserve>0&&e.ability==='cha'&&e.timing==='before');s.reserve--;return {modifier:str};
     case 'audience':
       fields('condition targets');use(1,3);need(s.active&&member(e.condition,'fear charm'));
       action();once('audience');return audience(e.targets,e.condition);
     case 'repeatSave':{
       fields('id trigger total');need(publicEffect?.failed.includes(e.id));
       if(branch===1)need(member(e.trigger,'selfDamage allyDamage'));
       else need(branch===4&&e.trigger==='targetEnd');
       const ended=save(e.total);
       if(ended)publicEffect.failed=publicEffect.failed.filter(id=>id!==e.id);
       return {ended};
     }
     case 'mobility':
       fields('base jump dash');use(1,4);
       need(int(e.base)&&int(e.jump)&&flag(e.dash));if(e.dash)consume('bonus');
       return {speed:e.base+10,jump:e.jump*2,dash:e.dash};
     case 'signature':
       fields('source distance speed inReach hit');use(1,5);
       need(s.active&&signature<=s.turn&&s.moves>0&&member(e.source,'unarmed class')&&
         int(e.speed)&&int(e.distance,0,e.speed)&&e.inReach===true&&flag(e.hit));
       s.moves--;if(e.hit)once('signature');else {need(!s.used.includes('signature'));signature=s.turn+10}
       return {advantage:true,critical:e.hit,stunThrough:e.hit?s.turn+1:null};
     case 'opening':
       fields('targetActed');use(2,1);need(flag(e.targetActed));
       return {initiativeAdvantage:true,attackAdvantage:s.turn===1&&!e.targetActed};
     case 'investigate':
       fields('ability skill');use(2,2);
       need(investigation.includes(e.skill)&&skillAbility[e.skill]===e.ability);spend();return {advantage:true};
     case 'focus':
       fields('target enemy distance visible');use(2,3);
       need(A.id(e.target)&&e.enemy===true&&int(e.distance,0,30)&&e.visible===true);consume('bonus');spend(2);
       focus={id:e.target,until:s.turn+10};return {turns:10};
     case 'focusEffect':
       fields('target type');use(2,3);need(A.id(e.target)&&member(e.type,'weapon other'));
       return {advantage:focus?.id===e.target&&e.type==='weapon',defense:focus?.id===e.target?prof:0};
     case 'settle':
       fields('place');use(2,4);need(A.id(e.place)&&prior?.kind==='rest'&&prior.duration==='long');
       s.settlement=e.place;return {};
     case 'local':{
       fields('place skill proficient combat');use(2,4);
       need(A.id(e.place)&&A.id(e.skill)&&flag(e.proficient)&&flag(e.combat));
       const familiar=s.settlement===e.place;
       return {surpriseBlocked:familiar,initiative:familiar?prof:0,darkvision:familiar?120:0,
         lostBlocked:familiar,travel:familiar&&!e.combat?2:1,extra:familiar&&e.proficient&&investigation.includes(e.skill)?prof:0};
     }
     case 'senses':
       fields();use(2,5);consume('bonus');spend();senses=s.turn+10;return {};
     case 'perception':
       fields('condition');use(2,5);need(member(e.condition,'blind deaf other'));
       return {advantage:senses>s.turn&&e.condition!=='other',range:senses>s.turn?30:0};
     case 'companion':
       fields();use(3,2);return {advanced:level>=grants[6],size:'medium',extraD8:level-3,modifier:prof,magical:level>=grants[3]};
     case 'command':
       fields('order vocal');use(3,2);
       need(e.vocal===true&&member(e.order,'attack dash disengage dodge help'));
       consume('bonus');return {order:e.order};
     case 'autonomy':
       fields('absent incapacitated');use(3,2);need(flag(e.absent)&&flag(e.incapacitated));
       return {autonomous:e.absent||e.incapacitated,needsReactionOrder:false};
     case 'replacement':
       fields('hours dead hostile');use(3,2);need(int(e.hours,8)&&e.dead===true&&e.hostile===false);return {eligible:true};
     case 'share':
       fields('count');use(3,3);need(member(prior?.kind,'attack coordinate')&&int(e.count,1,2));
       consume('bonus');spend();s.moves=0;return {partner:e.count,self:2-e.count};
     case 'coordinate':
       fields('visible');use(3,5);need(prior?.kind==='attack'&&e.visible===true);
       consume('partnerReaction');return {partnerMelee:1};
     case 'protect':
       fields('attack damage inRange');use(3,6);need(e.attack===true&&int(e.damage,1)&&e.inRange===true);
       consume('reaction');return {opportunity:1};
     default:return other(e,fields);
   }
 }
 function other(e,fields){
   switch(e.kind){
     case 'magic':
       fields('language');use(4,1);
       need(member(e.language,'abyssal infernal sylvan')&&!s.training);s.training=[e.language];
       return {cantrips:3,ability:'con',modifier:con,language:e.language};
     case 'form':
       fields('expand room');use(4,2);need(flag(e.expand)&&flag(e.room));
       if(e.expand){use(4,4);need(e.room)}
       consume('bonus');once('form');form=s.turn+10;large=e.expand;
       return {rounds:10,sizeChange:+large,reach:large?10:null,extraD4:+large,strengthAdvantage:large};
     case 'reroll':{
       fields('source rolls replace');use(4,2);
       need(form>s.turn&&member(prior?.kind,'attack retry')&&prior.hit&&prior.source==='unarmed'&&e.source==='unarmed'&&Array.isArray(e.rolls)&&Array.isArray(e.replace)&&
         int(e.rolls.length,1,20)&&e.rolls.length===e.replace.length);
       const rolls=e.rolls.map((v,i)=>{
         const fresh=e.replace[i];need(int(v,1,die)&&(fresh===null||v===1&&int(fresh,1,die)));
         return fresh??v;
       });
       return {rolls};
     }
     case 'flurry':
       fields();use(4,2);need(form>s.turn&&member(prior?.kind,'attack retry reroll'));
       consume('bonus');spend(2);s.moves=0;return {unarmed:3};
     case 'invocationBudget':
       fields('onLevelGain');use(4,3);need(flag(e.onLevelGain));
       return {slots:2,swapLimit:+(e.onLevelGain&&level>6),canGrant:false};
     case 'capstone':{
       fields('inReach total hp targets');use(4,5);
       need(e.inReach===true&&int(e.hp,1));action();once('capstone');spend(6);
       const damage=save(e.total)?50:100,down=damage>=e.hp;
       if(!down)need(e.targets===null);
       return {dc,damage,down,nearby:down?audience(e.targets,'fear'):null};
     }
     case 'provoke':{
       fields('mass targets');use(5,2);need(flag(e.mass));
       if(e.mass){use(5,5);once('mass')}
       need(Array.isArray(e.targets)&&int(e.targets.length,1,e.mass?level:1)&&unique(e.targets.map(t=>t.id)));
       consume('bonus');
       const results=e.targets.map(t=>{
         A.keys(t,'id distance sees hears saves die');need(A.id(t.id));checkSense(t,60);
         if(e.mass)s.marked.push(t.id);
         const saved=trickSave(t.saves);
         need(saved?t.die===null:int(t.die,1,die));
         return {id:t.id,damage:saved?0:Math.max(0,t.die+cha),penaltyAgainstOthers:!saved};
       });
       return {dc,results};
     }
     case 'trick':{
       fields('effect target distance saves');use(5,3);
       need(member(e.effect,'slow fall blind')&&A.id(e.target));once(e.effect);
       if(e.effect==='blind'){need(int(e.distance,0,5));consume('bonus')}
       else need(e.distance===null&&damaged===e.target);
       const failed=!trickSave(e.saves);
       if(failed)gain();
       return {dc,ability:{slow:'dex',fall:'str',blind:'con'}[e.effect],effect:failed?e.effect:null,
         duration:!failed?null:e.effect==='slow'?'minute':e.effect==='blind'?'targetNextEnd':null};
     }
     case 'threat':
       fields('ability skill');use(5,4);need(e.ability==='cha'&&e.skill==='intimidation');
       consume('reaction');spend();return {advantage:true};
     case 'markedHit':
       fields('attacker hit');use(5,5);
       need(e.hit===true&&s.marked.includes(e.attacker)&&!s.returned.includes(e.attacker));
       s.returned.push(e.attacker);gain();return {};
     case 'escape':
       fields('held first second');use(6,1);
       need(e.held===true&&e.first===true&&flag(e.second));consume('reaction');spend();
       return {escaped:e.second};
     case 'intercept':
       fields('hostile movement provokes');use(6,1);
       need(e.hostile===true&&e.movement===true&&e.provokes===true);consume('reaction');spend();
       return {grapple:1,opportunityReplaced:true};
     case 'pin':
       fields('inRange success');use(6,1);need(e.inRange===true&&flag(e.success));
       consume('bonus');spend();return {held:e.success,prone:e.success};
     case 'cover':{
       fields('holdingEnemy attackerHeld missed type redirect');use(6,2);
       need([e.holdingEnemy,e.attackerHeld,e.missed,e.redirect].every(flag)&&member(e.type,'weapon other'));
       const covered=e.holdingEnemy&&!e.attackerHeld;
       if(e.redirect){need(covered&&e.missed&&e.type==='weapon');consume('reaction');spend()}
       return {halfCover:covered,newRoll:e.redirect};
     }
     case 'carry':
       fields('relativeSize held');use(6,3);
       need(int(e.relativeSize,-5,5)&&flag(e.held));
       return {grappleSizeBonus:1,fullSpeed:e.held&&e.relativeSize<=0};
     case 'grip':
       fields('held source natural');use(6,4);
       need(flag(e.held)&&member(e.source,'unarmed class other')&&int(e.natural,1,20));
       return {advantage:e.held,expandedCritical:e.held&&e.source!=='other'&&e.natural>=19};
     default:throw Error('Unsupported branch event');
   }
 }
 const history=[];
 for(const event of events){
   need(s.exhaustion<6);
   if(event.kind!=='trick'||event.effect==='blind')damaged=null;
   const effect=step(event);
   history.push({effect,state:structuredClone(s)});
   prior=event;lastEffect=effect;
 }
 return {scope:'desktop example',playable:false,branch,level,history};
}
module.exports={local,prepare};
if(require.main===module){
 try{
   const input=fs.readFileSync(0,'utf8');
   console.log(JSON.stringify(local()(input)));
 }catch{console.error('Unsupported example or unverified source.');process.exitCode=1}
}
