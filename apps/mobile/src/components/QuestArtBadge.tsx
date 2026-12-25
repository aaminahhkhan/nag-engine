import {View,StyleSheet} from 'react-native';
import HomeQuestGlyph,{type HomeQuestGlyphId} from './HomeQuestGlyph';

/** A small noninteractive illustration well. The supplied semantic tone
 * stays deliberate across the player's earned palettes; the original art
 * is never color-filtered or substituted for a literal accessible label. */
export default function QuestArtBadge({id,tone,inset=false,compact=false}:{id:HomeQuestGlyphId;tone:{surface:string;border:string};inset?:boolean;compact?:boolean}){
 return <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" accessible={false} pointerEvents="none" style={[styles.frame,compact&&styles.compact,{backgroundColor:inset?'rgba(255,255,255,.48)':tone.surface,borderColor:tone.border}]}>
  <HomeQuestGlyph id={id}/>
 </View>;
}
const styles=StyleSheet.create({
 frame:{width:36,height:36,borderWidth:1,borderRadius:7,alignItems:'center',justifyContent:'center',flexShrink:0},
 compact:{width:32,height:32},
});
