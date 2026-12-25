'use strict';
// A blank document loads only public game scripts, with no browser storage.
const assert=require('node:assert/strict');
const {chromium}=require('playwright'),path=require('node:path'),fs=require('node:fs');
const root=path.resolve(__dirname,'..');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
    args:['--disable-background-networking']});
  try{
    const page=await browser.newPage({offline:true,isMobile:true,hasTouch:true,viewport:{width:360,height:780}});
    const errors=[];
    page.on('pageerror',()=>errors.push('script'));
    page.on('request',()=>errors.push('request'));
    for(const file of ['area','spell-data','dm-rules','player-content','characters','party'])
      await page.addScriptTag({path:path.join(root,'game',file+'.js')});
    const pack=fs.readFileSync(path.join(root,'examples/lantern-player.json'),'utf8');
    const observed=await page.evaluate(raw=>{
      const custom=PlayerContent.select(PlayerContent.read(raw),'wizard',{background:'courier',class:'keeper'});
      const hero=Characters.create({...Characters.defaults(),custom,skills:['History','Investigation']});
      const before=JSON.stringify(hero);
      const a=DMRules.fromCharacter(Characters,hero);
      const q={kind:'skill',skill:'Stealth',ability:'dex',dc:14};
      const plan=DMRules.preview(a,q);
      const saved=JSON.parse(JSON.stringify({a,q}));
      const result=DMRules.resolve(saved.a,saved.q,[9]);
      const s={actors:{hero},seed:1};
      const roll=Party.skillRoll(s,'hero','Insight',12);
      return [DMRules.version,plan.dice,result.total,result.success,a.pack.id,a.pack.revision,
        Characters.skill(hero,'Stealth'),JSON.stringify(hero)===before,roll.die,roll.bonus,roll.total];
    },pack);
    assert.deepEqual(observed,['5e-2014.1',1,14,true,'lantern',1,5,true,5,5,10]);
    assert.deepEqual(errors,[]);
    console.log('PASS offline Chromium classic script, Characters, PlayerContent, Party Insight, pack training, detached preview, DC equality, no requests or sheet changes');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
