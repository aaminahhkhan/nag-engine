import {useRef,type ComponentRef} from 'react';
import {Platform,Pressable,StyleSheet,Text,View,type ViewProps} from 'react-native';
import {formatProjectDate,type LocalProgress,type ProgressDay} from '@foundation/core';
import QuestArtBadge from './QuestArtBadge';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import {usePaletteStyles} from '../theme/PlayerPalette';

type Props={
 days:readonly ProgressDay[];
 localByDay:ReadonlyMap<string,LocalProgress>;
 studyReady:boolean;
 today:string;
 selectedDate?:string;
 onSelectDate:(day:string)=>void;
 onOpenDay:(day:string)=>void;
 onToday:()=>void;
};

/** A date navigator over the already verified journal snapshot, not a new
 * source of truth. Scales are fixed across the selected period, not each page.
 * Unlogged minutes are not represented as an assertion of no study. */
export default function ProgressCalendar({days,localByDay,studyReady,today,selectedDate,onSelectDate,onOpenDay,onToday}:Props){
 const s=usePaletteStyles(styles),b=usePaletteStyles(buttons);
 const dateRefs=useRef<Record<string,ComponentRef<typeof Pressable>|null>>({});
 const selection=selectedDate&&days.some(d=>d.day===selectedDate)?selectedDate:today;
 const pageSize=7;
 const index=Math.max(0,days.findIndex(row=>row.day===selection));
 const from=Math.max(0,days.length-pageSize*(Math.floor((days.length-1-index)/pageSize)+1));
 const end=days.length-pageSize*Math.floor((days.length-1-index)/pageSize);
 const week=days.slice(from,end),selected=days[index];
 if(!selected||!week.length)return null;
 const selectedLocal=localByDay.get(selected.day);
 const maxTasks=Math.max(1,...days.map(d=>d.done+d.pending+d.skipped));
 const maxStudy=Math.max(1,...days.map(d=>localByDay.get(d.day)?.studyMinutes??0));
 const taskLabel=(d:ProgressDay)=>d.done+d.pending+d.skipped?d.done+' checked, '+d.pending+' left open, '+d.skipped+' skipped':'No saved Agenda entries';
 const studyLabel=(d:ProgressDay)=>!studyReady?'Study records unavailable':(localByDay.get(d.day)?.studyMinutes??0)>0?localByDay.get(d.day)!.studyMinutes+' min study logged':localByDay.get(d.day)?.reportedStudyMinutes?'No checked study minutes':'No study minutes logged';
 const reportedLabel=(d:ProgressDay)=>studyReady&&localByDay.get(d.day)?.reportedStudyMinutes?localByDay.get(d.day)!.reportedStudyMinutes+' min self-reported study · separate':'';
 const anyReported=studyReady&&days.some(d=>!!localByDay.get(d.day)?.reportedStudyMinutes);
 type KeyEvent=Parameters<NonNullable<ViewProps['onKeyDown']>>[0];
 const dateKeyDown=(event:KeyEvent,day:string)=>{
  if(!('key' in event))return;
  const at=week.findIndex(row=>row.day===day),key=event.key;
  if(at<0)return;
  // A radio group has one tab stop. Arrow keys move among the displayed
  // dates; the explicit earlier/later buttons handle paging.
  const next=key==='ArrowRight'||key==='ArrowDown'?(at+1)%week.length:key==='ArrowLeft'||key==='ArrowUp'?(at+week.length-1)%week.length:key==='Home'?0:key==='End'?week.length-1:key===' '||key==='Spacebar'||key==='Enter'?at:-1;
  if(next<0)return;event.preventDefault();event.stopPropagation();
  const target=week[next].day;onSelectDate(target);
  (dateRefs.current[target] as unknown as {focus?:(options?:{preventScroll?:boolean})=>void}|null)?.focus?.({preventScroll:true});
 };
 const movePage=(direction:-1|1)=>{
  const next=direction===-1?from-1:Math.min(days.length-1,end+pageSize-1);
  if(next>=0&&next<days.length)onSelectDate(days[next].day);
 };
 return <View style={s.card} testID="progress-calendar">
  <View style={s.titleRow}><QuestArtBadge id="progress" tone={semantic.plan}/><View style={s.titleText}><Text accessibilityRole="header" style={s.title}>Your activity</Text><Text style={s.copy}>See what you recorded, one day at a time.</Text></View></View>
  <View style={s.controls}>
   <Pressable accessibilityRole="button" accessibilityLabel="Earlier activity dates" accessibilityState={{disabled:from===0}} disabled={from===0} onPress={()=>movePage(-1)} style={({pressed})=>[s.arrow,from===0&&s.disabled,pressed&&b.pressed]}><Text style={b.label}>‹</Text></Pressable>
   <Text style={s.range}>{(week[0].day.slice(0,4)===week[week.length-1].day.slice(0,4)?formatProjectDate(week[0].day).replace(/ \d{4}$/,''):formatProjectDate(week[0].day))} – {formatProjectDate(week[week.length-1].day)}</Text>
   <Pressable accessibilityRole="button" accessibilityLabel="Later activity dates" accessibilityState={{disabled:end===days.length}} disabled={end===days.length} onPress={()=>movePage(1)} style={({pressed})=>[s.arrow,end===days.length&&s.disabled,pressed&&b.pressed]}><Text style={b.label}>›</Text></Pressable>
  </View>
  <View style={s.legend}><Text style={s.legendText}><Text style={s.checkedText}>■ </Text>Checked</Text><Text style={s.legendText}><Text style={s.openText}>■ </Text>Left open</Text><Text style={s.legendText}><Text style={s.skippedText}>■ </Text>Skipped</Text>{studyReady&&<Text style={s.legendText}><Text style={s.studyText}>■ </Text>Study logged</Text>}{anyReported&&<Text style={s.legendText}><Text style={s.reportedText}>● </Text>Self-reported</Text>}</View>
  <View style={s.grid} accessibilityRole="radiogroup" accessibilityLabel="Activity dates">
   {week.map(d=>{
    const chosen=d.day===selected.day,minutes=studyReady?localByDay.get(d.day)?.studyMinutes??0:0;
    return <Pressable key={d.day} ref={node=>{if(node)dateRefs.current[d.day]=node;else delete dateRefs.current[d.day];}} accessibilityRole="radio" accessibilityLabel={formatProjectDate(d.day)+': '+taskLabel(d)+'; '+studyLabel(d)+(reportedLabel(d)?'; '+reportedLabel(d):'')} accessibilityState={{checked:chosen}} aria-checked={chosen} testID={'progress-calendar-date-'+d.day} {...(Platform.OS==='web'?{tabIndex:chosen?0:-1,onKeyDown:(event:KeyEvent)=>dateKeyDown(event,d.day)}:{})} onPress={()=>onSelectDate(d.day)} style={({pressed})=>[s.day,chosen&&s.chosen,pressed&&b.pressed]}>
     <Text style={[s.dayLabel,chosen&&s.chosenLabel]}>{d.day===today?'Today':formatProjectDate(d.day).replace(/ \d{4}$/,'')}</Text>
     <View accessible={false} importantForAccessibility="no" style={s.track}>
      {!!d.done&&<View style={[s.checked,{width:d.done/maxTasks*100+'%'} as const]}/>}
      {!!d.pending&&<View style={[s.open,{width:d.pending/maxTasks*100+'%'} as const]}/>}
      {!!d.skipped&&<View style={[s.skipped,{width:d.skipped/maxTasks*100+'%'} as const]}/>}
     </View>
     {studyReady&&<View accessible={false} importantForAccessibility="no" style={s.track}>{!!minutes&&<View style={[s.study,{width:minutes/maxStudy*100+'%'} as const]}/>}</View>}{!!reportedLabel(d)&&<View accessible={false} importantForAccessibility="no" style={s.reportedDot}/>}
    </Pressable>;
   })}
  </View>
  <View style={s.detail} testID="progress-calendar-selection" accessibilityLiveRegion="polite">
   <Text style={s.detailDate}>{formatProjectDate(selected.day)}{selected.day===today?' · Today':''}</Text>
   <Text style={s.detailText}>{taskLabel(selected)}</Text>
   <Text style={s.detailText}>{studyLabel(selected)}</Text>
   {!!reportedLabel(selected)&&<Text style={s.detailText}>{reportedLabel(selected)}</Text>}{studyReady&&!!selectedLocal?.focusTimerMinutes&&<Text style={s.detailText}>{selectedLocal.focusTimerMinutes} min finished timer · separate from study</Text>}
   <Pressable accessibilityRole="button" accessibilityLabel={selected.day===today?'See today in day by day':'Open saved records for '+formatProjectDate(selected.day)} onPress={()=>selected.day===today?onToday():onOpenDay(selected.day)} style={({pressed})=>[s.cta,pressed&&b.pressed]}><Text style={b.label}>{selected.day===today?'See day by day':'Open saved records'}</Text></Pressable>
  </View>
  <Text style={s.copy}>{studyReady?'Top bar: tasks. Bottom bar: logged study.':'Bars show verified task records; study records unavailable.'} Empty dates do not mean you missed work.</Text>
 </View>;
}
const styles=StyleSheet.create({
 card:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:12,padding:12,gap:8},
 titleRow:{flexDirection:'row',alignItems:'center',gap:9},titleText:{flex:1,minWidth:0},title:{color:blue.ink,fontSize:19,fontWeight:'800'},copy:{color:blue.secondary,fontSize:12,lineHeight:17},
 controls:{flexDirection:'row',alignItems:'center',gap:6},arrow:{...buttons.tile,width:48,height:48,alignItems:'center',justifyContent:'center'},disabled:{opacity:.45},range:{color:blue.ink,fontSize:13,fontWeight:'800',flex:1,textAlign:'center'},
 legend:{flexDirection:'row',flexWrap:'wrap',gap:8},legendText:{color:blue.ink,fontSize:12,fontWeight:'600'},checkedText:{color:'#387653'},openText:{color:'#99651e'},skippedText:{color:'#785d8a'},studyText:{color:'#316c87'},reportedText:{color:'#99651e'},reportedDot:{width:7,height:7,borderRadius:4,backgroundColor:'#99651e',alignSelf:'center'},
 grid:{flexDirection:'row',flexWrap:'wrap',gap:6},day:{flexBasis:'23%',flexGrow:1,minWidth:44,maxWidth:'24%',minHeight:58,justifyContent:'center',gap:5,padding:6,borderRadius:8,borderWidth:1,borderColor:blue.paperBorder,backgroundColor:'#fffaf0'},chosen:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.ink,borderWidth:2,padding:5},dayLabel:{color:blue.ink,fontSize:11,fontWeight:'700',textAlign:'center'},chosenLabel:{color:semantic.plan.ink,fontWeight:'800'},
 track:{borderRadius:3,height:7,backgroundColor:'#e6dfd2',flexDirection:'row',overflow:'hidden'},checked:{backgroundColor:'#387653',height:'100%'},open:{backgroundColor:'#99651e',height:'100%'},skipped:{backgroundColor:'#785d8a',height:'100%'},study:{backgroundColor:'#316c87',height:'100%'},
 detail:{borderRadius:9,borderWidth:1,borderColor:semantic.plan.border,backgroundColor:semantic.plan.surface,padding:10,gap:5},detailDate:{fontSize:15,color:semantic.plan.ink,fontWeight:'800'},detailText:{color:semantic.plan.ink,fontSize:13,lineHeight:18},cta:{...buttons.tile,minHeight:44,alignItems:'center',justifyContent:'center',marginTop:3,paddingHorizontal:8},
});
