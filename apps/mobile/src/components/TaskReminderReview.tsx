import {useEffect,useRef,useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {formatProjectDate,reviewTaskReminderCandidates,type TaskContext,type UserState} from '@foundation/core';
import {visualSemantics as meaning} from '../theme/visualSemantics';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {usePaletteStyles} from '../theme/PlayerPalette';
import QuestArtBadge from './QuestArtBadge';

export type ReminderReviewReturn={limit:number;occurrenceId:string};
type Props={source?:{tasks:readonly TaskContext[];state:UserState;deviceAlert?:boolean|null};now:Date;zone:string;onSettings:()=>void;onOpenRecord?:(task:TaskContext,returnState:ReminderReviewReturn,guard:()=>boolean)=>Promise<boolean>;initialReview?:ReminderReviewReturn;onInitialReviewConsumed?:()=>void};
const PAGE=4;
export default function TaskReminderReview({source,now,zone,onSettings,onOpenRecord,initialReview,onInitialReviewConsumed}:Props){
 const [expanded,setExpanded]=useState(!!initialReview),[limit,setLimit]=useState(initialReview?.limit??PAGE);
 const [opening,setOpening]=useState<string|null>(null),[problem,setProblem]=useState<string|null>(null);
 const [lastOpened,setLastOpened]=useState(initialReview?.occurrenceId);
 const live=useRef({source,expanded,zone});live.current={source,expanded,zone};
 const serial=useRef(0),mounted=useRef(true),lock=useRef(false);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;++serial.current;};},[]);
 useEffect(()=>{if(initialReview)onInitialReviewConsumed?.();},[]);
 const open=async(id:string)=>{
  if(!onOpenRecord||lock.current||!source||!expanded)return;
  const matches=source.tasks.filter(task=>task.occurrence_id===id);
  if(matches.length!==1)return;
  const task=matches[0],bytes=JSON.stringify(task),owner=source.state.user_id,request=++serial.current;
  const current=()=>{const fresh=live.current.source;return mounted.current&&serial.current===request&&live.current.expanded&&live.current.zone===zone&&!!fresh&&fresh.state.user_id===owner&&fresh.tasks.filter(t=>t.occurrence_id===id).length===1&&fresh.tasks.some(t=>JSON.stringify(t)===bytes);};
  lock.current=true;setOpening(id);setProblem(null);
  try{const ok=await onOpenRecord(task,{limit,occurrenceId:id},current);if(!ok&&mounted.current&&serial.current===request)setProblem(id);}
  catch{if(mounted.current&&serial.current===request)setProblem(id);}
  finally{lock.current=false;if(mounted.current)setOpening(null);}
 };
 const styles=usePaletteStyles(base);
 const rows=expanded&&source?reviewTaskReminderCandidates(source.tasks,source.state,now):[];
 const planned=rows.reduce((n,row)=>n+row.beats.filter(b=>b.status==='planned').length,0);
 const duplicateKey=(row:{title:string;day:string})=>JSON.stringify([row.title,row.day]);
 const duplicates=new Map<string,number>();for(const row of rows){const key=duplicateKey(row);duplicates.set(key,(duplicates.get(key)??0)+1);}
 const clock=(at:Date)=>new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(at);
 const date=(at:Date)=>new Intl.DateTimeFormat('en-GB',{timeZone:zone,day:'numeric',month:'short'}).format(at);
 return <View style={styles.card} testID="agenda-task-reminders">
  <Pressable accessibilityRole="button" accessibilityLabel={expanded?'Hide task reminder review':'Review task reminders'} accessibilityState={{expanded}}
    onPress={()=>{++serial.current;setExpanded(v=>!v);setLimit(PAGE);setProblem(null);setLastOpened(undefined);}} style={styles.headingRow}>
   <QuestArtBadge id="agenda" tone={meaning.plan} compact inset/>
   <View style={styles.grow}><Text style={styles.heading}>Task reminders</Text><Text style={styles.copy}>{!source?'Plan not available yet':source.deviceAlert===null?'Checking device alert categories':source.deviceAlert===false?'Task phone alerts paused on this device':source.state.nags_enabled===false?'X reminders off · review planned times':'See start times and check-ins'}</Text></View>
   <Text accessible={false} style={styles.heading}>{expanded?'−':'+'}</Text>
  </Pressable>
  {expanded&&<View style={styles.details}>
   <Text style={styles.copy}>Today and the next six days · {zone}. This shows the reminder plan, not confirmed phone delivery. Study and private care alerts are separate.</Text>
   {!source?<Text style={styles.copy}>Refresh Agenda to check the saved plan safely.</Text>:<>
    <Text style={styles.summary} accessibilityLiveRegion="polite">{planned} upcoming {planned===1?'alert':'alerts'} allowed by saved settings</Text>
    {!rows.length&&<Text style={styles.copy}>No remaining timed task reminders in this window. Untimed and completed tasks do not have upcoming alarms.</Text>}
    {rows.slice(0,limit).map((row,index)=><View key={row.occurrenceId} style={styles.row} testID={'task-reminder-review-'+row.occurrenceId}>
      <Text style={styles.title}>{row.title}</Text><Text style={styles.copy}>{formatProjectDate(row.day)}{(duplicates.get(duplicateKey(row))??0)>1?' · Entry '+(index+1):''}{lastOpened===row.occurrenceId?' · Last opened':''}</Text>
      {row.needsClock?<Text style={styles.warning}>Time needs review · no alert</Text>:row.beats.map(beat=><View key={beat.beat} style={styles.beat}><Text style={styles.copy}>{beat.beat===1?'Start':'Check-in'} · {date(beat.at)} · {clock(beat.at)}</Text><Text style={beat.status==='planned'?styles.allowed:styles.warning}>{beat.status==='planned'?'Planned':beat.status==='quiet'?'Quiet hours':(source.deviceAlert===false?'Device category paused':source.deviceAlert===null?'Category not verified':'Reminders off')}</Text></View>)}
      {onOpenRecord&&<Pressable accessibilityRole="button" accessibilityLabel={'Open saved task: '+row.title+' · '+formatProjectDate(row.day)+' · entry '+(index+1)} accessibilityState={{disabled:!!opening,busy:opening===row.occurrenceId}} disabled={!!opening} onPress={()=>void open(row.occurrenceId)} style={[styles.open,opening&&styles.disabled]}><Text style={styles.openText}>{opening===row.occurrenceId?'Checking saved task…':'Open saved task ›'}</Text></Pressable>}
      {problem===row.occurrenceId&&<Text accessibilityRole="alert" style={styles.warning}>Could not verify the same saved task. Refresh Agenda before opening it again. Nothing changed.</Text>}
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
 open:{minHeight:44,minWidth:44,justifyContent:'center',alignSelf:'flex-start',paddingHorizontal:6},openText:{color:meaning.plan.ink,fontSize:13,fontWeight:'800',textDecorationLine:'underline'},disabled:{opacity:.55},
 secondary:{minHeight:44,alignItems:'center',justifyContent:'center',borderWidth:1,borderRadius:8,borderColor:meaning.plan.border}
});
