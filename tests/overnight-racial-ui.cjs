'use strict';
// Actual creator, with a disposable screen host and a negotiated option toggle.
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path');
const read=name=>fs.readFileSync(path.join(__dirname,'../game',name),'utf8');
const modules='spell-data dm-rules player-content characters creator-origins tarocchi-deck44 pugilist44 mastermind44 expanded-classes44 advancement44 creator-classes creator-gear carry-weight racial-feat10 mystic10 creator-rules creator-martial43 creator-caster43 creator-spells43 creator-growth43 house-choices43 area optional-rules creator-ui';
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-gpu','--disable-background-networking']});
 try{
   const page=await browser.newPage({offline:true,viewport:{width:320,height:568},isMobile:true,hasTouch:true});
   await page.setContent('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+read('campaign.css')+read('creator.css')+'</style><main></main>');
   await page.addScriptTag({content:'const DMConnect={ruleEffects:true,linked:()=>false};\n'+modules.split(' ').map(s=>read(s+'.js')).join('\n;')});
   await page.evaluate(()=>{
     const main=document.querySelector('main');
     let back,enabled=false;
     const ui=CampaignCreator({show(screen,html,fn){back=fn;main.innerHTML=html},page:(title,body)=>body,
       esc:v=>String(v),savedBuild:()=>null,button:()=>'',editOptionalRules(old,save){
         enabled=!enabled;save({v:1,values:enabled?{racialFeat:true}:{}});
       }});
     const el=id=>document.getElementById('session-'+id);
     const select=(id,value)=>{
       const n=el(id);if(!n)throw Error('Missing '+id);
       n.value=value;n.dispatchEvent(new Event('change'));
     };
     const choice='pick-origin-wood-magic-0',subrace='pick-origin-subrace-0';
     const verify=(ok,msg)=>{if(!ok)throw Error(msg)};
     const wood=()=>{select('origin','Elf');select(subrace,'Wood')};
     ui.open(()=>{});ui.act('wizard');wood();
     verify(!el(choice),'Unexpected disabled choice');
     ui.act('optional-rules');
     verify(el(choice)?.value===''&&main.textContent.includes('Pass without Trace'),'Missing skip or limit');
     select(choice,'produce-flame');
     ui.act('switch-ally');verify(!el(choice),'Wrong lineage');
     wood();select(choice,'druidcraft');
     ui.act('switch-hero');verify(el(choice).value==='produce-flame','Hero lost choice');
     ui.act('preview');
     verify(ui.submission()?.ally.picks['origin-wood-magic'][0]==='druidcraft','No party confirmation');
     back();select(subrace,'High');verify(!el(choice),'Stale choice');
     ui.act('switch-ally');verify(el(choice).value==='druidcraft','Peer pick lost');
     ui.act('switch-hero');select(subrace,'Wood');verify(el(choice).value==='','Stale pick restored');
     ui.act('optional-rules');ui.act('preview');
     const d=ui.submission();
     verify(d&&!d.picks['origin-wood-magic']&&!d.ally.picks['origin-wood-magic'],'Disabled award');
   });
   console.log('320 px creator passed both seats, skip, review, Back, invalidation and disabled replay.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
