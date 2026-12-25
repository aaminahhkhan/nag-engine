import {usePaletteStyles} from '../theme/PlayerPalette';
import {useEffect,useRef,useState} from 'react';
import {Pressable,Text,TextInput,View,StyleSheet} from 'react-native';
import {applyStudySlots,parseStudySlotSnapshot,proposeStudySlots,applyStudySlotBatch,parseStudySlotBatchSnapshot,proposeStudySlotBatch,type StudySlotDayPlan,type StudySlotDayWindow,verifyChatStudyWindowSeed,profileDayKey,studySlotDay,formatProjectDate,type NamedStudyBlock,type StudySlot,type StudySlotWindow} from '@foundation/core';
import type {useProjectCards} from '../lib/useProjectCards';
import {supabase} from '../lib/supabase';
import {agendaReview as review} from '../theme/blueHourAgendaReview';
import {blueHourButtons} from '../theme/blueHourButtons';

type Props={owner:string;today:string;zone:string;now:Date;ready:boolean;projects:ReturnType<typeof useProjectCards>;protectedBlocks:NamedStudyBlock[];verifyPrivatePlan?:()=>Promise<boolean>;initialOpen?:boolean;initialWindow?:StudySlotWindow;initialWindows?:StudySlotDayWindow[];initialDay?:string;initialZone?:string;onActiveChange?:(active:boolean)=>void;onSaved?:()=>void};
const slotKey=(s:StudySlot)=>JSON.stringify([s.cardId,s.sessionId]);

