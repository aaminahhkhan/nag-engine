import {useEffect,useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {formatProjectDate,profileDayKey,type WeeklyAgendaConflictReview,type AgendaConflict} from '@foundation/core';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import {usePaletteStyles} from '../theme/PlayerPalette';
import CompleteClashDetails from './CompleteClashDetails';

type Props={review:WeeklyAgendaConflictReview|null;stale:boolean;busy:boolean;ready:boolean;zone:string;today:string;check:()=>void;back:()=>void;openDate:(day:string)=>void};
const plural=(n:number,s:string)=>n+' '+s+(n===1?'':'s');
const clock=(iso:string,zone:string)=>new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(iso));
const shortDate=(day:string)=>new Intl.DateTimeFormat('en-GB',{timeZone:'UTC',weekday:'short',day:'numeric',month:'short'}).format(new Date(day+'T00:00:00Z'));
const sourceLabel=(s:AgendaConflict['first']['source'])=>s==='task'?'Task':s==='routine'?'Routine':s==='study'?'Study':s==='private'?'Private reminder':'Protected time';
function range(start:string,end:string,day:string,zone:string){
 return clock(start,zone)+' – '+clock(end,zone)+(profileDayKey(new Date(end),zone)!==day?' next day':'');
}
export default function WeeklyAgendaConflicts({review,stale,busy,ready,zone,today,check,back,openDate}:Props){
 const styles=usePaletteStyles(layout),buttons=usePaletteStyles(art);
 const [expanded,setExpanded]=useState<string|null>(null);
 useEffect(()=>{setExpanded(null);},[review?.checkedAt,review?.today,review?.zone,stale]);
 const action=(label:string,onPress:()=>void,primary=false,disabled=false)=><Pressable accessibilityRole="button" accessibilityState={{disabled:busy||disabled}} disabled={busy||disabled}
   onPress={onPress} style={({pressed})=>[primary?buttons.primary:buttons.tile,styles.action,(busy||disabled)&&styles.disabled,pressed&&buttons.pressed]}><Text style={buttons.label}>{label}</Text></Pressable>;
 return <View style={styles.panel} testID="weekly-agenda-conflicts">
  <View style={styles.intro}>
   <Text style={styles.eyebrow}>YOUR NEXT 7 DAYS</Text>
   <Text accessibilityRole="header" style={styles.title}>Schedule clashes</Text>
   <Text style={styles.copy}>Check the remaining time today and the following six dates in {zone}. Some overlaps may be intentional. Nothing is moved or scheduled.</Text>
  </View>
  {!review?<View style={styles.summary}><Text style={styles.copy}>X checks your saved timed tasks, routines, study, protected time and private reminders together. Untimed work and deadlines are not time reservations.</Text>{action(busy?'Checking saved times…':'Check next seven days',check,true,!ready)}{!ready&&<Text style={styles.copy}>Wait for Agenda and private plans to be verified.</Text>}</View>:
   stale?<View style={styles.warning}><Text accessibilityRole="alert" style={styles.warningText}>Saved data or your calendar changed. Check all seven dates again before relying on the review.</Text>{action('Check seven days again',check,true,!ready)}</View>:
   <>
    <View style={[styles.summary,review.conflictDays>0?styles.issueSummary:review.uncertainDays>0?styles.unknownSummary:styles.clearSummary]} testID="weekly-conflict-summary">
     <Text accessibilityRole="header" style={[styles.count,review.conflictDays>0?styles.issueInk:review.uncertainDays>0?styles.unknownInk:styles.clearInk]}>{review.conflictDays===0?(review.uncertainDays?'Some dates need checking':'No known clashes'):plural(review.conflictDays,'date')+' with overlaps'}</Text>
     {!!review.uncertainDays&&<Text style={styles.unknownInk}>{plural(review.uncertainDays,'date')} {review.uncertainDays===1?'needs':'need'} more checking. Other overlaps may exist.</Text>}
     <Text style={styles.copy}>Seven saved dates checked together. Counts refer to dates, not unique conflicts across midnight. No claim about unsaved plans or free time.</Text>
    </View>
    {review.days.map(entry=>{
     const r='review'in entry?entry.review:null,uncertain=!r||r.needsDetails.length>0,hasClashes=!!r?.pairCount,isOpen=expanded===entry.day;
     const label=hasClashes?plural(r!.pairCount,'overlapping pair')+(uncertain?' · needs details':''):uncertain?'Needs checking':'No known overlaps';
     return <View key={entry.day} style={styles.day} testID={'weekly-conflict-day-'+entry.day}>
      <Pressable accessibilityRole="button" accessibilityLabel={'Review '+formatProjectDate(entry.day)+' schedule clashes'} aria-expanded={isOpen} accessibilityState={{expanded:isOpen}}
       onPress={()=>setExpanded(old=>old===entry.day?null:entry.day)} style={[styles.dayHead,isOpen&&styles.dayOpen]}>
       <View style={styles.grow}><Text style={styles.date}>{shortDate(entry.day)}{entry.day===today?' · Today':''}</Text><Text style={[styles.status,hasClashes?styles.issueInk:uncertain?styles.unknownInk:styles.clearInk]}>{label}</Text></View>
       <Text style={styles.date}>{isOpen?'−':'+'}</Text>
      </Pressable>
      {isOpen&&<View style={styles.detail}>
       {r?<><Text style={styles.copy}>{plural(r.timedCount,'timed commitment')} checked for this date.</Text>
        {r.pairCount<=r.conflicts.length&&r.conflicts.map(pair=><View key={JSON.stringify([pair.first.id,pair.second.id])} style={styles.pair}>
          <Text style={styles.issueInk}>{range(pair.startAt,pair.endAt,entry.day,zone)} · same time</Text>
          <Text style={styles.date}>{pair.first.title}</Text>{pair.first.source!=='private'&&<Text style={styles.copy}>{sourceLabel(pair.first.source)}</Text>}
          <Text style={styles.date}>{pair.second.title}</Text>{pair.second.source!=='private'&&<Text style={styles.copy}>{sourceLabel(pair.second.source)}</Text>}
        </View>)}
        {r.pairCount>r.conflicts.length&&<CompleteClashDetails key={r.checkedAt+entry.day+'pairs'} review={r} mode="pairs"/>}
        {r.needsDetails.length>10?<CompleteClashDetails key={r.checkedAt+entry.day+'missing'} review={r} mode="missing"/>:!!r.needsDetails.length&&<View style={styles.warning}><Text style={styles.warningText}>Missing time or length</Text>{r.needsDetails.slice(0,10).map(item=><Text key={item.id} style={styles.copy}>{item.title}</Text>)}{r.needsDetails.length>10&&<Text style={styles.copy}>And {r.needsDetails.length-10} more.</Text>}</View>}
       </>:<Text style={styles.warningText}>{'error'in entry?entry.error:''}</Text>}
       {action('Open '+formatProjectDate(entry.day)+' in Agenda',()=>openDate(entry.day),true,!ready)}
      </View>}
     </View>;
    })}
    <Text testID="weekly-conflict-footnote" style={styles.footnote}>Checked at {clock(review.checkedAt,zone)}. Private reminder times are one-minute check points, not treatment duration or proof of taking anything.</Text>
    {action('Check seven days again',check,false,!ready)}
   </>}
  {action('Back to day review',back)}
 </View>;
}
const layout=StyleSheet.create({
 panel:{gap:10},intro:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:12,padding:14,gap:6},
 eyebrow:{fontSize:11,fontWeight:'800',letterSpacing:1,color:blue.secondary},title:{fontSize:23,fontWeight:'800',color:blue.ink,lineHeight:29},
 copy:{fontSize:13,lineHeight:18,color:blue.secondary},summary:{padding:12,borderRadius:10,borderWidth:1,borderColor:blue.paperBorder,backgroundColor:blue.paper,gap:8},
 issueSummary:{backgroundColor:semantic.deadline.surface,borderColor:semantic.deadline.border},unknownSummary:{backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border},
 clearSummary:{backgroundColor:semantic.care.surface,borderColor:semantic.care.border},count:{fontSize:24,lineHeight:30,fontWeight:'800'},
 issueInk:{color:semantic.deadline.ink,fontWeight:'800'},unknownInk:{color:semantic.pending.ink,fontWeight:'800'},clearInk:{color:semantic.care.ink,fontWeight:'800'},
 warning:{borderRadius:8,padding:10,gap:6,borderWidth:1,borderColor:semantic.pending.border,backgroundColor:semantic.pending.surface},warningText:{color:semantic.pending.ink,fontWeight:'700',fontSize:13,lineHeight:19},
 day:{borderRadius:10,borderWidth:1,borderColor:blue.paperBorder,backgroundColor:blue.paper,overflow:'hidden'},
 dayHead:{minHeight:54,paddingHorizontal:12,paddingVertical:7,flexDirection:'row',alignItems:'center',gap:8},dayOpen:{backgroundColor:semantic.plan.surface},
 grow:{flex:1,gap:3},date:{fontSize:14,lineHeight:19,fontWeight:'800',color:blue.ink},status:{fontSize:12,lineHeight:16},
 detail:{padding:10,gap:8},pair:{backgroundColor:semantic.deadline.surface,borderRadius:7,padding:9,gap:3,borderWidth:1,borderColor:semantic.deadline.border},
 footnote:{fontSize:13,lineHeight:18,color:blue.ink,backgroundColor:blue.paper,padding:10,borderRadius:8,borderWidth:1,borderColor:blue.paperBorder},
 action:{minHeight:44,justifyContent:'center',paddingVertical:8,paddingHorizontal:9},disabled:{opacity:.55},
});
