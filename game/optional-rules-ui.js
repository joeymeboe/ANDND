// Only readers advertising effects can activate reviewed options.
function OptionalRulesUI(ui){
 'use strict';
 const {show,page,esc}=ui;
 let draft=null,original=null,save=null,cancel=null,editable=false,active=false;
 let pace=1,originalPace=1,showPace=false;
 // The existing reader stores fastRun as a boolean. The exact playback
 // rate is a display preference on this device, never a movement bonus.
 const paceItem=item=>showPace&&item.key==='fastRun';
 const dirty=()=>pace!==originalPace||!OptionalRules.equal(draft,original);
 const button=(id,label,style='ar-line',extra='')=>
   '<button type="button" id="session-rules-'+id+'" data-area="session-rules-'+id+'" class="'+style+'" '+extra+'><span>'+esc(label)+'</span></button>';
 const element=id=>document.getElementById('session-rules-'+id);
 const current=item=>Object.hasOwn(draft.values,item.key)?draft.values[item.key]:item.default;
 function changed(){
   for(const item of OptionalRules.catalog){
     const input=element('value-'+item.key);
     if(paceItem(item)){
       if(input)input.value=String(pace);
     }else if(item.choices){
       if(input)input.value=current(item);
     }else if(input){
       input.setAttribute('aria-pressed',String(current(item)));
       input.querySelector('span').textContent=current(item)?'Selected':'Not selected';
     }
   }
   const apply=element('apply'),reset=element('reset');
   if(apply)apply.disabled=!editable||!dirty();
   if(reset)reset.disabled=!editable||OptionalRules.equal(draft,OptionalRules.defaults());
 }
 function put(item,value){
   const values={...draft.values,[item.key]:value};
   draft=OptionalRules.normalize({v:1,values});
   changed();
 }
 function open({value,onApply,onBack,readOnly=false,reason='',example=false,effects=false,rate=2,allowed=null}){
   original=OptionalRules.normalize(value);
   draft=OptionalRules.normalize(value);
   showPace=effects;
   originalPace=pace=showPace&&original.values.fastRun?(rate===3?3:2):1;
   save=onApply;cancel=onBack;editable=!readOnly;active=true;
   const rows=OptionalRules.catalog.filter(i=>!allowed||allowed.includes(i.key)).map(item=>{
     const desc='<p id="rules-desc-'+esc(item.key)+'">'+esc(effects&&item.activeDescription||item.description)+'</p>';
     let control;
     if(paceItem(item)){
       control='<label for="session-rules-value-fastRun">Exploration speed</label>'+
         '<p id="rules-desc-fastRun">Walk between tapped squares and doors faster on this device. Character speed, combat and game time stay the same. Reduced motion skips walking.</p>'+
         '<select id="session-rules-value-fastRun" aria-describedby="rules-desc-fastRun"'+(editable?'':' disabled')+'>'+
         '<option value="1">1× · Normal</option><option value="2">2× · Fast</option><option value="3">3× · Fastest</option></select>';
     }else if(item.choices){
       control='<label for="session-rules-value-'+esc(item.key)+'">'+esc(item.label)+'</label>'+
         desc+'<select id="session-rules-value-'+esc(item.key)+'" aria-describedby="rules-desc-'+esc(item.key)+'"'+
         (editable?'':' disabled')+'>'+item.choices.map(choice=>
           '<option value="'+esc(choice.value)+'">'+esc(choice.label)+'</option>').join('')+'</select>';
     }else{
       control='<div class="or-title">'+esc(item.label)+'</div>'+desc+
         button('value-'+item.key,'Not selected','or-toggle',
           'aria-label="'+esc(item.label)+'" aria-describedby="rules-desc-'+esc(item.key)+'" aria-pressed="false"'+(editable?'':' disabled'));
     }
     return '<section class="or-card">'+control+'</section>';
   }).join('');
   const notice=example?'The values shown below are examples. The saved preferences are unavailable.':
     effects?'Options marked Planned are saved for later. Other settings apply to this campaign.':
     'Selected preferences will be saved for later. They do not affect gameplay yet.';
   show('sessionRules',page('Optional rules','<div class="or-shell">'+
     '<p class="or-intro">'+esc(notice)+'</p>'+(reason?'<p class="or-reason" role="status">'+esc(reason)+'</p>':'')+
     '<div class="or-cards">'+rows+'</div><div class="or-actions">'+
     button('reset','Reset preferences')+button('apply','Apply','ar-main')+'</div></div>'),()=>{
       active=false;cancel?.();
     });
   for(const item of OptionalRules.catalog)if(item.choices||paceItem(item)){
     const input=element('value-'+item.key);
     if(!input)continue;
     input.onchange=()=>{
       if(!active||!editable)return;
       if(paceItem(item)){
         if(!['1','2','3'].includes(input.value))return;
         pace=Number(input.value);put(item,pace>1);
       }else put(item,input.value);
     };
   }
   changed();
 }
 function act(id){
   if(!active||!id.startsWith('rules-'))return false;
   const key=id.slice(6);
   if(key==='apply'){
     if(editable&&dirty()){active=false;save(OptionalRules.normalize(draft),pace)}
     return true;
   }
   if(key==='reset'){
     if(editable){draft=OptionalRules.defaults();pace=1;changed()}
     return true;
   }
   if(key.startsWith('value-')){
     const item=OptionalRules.catalog.find(x=>x.key===key.slice(6));
     if(editable&&item&&!item.choices)put(item,!current(item));
     return true;
   }
   return true;
 }
 return {open,act};
}
