import {usePaletteStyles} from '../theme/PlayerPalette';
import {Image,Pressable,StyleSheet,Text,View} from 'react-native';
import type {BubbleMessage} from '../lib/useLifeQuestData';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as art} from '../theme/blueHourButtons';

/** For routes without the existing Home/Agenda/Promises companion. A real
 * inline bubble occupies its own space rather than obscuring room hotspots
 * or the chat composer. */
export default function XNagStrip({bubbles,onDismiss}:{bubbles:BubbleMessage[];onDismiss:()=>void}){
  const art=usePaletteStyles(paletteBase_art);
  const styles=usePaletteStyles(paletteBase_styles);

 if(!bubbles.length)return null;
 return <View testID="x-global-nag" style={styles.wrap}>
  <View style={styles.portraitFrame}><Image source={require('../../assets/room-props/x-attic-idle.png')} accessible={false} style={styles.portrait} resizeMode="cover"/></View>
  <View style={styles.messages}>
   <Text style={styles.name}>X</Text>
   {bubbles.map(bubble=><Text key={bubble.id} accessibilityLiveRegion="polite" style={styles.text}>{bubble.text}</Text>)}
  </View>
  <Pressable accessibilityRole="button" accessibilityLabel="Dismiss X messages" onPress={onDismiss} style={[styles.close,art.tile]}><Text style={art.label}>✕</Text></Pressable>
 </View>;
}
const styles=StyleSheet.create({wrap:{flexDirection:'row',padding:8,gap:8,alignItems:'center',backgroundColor:blue.tile,borderBottomWidth:1,borderBottomColor:blue.gold},
 portraitFrame:{width:44,height:44,borderRadius:6,overflow:'hidden',borderWidth:1,borderColor:blue.gold,backgroundColor:blue.night},
 portrait:{width:44,height:44},messages:{flex:1,minWidth:0,gap:3},name:{color:blue.gold,fontWeight:'800',fontSize:12},text:{color:blue.cream,fontSize:13,lineHeight:19},
 close:{minWidth:44,minHeight:44,alignItems:'center',justifyContent:'center'}});

const paletteBase_art=art;
const paletteBase_styles=styles;
