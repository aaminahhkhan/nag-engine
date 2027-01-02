import {Text,View,StyleSheet} from 'react-native';
import type {CardiganProgress} from '@foundation/core';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {visualSemantics as semantic} from '../theme/visualSemantics';

export default function WardrobeProgressCard({progress,compact=false,stale=false}:{progress:CardiganProgress;compact?:boolean;stale?:boolean}){
 const styles=usePaletteStyles(base);
 const tone=stale||progress.kind==='unknown'?semantic.muted:progress.kind==='eligible'?semantic.done:semantic.plan;
 return <View testID={compact?'cardigan-unlock-card':'cardigan-unlock-progress'} style={[styles.box,compact&&styles.compact,{backgroundColor:tone.surface,borderColor:tone.border}]}>
  {stale&&<Text style={[styles.note,{color:tone.ink}]}>Last confirmed progress</Text>}
  <Text style={[styles.label,{color:tone.ink}]}>{progress.label}</Text>
  {progress.completed!==null&&<View style={styles.steps} accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    {[0,1,2].map(i=><View key={i} style={[styles.step,{borderColor:tone.border},i<progress.completed!&&styles.done]}>
      <Text style={[styles.tick,{color:i<progress.completed!?semantic.done.ink:tone.ink}]}>{i<progress.completed!?'✓':'○'}</Text>
    </View>)}
  </View>}
  {!compact&&<Text style={[styles.note,{color:tone.ink}]}>{progress.detail}</Text>}
  {!compact&&<Text style={[styles.note,{color:tone.ink}]}>Earned, never sold for Coins.</Text>}
 </View>;
}
const base=StyleSheet.create({
 box:{gap:6,padding:10,borderRadius:9,borderWidth:1},compact:{padding:7,gap:5},label:{fontSize:13,lineHeight:18,fontWeight:'800'},note:{fontSize:13,lineHeight:18},
 steps:{flexDirection:'row',gap:5},step:{height:22,flex:1,borderWidth:1,borderRadius:4,alignItems:'center',justifyContent:'center'},done:{backgroundColor:semantic.done.surface,borderColor:semantic.done.border},tick:{fontSize:13,fontWeight:'800'},
});
