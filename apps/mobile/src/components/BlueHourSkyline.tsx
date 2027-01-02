import {Image,View,type StyleProp,type ViewStyle} from 'react-native';
import {pixelRendering} from '../theme/pixelArt';

const skyline=require('../../assets/home/blue-hour-skyline.png');
/** Static decorative background; never an interactive surface or a second X
 * Room. The existing art remains unfiltered across earned palettes. */
export default function BlueHourSkyline({style}:{style?:StyleProp<ViewStyle>}){
 return <View pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden style={style}>
  <Image source={skyline} accessible={false} resizeMode="stretch" style={[{width:'100%',height:'100%'},pixelRendering]}/>
 </View>;
}
