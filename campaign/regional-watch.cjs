// Compose an optional public timed journey. Both source fixtures are original.
'use strict';
const {Area:A}=require('./game-runtime.cjs'),fs=require('node:fs'),path=require('node:path');
const base=A.read(fs.readFileSync(path.join(__dirname,'../evidence/production/06/Post-Road.andnd'),'utf8'));
const fixture=A.copy(base);
delete fixture.digest;
fixture.title='Watch on the Post Road';
fixture.campaign='post-road-watch';
fixture.encounter={map:{...require('./lockhouse-map.json'),rest:true},at:'south.start',
  label:'Inspect the lockhouse',victoryFact:'stable'};
fixture.heroes={classes:['wizard','fighter'],packs:[]};
fixture.facts.push({id:'stable',knows:[],text:'The gate is secure.'});
const data=A.pack(fixture);
module.exports=A.read(data);
if(require.main===module)process.stdout.write(data+'\n');
