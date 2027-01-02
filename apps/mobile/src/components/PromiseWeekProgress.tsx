import {Text,View,StyleSheet} from 'react-native';
import {formatProjectDate,type PromiseDayState,type PromiseWeek} from '@foundation/core';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import {usePaletteStyles} from '../theme/PlayerPalette';

const labels:Record<PromiseDayState,string>={kept:'Kept',broken:'Broken','corrected-kept':'Corrected to kept','corrected-broken':'Corrected to broken','no-record':'No result saved',before:'Before promise'};
const marks:Record<PromiseDayState,string>={kept:'✓',broken:'×','corrected-kept':'↺','corrected-broken':'↺','no-record':'·',before:'—'};
export default function PromiseWeekProgress({week}:{week:PromiseWeek}){
 const s=usePaletteStyles(styles);
 const first=week.days[0],last=week.days[6];
 return <View style={s.panel} testID="promise-week-progress">
  <Text style={s.kicker}>YOUR SAVED RECORD</Text>
  <Text accessibilityRole="header" style={s.heading}>{week.sevenKept?'Seven recorded days kept':week.kept+' of 7 days recorded kept'}</Text>
  <Text style={s.copy}>{formatProjectDate(first.day)} – {formatProjectDate(last.day)}</Text>
  <View style={s.days}>{week.days.map(d=>{
   const kept=d.state==='kept',broken=d.state==='broken',corrected=d.state.startsWith('corrected');
   return <View key={d.day} accessible accessibilityLabel={formatProjectDate(d.day)+' · '+labels[d.state]+(d.recovered?' · recorded later':'')} style={s.day}>
    <Text style={s.date}>{Number(d.day.slice(-2))}</Text>
    <View style={[s.mark,kept&&s.kept,broken&&s.broken,corrected&&s.corrected]}><Text style={[s.symbol,kept&&s.keptInk,broken&&s.brokenInk,corrected&&s.correctedInk]}>{marks[d.state]}</Text></View>
   </View>;
  })}</View>
  <Text style={s.copy}>{week.broken} broken · {week.corrected} corrected · {week.unknown} no result saved{week.days.some(d=>d.state==='before')?' · '+week.days.filter(d=>d.state==='before').length+' before promise':''}</Text>
  {week.sevenKept&&<View style={s.milestone}><Text style={s.milestoneText}>X: “Still going. Hm. Not bad.”</Text></View>}
  <Text style={s.note}>Missing dates are not failures; corrected check-ins are separate. This is read-only, not a new Trust reward.</Text>
 </View>;
}
const styles=StyleSheet.create({
 panel:{backgroundColor:semantic.care.surface,borderColor:semantic.care.border,borderWidth:1,borderRadius:9,padding:10,gap:5},
 kicker:{fontWeight:'800',fontSize:11,color:semantic.care.ink,letterSpacing:.6},heading:{color:semantic.care.ink,fontSize:18,fontWeight:'800',lineHeight:23},copy:{fontSize:12,lineHeight:18,color:semantic.care.ink},note:{fontSize:12,lineHeight:18,color:blue.secondary},
 days:{flexDirection:'row',gap:3,marginVertical:5},day:{flex:1,minWidth:0,alignItems:'center',gap:3},date:{fontSize:11,color:blue.secondary,fontWeight:'700'},mark:{width:'100%',minHeight:29,justifyContent:'center',alignItems:'center',borderRadius:5,borderWidth:1,borderColor:semantic.muted.border,backgroundColor:semantic.muted.surface},symbol:{color:semantic.muted.ink,fontSize:16,lineHeight:20,fontWeight:'800'},
 kept:{backgroundColor:'#d1e9d3',borderColor:'#76977b'},keptInk:{color:'#24562e'},broken:{backgroundColor:semantic.deadline.surface,borderColor:semantic.deadline.border},brokenInk:{color:semantic.deadline.ink},corrected:{backgroundColor:semantic.prayer.surface,borderColor:semantic.prayer.border},correctedInk:{color:semantic.prayer.ink},
 milestone:{backgroundColor:semantic.pending.surface,borderWidth:1,borderColor:semantic.pending.border,borderRadius:6,padding:8},milestoneText:{fontSize:13,fontWeight:'800',color:semantic.pending.ink},
});
