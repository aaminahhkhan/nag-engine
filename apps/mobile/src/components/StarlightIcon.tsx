import {View} from 'react-native';
import {usePlayerPalette} from '../theme/PlayerPalette';

// Original 7×7 navigation sprites. Each row is compressed into runs rather
// than rendering one native view per individual pixel.
const patterns={
 chat:['0111110','1000001','1010101','1000001','0111110','0010000','0100000'],
 agenda:['0111110','1100011','1010101','1000001','1011101','1000001','1111111'],
 promises:['0100010','1110111','1111111','0111110','0011100','0001000','0000000'],
 daily_gift:['0010100','0001000','1111111','1010101','1111111','1010101','1111111'],
 shop:['0011100','0100010','1111111','1000001','1010101','1000001','1111111'],
 x_room:['0111110','0100010','0100010','0100110','0100010','0100010','0111110'],
 medications:['0001000','0001000','0011100','1111111','0011100','0001000','0001000'],
 focus:['0011100','0100010','1001001','1001101','1000001','0100010','0011100'],
 progress:['0000010','0000010','0001010','0001010','0101010','0101010','1111111'],
 achievements:['0001000','0011100','1111111','0111110','0011100','0100010','1000001'],
 cards:['0111110','1000001','1011101','1000001','1011101','1000001','0111110'],
 help:['0111110','1000001','0000010','0001100','0010000','0000000','0010000'],
} as const;
export type StarlightIconId=keyof typeof patterns;
const runs=Object.fromEntries(Object.entries(patterns).map(([id,rows])=>[id,rows.flatMap((row,y)=>[...row.matchAll(/1+/g)].map(m=>({x:m.index!,y,span:m[0].length}))) ])) as unknown as Record<StarlightIconId,{x:number;y:number;span:number}[]>;
export default function StarlightIcon({id,dock=false,scale=2,color}:{id:StarlightIconId;dock?:boolean;scale?:number;color?:string}){
 const palette=usePlayerPalette();
 return <View testID={'starlight-icon-'+id} accessible={false} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{width:7*scale,height:7*scale,position:'relative'}}>
  {runs[id].map(run=><View key={run.y+':'+run.x} style={{position:'absolute',top:run.y*scale,left:run.x*scale,width:run.span*scale,height:scale,backgroundColor:color??(dock?palette.ink:palette.gold)}}/>)}
 </View>;
}
