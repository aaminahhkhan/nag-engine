import {useEffect,useRef,useState,type ComponentRef} from 'react';
import BlueHourHeader from './BlueHourHeader';
import GuestPlanCopyScreen from './GuestPlanCopyScreen';
import QuestArtBadge from './QuestArtBadge';
import FocusedSectionTabs from './FocusedSectionTabs';
import {BackHandler,Keyboard,Platform,Pressable,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native';
import {formatProjectDate,guestCanToggle,guestTaskSame,guestNextRoutineDate,guestTaskCompletedOn,reviewGuestTiming,ISO_WEEKDAYS,WEEKDAY_LABELS,routineDaysLabel,validProjectDate,type GuestPlanTask,type GuestTaskInput,type GuestTimingReview} from '@foundation/core';
import type {GuestPlannerState} from '../lib/useGuestPlanner';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
import {theme} from '../theme/theme';
import {visualSemantics as semantic} from '../theme/visualSemantics';

type PlanSection='today'|'upcoming'|'history';
const sections=[{id:'today',label:'Today'},{id:'upcoming',label:'Upcoming'},{id:'history',label:'History'}] as const;
const PAGE_SIZE=8;
const ordered=(rows:GuestPlanTask[])=>[...rows].sort((a,b)=>a.occurrenceDate.localeCompare(b.occurrenceDate)||(a.scheduleTime||'99:99').localeCompare(b.scheduleTime||'99:99')||a.title.localeCompare(b.title)||a.id.localeCompare(b.id));
export default function GuestPlannerScreen({guest,onAccount}:{guest:GuestPlannerState;onAccount:()=>void}){
 const [title,setTitle]=useState(''),[time,setTime]=useState(''),[date,setDate]=useState(guest.today),[duration,setDuration]=useState(''),[routine,setRoutine]=useState(false),[days,setDays]=useState<number[]>([...ISO_WEEKDAYS]),[effort,setEffort]=useState(2),[important,setImportant]=useState(false),[editing,setEditing]=useState<GuestPlanTask|null>(null),[removing,setRemoving]=useState<GuestPlanTask|null>(null),[history,setHistory]=useState<string|null>(null),[archive,setArchive]=useState(false),[localError,setLocalError]=useState('');
 const [timingReview,setTimingReview]=useState<{review:GuestTimingReview;input:GuestTaskInput;loadRevision:number}|null>(null),[overlapLimit,setOverlapLimit]=useState(6);
 const [copyOpen,setCopyOpen]=useState(false);
 const [composerOpen,setComposerOpen]=useState(false),[section,setSection]=useState<PlanSection>('today'),[leave,setLeave]=useState<(()=>void)|null>(null);
 const [query,setQuery]=useState(''),[searchOpen,setSearchOpen]=useState(false),[listPage,setListPage]=useState(0);
 const [savedNotice,setSavedNotice]=useState(''),[options,setOptions]=useState<string|null>(null),[moreDetails,setMoreDetails]=useState(false);
 const scroll=useRef<ComponentRef<typeof ScrollView>>(null),saveLock=useRef(false);
 const blocked=guest.saving||guest.loading||!guest.ready||guest.damaged;
 const reset=()=>{setTitle('');setTime('');setDate(guest.today);setDuration('');setRoutine(false);setDays([...ISO_WEEKDAYS]);setEffort(2);setImportant(false);setEditing(null);setLocalError('');setMoreDetails(false);setTimingReview(null);};
 const openNew=()=>{reset();setRemoving(null);setOptions(null);setSavedNotice('');setComposerOpen(true);scroll.current?.scrollTo({y:0,animated:false});};
 const closeComposer=()=>{reset();setLeave(null);setComposerOpen(false);};
 const dirty=composerOpen&&(editing?title!==editing.title||time!==editing.scheduleTime||date!==editing.occurrenceDate||duration!==(editing.durationMinutes===null?'':String(editing.durationMinutes))||routine!==(editing.kind==='routine')||(routine&&days.join(',')!==editing.routineDays.join(','))||effort!==editing.effort||important!==editing.important:!!title||!!time||!!duration||date!==guest.today||routine||effort!==2||important);
 const requestLeave=(next:()=>void)=>{if(guest.saving||saveLock.current||leave)return;if(dirty)setLeave(()=>next);else next();};
 const account=()=>requestLeave(onAccount);
 const cancelComposer=()=>{if(timingReview){setTimingReview(null);return;}requestLeave(closeComposer);};
 useEffect(()=>{if(Platform.OS==='web'||copyOpen)return;const sub=BackHandler.addEventListener('hardwareBackPress',()=>{if(leave){setLeave(null);return true;}if(composerOpen)cancelComposer();else account();return true;});return()=>sub.remove();});
 const openEdit=(task:GuestPlanTask)=>{setEditing(task);setTitle(task.title);setTime(task.scheduleTime);setDate(task.occurrenceDate);setDuration(task.durationMinutes===null?'':String(task.durationMinutes));setRoutine(task.kind==='routine');setDays(task.kind==='routine'?[...task.routineDays]:[...ISO_WEEKDAYS]);setEffort(task.effort);setImportant(task.important);setMoreDetails(!!task.scheduleTime||task.durationMinutes!==null||task.effort!==2||task.important);setLocalError('');setRemoving(null);setOptions(null);setSavedNotice('');setComposerOpen(true);scroll.current?.scrollTo({y:0,animated:false});};
 const save=async(approved?:GuestTimingReview)=>{
  if(blocked||saveLock.current)return;
  setLocalError('');
  if(!validProjectDate(date)||(!editing&&date<guest.today)){setLocalError('Choose today or a future valid date.');return;}
  if(duration&&(!/^\d+$/.test(duration)||Number(duration)<1||Number(duration)>1440)){setLocalError('Enter 1–1440 minutes, or leave duration blank.');return;}
  const input:GuestTaskInput={title,kind:routine?'routine':'one_off',effort,important,scheduleTime:time,durationMinutes:duration?Number(duration):null,routineDays:routine?days:[],occurrenceDate:date};
  let review:GuestTimingReview;
  try{review=reviewGuestTiming(guest.tasks,input,guest.today,editing?.id);}
  catch(e){setLocalError(e instanceof Error?e.message:'Check the local task details.');return;}
  if(approved&&approved.signature!==review.signature){setLocalError('The saved times changed. Review again before saving.');return;}
  if(!approved&&review.overlaps.length){setTimingReview({review,input,loadRevision:guest.loadRevision});setOverlapLimit(6);scroll.current?.scrollTo({y:0,animated:false});return;}
  saveLock.current=true;
  try{const ok=editing?await guest.editTask(editing,input,review):await guest.addTask(input,review);
  if(ok){const target=editing&&guestTaskCompletedOn(editing,guest.today)?'history':date>guest.today||(routine&&!days.includes(new Date(guest.today+'T00:00:00Z').getUTCDay()||7))?'upcoming':'today';setSection(target);setListPage(0);if(query.trim()){setQuery(title.trim());setSearchOpen(true);}setSavedNotice(editing?'Local changes saved.':'Task added to your offline plan.');closeComposer();scroll.current?.scrollTo({y:0,animated:false});}else scroll.current?.scrollTo({y:0,animated:false});}finally{saveLock.current=false;}
 };
 const action=(label:string,onPress:()=>void,disabled=false,primary=false,display=label)=><Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} style={({pressed})=>[primary?s.primary:s.action,disabled&&s.disabled,pressed&&buttons.pressed]}><Text style={buttons.label}>{display}</Text></Pressable>;
 const choice=(label:string,checked:boolean,onPress:()=>void,radio=true,disabled=false,display=label,layout:'normal'|'weekday'|'effort'='normal')=><Pressable key={label} accessibilityRole={radio?'radio':'checkbox'} accessibilityLabel={label} accessibilityState={{checked}} aria-checked={checked} disabled={disabled} onPress={onPress} style={[s.choice,layout==='weekday'&&s.weekdayChoice,layout==='effort'&&s.effortChoice,checked&&s.selected,disabled&&s.disabled]}><Text style={checked?s.selectedText:s.choiceText}>{display}</Text></Pressable>;
 const rows=ordered(guest.tasks),active=rows.filter(t=>guestCanToggle(t,guest.today)&&!guestTaskCompletedOn(t,guest.today)),completedRows=rows.filter(t=>guestTaskCompletedOn(t,guest.today)),upcoming=rows.filter(t=>!guestCanToggle(t,guest.today)&&!guestTaskCompletedOn(t,guest.today));
 const nextDate=(t:GuestPlanTask)=>t.kind==='routine'?guestNextRoutineDate(t,guest.today)??t.occurrenceDate:t.occurrenceDate;
 upcoming.sort((a,b)=>nextDate(a).localeCompare(nextDate(b))||(a.scheduleTime||'99:99').localeCompare(b.scheduleTime||'99:99')||a.title.localeCompare(b.title));
 const checkedToday=completedRows.filter(t=>t.kind==='routine'||t.completedOn===guest.today);
 const lastChecked=(t:GuestPlanTask)=>t.completedDays?.at(-1)??t.completedOn??'';
 const historyRows=rows.filter(t=>t.completed||!!t.completedDays?.length).sort((a,b)=>lastChecked(b).localeCompare(lastChecked(a))||a.title.localeCompare(b.title));
 const resetRowActions=()=>{setHistory(null);setOptions(null);setRemoving(null);};
 const movePage=(page:number)=>{setListPage(page);resetRowActions();Keyboard.dismiss();scroll.current?.scrollTo({y:0,animated:false});};
 const showSection=(next:PlanSection)=>{setSection(next);setQuery('');setSearchOpen(false);setListPage(0);Keyboard.dismiss();setHistory(null);setOptions(null);setRemoving(null);setSavedNotice('');scroll.current?.scrollTo({y:0,animated:false});};
 // Only the visible page is mounted. Counts still refer to the complete saved section.
 const sectionRows=section==='today'?[...active,...checkedToday]:section==='upcoming'?upcoming:historyRows;
 const search=query.trim().toLocaleLowerCase();
 const matches=search?sectionRows.filter(t=>[t.title,t.occurrenceDate,t.completedOn, nextDate(t)].some(value=>value?.toLocaleLowerCase().includes(search))):sectionRows;
 const pageCount=Math.max(1,Math.ceil(matches.length/PAGE_SIZE)),currentPage=Math.min(listPage,pageCount-1);
 const visible=matches.slice(currentPage*PAGE_SIZE,(currentPage+1)*PAGE_SIZE),visibleIds=new Set(visible.map(t=>t.id));
 useEffect(()=>{if(listPage!==currentPage)setListPage(currentPage);},[currentPage,listPage]);
 const changeSearch=(value:string)=>{setQuery(value);setListPage(0);resetRowActions();scroll.current?.scrollTo({y:0,animated:false});};
 const clearSearch=()=>{changeSearch('');setSearchOpen(false);Keyboard.dismiss();};
 // Duplicate names must be identifiable without a hidden database ID.
 const labelFor=(t:GuestPlanTask)=>{const same=rows.filter(r=>r.title===t.title);if(same.length===1)return t.title;const dateLabel=t.occurrenceDate+(t.scheduleTime?' '+t.scheduleTime:'');const ties=same.filter(r=>r.occurrenceDate===t.occurrenceDate&&r.scheduleTime===t.scheduleTime);return t.title+' · '+dateLabel+(ties.length>1?' · item '+(ties.findIndex(r=>r.id===t.id)+1)+' of '+ties.length:'');};
 const renderTask=(t:GuestPlanTask,historyView=false)=>{
  const pending=guest.pendingImports.find(r=>r.task.id===t.id),completed=guestTaskCompletedOn(t,guest.today),allowed=guestCanToggle(t,guest.today);
  const next=t.kind==='routine'?guestNextRoutineDate(t,guest.today):t.occurrenceDate;
  const historyDates=t.completedDays??(t.completedOn?[t.completedOn]:[]);
  const taskLabel=labelFor(t);const showHistory=history===t.id;const showOptions=options===t.id||removing?.id===t.id;
  const canCheck=allowed&&(!historyView||completed);
  return <View key={t.id} style={[s.task,{borderLeftColor:completed?semantic.done.ink:t.kind==='routine'?semantic.care.ink:semantic.plan.ink,borderLeftWidth:4}]}>
   <Pressable accessibilityRole="checkbox" accessibilityLabel={'Complete '+taskLabel} accessibilityState={{checked:completed,disabled:blocked||!!pending||!canCheck}} aria-checked={completed} disabled={blocked||!!pending||!canCheck}
    onPress={()=>void guest.toggleTask(t,guest.today).then(ok=>{if(ok){if(historyView&&completed)setSection('today');setSavedNotice(completed?'Completion cleared.':'Checked on this device.');}})} style={s.taskMain}>
    <View style={s.taskTitleRow}><View style={[s.checkmark,completed&&s.checked,(!canCheck||!!pending)&&s.unavailableCheck]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><View style={completed?s.checkFill:undefined}/></View><View style={s.taskDetails}>
      <Text style={[s.taskTitle,completed&&s.done]}>{completed?'✓ ':''}{t.title}</Text>
      <Text style={s.meta}>{t.kind==='routine'?routineDaysLabel(t.routineDays):formatProjectDate(t.occurrenceDate)}{t.scheduleTime?' · '+t.scheduleTime:''}{t.durationMinutes?' · '+t.durationMinutes+' min':''}</Text>
      {t.kind==='routine'&&taskLabel!==t.title&&<Text style={s.meta}>Starts {formatProjectDate(t.occurrenceDate)}</Text>}
      {taskLabel!==t.title&&taskLabel.slice(t.title.length).includes(' · item ')&&<Text style={s.meta}>{taskLabel.slice(taskLabel.lastIndexOf(' · item ')+3)}</Text>}
      <Text style={s.meta}>Effort {t.effort}/5{t.important?' · Priority':''}</Text>
      {!allowed&&!!next&&<Text style={s.meta}>Next: {formatProjectDate(next)}</Text>}
      {historyView&&t.kind==='one_off'&&t.completedOn&&<Text style={s.meta}>Checked {formatProjectDate(t.completedOn)}</Text>}
    </View></View>
   </Pressable>
   {!!pending&&<Text style={s.notice}>Import awaiting confirmation. This exact local copy is kept; recover the import from the reviewed account.</Text>}
   <View style={s.row}>{!!(t.completed||historyDates.length)&&action(showHistory?'Hide history':'History: '+taskLabel,()=>setHistory(showHistory?null:t.id),false,false,showHistory?'Hide history':'History')}{action(showOptions?'Close options: '+taskLabel:'Task options: '+taskLabel,()=>{setOptions(showOptions?null:t.id);setRemoving(null);},blocked,false,showOptions?'Close options':'Options')}</View>
   {!!(t.completed||historyDates.length)&&<>
    {showHistory&&<View style={s.history}><Text style={s.meta}>Local completion history{historyDates.length?' · '+historyDates.length+' dated check-ins':''}</Text>
    {t.completed&&!t.completedOn&&<Text style={s.meta}>An earlier local completion was saved without a date.</Text>}
    {historyDates.slice(-14).reverse().map(d=><Text key={d} style={s.meta}>✓ {formatProjectDate(d)}</Text>)}{historyDates.length>14&&<Text style={s.meta}>Showing the last 14; earlier dates remain saved locally.</Text>}</View>}</>}
   {showOptions&&(removing?.id===t.id?<><Text style={s.notice}>Remove this local {t.kind==='routine'?'routine and its history':'task'}? This cannot award or remove XP.</Text><View style={s.row}>{action('Confirm local removal',async()=>{if(await guest.removeTask(removing))setRemoving(null);},blocked||!!pending,true)}{action('Keep local task',()=>setRemoving(null),blocked)}</View></>:
   <View style={s.row}>{action('Edit '+taskLabel,()=>openEdit(t),blocked||!!pending||t.kind==='one_off'&&t.completed,false,'Edit')}{action('Delete '+taskLabel,()=>setRemoving(t),blocked||!!pending,false,'Remove')}</View>)}
  </View>;
 };
 const staleEdit=!!editing&&guest.ready&&!guest.loading&&!guest.tasks.some(t=>guestTaskSame(t,editing));
 const timingStale=!!timingReview&&(guest.loadRevision!==timingReview.loadRevision||guest.today!==timingReview.review.day||staleEdit);
 const fixedKind=!!editing&&(editing.completed||!!editing.completedDays?.length);
 if(copyOpen)return <GuestPlanCopyScreen guest={guest} onBack={()=>{setCopyOpen(false);if(Platform.OS==='web')requestAnimationFrame(()=>requestAnimationFrame(()=>document.querySelector<HTMLElement>('[aria-label="Review a private copy"]')?.focus({preventScroll:true})));}}/>;
 return <View style={s.screen} testID="guest-plan-screen">
 <BlueHourHeader title={timingReview?'Review timing':composerOpen?'Offline task':'Offline plan'} back={{label:composerOpen?'Close form':'Account',onPress:composerOpen?cancelComposer:account,disabled:guest.saving||!!leave}} action={!composerOpen&&(guest.tasks.length>0||section!=='today')?{label:'New task',onPress:openNew,disabled:blocked||!!leave}:undefined}/>
 {leave?<View style={s.leave} testID="guest-draft-leave"><Text accessibilityRole="header" style={s.title}>Leave this task unfinished?</Text><Text style={s.copy}>Your saved tasks are safe. This draft has not been saved yet.</Text>{action('Keep editing',()=>setLeave(null),false,true)}{action('Discard draft and continue',()=>{const next=leave;closeComposer();next();},false)}</View>:<>
 {!composerOpen&&<View style={s.overview}><View style={s.overviewHeading}><QuestArtBadge id="agenda" tone={semantic.plan}/><View style={s.overviewText}><Text accessibilityRole="header" style={s.title}>Plan here, even offline.</Text><Text style={s.copy}>{formatProjectDate(guest.today)} · Only on this device</Text></View></View>
 <View style={s.stats}>{[{label:'To do',count:active.length,tone:semantic.plan},{label:'Checked today',count:checkedToday.length,tone:semantic.done},{label:'Coming up',count:upcoming.length,tone:semantic.pending}].map(({label,count,tone})=><View key={label} style={[s.statBox,{backgroundColor:tone.surface,borderColor:tone.border}]}><Text style={[s.statNumber,{color:tone.ink}]}>{count}</Text><Text style={[s.stat,{color:tone.ink}]}>{label}</Text></View>)}</View></View>}
 {!composerOpen&&<FocusedSectionTabs sections={sections} selected={section} onSelect={showSection} label="Offline plan sections" disabled={guest.saving}/>}
 {!composerOpen&&guest.ready&&!guest.damaged&&(sectionRows.length>PAGE_SIZE||searchOpen||!!search)&&<View testID="guest-list-controls" style={s.listControls}>
  <View style={s.listControlRow}>
   <Text accessibilityLiveRegion="polite" style={s.listCount}>{matches.length?'Showing '+(currentPage*PAGE_SIZE+1)+'–'+(currentPage*PAGE_SIZE+visible.length)+' of '+matches.length:'0 matching tasks'}</Text>
   {pageCount>1&&<>{action('Previous offline task page',()=>movePage(currentPage-1),currentPage===0,false,'‹')}{action('Next offline task page',()=>movePage(currentPage+1),currentPage+1>=pageCount,false,'›')}</>}
   {!searchOpen&&action('Find offline tasks',()=>setSearchOpen(true),blocked,false,'Find')}
   {searchOpen&&action('Clear offline task search',clearSearch,false,false,'Clear')}
  </View>
  {searchOpen&&<TextInput accessibilityLabel="Find offline task by title or date" value={query} onChangeText={changeSearch} maxLength={160} placeholder="Title or YYYY-MM-DD" placeholderTextColor={blue.secondary} returnKeyType="search" onSubmitEditing={Keyboard.dismiss} style={s.input}/>}
 </View>}
 <ScrollView key={composerOpen?'editor':section} ref={scroll} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" testID={composerOpen?'guest-task-editor':'guest-task-list'}>
 {!!guest.error&&<View style={s.error}><Text accessibilityRole="alert" style={s.errorText}>{guest.error}</Text>{action('Reload local plan',()=>void guest.reload())}</View>}
 {!guest.ready?<Text style={s.copy}>Opening saved plan…</Text>:guest.damaged?<Text style={s.copy}>Saved data could not be read. No local records were replaced.</Text>:timingReview?<View style={s.card} testID="guest-timing-review">
 <View style={s.timingWarning}><Text accessibilityRole="header" style={s.timingTitle}>These times overlap</Text><Text style={s.timingCopy}>{timingReview.input.title} · {timingReview.input.scheduleTime} · {timingReview.input.durationMinutes} min</Text><Text style={s.timingCopy}>{timingReview.input.kind==='routine'?'Starts ':'Date: '}{formatProjectDate(timingReview.input.occurrenceDate)}</Text><Text style={s.timingCopy}>{timingReview.review.overlaps.length} saved overlap{timingReview.review.overlaps.length===1?'':'s'}. No tasks have been changed.</Text></View>
 <Text style={s.meta}>{timingReview.input.kind==='routine'?'Checked the first seven calendar days from '+formatProjectDate(timingReview.review.start)+'. Later dates may still conflict.':'Checked the selected date and adjacent overnight times.'} Local wall-clock times only.</Text>
 {timingReview.review.overlaps.slice(0,overlapLimit).map(x=><View key={x.day+':'+x.otherId+':'+x.otherDay} style={s.timingRow}><Text style={s.taskTitle}>{x.otherTitle}</Text><Text style={s.meta}>{formatProjectDate(x.otherDay)} · {x.otherTime} · {x.otherMinutes} min</Text>{x.day!==x.otherDay&&<Text style={s.meta}>Overlaps your task on {formatProjectDate(x.day)}</Text>}</View>)}
 {timingReview.review.overlaps.length>overlapLimit&&action('Show more overlaps',()=>setOverlapLimit(n=>n+20))}
 {!!timingReview.review.unknown&&<Text style={s.meta}>Some other saved entries have no confirmed time or length. This is not proof the rest of your time is free.</Text>}
 {timingStale&&<Text accessibilityRole="alert" style={s.notice}>Your local plan or date changed. Adjust timing to review the latest saved plan.</Text>}
 </View>:composerOpen?
 <View style={s.card}>
 <Text style={s.label}>STAYS ON THIS DEVICE</Text>
 <Text accessibilityRole="header" style={s.sectionInk}>{editing?'Edit local task':'Add to your plan'}</Text>
 {staleEdit&&<Text accessibilityRole="alert" style={s.notice}>The saved task changed in another window. Your draft is still here; reopen the current task before saving.</Text>}
 <Text style={s.label}>Task</Text><TextInput accessibilityLabel="Offline task title" editable={!blocked} value={title} onChangeText={setTitle} maxLength={160} placeholder="What needs doing?" placeholderTextColor={blue.secondary} style={s.input}/>
 <View style={s.row}>{choice('One-off',!routine,()=>setRoutine(false),true,blocked||fixedKind)}{choice('Daily routine',routine,()=>setRoutine(true),true,blocked||fixedKind)}</View>
 {routine&&<><Text style={s.label}>Repeat on</Text><View style={s.row}>{choice('Every day',days.length===7,()=>setDays([...ISO_WEEKDAYS]),true,blocked)}{choice('Weekdays',days.join(',')==='1,2,3,4,5',()=>setDays([1,2,3,4,5]),true,blocked)}{choice('Custom days',days.length!==7&&days.join(',')!=='1,2,3,4,5',()=>setDays([]),true,blocked)}</View>
 <View style={s.row}>{ISO_WEEKDAYS.map(d=>choice('Repeat '+WEEKDAY_LABELS[d-1],days.includes(d),()=>setDays(old=>old.includes(d)?old.filter(x=>x!==d):[...old,d].sort((a,b)=>a-b)),false,blocked,WEEKDAY_LABELS[d-1].slice(0,3),'weekday'))}</View></>}
 <Text style={s.label}>{routine?'Starts on':'Date'} (YYYY-MM-DD)</Text><TextInput accessibilityLabel="Offline task date" editable={!blocked&&!fixedKind} value={date} onChangeText={setDate} maxLength={10} style={s.input}/>
 {!!fixedKind&&<Text style={s.meta}>The original habit start stays because history has been recorded.</Text>}
 <Pressable accessibilityRole="button" accessibilityLabel="Timing and effort details" accessibilityState={{expanded:moreDetails,disabled:blocked}} disabled={blocked} onPress={()=>setMoreDetails(v=>!v)} style={s.detailToggle}><View style={s.detailToggleText}><Text style={s.label}>Timing & effort</Text><Text style={s.meta}>{[time||'No time',duration?duration+' min':'No duration','Effort '+effort+'/5',important?'Priority':''].filter(Boolean).join(' · ')}</Text></View><Text style={s.detailChevron}>{moreDetails?'−':'+'}</Text></Pressable>
 {moreDetails&&<><View style={s.row}><View style={s.field}><Text style={s.label}>Time</Text><TextInput accessibilityLabel="Offline task time" editable={!blocked} value={time} onChangeText={setTime} maxLength={5} placeholder="19:30" placeholderTextColor={blue.secondary} style={s.input}/></View>
 <View style={s.field}><Text style={s.label}>Minutes</Text><TextInput accessibilityLabel="Offline task duration" editable={!blocked} value={duration} onChangeText={setDuration} maxLength={4} keyboardType="number-pad" placeholder="25" placeholderTextColor={blue.secondary} style={s.input}/></View></View>
 <Text style={s.label}>Effort (1 light · 5 intense)</Text><View style={s.effortRow}>{[1,2,3,4,5].map(n=>choice('Effort '+n,effort===n,()=>setEffort(n),true,blocked,String(n),'effort'))}</View>
 {choice('Priority',important,()=>setImportant(v=>!v),false,blocked)}<Text style={s.meta}>When both tasks have times and lengths, we check overlaps on the selected date or the first seven days of a routine. Unknown timing is not proof of free time.</Text></>}
 </View>:<>
 {search&&!matches.length&&<View style={s.emptyCard}><Text style={s.emptyInk}>No saved tasks match this search.</Text></View>}
 {!!savedNotice&&<Text accessibilityLiveRegion="polite" style={s.savedNotice}>{savedNotice}</Text>}
 {section==='today'&&<><Text accessibilityRole="header" style={s.section}>Today & unfinished · {active.length}</Text>
 {!active.length?<View style={s.emptyCard}><View style={s.emptyHeading}><QuestArtBadge id={guest.tasks.length?'rest':'plan'} tone={guest.tasks.length?semantic.care:semantic.plan} inset/><View style={s.overviewText}><Text style={s.emptyTitle}>{guest.tasks.length?'A little breathing room':'Your first plan'}</Text><Text style={s.emptyInk}>Nothing due here today. Leave room for yourself.</Text></View></View>{!guest.tasks.length&&action('New task',openNew,blocked,true,'Add a task')}</View>:active.filter(t=>visibleIds.has(t.id)).map(t=>renderTask(t))}
 {!!checkedToday.some(t=>visibleIds.has(t.id))&&<><Text accessibilityRole="header" style={s.section}>Checked locally · {checkedToday.length}</Text>{checkedToday.filter(t=>visibleIds.has(t.id)).map(t=>renderTask(t))}</>}
 </>}
 {section==='upcoming'&&<><Text accessibilityRole="header" style={s.section}>Coming up · {upcoming.length}</Text>{upcoming.length?upcoming.filter(t=>visibleIds.has(t.id)).map(t=>renderTask(t)):<View style={s.emptyCard}><Text style={s.emptyInk}>Nothing scheduled for later yet.</Text></View>}</>}
 {section==='history'&&<><Text accessibilityRole="header" style={s.section}>Local completion history · {historyRows.length}</Text>{(guest.tasks.length>0||guest.importArchive.length>0)&&action('Review a private copy',()=>setCopyOpen(true),blocked,false,'Save a private copy ›')}{historyRows.length?historyRows.filter(t=>visibleIds.has(t.id)).map(t=>renderTask(t,true)):<Text style={s.empty}>Your completed tasks and habit check-ins will appear here.</Text>}
 {!!guest.importArchive.length&&<>{action((archive?'Hide':'Show')+' imported local history',()=>setArchive(v=>!v))}
 {archive&&guest.importArchive.map(a=><View key={a.task.id} style={s.task}><Text style={s.taskTitle}>{a.task.title}</Text><Text style={s.meta}>Local original · {formatProjectDate(a.task.occurrenceDate)} · {a.targetDate?'account plan '+formatProjectDate(a.targetDate):'routine imported'}</Text><Text style={s.meta}>{a.task.completed?'Completed locally. ':''}{a.task.completedDays?.length??0} dated routine check-ins retained on this device. No rewards imported.</Text></View>)}</>}
 </>}
 </>}
 </ScrollView>
 {timingReview?<View style={s.footer} testID="guest-timing-footer">{!!localError&&<Text accessibilityRole="alert" style={s.footerError}>{localError}</Text>}<View style={s.footerRow}><View style={s.footerCell}>{action('Adjust timing',()=>{setTimingReview(null);setLocalError('');},guest.saving)}</View><View style={s.footerCell}>{action('Keep overlapping times',()=>void save(timingReview.review),blocked||timingStale,true,'Keep overlap')}</View></View></View>:composerOpen?<View style={s.footer} testID="guest-editor-footer">{!!localError&&<Text accessibilityRole="alert" style={s.footerError}>{localError}</Text>}<View style={s.footerRow}><View style={s.footerCell}>{action(editing?'Cancel local edit':'Cancel local task',cancelComposer,guest.saving)}</View><View style={s.footerCell}>{action(editing?'Save local changes':'Add offline task',()=>void save(),blocked||staleEdit||!title.trim(),true)}</View></View></View>:<View style={s.footer}><Text style={s.footerHint}>No account, cloud data or rewards required.</Text><Pressable accessibilityRole="button" accessibilityLabel="Sign in or create account to import" disabled={guest.saving} onPress={account} style={({pressed})=>[s.importAction,guest.saving&&s.disabled,pressed&&buttons.pressed]}><Text style={s.importLabel}>Sign in to import</Text></Pressable></View>}
 </>}
 </View>;
}
const s=StyleSheet.create({listControls:{paddingHorizontal:12,paddingVertical:5,gap:5,backgroundColor:blue.night},listControlRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:6},listCount:{color:blue.paper,fontSize:13,fontWeight:'800',flexShrink:1},timingWarning:{backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border,borderWidth:1,borderRadius:10,padding:12,gap:5},timingTitle:{fontSize:19,fontWeight:'800',color:semantic.pending.ink},timingCopy:{fontSize:13,lineHeight:19,color:semantic.pending.ink},timingRow:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderWidth:1,borderRadius:9,padding:10,gap:3},screen:{flex:1,backgroundColor:blue.night},stat:{color:blue.cream,fontSize:11,fontWeight:'700'},content:{padding:12,paddingBottom:18,gap:10},overview:{paddingHorizontal:14,paddingTop:12,paddingBottom:5,gap:4},overviewHeading:{flexDirection:'row',alignItems:'center',gap:8},overviewText:{flex:1,minWidth:0,gap:2},stats:{flexDirection:'row',gap:6,marginTop:6},statBox:{flex:1,minWidth:0,paddingHorizontal:7,paddingVertical:6,borderRadius:9,backgroundColor:blue.tile,borderWidth:1,borderColor:blue.tileBorder},statNumber:{color:blue.gold,fontWeight:'800',fontSize:19},savedNotice:{color:semantic.done.ink,backgroundColor:semantic.done.surface,borderRadius:9,padding:9,fontWeight:'700',lineHeight:19},emptyCard:{borderWidth:1,borderColor:semantic.care.border,backgroundColor:semantic.care.surface,borderRadius:12,padding:12,gap:10},emptyHeading:{flexDirection:'row',alignItems:'center',gap:8},emptyTitle:{color:semantic.care.ink,fontSize:16,fontWeight:'800'},emptyInk:{color:semantic.care.ink,fontSize:13,lineHeight:18},footer:{backgroundColor:blue.night,borderTopWidth:1,borderColor:blue.tileBorder,paddingHorizontal:12,paddingVertical:9,gap:5},footerError:{color:'#ffe8ee',fontWeight:'700',lineHeight:18},footerHint:{color:blue.paper,fontSize:11,textAlign:'center',opacity:.85},importAction:{...buttons.tile,backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderBottomColor:semantic.plan.ink,minHeight:44,justifyContent:'center',alignItems:'center'},importLabel:{color:semantic.plan.ink,fontSize:13,fontWeight:'800'},footerRow:{flexDirection:'row',columnGap:8},footerCell:{flex:1,minWidth:0,justifyContent:'flex-end'},leave:{flex:1,padding:16,gap:10,justifyContent:'center'},title:{fontSize:22,fontWeight:'800',color:blue.paper},copy:{color:'#d8d7e8',lineHeight:21},card:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:16,padding:14,gap:8},label:{color:blue.ink,fontWeight:'700'},input:{minHeight:46,borderWidth:1,borderColor:blue.paperBorder,borderRadius:10,paddingHorizontal:12,color:blue.ink,backgroundColor:'#fffdf7'},row:{flexDirection:'row',gap:8,flexWrap:'wrap'},field:{flex:1,minWidth:105},choice:{...buttons.tile,minHeight:44,minWidth:44,padding:8,justifyContent:'center',alignItems:'center'},weekdayChoice:{flexBasis:'22%'},effortRow:{flexDirection:'row',gap:4},effortChoice:{flex:1,padding:4},detailToggle:{minHeight:64,flexDirection:'row',alignItems:'center',backgroundColor:'#fffdf7',borderWidth:1,borderColor:blue.paperBorder,borderRadius:10,padding:10,gap:8},detailToggleText:{flex:1,minWidth:0},detailChevron:{color:blue.ink,fontWeight:'800',fontSize:24},selected:{borderColor:semantic.plan.ink,backgroundColor:semantic.plan.surface},choiceText:{color:blue.paper,fontWeight:'700'},selectedText:{color:semantic.plan.ink,fontWeight:'800'},primary:{...buttons.primary,minHeight:48,paddingHorizontal:12,alignItems:'center',justifyContent:'center'},action:{...buttons.tile,minHeight:44,minWidth:44,paddingHorizontal:10,alignItems:'center',justifyContent:'center'},disabled:{opacity:.45},section:{color:blue.paper,fontSize:18,fontWeight:'800',marginTop:8},sectionInk:{fontSize:18,fontWeight:'800',color:blue.ink},empty:{color:'#d8d7e8'},task:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:13,padding:12,gap:8},taskMain:{minHeight:44,justifyContent:'center'},taskTitleRow:{flexDirection:'row',alignItems:'center',gap:9},taskDetails:{flex:1,minWidth:0},checkmark:{width:24,height:24,borderRadius:6,borderWidth:2,borderColor:blue.violet,alignItems:'center',justifyContent:'center'},checked:{borderColor:semantic.done.ink,backgroundColor:semantic.done.surface},unavailableCheck:{borderColor:blue.paperBorder,opacity:.7},checkFill:{width:10,height:10,borderRadius:2,backgroundColor:semantic.done.ink},taskTitle:{color:blue.ink,fontWeight:'800',fontSize:16},done:{textDecorationLine:'line-through'},meta:{color:blue.secondary,marginTop:3},notice:{color:theme.colors.errorText,fontWeight:'700',lineHeight:19},history:{gap:3,padding:8,backgroundColor:'#fffdf7',borderRadius:8},error:{backgroundColor:'#3c1f2d',borderRadius:10,padding:12,gap:8},errorText:{color:'#ffe8ee'}});
