import {useEffect,useRef,useState,type ComponentRef} from 'react';
import BlueHourHeader from './BlueHourHeader';
import {Pressable,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native';
import {formatProjectDate,guestCanToggle,guestNextRoutineDate,guestTaskCompletedOn,ISO_WEEKDAYS,WEEKDAY_LABELS,routineDaysLabel,validProjectDate,type GuestPlanTask,type GuestTaskInput} from '@foundation/core';
import type {GuestPlannerState} from '../lib/useGuestPlanner';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
import {theme} from '../theme/theme';

const ordered=(rows:GuestPlanTask[])=>[...rows].sort((a,b)=>a.occurrenceDate.localeCompare(b.occurrenceDate)||(a.scheduleTime||'99:99').localeCompare(b.scheduleTime||'99:99')||a.title.localeCompare(b.title));
export default function GuestPlannerScreen({guest,onAccount}:{guest:GuestPlannerState;onAccount:()=>void}){
 const [title,setTitle]=useState(''),[time,setTime]=useState(''),[date,setDate]=useState(guest.today),[duration,setDuration]=useState(''),[routine,setRoutine]=useState(false),[days,setDays]=useState<number[]>([...ISO_WEEKDAYS]),[effort,setEffort]=useState(2),[important,setImportant]=useState(false),[editing,setEditing]=useState<GuestPlanTask|null>(null),[removing,setRemoving]=useState<GuestPlanTask|null>(null),[history,setHistory]=useState<string|null>(null),[archive,setArchive]=useState(false),[localError,setLocalError]=useState('');
 const [composerOpen,setComposerOpen]=useState(false);const initialReady=useRef(false),scroll=useRef<ComponentRef<typeof ScrollView>>(null);
 const blocked=guest.saving||!guest.ready||guest.damaged;
 useEffect(()=>{if(guest.ready&&!initialReady.current){initialReady.current=true;setComposerOpen(!guest.tasks.length&&!guest.damaged);}},[guest.ready,guest.tasks.length,guest.damaged]);
 const reset=()=>{setTitle('');setTime('');setDate(guest.today);setDuration('');setRoutine(false);setDays([...ISO_WEEKDAYS]);setEffort(2);setImportant(false);setEditing(null);setLocalError('');};
 const openNew=()=>{reset();setRemoving(null);setComposerOpen(true);scroll.current?.scrollTo({y:0,animated:false});};
 const closeComposer=()=>{reset();setComposerOpen(false);};
 const openEdit=(task:GuestPlanTask)=>{setEditing(task);setTitle(task.title);setTime(task.scheduleTime);setDate(task.occurrenceDate);setDuration(task.durationMinutes===null?'':String(task.durationMinutes));setRoutine(task.kind==='routine');setDays(task.kind==='routine'?[...task.routineDays]:[...ISO_WEEKDAYS]);setEffort(task.effort);setImportant(task.important);setLocalError('');setRemoving(null);setComposerOpen(true);scroll.current?.scrollTo({y:0,animated:false});};
 const save=async()=>{
  setLocalError('');
  if(!validProjectDate(date)||(!editing&&date<guest.today)){setLocalError('Choose today or a future valid date.');return;}
  if(duration&&(!/^\d+$/.test(duration)||Number(duration)<1||Number(duration)>1440)){setLocalError('Enter 1–1440 minutes, or leave duration blank.');return;}
  const input:GuestTaskInput={title,kind:routine?'routine':'one_off',effort,important,scheduleTime:time,durationMinutes:duration?Number(duration):null,routineDays:routine?days:[],occurrenceDate:date};
  const ok=editing?await guest.editTask(editing,input):await guest.addTask(input);
  if(ok){closeComposer();scroll.current?.scrollTo({y:0,animated:false});}
 };
 const action=(label:string,onPress:()=>void,disabled=false,primary=false,display=label)=><Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} style={({pressed})=>[primary?s.primary:s.action,disabled&&s.disabled,pressed&&buttons.pressed]}><Text style={buttons.label}>{display}</Text></Pressable>;
 const choice=(label:string,checked:boolean,onPress:()=>void,radio=true,disabled=false,display=label)=><Pressable key={label} accessibilityRole={radio?'radio':'checkbox'} accessibilityLabel={label} accessibilityState={{checked}} aria-checked={checked} disabled={disabled} onPress={onPress} style={[s.choice,checked&&s.selected,disabled&&s.disabled]}><Text style={checked?s.selectedText:s.choiceText}>{display}</Text></Pressable>;
 const rows=ordered(guest.tasks),active=rows.filter(t=>guestCanToggle(t,guest.today)&&!guestTaskCompletedOn(t,guest.today)),completedRows=rows.filter(t=>guestTaskCompletedOn(t,guest.today)),upcoming=rows.filter(t=>!guestCanToggle(t,guest.today)&&!guestTaskCompletedOn(t,guest.today));
 const renderTask=(t:GuestPlanTask)=>{
  const pending=guest.pendingImports.find(r=>r.task.id===t.id),completed=guestTaskCompletedOn(t,guest.today),allowed=guestCanToggle(t,guest.today);
  const next=t.kind==='routine'?guestNextRoutineDate(t,guest.today):t.occurrenceDate;
  const historyDates=t.completedDays??(t.completedOn?[t.completedOn]:[]);
  const showHistory=history===t.id;
  return <View key={t.id} style={s.task}>
   <Pressable accessibilityRole="checkbox" accessibilityLabel={'Complete '+t.title} accessibilityState={{checked:completed,disabled:blocked||!!pending||!allowed}} aria-checked={completed} disabled={blocked||!!pending||!allowed}
    onPress={()=>void guest.toggleTask(t.id,guest.today)} style={s.taskMain}>
    <View style={s.taskTitleRow}><View style={[s.checkmark,completed&&s.checked,(!allowed||!!pending)&&s.unavailableCheck]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><View style={completed?s.checkFill:undefined}/></View><View style={s.taskDetails}>
      <Text style={[s.taskTitle,completed&&s.done]}>{completed?'✓ ':''}{t.title}</Text>
      <Text style={s.meta}>{t.kind==='routine'?routineDaysLabel(t.routineDays):formatProjectDate(t.occurrenceDate)}{t.scheduleTime?' · '+t.scheduleTime:''}{t.durationMinutes?' · '+t.durationMinutes+' min':''}</Text>
      <Text style={s.meta}>Effort {t.effort}/5{t.important?' · Priority':''}</Text>
      {!allowed&&!!next&&<Text style={s.meta}>Next: {formatProjectDate(next)}</Text>}
    </View></View>
   </Pressable>
   {!!pending&&<Text style={s.notice}>Import awaiting confirmation. This exact local copy is kept; recover the import from the reviewed account.</Text>}
   {!!(t.completed||historyDates.length)&&<>{action(showHistory?'Hide history':'History: '+t.title,()=>setHistory(showHistory?null:t.id),false,false,showHistory?'Hide history':'History')}
    {showHistory&&<View style={s.history}><Text style={s.meta}>Local completion history{historyDates.length?' · '+historyDates.length+' dated check-ins':''}</Text>
    {t.completed&&!t.completedOn&&<Text style={s.meta}>An earlier local completion was saved without a date.</Text>}
    {historyDates.slice(-14).reverse().map(d=><Text key={d} style={s.meta}>✓ {formatProjectDate(d)}</Text>)}{historyDates.length>14&&<Text style={s.meta}>Showing the last 14; earlier dates remain saved locally.</Text>}</View>}</>}
   {removing?.id===t.id?<><Text style={s.notice}>Remove this local {t.kind==='routine'?'routine and its history':'task'}? This cannot award or remove XP.</Text><View style={s.row}>{action('Confirm local removal',async()=>{if(await guest.removeTask(removing))setRemoving(null);},blocked||!!pending,true)}{action('Keep local task',()=>setRemoving(null),blocked)}</View></>:
   <View style={s.row}>{action('Edit '+t.title,()=>openEdit(t),blocked||!!pending||t.kind==='one_off'&&t.completed,false,'Edit')}{action('Delete '+t.title,()=>setRemoving(t),blocked||!!pending,false,'Remove')}</View>}
  </View>;
 };
 const fixedKind=!!editing&&(editing.completed||!!editing.completedDays?.length);
 return <View style={s.screen}><BlueHourHeader title="Offline plan" back={{label:'Account',onPress:onAccount,disabled:guest.saving}} action={{label:composerOpen?'Close form':'New task',onPress:composerOpen?closeComposer:openNew,disabled:blocked}}/><ScrollView ref={scroll} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
 <View style={s.hero}><Text style={s.eyebrow}>LIFEQUEST · LOCAL PLAN</Text><Text accessibilityRole="header" style={s.title}>Plan here, even offline.</Text>
 <Text style={s.copy}>{formatProjectDate(guest.today)} · Your plan stays on this device. No rewards or cloud data.</Text><View style={s.row}><Text style={s.stat}>{active.length} to do</Text><Text style={s.stat}>{completedRows.length} checked</Text><Text style={s.stat}>{upcoming.length} upcoming</Text></View></View>
 {!!guest.error&&<View style={s.error}><Text accessibilityRole="alert" style={s.errorText}>{guest.error}</Text>{action('Reload local plan',()=>void guest.reload())}</View>}
 {!guest.ready?<Text style={s.copy}>Opening saved plan…</Text>:!guest.damaged&&composerOpen&&<View style={s.card}>
 <Text accessibilityRole="header" style={s.sectionInk}>{editing?'Edit local task':'Add to your plan'}</Text>
 <Text style={s.label}>Task</Text><TextInput accessibilityLabel="Offline task title" editable={!blocked} value={title} onChangeText={setTitle} maxLength={160} placeholder="What needs doing?" placeholderTextColor={blue.secondary} style={s.input}/>
 <View style={s.row}>{choice('One-off',!routine,()=>setRoutine(false),true,blocked||fixedKind)}{choice('Daily routine',routine,()=>setRoutine(true),true,blocked||fixedKind)}</View>
 {routine&&<><Text style={s.label}>Repeat on</Text><View style={s.row}>{choice('Every day',days.length===7,()=>setDays([...ISO_WEEKDAYS]))}{choice('Weekdays',days.join(',')==='1,2,3,4,5',()=>setDays([1,2,3,4,5]))}{choice('Custom days',days.length!==7&&days.join(',')!=='1,2,3,4,5',()=>setDays([]))}</View>
 <View style={s.row}>{ISO_WEEKDAYS.map(d=>choice('Repeat '+WEEKDAY_LABELS[d-1],days.includes(d),()=>setDays(old=>old.includes(d)?old.filter(x=>x!==d):[...old,d].sort((a,b)=>a-b)),false,blocked,WEEKDAY_LABELS[d-1].slice(0,3)))}</View></>}
 <Text style={s.label}>{routine?'Starts on':'Date'} (YYYY-MM-DD)</Text><TextInput accessibilityLabel="Offline task date" editable={!blocked&&!fixedKind} value={date} onChangeText={setDate} maxLength={10} style={s.input}/>
 {!!fixedKind&&<Text style={s.meta}>The original habit start stays because history has been recorded.</Text>}
 <Text style={s.meta}>Optional clock and duration</Text><View style={s.row}><View style={s.field}><Text style={s.label}>Time</Text><TextInput accessibilityLabel="Offline task time" editable={!blocked} value={time} onChangeText={setTime} maxLength={5} placeholder="19:30" placeholderTextColor={blue.secondary} style={s.input}/></View>
 <View style={s.field}><Text style={s.label}>Minutes</Text><TextInput accessibilityLabel="Offline task duration" editable={!blocked} value={duration} onChangeText={setDuration} maxLength={4} keyboardType="number-pad" placeholder="25" placeholderTextColor={blue.secondary} style={s.input}/></View></View>
 <Text style={s.label}>Effort (1 light · 5 intense)</Text><View style={s.row}>{[1,2,3,4,5].map(n=>choice('Effort '+n,effort===n,()=>setEffort(n),true,blocked,String(n)))}</View>
 {choice('Priority',important,()=>setImportant(v=>!v),false,blocked)}
 {!!localError&&<Text accessibilityRole="alert" style={s.notice}>{localError}</Text>}
 <View style={s.row}>{action(editing?'Save local changes':'Add offline task',()=>void save(),blocked||!title.trim(),true)}{!!editing&&action('Cancel local edit',closeComposer,blocked)}</View>
 </View>}
 <Text accessibilityRole="header" style={s.section}>Today & unfinished · {active.length}</Text>{!active.length?<Text style={s.empty}>Nothing due here today. Leave room for yourself.</Text>:active.map(renderTask)}
 {!!upcoming.length&&<><Text accessibilityRole="header" style={s.section}>Coming up · {upcoming.length}</Text>{upcoming.map(renderTask)}</>}
 {!!completedRows.length&&<><Text accessibilityRole="header" style={s.section}>Checked locally · {completedRows.length}</Text>{completedRows.map(renderTask)}</>}
 {!!guest.importArchive.length&&<>{action((archive?'Hide':'Show')+' imported local history',()=>setArchive(v=>!v))}
 {archive&&guest.importArchive.map(a=><View key={a.task.id} style={s.task}><Text style={s.taskTitle}>{a.task.title}</Text><Text style={s.meta}>Local original · {formatProjectDate(a.task.occurrenceDate)} · {a.targetDate?'account plan '+formatProjectDate(a.targetDate):'routine imported'}</Text><Text style={s.meta}>{a.task.completed?'Completed locally. ':''}{a.task.completedDays?.length??0} dated routine check-ins retained on this device. No rewards imported.</Text></View>)}</>}
 <View style={s.hero}><Text style={s.copy}>You can keep this plan without an account. Sign in only if you want to review an import.</Text>{action('Sign in or create account to import',onAccount,guest.saving,true)}</View>
 </ScrollView></View>;
}
const s=StyleSheet.create({screen:{flex:1,backgroundColor:blue.night},hero:{backgroundColor:blue.tile,borderColor:blue.tileBorder,borderWidth:1,borderRadius:12,padding:12,gap:7},stat:{color:blue.cream,fontSize:12,fontWeight:'700',borderColor:blue.tileBorder,borderWidth:1,borderRadius:9,paddingHorizontal:8,paddingVertical:5},content:{padding:12,paddingBottom:24,gap:10},eyebrow:{color:blue.gold,fontWeight:'800',letterSpacing:1.1},title:{fontSize:27,fontWeight:'800',color:blue.paper},copy:{color:'#d8d7e8',lineHeight:21},card:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:16,padding:14,gap:8},label:{color:blue.ink,fontWeight:'700'},input:{minHeight:46,borderWidth:1,borderColor:blue.paperBorder,borderRadius:10,paddingHorizontal:12,color:blue.ink,backgroundColor:'#fffdf7'},row:{flexDirection:'row',gap:8,flexWrap:'wrap'},field:{flex:1,minWidth:105},choice:{...buttons.tile,minHeight:44,padding:8,justifyContent:'center',alignItems:'center'},selected:{borderColor:blue.gold,backgroundColor:'#f2e8c9'},choiceText:{color:blue.paper,fontWeight:'700'},selectedText:{color:blue.ink,fontWeight:'800'},primary:{...buttons.primary,minHeight:48,paddingHorizontal:12,alignItems:'center',justifyContent:'center',marginTop:4},action:{...buttons.tile,minHeight:44,paddingHorizontal:10,alignItems:'center',justifyContent:'center'},disabled:{opacity:.45},section:{color:blue.paper,fontSize:18,fontWeight:'800',marginTop:8},sectionInk:{fontSize:18,fontWeight:'800',color:blue.ink},empty:{color:'#d8d7e8'},task:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:13,padding:12,gap:8},taskMain:{minHeight:44,justifyContent:'center'},taskTitleRow:{flexDirection:'row',alignItems:'center',gap:9},taskDetails:{flex:1,minWidth:0},checkmark:{width:24,height:24,borderRadius:6,borderWidth:2,borderColor:blue.violet,alignItems:'center',justifyContent:'center'},checked:{borderColor:blue.violet,backgroundColor:'#efdfba'},unavailableCheck:{borderColor:blue.paperBorder,opacity:.7},checkFill:{width:10,height:10,borderRadius:2,backgroundColor:blue.violet},taskTitle:{color:blue.ink,fontWeight:'800',fontSize:16},done:{textDecorationLine:'line-through'},meta:{color:blue.secondary,marginTop:3},notice:{color:theme.colors.errorText,fontWeight:'700',lineHeight:19},history:{gap:3,padding:8,backgroundColor:'#fffdf7',borderRadius:8},error:{backgroundColor:'#3c1f2d',borderRadius:10,padding:12,gap:8},errorText:{color:'#ffe8ee'}});
