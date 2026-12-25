// A local action that moves a different party member must not
// become an exploration link, expose a private fixture or move both actors.
'use strict';
const fs=require('node:fs'),path=require('node:path'),{isDeepStrictEqual:eq}=require('node:util');
const G=require('../campaign/room-geometry43.cjs'),W=require('../campaign/room-house43.cjs');
const {check}=G;
function verified(name,pin){
  const file=path.resolve(__dirname,'../private/campaigns',name),m=fs.lstatSync(file);
  check(fs.realpathSync(file)===file&&m.isFile()&&m.nlink===1&&!(m.mode&0o077)&&m.uid===process.getuid());
  check(G.hash(fs.readFileSync(file))===pin);
  return file;
}
function run(){
  check(process.cwd()===path.resolve(__dirname,'..'));
  verified('production-source/house/checks43.cjs','a6997721d57a57bb4f87f9b7ee6f9291b05ae6c96a25ecd436c6cf09236e5372');
  const script=verified('production-maps/house43/transfers4.cjs','811520a352f3ac3c018815921e55cef667198e3fe52898d7e091362a6ede4851');
  const survey=require('../campaign/room-fittings43.cjs').load(),DM=require('../campaign/dm-house43.cjs');
  const counts={views:0,frames:0,unavailable:0,confirmed:0,personal:0,reopened:0};
  const revision=DM.open().revision;
  let before,station,api,host;
  const protectedIds=[survey.revision,survey.full,...survey.walls.map(v=>v.id),...Object.values(survey.lift).map(v=>v.source)];
  require(script).run((b,phase,choice)=>{
    const dm=b.d,s=b.s(),o=dm.observe(s);
    check(dm.revision===revision&&!o.combat&&!o.concluded);
    api??=W.bind(dm,G.full);host??=W.open(dm);
    const {actor,play,head}=o,auth={actor,play,head,revision:s.play.revision};
    const packet=api.present(s,auth),links=packet.chart?.floors.flatMap(f=>f.links.filter(l=>!l.passive))??[];
    check(links.every(l=>o.exits.some(e=>e.id===l.id&&o.known.includes(e.token))));
    check(eq(packet.trail.exits,o.exits.map(e=>o.trail.exits[e.token])));
    if(phase==='pending'||phase==='passenger')check(!links.length);
    for(const width of [320,390]){
      const res=host.present(s,{...auth,width});
      check(eq(res.chart,packet)&&res.actor===actor&&res.head===head);
      check(!res.frame||res.frame.portals.every(p=>links.some(l=>l.id===p.choice)));
      const raw=JSON.stringify([res.chart,res.frame]);
      check(!protectedIds.some(k=>raw.includes(k)));
      check(!/"(?:walls|lift|heat|landing|permissions|endpoints|fixtures|destination|reverse|token)":/.test(raw));
      counts.frames++;
    }
    if(phase==='before'){
      check(!api.passage(s,auth,{id:choice.id,revision:auth.revision}));
      before=o;counts.unavailable++;
    }
    if(phase==='pending')check(o.pending&&eq(o.cells,before.cells)&&eq(o.position,before.position));
    if(phase==='committed'&&choice.mode==='move'){
      check(actor===before.actor&&o.place===before.place&&eq(o.position,before.position));
      check(eq(o.cells,before.cells)&&eq(o.known,before.known)&&eq(o.visited,before.visited));
      station=choice.target;counts.confirmed++;
    }
    if(phase==='passenger'){
      check(actor!==before.actor&&o.place===station&&eq(o.position,survey.lift[station].at));
      check(!packet.chart||packet.chart.floors.reduce((n,f)=>n+f.cells.length,0)===o.cells.length);
      if(!o.cells.some(c=>eq(c,o.position)))check(!packet.chart);
      counts.personal++;
    }
    if(phase==='pending'||phase==='passenger'){
      const fresh=DM.open(),copy=fresh.restore(b.snapshot().state,head);
      check(eq(fresh.observe(copy),o)&&eq(W.bind(fresh,G.full).present(copy,auth),packet));
      counts.reopened++;
    }
    counts.views++;
  });
  check(counts.confirmed===3&&counts.personal===3&&counts.unavailable===9&&counts.reopened===12);
  console.log('PASS personal views after local transfers',revision,counts);
}
try{run()}catch(e){
  const lines=e.stack?.split('\n').map(l=>l.match(/(?:house-map-transfers43|transfers4)\.cjs:(\d+)/)?.[1]).filter(Boolean);
  console.error('HOLD local transfer map',lines);process.exitCode=1;
}
