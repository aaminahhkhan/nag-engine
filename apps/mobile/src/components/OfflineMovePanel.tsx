import {useEffect,useState} from 'react';
import {Pressable,StyleSheet,Text,TextInput,View} from 'react-native';
import {formatProjectDate,validReviewedTaskDate,validReminderTime,type AgendaReadbackRow,type OfflineMoveDestination} from '@foundation/core';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import type {useOfflineMoveIntent} from '../lib/useOfflineMoveIntent';
import OfflineReviewStatus from './OfflineReviewStatus';

export default function OfflineMovePanel({moves,online,today,zone,source,onClose}:{moves:ReturnType<typeof useOfflineMoveIntent>;online:boolean;today:string|null;zone:string|null;source:AgendaReadbackRow|null;onClose:()=>void}){
 const styles=usePaletteStyles(base),buttons=usePaletteStyles(art),[day,setDay]=useState(''),[clock,setClock]=useState(''),[error,setError]=useState('');
 const [clearClock,setClearClock]=useState(false),[details,setDetails]=useState(false),[title,setTitle]=useState(''),[minutes,setMinutes]=useState(''),[effort,setEffort]=useState<number|null>(null),[important,setImportant]=useState<boolean|null>(null);
 useEffect(()=>{if(source&&today){setDay(new Date(Date.parse(today+'T00:00Z')+86400000).toISOString().slice(0,10));setClock('');setClearClock(false);setDetails(false);setTitle(source.title);setMinutes(source.minutes===null?'':String(source.minutes));setEffort(null);setImportant(null);setError('');}},[source?.id,today]);
 useEffect(()=>{if(source&&moves.items.some(note=>note.source.id===source.id))onClose();},[moves.items,source?.id,onClose]);
 const action=(label:string,onPress:()=>void,disabled=false,primary=false,visible=label,discard=false)=><Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled}} disabled={disabled}
  onPress={onPress} style={({pressed})=>[styles.button,primary?buttons.primary:discard?buttons.danger:buttons.tile,disabled&&styles.disabled,pressed&&buttons.pressed]}><Text style={discard?buttons.dangerLabel:buttons.label}>{visible}</Text></Pressable>;
 const choice=(label:string,visible:string,selected:boolean,onPress:()=>void,radio=false)=><Pressable accessibilityRole={radio?'radio':'button'} accessibilityLabel={label} accessibilityState={radio?{checked:selected,disabled:moves.busy}:{disabled:moves.busy}} aria-checked={radio?selected:undefined} disabled={moves.busy} onPress={onPress} style={[styles.choice,selected?styles.selected:styles.unselected]}><Text style={selected?styles.selectedLabel:styles.unselectedLabel}>{selected?'✓ ':''}{visible}</Text></Pressable>;
 const field=(label:string,value:string,onChange:(v:string)=>void,placeholder:string,length:number,keyboardType:'default'|'number-pad'='default')=><><Text style={styles.label}>{label}</Text><TextInput accessibilityLabel={label} maxLength={length} keyboardType={keyboardType} editable={!moves.busy} value={value} onChangeText={v=>{onChange(v);setError('');}} style={styles.input} placeholder={placeholder} placeholderTextColor={blue.secondary}/></>;
 if(!source&&!moves.items.length&&moves.ready&&!moves.notice&&!moves.damaged)return null;
 function record(){
  if(!source||!today||!validReviewedTaskDate(day.trim(),today)||!clearClock&&clock.trim()&&!validReminderTime(clock.trim())){setError('Choose a real date and optional 24-hour clock.');return;}
  const destination:OfflineMoveDestination={day:day.trim(),clock:clearClock?null:clock.trim()||null,...(clearClock?{clearClock:true}:{})};
  if(details){
   const name=title.trim(),rawMinutes=minutes.trim(),length=rawMinutes===''?null:Number(rawMinutes);
   if(!name||name.length>120||rawMinutes!==''&&(!/^\d{1,4}$/.test(rawMinutes)||length===null||length<1||length>1440)){setError('Enter a task title and optional whole work minutes from 1 to 1440.');return;}
   if(name!==source.title)destination.title=name;
   if(length!==source.minutes)destination.minutes=length;
   if(effort!==null)destination.effort=effort;
   if(important!==null)destination.important=important;
  }
  setError('');void moves.capture(source.id,destination);
 }
 const detailSummary=(d:OfflineMoveDestination)=>[d.title!==undefined?'Title: '+d.title:null,d.minutes!==undefined?(d.minutes===null?'Remove estimate':d.minutes+' min'):null,d.effort!==undefined?'Effort '+d.effort:null,d.important!==undefined?(d.important?'Mark important':'Not important'):null].filter(Boolean).join(' · ');
 return <View testID="offline-move-intentions" style={styles.panel}>
  <Text accessibilityRole="header" style={styles.heading}>Offline task edit notes</Text>
  <Text style={styles.copy}>{online?'Review the live one-off before changing it. Nothing changes just because you reconnect.':'Write down a proposed change. Your saved Agenda and reminders stay exactly as they are.'}</Text>
  {!!source&&!online&&<View style={styles.row}>
   <View style={styles.saved}><Text style={styles.heading}>{source.title}</Text><Text style={styles.copy}>Last saved: {formatProjectDate(source.day)} · {source.clockNeedsReview?'Clock needs review':source.time??'No fixed clock'}{source.minutes!==null?' · '+source.minutes+' min':''}</Text></View>
   <Text style={styles.label}>Proposed date</Text><View style={styles.dateRow}><TextInput accessibilityLabel="Proposed task date" maxLength={10} editable={!moves.busy} value={day} onChangeText={v=>{setDay(v);setError('');}} style={[styles.input,{flex:1}]} placeholder="YYYY-MM-DD" placeholderTextColor={blue.secondary}/>{choice('Keep saved date','Keep date',day===source.day,()=>{setDay(source.day);setError('');})}</View>
   {!clearClock&&<><Text style={styles.label}>Proposed time (optional; blank keeps the saved clock)</Text><TextInput accessibilityLabel="Proposed task time" maxLength={5} editable={!moves.busy} value={clock} onChangeText={v=>{setClock(v);setError('');}} style={styles.input} placeholder="HH:MM" placeholderTextColor={blue.secondary}/></>}
   {!!source.offlineSource?.clock&&<Pressable accessibilityRole="checkbox" accessibilityLabel="Remove fixed time" accessibilityState={{checked:clearClock,disabled:moves.busy}} aria-checked={clearClock} disabled={moves.busy} onPress={()=>{setClearClock(v=>!v);setClock('');setError('');}} style={[styles.check,clearClock&&styles.selected]}><Text style={clearClock?styles.selectedLabel:styles.copy}>{clearClock?'✓':'□'} Remove fixed time (any time)</Text></Pressable>}
   {!details?action('Change task details',()=>setDetails(true),moves.busy):<View style={styles.details}>
    <Text style={styles.heading}>Proposed task details</Text><Text style={styles.copy}>Only changed fields are noted. Unchanged options keep the live task's values.</Text>
    {field('Proposed task title',title,setTitle,'Task title',120)}
    {field('Proposed work minutes',minutes,setMinutes,'Blank removes estimate',4,'number-pad')}
    <View accessibilityRole="radiogroup" accessibilityLabel="Proposed effort" style={styles.optionGroup}><Text style={styles.label}>Effort (optional)</Text>{choice('Keep saved effort','Keep saved effort',effort===null,()=>setEffort(null),true)}
    <View style={styles.choices}>{[1,2,3,4,5].map(n=><View key={n} style={styles.effort}>{choice('Propose effort '+n,String(n),effort===n,()=>setEffort(n),true)}</View>)}</View></View>
    <View accessibilityRole="radiogroup" accessibilityLabel="Proposed priority" style={styles.optionGroup}><Text style={styles.label}>Priority (optional)</Text>{choice('Keep saved priority','Keep saved priority',important===null,()=>setImportant(null),true)}
    <View style={styles.choices}><View style={styles.equal}>{choice('Propose important','Important',important===true,()=>setImportant(true),true)}</View><View style={styles.equal}>{choice('Propose not important','Not important',important===false,()=>setImportant(false),true)}</View></View></View>
   </View>}
   {!!error&&<Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
   {action('Record edit note',record,moves.busy||!moves.ready,true)}
   {action('Cancel edit note',onClose,moves.busy)}
  </View>}
  {!!moves.notice&&<Text accessibilityLiveRegion="polite" style={styles.copy}>{moves.notice}</Text>}
  {!moves.ready&&!moves.damaged&&action('Reload edit notes',moves.retry,moves.busy)}
  {moves.damaged&&action(moves.confirmDamaged?'Confirm discard unreadable note':'Discard unreadable edit note',moves.discardDamaged,moves.busy)}
  {moves.items.map(note=>{const older=!!today&&!!zone&&(note.day!==today||note.zone!==zone);return <View key={note.id} style={styles.noteCard}>
   <Text style={styles.heading}>{note.source.title}</Text>
   <Text style={styles.copy}>Proposed: {formatProjectDate(note.destination.day)} · {note.destination.clearClock?'No fixed time':note.destination.clock??'Keep saved clock'} · Not applied</Text>
   <Text style={styles.copy}>Original calendar: {formatProjectDate(note.day)} · {note.zone}</Text>
   {!!detailSummary(note.destination)&&<Text style={styles.copy}>{detailSummary(note.destination)}</Text>}
   {older?<OfflineReviewStatus tone="pending" label="Older calendar · review only" copy="New edit blocked. Check any existing exact receipt, or discard this note and review the current task." testID="offline-edit-calendar-older"/>
    :<OfflineReviewStatus tone="plan" label="Proposed change · not applied" copy="Check the live saved task before opening its normal editor." testID="offline-edit-calendar-current"/>}
   <View style={styles.noteActions}>{action('Review live edit for '+note.source.title,()=>void moves.review(note.id),!online||moves.busy,!older,older?'Review note':'Review live edit')}
   {action('Discard edit note for '+note.source.title,()=>void moves.remove(note.id),moves.busy,false,'Discard note',true)}</View>
  </View>})}
 </View>;
}
const base=StyleSheet.create({
 panel:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderRadius:12,borderWidth:1,padding:12,gap:8},heading:{fontSize:16,fontWeight:'800',color:blue.ink},copy:{fontSize:13,lineHeight:19,color:blue.secondary},label:{fontSize:13,lineHeight:19,fontWeight:'700',color:blue.ink},row:{borderTopColor:blue.paperBorder,borderTopWidth:1,paddingTop:8,gap:7},
 noteActions:{flexDirection:'row',flexWrap:'wrap',gap:7},noteCard:{backgroundColor:'#fff7e8',borderColor:blue.paperBorder,borderWidth:1,borderRadius:9,padding:10,gap:7},saved:{backgroundColor:semantic.muted.surface,borderColor:semantic.muted.border,borderWidth:1,borderRadius:6,padding:9,gap:3},dateRow:{flexDirection:'row',gap:6,alignItems:'stretch'},input:{minHeight:44,minWidth:0,backgroundColor:'#fffaf0',borderColor:blue.paperBorder,borderRadius:7,borderWidth:1,paddingHorizontal:10,color:blue.ink},
 optionGroup:{gap:6},details:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderWidth:1,borderRadius:8,padding:9,gap:7},choices:{flexDirection:'row',flexWrap:'wrap',gap:5},effort:{flex:1,minWidth:44,flexBasis:'28%'},equal:{flex:1,minWidth:100},choice:{minHeight:44,minWidth:44,alignItems:'center',justifyContent:'center',paddingHorizontal:6,paddingVertical:6,borderWidth:1,borderRadius:4,borderBottomWidth:2},
 selected:{backgroundColor:semantic.care.surface,borderColor:semantic.care.ink,borderBottomColor:semantic.care.ink},unselected:{backgroundColor:'#fffaf0',borderColor:blue.paperBorder,borderBottomColor:blue.paperBorder},selectedLabel:{color:semantic.care.ink,fontWeight:'800',textAlign:'center',fontSize:12},unselectedLabel:{color:blue.ink,fontWeight:'700',textAlign:'center',fontSize:12},check:{minHeight:44,borderColor:blue.paperBorder,borderWidth:1,borderRadius:5,padding:8,justifyContent:'center'},
 button:{minHeight:44,minWidth:44,padding:9,justifyContent:'center'},disabled:{opacity:.55},error:{fontSize:13,color:semantic.deadline.ink}
});
