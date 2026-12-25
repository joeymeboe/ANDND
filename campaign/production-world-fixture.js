// Original public fixture. This is a desktop authoring example, with no live saves.
'use strict';
function lanternStory(){
  const traveler=(id,name,charisma)=>({id,name,charisma,sheet:{
    id,level:1,scores:{str:10,dex:10,con:10,int:10,wis:10,cha:charisma},skills:[],saves:[]
  }});
  const region=(id,name)=>({id,name,entry:id+'.landing',revision:1,approved:true});
  const link=(id,from,to,label,pair,when=[])=>({id,from,to,label,pair,when,cost:1,exit:from+'.landing',entry:to+'.landing'});
  const act=(id,label,at,when,effects,extra={})=>({id,label,...at?{at}:{},when,effects,cost:0,...extra});
  const state=(id,x)=>['quest',id,x],flag=(id,x=true)=>['flag',id,x],actor=['actor','hero'];
  const underway=state('watch','active'),seal=['has','beacon.lens'],took=flag('permission');
  const proof=['promised','mira','word'],mira={person:'mira'},agree={...mira,confirm:true};
  const clear=[state('watch','completed'),flag('lit')];
  const light=[['settle','mira','word','kept'],clear[0],clear[1],['money',3],['see','saved','party']];
  const spend=[['spend','beacon.lens'],flag('loaned')];
  const obligation=[underway,proof,actor],free=flag('loaned',false);
  const claim=(id,topic,text,release='public',extra={})=>({id,topic,text,release,...extra});
  const notice=(id,delay,rank,effects,extra={})=>({id,delay,rank,count:1,every:0,when:[],effects,...extra});
  const result=(id,rank,when,text,extra={})=>({id,rank,type:'terminal',review:'fixture-'+id,when,text,audience:'party',...extra});
  return {
    version:1,id:'lantern',revision:1,entry:'pier',social:true,
    actors:[traveler('hero','Tess',16),traveler('ally','Noel',8)],
    roles:[{id:'porter',motive:'Keep the ferry running',bias:0,traits:['Collects brass buttons','Likes riddles','Hums work songs']},
      {id:'keeper',motive:'Guide boats home',bias:-1,traits:['Counts passing sails','Knows the tides']}],
    regions:[region('pier','Salt Pier'),region('works','Glass Works'),region('beacon','North Light')],
    people:[
      {id:'mira',at:'pier',name:'Mira',role:'keeper',trait:'Knows the tides',knows:['lens','sealed']},
      {id:'ison',at:'pier',name:'Ison',role:'porter',knows:[]},
      {id:'orl',at:'pier',name:'Orl',role:'porter',knows:[],travels:true},
      {id:'vale',at:'beacon',name:'Vale',role:'keeper',reserved:true,knows:['entry']}
    ],
    claims:[
      claim('lens','lantern','The missing lantern lens was last seen at the north light.'),
      claim('sealed','future','NEVER_RELEASE_MARKER','restricted'),
      claim('word','lantern','I will help Mira relight the lantern.','private'),
      claim('plan','lantern','I will bring back the old lens.','private'),
      claim('update','lantern','I will seek a loan instead.','private',{corrects:'plan'}),
      claim('entry','glass','Our workshop can lend spare glass.'),
      claim('signal','warning','Fog is moving toward the glass works.'),
      claim('saved','news','The lantern is shining again.'),
      claim('dry','warning','The ridge path is open.')
    ],
    links:[
      link('out','pier','works','Walk to the glass works','back'),
      link('back','works','pier','Return to the pier','out'),
      link('up','works','beacon','Climb to the north light','down',[flag('access')]),
      link('down','beacon','works','Descend to the glass works','up'),
      link('shortcut','beacon','pier','Slide down the ridge',null,[flag('ridge')])
    ],
    flags:['access','permission','rolled','lit','loaned','paid','rang','tripped','resumed','raised','warned','ridge',
      'quiet','late','check-in','sent','hired','saved-ferry','farewell','greeted','rested'],
    items:[{id:'beacon.lens',at:'beacon',name:'Lamp lens'},{id:'works.lens',at:'works',name:'Lamp lens'}],
    quests:[{id:'watch',revision:1,title:'The lost light',goal:'Recover the lens or secure a glass loan.',giver:'mira'},
      {id:'ferry',revision:1,title:'A boat before dark',goal:'Bring the original lens to the pilot.',giver:null}],
    actions:[
      act('ask','Ask Mira about the lantern','pier',[actor,state('watch','unknown')],[state('watch','offered')],mira),
      act('promise','Promise to help Mira','pier',[actor,state('watch','offered')],
        [underway,['promise','mira','word'],flag('access')],agree),
      act('decline','Leave the lantern to Mira','pier',[actor,state('watch','offered')],[state('watch','declined')],agree),
      act('followup','Discuss the missing lens','pier',obligation,[['tell','mira','plan']],mira),
      act('correct','Correct the plan','pier',[...obligation,['knows','mira','plan']],[['tell','mira','update']],mira),
      act('greet','Greet Ison','pier',[flag('greeted',false)],[flag('greeted')],{person:'ison',confirm:true}),
      act('swap','Let Noel lead',null,[actor],[['switch','ally']]),
      act('lead','Let Tess lead',null,[['actor','ally']],[['switch','hero']]),
      act('part','Have Noel stay behind','pier',[actor,['member','ally']],[['member','ally',false]]),
      act('join','Regroup with Noel','pier',[actor],[['member','ally',true]]),
      act('discover','Read the pilot’s request','works',[actor,state('ferry','unknown'),free],
        [state('ferry','active'),flag('access')],{confirm:true}),
      act('salvage','Recover the north lens','beacon',[actor],[['take','beacon.lens']],{confirm:true}),
      act('decoy','Take the workshop lens','works',[actor],[['take','works.lens']]),
      act('negotiate','Request a glass loan','beacon',[...obligation,flag('rolled',false)],
        [flag('rolled'),took],{person:'vale',confirm:true,check:{
          request:{kind:'skill',ability:'cha',skill:'Persuasion',dc:12},failure:[flag('rolled')]}}),
      act('install','Install the original lens','pier',[...obligation,seal],[...spend,...light],agree),
      act('borrow','Light the lantern with borrowed glass','pier',[...obligation,took],light,agree),
      act('abandon','Tell Mira the promise is broken','pier',obligation,[['settle','mira','word','broken'],state('watch','failed')],agree),
      act('pilot','Give the pilot the north lens','pier',[actor,state('ferry','active'),seal],
        [...spend,state('ferry','completed'),flag('saved-ferry'),['money',2]],{confirm:true}),
      act('lose','Explain the missing lens to the pilot','pier',[actor,state('ferry','active'),flag('loaned')],
        [state('ferry','failed')],{confirm:true}),
      act('reward','Pay for a ferry crossing','pier',[actor,flag('paid',false)],[['money',-1],flag('paid')],{confirm:true}),
      act('ring','Ring the signal bell','pier',[actor,...clear],[flag('rang')],{confirm:true}),
      act('sail','Sail with the pilot','pier',[actor,flag('saved-ferry')],[flag('farewell')],{confirm:true}),
      act('retire','Retire from the watch','pier',[actor,state('watch','failed')],[flag('farewell')],{confirm:true}),
      act('stumble','Cross the flooded paving','works',[actor,flag('tripped',false)],[flag('tripped')],{confirm:true,cost:1}),
      act('recover','Take shelter and dry off','works',[actor,flag('tripped')],[flag('resumed')],{answer:'soaked',cost:1}),
      act('alert','Warn Mira about the fog','pier',[actor,flag('raised',false)],
        [flag('raised'),['see','signal','mira'],['schedule','dispatch'],['schedule','patrol'],
          ['schedule','shelter'],['schedule','tide'],['schedule','deadline']],mira),
      act('intervene','Secure the shutters','pier',[flag('raised'),['before',3]],[flag('quiet')]),
      act('answer','Acknowledge the watch bell',null,[],[flag('check-in')],{answer:'bell'}),
      act('asknews','Ask about the weather','beacon',[['knows','vale','signal']],[['see','signal','self']],{person:'vale'}),
      act('relay','Tell Noel about the fog',null,[actor],[['report','signal','hero','ally']]),
      act('wait','Wait one watch',null,[],[],{cost:1}),
      act('season','Wait a hundred watches',null,[],[flag('rested')],{cost:100,confirm:true}),
      act('miss','Leave on the last tide','pier',[flag('late')],[flag('farewell')],{confirm:true})
    ],
    factions:[{id:'guard',motive:'Bring the warning to the tower',members:['mira'],supply:2},
      {id:'porters',motive:'Clear the high path',members:['vale'],supply:2}],
    events:[
      notice('dispatch',2,1,[['report','signal','mira','vale'],flag('sent')],{faction:'guard',agent:'mira',cost:1}),
      notice('patrol',2,2,[flag('ridge'),['see','dry','vale']],{
        faction:'porters',agent:'vale',cost:1,when:[['knows','vale','signal']]}),
      notice('shelter',3,3,[flag('warned'),['pause','bell']],{cancelOn:'quiet'}),
      notice('tide',4,4,[flag('hired')],{faction:'porters',agent:'vale',cost:1,every:3,count:32}),
      notice('deadline',7,5,[flag('late')],{cancelOn:'quiet'})
    ],
    outcomes:[
      result('soaked',1,[flag('tripped'),flag('resumed',false)],'Your boots are soaked. Take shelter.',{type:'setback',recover:'recover',audience:'self'}),
      result('both',2,[flag('rang'),flag('saved-ferry')],'Both the lantern and the ferry guide travelers home.'),
      result('dawn',3,[flag('rang')],'The beam guides the last ship safely home.'),
      result('aboard',4,[flag('farewell'),flag('saved-ferry')],'You sail with the pilot.'),
      result('late',5,[flag('farewell'),flag('late')],'The last tide carries you away.'),
      result('ashore',6,[flag('farewell'),state('watch','failed')],'You leave the watch behind.')
    ]
  };
}
if(typeof module!=='undefined'&&module.exports)module.exports={sample:lanternStory};
