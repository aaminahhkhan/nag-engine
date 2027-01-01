import {useEffect,useRef,useState,type ComponentRef} from 'react';
import {Platform,Pressable,ScrollView,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import * as Crypto from 'expo-crypto';
import {type AgendaReadbackRow,type AgendaReadback,type ChatTaskBatch,type OfflineAgendaDraft,validateChatTaskBatch,formatProjectDate,type OfflineWorkGroup,type OfflineWorkKind} from '@foundation/core';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {agendaReview as reviewBase} from '../theme/blueHourAgendaReview';
import {blueHourButtons as buttonBase} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import BlueHourHeader from './BlueHourHeader';
import ChatTaskBatchReview,{type ChatTaskReviewRow} from './ChatTaskBatchReview';
import TaskPlanAdvicePanel from './TaskPlanAdvicePanel';
import {useTaskPlanAdvice,type TaskAdviceContext} from '../lib/useTaskPlanAdvice';
import type {useOfflineAgendaDraft} from '../lib/useOfflineAgendaDraft';
import type {useOfflineTaskStatus} from '../lib/useOfflineTaskStatus';
import {OFFLINE_STATUS_LIMIT} from '@foundation/core';
import type {useOfflineMoveIntent} from '../lib/useOfflineMoveIntent';
import OfflineMovePanel from './OfflineMovePanel';
import OfflineReviewStatus from './OfflineReviewStatus';
import LargeAgendaRows,{useLargeAgendaRows} from './LargeAgendaRows';
import {blueHourHome as blue} from '../theme/blueHourHome';

type Props={owner:string;online:boolean;refreshing:boolean;adviceContext?:TaskAdviceContext;groups:readonly OfflineWorkGroup[];snapshot:AgendaReadback|null;today:string|null;zone:string|null;
 drafts:ReturnType<typeof useOfflineAgendaDraft>;statusIntent:ReturnType<typeof useOfflineTaskStatus>;moveIntent:ReturnType<typeof useOfflineMoveIntent>;onRetry:()=>void;onHome:()=>void;onOpen:()=>void;onChat:()=>void;onCards:()=>void;onAgenda:()=>void;onSignOut:()=>void;
 onHealth?:()=>void;onSettings?:()=>void;onPrivacy:()=>void;onSubmit:(batch:ChatTaskBatch)=>Promise<'saved'|'stale'|'unconfirmed'>;explicit:boolean};
const rowsOf=(record:OfflineAgendaDraft|null):ChatTaskReviewRow[]=>record?.batch.rows.map((row,index)=>({...row,key:String(index),duration:row.durationMinutes===null?'':String(row.durationMinutes),selected:true}))??[];

export default function OfflineAgendaScreen(props:Props){
 const review=usePaletteStyles(reviewBase),buttons=usePaletteStyles(buttonBase),styles=usePaletteStyles(base);
 const compact=useWindowDimensions().width<360;
 const scroll=useRef<ComponentRef<typeof ScrollView>>(null),draftOffset=useRef<number|null>(null),editorOffset=useRef<number|null>(null),sectionOffsets=useRef<Partial<Record<OfflineWorkKind,number>>>({});
 const sectionRefs=useRef<Partial<Record<OfflineWorkKind|'editor',ComponentRef<typeof View>|null>>>({});
 const [rows,setRows]=useState<ChatTaskReviewRow[]>([]),[editing,setEditing]=useState(false),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[confirmDiscard,setConfirmDiscard]=useState(false);
 const latest=useRef(props);latest.current=props;
 const alive=useRef(true),submitting=useRef(false),serial=useRef(8);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 const [moveSource,setMoveSource]=useState<AgendaReadbackRow|null>(null);
 const closeMove=()=>setMoveSource(null);
 useEffect(()=>{setMoveSource(null);},[props.online,props.owner,props.today,props.zone]);
 const record=props.drafts.record,uncertain=record?.stage==='uncertain',intent=props.statusIntent;
 const groups=props.groups;
 const savedRows=props.snapshot?.rows??[];
 const cacheRows=useLargeAgendaRows(JSON.stringify([props.owner,props.snapshot?.day,props.snapshot?.confirmedAt]),savedRows);

 const [loadedRecord,setLoadedRecord]=useState<OfflineAgendaDraft|null|undefined>(undefined);
 const rowsReady=props.drafts.ready&&loadedRecord===record;
 const advisor=useTaskPlanAdvice({owner:props.owner,today:props.today??'',zone:props.zone??'',active:props.online&&!uncertain&&editing&&rowsReady,
  revision:JSON.stringify([record?.batch.id??null,record?.savedDay??null,record?.savedZone??null,rows]),
  inputs:rows.filter(row=>row.selected).map(row=>({title:row.title,day:row.day.trim(),duration:row.duration,kind:'one_off' as const})),context:props.adviceContext});

 useEffect(()=>{
  if(!props.drafts.ready){setLoadedRecord(undefined);return;}
  setRows(rowsOf(record));setEditing(!!record);setConfirmDiscard(false);setLoadedRecord(record);
 },[props.drafts.ready,record]);
 const action=(label:string,onPress:()=>void,disabled=false)=> <Pressable accessibilityRole="button" disabled={disabled} accessibilityState={{disabled}}
  onPress={onPress} style={[buttons.tile,styles.button,disabled&&styles.disabled]}><Text style={buttons.label}>{label}</Text></Pressable>;
 const statusButton=(label:string,visible:string,onPress:()=>void,disabled=false,kind:'tile'|'primary'|'danger'|'care'|'plan'='tile',wide=false)=>
  <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled}} disabled={disabled}
    onPress={onPress} style={({pressed})=>[kind==='care'||kind==='plan'?buttons.tile:buttons[kind],styles.button,kind==='care'?styles.careButton:kind==='plan'?styles.planButton:null,disabled&&styles.disabled,wide&&styles.quickWide,pressed&&buttons.pressed]}>
    <Text style={[kind==='care'?styles.careLabel:kind==='plan'?styles.planLabel:kind==='danger'?buttons.dangerLabel:buttons.label,wide&&styles.quickCentered]}>{visible}</Text>
  </Pressable>;
 const jumpToDrafts=()=>{if(draftOffset.current!==null)scroll.current?.scrollTo({y:Math.max(0,draftOffset.current-12),animated:false});};
 const jumpToReview=(kind:OfflineWorkKind)=>{
  const editor=kind==='drafts'&&!!sectionRefs.current.editor&&editorOffset.current!==null;
  const y=kind==='drafts'?(editor?editorOffset.current:draftOffset.current):sectionOffsets.current[kind];
  if(y===null||y===undefined)return;
  scroll.current?.scrollTo({y:Math.max(0,y-12),animated:false});
  // Keyboard users should continue from the chosen section, not from an
  // off-screen shortcut. Do not focus editable text or open a mobile keyboard.
  if(Platform.OS==='web')requestAnimationFrame(()=>{
   if(!alive.current)return;
   (sectionRefs.current[editor?'editor':kind] as unknown as {focus?:(options?:{preventScroll:boolean})=>void}|null)?.focus?.({preventScroll:true});
  });
 };
 const addRow=()=>{props.onOpen();setNotice('');setEditing(true);setRows(v=>[...v,{key:String(++serial.current),title:'',day:props.today??'',effort:2,important:false,selected:true,duration:''}].slice(0,8));};

 async function save(){
  if(submitting.current||!rowsReady)return;
  const origin=latest.current,cur=origin.drafts.record;
  const selected=rows.filter(row=>row.selected);
  if(!uncertain&&selected.some(row=>row.duration!==''&&!/^\d{1,4}$/.test(row.duration))){setNotice('Enter whole minutes from 1 to 1440.');return;}
  const batch:ChatTaskBatch=uncertain&&cur?cur.batch:{id:Crypto.randomUUID(),...(origin.online&&origin.today&&origin.zone?{calendar:{owner:origin.owner,day:origin.today,zone:origin.zone}}:{}),rows:selected.map(row=>({
   title:row.title.trim(),day:row.day.trim(),durationMinutes:row.duration===''?null:Number(row.duration),effort:row.effort,important:row.important}))};
  if(!validateChatTaskBatch(batch)){setNotice('Check the title, exact date, effort and optional minutes for each selected task.');return;}
  if(origin.online&&!uncertain){
   if(!origin.today||!origin.zone){setNotice('Refresh the profile calendar before sending this draft.');return;}
   const limit=new Date(Date.parse(origin.today+'T00:00Z')+365*86400000).toISOString().slice(0,10);
   if(batch.rows.some(r=>r.day<origin.today!||r.day>limit)){setNotice('Review each date in the current profile calendar. Choose today or a date within the next year.');return;}
  }
  const same=()=>alive.current&&latest.current.owner===origin.owner&&
    (!origin.online||latest.current.online&&latest.current.today===origin.today&&latest.current.zone===origin.zone);
  if(origin.online&&!uncertain){
    const proceed=await advisor.beforeSave();
    if(!proceed||!same()||latest.current.drafts.record!==cur||submitting.current)return;
  }
  submitting.current=true;setBusy(true);setNotice('');setConfirmDiscard(false);
  try{
   if(uncertain&&!origin.online){setNotice('This exact request may already be saved. Connect to check or retry it.');return;}
   const next:OfflineAgendaDraft=uncertain&&cur?cur:{version:1,owner:origin.owner,
     stage:origin.online?'uncertain':'draft',savedDay:origin.today,savedZone:origin.zone,batch};
   if(!uncertain&&!await origin.drafts.write(next,same)){if(alive.current)setNotice('Could not save the exact local copy. Nothing was sent.');return;}
   if(!origin.online){if(alive.current)setNotice('Saved on this device. Nothing was sent, scheduled or rewarded.');return;}
   if(!same()||!await latest.current.drafts.verifyExact(batch.id)||!same()){if(alive.current)setNotice('The calendar changed. Keep the saved exact review and retry when connected.');return;}
   const result=await origin.onSubmit(batch);
   if(!alive.current)return;
   // Use the storage hook's latest account-owned generation for exact removal.
   if(result==='saved'){
    const removed=await latest.current.drafts.write(null,()=>alive.current&&latest.current.owner===origin.owner,batch.id);
    setNotice(removed?'Tasks confirmed in Agenda. No reminders were created.':'Tasks were confirmed, but the retry copy remains. Retry the exact request to clear it safely.');
    if(removed){setRows([]);setEditing(false);}
   }else if(result==='stale'){
    const updated={...next,stage:'draft' as const,batch:{id:batch.id,rows:batch.rows}};
    const ok=await latest.current.drafts.write(updated,()=>alive.current&&latest.current.owner===origin.owner,batch.id);
    setNotice(ok?'Those dates have changed. Review them and send again; nothing was added.':'The review needs rechecking; the local copy remains.');
   }else setNotice('The server result could not be confirmed. Keep and retry the exact request to avoid duplicates.');
  }finally{if(alive.current)setBusy(false);submitting.current=false;}
 }
 async function discard(){
  if(submitting.current||!rowsReady)return;
  if(uncertain&&!confirmDiscard){setConfirmDiscard(true);setNotice('This request may already exist in Agenda. Close its local retry copy only if you have checked or no longer need it.');return;}
  if(record&&!await props.drafts.write(null,()=>true,record.batch.id)){setNotice('Could not remove the saved draft. Nothing was deleted from Agenda.');return;}
  setRows([]);setEditing(false);setConfirmDiscard(false);setNotice('Local draft closed. Nothing was removed from Agenda.');
 }

 return <View style={[review.root,{flex:1}]} testID="offline-agenda">
  <BlueHourHeader titleStyle={compact?styles.compactTitle:undefined} title={props.online?(intent.items.length||intent.damaged||props.moveIntent.items.length||props.moveIntent.damaged?'Saved offline work':'Saved task drafts'):'Agenda unavailable'} back={{label:'Home',onPress:props.onHome,disabled:busy}} action={{label:'Refresh',onPress:props.onRetry,disabled:props.refreshing||busy}}/>
  <ScrollView ref={scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
   {props.online&&<OfflineReviewStatus tone="care" label="Connected · review only"
     copy={props.today&&props.zone?'Current calendar: '+formatProjectDate(props.today)+' · '+props.zone+'. Nothing sends automatically.':'Refresh to verify your calendar. Nothing sends automatically.'}
     testID="offline-review-context"/>}
   {props.online&&groups.length>1&&<View style={styles.reviewShortcuts} testID="offline-review-shortcuts">
    <Text accessibilityRole="header" style={review.heading}>Choose what to review</Text>
    {groups.map(group=><Pressable key={group.kind} accessibilityRole="button" accessibilityLabel={{drafts:'Review task drafts',checks:'Review check intentions',edits:'Review edit notes'}[group.kind]} accessibilityState={{disabled:busy}} disabled={busy} onPress={()=>jumpToReview(group.kind)} style={({pressed})=>[styles.reviewShortcut,group.unreadable||group.uncertain?styles.shortcutAttention:group.kind==='checks'?styles.shortcutCare:styles.shortcutPlan,pressed&&buttons.pressed]}>
     <View style={styles.shortcutCopy}><Text style={styles.shortcutTitle}>{group.summary}</Text>{(group.unreadable||group.uncertain)&&<Text style={styles.shortcutStatus}>{group.unreadable?'Check the local copy':'An exact receipt needs checking'}</Text>}</View>
     <Text accessible={false} style={styles.shortcutTitle}>↓</Text>
    </Pressable>)}
   </View>}
   {!props.online&&<View style={review.panel}>
    <OfflineReviewStatus tone="pending" label="Offline · read-only" copy="Live Agenda is unavailable. Saved checks, rewards and reminders stay unchanged." testID="offline-readback-context"/>
    <View testID="offline-quick-actions" style={styles.quickTools}>
      <Text accessibilityRole="header" style={review.heading}>Keep working offline</Text>
      <Text style={review.body}>Draft tasks or open your private device tools.</Text>
      <View style={styles.quickRow}>
        <Pressable accessibilityRole="button" accessibilityLabel="Go to task drafts" accessibilityState={{disabled:busy}} disabled={busy} onPress={jumpToDrafts} style={({pressed})=>[buttons.primary,styles.quickPrimary,busy&&styles.disabled,pressed&&buttons.pressed]}><Text style={styles.quickPrimaryLabel}>Task drafts ↓</Text></Pressable>
        {statusButton('Chat with X','Chat with X',props.onChat,busy,'plan',true)}
      </View>
      <View style={styles.quickRow}>
        {statusButton('Study & project cards','Study & project cards',props.onCards,busy,'plan',true)}
        {props.onHealth?statusButton('Private health log','Health log',props.onHealth,busy,'care',true):statusButton('Your data & privacy','Your data & privacy',props.onPrivacy,busy,'care',true)}
      </View>
      {!!props.onHealth&&statusButton('Your data & privacy','Your data & privacy',props.onPrivacy,busy,'care',true)}
    </View>
    <View style={styles.snapshotHeading}><Text accessibilityRole="header" style={review.heading}>Your last confirmed plan</Text>
    <Text style={review.body}>Keep notes for today’s verified tasks. Nothing sends automatically.</Text></View>
    {props.snapshot?<><Text style={review.body}>Saved {new Date(props.snapshot.confirmedAt).toLocaleString(undefined,{timeZone:props.snapshot.zone})} · {props.snapshot.zone}</Text>
      {props.snapshot.version===2&&<OfflineReviewStatus tone="pending" label="One day saved" copy={formatProjectDate(props.snapshot.day)+' is saved in full. The week was too large for the device copy; upcoming days are not available offline. Refresh when connected.'} testID="offline-readback-day-only"/>}
      {props.snapshot.rows.length===0?<Text style={review.body}>{props.snapshot.version===2?'No scheduled tasks on that saved date.':'No scheduled tasks in that saved read.'}</Text>:cacheRows.visible.map((row,index)=><View key={row.id} style={styles.readbackRow}>
       {(index===0||props.snapshot!.rows[index-1].day!==row.day)&&<Text style={review.heading}>{formatProjectDate(row.day)}</Text>}
       <Text style={styles.rowTitle}>{row.title}</Text>
       <Text style={review.body}>{row.clockNeedsReview?'Clock needed review':row.time??'Any time'}{row.minutes?' · '+row.minutes+' min':''} · Last saved: {row.status==='done'?'checked':row.status==='skipped'?'skipped':'open'}</Text>
       <View style={styles.actions}>{row.offlineSource&&row.day===props.today&&props.snapshot?.zone===props.zone&&(
        intent.items.some(i=>i.request.source.id===row.id)?<Text style={review.body}>Intention saved separately. Last saved status is unchanged.</Text>:
        statusButton((row.status==='done'?'Record undo intention for ':'Record completion intention for ')+row.title,row.status==='done'?'Note undo':'Note completion',()=>{props.onOpen();void intent.capture(row.offlineSource!);},!intent.ready||intent.busy||busy||props.refreshing||intent.items.length>=OFFLINE_STATUS_LIMIT,'care')
       )}
       {row.kind==='one_off'&&row.status==='pending'&&row.offlineSource&&row.day===props.today&&props.snapshot?.zone===props.zone&&!props.moveIntent.items.some(note=>note.source.id===row.id)&&statusButton('Record edit note for '+row.title,'Note an edit',()=>{props.onOpen();setMoveSource(row);},!props.moveIntent.ready||props.moveIntent.busy||busy||props.refreshing,'plan')}</View>
       {moveSource?.id===row.id&&<OfflineMovePanel moves={props.moveIntent} online={props.online} today={props.today} zone={props.zone} source={moveSource} onClose={closeMove}/>}
      </View>)}
      <LargeAgendaRows shown={cacheRows.visible.length} total={cacheRows.total} long={cacheRows.long} showMore={cacheRows.showMore}/>
    </>:<Text style={review.body}>There is no readable confirmed plan for this account on this device yet.</Text>}
   </View>}
   {!moveSource&&<View ref={node=>{sectionRefs.current.edits=node;}} testID="offline-edit-anchor" {...(Platform.OS==='web'?{tabIndex:-1}:{})} onLayout={event=>{sectionOffsets.current.edits=event.nativeEvent.layout.y;}}><OfflineMovePanel moves={props.moveIntent} online={props.online} today={props.today} zone={props.zone} source={null} onClose={closeMove}/></View>}
   <View style={review.panel} testID="offline-status-intentions" ref={node=>{sectionRefs.current.checks=node;}} {...(Platform.OS==='web'?{tabIndex:-1}:{})} onLayout={event=>{sectionOffsets.current.checks=event.nativeEvent.layout.y;}}>
    <Text accessibilityRole="header" style={review.heading}>Offline check intentions</Text>
    <Text style={review.body}>{props.online?'Check each live task first. Only an explicit Apply updates Agenda.':'These are notes about what you want to check or undo, not completed tasks. Nothing is sent on reconnect.'}</Text>
    {!intent.ready&&!intent.damaged&&action('Reload offline checks',intent.retry,intent.busy)}
    {intent.damaged&&action(intent.confirmDamaged?'Confirm close unreadable copy':'Close unreadable check copy',intent.discardDamaged,intent.busy)}
    {!!intent.notice&&!intent.items.some(i=>i.request.request_id===intent.noticeTarget)&&<Text accessibilityLiveRegion="polite" style={review.body}>{intent.notice}</Text>}
    {intent.ready&&!intent.items.length&&<Text style={review.body}>No saved check intentions.</Text>}
    {intent.items.length>=OFFLINE_STATUS_LIMIT&&<Text style={review.body}>30 intentions saved. Review or discard one before recording another.</Text>}
    {intent.items.map(item=>{const request=item.request,id=request.request_id,title=request.source.title,uncertain=item.stage==='uncertain';
      const older=!!props.today&&!!props.zone&&(request.day!==props.today||request.zone!==props.zone);
      const reviewed=props.online&&!older&&intent.reviewedId===id;
      return <View key={id} style={styles.intentRow}>
      <Text style={styles.rowTitle}>{request.desired==='done'?'Complete: ':'Undo: '}{title}</Text>
      <Text style={review.body}>{formatProjectDate(request.day)} · {request.zone} · {request.source.status==='done'?'Last saved checked':'Last saved open'}</Text>
      {reviewed?<OfflineReviewStatus tone="care" label="Verified · ready for your decision" copy={uncertain?"No saved receipt yet. The live task still matches. Apply only if you want to retry it.":"The exact live task still matches. Apply only if this is the check you want."} testID="offline-check-calendar-ready"/>
       :uncertain?<OfflineReviewStatus tone="plan" label="Exact receipt pending" copy={older?'The saved request is from an older calendar. Check its exact receipt; no new check can be applied.':'The request may have saved. Check its exact receipt before doing anything else.'} testID="offline-check-receipt-pending"/>
       :older?<OfflineReviewStatus tone="pending" label="Older calendar · not applicable" copy="Original day or time zone changed. Check its saved result or discard; no new check can be applied here." testID="offline-check-calendar-older"/>
       :<OfflineReviewStatus tone="muted" label="Local intention only" copy="This note has not changed Agenda. Check the saved task when connected." testID="offline-check-calendar-current"/>}
      <View style={styles.actions}>
       {props.online&&statusButton('Check live task '+title,'Check live task',()=>void intent.check(id),intent.busy||props.refreshing||busy)}
       {reviewed&&statusButton('Apply '+(request.desired==='done'?'completion for ':'undo for ')+title,request.desired==='done'?'Apply completion':'Apply undo',()=>void intent.apply(id),intent.busy||props.refreshing||busy,'primary')}
       {!uncertain&&statusButton('Discard intention for '+title,'Discard',()=>void intent.remove(id),intent.busy||busy,'danger')}
       {uncertain&&props.online&&statusButton('Close exact request for '+title,'Close exact request',()=>void intent.cancel(id),intent.busy||props.refreshing||busy,'danger')}
      </View>
      {!!intent.notice&&intent.noticeTarget===id&&<Text accessibilityLiveRegion="polite" style={review.body}>{intent.notice}</Text>}
     </View>;})}
   </View>
   <View testID="offline-draft-section" ref={node=>{sectionRefs.current.drafts=node;}} {...(Platform.OS==='web'?{tabIndex:-1}:{})} onLayout={event=>{draftOffset.current=event.nativeEvent.layout.y;}} style={[review.panel,styles.draftPanel]}>
    <Text accessibilityRole="header" style={review.heading}>Task drafts on this device</Text>
    <Text style={review.body}>{props.online?'Review the exact dates in your current profile calendar, then choose what to add.':'You can write up to eight dated tasks. They stay private on this device until you explicitly review and send them when connected.'}</Text>
    {!props.online&&!!props.zone&&<Text style={review.body}>Last known calendar: {props.zone}{props.today?' · '+formatProjectDate(props.today):''}</Text>}
    {!props.zone&&<Text style={review.body}>No verified profile timezone. Enter an exact date and review it after reconnecting.</Text>}
    {!!record&&<OfflineReviewStatus tone={record.stage==='uncertain'?'plan':'muted'} label={record.stage==='uncertain'?'Exact request awaiting confirmation':'Saved local draft'} copy={record.stage==='uncertain'?(record.batch.calendar?'Retry the same request, not a new draft. Reviewed '+formatProjectDate(record.batch.calendar.day)+' · '+record.batch.calendar.zone+'.':'Older recovery copy: check the existing receipt only. Nothing new will be sent.') :record.savedZone?'Original calendar: '+record.savedZone+'. You can revise the dates before sending.':'Review the exact dates before sending.'}/>}
    {!!props.drafts.error&&<><Text style={review.body} accessibilityLiveRegion="polite">{props.drafts.error}</Text>{action('Reload task drafts',props.drafts.retry,busy)}</>}
    {rowsReady&&!uncertain&&rows.length<8&&action(editing?'Add another draft':'New task draft',addRow,busy)}
    {!!notice&&<Text style={review.body} accessibilityLiveRegion="polite">{notice}</Text>}
   </View>
   {rowsReady&&editing&&rows.length>0&&<View testID="offline-draft-editor-anchor" ref={node=>{sectionRefs.current.editor=node;}} {...(Platform.OS==='web'?{tabIndex:-1}:{})} onLayout={event=>{editorOffset.current=event.nativeEvent.layout.y;}}><ChatTaskBatchReview rows={rows} frozen={uncertain} saving={busy||props.drafts.saving||advisor.checking} error="" today={props.today??''}
    advice={props.online&&!uncertain?<TaskPlanAdvicePanel advisor={advisor}/>:undefined}
    note={uncertain?'The request is frozen. A retry checks the same exact payload.':props.online?'Check each date and estimate. Sending requires confirmation; no phone reminder is created.':'These are local drafts. Save them here, then review before adding to Agenda.'}
    saveDisabled={uncertain&&!props.online} saveLabel={uncertain?(props.online?'Retry exact task request':'Connect to retry exact request'):props.online?(advisor.keep?'Keep and add selected tasks':'Review and add selected tasks'):'Save drafts on this device'}
    discardLabel={uncertain?'Close retry copy':'Discard offline drafts'}
    onChange={(key,patch)=>setRows(v=>v.map(row=>row.key===key?{...row,...patch}:row))}
    onSave={()=>void save()} onDiscard={()=>void discard()} onAgenda={props.onAgenda}/></View>}
   <View style={[review.panel,styles.secondaryPanel]}>
    <Text style={review.eyebrow}>OTHER TOOLS</Text>
    <View style={styles.actions}>{props.online&&<>{action('Chat with X',props.onChat,busy)}{action('Study & project cards',props.onCards,busy)}
    {!!props.onHealth&&action('Private health log',props.onHealth,busy)}</>}{!!props.onSettings&&action('Settings',props.onSettings,busy)}{action('Sign out on this device',props.onSignOut,busy)}</View>
   </View>
  </ScrollView>
 </View>;
}
const base=StyleSheet.create({
 reviewShortcuts:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:10,padding:10,gap:6},
 reviewShortcut:{minHeight:48,borderRadius:6,borderWidth:1,borderBottomWidth:3,flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:9,paddingVertical:7,gap:8},
 shortcutPlan:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderBottomColor:semantic.plan.ink},
 shortcutCare:{backgroundColor:semantic.care.surface,borderColor:semantic.care.border,borderBottomColor:semantic.care.ink},
 shortcutAttention:{backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border,borderBottomColor:semantic.pending.ink},
 shortcutCopy:{flex:1,minWidth:0,gap:2},shortcutTitle:{color:blue.ink,fontWeight:'800',fontSize:13,lineHeight:18},shortcutStatus:{color:blue.ink,fontSize:12,lineHeight:16},
 compactTitle:{fontSize:16,lineHeight:20},content:{padding:12,gap:12,paddingBottom:30},button:{minHeight:44,minWidth:44,paddingHorizontal:10,justifyContent:'center',alignSelf:'flex-start'},careButton:{backgroundColor:semantic.care.surface,borderColor:semantic.care.ink,borderBottomColor:semantic.care.ink},planButton:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.ink,borderBottomColor:semantic.plan.ink},careLabel:{color:semantic.care.ink,fontWeight:'800'},planLabel:{color:semantic.plan.ink,fontWeight:'800'},disabled:{opacity:.55},rowTitle:{color:blue.ink,fontSize:16,lineHeight:22,fontWeight:'800'},readbackRow:{borderTopColor:blue.paperBorder,borderTopWidth:1,paddingTop:10,gap:5},intentRow:{backgroundColor:'#fff7e8',borderColor:blue.paperBorder,borderWidth:1,borderRadius:9,padding:10,gap:7},draftPanel:{borderLeftWidth:4,borderLeftColor:semantic.plan.border},secondaryPanel:{backgroundColor:semantic.muted.surface,borderColor:semantic.muted.border},quickTools:{gap:7,backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderWidth:1,borderRadius:9,padding:9},quickRow:{flexDirection:'row',gap:7},quickWide:{flex:1,minWidth:44,alignSelf:'stretch',alignItems:'center'},quickCentered:{textAlign:'center',flexShrink:1},quickPrimary:{flex:1,minHeight:44,minWidth:44,paddingHorizontal:12,justifyContent:'center',alignItems:'center'},quickPrimaryLabel:{color:blue.cream,fontWeight:'800',textAlign:'center'},snapshotHeading:{borderTopWidth:1,borderTopColor:blue.paperBorder,paddingTop:10,gap:5},actions:{flexDirection:'row',flexWrap:'wrap',gap:8}});
