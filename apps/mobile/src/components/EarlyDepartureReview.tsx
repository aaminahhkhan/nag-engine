import {useEffect,useRef,useState} from 'react';
import {StyleSheet,Text,View} from 'react-native';
import {earlyDepartureCandidates,departureChoices,type EarlyDepartureSeed,type ProtectedTime,type ReportedDeparturePlace} from '@foundation/core';
import {StudyAction} from './StudySessionForm';
import {theme} from '../theme/theme';

/** Only shown after an actual leaving check-in. One explicit, exact review;
 * never ends another window, changes the recurrence, or marks a task done. */
export default function EarlyDepartureReview({owner,day,zone,at,place,rows,ready,active,onSave,onSaved}: {
 owner:string;day:string;zone:string;at:number;place?:ReportedDeparturePlace;rows:ProtectedTime[];ready:boolean;active:boolean;
 onSave:(seed:EarlyDepartureSeed,guard:()=>boolean)=>Promise<boolean>;onSaved:(title:string)=>void;
}){
 const [selected,setSelected]=useState<EarlyDepartureSeed|null>(null),[saving,setSaving]=useState(false),[error,setError]=useState('');
 const alive=useRef(true),lock=useRef(false),scope=useRef({owner,day,zone,at,rows,active});scope.current={owner,day,zone,at,rows,active};
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 const candidates=ready?departureChoices(earlyDepartureCandidates(rows,day,zone,at),place):[];
 const stillCurrent=(seed:EarlyDepartureSeed)=>alive.current&&scope.current.active&&scope.current.owner===seed.owner&&scope.current.day===seed.day&&scope.current.zone===seed.zone&&scope.current.at===seed.checkedInAt&&scope.current.rows===seed.rows;
 const stamp=(value:string)=>new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(value));
 const save=async()=>{
   const seed=selected;if(!seed||lock.current||!ready)return;
   if(!stillCurrent(seed)){setError('The saved window changed. Cancel this review and ask X again.');return;}
   lock.current=true;setSaving(true);setError('');
   try{
    const ok=await onSave(seed,()=>stillCurrent(seed));
    if(!alive.current)return;
    if(ok){setSelected(null);onSaved(seed.candidate.source.title);}else setError('I couldn’t verify that exact finish time. Nothing was changed. Start a fresh leaving check-in.');
   }catch{if(alive.current)setError('The finish time could not be saved. Your regular schedule is unchanged.');}
   finally{lock.current=false;if(alive.current)setSaving(false);}
 };
 if(!selected&&!candidates.length&&!error)return null;
 return <View testID="early-departure-review" style={styles.box}>
   <Text accessibilityRole="header" style={styles.title}>{selected?'Review early finish':'Leaving a saved window early?'}</Text>
   {selected?<>
     <Text style={styles.note}>{selected.candidate.source.title} · {selected.candidate.date}</Text>
     <Text style={styles.note}>Scheduled: {stamp(selected.candidate.startsAt)} – {stamp(selected.candidate.plannedEndsAt)}</Text>
     <Text style={styles.strong}>Finish at {stamp(selected.candidate.endedAt)} for this date only.</Text>
     <Text style={styles.note}>Future days keep their usual times. Your travel and rest still come first.</Text>
     {!stillCurrent(selected)&&!saving&&<Text accessibilityRole="alert" style={styles.error}>The saved window or calendar changed. Open a fresh leaving check-in.</Text>}
     <View style={styles.row}><StudyAction label="Confirm early finish" disabled={saving||!ready||!stillCurrent(selected)} onPress={()=>void save()}/><StudyAction label="Keep original time" disabled={saving} onPress={()=>{setSelected(null);setError('');}}/></View>
   </>:<>
     <Text style={styles.note}>If you really left, choose the one window to finish. Nothing changes until you confirm.</Text>
     {candidates.map((candidate,index)=><View key={candidate.source.id+':'+candidate.date} style={styles.option}><Text style={styles.strong}>{candidate.source.title}{candidates.length>1?' · window '+(index+1):''}</Text><Text style={styles.note}>{candidate.date} · {stamp(candidate.startsAt)} – {stamp(candidate.plannedEndsAt)}</Text><StudyAction label="Review early finish" accessibilityLabel={'Review early finish: '+candidate.source.title+' · '+candidate.date+' · '+stamp(candidate.startsAt)+'–'+stamp(candidate.plannedEndsAt)+(candidates.length>1?' · window '+(index+1):'')} onPress={()=>{setError('');setSelected({owner,day,zone,checkedInAt:at,rows,candidate});}}/></View>)}
   </>}
   {!!error&&<Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
 </View>;
}
const styles=StyleSheet.create({box:{gap:8,padding:10,borderRadius:10,borderWidth:1,borderColor:theme.colors.border,backgroundColor:theme.colors.surface},title:{color:theme.colors.textPrimary,fontWeight:'800',fontSize:16},strong:{color:theme.colors.textPrimary,fontWeight:'700',fontSize:14,lineHeight:20},note:{color:theme.colors.textSecondary,fontSize:13,lineHeight:19},option:{gap:5,padding:8,borderRadius:8,borderWidth:1,borderColor:theme.colors.border},row:{gap:8,flexDirection:'row',flexWrap:'wrap'},error:{color:theme.colors.errorText,fontSize:13,lineHeight:18}});
