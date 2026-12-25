'use strict';
// Reader 9. Pinned projection of the existing 2014 source, constrained to
// 2014 cleric preparation through character level three. Only Guiding Bolt
// has casting parameters. The source-only exception stays ineligible.
const {createHash}=require('node:crypto');
const domains=Object.freeze(["knowledge","life","light","nature","tempest","trickery","war"]);
const facts=[
  ["aid",2,"phb",false,true],
  ["animal-friendship",1,"phb",false,false],
  ["augury",2,"phb",true,true],
  ["bane",1,"phb",false,true],
  ["barkskin",2,"phb",false,false],
  ["bless",1,"phb",false,true],
  ["blindness-deafness",2,"phb",false,true],
  ["borrowed-knowledge",2,"scc",false,true],
  ["burning-hands",1,"phb",false,false],
  ["calm-emotions",2,"phb",false,true],
  ["charm-person",1,"phb",false,false],
  ["command",1,"phb",false,true],
  ["continual-flame",2,"phb",false,true],
  ["control-flames",0,"xge",false,false],
  ["create-bonfire",0,"xge",false,false],
  ["create-or-destroy-water",1,"phb",false,true],
  ["cure-wounds",1,"phb",false,true],
  ["detect-evil-and-good",1,"phb",false,true],
  ["detect-magic",1,"phb",true,true],
  ["detect-poison-and-disease",1,"phb",true,true],
  ["disguise-self",1,"phb",false,false],
  ["divine-favor",1,"phb",false,false],
  ["druidcraft",0,"phb",false,false],
  ["enhance-ability",2,"phb",false,true],
  ["faerie-fire",1,"phb",false,false],
  ["find-traps",2,"phb",false,true],
  ["flaming-sphere",2,"phb",false,false],
  ["fog-cloud",1,"phb",false,false],
  ["frostbite",0,"xge",false,false],
  ["gentle-repose",2,"phb",true,true],
  ["guidance",0,"phb",false,true],
  {"id":"guiding-bolt","name":"Guiding Bolt","level":1,"source":"phb","page":248,"school":"evocation","classes":["cleric"],"optionalClasses":[],"reprints":["rmr"],"aliases":[],"tags":["attack","higher-slot","multiple-printings"],"components":["V","S"],"casting":[[1,"action"]],"range":["point","feet",120],"duration":[["timed","round",1]],"attack":["R"],"damageTypes":["radiant"]},
  ["gust",0,"xge",false,false],
  ["gust-of-wind",2,"phb",false,false],
  ["healing-word",1,"phb",false,true],
  ["hold-person",2,"phb",false,true],
  ["identify",1,"phb",true,false],
  ["infestation",0,"xge",false,false],
  ["inflict-wounds",1,"phb",false,true],
  ["lesser-restoration",2,"phb",false,true],
  ["light",0,"phb",false,true],
  ["locate-object",2,"phb",false,true],
  ["magic-stone",0,"xge",false,false],
  ["magic-weapon",2,"phb",false,false],
  ["mending",0,"phb",false,true],
  ["mirror-image",2,"phb",false,false],
  ["mold-earth",0,"xge",false,false],
  ["pass-without-trace",2,"phb",false,false],
  ["poison-spray",0,"phb",false,false],
  ["prayer-of-healing",2,"phb",false,true],
  ["primal-savagery",0,"xge",false,false],
  ["produce-flame",0,"phb",false,false],
  ["protection-from-evil-and-good",1,"phb",false,true],
  ["protection-from-poison",2,"phb",false,true],
  ["purify-food-and-drink",1,"phb",true,true],
  ["resistance",0,"phb",false,true],
  ["sacred-flame",0,"phb",false,true],
  ["sanctuary",1,"phb",false,true],
  ["scorching-ray",2,"phb",false,false],
  ["shape-water",0,"xge",false,false],
  ["shatter",2,"phb",false,false],
  ["shield-of-faith",1,"phb",false,true],
  ["shillelagh",0,"phb",false,false],
  ["silence",2,"phb",true,true],
  ["spare-the-dying",0,"phb",false,true],
  ["speak-with-animals",1,"phb",true,false],
  ["spike-growth",2,"phb",false,false],
  ["spiritual-weapon",2,"phb",false,true],
  ["suggestion",2,"phb",false,false],
  ["thaumaturgy",0,"phb",false,true],
  ["thorn-whip",0,"phb",false,false],
  ["thunderclap",0,"xge",false,false],
  ["thunderwave",1,"phb",false,false],
  ["warding-bond",2,"phb",false,true],
  ["zone-of-truth",2,"phb",false,true]
];
const hash='0585532f6a05d7d3a5fb1216dd9ee9ecbd3649caa13d91e4e1a3a8cdeab8eab4',edition='6d41e6897a3c92b87ca28814f474dbaa4b77927757e1885e8fa2b22e1dc73a8f';
const pin='4b8f663fc678b2ebd109d66882295ce80737bb00cb9fa893556dff8eed978319';
if(createHash('sha256').update(JSON.stringify(facts)).digest('hex')!==pin)throw Error('Changed spell subset.');
function freeze(x){
  if(x&&typeof x==='object'){
    for(const v of Object.values(x))freeze(v);
    Object.freeze(x);
  }
  return x;
}
const entries=freeze(facts.map(item=>{
  if(!Array.isArray(item))return item;
  const [id,level,source,ritual,cleric]=item;
  return {id,level,source,classes:cleric?['cleric']:[],optionalClasses:[],reprints:[],tags:ritual?['ritual']:[]};
}));
const index=new Map(entries.map(row=>[row.id,row]));
const lookup=id=>index.get(id);
module.exports=Object.freeze({edition,hash,pin,entries,lookup,domains});
