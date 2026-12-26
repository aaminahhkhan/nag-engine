import {StyleSheet,Text,View} from 'react-native';
import {visualSemantics as semantic} from '../theme/visualSemantics';

type Tone='pending'|'muted'|'plan'|'care';
/** A real local-work status, never a decoration for a presumed server save. */
export default function OfflineReviewStatus({tone,label,copy,testID}:{tone:Tone;label:string;copy:string;testID?:string}){
 const colors=semantic[tone];
 return <View testID={testID} style={[styles.box,{backgroundColor:colors.surface,borderColor:colors.border}]}>
  <Text style={[styles.title,{color:colors.ink}]}>{label}</Text>
  <Text style={[styles.copy,{color:colors.ink}]}>{copy}</Text>
 </View>;
}
const styles=StyleSheet.create({
 box:{borderRadius:8,borderWidth:1,paddingHorizontal:10,paddingVertical:8,gap:3},
 title:{fontSize:12,lineHeight:16,fontWeight:'800',letterSpacing:.25},
 copy:{fontSize:13,lineHeight:18},
});
