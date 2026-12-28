import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {BackHandler,Platform,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {applyMemoryManagement,formatProjectDate,memoryNoteStatus,profileDayKey,verifyMemoryManagement,type MemoryManagementSeed} from '@foundation/core';
import type {usePlannerMemory} from '../lib/usePlannerMemory';
import type {MemoryLeaveGuard} from './MemoryScreen';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import BlueHourHeader from './BlueHourHeader';

const categories={study:'Study',routine:'Routine',rest:'Rest',personal:'Personal'} as const;
const statuses={chat:'Chat on',private:'Chat off',expired:'Expired',unavailable:'Date needs review'} as const;
export default function MemoryManagementReview({seed,memory,owner,day,zone,onBack,onSaved,registerLeave}:{seed:MemoryManagementSeed;memory:ReturnType<typeof usePlannerMemory>;owner:string;day:string;zone:string;onBack:()=>void;onSaved:()=>void;registerLeave?:(guard:MemoryLeaveGuard|null)=>void}){
 const s=usePaletteStyles(base),art=usePaletteStyles(blueHourButtons);
 const [selected,setSelected]=useState<string|null>(seed.choices.length===1?seed.choices[0].id:null),[verified,setVerified]=useState(false),[checking,setChecking]=useState(true),[pending,setPending]=useState(false),[finished,setFinished]=useState(false),[error,setError]=useState('');
 const mounted=useRef(true),lock=useRef(false);useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 const scope=useRef({owner,day,zone,entries:memory.entries,ready:memory.ready&&!memory.error});scope.current={owner,day,zone,entries:memory.entries,ready:memory.ready&&!memory.error};
 const current=()=>{const live=scope.current;return mounted.current&&live.ready&&profileDayKey(new Date(),live.zone)===live.day&&verifyMemoryManagement(seed,live.entries,live.owner,live.day,live.zone);};
 const stale=!current();
 const chosen=seed.choices.find(note=>note.id===selected);
 const forget=seed.request.action==='forget';
 useEffect(()=>{
   let active=true;
   if(!memory.ready){setChecking(false);return;}
   if(!current()){setChecking(false);return;}
   void memory.verifyCurrent(seed.snapshot).then(ok=>{if(active&&mounted.current){setVerified(ok&&current());setChecking(false);}}).catch(()=>{if(active&&mounted.current){setVerified(false);setChecking(false);}});
   return()=>{active=false;};
 },[seed,memory.ready]);
 useLayoutEffect(()=>{registerLeave?.(()=>lock.current);return()=>registerLeave?.(null);},[registerLeave]);
 useEffect(()=>{if(Platform.OS==='web')return;const sub=BackHandler.addEventListener('hardwareBackPress',()=>{if(!lock.current)onBack();return true;});return()=>sub.remove();},[onBack]);
 async function confirm(){
  if(!verified||!chosen||!current()||lock.current||memory.busy)return;
  lock.current=true;setPending(true);setError('');
  try{
   if(!await memory.verifyCurrent(seed.snapshot)||!current()){setError('The saved notes changed. Reopen the review. Nothing was changed.');return;}
   let changed=false;
   const ok=await memory.write(entries=>{
     const next=applyMemoryManagement(seed,chosen,entries,owner,day,zone);
     if(!next)return entries;changed=true;return next;
   },current);
   if(!mounted.current)return;
   if(!ok||!changed){setError('Could not confirm this memory change. Check the saved library before trying again.');return;}
   setFinished(true);onSaved();
  }catch{if(mounted.current)setError('Could not confirm this memory change. Check the saved library before trying again.');}
  finally{lock.current=false;if(mounted.current)setPending(false);}
 }
 const action=(label:string,fn:()=>void,primary=false,disabled=false)=><Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled}} disabled={disabled} onPress={fn} style={[primary?art.primary:art.tile,s.action,primary&&forget&&s.danger,disabled&&s.disabled]}><Text style={art.label}>{label==='Turn off chat access for selected note'?'Pause selected note':label==='Confirm forget selected note'?'Forget selected note':label}</Text></Pressable>;
 return <View style={s.root} testID="memory-management-review">
  <BlueHourHeader title={forget?'Forget memory':'Pause memory'} back={{label:'Chat',onPress:onBack,disabled:pending||memory.busy}}/>
  <ScrollView style={s.scroll} contentContainerStyle={s.body}>
   <View style={s.hero}>
    <Text style={s.kicker}>PRIVATE DEVICE NOTES</Text>
    <Text accessibilityRole="header" style={s.title}>{finished?(forget?'Device note forgotten':'Chat access paused'):(forget?'Forget one note?':'Pause one note?')}</Text>
    <Text style={s.copy}>{finished?(forget?'Only the selected device note was removed.':'The selected note is still saved but X won’t use it in chat.'):forget?'Choose the exact device note to remove.':'Keep the note. X will not use it in chat.'}</Text>
    <Text style={s.detail}>Cloud copies, other devices and chat history are separate.</Text>
   </View>
   {!finished&&(stale||!verified&&!checking)?<View style={s.card}><Text accessibilityRole="alert" style={s.error}>The saved notes or profile calendar could not be verified. Return and open a fresh review.</Text></View>:null}
   {!finished&&checking&&!stale&&<View style={s.card}><Text style={s.copy}>Checking the saved device notes…</Text></View>}
   {!finished&&verified&&!stale&&<View style={s.card}><Text accessibilityRole="header" style={s.heading}>{seed.choices.length===1?'Exact saved note':'Choose the saved note'}</Text>
    {seed.choices.map((note,i)=><Pressable key={note.id} accessibilityRole="radio" accessibilityLabel={'Memory '+(i+1)+' · '+categories[note.scope]+' · '+statuses[memoryNoteStatus(note,day)]+' · '+note.text+(note.plannerRestMinutes!==undefined?' · Rest buffer '+note.plannerRestMinutes+' minutes':'')} aria-checked={selected===note.id} accessibilityState={{checked:selected===note.id,disabled:pending}} disabled={pending} onPress={()=>setSelected(note.id)} style={[s.note,selected===note.id&&s.selected]}>
      <Text style={s.noteLabel}>{selected===note.id?'✓ ':''}{categories[note.scope]} · {statuses[memoryNoteStatus(note,day)]}</Text><Text style={s.copy}>{note.text}</Text>
      <Text style={s.detail}>{note.kind==='temporary'&&note.expiresOn?'Expires '+formatProjectDate(note.expiresOn):note.kind==='commitment'?'Commitment':'Preference'}{note.plannerRestMinutes!==undefined?' · Rest buffer '+note.plannerRestMinutes+' min':''}</Text>
    </Pressable>)}
    <Text style={s.detail}>{forget?(chosen?.plannerRestMinutes!==undefined?'Removing this rest-buffer note may change your planner preference. Saved tasks and schedules stay unchanged.':'Other notes, tasks and schedules stay unchanged.'):'Rest settings, text, dates and other notes stay unchanged.'}</Text>{!forget&&chosen&&memory.managedIds.includes(chosen.id)&&<Text style={s.detail}>The edited imported copy becomes device-only.</Text>}
   </View>}
   {!!error&&!finished&&<Text accessibilityRole="alert" style={s.error}>{error}</Text>}
  </ScrollView>
  <View style={s.dock}>{finished?action('Return to X',onBack,true):<>{action(forget?'Confirm forget selected note':'Turn off chat access for selected note',()=>void confirm(),true,checking||stale||!verified||!chosen||pending||memory.busy)}{action('Keep notes unchanged',onBack,false,pending||memory.busy)}</>}</View>
 </View>;
}
const base=StyleSheet.create({
 root:{flex:1,backgroundColor:blue.night},scroll:{flex:1,minHeight:0},body:{padding:12,gap:12,paddingBottom:20},
 hero:{backgroundColor:semantic.care.surface,borderColor:semantic.care.border,borderWidth:1,borderRadius:12,padding:14,gap:8},
 kicker:{color:semantic.care.ink,fontSize:11,fontWeight:'800',letterSpacing:1},title:{color:semantic.care.ink,fontSize:22,lineHeight:27,fontWeight:'800'},
 card:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:12,padding:12,gap:9},
 heading:{fontSize:18,fontWeight:'800',color:blue.ink},copy:{fontSize:14,lineHeight:21,color:blue.ink},detail:{fontSize:13,lineHeight:19,color:blue.secondary},
 note:{minHeight:44,borderWidth:1,borderColor:semantic.muted.border,borderRadius:8,padding:10,gap:6,backgroundColor:semantic.muted.surface},
 selected:{borderWidth:2,borderColor:semantic.care.ink,backgroundColor:semantic.care.surface,padding:9},noteLabel:{fontSize:15,fontWeight:'800',color:semantic.care.ink},
 error:{fontSize:14,lineHeight:20,color:semantic.pending.ink,backgroundColor:semantic.pending.surface,padding:10,borderRadius:8},
 dock:{paddingHorizontal:12,paddingVertical:10,gap:8,borderTopWidth:1,borderTopColor:blue.tileBorder,backgroundColor:blue.night},
 action:{minHeight:44,paddingHorizontal:8,justifyContent:'center',alignItems:'center'},danger:{backgroundColor:'#74404a'},disabled:{opacity:.5}
});
