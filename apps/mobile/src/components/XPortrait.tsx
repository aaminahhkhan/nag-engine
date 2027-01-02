import {Image,View,StyleSheet} from 'react-native';
import {pixelRendering} from '../theme/pixelArt';
const portrait=require('../../assets/room-props/x-attic-idle.png');

/** The same original pixel character and crop on Home and first-run guide.
 * This is decorative, never a second room actor or a separate illustration. */
export default function XPortrait({size=48,testID='x-avatar-portrait'}:{size?:number;testID?:string}){
 const scale=size/44;
 return <View pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[s.window,{width:size,height:size,borderRadius:size/2}]}>
  <Image source={portrait} accessible={false} style={[s.image,{width:80*scale,height:112*scale,left:-21*scale,top:3},pixelRendering]} resizeMode="stretch" testID={testID}/>
 </View>;
}
const s=StyleSheet.create({window:{overflow:'hidden',backgroundColor:'#283b34'},image:{position:'absolute'}});
