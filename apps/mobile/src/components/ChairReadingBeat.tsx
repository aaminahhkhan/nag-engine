import {View} from 'react-native';
import type {ReactNode} from 'react';
import type {XImageLayout} from './XOutfitLayer';
import ChairPixelFrame,{chairPixels as pixel} from './ChairPixelFrame';

type ReadingBeat='reading'|'page-lift'|'page-settle';
const palette={p:'#efd9b0',l:'#fff0ce',s:'#d5ae78',d:'#9e7450',b:'#7b4c30',i:'#b5946a'} as const;
type Color=keyof typeof palette;

// The open leaves sit on the original closed book in X's lap. Transparent
// cells keep his original fingers, dark cover edge and clothing in front;
// these are code-native pixel props, not a replacement character or room.
const book=[
 '...sppp.lpps..',
 '..sllppiilpps.',
 '..lppipbplipp.',
 '.spppppblpps..',
 '.lppipdbpps...',
 'spppppdbps....',
 'sppsddbs......',
 '.ssdbb........',
];
const lifted=[
 '.......sl.....',
 '......slp.....',
 '.....slpp.....',
 '.....dpl......',
 '....dls.......',
];
const settling=[
 '....sl........',
 '...slp........',
 '..slpp........',
 '..slp.........',
 '...s..........',
];
function strokes(rows:readonly string[],x:number,y:number,id:string){
 const runs:ReactNode[]=[];
 rows.forEach((row,i)=>{
  for(let start=0;start<row.length;){
   const color=row[start];let end=start+1;while(row[end]===color)end++;
   if(color!=='.')runs.push(<View key={id+'-'+i+'-'+start} style={pixel(x+start,y+i,end-start,1,palette[color as Color])}/>);
   start=end;
  }
 });
 return runs;
}

export default function ChairReadingBeat({phase,layout}:{phase:ReadingBeat;layout:XImageLayout}){
 return <ChairPixelFrame testID={'x-chair-'+phase} layout={layout}>
  {strokes(book,29,60,'book')}
  {phase==='page-lift'&&strokes(lifted,29,58,'lift')}
  {phase==='page-settle'&&strokes(settling,29,58,'settle')}
  {/* Keep a small dark pupil low in the existing sockets so he looks down
      toward the pages without moving the head or replacing the original face. */}
  <View style={pixel(39,25,1,2,'#edc69c')}/>
  <View style={pixel(39,27,1,2,'#2c1b13')}/>
  <View style={pixel(48,25,2,2,'#f3d6ac')}/>
  <View style={pixel(49,27,1,2,'#2c1b13')}/>
 </ChairPixelFrame>;
}
