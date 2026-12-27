import { View } from 'react-native';
import type {XImageLayout} from './XOutfitLayer';
import ChairPixelFrame,{chairPixels as pixels} from './ChairPixelFrame';

// Short pixel strokes over the 73 × 116 reading sprite. The face,
// head and shoulders stay still; only the direction of his eyes changes.
const ink='#2c1b13',eyeWhite='#f7dfbd';
export default function ChairSideEye({layout}:{layout:XImageLayout}){
 return <ChairPixelFrame testID="x-chair-side-eye" layout={layout}>
   <View style={pixels(39,25,1,4,'#e4bf96')}/>
   <View style={pixels(40,25,1,4,ink)}/>
   <View style={pixels(48,25,2,4,eyeWhite)}/>
   <View style={pixels(50,25,2,3,ink)}/>
   <View style={pixels(50,28,1,1,ink)}/>
 </ChairPixelFrame>;
}
