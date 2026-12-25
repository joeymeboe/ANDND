'use strict';
// Disposable original content and independent outcome sheet. No live
// campaign, publisher, enrollment or signature participates in this tool.
const {Area:A}=require('../campaign/game-runtime.cjs');
const capabilities={
  spell:['spell-v1','ranged-attack-v1'],map:['palette-v1','reciprocal-map-v1'],
  class:['class-v1','progression-v1'],background:['background-v1','background-v1']
};
const kinds=Object.keys(capabilities);
function build(seed=1,{stage=4,revision=1}={}){
  if(!Number.isSafeInteger(seed)&&!(typeof seed==='string'&&seed.length>0&&seed.length<=64))throw Error('Seed required');
  if(!Number.isInteger(stage)||stage<1||stage>4)throw Error('Invalid stage');
  const tag=A.hash(A.canonical(['pilot',seed])).slice(0,10),namespace='test-'+tag;
  const ids=Object.fromEntries(kinds.map(k=>[k,namespace+':'+k+'-'+tag]));
  const entries={
    spell:['Ember Spiral',{template:'ranged-attack',level:1,range:60,
      hit:{type:'fire',count:2,sides:6},classes:['wizard']}],
    map:['Harbor Mosaic',{palette:['#'+tag.slice(0,6),'#edbc67'],entry:[0,0],exit:[2,1],
      anchor:'pier',cells:[[0,0],[1,0],[2,0],[2,1]]}],
    class:['Dawn Tender',{hitDie:8,saves:['con','wis'],skills:['Insight','Medicine','Perception','Survival'],
      choose:2,feature:{name:'New Dawn',template:'self-heal',die:8,rest:'short'},
      levels:[{level:1,hp:8,uses:1},{level:2,hp:13,uses:2}]}],
    background:['Reef Courier',{skills:['Arcana','Stealth']}]
  };
  const campaign='pilot',publisher='fixture',source='Harbor Almanac';
  const bundle={campaign,roots:[],manifests:{},objects:{}};
  const policy={campaign,approved:{},revoked:[],pins:{},allowed:[],
    client:['catalog-v1',...kinds.map(k=>capabilities[k][0])],
    host:['resolver-v1',...kinds.map(k=>capabilities[k][1])]};
  for(const [i,kind] of kinds.slice(0,stage).entries()){
    const [name,data]=entries[kind],id=ids[kind];
    const text=A.canonical({id,kind,name,page:i+1,levels:[1,2],data});
    const sha256=A.hash(text),bytes=A.size(text);
    const [client,host]=capabilities[kind];
    const dependencies=i===3?bundle.roots.slice(1).sort():i?[bundle.roots[0]]:[];
    const manifest=A.canonical({format:1,publisher,namespace,id:kind,source,revision,dependencies,
      campaigns:[campaign],client:['catalog-v1',client].sort(),host:['resolver-v1',host].sort(),
      limits:{bytes,objects:1},files:[{id,kind,bytes,sha256}]});
    const digest=A.hash(manifest);
    bundle.objects[sha256]=text;bundle.manifests[digest]=manifest;bundle.roots.push(digest);
    policy.approved[digest]=publisher;policy.allowed.push(id);
  }
  const expected={
    spell:{caster:'wizard',level:1,slot:1,range:60,target:'enemy',rolls:[3,4],damage:7,type:'fire'},
    map:{anchor:'pier',entry:[0,0],route:[[1,0],[2,0],[2,1]],exit:[2,1],feet:15,
      charges:{enter:1,return:1},unseen:'no geometry'},
    class:{seats:['hero','ally'],baseHp:[8,13],uses:[1,2],roll:4,healed:[5,6],rest:'short'},
    background:{skills:['Arcana','Stealth']},
    refused:['missing grant','extra slot','unreachable landing','level three','unknown handler','unapproved option'],
    recovery:'Select the pinned set and reader, or hold without changing the journal.'
  };
  return {bundle,policy,ids,expected};
}
function make(seed=1,options){
  const fixture=build(seed,options);
  const {indexDigest,digest:set}=require('../campaign/content-packs/compat.cjs').resolve(fixture.bundle,fixture.policy);
  return {...fixture,ticket:{campaign:fixture.bundle.campaign,set,indexDigest}};
}
module.exports={build,make};
