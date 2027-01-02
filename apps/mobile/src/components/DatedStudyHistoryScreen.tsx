import {useEffect,useRef,useState,type ComponentRef} from 'react';
import {AppState,BackHandler,Platform,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {formatProjectDate,type HistoricalStudyDay,type HistoricalStudyRow} from '@foundation/core';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import BlueHourHeader from './BlueHourHeader';
import QuestArtBadge from './QuestArtBadge';

const PAGE=6;
function status(row:HistoricalStudyRow,day:string){
 if(!row.checked)return 'Unchecked in saved records';
 if(row.legacyCompletionDate)return 'Checked · legacy date uses planned day';
 if(row.completionDay===day)return 'Checked on this date';
 return (row.completionDay!>day?'Checked later · ':'Checked earlier · ')+formatProjectDate(row.completionDay!);
}
/** Private, bounded snapshot of existing study blocks. The source owner
 * and exact local bytes are checked before display and before any page or
 * card navigation. No check, task, reminder or reward control here. */
export default function DatedStudyHistoryScreen({owner,result,stale,onVerify,onOpenCard,onClose}:{
 owner:string;result:HistoricalStudyDay;stale:boolean;onVerify:()=>Promise<boolean>;onOpenCard:(id?:string)=>void;onClose:()=>void;
}){
 const s=usePaletteStyles(styles),buttons=usePaletteStyles(art);
 const [page,setPage]=useState(0),[busy,setBusy]=useState(false),[invalid,setInvalid]=useState(false);
 const live=useRef({stale,onVerify,onOpenCard,onClose});live.current={stale,onVerify,onOpenCard,onClose};
 const mounted=useRef(false),closed=useRef(false),lock=useRef(false),invalidRef=useRef(false),scroll=useRef<ComponentRef<typeof ScrollView>>(null);
 const invalidate=()=>{invalidRef.current=true;setInvalid(true);};
 const close=()=>{if(closed.current)return;closed.current=true;live.current.onClose();};
 useEffect(()=>{
  mounted.current=true;closed.current=false;
  const back=Platform.OS==='web'?null:BackHandler.addEventListener('hardwareBackPress',()=>{close();return true;});
  const sub=AppState.addEventListener('change',state=>{if(state!=='active')close();});
  const hidden=()=>{if(document.visibilityState==='hidden')close();};
  const key=(event:KeyboardEvent)=>{if(event.key==='Escape'&&!event.isComposing){event.preventDefault();close();}};
  const changed=(event:StorageEvent)=>{if(event.storageArea===window.localStorage&&(event.key===null||event.key==='@lifequest/project-cards/v1/'+owner))invalidate();};
  if(Platform.OS==='web'){document.addEventListener('visibilitychange',hidden);document.addEventListener('keydown',key,true);window.addEventListener('storage',changed);}
  return()=>{mounted.current=false;back?.remove();sub.remove();if(Platform.OS==='web'){document.removeEventListener('visibilitychange',hidden);document.removeEventListener('keydown',key,true);window.removeEventListener('storage',changed);}};
 },[owner]);
 async function checked(run:()=>void){
  if(lock.current||closed.current||live.current.stale||invalidRef.current)return;
  lock.current=true;setBusy(true);
  try{const ok=await live.current.onVerify();if(!mounted.current||closed.current)return;if(!ok||live.current.stale||invalidRef.current){invalidate();return;}run();}
  catch{if(mounted.current&&!closed.current)invalidate();}
  finally{lock.current=false;if(mounted.current&&!closed.current)setBusy(false);}
 }
 const action=(label:string,run:()=>void,disabled=false)=><Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled}} disabled={disabled} onPress={run} style={({pressed})=>[s.button,disabled&&s.disabled,pressed&&buttons.pressed]}><Text style={buttons.label}>{label}</Text></Pressable>;
 const pages=Math.ceil(result.rows.length/PAGE);
 return <View testID="dated-study-history-screen" style={s.root}>
  <BlueHourHeader title="Saved study" focusBack back={{label:'Close study day',visibleLabel:'← Chat',onPress:close}}/>
  <ScrollView ref={scroll} style={s.scroll} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
   {stale||invalid?<View style={s.warning}><Text style={s.heading} accessibilityRole="alert">Saved study or profile date changed</Text><Text style={s.copy}>Close this review. Reload Cards and ask again; no study records changed.</Text></View>:<>
    <View style={s.hero}><QuestArtBadge id="cards" tone={semantic.care}/><View style={s.flex}><Text style={s.kicker}>X · SAVED STUDY BLOCKS</Text><Text accessibilityRole="header" style={s.heroTitle}>Study on {formatProjectDate(result.day)}</Text><Text style={s.heroCopy}>The records currently saved on this device.</Text></View></View>
    <View style={s.metrics}><View style={s.credit}><Text style={s.creditTitle}>{result.creditedMinutes} min checked on this date</Text><Text style={s.creditCopy}>{result.checkedCount} checked {result.checkedCount===1?'block':'blocks'}</Text></View><View style={s.planned}><Text style={s.planTitle}>{result.plannedCount} planned {result.plannedCount===1?'block':'blocks'}</Text><Text style={s.planCopy}>{result.uncheckedPlannedCount} still unchecked in records</Text></View></View>
    <Text style={s.copy}>A check is counted on its recorded date, even when the original plan was earlier. Focus timers and self-reported time are separate. This is not a measure of everything you studied.</Text>
    {!result.rows.length?<View style={s.paper}><Text style={s.copy}>No matching saved study blocks for this date. That does not mean you did not study.</Text></View>:<>
     <Text accessibilityRole="header" style={s.heading}>Saved blocks · {result.rows.length}</Text>
     {result.rows.slice(page*PAGE,(page+1)*PAGE).map(row=>{
      const credited=row.completionDay===result.day,tone=credited?semantic.done:row.checked?semantic.care:row.linkedToAgenda?semantic.plan:semantic.muted;
      return <View key={JSON.stringify([row.cardId,row.sessionId])} style={[s.row,{backgroundColor:tone.surface,borderColor:tone.border}]}>
       <Text style={[s.small,{color:tone.ink}]}>{row.title} · {row.cardKind==='exam'?'Exam':'Project'} · {row.cardState==='active'?'Active':row.cardState==='completed'?'Completed':'Archived'}</Text>
       <Text style={[s.topic,{color:tone.ink}]}>{row.topic}</Text>
       <Text style={[s.detail,{color:tone.ink}]}>{row.minutes} min</Text>
       <Text style={[s.small,{color:tone.ink}]}>{status(row,result.day)}</Text>
       <Text style={[s.small,{color:tone.ink}]}>Planned {formatProjectDate(row.plannedDay)}</Text>
       <Text style={[s.small,{color:tone.ink}]}>{row.linkedToAgenda?'Linked to Agenda':'In Cards only'}</Text>
       {row.cardState!=='active'&&!row.checked&&<Text style={[s.small,{color:tone.ink}]}>Retained record · not active work</Text>}
       {row.cardState==='active'&&<Pressable accessibilityRole="button" accessibilityLabel={'Open card for '+row.topic+' · '+row.title} disabled={busy} accessibilityState={{disabled:busy}} onPress={()=>void checked(()=>live.current.onOpenCard(row.cardId))} style={s.link}><Text style={s.linkText}>Open card →</Text></Pressable>}
      </View>;
     })}
     {pages>1&&<View style={s.pager}>{action('Previous study blocks',()=>void checked(()=>{setPage(p=>p-1);scroll.current?.scrollTo({y:0,animated:false});}),busy||page===0)}<Text style={s.copy}>{page+1} / {pages}</Text>{action('Next study blocks',()=>void checked(()=>{setPage(p=>p+1);scroll.current?.scrollTo({y:0,animated:false});}),busy||page+1>=pages)}</View>}
    </>}
    <Text style={s.copy}>Card states and Agenda links are the current saved values, not reconstructed history.</Text>
    {action('Open Cards',()=>void checked(()=>live.current.onOpenCard()),busy)}
   </>}
  </ScrollView>
 </View>;
}
const styles=StyleSheet.create({
 root:{flex:1,minHeight:0,backgroundColor:blue.night},scroll:{flex:1},content:{padding:16,gap:12,paddingBottom:28},flex:{flex:1,minWidth:0},
 hero:{flexDirection:'row',alignItems:'center',gap:10,backgroundColor:semantic.care.surface,borderColor:semantic.care.border,borderWidth:1,borderRadius:12,padding:12},
 kicker:{fontSize:10,fontWeight:'800',letterSpacing:1,color:semantic.care.ink},heroTitle:{fontSize:22,lineHeight:28,fontWeight:'800',color:blue.ink},heroCopy:{fontSize:13,lineHeight:19,color:semantic.care.ink},
 metrics:{flexDirection:'row',gap:8},credit:{flex:1,minWidth:0,padding:10,gap:4,borderRadius:9,borderWidth:1,borderColor:semantic.done.border,backgroundColor:semantic.done.surface},
 planned:{flex:1,minWidth:0,padding:10,gap:4,borderRadius:9,borderWidth:1,borderColor:semantic.plan.border,backgroundColor:semantic.plan.surface},
 creditTitle:{fontSize:17,lineHeight:22,fontWeight:'800',color:semantic.done.ink},creditCopy:{fontSize:12,lineHeight:17,color:semantic.done.ink},
 planTitle:{fontSize:17,lineHeight:22,fontWeight:'800',color:semantic.plan.ink},planCopy:{fontSize:12,lineHeight:17,color:semantic.plan.ink},
 copy:{color:blue.cream,fontSize:13,lineHeight:19},heading:{color:blue.cream,fontSize:17,lineHeight:22,fontWeight:'800'},
 paper:{padding:12,borderRadius:9,backgroundColor:blue.tile,borderWidth:1,borderColor:blue.paperBorder},warning:{padding:12,borderRadius:9,backgroundColor:blue.tile,borderWidth:1,borderColor:blue.paperBorder,gap:8},
 row:{borderWidth:1,borderRadius:9,padding:11,gap:4},topic:{fontSize:16,lineHeight:21,fontWeight:'800'},detail:{fontSize:13,lineHeight:18,fontWeight:'700'},small:{fontSize:12,lineHeight:18},
 link:{minHeight:44,justifyContent:'center',alignSelf:'flex-start'},linkText:{fontSize:13,fontWeight:'800',color:semantic.paperLink},
 button:{...art.tile,minHeight:44,padding:8,justifyContent:'center',alignItems:'center'},disabled:{opacity:.5},pager:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:5}
});
