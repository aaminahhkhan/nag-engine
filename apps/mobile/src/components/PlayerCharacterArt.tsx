import {View} from 'react-native';
import type {playerCharacters} from '@foundation/core';
type Character=typeof playerCharacters[number];
// Original compact pixel sprite, designed as contiguous pixel runs so it looks
// the same on native and web without resizing a bitmap or blurring its outline.
const rows=[
 '.....OOOOOO.....',
 '....OHHHHHHO....',
 '...OHhHHHHhHO...',
 '...OHHHHHHHHO...',
 '...OHHfFFfHHO...',
 '...OHfFFFFfHO...',
 '...OHFDFDFHO....',
 '....OFFbFFO.....',
 '.....OFFFFO.....',
 '....OOSSSOO.....',
 '...OCCSSSCCO....',
 '..OfOCSCCCOOf...',
 '..OfOCCLCCOOf...',
 '...OOCCLCCOO....',
 '....OCClCCO.....',
 '....OCCCCCO.....',
 '....OPPOOPO.....',
 '....OPPOOPO.....',
 '....OBBOBBO.....',
 '....OOOOOOO.....',
];
const raincoatRows=[
 '.....OOOOOO.....','....OCcCCcCO....','...OCCCCCCCCO...','...OCCfFFfCCO...',
 '...OCfFFFFfCO...','...OCFDFDFCCO...','....OFFbFFO.....','....OFFFFFO.....',
 '...OOSSSSOO.....','...OCCSSSCCO....','..OCCCCKCCCCO...','..OCCCKKCCCCO...',
 '..OfOCCKCCOfO...','...OOCCKCCOO....','....OCCCCCO.....','....OCCCCCO.....',
 '....OPPOOPO.....','....OPPOOPO.....','....OBBOBBO.....','....OOOOOOO.....',
];
const makeRuns=(source:string[])=>source.flatMap((row,y)=>{const runs:{x:number;y:number;w:number;c:string}[]=[];for(let x=0;x<row.length;){const c=row[x];let end=x+1;while(row[end]===c)end++;if(c!=='.')runs.push({x,y,w:end-x,c});x=end;}return runs;});
const runs=makeRuns(rows),raincoatRuns=makeRuns(raincoatRows);
export default function PlayerCharacterArt({character,scale=3}:{character:Character;scale?:number}){
 const palette:Record<string,string>={O:'#342b42',H:'#4e3f54',h:'#78617b',F:'#edbd9c',f:'#c8907b',D:'#392c40',b:'#d38486',S:character.scarf,C:character.coat,L:'#ded1ae',l:'#b9a992',P:'#4c465e',B:character.id==='raincoat_traveler'?'#493b4a':'#765264',c:'#f4d795',K:'#694c3d'};
 return <View accessible={false} pointerEvents="none" style={{width:16*scale,height:20*scale,position:'relative'}}>{(character.id==='raincoat_traveler'?raincoatRuns:runs).map(({x,y,w,c})=><View key={y+':'+x} style={{position:'absolute',left:x*scale,top:y*scale,width:w*scale,height:scale,backgroundColor:palette[c]}}/>)}</View>;
}
