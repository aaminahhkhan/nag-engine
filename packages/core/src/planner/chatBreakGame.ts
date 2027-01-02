/** A small, authored break activity. No AI, account facts, timers or rewards.
 * Only an exact displayed round can accept an answer; conversational input
 * outside the game stays with the ordinary planner. */
export type BreakGameKind='riddles'|'truths';
export type BreakRound={id:string;prompt:string;choices:readonly [string,string,string];answer:0|1|2;explanation:string};
const rounds:Record<BreakGameKind,readonly BreakRound[]>={
 riddles:[
  {id:'word',prompt:'Put MEN and US together. What did we make?',choices:['Mensa','Menus','Museum'],answer:1,explanation:'Menus. Apparently we’re running a restaurant now.'},
  {id:'keys',prompt:'I have keys but no locks, space but no room. What am I?',choices:['Piano','A cupboard','Keyboard'],answer:2,explanation:'A keyboard. You can enter, but you can’t go outside.'},
  {id:'clock',prompt:'What has hands but can’t clap?',choices:['A clock','A mitten','A mirror'],answer:0,explanation:'A clock. All that time and not one round of applause.'},
  {id:'paper',prompt:'What gets shorter the more you use it?',choices:['A shelf','A pencil','A window'],answer:1,explanation:'A pencil. The poor thing is literally doing its job.'},
  {id:'hole',prompt:'The more you take away, the bigger it gets. What is it?',choices:['A book','A teacup','A hole'],answer:2,explanation:'A hole. Please don’t test that on my rug.'},
  {id:'echo',prompt:'I repeat whatever you say, but I never speak first. What am I?',choices:['An echo','A shadow','A candle'],answer:0,explanation:'An echo. Honestly, it needs to start some conversations itself.'},
 ],
 truths:[
  {id:'animals',prompt:'Two are true. Which one is the lie?',choices:['Octopuses have three hearts.','Whales are mammals.','Spiders have six legs.'],answer:2,explanation:'Spiders have eight legs. The other two statements are true.'},
  {id:'space',prompt:'Pick the lie. No looking it up!',choices:['Earth has two natural moons.','The Sun is a star.','Mars has two moons.'],answer:0,explanation:'Earth has one natural moon. Mars has Phobos and Deimos.'},
  {id:'letters',prompt:'Which statement is false?',choices:['“Level” reads the same backwards.','“Book” has three letters.','“Noon” is a palindrome.'],answer:1,explanation:'Book has four letters. Level and noon read the same backwards.'},
  {id:'land',prompt:'One of these is nonsense. Find it.',choices:['Africa is a continent.','Antarctica is at the South Pole.','The Pacific is the smallest ocean.'],answer:2,explanation:'The Pacific is the largest ocean; the Arctic is the smallest.'},
  {id:'shapes',prompt:'Find the lie in this tiny puzzle.',choices:['A square has five sides.','A triangle has three sides.','A cube has six faces.'],answer:0,explanation:'A square has four sides. I’m not secretly building a five-sided table.'},
  {id:'food',prompt:'Kitchen edition. Which one is false?',choices:['A banana grows on a herbaceous plant.','All cheese is made from cow’s milk.','Carrots are roots.'],answer:1,explanation:'Cheese can be made from goat’s or sheep’s milk too. Nice little kitchen trap.'},
 ],
};
export type BreakGame={kind:BreakGameKind;index:number;start:number;choice:0|1|2|null};
export function breakGameIntent(message:string):BreakGameKind|'menu'|null{
 const s=message.trim().toLowerCase().replace(/[’‘]/g,"'").replace(/\s+/g,' ').replace(/[.!?]+$/,'');
 if(/^(play (a )?(little |silly )?game|let'?s play|can we play a game|let'?s play a game|play something|take a fun break)$/.test(s))return 'menu';
 if(/^(play (a )?riddles?|riddles?|give me a riddle|tell me a riddle|wordplay)$/.test(s))return 'riddles';
 if(/^(play )?two truths and a lie$/.test(s))return 'truths';
 return null;
}
export function startBreakGame(kind:BreakGameKind,start=0):BreakGame{return {kind,index:0,start:Number.isSafeInteger(start)&&start>=0?start%rounds[kind].length:0,choice:null}}
export function breakRound(game:BreakGame):BreakRound|undefined{return game.index>=0&&game.index<rounds[game.kind].length?rounds[game.kind][(game.start+game.index)%rounds[game.kind].length]:undefined}
export function breakGameAnswer(message:string):0|1|2|null{
 const match=/^(?:option |number )?([123])[.!?]?$/i.exec(message.trim());
 return match?(Number(match[1])-1) as 0|1|2:null;
}
export function answerBreakGame(game:BreakGame,id:string,choice:number):BreakGame|null{
 if(game.choice!==null||breakRound(game)?.id!==id||(choice!==0&&choice!==1&&choice!==2))return null;
 return {...game,choice};
}
export function nextBreakGame(game:BreakGame,id:string):BreakGame|null{
 if(breakRound(game)?.id!==id||game.index+1>=rounds[game.kind].length)return null;
 return {...game,index:game.index+1,choice:null};
}
export function hasNextBreakRound(game:BreakGame):boolean{return game.index+1<rounds[game.kind].length}
