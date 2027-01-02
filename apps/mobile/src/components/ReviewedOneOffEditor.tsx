import {useEffect,useRef,useState} from 'react';
import {Modal,Pressable,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native';
import * as Crypto from 'expo-crypto';
import {formatProjectDate,parseOneOffEditReview,validReviewedOneOffEdit,sameChatMoveSource,type ChatMoveSeed,type OneOffEditSource,type ReviewedOneOffEdit,type OneOffEditChange} from '@foundation/core';
import {useReviewedOneOffEdit} from '../lib/useReviewedOneOffEdit';
import {supabase} from '../lib/supabase';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {theme} from '../theme/theme';
import {visualSemantics as semantic} from '../theme/visualSemantics';

type Props={owner:string;today:string;zone:string;occurrenceId:string|null;initialArchive?:boolean;chatSeed?:ChatMoveSeed;fromOfflineNote?:boolean;verify:(request:ReviewedOneOffEdit)=>Promise<string|null>;onClose:()=>void;onSaved:(outcome:'saved'|'archived',request:ReviewedOneOffEdit)=>void};
export default function ReviewedOneOffEditor(props:Props){
 const styles=usePaletteStyles(base),buttons=usePaletteStyles(art),current=useRef(props);current.current=props;
 const [source,setSource]=useState<OneOffEditSource|null>(null),[sourceIdentity,setSourceIdentity]=useState('');
 const [title,setTitle]=useState(''),[day,setDay]=useState(''),[clock,setClock]=useState(''),[minutes,setMinutes]=useState(''),[effort,setEffort]=useState(2),[important,setImportant]=useState(false);
 const [archive,setArchive]=useState(!!props.initialArchive),[cancelPending,setCancelPending]=useState(false),[readBusy,setReadBusy]=useState(false),[readError,setReadError]=useState(''),[refresh,setRefresh]=useState(0);
 const generation=useRef(0),identity=JSON.stringify([props.owner,props.today,props.zone,props.occurrenceId,props.chatSeed??null,refresh]),identityRef=useRef(identity);identityRef.current=identity;
 const hook=useReviewedOneOffEdit({...props,onResult:props.onSaved});
 const currentSource=sourceIdentity===identity?source:null;
 useEffect(()=>{
  const g=++generation.current,guard=()=>generation.current===g&&identityRef.current===identity;
  setSource(null);setSourceIdentity('');setReadError('');setReadBusy(false);setArchive(!!props.initialArchive);setCancelPending(false);
  if(props.occurrenceId&&supabase){
   setReadBusy(true);
   void (async()=>{
    const first=await supabase!.auth.getSession();
    if(!guard()||first.error||first.data.session?.user.id!==props.owner)throw Error('Account changed');
    const {data,error}=await supabase!.rpc('review_one_off_edit',{expected_owner:props.owner,expected_today:props.today,expected_zone:props.zone,occurrence_id:props.occurrenceId});
    const actual=await supabase!.auth.getSession();
    if(!guard()||error||actual.error||actual.data.session?.user.id!==props.owner)throw Error('Review changed');
    const row=parseOneOffEditReview(data,props.owner,props.today,props.zone,props.occurrenceId!);
    if(!row){if(data?.owner_id===props.owner&&data?.today===props.today&&data?.zone===props.zone&&data?.occurrence_id===props.occurrenceId&&data?.outcome==='unavailable')throw Error('settled');throw Error('Task unavailable');}
    const seed=props.chatSeed;
    if(seed&&(seed.owner!==props.owner||seed.today!==props.today||seed.zone!==props.zone||!sameChatMoveSource(seed.source,row)))throw Error('chat_source_changed');
    const proposed=seed?.proposedDetails,proposedMinutes=proposed?.minutes===undefined?row.minutes:proposed.minutes;
    setSource(row);setSourceIdentity(identity);setTitle(proposed?.title??row.title);setDay(seed?.destination.day??row.day);
    setClock(proposed?.clearClock?'':seed?.destination.time??row.clock?.slice(0,5)??'');setMinutes(proposedMinutes===null?'':String(proposedMinutes));setEffort(proposed?.effort??row.effort);setImportant(proposed?.important??row.important);
   })().catch(error=>{if(guard())setReadError(error instanceof Error&&error.message==='settled'?'This task is no longer pending. Completed history stays unchanged; undo today’s completion before editing.':error instanceof Error&&error.message==='chat_source_changed'?'That saved task changed since X found it. Close this review and ask again. Nothing moved.':'This pending task could not be verified. Refresh the saved task before editing.');}).finally(()=>{if(guard())setReadBusy(false);});
  }
  return()=>{++generation.current;};
 },[identity]);
 const button=(label:string,onPress:()=>void,disabled=false,kind:'tile'|'primary'|'danger'='tile')=>
  <Pressable accessibilityRole="button" accessibilityState={{disabled}} disabled={disabled} onPress={onPress} style={[styles.button,buttons[kind],disabled&&styles.disabled]}>
   <Text style={kind==='danger'?buttons.dangerLabel:buttons.label}>{label}</Text>
  </Pressable>;
 const save=(archiving=false)=>{
  if(!currentSource||hook.busy||hook.pending||!hook.ready)return;
  const change:OneOffEditChange=archiving?{action:'archive'}:{
   action:'edit',title:title.trim(),effort,important,minutes:minutes.trim()===''?null:Number(minutes),day:day.trim(),
   clock:clock.trim()===(currentSource.clock?.slice(0,5)??'')?currentSource.clock:clock.trim()||null,
  };
  const request:ReviewedOneOffEdit={owner:props.owner,id:Crypto.randomUUID(),day:props.today,zone:props.zone,source:currentSource,change};
  if(!validReviewedOneOffEdit(request,props.owner)){
   setReadError('Enter a title, date within 365 days, optional 24-hour time (HH:MM) and 1–1440 minutes.');return;
  }
  setReadError('');void hook.run(request);
 };
 const locked=hook.busy,canEdit=hook.ready&&!hook.pending&&!hook.damaged&&!!currentSource&&!readBusy;
 const frozen=hook.pending;
 useEffect(()=>setCancelPending(false),[frozen?.id]);
 const changeLine=(r:ReviewedOneOffEdit)=>r.change.action==='archive'?'Archive '+r.source.title:r.change.title+' · '+formatProjectDate(r.change.day)+' · '+(r.change.clock?.slice(0,5)??'Any time')+' · '+(r.change.minutes===null?'No length':r.change.minutes+' min')+' · Effort '+r.change.effort+' · '+(r.change.important?'Important':'Not important');
 const field=(label:string,value:string,onChange:(text:string)=>void,placeholder:string,maxLength:number,keyboardType:'default'|'number-pad'='default')=><View style={styles.field}><Text style={styles.copy}>{label}</Text><TextInput accessibilityLabel={label} value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={theme.colors.textMuted} maxLength={maxLength} keyboardType={keyboardType} editable={!locked} style={styles.input}/></View>;
 return <Modal visible transparent animationType="none" onRequestClose={()=>{if(!locked)props.onClose();}}>
  <View style={styles.backdrop}><View style={styles.frame} testID="reviewed-one-off-editor">
   <View style={styles.header}><Text accessibilityRole="header" style={styles.heading}>{frozen?'Recover task edit':'Review saved task'}</Text>{button('Close',props.onClose,locked)}</View>
   <ScrollView style={styles.body} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
    {hook.damaged&&<><Text style={styles.copy}>An unreadable local edit recovery exists. Check your saved tasks before removing this copy.</Text>{button(hook.confirmDiscard?'Confirm close unreadable copy':'Close unreadable recovery',()=>void hook.discardDamaged(),locked,'danger')}</>}
    {!hook.ready&&!hook.damaged&&<>{button('Reload edit recovery',hook.reload,locked)}<Text style={styles.copy}>Checking local recovery before any edit.</Text></>}
    {frozen&&<View style={styles.panel}><Text style={styles.heading}>Exact saved review</Text><Text style={styles.copy}>{changeLine(frozen)}</Text>
     <Text style={styles.copy}>Check the earlier request or retry the same review. If it already saved, it won’t be applied twice.</Text>
     {button('Check or retry exact edit',()=>void hook.run(frozen),locked,'primary')}
     {!cancelPending?button('Close unsaved edit',()=>setCancelPending(true),locked):<>
       <Text style={styles.copy}>The server will close this request only if it has not saved. A saved change is not undone.</Text>
       {button('Confirm close edit',()=>void hook.run(frozen,true),locked,'danger')}{button('Keep recovery',()=>setCancelPending(false),locked)}
     </>}
    </View>}
    {canEdit&&currentSource&&<>
     <View style={styles.panel}><Text style={styles.copy}>Currently saved · {formatProjectDate(currentSource.day)} · {currentSource.clock?.slice(0,5)??(currentSource.at?'Clock needs review':'Any time')}</Text><Text style={styles.copy}>{props.zone} · {currentSource.title}</Text>{props.fromOfflineNote&&<Text style={styles.copy}>The exact saved proposal closes this offline note. Other changes leave the note for you to discard or review.</Text>}</View>
     {archive?<View style={styles.panel}><Text style={styles.heading}>Archive this task?</Text><Text style={styles.copy}>This removes the pending one-off from your Agenda. No task is completed or rewarded. The saved task will be archived.</Text>{button('Keep task',()=>setArchive(false),locked)}</View>:<>
      {field('Task title',title,setTitle,'Enter a task',120)}
      {field('Task date',day,setDay,'YYYY-MM-DD',10)}
      {field('Schedule time',clock,setClock,'HH:MM or leave blank',5)}
      {field('Work time in minutes',minutes,setMinutes,'Optional',4,'number-pad')}
      <Text style={styles.copy}>Effort</Text><View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel="Task effort">{[1,2,3,4,5].map(n=><Pressable key={n} accessibilityRole="radio" accessibilityLabel={'Effort '+n} accessibilityState={{checked:effort===n,disabled:locked}} aria-checked={effort===n} disabled={locked} onPress={()=>setEffort(n)} style={[styles.choice,buttons.tile,effort===n&&styles.effortSelected]}><Text style={effort===n?styles.effortSelectedLabel:buttons.label}>{effort===n?'✓ ':''}{n}</Text></Pressable>)}</View>
      <Pressable accessibilityRole="checkbox" accessibilityLabel="Important task" accessibilityState={{checked:important,disabled:locked}} aria-checked={important} disabled={locked} onPress={()=>setImportant(v=>!v)} style={[styles.row,{minHeight:44,alignItems:'center'}]}><Text style={styles.copy}>{important?'✓':'□'} Important</Text></Pressable>
      <Text style={styles.copy}>Dates and clocks use your LifeQuest time zone. Alerts follow your existing settings. Other tasks and private commitments are left unchanged.</Text>
      {button('Review archive',()=>setArchive(true),locked,'danger')}
     </>}
    </>}
    {hook.ready&&!frozen&&!hook.damaged&&!currentSource&&!props.occurrenceId&&<Text style={styles.copy}>No unfinished task edit is saved on this device.</Text>}
    {hook.ready&&!frozen&&!hook.damaged&&props.occurrenceId&&readBusy&&<Text style={styles.copy}>Checking the saved task…</Text>}
    {!!readError&&!frozen&&!canEdit&&<Text accessibilityLiveRegion="polite" style={styles.error}>{readError}</Text>}
    {!!hook.notice&&!canEdit&&<Text accessibilityLiveRegion="polite" style={styles.error}>{hook.notice}</Text>}
    {hook.ready&&!frozen&&!hook.damaged&&props.occurrenceId&&!canEdit&&(!currentSource||!!hook.notice)&&button('Refresh saved task',()=>{hook.clearNotice();setRefresh(n=>n+1);},readBusy||locked)}
   </ScrollView>
   {canEdit&&<View style={styles.footer}>
     {!!(readError||hook.notice)&&<Text accessibilityLiveRegion="polite" style={styles.error}>{readError||hook.notice}</Text>}
     {!!hook.notice&&button('Refresh saved task',()=>{hook.clearNotice();setRefresh(n=>n+1);},locked)}
     {button(archive?'Confirm archive task':'Save reviewed changes',()=>save(archive),locked,archive?'danger':'primary')}
   </View>}
  </View></View>
 </Modal>;
}
const base=StyleSheet.create({
 effortSelected:{backgroundColor:semantic.care.surface,borderColor:semantic.care.ink,borderBottomColor:semantic.care.ink},effortSelectedLabel:{color:semantic.care.ink,fontWeight:'800'},
 backdrop:{flex:1,backgroundColor:'rgba(0,0,0,0.65)',justifyContent:'center',alignItems:'center',padding:14},
 frame:{width:'100%',maxWidth:460,maxHeight:'100%',backgroundColor:theme.colors.surface,borderWidth:1,borderColor:theme.colors.border,borderRadius:12,overflow:'hidden'},
 header:{padding:12,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8,borderBottomWidth:1,borderColor:theme.colors.border},
 heading:{fontSize:17,fontWeight:'700',color:theme.colors.textPrimary,flexShrink:1},copy:{fontSize:14,lineHeight:20,color:theme.colors.textSecondary},
 body:{flexGrow:0,flexShrink:1,minHeight:0},content:{padding:14,gap:11},
 field:{gap:4},input:{minHeight:44,borderWidth:1,borderColor:theme.colors.border,borderRadius:7,backgroundColor:theme.colors.surfaceMuted,color:theme.colors.textPrimary,paddingHorizontal:10},
 panel:{padding:10,gap:8,borderRadius:8,backgroundColor:theme.colors.surfaceMuted,borderColor:theme.colors.border,borderWidth:1},
 button:{minHeight:44,paddingHorizontal:12,paddingVertical:8,justifyContent:'center',alignItems:'center'},choice:{minWidth:44,minHeight:44,alignItems:'center',justifyContent:'center'},
 footer:{padding:12,borderTopWidth:1,borderColor:theme.colors.border,gap:6},row:{flexDirection:'row',flexWrap:'wrap',gap:6,alignItems:'center'},
 disabled:{opacity:.5},error:{fontSize:14,lineHeight:20,color:theme.colors.errorText}
});