/** An explicit review of local time reservations; never creates task or alarm. */
export default function StudySlotPlanner(props:Props){
  const review=usePaletteStyles(paletteBase_review);
  const blueHourButtons=usePaletteStyles(paletteBase_blueHourButtons);
  const styles=usePaletteStyles(paletteBase_styles);

 const [open,setOpen]=useState(props.initialOpen===true),[start,setStart]=useState(props.initialWindow?.start??''),[end,setEnd]=useState(props.initialWindow?.end??'');
 const [offset,setOffset]=useState<number>(props.initialWindow?.dayOffset??0);
 const target=studySlotDay(props.today,offset)??props.today;
 const incoming=verifyChatStudyWindowSeed(props.initialWindows,props.today,props.zone,props.initialDay,props.initialZone);
 const [multi,setMulti]=useState(!!incoming),[offsets,setOffsets]=useState<number[]>(()=>incoming?.map(w=>Array.from({length:7},(_,i)=>studySlotDay(props.today,i)).indexOf(w.day)).filter(i=>i>=0)??[]);
 const [separate,setSeparate]=useState(!!incoming),[dayWindows,setDayWindows]=useState<Record<string,StudySlotWindow>>(()=>Object.fromEntries((incoming??[]).map(w=>[w.day,w.window])));
 const [plan,setPlan]=useState<{day:string;days?:StudySlotDayPlan[];windows?:StudySlotDayWindow[];window:StudySlotWindow;slots:StudySlot[];left:number}|null>(null);
 const [selected,setSelected]=useState<string[]>([]),[notice,setNotice]=useState(props.initialWindows&&!incoming?'The profile day or zone changed. Choose your study dates again.':''),[busy,setBusy]=useState(false);
 const latest=useRef(props);latest.current=props;
 const live=useRef(true),lock=useRef(false);
 useEffect(()=>{live.current=true;return()=>{live.current=false}},[]);
 useEffect(()=>{props.onActiveChange?.(open)},[open,props.onActiveChange]);
 useEffect(()=>()=>props.onActiveChange?.(false),[props.onActiveChange]);
 const initialIdentity=useRef([props.owner,props.today,props.zone].join('|'));
 useEffect(()=>{const identity=[props.owner,props.today,props.zone].join('|');if(initialIdentity.current===identity)return;initialIdentity.current=identity;setPlan(null);setSelected([]);setNotice('The calendar changed. Choose your study dates again.');setDayWindows({});setSeparate(false);setMulti(false);setOffsets([]);},[props.owner,props.today,props.zone]);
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
  if(!validOrigin(origin)){setNotice(confirm?'Your saved plan or calendar changed or is unavailable. No study times were saved. Reload before reviewing again.':'Wait for Agenda, study plans and protected time to load.');return;}
  const window=confirm&&plan?plan.window:{start:start.trim(),end:end.trim()};
  const wanted=confirm&&plan?plan.slots.filter(s=>selected.includes(slotKey(s))):[];
  if(confirm&&!wanted.length)return;
  lock.current=true;setBusy(true);setNotice('');
  if(!confirm){setPlan(null);setSelected([]);}
  try{
   const selectedDay=confirm&&plan?plan.day:target;
   if(origin.verifyPrivatePlan&&!await origin.verifyPrivatePlan()){if(live.current)setNotice('Saved study or protected-time records changed. Reload them before planning.');return;}
   const days=confirm&&plan?.days?plan.days.map(d=>d.day):multi?offsets.map(o=>studySlotDay(origin.today,o)).filter((d):d is string=>!!d).sort():null;
   if(days&&days.length<2){setNotice('Choose at least two dates, or use the one-day plan.');return;}
   const windows=confirm&&plan?plan.windows:days&&separate?days.map(day=>({day,window:{start:(dayWindows[day]?.start??'').trim(),end:(dayWindows[day]?.end??'').trim()}})):undefined;
   const batchWindow=windows??window;
   const fresh=days?await batchSnapshot(origin,days):await snapshot(origin,selectedDay);
   if(!fresh||!validOrigin(origin)){if(live.current)setNotice(days?'Couldn’t confirm all selected days. No changes saved. Refresh Agenda and try again.':selectedDay===origin.today?'Couldn’t confirm today’s schedule. No changes saved. Refresh Agenda and try again.':'Couldn’t confirm that day’s schedule. No changes saved. Refresh Agenda and try again.');return;}
   const checked=latest.current;
   if(checked.verifyPrivatePlan&&!await checked.verifyPrivatePlan()){if(live.current)setNotice('Saved study or protected-time records changed. Reload them before planning.');return;}
   if(!validOrigin(origin))return;
   const p=latest.current;
   if(JSON.stringify(p.protectedBlocks)!==JSON.stringify(checked.protectedBlocks)){setNotice('Your commitments changed. Review the available times again.');return;}
   if(!confirm){
    const proposal=Array.isArray(fresh)?proposeStudySlotBatch(p.projects.cards,fresh,batchWindow,p.protectedBlocks,p.now):proposeStudySlots(p.projects.cards,fresh,window,p.protectedBlocks,p.now);
    if('error'in proposal){setNotice(('day'in proposal&&typeof proposal.day==='string'&&proposal.day?formatProjectDate(proposal.day)+': ':'')+proposal.error);return;}
    setPlan({day:selectedDay,window,windows,...proposal});setSelected(proposal.slots.map(slotKey));return;
   }
   let applied=false;
   const protectedIdentity=JSON.stringify(p.protectedBlocks);
   const stillCurrent=()=>{const c=latest.current;return live.current&&c.owner===origin.owner&&c.today===origin.today&&c.zone===origin.zone&&c.ready&&profileDayKey(c.now,c.zone)===origin.today&&JSON.stringify(c.protectedBlocks)===protectedIdentity;};
   const ok=await p.projects.write(before=>{
    const current=latest.current;
    if(!stillCurrent())return before;
    const next=Array.isArray(fresh)?applyStudySlotBatch(before,fresh,batchWindow,current.protectedBlocks,current.now,wanted):applyStudySlots(before,fresh,window,current.protectedBlocks,current.now,wanted);
    if(next)applied=true;
    return next??before;
   },stillCurrent);
   if(!live.current)return;
   if(!ok){setNotice('Couldn’t save the slots. Your review is still here to retry.');return;}
   setPlan(null);setSelected([]);
   setNotice(applied?(p.onSaved?'':'Study times saved. No reminders were enabled.'):'The schedule changed. Review the available times again; nothing was saved.');
   if(applied){p.onSaved?.();setOpen(false);}
  }catch{if(live.current)setNotice('Couldn’t check the schedule. No changes saved.');}
  finally{lock.current=false;if(live.current)setBusy(false);}
 }
 const control=(label:string,onPress:()=>void,disabled=false)=><Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} disabled={disabled} style={[blueHourButtons.tile,styles.control,disabled&&styles.disabled]}><Text style={blueHourButtons.label}>{label}</Text></Pressable>;
 return <View style={[review.panel,styles.root]} testID="study-slot-planner">
  <Text style={review.heading} accessibilityRole="header">Find time to study</Text>
  {open?<Text style={review.body}>Choose when you're free over the next seven days. X finds space around tasks, routines, study, protected breaks and private reminders. Leave time free if you prefer.</Text>:<Text style={review.body}>Give untimed blocks a quiet space, around your commitments.</Text>}
  {control(open?'Close time planner':'Plan quiet study time',()=>{setOpen(!open);setPlan(null);setSelected([]);setNotice('');},busy)}
  {!open&&!!notice&&<Text accessibilityLiveRegion="polite" style={review.body}>{notice}</Text>}
  {open&&<>
   {control(multi?'Use one study day':'Plan several study days',()=>{setMulti(v=>!v);setPlan(null);setSelected([]);setNotice('');},busy)}
   {multi?<View style={styles.dayGrid}>
     <Text style={review.body}>Choose at least two dates. Use the same hours or choose different hours for each day; you can select individual sessions before saving.</Text>
     <View style={styles.dayChips}>{Array.from({length:7},(_,i)=>{const d=studySlotDay(props.today,i)!,checked=offsets.includes(i);return <Pressable key={d} accessibilityRole="checkbox" accessibilityLabel={'Study day '+d} accessibilityState={{checked}} aria-checked={checked} disabled={busy} onPress={()=>{setOffsets(before=>checked?before.filter(o=>o!==i):[...before,i].sort((a,b)=>a-b));setPlan(null);setSelected([]);setNotice('');}} style={[blueHourButtons.tile,styles.dayChip,checked&&styles.dayChipSelected]}><Text style={[blueHourButtons.label,styles.dayChipText]}>{checked?'✓':'□'} {i===0?'Today':i===1?'Tomorrow':formatProjectDate(d).split(' ').slice(0,2).join(' ')}</Text></Pressable>})}</View>
   </View>:<View style={styles.dateRow}>
    <Pressable accessibilityRole="button" accessibilityLabel="Previous study day" disabled={busy||offset===0} onPress={()=>{setOffset(v=>Math.max(0,v-1));setPlan(null);setSelected([]);setNotice('');}} style={[blueHourButtons.tile,styles.arrow,(busy||offset===0)&&styles.disabled]}><Text style={[blueHourButtons.label,styles.arrowLabel]}>‹</Text></Pressable>
    <View style={styles.dateLabel}><Text accessibilityLiveRegion="polite" style={[review.heading,styles.center]}>{offset===0?'Today':offset===1?'Tomorrow':('In '+offset+' days')}</Text><Text style={[review.body,styles.center]}>{formatProjectDate(target)}</Text></View>
    <Pressable accessibilityRole="button" accessibilityLabel="Next study day" disabled={busy||offset===6} onPress={()=>{setOffset(v=>Math.min(6,v+1));setPlan(null);setSelected([]);setNotice('');}} style={[blueHourButtons.tile,styles.arrow,(busy||offset===6)&&styles.disabled]}><Text style={[blueHourButtons.label,styles.arrowLabel]}>›</Text></Pressable>
   </View>}
   <Text style={review.body}>{props.zone} · 24-hour time</Text>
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
   {control(busy?'Checking schedule…':'Review study times',()=>void run(false),busy||!props.ready||props.projects.saving||multi&&offsets.length<2)}
   {!!notice&&<Text accessibilityLiveRegion="polite" style={review.body}>{notice}</Text>}
   {plan&&<View style={[review.divider,styles.results]} testID="study-slot-review">
    <Text style={review.heading}>{plan.slots.length?'Your suggested study times':'No study session fits this window'}</Text>
    <Text style={review.body}>{plan.left+plan.slots.length-selected.length} untimed session{plan.left+plan.slots.length-selected.length===1?' will remain':'s will remain'} {plan.days?'across these days':'on '+(plan.day===props.today?'this day':formatProjectDate(plan.day))} if you save the selected times. Nothing moves until you save.</Text>
    {(plan.days??[{day:plan.day,window:plan.window,slots:plan.slots,left:plan.left}]).map(d=><View key={d.day} style={styles.dayGrid}>
      {plan.days&&<><Text style={review.heading}>{formatProjectDate(d.day)} · {d.slots.length} suggested{d.left?' · '+d.left+' don’t fit':''}</Text><Text style={review.body}>Free window: {d.window.start} – {d.window.end}</Text></>}
      {d.slots.map(s=>{const k=slotKey(s),on=selected.includes(k);return <Pressable key={k} accessibilityRole="checkbox" accessibilityLabel={'Choose '+s.title+' at '+s.time+(plan.days?' on '+s.day:'')} accessibilityState={{checked:on}} aria-checked={on} disabled={busy}
        onPress={()=>setSelected(before=>on?before.filter(i=>i!==k):[...before,k])} style={[review.divider,styles.choice]}>
        <Text style={review.heading}>{on?'✓':'□'} {s.time} · {s.minutes} min</Text><Text style={review.body}>{s.title} · {s.exam}</Text>
      </Pressable>})}
    </View>)}
    {!!plan.slots.length&&control('Save selected study times',()=>void run(true),busy||!selected.length)}
    {control('Keep my plan as it is',()=>{setPlan(null);setSelected([]);setNotice('Nothing changed.');},busy)}
   </View>}
  </>}
 </View>
}
const styles=StyleSheet.create({root:{gap:8,padding:12},dayGrid:{gap:4},dayWindow:{paddingVertical:7,gap:5},dayChips:{flexDirection:'row',flexWrap:'wrap',gap:6},dayChip:{minHeight:44,minWidth:75,flexGrow:1,justifyContent:'center',paddingHorizontal:8},dayChipSelected:{borderWidth:2,borderColor:'#e4cf95'},dayChipText:{textAlign:'center',fontSize:12},dateRow:{flexDirection:'row',alignItems:'center',gap:8},dateLabel:{flex:1,minWidth:0},center:{textAlign:'center'},arrow:{width:44,minHeight:44,justifyContent:'center',alignItems:'center'},arrowLabel:{fontSize:24,lineHeight:30},row:{flexDirection:'row',gap:10},field:{flex:1,minWidth:0,gap:4},input:{minHeight:44,borderWidth:1,borderColor:'#9995b2',borderRadius:8,paddingHorizontal:10,backgroundColor:'#F7F2FF',color:'#32294A'},control:{minHeight:44,alignSelf:'flex-start',justifyContent:'center',paddingHorizontal:10},disabled:{opacity:.55},results:{gap:8,paddingTop:8},choice:{minHeight:44,justifyContent:'center',paddingVertical:6}});

const paletteBase_review=review;
const paletteBase_blueHourButtons=blueHourButtons;
const paletteBase_styles=styles;
