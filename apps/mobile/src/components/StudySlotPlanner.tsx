import {proposeNamedRevision,applyNamedRevision,verifyNamedRevisionSeed,type NamedRevisionSeed,type StudySessionRef} from '@foundation/core';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {useEffect,useLayoutEffect,useRef,useState,type ComponentRef} from 'react';
import {Platform,Pressable,Text,TextInput,View,StyleSheet} from 'react-native';
import {delayedStudyChoices,proposeDelayedStudySlot,applyDelayedStudySlot,applyStudySlots,parseStudySlotSnapshot,proposeStudySlots,applyStudySlotBatch,parseStudySlotBatchSnapshot,proposeStudySlotBatch,type StudySlotDayPlan,type StudySlotDayWindow,verifyChatStudyWindowSeed,profileDayKey,studySlotDay,studySlotExamChoices,formatProjectDate,type NamedStudyBlock,type StudySlot,type StudySlotWindow} from '@foundation/core';
import type {useProjectCards} from '../lib/useProjectCards';
import {supabase} from '../lib/supabase';
import {agendaReview as review} from '../theme/blueHourAgendaReview';
import {blueHourButtons} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';

type Props={owner:string;today:string;zone:string;now:Date;ready:boolean;projects:ReturnType<typeof useProjectCards>;protectedBlocks:NamedStudyBlock[];verifyPrivatePlan?:()=>Promise<boolean>;initialOpen?:boolean;initialRevision?:NamedRevisionSeed;onBooked?:(ref:StudySessionRef)=>void;initialDelay?:boolean;initialOwner?:string;initialWindow?:StudySlotWindow;initialWindows?:StudySlotDayWindow[];initialDay?:string;initialZone?:string;onActiveChange?:(active:boolean)=>void;onSaved?:()=>void;headerEntry?:boolean;entryRequest?:number};
const slotKey=(s:StudySlot)=>JSON.stringify([s.cardId,s.sessionId]);

