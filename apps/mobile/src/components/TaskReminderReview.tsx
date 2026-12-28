import {useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {formatProjectDate,reviewTaskReminderCandidates,type TaskContext,type UserState} from '@foundation/core';
import {visualSemantics as meaning} from '../theme/visualSemantics';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {usePaletteStyles} from '../theme/PlayerPalette';
import QuestArtBadge from './QuestArtBadge';

type Props={source?:{tasks:readonly TaskContext[];state:UserState;deviceAlert?:boolean|null};now:Date;zone:string;onSettings:()=>void};
const PAGE=4;
export default function TaskReminderReview({source,now,zone,onSettings}:Props){
 const [expanded,setExpanded]=useState(false),[limit,setLimit]=useState(PAGE);
 const styles=usePaletteStyles(base);
 const rows=expanded&&source?reviewTaskReminderCandidates(source.tasks,source.state,now):[];
 const planned=rows.reduce((n,row)=>n+row.beats.filter(b=>b.status==='planned').length,0);
 const clock=(at:Date)=>new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(at);
 const date=(at:Date)=>new Intl.DateTimeFormat('en-GB',{timeZone:zone,day:'numeric',month:'short'}).format(at);
 return <View style={styles.card} testID="agenda-task-reminders">
  <Pressable accessibilityRole="button" accessibilityLabel={expanded?'Hide task reminder review':'Review task reminders'} accessibilityState={{expanded}}
    onPress={()=>{setExpanded(v=>!v);setLimit(PAGE);}} style={styles.headingRow}>
   <QuestArtBadge id="agenda" tone={meaning.plan} compact inset/>
   <View style={styles.grow}><Text style={styles.heading}>Task reminders</Text><Text style={styles.copy}>{!source?'Plan not available yet':source.deviceAlert===null?'Checking device alert categories':source.deviceAlert===false?'Task phone alerts paused on this device':source.state.nags_enabled===false?'X reminders off · review planned times':'See start times and check-ins'}</Text></View>
   <Text accessible={false} style={styles.heading}>{expanded?'−':'+'}</Text>
  </Pressable>
  {expanded&&<View style={styles.details}>
   <Text style={styles.copy}>Today and the next six days · {zone}. This shows the reminder plan, not confirmed phone delivery. Study and private care alerts are separate.</Text>
   {!source?<Text style={styles.copy}>Refresh Agenda to check the saved plan safely.</Text>:<>
    <Text style={styles.summary} accessibilityLiveRegion="polite">{planned} upcoming {planned===1?'alert':'alerts'} allowed by saved settings</Text>
    {!rows.length&&<Text style={styles.copy}>No remaining timed task reminders in this window. Untimed and completed tasks do not have upcoming alarms.</Text>}
    {rows.slice(0,limit).map(row=><View key={row.occurrenceId} style={styles.row} testID={'task-reminder-review-'+row.occurrenceId}>
      <Text style={styles.title}>{row.title}</Text><Text style={styles.copy}>{formatProjectDate(row.day)}</Text>
      {row.needsClock?<Text style={styles.warning}>Time needs review · no alert</Text>:row.beats.map(beat=><View key={beat.beat} style={styles.beat}><Text style={styles.copy}>{beat.beat===1?'Start':'Check-in'} · {date(beat.at)} · {clock(beat.at)}</Text><Text style={beat.status==='planned'?styles.allowed:styles.warning}>{beat.status==='planned'?'Planned':beat.status==='quiet'?'Quiet hours':(source.deviceAlert===false?'Device category paused':source.deviceAlert===null?'Category not verified':'Reminders off')}</Text></View>)}
    </View>)}
    {rows.length>limit&&<Pressable accessibilityRole="button" onPress={()=>setLimit(v=>v+PAGE)} style={styles.secondary}><Text style={styles.heading}>Show more ({rows.length-limit})</Text></Pressable>}
   </>}
   <Pressable accessibilityRole="button" accessibilityLabel="Open reminder settings" onPress={onSettings} style={styles.primary}><Text style={styles.primaryText}>Reminder settings</Text></Pressable>
  </View>}
 </View>;
}
const base=StyleSheet.create({
 card:{borderWidth:1,borderRadius:10,backgroundColor:meaning.plan.surface,borderColor:meaning.plan.border,padding:9,gap:8},
 headingRow:{minHeight:44,flexDirection:'row',alignItems:'center',gap:8},grow:{flex:1,minWidth:0},
 heading:{fontSize:14,fontWeight:'800',color:meaning.plan.ink},copy:{fontSize:12,lineHeight:17,color:meaning.plan.ink},
 details:{gap:8},summary:{fontWeight:'800',fontSize:13,lineHeight:18,color:meaning.plan.ink},
 row:{padding:9,gap:3,borderRadius:8,backgroundColor:'#f7f6f0',borderWidth:1,borderColor:meaning.plan.border},title:{fontSize:14,fontWeight:'800',color:meaning.plan.ink},
 beat:{gap:2,flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',alignItems:'center'},
 allowed:{fontSize:12,lineHeight:17,fontWeight:'800',color:meaning.care.ink},warning:{fontSize:12,lineHeight:17,fontWeight:'800',color:meaning.pending.ink},
 primary:{...art.tile,minHeight:44,alignItems:'center',justifyContent:'center',padding:8},primaryText:{...art.label,textAlign:'center',fontSize:13},
 secondary:{minHeight:44,alignItems:'center',justifyContent:'center',borderWidth:1,borderRadius:8,borderColor:meaning.plan.border}
});
