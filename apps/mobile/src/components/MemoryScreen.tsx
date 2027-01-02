import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import {blueHourHome as blue} from '../theme/blueHourHome';
import BlueHourHeader from './BlueHourHeader';
import QuestArtBadge from './QuestArtBadge';
import FocusedSectionTabs from './FocusedSectionTabs';
import {useEffect,useLayoutEffect,useRef,useState,type ComponentRef} from 'react';
import * as Crypto from 'expo-crypto';
import {BackHandler,Keyboard,Platform,Pressable,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native';
import {saveMemoryEntry,saveMemoryBatch,disableDeviceChatMemory,sameMemoryNote,validateMemoryEntry,memoryNoteStatus,plannerRestPreferenceNote,profileDayKey,type MemoryRecallSeed,type MemoryNoteStatus,type MemoryDraft,type MemoryCaptureReview,type MemoryEntry} from '@foundation/core';
import MemoryCloudSync from './MemoryCloudSync';
import type {usePlannerMemory} from '../lib/usePlannerMemory';

const scopes={study:'Study',routine:'Routine',rest:'Rest',personal:'Personal'} as const;
const memoryTone=(scope:MemoryEntry['scope'])=>scope==='study'?semantic.plan:scope==='routine'?semantic.prayer:scope==='rest'?semantic.care:semantic.muted;
const kinds={preference:'Preference',commitment:'Commitment',temporary:'Temporary'} as const;
type Filter='all'|MemoryEntry['scope'];
type StatusFilter='all'|MemoryNoteStatus;
const statuses=[{id:'all',label:'Any'},{id:'chat',label:'Chat on',accessibleLabel:'Chat enabled'},{id:'private',label:'Chat off',accessibleLabel:'Chat disabled'},{id:'expired',label:'Expired'}] as const;
const filters=[{id:'all',label:'All'},{id:'study',label:'Study'},{id:'routine',label:'Routine'},{id:'rest',label:'Rest'},{id:'personal',label:'Personal'}] as const;
function blankMemory(draft?:MemoryDraft):MemoryEntry{
 return {id:Crypto.randomUUID(),text:draft?.text??'',scope:draft?.scope??'study',kind:'preference',updatedAt:'',expiresOn:null,useInChat:false};
}
export type MemoryLeaveGuard=(next:()=>void)=>boolean;
const exact=(a:MemoryEntry|undefined,b:MemoryEntry)=>!!a&&sameMemoryNote(a,b);

export default function MemoryScreen({memory,today,zone,onHome,draft,initialRecall,ownerId,registerLeave,backLabel='Chat'}:{
 memory:ReturnType<typeof usePlannerMemory>;today:string;zone:string;onHome:()=>void;draft?:MemoryCaptureReview;initialRecall?:MemoryRecallSeed;ownerId:string;
 registerLeave?:(guard:MemoryLeaveGuard|null)=>void;backLabel?:string;
}){
 const s=usePaletteStyles(base),art=usePaletteStyles(buttons);
 const [edit,setEdit]=useState<MemoryEntry|null>(()=>draft&&!('drafts' in draft)?blankMemory(draft):null);
 const [batch,setBatch]=useState<{entry:MemoryEntry;selected:boolean}[]|null>(()=>draft&&'drafts' in draft
  ?draft.drafts.map(note=>({entry:blankMemory(note),selected:true})):null);
 const chosen=batch?.filter(row=>row.selected).length??0;
 const [original,setOriginal]=useState<MemoryEntry|null>(null);
 const [draftScope,setDraftScope]=useState<{owner:string;day:string;zone:string}|null>(()=>draft?{owner:ownerId,day:today,zone}:null);
 const calendar=useRef({owner:ownerId,day:today,zone});calendar.current={owner:ownerId,day:today,zone};
 const draftCurrent=()=>!!draftScope&&calendar.current.owner===draftScope.owner&&calendar.current.day===draftScope.day&&calendar.current.zone===draftScope.zone&&profileDayKey(new Date(),draftScope.zone)===draftScope.day;
 const calendarStale=!!(edit||batch)&&!draftCurrent();
 const [forget,setForget]=useState<MemoryEntry|null>(null);
 const [pauseReview,setPauseReview]=useState<{snapshot:string;day:string;zone:string;notes:MemoryEntry[]}|null>(null);
 const [keyboardVisible,setKeyboardVisible]=useState(()=>Platform.OS!=='web'&&Keyboard.isVisible());
 useEffect(()=>{if(Platform.OS==='web')return;const shown=Keyboard.addListener('keyboardDidShow',()=>setKeyboardVisible(true)),hidden=Keyboard.addListener('keyboardDidHide',()=>setKeyboardVisible(false));setKeyboardVisible(Keyboard.isVisible());return()=>{shown.remove();hidden.remove();};},[]);
 const [validation,setValidation]=useState(''),[notice,setNotice]=useState('');
 const [restMinutes,setRestMinutes]=useState('');
 const [filter,setFilter]=useState<Filter>('all'),[status,setStatus]=useState<StatusFilter>('all'),[search,setSearch]=useState(''),[filtersOpen,setFiltersOpen]=useState(false);
 const [cloud,setCloud]=useState(false),[leave,setLeave]=useState<(()=>void)|null>(null);
 const cloudExit=useRef<MemoryLeaveGuard|null>(null),lock=useRef(false),alive=useRef(true);
 const scroll=useRef<ComponentRef<typeof ScrollView>>(null),offset=useRef(0),restoreOffset=useRef(false);
 const registerCloud=(guard:MemoryLeaveGuard|null)=>{cloudExit.current=guard;};
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 useLayoutEffect(()=>{
  if(!edit&&!cloud&&!forget&&!pauseReview&&!leave&&restoreOffset.current){
   const frame=requestAnimationFrame(()=>{scroll.current?.scrollTo({y:offset.current,animated:false});restoreOffset.current=false;});
   return()=>cancelAnimationFrame(frame);
  }
 },[edit,cloud,forget,pauseReview,leave]);
 const update=(patch:Partial<MemoryEntry>)=>{setValidation('');setEdit(current=>current?{...current,...patch}:current);};
 const stale=!!original&&memory.ready&&!exact(memory.entries.find(entry=>entry.id===original.id),original);
 const forgetStale=!!forget&&memory.ready&&!exact(memory.entries.find(entry=>entry.id===forget.id),forget);
 const editable=memory.ready&&!memory.busy&&!stale&&!calendarStale;
 const minutes=edit&&edit.scope==='rest'&&edit.kind!=='commitment'&&restMinutes.trim()
  ? /^\d{1,3}$/.test(restMinutes.trim())?Number(restMinutes):NaN:undefined;
 const planned=edit?{...edit,text:edit.text.trim(),expiresOn:edit.kind==='temporary'?edit.expiresOn:null,plannerRestMinutes:minutes}:null;
 const unchanged=!!original&&!!planned&&sameMemoryNote(original,{...planned,updatedAt:original.updatedAt});
 const editing=!!edit||!!batch||!!forget||!!pauseReview;
 const pauseStale=!!pauseReview&&(pauseReview.day!==today||pauseReview.zone!==zone||pauseReview.snapshot!==JSON.stringify(memory.entries));
 const dirty=!!batch||!!edit&&(original?!unchanged:!!edit.text.trim()||edit.scope!=='study'||edit.kind!=='preference'||edit.useInChat||!!restMinutes.trim());
 const action=(label:string,fn:()=>void,disabled=memory.busy,style:'tile'|'primary'|'danger'|'secondary'='tile',selected=false,fill=false,compact=false,selectable=false,roomy=false)=>
  <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled,selected}} {...(selectable?{'aria-pressed':selected}:{})} disabled={disabled}
   onPress={fn} style={({pressed})=>[s.action,style==='primary'&&art.primary,style==='danger'&&s.danger,style==='secondary'&&s.secondary,selected&&s.selected,fill&&s.fill,roomy&&s.roomy,(label==='Add memory'||label==='Check cloud memory')&&s.startAction,disabled&&s.disabled,pressed&&art.pressed]}>
   <Text style={[style==='danger'?s.dangerLabel:style==='secondary'?s.secondaryLabel:art.label,selected&&s.selectedLabel,compact&&s.compactLabel]}>{selected?'✓ ':''}{label==='Turn off chat access'?'Turn off':label==='Keep chat access'?'Keep access':label}</Text>
  </Pressable>;
 function clearEditor(){++recallInteraction.current;setEdit(null);setBatch(null);setOriginal(null);setDraftScope(null);setForget(null);setPauseReview(null);setRestMinutes('');setValidation('');setLeave(null);restoreOffset.current=true;}
 function start(entry?:MemoryEntry){
  ++recallInteraction.current;setNotice('');setValidation('');setForget(null);setOriginal(entry??null);setDraftScope({owner:ownerId,day:today,zone});setEdit(entry?{...entry}:blankMemory());
  setRestMinutes(entry?.plannerRestMinutes===undefined?'':String(entry.plannerRestMinutes));restoreOffset.current=true;
 }
 const recallConsumed=useRef(false);
 const recallInteraction=useRef(0);
 const recallContext=JSON.stringify([ownerId,today,zone,memory.ready,memory.busy,memory.error,memory.entries]);
 const recallContextRef=useRef(recallContext);recallContextRef.current=recallContext;
 useEffect(()=>{
  if(!initialRecall||recallConsumed.current||!memory.ready||memory.busy)return;
  const seed=initialRecall,entry=memory.entries.find(note=>note.id===seed.note.id);
  recallConsumed.current=true;
  if(memory.error||seed.owner!==ownerId||seed.day!==today||seed.zone!==zone||profileDayKey(new Date(),zone)!==today||!entry||!exact(entry,seed.note)||memoryNoteStatus(entry,today)!=='chat'){setNotice('The recalled note changed or is no longer available. Choose a current note.');return;}
  let live=true;
  const identity=recallContext,interaction=recallInteraction.current;
  void memory.verifyCurrent(JSON.stringify(memory.entries)).then(ok=>{
   if(!live||!alive.current||interaction!==recallInteraction.current)return;
   if(!ok||recallContextRef.current!==identity||profileDayKey(new Date(),zone)!==today){setNotice('The recalled note changed or is no longer available. Choose a current note.');return;}
   start(entry);
  }).catch(()=>{if(live&&alive.current)setNotice('The recalled note could not be verified. Choose a current note.');});
  return()=>{live=false;};
 },[initialRecall,recallContext,memory.ready,memory.busy]);
 function guard(next:()=>void){
  if(cloud)return cloudExit.current?.(next)??memory.busy;
  if(memory.busy||lock.current)return true;
  if(leave)return true;
  if(dirty){setLeave(()=>next);return true;}
  return false;
 }
 useLayoutEffect(()=>{registerLeave?.(guard);return()=>registerLeave?.(null);});
 useEffect(()=>{
  if(Platform.OS==='web')return;
  const subscription=BackHandler.addEventListener('hardwareBackPress',()=>{
   if(cloud){const next=()=>{setCloud(false);restoreOffset.current=true;};if(!guard(next))next();}
   else if(edit||batch){if(!guard(clearEditor))clearEditor();}
   else if(forget||pauseReview)clearEditor();else if(!guard(onHome))onHome();
   return true;
  });
  return()=>subscription.remove();
 });
 function back(){if(!guard(onHome))onHome();}
 async function save(){
  if(!planned||!editable||lock.current||!draftCurrent())return;
  const error=validateMemoryEntry(planned,today);
  if(error){setValidation(error);return;}
  if(unchanged){clearEditor();setNotice('No changes to save.');return;}
  lock.current=true;setValidation('');
  let result:{outcome:'saved'|'duplicate'}|{error:string}|null=null;
  try{
   const entry={...planned,updatedAt:new Date().toISOString()};
   const ok=await memory.write(items=>{
    if(original&&!exact(items.find(item=>item.id===original.id),original)){
     result={error:'This saved note changed or was removed. Open its current version before editing.'};return items;
    }
    if(!original&&items.some(item=>item.id===entry.id)){
     result={error:'This draft identity is already in use. Start a new note.'};return items;
    }
    const next=saveMemoryEntry(items,entry,today);
    if('error' in next){result=next;return items;}
    result={outcome:next.outcome};return next.entries;
   },draftCurrent);
   if(!alive.current||!ok)return;
   const outcome=result as {outcome:'saved'|'duplicate'}|{error:string}|null;
   if(!outcome||'error' in outcome){setValidation(outcome?.error??'Memory was not saved. Try again.');return;}
   clearEditor();
   // Show the saved note rather than leaving it hidden by the previous filter.
   if(filter!=='all'&&filter!==entry.scope)setFilter('all');
   if(status!=='all'&&status!==memoryNoteStatus(entry,today))setStatus('all');
   if(search&&!entry.text.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()))setSearch('');
   setNotice(outcome.outcome==='duplicate'?'This exact memory is already saved.':entry.useInChat?'Saved on this device. X can use it in chat.':'Saved on this device. X won’t use it in chat.');
  }finally{lock.current=false;}
 }
 function updateBatch(id:string,patch:Partial<MemoryEntry>,selected?:boolean){
  setValidation('');setBatch(current=>current?.map(row=>row.entry.id===id
   ?{entry:{...row.entry,...patch},selected:selected??row.selected}:row)??null);
 }
 async function confirmBatch(){
  if(!batch||!chosen||!memory.ready||memory.busy||lock.current)return;
  if(!draftCurrent()){setValidation('Your profile day or time zone changed. Cancel and reopen this note review. Nothing was saved.');return;}
  const entries=batch.filter(row=>row.selected).map(row=>({...row.entry,updatedAt:new Date().toISOString()}));
  const preflight=saveMemoryBatch(memory.entries,entries,today);
  if('error' in preflight){setValidation(preflight.error);return;}
  lock.current=true;setValidation('');
  let result:ReturnType<typeof saveMemoryBatch>|null=null;
  try{
   const ok=await memory.write(items=>{
    result=saveMemoryBatch(items,entries,today);
    return 'error' in result?items:result.entries;
   },draftCurrent);
   if(!alive.current||!ok)return;
   const completed=result as ReturnType<typeof saveMemoryBatch>|null;
   if(!completed||'error' in completed){setValidation(completed?.error??'Nothing was saved. Try again.');return;}
   clearEditor();setFilter('all');setStatus('all');setSearch('');
   setNotice(completed.saved+' '+(completed.saved===1?'note':'notes')+' saved on this device.'+
    (completed.duplicates?' '+completed.duplicates+' already saved.':'')+' Chat consent follows your individual choices.');
  }finally{lock.current=false;}
 }
 async function confirmForget(){
  if(!forget||!memory.ready||memory.busy||forgetStale||lock.current)return;
  lock.current=true;let removed=false;
  try{
   const ok=await memory.write(items=>{
    if(!exact(items.find(item=>item.id===forget.id),forget))return items;
    removed=true;return items.filter(item=>item.id!==forget.id);
   });
   if(!alive.current||!ok)return;
   if(!removed){setValidation('This saved note changed or was removed. Choose it again.');return;}
   clearEditor();setNotice('Forgot this device note. Cloud copies are managed separately.');
  }finally{lock.current=false;}
 }
 async function confirmPause(){
  if(!pauseReview||pauseStale||!memory.ready||memory.busy||lock.current)return;
  if(profileDayKey(new Date(),zone)!==today){setValidation('Your profile day changed. Open a fresh review.');return;}
  lock.current=true;let changed=false;
  try{
   const ok=await memory.write(items=>{
    if(JSON.stringify(items)!==pauseReview.snapshot||profileDayKey(new Date(),zone)!==pauseReview.day)return items;
    const next=disableDeviceChatMemory(items);changed=next!==items;return next;
   },()=>profileDayKey(new Date(),zone)===pauseReview.day);
   if(!alive.current||!ok)return;
   if(!changed){setValidation('The notes changed. Open a fresh review.');return;}
   offset.current=0;clearEditor();setStatus('all');setNotice('Chat access is off for all device notes. Your notes and rest settings are still saved.');
  }finally{lock.current=false;}
 }
 const activeRest=plannerRestPreferenceNote(memory.entries,today);
 const opted=memory.entries.filter(entry=>entry.useInChat);
 const shared=memory.entries.filter(entry=>memoryNoteStatus(entry,today)==='chat').length;
 const expired=memory.entries.filter(entry=>memoryNoteStatus(entry,today)==='expired').length;
 const visible=memory.entries.filter(entry=>(filter==='all'||entry.scope===filter)&&(status==='all'||memoryNoteStatus(entry,today)===status)&&entry.text.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())).slice().sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));
 const filtered=filter!=='all'||status!=='all'||!!search.trim();
 const clearFilters=()=>{setFilter('all');setStatus('all');setSearch('');};
 const noteMeta=(entry:MemoryEntry)=>{
  const availability=memoryNoteStatus(entry,today),restActive=activeRest?.id===entry.id;
  return <>
  <Text style={[s.kind,{color:memoryTone(entry.scope).ink,backgroundColor:memoryTone(entry.scope).surface}]}>{scopes[entry.scope]} · {kinds[entry.kind]}</Text>
  <Text style={s.noteText}>{entry.text}</Text>
  <Text style={[s.consentBadge,availability==='expired'?s.expired:availability==='chat'?s.chatAllowed:s.chatPrivate]}>{availability==='expired'?'Expired · Not used in chat':availability==='unavailable'?'Calendar unavailable · Not used in chat':(availability==='chat'?'Can be used in chat':'Not used in chat')+(entry.expiresOn?` · Until ${entry.expiresOn}`:'')}</Text>
  {entry.expiresOn&&availability==='expired'&&<Text style={s.detail}>Expired after {entry.expiresOn}</Text>}
  {!!entry.plannerRestMinutes&&<Text style={[s.restSetting,restActive?s.chatAllowed:s.chatPrivate]}>{restActive?'Active planner rest':availability==='expired'?'Expired rest setting':'Older rest setting'} · {entry.plannerRestMinutes} min</Text>}
  {memory.managedIds.includes(entry.id)&&<Text style={s.detail}>Imported cloud copy · removed if revoked; editing makes it device-only.</Text>}
 </>;};
 if(cloud)return <MemoryCloudSync owner={ownerId} today={today} zone={zone} memory={memory} registerLeave={registerCloud}
  onClose={()=>{setCloud(false);restoreOffset.current=true;}} onReload={()=>{setCloud(false);restoreOffset.current=true;memory.retry();}}/>;
 return <View style={s.root} testID="memory-screen">
  <BlueHourHeader title="X’s memory" back={{label:backLabel,onPress:back,disabled:memory.busy||!!leave}} action={keyboardVisible?{label:'Hide keyboard',visibleLabel:'Done typing',onPress:()=>Keyboard.dismiss()}:undefined}/>
  {leave?<View style={s.leave} testID="memory-leave-review">
   <Text accessibilityRole="header" style={s.heading}>{batch?'Leave these unfinished notes?':'Leave this unfinished note?'}</Text>
   <Text style={s.copy}>Nothing will be saved. Keep editing to retain your draft.</Text>
   {action('Keep editing',()=>setLeave(null),false,'tile',true,true)}
   {action('Discard draft and continue',()=>{const next=leave;clearEditor();next();},false,'danger',false,true)}
  </View>:<>
   <ScrollView key={editing?'editor':'library'} ref={scroll} onScroll={event=>{if(!editing&&!restoreOffset.current)offset.current=event.nativeEvent.contentOffset.y;}} scrollEventThrottle={32}
    contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
    {!!memory.error&&<View style={s.card}><Text accessibilityRole="alert" style={s.error}>{memory.error}</Text>
     {!memory.ready&&action('Reload saved memory',()=>{setValidation('');memory.retry();},memory.busy,'tile',false,true)}
     {!memory.ready&&(!!edit||!!batch)&&<Text style={s.detail}>{batch?'Your reviewed drafts are still here. Reload the saved notes before trying again; no notes were overwritten.':'Your unfinished note stays here. If the saved original changed or disappeared, reopen it before saving.'}</Text>}
    </View>}
    {!memory.ready&&!memory.error&&<Text style={s.light}>Opening private notes…</Text>}
    {calendarStale&&<View style={s.card}><Text accessibilityRole="alert" style={s.error}>Your profile day or time zone changed. Cancel and reopen this note review. Nothing was saved.</Text></View>}
    {!!memory.syncNotice&&<Text accessibilityLiveRegion="polite" style={s.light}>{memory.syncNotice}</Text>}
    {batch?<View style={s.card} testID="memory-batch-review">
     <Text accessibilityRole="header" style={s.heading}>Review your notes</Text>
     <Text style={s.copy}>Keep what matters. Each note is a separate device preference, not a task, reminder or automatic rest rule.</Text>
     <Text style={s.detail} accessibilityLiveRegion="polite">{chosen} of {batch.length} selected · {batch.filter(row=>row.selected&&row.entry.useInChat).length} chat-enabled</Text>
     {batch.map(({entry,selected},index)=>{
      const tone=memoryTone(entry.scope),number=index+1;
      return <View key={entry.id} style={[s.record,!selected&&s.skippedNote]} testID={'memory-batch-note-'+number}>
       <View style={s.batchHeading}><Text style={[s.kind,{backgroundColor:tone.surface,color:tone.ink}]}>NOTE {number} · {scopes[entry.scope]}</Text>
        <Pressable accessibilityRole="checkbox" accessibilityLabel={'Include note '+number} accessibilityState={{checked:selected,disabled:memory.busy}} aria-checked={selected} disabled={memory.busy}
         onPress={()=>updateBatch(entry.id,{},!selected)} style={[s.action,s.secondary,s.batchInclude]}><Text style={s.secondaryLabel}>{selected?'✓ Keep':'Skip'}</Text></Pressable></View>
       {selected?<><TextInput accessibilityLabel={'Memory note '+number} style={[s.input,s.batchInput]} value={entry.text}
         editable={!memory.busy} onChangeText={text=>updateBatch(entry.id,{text})} maxLength={180} multiline/>
        <View style={s.categoryChoices}>{Object.entries(scopes).map(([key,label])=><View style={s.categoryChoice} key={key}>{action(label,()=>updateBatch(entry.id,{scope:key as MemoryEntry['scope']}),memory.busy,'tile',entry.scope===key,true,true,true)}</View>)}</View>
        <Pressable accessibilityRole="switch" accessibilityLabel={'Let X use note '+number+' in chat'} accessibilityState={{checked:entry.useInChat,disabled:memory.busy}}
         aria-checked={entry.useInChat} disabled={memory.busy} onPress={()=>updateBatch(entry.id,{useInChat:!entry.useInChat})}
         style={[s.consent,s.batchConsent,entry.useInChat?s.enabledConsent:s.privateConsent]}><Text style={s.batchConsentLabel}>Let X use this in chat</Text><Text style={[s.consentStatus,!entry.useInChat&&s.privateConsentStatus]}>{entry.useInChat?'On':'Off'}</Text></Pressable>
       </>:<Text style={s.detail}>{entry.text} · Won’t be saved</Text>}
      </View>;
     })}
     <Text style={s.detail}>Cloud sharing, temporary dates and rest minutes are separate choices in the saved library.</Text>
    </View>:edit?<View style={s.card} testID="memory-note-editor">
     <Text accessibilityRole="header" style={s.heading}>{original?'Edit saved note':'New memory'}</Text>
     {!original&&draft&&<Text style={s.detail}>Review this note from chat. It won’t create a task or reminder.</Text>}
     {stale&&<Text accessibilityRole="alert" style={s.error}>The original saved note changed or was removed. Your draft cannot overwrite or recreate it. Keep this text if needed, then discard and choose the current note.</Text>}
     <Text style={s.label}>What should X remember?</Text>
     <TextInput accessibilityLabel="Memory note" style={[s.input,s.noteInput]} value={edit.text} editable={!memory.busy}
      onChangeText={text=>update({text})} maxLength={180} multiline placeholder="e.g. I prefer quiet evenings"/>
     <Text style={s.detail}>{edit.text.length}/180 characters</Text>
     <Text style={s.label}>Category</Text>
     <View style={s.categoryChoices}>{Object.entries(scopes).map(([key,label])=><View style={s.categoryChoice} key={key}>{action(label,()=>update({scope:key as MemoryEntry['scope']}),memory.busy,'tile',edit.scope===key,true,false,true)}</View>)}</View>
     {edit.scope==='personal'&&<Text style={s.detail}>Interests, preferences and personal context. No task or planning rule.</Text>}
     <Text style={s.label}>Type of note</Text>
     <View style={s.categoryChoices}>{Object.entries(kinds).map(([key,label])=><View style={s.categoryChoice} key={key}>{action(label,()=>update({kind:key as MemoryEntry['kind'],expiresOn:key==='temporary'?edit.expiresOn??today:null}),memory.busy,'tile',edit.kind===key,true,false,true,true)}</View>)}</View>
     {edit.kind==='temporary'&&<><Text style={s.label}>Expires on (YYYY-MM-DD)</Text><Text style={s.detail}>Profile day: {today} · {zone}. The note is available through the chosen day.</Text><TextInput accessibilityLabel="Expires on" style={s.input} value={edit.expiresOn??''} editable={!memory.busy} onChangeText={expiresOn=>update({expiresOn})} placeholder="YYYY-MM-DD" maxLength={10}/></>}
     {edit.scope==='rest'&&edit.kind!=='commitment'&&<><Text style={s.label}>Minutes to keep for rest (optional)</Text>
      <TextInput accessibilityLabel="Minutes to keep for rest" style={s.input} value={restMinutes} editable={!memory.busy} onChangeText={v=>{setRestMinutes(v);setValidation('');}} keyboardType="number-pad" maxLength={3} placeholder="e.g. 15"/>
      <Text style={s.detail}>This is a separate planning rule, even if chat is off. The newest active rest setting is used before flexible work. Leave blank for no rule.</Text></>}
     <Pressable accessibilityRole="switch" accessibilityLabel="Let X use this in chat" accessibilityHint="Off keeps the note out of chat. Cloud sharing is separate." accessibilityState={{checked:edit.useInChat,disabled:memory.busy}} aria-checked={edit.useInChat} disabled={memory.busy} onPress={()=>update({useInChat:!edit.useInChat})} style={({pressed})=>[s.consent,pressed&&{opacity:0.8}]}><View style={s.consentText}><Text style={s.label}>Let X use this in chat</Text><Text style={s.detail}>{edit.scope==='rest'?'Off keeps the note out of chat; an explicit rest setting still applies to planning.':'Off keeps the note out of chat.'} Cloud sharing is separate.</Text></View>
      <View accessible={false} style={s.consentToggle}><View style={[s.consentTrack,edit.useInChat&&s.consentTrackOn]}><View style={[s.consentKnob,edit.useInChat&&s.consentKnobOn]}/></View><Text style={s.consentStatus}>{edit.useInChat?'On':'Off'}</Text></View></Pressable>
     {!!validation&&<Text accessibilityRole="alert" style={s.error}>{validation}</Text>}
    </View>:forget?<View style={s.card} testID="memory-forget-review">
     <Text accessibilityRole="header" style={s.heading}>Forget this exact note?</Text>{noteMeta(forget)}
     <Text style={s.copy}>This removes the device note and stops X recalling it. It does not erase an independently shared cloud copy.</Text>
     {(forgetStale||validation)&&<Text accessibilityRole="alert" style={s.error}>{validation||'This note changed. Choose its current version before removing it.'}</Text>}
    </View>:pauseReview?<View style={s.card} testID="memory-chat-pause-review">
     <Text accessibilityRole="header" style={s.heading}>Turn off chat access?</Text>
     <Text style={s.copy}>{pauseReview.notes.length} {pauseReview.notes.length===1?'note has':'notes have'} chat access switched on, including any expired notes. Nothing will be deleted.</Text>
     <Text style={s.detail}>Your rest buffer and note order stay the same. Imported notes edited here become device-only; cloud copies and other devices are unaffected. Chat history is managed separately.</Text>
     {pauseReview.notes.map(entry=><View style={s.record} key={entry.id}>{noteMeta(entry)}</View>)}
     {(pauseStale||validation)&&<Text accessibilityRole="alert" style={s.error}>{validation||'The notes or profile date changed. Cancel and review again.'}</Text>}
    </View>:memory.ready?<>
     <View style={s.intro} testID="memory-library-intro"><View style={s.introRow}><QuestArtBadge id="cards" tone={semantic.care} inset/><View style={s.introText}><Text style={s.kicker}>YOUR DEVICE</Text><Text accessibilityRole="header" style={s.title}>What X remembers</Text></View></View>
      <Text style={s.introCopy}>Your notes, your choice. These notes are never sent to a model.</Text>
      <View style={s.summary}><View style={[s.stat,s.localStat]}><Text style={[s.number,s.localInk]}>{memory.entries.length}</Text><Text style={[s.statLabel,s.localInk]}>Saved notes</Text></View><View style={[s.stat,s.chatStat]}><Text style={[s.number,s.chatInk]}>{shared}</Text><Text style={[s.statLabel,s.chatInk]}>Enabled in chat</Text></View><View style={[s.stat,s.expiredStat]}><Text style={[s.number,s.expiredInk]}>{expired}</Text><Text style={[s.statLabel,s.expiredInk]}>Expired</Text></View></View>
      {activeRest&&<View style={s.restSummary} testID="memory-active-rest"><View style={s.restSummaryText}><Text style={s.restTitle}>Planner rest buffer</Text><Text style={s.detail}>Independent of chat consent.</Text></View><Text style={s.restAmount}>{activeRest.plannerRestMinutes} min</Text></View>}
      <View style={s.row}><View style={s.startChoice}>{action('Add memory',()=>start(),memory.busy,'primary',false,true)}</View><View style={s.startChoice}>{action('Check cloud memory',()=>{++recallInteraction.current;setCloud(true);restoreOffset.current=true;},memory.busy,'secondary',false,true)}</View></View>
     </View>

     {!!notice&&<Text accessibilityLiveRegion="polite" style={s.notice}>{notice}</Text>}
     <View style={s.card}><Text accessibilityRole="header" style={s.heading}>Device notes</Text>
      {!!opted.length&&<View style={s.privacyAction}>{action('Turn off all chat access',()=>{++recallInteraction.current;setNotice('');setValidation('');setPauseReview({snapshot:JSON.stringify(memory.entries),day:today,zone,notes:opted});restoreOffset.current=true;Keyboard.dismiss();},memory.busy,'secondary',false,true)}<Text style={s.detail}>Keep the notes and planner settings. Only device chat access changes.</Text></View>}
      {!!memory.entries.length&&<>
       <TextInput accessibilityLabel="Search saved notes" style={s.input} value={search} onChangeText={setSearch} placeholder="Find a note" maxLength={180}/>
       <View style={s.filterSummary}><Text style={s.detail} accessibilityLiveRegion="polite">Showing {visible.length} of {memory.entries.length} notes</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={filtersOpen?'Hide filters':'Filter notes'} accessibilityState={{expanded:filtersOpen,disabled:memory.busy}} disabled={memory.busy} onPress={()=>setFiltersOpen(v=>!v)}
         style={({pressed})=>[s.action,s.secondary,memory.busy&&s.disabled,pressed&&art.pressed]}><Text style={s.secondaryLabel}>{filtersOpen?'Hide filters':'Filter notes'}</Text></Pressable></View>
       {filtered&&<View style={s.filterSummary}><Text style={[s.detail,s.filterText]}>{[filter==='all'?'':scopes[filter],status==='all'?'':statuses.find(v=>v.id===status)?.label??'',search.trim()?'Search active':''].filter(Boolean).join(' · ')}</Text>{action('Clear filters',clearFilters,memory.busy,'secondary',false,false,true)}</View>}
       {filtersOpen&&<View style={s.filterBox} testID="memory-filters">
        <Text style={s.label}>Category</Text><FocusedSectionTabs sections={filters} selected={filter} onSelect={setFilter} label="Memory categories" disabled={memory.busy} wrap paper/>
        <Text style={s.label}>Chat availability</Text><FocusedSectionTabs sections={statuses} selected={status} onSelect={setStatus} label="Memory availability" disabled={memory.busy} paper/>
       </View>}
      </>}
      {!memory.entries.length?<Text style={s.copy}>No saved memories yet.</Text>:!visible.length?<Text style={s.copy}>No notes match this view.</Text>:visible.map(entry=>
       <View style={s.record} key={entry.id} testID="saved-memory-note">{noteMeta(entry)}
        <View style={s.row}><View style={s.choice}>{action('Edit memory',()=>start(entry),memory.busy,'tile',false,true)}</View>
          <View style={s.choice}>{action('Forget memory',()=>{++recallInteraction.current;setForget(entry);setNotice('');setValidation('');restoreOffset.current=true;},memory.busy,'danger',false,true)}</View></View>
       </View>)}
     </View>
     <Text style={s.light}>Notes stay on this device unless you explicitly share them. Copying to the cloud does not grant chat consent.</Text>
    </>:null}
   </ScrollView>
   {editing&&<View style={s.footer} testID="memory-editor-actions">{batch&&!!validation&&<Text accessibilityRole="alert" style={s.batchError}>{validation}</Text>}<View style={s.row}>
    <View style={s.choice}>{action(edit||batch?'Cancel':pauseReview?'Keep chat access':'Keep memory',()=>{if(edit||batch){if(!guard(clearEditor))clearEditor();}else clearEditor();},memory.busy,'tile',false,true)}</View>
    <View style={s.choice}>{batch?action('Save '+chosen+' '+(chosen===1?'note':'notes'),()=>void confirmBatch(),!memory.ready||memory.busy||chosen===0||calendarStale,'primary',false,true):edit?action('Save memory',()=>void save(),!editable,'primary',false,true):pauseReview?action('Turn off chat access',()=>void confirmPause(),!memory.ready||memory.busy||pauseStale,'primary',false,true):action('Confirm forget',()=>void confirmForget(),!memory.ready||memory.busy||forgetStale,'danger',false,true)}</View>
   </View></View>}
  </>}
 </View>;
}
const base=StyleSheet.create({
 root:{flex:1,minHeight:0,backgroundColor:blue.night},body:{padding:10,gap:10,paddingBottom:24},
 intro:{padding:12,gap:8,borderWidth:1,borderColor:semantic.care.border,borderRadius:10,backgroundColor:semantic.care.surface},
 introRow:{flexDirection:'row',alignItems:'center',gap:8},introText:{flex:1,minWidth:0,gap:2},kicker:{color:semantic.care.ink,fontSize:11,fontWeight:'800',letterSpacing:1},title:{color:semantic.care.ink,fontSize:23,fontWeight:'800'},
 light:{fontSize:13,lineHeight:19,color:blue.cream},summary:{flexDirection:'row',gap:8},stat:{flex:1,padding:8,borderRadius:8,borderWidth:1},number:{fontSize:24,fontWeight:'800'},statLabel:{fontSize:13,lineHeight:19},introCopy:{color:semantic.care.ink,fontSize:13,lineHeight:19},localStat:{backgroundColor:semantic.muted.surface,borderColor:semantic.muted.border},localInk:{color:semantic.muted.ink},chatStat:{backgroundColor:semantic.done.surface,borderColor:semantic.done.border},chatInk:{color:semantic.done.ink},expiredStat:{backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border},expiredInk:{color:semantic.pending.ink},
 card:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:10,padding:11,gap:9},
 heading:{fontSize:17,fontWeight:'800',color:blue.ink},label:{fontSize:13,fontWeight:'700',color:blue.ink},copy:{fontSize:14,lineHeight:20,color:blue.ink},detail:{fontSize:12,lineHeight:17,color:blue.secondary},
 row:{flexDirection:'row',gap:7,alignItems:'center'},choice:{flex:1,minWidth:0},startChoice:{flex:1,minWidth:0,height:52},compactLabel:{fontSize:12,textAlign:'center'},action:{...buttons.tile,minHeight:44,padding:8,justifyContent:'center',alignItems:'center'},fill:{alignSelf:'stretch'},startAction:{flex:1},
 disabled:{opacity:.55},error:{color:blue.ember,fontWeight:'700',lineHeight:19},notice:{color:semantic.done.ink,backgroundColor:semantic.done.surface,padding:8,borderRadius:7,fontSize:13,fontWeight:'700',lineHeight:19},
 privacyAction:{gap:5,padding:8,borderRadius:8,backgroundColor:semantic.muted.surface,borderWidth:1,borderColor:semantic.muted.border},restSummary:{flexDirection:'row',alignItems:'center',gap:10,padding:10,borderRadius:9,borderWidth:1,borderColor:semantic.care.border,backgroundColor:blue.paper},restSummaryText:{flex:1,minWidth:0,gap:2},restTitle:{fontSize:14,fontWeight:'800',color:semantic.care.ink},restAmount:{fontSize:19,fontWeight:'800',color:semantic.care.ink},restSetting:{fontSize:12,lineHeight:17,fontWeight:'700',borderRadius:5,padding:6},filterSummary:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:6},filterText:{flex:1,minWidth:0},filterBox:{borderWidth:1,borderColor:blue.paperBorder,padding:8,gap:7,borderRadius:8,backgroundColor:'#fff8e7'},
 batchHeading:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:7},batchInclude:{minWidth:74,minHeight:48},batchInput:{minHeight:66,textAlignVertical:'top'},batchConsent:{minHeight:48},batchConsentLabel:{flex:1,fontSize:13,fontWeight:'700',color:blue.ink},privateConsentStatus:{color:semantic.muted.ink},batchError:{fontSize:13,lineHeight:18,fontWeight:'700',color:blue.ember,backgroundColor:blue.paper,padding:7,borderRadius:6},privateConsent:{backgroundColor:semantic.muted.surface,borderColor:semantic.muted.border},enabledConsent:{backgroundColor:semantic.care.surface,borderColor:semantic.care.border},skippedNote:{opacity:.76},
 record:{borderWidth:1,borderColor:blue.paperBorder,borderRadius:9,padding:10,gap:6},kind:{fontSize:12,fontWeight:'800',alignSelf:'flex-start',borderRadius:5,paddingHorizontal:6,paddingVertical:4},consentBadge:{fontSize:12,fontWeight:'700',lineHeight:17,borderRadius:5,padding:6},chatAllowed:{color:semantic.care.ink,backgroundColor:semantic.care.surface},chatPrivate:{color:semantic.muted.ink,backgroundColor:semantic.muted.surface},expired:{color:semantic.pending.ink,backgroundColor:semantic.pending.surface},noteText:{fontSize:15,lineHeight:21,color:blue.ink,fontWeight:'700'},
 input:{minHeight:44,borderWidth:1,borderColor:blue.paperBorder,borderRadius:6,paddingHorizontal:10,paddingVertical:8,fontSize:15,color:blue.ink,backgroundColor:'#fff8e7'},
 roomy:{minHeight:48},categoryChoices:{flexDirection:'row',flexWrap:'wrap',gap:6},categoryChoice:{flexBasis:'44%',flexGrow:1,minWidth:0},noteInput:{minHeight:76,textAlignVertical:'top'},consent:{flexDirection:'row',alignItems:'center',gap:8,borderWidth:1,borderColor:semantic.care.border,borderRadius:8,padding:10,backgroundColor:semantic.care.surface},consentText:{flex:1},consentToggle:{width:48,minHeight:44,alignItems:'center',justifyContent:'center',gap:4},consentTrack:{width:40,height:23,borderRadius:13,borderWidth:1,borderColor:semantic.muted.ink,backgroundColor:semantic.muted.surface,padding:2,justifyContent:'center'},consentTrackOn:{backgroundColor:semantic.care.ink,borderColor:semantic.care.ink},consentKnob:{width:17,height:17,borderRadius:9,backgroundColor:semantic.muted.ink,alignSelf:'flex-start'},consentKnobOn:{backgroundColor:blue.paper,alignSelf:'flex-end'},consentStatus:{fontSize:11,fontWeight:'800',color:semantic.care.ink},
 footer:{padding:10,gap:8,borderTopWidth:1,borderColor:blue.tileBorder,backgroundColor:blue.night},leave:{margin:12,padding:12,gap:12,borderRadius:10,borderWidth:1,borderColor:blue.paperBorder,backgroundColor:blue.paper},
 danger:{...buttons.danger},dangerLabel:{...buttons.label,color:blue.ember},secondary:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderBottomColor:semantic.plan.ink},secondaryLabel:{...buttons.label,color:semantic.plan.ink,textAlign:'center'},selected:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.ink,borderBottomColor:semantic.plan.ink},selectedLabel:{color:semantic.plan.ink,fontWeight:'800'},
});