/** An explicit review of local time reservations; never creates task or alarm. */
export default function StudySlotPlanner(props:Props){
  const review=usePaletteStyles(paletteBase_review);
  const blueHourButtons=usePaletteStyles(paletteBase_blueHourButtons);
  const styles=usePaletteStyles(paletteBase_styles);

 const [revision,setRevision]=useState(props.initialRevision??null);
 const revisionValid=!!revision&&verifyNamedRevisionSeed(revision,props.owner,props.today,props.zone,props.projects.cards);
 const delaySeedValid=props.initialDelay===true&&props.initialOwner===props.owner&&props.initialDay===props.today&&props.initialZone===props.zone;
 const staleDelay=props.initialDelay===true&&!delaySeedValid;
 const scopedSingle=!!props.initialWindow&&(props.initialOwner!==undefined||props.initialDay!==undefined||props.initialZone!==undefined);
 const validSingle=!scopedSingle||props.initialOwner===props.owner&&props.initialDay===props.today&&props.initialZone===props.zone;
 const initialWindow=validSingle&&studySlotDay(props.today,props.initialWindow?.dayOffset??0)?props.initialWindow:undefined;
 const [open,setOpen]=useState(props.initialOpen===true&&!staleDelay),[start,setStart]=useState(staleDelay?'':initialWindow?.start??''),[end,setEnd]=useState(staleDelay?'':initialWindow?.end??'');
 const [delay,setDelay]=useState(delaySeedValid),[delaySource,setDelaySource]=useState<StudySlot|null>(null);
 const sources=delay?delayedStudyChoices(props.projects.cards,props.today,props.zone):[];
 const [offset,setOffset]=useState<number>(initialWindow?.dayOffset??0);
 // Navigation owners may clear an already-consumed seed during a remount.
 // Keep its explicit buffer for the life of the reviewed planner, not props.
 const [taskSpacing,setTaskSpacing]=useState(initialWindow?.taskBufferMinutes);
 const target=studySlotDay(props.today,offset)??props.today;
 const incoming=verifyChatStudyWindowSeed(props.initialWindows,props.today,props.zone,props.initialDay,props.initialZone);
 const [multi,setMulti]=useState(!!incoming),[offsets,setOffsets]=useState<number[]>(()=>incoming?.map(w=>Array.from({length:7},(_,i)=>studySlotDay(props.today,i)).indexOf(w.day)).filter(i=>i>=0)??[]);
 const [separate,setSeparate]=useState(!!incoming),[dayWindows,setDayWindows]=useState<Record<string,StudySlotWindow>>(()=>Object.fromEntries((incoming??[]).map(w=>[w.day,w.window])));
 const [preferredExamId,setPreferredExamId]=useState<string|null>(null),[orderOpen,setOrderOpen]=useState(false);
 const orderDays=multi?offsets.map(o=>studySlotDay(props.today,o)).filter((d):d is string=>!!d):[target];
 const examChoices=!delay&&!revision?studySlotExamChoices(props.projects.cards,orderDays):[];
 const preferredExam=examChoices.find(c=>c.cardId===preferredExamId),preferredValid=preferredExamId===null||!!preferredExam;

 const [plan,setPlan]=useState<{day:string;days?:StudySlotDayPlan[];windows?:StudySlotDayWindow[];window:StudySlotWindow;slots:StudySlot[];left:number;orderTitle?:string}|null>(null);
 const [selected,setSelected]=useState<string[]>([]),[notice,setNotice]=useState(staleDelay?'The profile changed. Ask X to start a new delayed-study review.':props.initialWindows&&!incoming||scopedSingle&&!validSingle?'The profile day or zone changed. Choose your study dates again.':''),[busy,setBusy]=useState(false);
 // The ordinary Study heading can open this same mounted planner. Do
 // not replay an already consumed request after owner/day keyed remounts.
 const seenEntryRequest=useRef(props.entryRequest??0),focusEntryHeading=useRef(false);
 const headingRef=useRef<ComponentRef<typeof Text>>(null);
 useEffect(()=>{
  const request=props.entryRequest??0;
  if(request===seenEntryRequest.current)return;
  seenEntryRequest.current=request;
  if(!props.headerEntry||open||busy||props.projects.saving)return;
  setOpen(true);setPlan(null);setSelected([]);setNotice('');focusEntryHeading.current=true;
 },[props.entryRequest]);
 useLayoutEffect(()=>{
  if(!open||!focusEntryHeading.current)return;
  focusEntryHeading.current=false;
  if(Platform.OS==='web'){const frame=requestAnimationFrame(()=>
   (headingRef.current as unknown as {focus?:(opts?:{preventScroll:boolean})=>void}|null)?.focus?.({preventScroll:true}));
   return()=>cancelAnimationFrame(frame);}
 },[open]);
 const latest=useRef(props);latest.current=props;
 const live=useRef(true),lock=useRef(false);
 useEffect(()=>{live.current=true;return()=>{live.current=false}},[]);
 useEffect(()=>{props.onActiveChange?.(open)},[open,props.onActiveChange]);
 useEffect(()=>()=>props.onActiveChange?.(false),[props.onActiveChange]);
 const initialIdentity=useRef([props.owner,props.today,props.zone].join('|'));
 useEffect(()=>{const identity=[props.owner,props.today,props.zone].join('|');if(initialIdentity.current===identity)return;initialIdentity.current=identity;setPlan(null);setSelected([]);setNotice('The calendar changed. Choose your study dates again.');setDayWindows({});setSeparate(false);setMulti(false);setOffsets([]);setDelaySource(null);setPreferredExamId(null);setOrderOpen(false);setTaskSpacing(undefined);if(delay||revision){setStart('');setEnd('');setOpen(false);}setDelay(false);setRevision(null);},[props.owner,props.today,props.zone]);
 function validOrigin(origin:Props){
  const p=latest.current;
  return live.current&&p.owner===origin.owner&&p.today===origin.today&&p.zone===origin.zone&&p.ready&&p.projects.ready&&!p.projects.saving&&!p.projects.error&&profileDayKey(p.now,p.zone)===p.today;
 }
 async function snapshot(origin:Props,day:string){
  if(!supabase||!validOrigin(origin))return null;
  const {data,error}=day===origin.today?await supabase.rpc('study_slot_snapshot',{expected_owner:origin.owner,expected_zone:origin.zone,expected_day:origin.today}):await supabase.rpc('future_study_slot_snapshot',{expected_owner:origin.owner,expected_zone:origin.zone,expected_day:origin.today,target_day:day});
  return !error&&validOrigin(origin)?parseStudySlotSnapshot(data,origin.owner,day,origin.zone,origin.today):null;
 }
 async function batchSnapshot(origin:Props,days:string[]){
  if(!supabase||!validOrigin(origin))return null;
  const {data,error}=await supabase.rpc('multi_day_study_slot_snapshot',{expected_owner:origin.owner,expected_zone:origin.zone,expected_day:origin.today,target_days:days});
  return !error&&validOrigin(origin)?parseStudySlotBatchSnapshot(data,origin.owner,origin.today,origin.zone,days):null;
 }
 async function run(confirm:boolean){
  if(lock.current)return;
  const origin=latest.current;
  if(!validOrigin(origin)){if(confirm){setPlan(null);setSelected([]);}setNotice(confirm?'Your saved plan or calendar changed or is unavailable. No study times were saved. Reload before reviewing again.':'Wait for Agenda, study plans and protected time to load.');return;}
  if(!confirm&&!preferredValid){setNotice('Choose the study order again. The selected exam has no eligible untimed blocks on these dates.');return;}
  const preference=!delay&&!revision&&preferredExamId?{preferredExamId}:{};
  const window=confirm&&plan?plan.window:{start:start.trim(),end:end.trim(),...(taskSpacing?{taskBufferMinutes:taskSpacing}:{}),...preference};
  const wanted=confirm&&plan?plan.slots.filter(s=>selected.includes(slotKey(s))):[];
  if(confirm&&!wanted.length)return;
  const source=delay?delaySource:null;
  const booking=revision;
  if(booking&&!revisionValid){setPlan(null);setSelected([]);setNotice('The saved exam, chapter or recall questions changed. Ask X again. Nothing was added.');return;}
  if(delay&&!source){setNotice('Choose one affected study session first.');return;}
  lock.current=true;setBusy(true);setNotice('');
  if(!confirm){setPlan(null);setSelected([]);}
  try{
   const selectedDay=booking?.targetDay??(confirm&&plan?plan.day:target);
   if(origin.verifyPrivatePlan&&!await origin.verifyPrivatePlan()){if(live.current)setNotice('Saved study or protected-time records changed. Reload them before planning.');return;}
   const days=booking?null:confirm&&plan?.days?plan.days.map(d=>d.day):multi?offsets.map(o=>studySlotDay(origin.today,o)).filter((d):d is string=>!!d).sort():null;
   if(days&&days.length<2){setNotice('Choose at least two dates, or use the one-day plan.');return;}
   const windows=confirm&&plan?plan.windows:days&&separate?days.map(day=>({day,window:{start:(dayWindows[day]?.start??'').trim(),end:(dayWindows[day]?.end??'').trim(),...(taskSpacing?{taskBufferMinutes:taskSpacing}:{}),...preference}})):undefined;
   const batchWindow=windows??window;
   const fresh=days?await batchSnapshot(origin,days):await snapshot(origin,selectedDay);
   if(!fresh||!validOrigin(origin)){if(live.current)setNotice(days?'Couldn’t confirm all selected days. No changes saved. Refresh Agenda and try again.':selectedDay===origin.today?'Couldn’t confirm today’s schedule. No changes saved. Refresh Agenda and try again.':'Couldn’t confirm that day’s schedule. No changes saved. Refresh Agenda and try again.');return;}
   const checked=latest.current;
   if(checked.verifyPrivatePlan&&!await checked.verifyPrivatePlan()){if(live.current)setNotice('Saved study or protected-time records changed. Reload them before planning.');return;}
   if(!validOrigin(origin))return;
   const p=latest.current;
   if(JSON.stringify(p.protectedBlocks)!==JSON.stringify(checked.protectedBlocks)){setNotice('Your commitments changed. Review the available times again.');return;}
   if(!confirm){
    const proposal=booking&&!Array.isArray(fresh)?proposeNamedRevision(p.projects.cards,fresh,window,p.protectedBlocks,p.now,booking):source&&!Array.isArray(fresh)?proposeDelayedStudySlot(p.projects.cards,fresh,window,p.protectedBlocks,p.now,source):Array.isArray(fresh)?proposeStudySlotBatch(p.projects.cards,fresh,batchWindow,p.protectedBlocks,p.now):proposeStudySlots(p.projects.cards,fresh,window,p.protectedBlocks,p.now);
    if('error'in proposal){setNotice(('day'in proposal&&typeof proposal.day==='string'&&proposal.day?formatProjectDate(proposal.day)+': ':'')+proposal.error);return;}
    const checkedChoices=!source&&!booking?studySlotExamChoices(p.projects.cards,days??[selectedDay]):[];
    const checkedPreferred=checkedChoices.find(c=>c.cardId===window.preferredExamId);
    setPlan({day:selectedDay,window,windows,...proposal,...(!source&&!booking&&(checkedChoices.length>1||checkedPreferred)?{orderTitle:checkedPreferred?.title??'Nearest deadline first'}:{})});setSelected(proposal.slots.map(slotKey));return;
   }
   let applied=false;
   const protectedIdentity=JSON.stringify(p.protectedBlocks);
   const stillCurrent=()=>{const c=latest.current;return live.current&&c.owner===origin.owner&&c.today===origin.today&&c.zone===origin.zone&&c.ready&&profileDayKey(c.now,c.zone)===origin.today&&JSON.stringify(c.protectedBlocks)===protectedIdentity;};
   const ok=await p.projects.write(before=>{
    const current=latest.current;
    if(!stillCurrent())return before;
    const next=booking&&!Array.isArray(fresh)?applyNamedRevision(before,fresh,window,current.protectedBlocks,current.now,booking,wanted):source&&!Array.isArray(fresh)?applyDelayedStudySlot(before,fresh,window,current.protectedBlocks,current.now,source,wanted):Array.isArray(fresh)?applyStudySlotBatch(before,fresh,batchWindow,current.protectedBlocks,current.now,wanted):applyStudySlots(before,fresh,window,current.protectedBlocks,current.now,wanted);
    if(next)applied=true;
    return next??before;
   },stillCurrent);
   if(!live.current)return;
   if(!ok){setNotice('Couldn’t save the slots. Your review is still here to retry.');return;}
   setPlan(null);setSelected([]);
   setNotice(applied?(p.onSaved?'':'Study times saved. No reminders were enabled.'):'The schedule changed. Review the available times again; nothing was saved.');
   if(applied){if(booking)p.onBooked?.({cardId:booking.original.id,sessionId:booking.sessionId});p.onSaved?.();setOpen(false);setDelay(false);setDelaySource(null);setTaskSpacing(undefined);setRevision(null);setPreferredExamId(null);setOrderOpen(false);}
  }catch{if(live.current)setNotice('Couldn’t check the schedule. No changes saved.');}
  finally{lock.current=false;if(live.current){if(confirm){setPlan(null);setSelected([]);}setBusy(false);}}
 }
 const focusedReview=!!plan?.slots.length;
 const control=(label:string,onPress:()=>void,disabled=false,primary=false)=><Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} disabled={disabled} style={[primary?blueHourButtons.primary:blueHourButtons.tile,styles.control,primary&&styles.fullAction,disabled&&styles.disabled]}><Text style={blueHourButtons.label}>{label}</Text></Pressable>;
 // The closed ordinary entry is in Study's header; do not render a
 // second control after every session. Preserve an exceptional notice.
 if(props.headerEntry&&!open)return notice?<View style={review.panel} testID="study-slot-closed-notice"><Text accessibilityLiveRegion="polite" style={review.body}>{notice}</Text></View>:null;
 return <View style={[review.panel,styles.root]} testID="study-slot-planner">
  <Text ref={headingRef} {...(Platform.OS==='web'?{tabIndex:-1}:{})} style={review.heading} accessibilityRole="header">{revision?'Plan chapter revision':delay?'Review delayed study':'Find time to study'}</Text>
  {open&&revision&&!focusedReview&&<View testID="named-revision-source" style={styles.delayResult}><Text accessibilityRole="header" style={review.heading}>{revision.original.title} · {revision.chapter.title}</Text><Text style={review.body}>{revision.chapter.subject} · {formatProjectDate(revision.targetDay)} · {revision.minutes} min</Text><Text style={review.body}>{revision.due} saved recall {revision.due===1?'question':'questions'} due by this date · Active recall</Text></View>}
  {open&&revision&&focusedReview?null:open?<Text style={review.body}>{revision?'Choose free hours around class, rest and other commitments.':focusedReview?'Choose what to keep. Your existing commitments stay reserved.':delay?'Choose one affected session from today and the actual free hours today or on a later date. X keeps all other commitments, including private reminders, as saved.':"Choose when you're free over the next seven days. X finds space around tasks, routines, study, protected breaks and private reminders. Leave time free if you prefer."}</Text>:<Text style={review.body}>Give untimed blocks a quiet space, around your commitments.</Text>}
  {!focusedReview&&control(open?(revision?'Close revision plan':'Close time planner'):'Plan quiet study time',()=>{setOpen(!open);setPlan(null);setSelected([]);setNotice('');if(open){setDelay(false);setDelaySource(null);setTaskSpacing(undefined);setRevision(null);setPreferredExamId(null);setOrderOpen(false);}},busy)}
  {!open&&!!notice&&<Text accessibilityLiveRegion="polite" style={review.body}>{notice}</Text>}
  {open&&<>
   {!focusedReview&&<>
   {delay?<View style={styles.dayGrid} testID="delayed-study-choices">
    <Text accessibilityRole="header" style={review.heading}>Which block needs to move?</Text>
    {sources.length===0&&<Text style={review.body}>No pending timed study sessions are linked to today. Keep the plan as it is or use the regular planner.</Text>}
    {sources.map(s=>{const checked=delaySource!==null&&JSON.stringify(delaySource)===JSON.stringify(s);return <Pressable key={slotKey(s)} accessibilityRole="radio" accessibilityLabel={'Move '+s.title+' from '+s.time} accessibilityState={{checked}} disabled={busy} onPress={()=>{setDelaySource(s);setPlan(null);setSelected([]);setNotice('');}} style={[styles.delayChoice,checked&&styles.delaySelected]}><Text style={[review.heading,checked&&styles.delaySelectedInk]}>{checked?'✓ ':''}{s.title}</Text><Text style={[review.body,checked&&styles.delaySelectedInk]}>{s.exam} · {s.time} · {s.minutes} min{s.previous?.reminderTime?' · Study alert on':''}</Text></Pressable>})}
    {control('Keep my plan as it is',()=>{setOpen(false);setDelay(false);setDelaySource(null);setPlan(null);setSelected([]);setNotice('Nothing changed.');},busy)}
   </View>:null}
   {!delay&&!revision&&control(multi?'Use one study day':'Plan several study days',()=>{setMulti(v=>!v);setPlan(null);setSelected([]);setNotice('');},busy)}
   {revision?<Text style={review.body}>Selected day: {formatProjectDate(revision.targetDay)}</Text>:multi?<View style={styles.dayGrid}>
     <Text style={review.body}>Choose at least two dates. Use the same hours or choose different hours for each day; you can select individual sessions before saving.</Text>
     <View style={styles.dayChips}>{Array.from({length:7},(_,i)=>{const d=studySlotDay(props.today,i)!,checked=offsets.includes(i);return <Pressable key={d} accessibilityRole="checkbox" accessibilityLabel={'Study day '+d} accessibilityState={{checked}} aria-checked={checked} disabled={busy} onPress={()=>{setOffsets(before=>checked?before.filter(o=>o!==i):[...before,i].sort((a,b)=>a-b));setPlan(null);setSelected([]);setNotice('');}} style={[blueHourButtons.tile,styles.dayChip,checked&&styles.dayChipSelected]}><Text style={[blueHourButtons.label,styles.dayChipText]}>{checked?'✓':'□'} {i===0?'Today':i===1?'Tomorrow':formatProjectDate(d).split(' ').slice(0,2).join(' ')}</Text></Pressable>})}</View>
   </View>:<View style={styles.dateRow}>
    <Pressable accessibilityRole="button" accessibilityLabel="Previous study day" disabled={busy||offset===0} onPress={()=>{setOffset(v=>Math.max(0,v-1));setPlan(null);setSelected([]);setNotice('');}} style={[blueHourButtons.tile,styles.arrow,(busy||offset===0)&&styles.disabled]}><Text style={[blueHourButtons.label,styles.arrowLabel]}>‹</Text></Pressable>
    <View style={styles.dateLabel}>{delay&&<Text style={[review.body,styles.center]}>Move to</Text>}<Text accessibilityLiveRegion="polite" style={[review.heading,styles.center]}>{offset===0?'Today':offset===1?'Tomorrow':('In '+offset+' days')}</Text><Text style={[review.body,styles.center]}>{formatProjectDate(target)}</Text></View>
    <Pressable accessibilityRole="button" accessibilityLabel="Next study day" disabled={busy||offset===6} onPress={()=>{setOffset(v=>Math.min(6,v+1));setPlan(null);setSelected([]);setNotice('');}} style={[blueHourButtons.tile,styles.arrow,(busy||offset===6)&&styles.disabled]}><Text style={[blueHourButtons.label,styles.arrowLabel]}>›</Text></Pressable>
   </View>}
   <Text style={review.body}>{props.zone} · 24-hour time{taskSpacing?' · 5 min spacing around tasks':''}</Text>
   {multi&&control(separate?'Use same hours on all days':'Use different hours by day',()=>{
    if(!separate)setDayWindows(before=>{const next={...before};for(const offset of offsets){const d=studySlotDay(props.today,offset);if(d&&!next[d])next[d]={start,end};}return next;});
    setSeparate(v=>!v);setPlan(null);setSelected([]);setNotice('');
   },busy)}
   {multi&&separate?<View style={styles.dayGrid}>
    {offsets.map(offset=>{const d=studySlotDay(props.today,offset)!,value=dayWindows[d]??{start:'',end:''};
     const edit=(field:'start'|'end',text:string)=>{setDayWindows(before=>({...before,[d]:{...(before[d]??value),[field]:text}}));setPlan(null);setSelected([]);setNotice('');};
     return <View key={d} style={[review.divider,styles.dayWindow]}>
      <Text style={review.heading}>{formatProjectDate(d)}</Text>
      <View style={styles.row}>
       <View style={styles.field}><Text style={review.body}>From</Text><TextInput accessibilityLabel={'Free window start for '+d} style={styles.input} value={value.start} placeholder="17:00" maxLength={5} editable={!busy} onChangeText={v=>edit('start',v)}/></View>
       <View style={styles.field}><Text style={review.body}>Until</Text><TextInput accessibilityLabel={'Free window end for '+d} style={styles.input} value={value.end} placeholder="19:00" maxLength={5} editable={!busy} onChangeText={v=>edit('end',v)}/></View>
      </View>
     </View>;
    })}
   </View>:<View style={styles.row}>
    <View style={styles.field}><Text style={review.body}>From</Text><TextInput accessibilityLabel="Free window start" style={styles.input} value={start} placeholder="17:00" maxLength={5} editable={!busy} onChangeText={v=>{setStart(v);setPlan(null);setNotice('')}}/></View>
    <View style={styles.field}><Text style={review.body}>Until</Text><TextInput accessibilityLabel="Free window end" style={styles.input} value={end} placeholder="19:00" maxLength={5} editable={!busy} onChangeText={v=>{setEnd(v);setPlan(null);setNotice('')}}/></View>
   </View>}
   {!delay&&!revision&&(examChoices.length>1||preferredExamId!==null)&&<View style={styles.orderPanel} testID="study-order-choice">
    <Pressable accessibilityRole="button" accessibilityLabel="Choose study order" accessibilityState={{expanded:orderOpen||!preferredValid}} aria-expanded={orderOpen||!preferredValid} disabled={busy} onPress={()=>setOrderOpen(v=>!v)} style={styles.orderHeader}><View style={styles.orderBody}><Text style={styles.orderLabel}>Study order</Text><Text style={styles.orderText}>{preferredExam?preferredExam.title+' first':preferredValid?'Nearest deadline first':'Choose the order again'}</Text></View><Text style={styles.orderLabel}>{orderOpen||!preferredValid?'−':'+'}</Text></Pressable>
    {(orderOpen||!preferredValid)&&<View style={styles.dayGrid}>
     <Text style={styles.orderText}>Choose an exam to place first when a block fits. Other unscheduled study can still use any remaining time. This choice is just for this review.</Text>
     {!preferredValid&&<Text style={styles.delayAlert}>That exam has no eligible untimed blocks on the selected days. Choose again.</Text>}
     {[{cardId:null,title:'Nearest deadline first',deadline:'',sessions:0,minutes:0},...examChoices].map((c,index)=>{const checked=preferredExamId===c.cardId,duplicate=c.cardId!==null&&examChoices.filter(x=>x.title===c.title).length>1;const label=c.cardId===null?c.title:'Prioritize '+c.title+(duplicate?' · '+(c.deadline?formatProjectDate(c.deadline):'No date')+' · '+index:'');return <Pressable key={c.cardId??'default'} accessibilityRole="radio" accessibilityLabel={label} accessibilityState={{checked,disabled:busy}} aria-checked={checked} disabled={busy} onPress={()=>{setPreferredExamId(c.cardId);setOrderOpen(false);setPlan(null);setSelected([]);setNotice('');}} style={[styles.orderOption,checked&&styles.orderSelected]}><Text style={styles.orderLabel}>{checked?'✓ ':''}{c.title}</Text>{c.cardId!==null&&<Text style={styles.orderText}>{c.sessions} untimed {c.sessions===1?'block':'blocks'} · {c.minutes} min · {c.deadline?'Due '+formatProjectDate(c.deadline):'No saved date'}</Text>}</Pressable>})}
    </View>}
   </View>}
   {control(busy?'Checking schedule…':'Review study times',()=>void run(false),busy||!props.ready||props.projects.saving||multi&&offsets.length<2||delay&&!delaySource||!preferredValid,true)}
   </>}
   {!!notice&&<Text accessibilityLiveRegion="polite" style={review.body}>{notice}</Text>}
   {plan&&<View style={[review.divider,styles.results]} testID="study-slot-review">
    <Text style={review.heading}>{plan.slots.length?(revision?'Review revision time':'Your suggested study times'):'No study session fits this window'}</Text>
    {revision?<Text style={review.body}>{plan.slots.length?revision.due+' recall '+(revision.due===1?'question':'questions')+' due by this date. Only the new study block is saved; no grading, completion or alert.':'There is no free interval long enough. Edit the hours, or leave the day unchanged.'}</Text>:delay?<Text style={review.body}>Only the chosen study block can move. Fixed commitments and private reminders stay unchanged. Nothing moves until you save.</Text>:<Text style={review.body}>{plan.left+plan.slots.length-selected.length} untimed session{plan.left+plan.slots.length-selected.length===1?' will remain':'s will remain'} {plan.days?'across these days':'on '+(plan.day===props.today?'this day':formatProjectDate(plan.day))} if you save the selected times. Nothing moves until you save.</Text>}
    {!!plan.orderTitle&&<View style={styles.orderPanel}><Text style={styles.orderLabel}>Study order: {plan.window.preferredExamId?plan.orderTitle+' first':plan.orderTitle}</Text>{plan.window.preferredExamId&&!plan.slots.some(s=>s.cardId===plan.window.preferredExamId)&&<Text style={styles.orderText}>No block from your chosen exam fits these hours. Review the hours again or keep only the other times you want.</Text>}</View>}
    {(plan.days??[{day:plan.day,window:plan.window,slots:plan.slots,left:plan.left}]).map(d=><View key={d.day} style={styles.reviewDay}>
      {(plan.days||focusedReview)&&<><Text style={review.heading}>{formatProjectDate(d.day)}</Text><Text style={[review.body,styles.daySummary]}>{d.slots.length} suggested{d.left?' · '+d.left+' remain untimed':''}</Text><Text style={review.body}>Free window: {d.window.start} – {d.window.end}</Text></>}
      {d.slots.map(s=>{const k=slotKey(s),on=selected.includes(k);return <Pressable key={k} accessibilityRole="checkbox" accessibilityLabel={'Choose '+s.title+' at '+s.time+(plan.days?' on '+s.day:'')} accessibilityState={{checked:on}} aria-checked={on} disabled={busy}
        onPress={()=>setSelected(before=>on?before.filter(i=>i!==k):[...before,k])} style={[styles.choice,on?styles.choiceSelected:styles.choiceUnselected,busy&&styles.disabled]}>
        <Text style={[review.heading,on?styles.choiceSelectedInk:styles.choiceUnselectedInk]}>{on?'✓':'□'} {s.previous&&(!delaySource||delaySource.day===s.day)?s.previous.time+' → ':''}{s.time} · {s.minutes} min</Text><Text style={[review.body,on?styles.choiceSelectedInk:styles.choiceUnselectedInk]}>{s.title} · {s.exam}</Text>{delaySource&&delaySource.day!==s.day&&<><Text style={[review.body,on?styles.choiceSelectedInk:styles.choiceUnselectedInk]}>New date: {formatProjectDate(s.day)}</Text><Text style={[review.body,on?styles.choiceSelectedInk:styles.choiceUnselectedInk]}>Previously: {formatProjectDate(delaySource.day)} · {delaySource.time}</Text></>}{s.previous?.reminderTime&&<Text style={[review.body,styles.delayAlert]}>The old study alert at {s.previous.reminderTime} will be turned off. You can set a new one from the saved block.</Text>}
      </Pressable>})}
    </View>)}
    {!!plan.slots.length&&control(revision?'Save revision time':'Save selected study times',()=>void run(true),busy||!selected.length,true)}
    {focusedReview&&control('Edit availability',()=>{setPlan(null);setSelected([]);setNotice('');},busy)}
    {control(revision?'Cancel revision plan':delay?'Cancel suggested move':'Keep my plan as it is',()=>{setPlan(null);setSelected([]);setNotice('Nothing changed.');if(revision){setRevision(null);setOpen(false);}},busy)}
   </View>}
  </>}
 </View>
}
const styles=StyleSheet.create({daySummary:{fontWeight:'700'},orderPanel:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderWidth:1,borderRadius:8,padding:10,gap:7},orderHeader:{minHeight:44,flexDirection:'row',alignItems:'center',gap:8},orderBody:{flex:1,minWidth:0,gap:3},orderLabel:{fontSize:14,fontWeight:'800',color:semantic.plan.ink},orderText:{fontSize:13,lineHeight:18,color:semantic.plan.ink},orderOption:{backgroundColor:semantic.muted.surface,borderColor:semantic.muted.border,borderWidth:1,borderRadius:7,padding:9,minHeight:44,gap:4},orderSelected:{backgroundColor:semantic.care.surface,borderColor:semantic.care.ink,borderWidth:2},root:{gap:8,padding:12},dayGrid:{gap:4},dayWindow:{paddingVertical:7,gap:5},dayChips:{flexDirection:'row',flexWrap:'wrap',gap:6},dayChip:{minHeight:44,minWidth:75,flexGrow:1,justifyContent:'center',paddingHorizontal:8},delayChoice:{minHeight:52,padding:10,gap:4,backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderWidth:1,borderRadius:8},delaySelected:{backgroundColor:semantic.care.surface,borderColor:semantic.care.ink,borderWidth:2},delaySelectedInk:{color:semantic.care.ink},delayResult:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderWidth:1,borderRadius:8,padding:10,gap:5},delayAlert:{backgroundColor:semantic.pending.surface,color:semantic.pending.ink,padding:7,borderRadius:5},fullAction:{alignSelf:'stretch'},dayChipSelected:{borderWidth:2,borderColor:'#e4cf95'},dayChipText:{textAlign:'center',fontSize:12},dateRow:{flexDirection:'row',alignItems:'center',gap:8},dateLabel:{flex:1,minWidth:0},center:{textAlign:'center'},arrow:{width:44,minHeight:44,justifyContent:'center',alignItems:'center'},arrowLabel:{fontSize:24,lineHeight:30},row:{flexDirection:'row',gap:10},field:{flex:1,minWidth:0,gap:4},input:{minHeight:44,borderWidth:1,borderColor:'#9995b2',borderRadius:8,paddingHorizontal:10,backgroundColor:'#F7F2FF',color:'#32294A'},control:{minHeight:44,alignSelf:'flex-start',justifyContent:'center',paddingHorizontal:10},disabled:{opacity:.55},results:{gap:8,paddingTop:8},reviewDay:{gap:6,paddingTop:5},choice:{minHeight:56,justifyContent:'center',padding:10,gap:4,borderRadius:8,borderWidth:2},choiceSelected:{backgroundColor:semantic.care.surface,borderColor:semantic.care.ink},choiceSelectedInk:{color:semantic.care.ink},choiceUnselected:{backgroundColor:semantic.muted.surface,borderColor:semantic.muted.border},choiceUnselectedInk:{color:semantic.muted.ink}});

const paletteBase_review=review;
const paletteBase_blueHourButtons=blueHourButtons;
const paletteBase_styles=styles;
