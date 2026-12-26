import {Text,View,StyleSheet} from 'react-native';
import {visualSemantics as meaning} from '../theme/visualSemantics';
import type {StudyAlertStatus} from '../lib/studyReminderReconciliation';
import QuestArtBadge from './QuestArtBadge';
export default function StudyReminderNotice({status}:{status?:StudyAlertStatus}){
 if(!status)return null;
 const tone=status.tone==='warning'?meaning.pending:meaning.plan;
 return <View testID="study-alert-status" style={[styles.card,{borderColor:tone.border,backgroundColor:tone.surface}]}>
  <QuestArtBadge id="agenda" tone={tone} inset compact/>
  <View style={styles.content}><Text style={[styles.title,{color:tone.ink}]}>Study alerts</Text><Text accessibilityLiveRegion="polite" style={[styles.copy,{color:tone.ink}]}>{status.text}</Text></View>
 </View>;
}
const styles=StyleSheet.create({card:{borderWidth:1,borderRadius:8,padding:8,flexDirection:'row',alignItems:'flex-start',gap:8},content:{flex:1,minWidth:0,gap:3},title:{fontSize:13,fontWeight:'800'},copy:{fontSize:12,lineHeight:17}});
