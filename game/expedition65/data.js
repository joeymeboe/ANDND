/* Gunpowder & Goblins by Louis Lucien (2021), p.75. Adapted text, staging,
   topography and 2014 rules. https://creativecommons.org/licenses/by-sa/3.0/ */
const Mine65=(()=>{
  'use strict';
  // One glyph per square. P party start, + tactical starts, blank void.
  // Furniture occupies its cell. Reciprocal passages land on adjacent floor.
  function area(name,line,text,rows,legend){
    const width=Math.max(...rows.map(r=>r.length)),props=[],spawn=[],positions=[];
    const grid=rows.map((row,y)=>[...row.padEnd(width)].map((g,x)=>{
      const at=[x,y];
      if(' .#'.includes(g))return g;
      if('P+'.includes(g)){(g==='P'?spawn:positions).push(at);return '.'}
      if(!legend[g])throw Error(name+' unknown glyph '+g);
      const [base,kind,nameOf,to,gate]=legend[g];
      const i=props.filter(p=>p.base===base).length;
      props.push({base,id:base+(i?'-'+(i+1):''),at,name:nameOf,kind,...(to?{to}:{}),...(gate?{gate}:{})});
      return '#';
    }).join(''));
    return {name,line,text,grid,props,spawn,positions};
  }
  const areas={
    den:area('Defender’s Den',4,
      'Raiders with guns have been plundering the valley. Their trail ends here. Between the bedrolls, rifle barrels turn toward the mine entrance.',[
      '     #####',
      '   ###PP.##',
      ' ###......###',
      ' #..........##',
      '##.....#.....#',
      '#.b....#...c.#',
      '#..b.........##',
      '##..+.....+...#',
      ' #....+.+...b.#',
      ' #.+.......+.##',
      ' ##..+...+...#',
      '  #c..+.+..r.#',
      '  ###.....####',
      '    ###V###'
    ],{V:['vault','door','Vault door','powder','unlocked'],b:['camp','bedroll','Hide bedroll'],c:['supply','crate','Shot crate'],r:['patrol','rack','Guard post']}),
    powder:area('Explosive Enclosure',5,
      'The vault opens on stacks of powder kegs reaching the roof. Two guards grip short, flared guns. A single spark here could kill everyone.',[
      '    ##V##',
      '  ###...###',
      '  #.......##',
      ' ##k.....k##',
      ' #.k..#...k#',
      ' #....#....#',
      ' #..+...+.##',
      ' ##.......#',
      '  #k.....k#',
      '  ##.....##',
      '   ###C###'
    ],{V:['back','door','Vault door','den','unlocked'],C:['sluice','door','Quenching tunnel','cistern'],k:['keg','barrel','Powder kegs']}),
    cistern:area('Cistern Chamber',6,
      'Cold water spills over the rim of a quenching basin. A number is cut into the stone at its heart.',[
      '    ##C##',
      '  ###...###',
      '  #.......#',
      ' ##..#.#..##',
      ' #.........#',
      ' #....F....#',
      ' #.........#',
      ' ##..#.#..##',
      '  #.......#',
      '  ###.a.###',
      '    #####'
    ],{C:['tunnel','door','Quenching tunnel','powder'],F:['basin','fountain','Quenching fountain','smith','drained'],a:['dies','anvil','Quenching dies']}),
    smith:area('Blacksmith’s Blueprints',14,
      'Scrolls protrude from the fist of a motionless dwarven figure. The racks around it still hold the miners’ tools.',[
      '    ##U##',
      '  ###...####',
      '  #........##',
      ' ##...r.....#',
      ' #r.......a.##',
      ' #....+......L',
      ' #..+.G...+.##',
      ' ##..+..+...#',
      '  #r.++..++.#',
      '  ##..+++.###',
      '   ##....##',
      '    ##T###'
    ],{U:['rise','stairs','Spiral stair','cistern','drained'],G:['construct','statue','Dwarven construct'],r:['tools','rack','Tool rack'],a:['forge','anvil','Gunsmith’s anvil'],L:['alcove','door','Side room','lab'],T:['deep','door','Deep shaft','trove']}),
    lab:area('Alchemist’s Area',15,
      'A long lunch table takes up most of this alcove. Someone left a hand of cards face down beside a crust of bread.',[
      '  ######',
      ' ##....##',
      ' #......#',
      ' L.ttt..#',
      ' #......#',
      ' ##....##',
      '  ######'
    ],{L:['hall','door','Tool store','smith'],t:['table','table','Mess table']}),
    trove:area('Treasure Trove',29,
      'Black veins seam the rock all the way to the point of the cavern. A single chest occupies the open floor.',[
      '      #T#',
      '     ##.##',
      '    ##...##',
      '   ##.....##',
      '   #o.....o#',
      '  ##.......##',
      '  #....H....#',
      ' ##....+....##',
      ' #o.........o#',
      '##...........##',
      '#...o.....o...#',
      '###############'
    ],{T:['shaft','door','Deep shaft','smith'],H:['hoard','chest','Ironbound chest'],o:['vein','ore','Black mineral seam']})
  };
  return {id:'mine',title:'Gunpowder & Goblins',start:'den',areas,
    encounters:{den:[5,10],powder:[2,2],smith:[5,10],trove:[1,1]},
    components:{
      powder:{kind:'ignition',area:'powder',base:'keg',spent:'burnt',dc:15,damage:[8,6],trapDie:10,line:5},
      water:{kind:'measure',area:'cistern',base:'basin',capacities:[5,3],goal:4,opens:'drained',line:6},
      plans:{kind:'recipe',area:'smith',base:'forge',requires:'plans',tools:['smith','tinker'],cost:1,seconds:3600,
        products:{rifle:'Long-rifle',blunderbuss:'Blunderbuss'},line:14},
      brews:{kind:'cache',area:'lab',base:'table',count:12,die:12,line:15},
      guardians:{kind:'disturb',area:'smith',base:'construct',extra:1,line:14},
      treasure:{kind:'disturb',area:'trove',base:'hoard',extra:0,line:29}
    },
    source:'https://friendorfoe.com/d/One%20Page%20Dungeon/1PDC%202021.pdf#page=75',
    author:'Louis Lucien',license:'https://creativecommons.org/licenses/by-sa/3.0/'};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=Mine65;
