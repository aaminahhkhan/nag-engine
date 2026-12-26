import {usePaletteStyles} from '../theme/PlayerPalette';
import {useEffect,useRef,useState} from 'react';
import {Modal,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {formatProjectDate,guestTaskSame,makeGuestImportReview,routineDaysLabel,type GuestImportReview} from '@foundation/core';
import type {GuestPlannerState} from '../lib/useGuestPlanner';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {visualSemantics as semantic} from '../theme/visualSemantics';

export default function GuestImportModal({visible,guest,accountId,today,zone,busy,onClose,onImport,onCheck}:{visible:boolean;guest:GuestPlannerState;accountId:string;today:string;zone:string;busy:boolean;onClose:()=>void;onImport:(review:GuestImportReview)=>Promise<boolean>;onCheck:(review:GuestImportReview)=>Promise<'confirmed'|'not_found'|'blocked'>}){
  const buttons=usePaletteStyles(paletteBase_buttons);
  const s=usePaletteStyles(paletteBase_s);

 const [working,setWorking]=useState(false),[message,setMessage]=useState<string|null>(null),[reviews,setReviews]=useState<GuestImportReview[]>([]),[selected,setSelected]=useState<string[]>([]);
 const alive=useRef(true),lock=useRef(false),currentAccount=useRef(accountId),refreshRequested=useRef(false),reviewContext=useRef('');currentAccount.current=accountId;
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 const buildReviews=()=>guest.tasks.map(t=>guest.pendingImports.find(r=>r.task.id===t.id)??makeGuestImportReview(t,accountId,today,zone));
 const prepare=()=>{refreshRequested.current=false;const r=buildReviews();setReviews(r);setSelected(r.filter(v=>v.accountId===accountId).map(v=>v.task.id));setMessage(null);};
 useEffect(()=>{
  if(!visible){reviewContext.current='';refreshRequested.current=false;return;}
  if(!guest.ready||guest.loading||guest.damaged||lock.current)return;
  const context=accountId+'|'+today+'|'+zone;
  if(reviewContext.current!==context){reviewContext.current=context;prepare();}
 },[visible,guest.ready,guest.loading,guest.damaged,accountId,today,zone,working]);
 useEffect(()=>{if(visible&&refreshRequested.current&&!guest.loading&&!guest.damaged&&!lock.current)prepare();},[guest.loadRevision,guest.loading,visible]);
 const shown=reviews.filter(r=>guest.tasks.some(t=>t.id===r.task.id));
 const eligible=shown.filter(r=>r.accountId===accountId);
 const picks=eligible.filter(r=>selected.includes(r.task.id));
 const stalePick=reviews.some(r=>selected.includes(r.task.id)&&r.accountId===accountId&&!guest.tasks.some(t=>guestTaskSame(t,r.task)));
 const removeConfirmed=(id:string)=>{setReviews(old=>old.filter(r=>r.task.id!==id));setSelected(old=>old.filter(value=>value!==id));};
 const run=async()=>{
  if(lock.current||!picks.length||guest.loading||guest.damaged||stalePick)return;lock.current=true;setWorking(true);setMessage(null);
  let imported=0;
  try{
   for(const review of picks){
    if(!alive.current||currentAccount.current!==review.accountId)return;
    if(!await guest.beginImport(review)||!await onImport(review)||!alive.current||currentAccount.current!==review.accountId||!await guest.finishImport(review)){
     if(alive.current)setMessage(imported?imported+' imported. The remaining local tasks were kept for retry.':'Import not confirmed. Every unconfirmed local task was kept for retry.');return;
    }
    imported++;if(alive.current)removeConfirmed(review.task.id);
   }
   if(alive.current)setMessage(imported+' local task'+(imported===1?' was':'s were')+' imported without changing your reward ledger.');
  }finally{lock.current=false;if(alive.current)setWorking(false);}
 };
 const recover=async(review:GuestImportReview)=>{
  if(lock.current||review.accountId!==accountId||guest.loading||guest.damaged)return;
  lock.current=true;setWorking(true);setMessage(null);
  try{
   const status=await onCheck(review);
   if(!alive.current||currentAccount.current!==review.accountId)return;
   if(status==='confirmed'){
    if(await guest.finishImport(review)){removeConfirmed(review.task.id);setMessage('The previous import receipt was confirmed. Your original task is archived locally.');}
    else setMessage('The server confirmed the import but the local copy changed. Reload and recover it again.');
   }else if(status==='not_found'){
    if(await guest.resetImport(review)){
     const reopened=makeGuestImportReview(review.task,accountId,today,zone);
     setReviews(old=>old.map(r=>r.task.id===review.task.id?reopened:r));
     setMessage('No server receipt was found. This task can be reviewed again; nothing was imported.');
    }else setMessage('The local review changed. Reload before editing.');
   }else setMessage('The previous import could not be verified. Your exact local copy is unchanged. Review the account Agenda before trying again.');
  }finally{lock.current=false;if(alive.current)setWorking(false);}
 };
 const action=(label:string,onPress:()=>void,disabled=false,primary=false,utility=false)=><Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled}} disabled={disabled} onPress={onPress} style={[primary?s.primary:utility?s.utility:s.secondary,disabled&&s.disabled]}><Text style={[primary?buttons.label:utility?s.utilityText:s.secondaryText,disabled&&s.disabledText]}>{label}</Text></Pressable>;
 return <Modal visible={visible} transparent animationType="none" onRequestClose={working?()=>{}:onClose}><View style={s.backdrop}><View style={s.sheet} testID="guest-import-sheet" accessibilityViewIsModal>
  <View style={s.intro} testID="guest-import-intro"><Text accessibilityRole="header" style={[s.title,s.introInk]}>Import your offline plan?</Text>
  <Text style={[s.copy,s.introInk]}>Review the exact account plan for {formatProjectDate(today)} · {zone}. Imported tasks start pending (no XP, Coins or Trust); local completion history stays archived on this device.</Text></View>
  <Text style={s.selectionCount} accessibilityLiveRegion="polite" testID="guest-import-selection-count">{picks.length} of {shown.length} selected</Text>
  <ScrollView style={s.list} contentContainerStyle={{gap:8}} keyboardShouldPersistTaps="handled">{shown.map(r=>{
   const t=r.task,pending=guest.pendingImports.some(p=>p.task.id===t.id),allowed=r.accountId===accountId,checked=selected.includes(t.id)&&allowed,stale=!guest.tasks.some(current=>guestTaskSame(current,t));
   return <View key={t.id} style={[s.row,checked&&s.selectedRow,(!allowed||stale)&&s.warningRow]}>
    <Pressable accessibilityRole="checkbox" accessibilityLabel={'Import '+t.title} accessibilityState={{checked,disabled:working||busy||guest.loading||guest.damaged||!allowed||stale}} aria-checked={checked} disabled={working||busy||guest.loading||guest.damaged||!allowed||stale}
     onPress={()=>setSelected(old=>checked?old.filter(id=>id!==t.id):[...old,t.id])} style={[s.selection,checked&&s.selectionSelected]}><Text style={[s.item,checked&&s.selectionInk]}>{checked?'✓':'□'} · {t.title}</Text></Pressable>
    <Text style={s.copy}>{t.kind==='routine'?routineDaysLabel(t.routineDays)+' · starts '+formatProjectDate(r.targetDate!):formatProjectDate(r.targetDate!)}{t.scheduleTime?' · '+t.scheduleTime:''}{t.durationMinutes?' · '+t.durationMinutes+' min':''}{t.important?' · Priority':''}</Text>
    {!!r.targetDate&&r.targetDate!==t.occurrenceDate&&<Text style={[s.notice,s.warningNotice]}>Original date {formatProjectDate(t.occurrenceDate)} has passed. This review starts the account {t.kind==='routine'?'routine':'task'} on {formatProjectDate(r.targetDate)}; the original date stays in local history.</Text>}
    {(t.completed||!!t.completedDays?.length)&&<Text style={[s.notice,s.completedNotice]}>Completed locally{t.completedDays?.length?' · '+t.completedDays.length+' dated routine check-ins':''}. Original history retained in the local archive; no reward is imported.</Text>}
    {!allowed&&<Text style={[s.notice,s.warningNotice]}>A different account owns this pending review. Sign in to that account to recover it; the local copy is kept.</Text>}
    {stale&&<Text style={[s.notice,s.warningNotice]}>This local task changed. Reload before importing it.</Text>}
    {pending&&allowed&&!stale&&action('Verify pending: '+t.title,()=>void recover(r),working||busy||guest.loading||guest.damaged||!guest.ready)}
   </View>;
  })}
  {!shown.length&&<Text style={s.copy}>No remaining tasks in this review.</Text>}</ScrollView>
  {stalePick&&<Text accessibilityRole="alert" style={s.message}>A selected local task changed or was removed. Refresh the local review before importing anything.</Text>}
  {!!guest.error&&<Text accessibilityRole="alert" style={s.message}>{guest.error}</Text>}
  {!!message&&<Text accessibilityRole="alert" style={s.message}>{message}</Text>}
  {!working&&action('Refresh local review',()=>{refreshRequested.current=true;void guest.reload();},busy||guest.loading,false,true)}
  {action(working?'Importing…':picks.length===shown.length?'Import all local tasks':'Import selected local tasks',()=>void run(),working||busy||guest.loading||guest.damaged||stalePick||!picks.length||!guest.ready,true)}
  {action(shown.length===0?'Done':'Not now — keep local copy',onClose,working)}
 </View></View></Modal>;
}
const s=StyleSheet.create({backdrop:{flex:1,backgroundColor:'rgba(6,9,25,.78)',padding:12,justifyContent:'center'},sheet:{backgroundColor:blue.paper,borderColor:blue.gold,borderWidth:1,borderRadius:18,padding:14,maxHeight:'92%',flexShrink:1},title:{fontSize:22,fontWeight:'800',color:blue.ink},intro:{backgroundColor:semantic.care.surface,borderColor:semantic.care.border,borderWidth:1,borderRadius:12,padding:10},introInk:{color:semantic.care.ink},selectionCount:{fontSize:12,color:blue.ink,fontWeight:'800',marginTop:7},copy:{color:blue.secondary,lineHeight:20,marginTop:5},list:{maxHeight:360,flexShrink:1,flexGrow:0,marginVertical:8},row:{backgroundColor:'#fffdf7',borderColor:blue.paperBorder,borderWidth:1,borderRadius:10,padding:10},selectedRow:{borderColor:semantic.plan.border,borderLeftColor:semantic.plan.ink,borderLeftWidth:4},warningRow:{borderColor:semantic.pending.border,borderLeftColor:semantic.pending.ink,borderLeftWidth:4},selection:{minHeight:44,justifyContent:'center',paddingHorizontal:8,borderRadius:7},selectionSelected:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderWidth:1},selectionInk:{color:semantic.plan.ink},item:{color:blue.ink,fontWeight:'700'},notice:{color:blue.ink,fontSize:13,lineHeight:19,marginTop:4},warningNotice:{backgroundColor:semantic.pending.surface,color:semantic.pending.ink,borderRadius:6,padding:7},completedNotice:{backgroundColor:semantic.done.surface,color:semantic.done.ink,borderRadius:6,padding:7},message:{color:semantic.pending.ink,backgroundColor:semantic.pending.surface,padding:10,borderRadius:8,marginBottom:8},primary:{...buttons.primary,minHeight:48,alignItems:'center',justifyContent:'center',marginTop:6},secondary:{...buttons.tile,minHeight:44,alignItems:'center',justifyContent:'center',marginTop:8,backgroundColor:blue.paper,borderColor:blue.paperBorder,borderBottomColor:blue.paperBorder},secondaryText:{color:blue.ink,fontWeight:'800'},utility:{...buttons.tile,minHeight:44,alignItems:'center',justifyContent:'center',marginTop:8,backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderBottomColor:semantic.plan.ink},utilityText:{color:semantic.plan.ink,fontWeight:'800'},disabled:{backgroundColor:semantic.muted.surface,borderColor:semantic.muted.border,borderBottomColor:semantic.muted.border},disabledText:{color:semantic.muted.ink}});

const paletteBase_buttons=buttons;
const paletteBase_s=s;
