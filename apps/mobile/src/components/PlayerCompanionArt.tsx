import {View} from 'react-native';
import type {PlayerCompanionId} from '@foundation/core';
// Two original compact, readable pixel silhouettes: a scarfed cat and a
// leaf-wearing frog. No reused X sprites, gender assumptions, or blurred art.
const sprites:Record<PlayerCompanionId,string[]>={
 mochi:[
  '................','...OO......OO...','..OffO....OffO..','..OfffOOOOfffO..',
  '..OCCCCCCCCCCO..','..OCaCCCCaCCCO..','..OCDCCCCDCCCO..','..OCCpCbbpCCCO..',
  '...OCCCCCCCCO...','....OSSSSSSO....','...OCCSSSCCCO...','...OCCCCCCCCO.O.',
  '...OCCfCCfCCOOO.','....OCCCCCCOO...','....OOO..OOO....','................',
 ],
 moss:[
  '................','....OO...OO.....','...OGGO.OGGO....','...ODGO.OGDO....',
  '..OGgGOOOGgGO...','..OGGGGGGGGGO...','..OGpGbbGpGGO...','...OGGGGGGGO....',
  '..OOGGYGGGGOO...','..OGGYYYGGGGO...','..OGGYYYGGGGO...','..OGGGGGGGGGO...',
  '.OOGGGGGGGGGOO..','.OGGGO...OGGGO..','..OOO.....OOO...','................',
 ]};
const colors:Record<string,string>={O:'#3c3143',C:'#f5dfbd',f:'#d9af9d',a:'#cfa68e',D:'#453748',p:'#df9d9c',b:'#7b4e54',S:'#8b71c4',G:'#83af8d',g:'#cce0a0',Y:'#eed497'};
const greetingRows:Record<PlayerCompanionId,Partial<Record<number,string>>>={
  mochi:{5:'..OCbCCCCbCCCO..',6:'..ObCbCCbCbCCO..'},
  moss:{6:'..OGpGbGbGpGGO..',7:'...OGGGbGGGO....'},
};
function spriteRuns(rows: string[], replacements:Partial<Record<number,string>>={}) {
  return rows.flatMap((source,y)=>{
    const row=replacements[y]??source;
    const out:{x:number;y:number;w:number;c:string}[]=[];
    for(let x=0;x<row.length;){
      const c=row[x];
      let end=x+1;
      while(row[end]===c)end++;
      if(c!=='.')out.push({x,y,w:end-x,c});
      x=end;
    }
    return out;
  });
}
const runs={
  mochi:{rest:spriteRuns(sprites.mochi),greet:spriteRuns(sprites.mochi,greetingRows.mochi)},
  moss:{rest:spriteRuns(sprites.moss),greet:spriteRuns(sprites.moss,greetingRows.moss)},
};

export default function PlayerCompanionArt({id,scale=3,greeting=false}:{
  id:PlayerCompanionId;scale?:number;greeting?:boolean;
}) {
  return <View accessible={false} pointerEvents="none" style={{position:'relative',width:16*scale,height:16*scale}}>
    {runs[id][greeting?'greet':'rest'].map(({x,y,w,c})=><View key={y+':'+x}
      style={{position:'absolute',left:x*scale,top:y*scale,width:w*scale,height:scale,backgroundColor:colors[c]}}/>)}
  </View>;
}
