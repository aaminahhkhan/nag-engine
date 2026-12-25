import {Image,View} from 'react-native';
import {pixelRendering} from '../theme/pixelArt';

/** Original, decorative Blue Hour art. Standard navigation sprites are
 * distinct from the earned monochrome Starlight icon skin. The one shared
 * atlas is cropped at integer logical pixel boundaries on web and native. */
const atlas=require('../../assets/home/quest-glyphs.png');
const order=['agenda','chat','x_room','cards','focus','promises','medications','progress','daily_gift','shop','achievements','help','rest','coin','xp','plan'] as const;
export type HomeQuestGlyphId=typeof order[number];
export default function HomeQuestGlyph({id,size=28}:{id:HomeQuestGlyphId;size?:28|14}){
 const index=order.indexOf(id),x=index%4,y=Math.floor(index/4);
 return <View testID={'quest-glyph-'+id} accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none" style={{width:size,height:size,flexShrink:0,overflow:'hidden',position:'relative'}}>
  <Image source={atlas} accessible={false} resizeMode="stretch" style={[{position:'absolute',width:4*size,height:4*size,left:-x*size,top:-y*size},pixelRendering]}/>
 </View>;
}
