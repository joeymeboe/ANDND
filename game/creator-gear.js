// 2014 PHB ch. 3/5, Basic Rules (2014) Classes and Equipment.
// https://www.dndbeyond.com/sources/dnd/basic-rules-2014/equipment
// Edition 2 uses only selections as input. Prices are integer copper pieces.
// Weights in the catalog are per sale unit, including bundles and full packs.
const CreatorGear=(()=>{
  'use strict';
  const check=(ok,msg)=>{if(!ok)throw Error(msg)};
  const entries=Object.entries,has=(o,k)=>Object.hasOwn(o,k);
  // Tarocchi p. 2 allows starting gold. Pugilist v3.5 p. 2 specifies a kit
  // only, so never substitute another class's wealth roll.
  const wealth={barbarian:2,bard:5,cleric:5,druid:2,fighter:5,monk:5,paladin:5,
    ranger:5,rogue:4,sorcerer:3,warlock:4,wizard:4,tarocchi:5,pugilist:0};
  const catalog=Object.create(null);
  const bundles={arrows:20,bolts:20,bullets:20,needles:50};
  const light=new Set(['club','dagger','handaxe','light-hammer','sickle','scimitar','shortsword','hand-crossbow']);
  function ammoMax(inventory){
    return Object.fromEntries(inventory.filter(i=>has(bundles,i.type)).map(i=>[i.type,i.quantity*bundles[i.type]]));
  }
  function carriedLoad(p,remaining){
    let load=p.fullLoadHundredths??p.loadHundredths;
    for(const [type,max] of entries(p.ammoMax))
      load-=(max-remaining[type])*100*catalog[type].weight/bundles[type];
    return Math.round(load);
  }
  const add=(type,name,gp,weight,stats={})=>{
    catalog[type]={type,name,copper:Math.round(gp*100),weight,...stats};
  };
  const groups={simple:[],martial:[],simpleMelee:[],martialMelee:[]};
  // Abstract attack rows used by the game sheet. die=0 means fixed damage.
  function arms(group,kind,rows){
    for(const [type,name,gp,weight,die,damageType,flags={}] of rows){
      const attack={kind,group,die,damageType,dice:die?1:0,...flags};
      add(type,name,gp,weight,{attack});
      groups[group].push(type);
      if(kind==='melee')groups[group+'Melee'].push(type);
    }
  }
  const b='bludgeoning',p='piercing',s='slashing',two={twoHanded:true},
    heavy={twoHanded:true,heavy:true},reach={...heavy,reach:10},fine={finesse:true};
  arms('simple','melee',[
    ['club','Club',.1,2,4,b],['dagger','Dagger',2,1,4,p,fine],
    ['greatclub','Greatclub',.2,10,8,b,two],['handaxe','Handaxe',5,2,6,s],
    ['javelin','Javelin',.5,2,6,p],['light-hammer','Light hammer',2,2,4,b],
    ['mace','Mace',5,4,6,b],['quarterstaff','Quarterstaff',.2,4,6,b,{versatile:8}],
    ['sickle','Sickle',1,2,4,s],['spear','Spear',1,3,6,p,{versatile:8}]
  ]);
  arms('simple','ranged',[
    ['crossbow','Light crossbow',25,5,8,p,{...two,ammo:'bolts'}],
    ['dart','Dart',.05,.25,4,p,fine],['shortbow','Shortbow',25,2,6,p,{...two,ammo:'arrows'}],
    ['sling','Sling',.1,0,4,b,{ammo:'bullets'}]
  ]);
  arms('martial','melee',[
    ['battleaxe','Battleaxe',10,4,8,s,{versatile:10}],['flail','Flail',10,2,8,b],
    ['glaive','Glaive',20,6,10,s,reach],['greataxe','Greataxe',30,7,12,s,heavy],
    ['greatsword','Greatsword',50,6,6,s,{...heavy,dice:2}],['halberd','Halberd',20,6,10,s,reach],
    ['lance','Lance',10,6,12,p,{...two,reach:10}],['longsword','Longsword',15,3,8,s,{versatile:10}],
    ['maul','Maul',10,10,6,b,{...heavy,dice:2}],['morningstar','Morningstar',15,4,8,p],
    ['pike','Pike',5,18,10,p,reach],['rapier','Rapier',25,2,8,p,fine],
    ['scimitar','Scimitar',25,3,6,s,fine],['shortsword','Shortsword',10,2,6,p,fine],
    ['trident','Trident',5,4,6,p,{versatile:8}],['war-pick','War pick',5,2,8,p],
    ['warhammer','Warhammer',15,2,8,b,{versatile:10}],['whip','Whip',2,3,4,s,{...fine,reach:10}]
  ]);
  arms('martial','ranged',[
    ['blowgun','Blowgun',10,1,0,p,{flat:1,ammo:'needles'}],
    ['hand-crossbow','Hand crossbow',75,3,6,p,{ammo:'bolts'}],
    ['heavy-crossbow','Heavy crossbow',50,18,10,p,{...heavy,ammo:'bolts'}],
    ['longbow','Longbow',50,2,8,p,{...heavy,ammo:'arrows'}],
    ['net','Net',1,3,0,null,{special:'net'}]
  ]);
  // Armor category 1 light, 2 medium, 3 heavy.
  for(const [type,name,gp,weight,category,base,str=0,stealth=false] of [
    ['padded','Padded armor',5,8,1,11,0,true],['leather','Leather armor',10,10,1,11],
    ['studded','Studded leather',45,13,1,12],['hide','Hide armor',10,12,2,12],
    ['chain-shirt','Chain shirt',50,20,2,13],['scale','Scale mail',50,45,2,14,0,true],
    ['breastplate','Breastplate',400,20,2,14],['half-plate','Half plate',750,40,2,15,0,true],
    ['ring-mail','Ring mail',30,40,3,14,0,true],['mail','Chain mail',75,55,3,16,13,true],
    ['splint','Splint armor',200,60,3,17,15,true],['plate','Plate armor',1500,65,3,18,15,true]
  ])add(type,name,gp,weight,{armor:{category,base,str,stealth}});
  add('shield','Shield',10,6,{shield:true});
  add('wood-shield','Wooden shield',10,6,{shield:true});
  const instruments=['lute','bagpipes','drum','dulcimer','flute','lyre','horn','panflute','shawm','viol'];
  const pugilistTools=['thieves','alchemist','brewer','calligrapher','carpenter','cartographer',
    'cobbler','cook','glassblower','jeweler','leatherworker','mason','painter','potter',
    'smith','tinker','weaver','woodcarver','dice','dragonchess','cards','ante'];
  const arcane=['crystal','orb','rod','staff','wand'];
  const divine=['amulet','emblem','reliquary'];
  const primal=['mistletoe','totem','wooden-staff','yew-wand'];
  for(const row of [
    ['arrows','20 arrows',1,1],['bolts','20 bolts',1,1.5],['bullets','20 sling bullets',.04,1.5],
    ['needles','50 needles',1,1],['quiver','Quiver',1,1],['bolt-case','Bolt case',1,1],
    ['book','Spellbook',50,3],['components','Component pouch',25,2],
    ['crystal','Arcane crystal',10,1],['orb','Arcane orb',20,3],['rod','Arcane rod',10,2],
    ['staff','Arcane staff',5,4],['wand','Wand',10,1],
    ['amulet','Amulet',5,1],['emblem','Emblem',5,0],['reliquary','Reliquary',5,2],
    ['mistletoe','Mistletoe',1,0],['totem','Totem',1,0],['wooden-staff','Wooden staff',5,4],
    ['yew-wand','Yew wand',10,1],
    ['bagpipes','Bagpipes',30,6],['drum','Drum',6,3],['dulcimer','Dulcimer',25,10],
    ['flute','Flute',2,1],['lute','Lute',35,2],['lyre','Lyre',30,2],['horn','Horn',3,2],
    ['panflute','Pan flute',12,2],['shawm','Shawm',2,1],['viol','Viol',30,1],
    ['thieves','Thieves’ tools',25,1],['navigator','Navigator’s tools',25,2],
    ['poisoner','Poisoner’s kit',50,2],['disguise','Disguise kit',25,3],['forgery','Forgery kit',15,5],
    ['herbalism','Herbalism kit',5,3],['alchemist','Alchemist’s supplies',50,8],
    ['brewer','Brewer’s supplies',20,9],['calligrapher','Calligrapher’s supplies',10,5],
    ['carpenter','Carpenter’s tools',8,6],['cartographer','Cartographer’s tools',15,6],
    ['cobbler','Cobbler’s tools',5,5],['cook','Cook’s utensils',1,8],['glassblower','Glassblower’s tools',30,5],
    ['jeweler','Jeweler’s tools',25,2],['leatherworker','Leatherworker’s tools',5,5],
    ['mason','Mason’s tools',10,8],['painter','Painter’s supplies',10,5],['potter','Potter’s tools',10,3],
    ['smith','Smith’s tools',20,8],['tinker','Tinker’s tools',50,10],['weaver','Weaver’s tools',1,5],
    ['woodcarver','Woodcarver’s tools',1,5],['dice','Dice set',.1,0],['cards','Playing cards',.5,0],
    ['dragonchess','Dragonchess set',1,.5],['ante','Three-Dragon Ante set',1,0],
    ['abacus','Abacus',2,2],['acid','Acid vial',25,1],['fire','Alchemist’s fire',50,1],
    ['antitoxin','Antitoxin',50,0],['backpack','Backpack',2,5],['bearings','Ball bearings (1,000)',1,2],
    ['barrel','Barrel',2,70],['basket','Basket',.4,2],['bedroll','Bedroll',1,7],['bell','Bell',1,0],
    ['blanket','Blanket',.5,3],['tackle','Block and tackle',1,5],['lore','Book',25,5],
    ['bottle','Glass bottle',2,2],['bucket','Bucket',.05,2],['caltrops','Caltrops (20)',1,2],
    ['candle','Candle',.01,0],['case','Scroll case',1,1],['chain','Chain (10 ft)',5,10],['chalk','Chalk',.01,0],
    ['chest','Chest',5,25],['climber','Climber’s kit',25,12],['common','Common clothes',.5,3],
    ['costume','Costume',5,4],['fine','Fine clothes',15,6],['travel','Traveler’s clothes',2,4],
    ['crowbar','Crowbar',2,5],['fishing','Fishing tackle',1,4],['flask','Flask',.02,1],
    ['hook','Grappling hook',2,4],['hammer','Hammer',1,3],['sledge','Sledgehammer',2,10],
    ['healer','Healer’s kit',5,3],['holy-water','Holy water',25,1],['hourglass','Hourglass',25,1],
    ['trap','Hunting trap',5,25],['ink','Ink',10,0],['pen','Ink pen',.02,0],['jug','Jug',.02,4],
    ['ladder','Ladder (10 ft)',.1,25],['lamp','Lamp',.5,1],['bullseye','Bullseye lantern',10,2],
    ['lantern','Hooded lantern',5,2],['lock','Lock',10,1],['lens','Magnifying glass',100,0],
    ['manacles','Manacles',2,6],['mess','Mess kit',.2,1],['mirror','Steel mirror',5,.5],
    ['oil','Oil',.1,1],['paper','Paper',.2,0],['parchment','Parchment',.1,0],
    ['perfume','Perfume',5,0],['pick','Miner’s pick',2,10],['piton','Piton',.05,.25],
    ['poison','Basic poison',100,0],['pole','Pole (10 ft)',.05,7],['pot','Iron pot',2,10],
    ['healing','Potion of healing',50,.5],['pouch','Pouch',.5,1],['ram','Portable ram',4,35],
    ['rations','Rations (1 day)',.5,2],['robes','Robes',1,4],['rope','Hemp rope (50 ft)',1,10],
    ['silk','Silk rope (50 ft)',10,5],['sack','Sack',.01,.5],['merchant','Merchant’s scale',5,3],
    ['wax','Sealing wax',.5,0],['shovel','Shovel',2,5],['whistle','Signal whistle',.05,0],
    ['ring','Signet ring',5,0],['soap','Soap',.02,0],['spikes','Iron spikes (10)',1,5],
    ['tent','Tent',2,20],['tinderbox','Tinderbox',.5,1],['torch','Torch',.01,1],
    ['vial','Vial',1,0],['water','Full waterskin',.2,5],['whetstone','Whetstone',.01,1],
    // 2014 starting wealth, never an additional grant with the default kit.
    // https://www.dndbeyond.com/posts/535-spell-spotlight-chromatic-orb
    ['diamond-50','Diamond for Chromatic Orb',50,0],
    ['pearl-100','Pearl for Identify',100,0],
    ['lead-based-ink','Lead-based ink for Illusory Script',10,0],
    // XGE 151, PHB trade goods (silver at 5 gp per pound).
    ['silver-25','Powdered silver for Ceremony',25,5]
  ])add(...row);
  // Items without listed prices exist only inside their package. An unknown
  // weight is kept separate from the measured total in the returned load.
  const bundled={string:'String (10 ft)',alms:'Alms box',incense:'Incense',censer:'Censer',
    vestments:'Vestments',sand:'Bag of sand',knife:'Small knife'};
  function pack(type,name,gp,items){
    const contents=entries(items).map(([id,quantity])=>({
      type:id,name:catalog[id]?.name??bundled[id],weight:catalog[id]?.weight??null,quantity
    }));
    add(type,name,gp,contents.reduce((w,i)=>w+i.quantity*(i.weight||0),0),{contents});
  }
  const fieldPack={backpack:1,tinderbox:1,torch:10,rations:10,water:1,rope:1};
  pack('explorer','Explorer’s pack',10,{...fieldPack,bedroll:1,mess:1});
  pack('dungeon','Dungeoneer’s pack',12,{...fieldPack,crowbar:1,hammer:1,piton:10});
  pack('burglar','Burglar’s pack',16,{backpack:1,bearings:1,string:1,bell:1,candle:5,
    crowbar:1,hammer:1,piton:10,lantern:1,oil:2,rations:5,tinderbox:1,water:1,rope:1});
  pack('diplomat','Diplomat’s pack',39,{chest:1,case:2,fine:1,ink:1,pen:1,lamp:1,
    oil:2,paper:5,perfume:1,wax:1,soap:1});
  pack('entertainer','Entertainer’s pack',40,{backpack:1,bedroll:1,costume:2,candle:5,
    rations:5,water:1,disguise:1});
  pack('priest','Priest’s pack',19,{backpack:1,blanket:1,candle:10,tinderbox:1,
    alms:1,incense:2,censer:1,vestments:1,rations:2,water:1});
  pack('scholar','Scholar’s pack',40,{backpack:1,lore:1,ink:1,pen:1,
    parchment:10,sand:1,knife:1});
  const options=(ids,fn=id=>catalog[id].name)=>Object.fromEntries(ids.map(id=>[id,fn(id)]));
  const coins=cp=>({gp:Math.floor(cp/100),sp:Math.floor(cp%100/10),cp:cp%10});
  const price=cp=>entries(coins(cp)).filter(([,n])=>n).map(([unit,n])=>n+' '+unit).join(' ')||'0 cp';
  const shop=Object.keys(catalog).sort((a,b)=>catalog[a].name.localeCompare(catalog[b].name,'en'));
  const maxRows=20,maxQuantity=100;
  const times=(n,fn)=>Array.from({length:n},(_,i)=>fn(i+1));
  function rollFunds(cls,draw=()=>1+(crypto.getRandomValues(new Uint8Array(1))[0]&3)){
    check(has(wealth,cls),'Unknown class');
    check(wealth[cls]>0,'Use the class equipment for this adventurer.');
    return Object.fromEntries(times(wealth[cls],n=>{
      const d=draw();check(Number.isInteger(d)&&d>=1&&d<=4,'Expected a d4');
      return ['gear-die-'+n,[String(d)]];
    }));
  }
  function training(cls,draft,origin){
    const armor=new Set([...(origin.armorProficiencies||[]),...(origin.armor||[])]);
    const weapons=new Set([...(origin.weaponProficiencies||[]),...(origin.weapons||[])]);
    if(['fighter','paladin'].includes(cls)||origin.heavyArmor)armor.add('heavy');
    if(['barbarian','cleric','druid','fighter','paladin','ranger'].includes(cls)){
      armor.add('medium');armor.add('shields');
    }
    if(['bard','rogue','warlock','tarocchi','pugilist'].includes(cls))armor.add('light');
    if(['barbarian','fighter','paladin','ranger'].includes(cls)||origin.martialWeapons)weapons.add('martial');
    if(!['sorcerer','wizard','druid'].includes(cls))weapons.add('simple');
    const extra=(...items)=>items.forEach(x=>weapons.add(x));
    if(cls==='cleric'){
      if(['life','nature','tempest','war'].includes(origin.subclass))armor.add('heavy');
      if(['tempest','war'].includes(origin.subclass))weapons.add('martial');
    }
    if(cls==='monk')extra('shortsword');
    if(cls==='pugilist')extra('whip','hand-crossbow','improvised');
    if(cls==='bard'||cls==='rogue')extra('hand-crossbow','longsword','rapier','shortsword');
    if(cls==='wizard'||cls==='sorcerer')extra('dagger','dart','sling','quarterstaff','crossbow');
    if(cls==='druid')extra('club','dagger','dart','javelin','mace','quarterstaff','scimitar','sickle','sling','spear');
    if(draft.origin==='Dwarf'){
      extra('battleaxe','handaxe','light-hammer','warhammer');
      if(origin.subrace==='Mountain')armor.add('medium');
    }
    if(draft.origin==='Elf'){
      if(origin.subrace==='Drow')extra('rapier','shortsword','hand-crossbow');
      else extra('longsword','shortsword','shortbow','longbow');
    }
    const rank=armor.has('heavy')?3:armor.has('medium')?2:armor.has('light')?1:0;
    return {
      proficient:type=>weapons.has(type)||weapons.has(catalog[type].attack.group),
      wear:type=>catalog[type].armor.category<=rank&&
        (cls!=='druid'||['padded','leather','hide'].includes(type)),
      shield:type=>armor.has('shields')&&(type==='wood-shield'||cls!=='druid')
    };
  }
  function kit(cls,training,pick,take){
    function choose(key,label,ids,preferred){
      take(pick(key,label,options(ids),preferred));
    }
    const pack=(...items)=>choose('pack','Pack',items);
    const crossbow=()=>{
      const primary=pick('simple','Simple weapon',{'crossbow-set':'Light crossbow and 20 bolts',...options(groups.simple)});
      if(primary==='crossbow-set'){take('crossbow');take('bolts');}
      else take(primary);
    };
    const arcana=()=>choose('focus','Components or arcane focus',['components',...arcane]);
    const holy=()=>choose('symbol','Holy symbol',divine);
    const martial=()=>{
      choose('martial','Martial weapon',groups.martial,'longsword');
      choose('offhand','Shield or second martial weapon',['shield',...groups.martial]);
    };
    switch(cls){
      case 'barbarian':
        choose('martial','Martial melee weapon',groups.martialMelee,'greataxe');
        {
          const other=pick('simple','Additional gear',{'handaxe-pair':'Two handaxes',...options(groups.simple)});
          if(other==='handaxe-pair')take('handaxe',2);else take(other);
        }
        take('explorer');take('javelin',4);break;
      case 'bard':
        choose('primary','Starting weapon',['rapier','longsword',...groups.simple]);
        pack('diplomat','entertainer');choose('instrument','Instrument',instruments);
        take('leather');take('dagger');break;
      case 'cleric':
        if(training.proficient('warhammer'))choose('primary','Starting weapon',['mace','warhammer']);
        else take('mace');
        choose('armor','Armor',['scale','leather','mail'].filter(training.wear));
        crossbow();pack('priest','explorer');take('shield');holy();break;
      case 'druid':
        choose('offhand','Shield or simple weapon',['wood-shield',...groups.simple]);
        choose('primary','Starting weapon',['scimitar',...groups.simpleMelee]);
        take('leather');take('explorer');choose('focus','Druidic focus',primal);break;
      case 'fighter':
        if(pick('armor','Armor and gear',{mail:'Chain mail',leather:'Leather armor, longbow and 20 arrows'})==='mail')take('mail');
        else{take('leather');take('longbow');take('arrows');}
        martial();
        if(pick('extra','Additional gear',{crossbow:'Light crossbow and 20 bolts',handaxe:'Two handaxes'})==='crossbow'){
          take('crossbow');take('bolts');
        }else take('handaxe',2);
        pack('dungeon','explorer');break;
      case 'monk':
        choose('primary','Starting weapon',['shortsword',...groups.simple]);
        pack('dungeon','explorer');take('dart',10);break;
      case 'paladin':
        martial();
        {
          const other=pick('simple','Additional gear',{'javelin-set':'Five javelins',...options(groups.simpleMelee)});
          if(other==='javelin-set')take('javelin',5);else take(other);
        }
        pack('priest','explorer');take('mail');holy();break;
      case 'pugilist':
        choose('primary','Leather armor or simple weapon',['leather',...groups.simple]);
        pack('dungeon','explorer');
        // This selection supplies an item. Training is a separate class choice.
        choose('tool','Tools or gaming set',pugilistTools);break;
      case 'ranger':
        choose('armor','Armor',['leather','scale']);
        if(pick('pair','Melee weapons',{shortswords:'Two shortswords',simple:'Two simple melee weapons'})==='shortswords')
          take('shortsword',2);
        else{
          choose('first','First simple melee weapon',groups.simpleMelee);
          choose('second','Second simple melee weapon',groups.simpleMelee);
        }
        pack('dungeon','explorer');take('longbow');take('quiver');take('arrows');break;
      case 'rogue':
        choose('primary','Starting weapon',['rapier','shortsword']);
        if(pick('other','Additional gear',{shortbow:'Shortbow and quiver of 20 arrows',shortsword:'Shortsword'})==='shortbow'){
          take('shortbow');take('quiver');take('arrows');
        }else take('shortsword');
        pack('burglar','dungeon','explorer');take('leather');take('dagger',2);take('thieves');break;
      case 'sorcerer':
        crossbow();arcana();pack('dungeon','explorer');take('dagger',2);break;
      case 'tarocchi':
        crossbow();pack('burglar','explorer');take('leather');take('cards');break;
      case 'warlock':
        crossbow();arcana();pack('scholar','dungeon');take('leather');
        choose('extra','Additional simple weapon',groups.simple,'dagger');take('dagger',2);break;
      case 'wizard':
        choose('primary','Starting weapon',['quarterstaff','dagger']);
        arcana();pack('scholar','explorer');take('book');break;
    }
  }
  // Each row is a distinct purchase. Removing one closes the gap. Earlier
  // rows have priority on a budget change. No price or quantity is trusted.
  function purchases(cls,input,pick,take){
    const multiplier=cls==='monk'?1:10;
    const dice=times(wealth[cls],n=>Number(pick('die-'+n,'Starting gold · d4 '+n+' of '+wealth[cls]+' (×'+multiplier+' gp)',options(['1','2','3','4'],String))));
    const startingCopper=dice.reduce((a,b)=>a+b,0)*multiplier*100;
    let copper=startingCopper,row=0;
    const used=new Set();
    const available=()=>shop.filter(id=>(id!=='silver-25'||cls==='cleric'||cls==='paladin')&&(id!=='lead-based-ink'||['bard','warlock','wizard'].includes(cls))&&!used.has(id)&&catalog[id].copper<=copper);
    const choices=()=>({none:'Choose an item',...options(available(),id=>catalog[id].name+' · '+price(catalog[id].copper))});
    for(let i=1;i<=maxRows;i++){
      const type=input('buy-'+i);
      if(!has(catalog,type)||used.has(type)||catalog[type].copper>copper)continue;
      row++;
      pick('buy-'+row,'Purchase '+row,{...choices(),none:'Remove item'},type,type);
      const cost=catalog[type].copper;
      const limit=Math.min(maxQuantity,Math.floor(copper/cost));
      const count=Number(pick('count-'+row,'Quantity · '+catalog[type].name,options(times(limit,String),String),'1',input('count-'+i)));
      copper-=count*cost;take(type,count);used.add(type);
    }
    if(row<maxRows&&available().length)pick('buy-'+(row+1),'Add a purchase · '+price(copper)+' left',choices(),'none','none');
    return {copper,startingCopper,dice};
  }
  function equipment(draft,origin,training,inventory,pick){
    const {cls}=draft,{scores,speed,fightingStyle}=origin;
    const mod=k=>Math.floor((scores[k]-10)/2);
    const dex=mod('dex'),str=mod('str');
    const carried=inventory.map(i=>i.type).filter(type=>has(catalog,type));
    const armorChoices=carried.filter(type=>catalog[type].armor&&training.wear(type));
    const worn=armorChoices.length?pick('wear','Worn armor',{...options(armorChoices),none:'Unarmored'}):'none';
    const armor=worn==='none'?null:worn;
    const protection=catalog[worn]?.armor;
    const usable=carried.filter(type=>{
      const a=catalog[type].attack;
      return a&&!a.special&&(!a.ammo||carried.includes(a.ammo));
    });
    const primary=['fighter','paladin'].includes(cls)?draft.picks?.['gear-martial']?.[0]:
      draft.picks?.['gear-primary']?.[0];
    const equipped=usable.length?pick('ready','Primary attack',{...options(usable),unarmed:'Unarmed strike'},
      usable.includes(primary)?primary:usable[0]):'unarmed';
    const current=catalog[equipped]?.attack;
    const both=!!current?.twoHanded||!!(current?.versatile&&
      pick('grip','Versatile damage',{one:'One hand · d'+current.die,two:'Two hands · d'+current.versatile})==='two');
    const shields=carried.filter(type=>catalog[type].shield&&training.shield(type));
    const guard=shields.length&&!both&&!current?.ammo?
      pick('guard','Shield',{...options(shields),none:'Stowed'}):'none';
    const shield=guard!=='none';
    const monk=cls==='monk'&&!armor&&!shield;
    const pugilist=cls==='pugilist'&&!shield&&(!protection||protection.category===1);
    const level=draft.level??1;
    const fistDie=level>=17?12:level>=11?10:level>=5?8:6;
    const canBrawl=(id,a)=>a.kind==='melee'&&!a.twoHanded&&
      (a.group==='simple'||id==='whip'||id==='improvised');
    const useFinesse=pugilist&&usable.some(id=>{
      const a=catalog[id].attack;
      return a.finesse&&canBrawl(id,a);
    })&&pick('technique','Finesse weapons',{brawl:'Fisticuffs · Strength',normal:'Normal · Strength or Dexterity'})==='normal';
    const draconic=cls==='sorcerer'&&(['draconic','draconic-bloodline'].includes(origin.subclass)||
      origin.features?.includes('draconic-resilience'));
    const natural=cls==='barbarian'?mod('con'):monk?mod('wis'):draconic?3:0;
    const base=protection?protection.base+(protection.category===3?0:protection.category===2?Math.min(2,dex):dex)+
      (fightingStyle==='defense'?1:0):10+dex+Math.max(0,natural);
    const ac=pugilist?12+mod('con'):base+(shield?2:0);
    const slowed=draft.origin!=='Dwarf'&&protection?.str>scores.str;
    for(const item of inventory)item.equipped=[worn,guard,equipped].includes(item.type);

    function attackRow(type){
      const bare=type==='unarmed';
      const a=bare?{kind:'melee',damageType:b,dice:0,die:0,flat:1}:catalog[type].attack;
      const ranged=a.kind==='ranged';
      const bothHands=!!a.twoHanded||(type===equipped&&both);
      const martialArts=monk&&(bare||type==='shortsword'||(!ranged&&a.group==='simple'&&!a.twoHanded&&!a.heavy));
      const fisticuffs=pugilist&&(bare||canBrawl(type,a)&&!(a.finesse&&useFinesse));
      const finesse=!!a.finesse&&!fisticuffs;
      const ability=martialArts||finesse?(dex>str?'dex':'str'):ranged?'dex':'str';
      const proficient=bare||training.proficient(type);
      const bonus=mod(ability)+(proficient?2:0)+(ranged&&fightingStyle==='archery'?2:0);
      const dueling=!bare&&!ranged&&!bothHands&&fightingStyle==='dueling';
      const damage=mod(ability)+(dueling?2:0)+
        (bare&&(martialArts||fisticuffs)?0:a.flat||0);
      const normalDie=bothHands&&a.versatile?a.versatile:a.die;
      const die=fisticuffs?Math.max(fistDie,normalDie):bare&&martialArts?4:normalDie;
      return {id:type,name:bare?'Unarmed strike':catalog[type].name,bonus,damage,kind:a.kind,
        die,dice:bare&&(martialArts||fisticuffs)?1:a.dice,ability,proficient,damageType:a.damageType,
        copies:bare?1:inventory.find(i=>i.type===type).quantity,light:light.has(type),dueling,
        monk:martialArts,...(fisticuffs?{fisticuffs:true}:{}),
        finesse,heavy:!!a.heavy,twoHanded:bothHands,reach:a.reach||5,ammo:a.ammo||null};
    }
    const attacks=[...usable,'unarmed'].map(attackRow);
    const attack=attacks.find(a=>a.id===equipped);
    return {ac,armor,kit:armor||'unarmored',shield,canShield:!!shields.length,ammoMax:ammoMax(inventory),
      stealthDisadvantage:!!protection?.stealth,
      speed:slowed?speed-10:speed,attack,attacks};
  }
  function resolve(draft,origin,id='hero'){
    const {cls}=draft,{scores,backgroundGear=[],gold=0,speed}=origin;
    check(typeof cls==='string'&&has(wealth,cls),'Unknown class');
    check(id==='hero'||id==='ally','Unknown adventurer');
    check(['str','dex','wis','con'].every(key=>Number.isInteger(scores?.[key]))&&
      Number.isInteger(speed)&&speed>0,'Expected scores and walking speed');
    const fields=[],picks={},inventory=[];
    function input(key){
      const v=draft.picks?.['gear-'+key];
      return Array.isArray(v)&&v.length===1&&typeof v[0]==='string'?v[0]:null;
    }
    function pick(key,label,options,preferred=Object.keys(options)[0],value=input(key)){
      const id='gear-'+key;
      const selection=typeof value==='string'&&has(options,value)?value:preferred;
      check(has(options,selection)&&!has(picks,id),'Invalid equipment field');
      fields.push({id,label,options,count:1,group:'Equipment'});
      picks[id]=[selection];return selection;
    }
    function take(type,quantity=1){
      const item=inventory.find(i=>i.type===type);
      if(item){item.quantity+=quantity;return;}
      const {name,weight,contents}=catalog[type];
      const row={id:id+'-'+type,owner:id,type,name,quantity,weight,equipped:false};
      if(contents)row.contents=contents.map(i=>({...i}));
      inventory.push(row);
    }
    const permissions=training(cls,draft,origin);
    const mode=pick('mode','Starting gear',{kit:'Class and background equipment',
      ...(wealth[cls]?{funds:'Starting gold and purchases'}:{})});
    let purse;
    if(mode==='kit'){
      kit(cls,permissions,pick,take);
      check(Number.isInteger(gold)&&gold>=0,'Invalid background coins');
      purse={copper:gold*100,startingCopper:gold*100,dice:[]};
      for(const [i,{name,quantity,weight}] of backgroundGear.entries()){
        check(typeof name==='string'&&name&&Number.isInteger(quantity)&&quantity>0&&
          Number.isFinite(weight)&&weight>=0,'Invalid background item');
        const type=shop.find(t=>catalog[t].name===name&&catalog[t].weight===weight);
        if(type)take(type,quantity);
        else inventory.push({id:id+'-background-'+i,owner:id,type:'background-'+i,
          name,quantity,weight,equipped:false});
      }
    }else purse=purchases(cls,input,pick,take);
    const effects=equipment({...draft,picks},origin,permissions,inventory,pick);
    const currency=coins(purse.copper);
    const coinWeight=(currency.gp+currency.sp+currency.cp)/50;
    const load=Math.round(100*inventory.reduce((n,row)=>n+row.quantity*row.weight,coinWeight))/100;
    const capacity=scores.str*15;
    const unknownWeights=inventory.flatMap(row=>row.contents?.filter(i=>i.weight===null).map(i=>i.name)||[]);
    return {fields,picks,inventory,...effects,mode,...purse,currency,gold:purse.copper/100,
      load,capacity,overCapacity:load>capacity,unknownWeights};
  }
  // The stored row represents an available attack. The combat loadout can
  // change independently of that row, including between two attacks.
  function pugilistAttack(row,held,offhand,shield){
    if(!row?.fisticuffs||!shield&&(!held||held.fisticuffs)&&(!offhand||offhand.fisticuffs))return row;
    const {fisticuffs,...normal}=row;
    if(row.id==='unarmed')return {...normal,die:0,dice:0,damage:row.damage+1};
    const a=catalog[row.id].attack;
    return {...normal,die:row.twoHanded&&a.versatile?a.versatile:a.die};
  }
  function itemWeight(label){
    const matches=Object.values(catalog).filter(item=>item.name.toLowerCase()===label.toLowerCase());
    const item=matches.length===1?matches[0]:null;
    return item&&!item.contents&&Number.isFinite(item.weight)?Math.round(item.weight*100):null;
  }
  const pricedMelee=id=>catalog[id]?.attack?.kind==='melee'&&catalog[id].copper>=10;
  return Object.freeze({pricedMelee,itemWeight,resolve,rollFunds,ammoMax,carriedLoad,pugilistAttack});
})();
