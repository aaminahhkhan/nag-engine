import {usePaletteStyles} from '../theme/PlayerPalette';
import { useEffect, useLayoutEffect, useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { applyMemorySync, sameMemoryNote, type MemoryEntry,type MemorySyncView } from '@foundation/core';
import { readCloudMemory,writeCloudMemory } from '../lib/memoryCloud';
import type {usePlannerMemory} from '../lib/usePlannerMemory';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {BlueHourReveal} from './BlueHourMotion';
import BlueHourHeader from './BlueHourHeader';
import type {MemoryLeaveGuard} from './MemoryScreen';

type Review =
  {kind:'enable'|'disable';revision:number}|
  {kind:'replace'|'import';revision:number;notes:MemoryEntry[];deviceSnapshot:string;calendar:string};

export default function MemoryCloudSync({owner,today,zone,memory,onClose,onReload,registerLeave}:{
  owner:string;today:string;zone:string;memory:ReturnType<typeof usePlannerMemory>;onClose:()=>void;onReload:()=>void;registerLeave:(guard:MemoryLeaveGuard|null)=>void;
}){
  const buttons=usePaletteStyles(paletteBase_buttons);
  const s=usePaletteStyles(paletteBase_s);

  const [cloud,setCloud]=useState<MemorySyncView|null>(null);
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState('');
  const [mode,setMode]=useState<'upload'|'download'|null>(null);
  const [picked,setPicked]=useState<Record<string,'local'|'cloud'>>({});
  const [review,setReview]=useState<Review|null>(null);
  const [leave,setLeave]=useState<(()=>void)|null>(null);
  const selectionSnapshot=useRef<string|null>(null),selectionCalendar=useRef<string|null>(null);
  const calendar=JSON.stringify([today,zone]),calendarRef=useRef(calendar);calendarRef.current=calendar;
  const cloudCalendar=useRef<string|null>(null);
  const scroll=useRef<ComponentRef<typeof ScrollView>>(null);
  const live=useRef(true),lock=useRef(false);
  useEffect(()=>{live.current=true;void refresh();return()=>{live.current=false;};},[]);
  const guard:MemoryLeaveGuard=next=>{if(lock.current||busy||memory.busy||leave)return true;if(mode||review){setLeave(()=>next);return true;}return false;};
  useLayoutEffect(()=>{registerLeave(guard);return()=>registerLeave(null);});
  useEffect(()=>{scroll.current?.scrollTo({y:0,animated:false});},[mode,review?.kind,leave]);
  const request=(next:()=>void)=>{if(!guard(next))next();};
  const action=(label:string,onPress:()=>void,disabled=busy,primary=false,selected=false,danger=false)=>
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled,selected}}
      disabled={disabled} onPress={onPress} style={({pressed})=>[
        s.button,primary&&buttons.primary,selected&&buttons.selected,danger&&s.danger,disabled&&s.disabled,pressed&&buttons.pressed]}>
      <Text style={[danger?s.dangerLabel:buttons.label,s.buttonLabel]}>{label}</Text></Pressable>;

  function clearDraft(){setMode(null);setPicked({});setReview(null);selectionSnapshot.current=null;selectionCalendar.current=null;}
  async function refresh(){
    if(lock.current)return;
    lock.current=true;setBusy(true);setNotice('');clearDraft();
    try{
      const result=await readCloudMemory(owner,today);
      if(!live.current)return;
      if(calendarRef.current!==calendar){setCloud(null);setNotice('Your profile calendar changed. Refresh cloud status before choosing notes.');return;}
      if('error' in result){setCloud(null);setNotice(result.error);}
      else {cloudCalendar.current=calendar;setCloud(result.view);const ok=await memory.reconcileCloud(result.view);if(live.current&&!ok)setNotice('Cloud status loaded, but device copy cleanup failed. Refresh to retry.');}
    }finally{lock.current=false;if(live.current)setBusy(false);}
  }
  function beginUpload(){
    if(!cloud?.enabled)return;
    if(cloudCalendar.current!==calendar){setNotice('Your profile calendar changed. Refresh cloud status before choosing notes.');return;}
    selectionCalendar.current=calendar;selectionSnapshot.current=JSON.stringify(memory.entries);setMode('upload');setReview(null);setNotice('');
    // Default to preserving the current cloud state. No local note is selected
    // for upload until the player chooses it (even if chat consent is enabled).
    setPicked(Object.fromEntries(cloud.notes.map(note=>[note.id,'cloud'])));
  }
  function beginImport(){if(cloudCalendar.current!==calendar){setNotice('Your profile calendar changed. Refresh cloud status before choosing notes.');return;}selectionCalendar.current=calendar;selectionSnapshot.current=JSON.stringify(memory.entries);setMode('download');setReview(null);setPicked({});setNotice('');}
  function choose(id:string,side:'local'|'cloud'){
    setPicked(before=>{
      if(before[id]===side){const next={...before};delete next[id];return next;}
      return {...before,[id]:side};
    });
  }
  function constructReview(){
    if(!cloud?.enabled||!mode||!memory.ready||memory.busy)return;
    if(selectionCalendar.current!==calendar){clearDraft();setNotice('Your profile calendar changed. Refresh cloud status and select the notes again.');return;}
    if(selectionSnapshot.current!==JSON.stringify(memory.entries)){clearDraft();setNotice('Device notes changed. Choose the current versions again.');return;}
    const notes=Object.entries(picked).flatMap(([id,side])=>{
      const note=(side==='cloud'?cloud.notes:memory.entries).find(note=>note.id===id);
      return note?[note]:[];
    });
    if(notes.length!==Object.keys(picked).length){setNotice('A selected note changed. Choose the notes again.');return;}
    if(mode==='download'&&!notes.length){setNotice('Choose a cloud note to copy.');return;}
    const checked=applyMemorySync({ownerId:owner,revision:cloud.revision,enabled:true,notes:cloud.notes},
      owner,today,{kind:'replace',reviewedRevision:cloud.revision,selectedNotes:notes});
    if('error' in checked){setNotice('Choose valid, current notes (up to 50). Expired notes are not shared.');return;}
    setNotice('');setReview({kind:mode==='upload'?'replace':'import',revision:cloud.revision,
      notes:[...checked.state.notes],deviceSnapshot:JSON.stringify(memory.entries),calendar});
  }
  async function confirm(){
    if(!review||lock.current||!memory.ready)return;
    const staleCalendar=()=>('calendar' in review)&&review.calendar!==calendarRef.current;
    const refuseCalendar=()=>{clearDraft();setNotice('Your profile calendar changed. Refresh cloud status and select the notes again.');};
    if(staleCalendar()){refuseCalendar();return;}
    lock.current=true;setBusy(true);setNotice('');
    try{
      if(review.kind==='import'){
        // Refresh first: a different device may have revoked or changed the
        // shared selection since this review. Never import a stale copy.
        const current=await readCloudMemory(owner,today);
        if(!live.current)return;
        if(staleCalendar()){refuseCalendar();return;}
        if('error' in current){setNotice(current.error);setCloud(null);clearDraft();return;}
        setCloud(current.view);
        if(!current.view.enabled||current.view.revision!==review.revision){
          await memory.reconcileCloud(current.view);
          if(!live.current)return;
          clearDraft();setNotice('Cloud notes changed. Choose them again before copying.');return;
        }
        const outcome=await memory.importCloud(review.notes,review.deviceSnapshot);
        if(live.current){
          if(outcome.stale){clearDraft();setNotice('Device notes changed or are no longer current. Review again.');}
          else if(outcome.ok){clearDraft();setNotice('Selected copies saved on this device. Other local notes are unchanged.');}
          else setNotice('Could not save the copies. Your device notes were not replaced.');
        }
        return;
      }
      if(review.kind==='replace'&&!await memory.verifyCurrent(review.deviceSnapshot)){
        if(live.current){clearDraft();setNotice('Device notes changed. Review your selection again.');}return;
      }
      if(!live.current)return;
      if(staleCalendar()){refuseCalendar();return;}
      const result=await writeCloudMemory(owner,today,review.kind,review.revision,
        review.kind==='replace'?review.notes:undefined);
      if(!live.current)return;
      clearDraft();
      if('error' in result){
        setCloud(null);setNotice(result.error);
      }else{
        cloudCalendar.current=calendar;setCloud(result.view);const cleaned=await memory.reconcileCloud(result.view);
        if(!live.current)return;
        const success=review.kind==='enable'?'Private sync enabled. Nothing was copied yet.':
          review.kind==='disable'?'Cloud notes erased. Independently saved device notes remain.':
          'Reviewed selection saved to your private cloud memory.';
        setNotice(cleaned?success:success+' Local copy cleanup needs a retry.');
      }
    }finally{lock.current=false;if(live.current)setBusy(false);}
  }
  function noteText(note:MemoryEntry){
    return <><Text style={s.noteTitle}>{note.text}</Text>
      <Text style={s.detail}>{note.scope} · {note.kind} · {note.expiresOn&&note.expiresOn<today?'Expired · Not used in chat':note.useInChat?'X can use in chat':'Private from chat'}
        {note.expiresOn?' · Until '+note.expiresOn:''}{note.plannerRestMinutes?' · '+note.plannerRestMinutes+' min rest':''}</Text></>;
  }
  const deviceById=new Map(memory.entries.map(note=>[note.id,note]));
  const cloudById=new Map((cloud?.notes??[]).map(note=>[note.id,note]));
  const allIds=[...new Set([...(cloud?.notes??[]).map(n=>n.id),...memory.entries.map(n=>n.id)])];
  return <View style={s.root} testID="memory-cloud-sync">
    <BlueHourHeader title="Private cloud memory" back={{label:'Close cloud memory',visibleLabel:'Device notes',onPress:()=>request(onClose),disabled:busy||memory.busy||!!leave}}/>
    {leave?<View style={s.leave} testID="memory-cloud-leave"><Text accessibilityRole="header" style={s.title}>Leave this cloud selection?</Text><Text style={s.copy}>Nothing will be shared or erased. Keep your current choices, or discard them.</Text>
      {action('Keep selection',()=>setLeave(null),false,false,true)}{action('Discard cloud selection and continue',()=>{const next=leave;clearDraft();setLeave(null);next();},false,false,false,true)}</View>:<><ScrollView ref={scroll} contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
    <View style={s.panel}>
      {!mode&&!review&&<><Text accessibilityRole="header" style={s.title}>Your signed-in devices</Text><Text style={s.copy}>Off by default. Share only the notes you choose. Cloud sharing never grants chat consent.</Text></>}
      {!!memory.error&&<><Text accessibilityRole="alert" style={s.notice}>{memory.error}</Text>{!memory.ready&&action('Reload saved memory',()=>request(onReload),busy||memory.busy)}</>}
      {!mode&&!review&&action('Refresh cloud status',()=>request(()=>void refresh()))}
      {!!notice&&<Text accessibilityLiveRegion="polite" style={s.notice}>{notice}</Text>}
      {busy&&<Text accessibilityLiveRegion="polite" style={s.detail}>Checking…</Text>}
      {cloud&&<Text style={[s.status,cloud.enabled?s.enabled:s.off]}>{cloud.enabled?'Sync enabled · '+cloud.notes.length+' cloud notes':'Sync off · no cloud notes'}</Text>}
      {cloud&&!review&&!mode&&memory.ready&&<View style={s.actions}>
        {!cloud.enabled?action('Enable private sync',()=>setReview({kind:'enable',revision:cloud.revision}),busy,true):<>
          {action('Manage cloud copies',beginUpload,busy||memory.busy,true)}
          {action('Copy notes to this device',beginImport,busy||!cloud.notes.length||memory.busy)}
          {action('Disable and erase cloud memory',()=>setReview({kind:'disable',revision:cloud.revision}),busy||memory.busy)}
        </>}
      </View>}
      {cloud&&mode&&!review&&<>
        <Text accessibilityRole="header" style={s.title}>{mode==='upload'?'Choose cloud copies':'Choose device copies'}</Text>
        <Text style={s.copy}>{mode==='upload'?
          'Current cloud copies are kept by default. Select device notes to add or replace, and deselect cloud notes to remove them.':
          'Choose cloud notes to copy. A matching ID replaces the device version only if you choose it.'}</Text>
        {(mode==='upload'?allIds:cloud.notes.map(n=>n.id)).map(id=>{
          const local=deviceById.get(id),remote=cloudById.get(id),same=!!local&&!!remote&&sameMemoryNote(local,remote);
          return <View key={id} style={s.note}>
            {remote&&<>
              <Text style={[s.tag,s.cloudTag]}>CLOUD NOTE</Text>{noteText(remote)}
              {mode==='upload'?action(picked[id]==='cloud'?'Keep cloud copy ✓':'Keep cloud copy',()=>choose(id,'cloud'),busy,false,picked[id]==='cloud')
                :action(picked[id]==='cloud'?'Copy selected ✓':local&&!same?'Replace device note':'Copy cloud note',()=>choose(id,'cloud'),busy,false,picked[id]==='cloud')}
            </>}
            {mode==='upload'&&local&&!same&&<>
              <Text style={[s.tag,s.deviceTag]}>DEVICE NOTE</Text>{noteText(local)}
              {action(picked[id]==='local'?'Share device note ✓':remote?'Use device version':'Share device note',()=>choose(id,'local'),busy||!!local.expiresOn&&local.expiresOn<today,false,picked[id]==='local')}
            </>}
          </View>;
        })}
        <Text style={s.detail}>{Object.keys(picked).length} selected</Text>
      </>}
      {review&&<BlueHourReveal trigger={review.kind} enter style={[s.review,review.kind==='disable'?s.eraseReview:s.normalReview]}>
        <Text style={s.title}>{review.kind==='enable'?'Enable private cloud memory?':review.kind==='disable'?
          'Erase cloud memory?':review.kind==='replace'?'Review exact cloud selection':'Review device copies'}</Text>
        {review.kind==='enable'?<Text style={s.copy}>Enabling creates an empty private collection. You choose which notes to upload separately.</Text>
          :review.kind==='disable'?<Text style={s.copy}>Erase all cloud notes and invalidate older reviews. Independent device notes stay. Untouched imported copies disappear on reconnect.</Text>
          :('notes' in review&&<>
            <Text style={s.copy}>{review.kind==='replace'?
              'Only these '+review.notes.length+' selected notes will remain in the cloud. Unselected cloud notes will be removed.':
              'Copy '+review.notes.length+' selected notes to this device. Other notes stay unchanged.'}</Text>
            {review.notes.map(note=><View key={note.id} style={s.note}>{noteText(note)}</View>)}
          </>)}
      </BlueHourReveal>}
    </View>
    {!mode&&!review&&<Text style={s.light}>Editing an imported note keeps it local. Revoking removes untouched copies on reconnect. Independent device notes stay.</Text>}
    </ScrollView>
    {(review||mode)&&<View style={s.footer} testID="memory-cloud-actions"><View style={s.row}>
      <View style={s.footerChoice}>{action(review?'Cancel cloud review':'Cancel selection',review?()=>setReview(null):clearDraft,busy||memory.busy)}</View>
      <View style={s.footerChoice}>{review?action(review.kind==='enable'?'Confirm enable sync':review.kind==='disable'?'Confirm erase cloud notes':
        review.kind==='replace'?'Confirm cloud changes':'Confirm device copies',()=>void confirm(),busy||memory.busy||!memory.ready,review.kind!=='disable',false,review.kind==='disable'):
        action(mode==='upload'?'Review cloud changes':'Review device copies',constructReview,busy||memory.busy||!memory.ready,true)}</View>
    </View></View>}
    </>}
  </View>;
}
const s=StyleSheet.create({
  root:{flex:1,minHeight:0,backgroundColor:blue.night},body:{padding:10,gap:10,paddingBottom:24},light:{color:blue.cream,fontSize:13,lineHeight:19},
  leave:{margin:12,padding:12,gap:12,borderRadius:10,borderWidth:1,borderColor:blue.paperBorder,backgroundColor:blue.paper},actions:{gap:8,alignItems:'stretch'},
  panel:{borderWidth:1,borderColor:blue.paperBorder,borderRadius:10,padding:12,gap:8,backgroundColor:blue.paper},
  title:{fontSize:17,color:blue.ink,fontWeight:'800'},copy:{fontSize:14,lineHeight:20,color:blue.ink},
  detail:{fontSize:12,color:blue.secondary,lineHeight:18},notice:{fontSize:13,lineHeight:19,color:blue.ember,fontWeight:'700'},
  status:{fontSize:14,fontWeight:'800',padding:8,borderRadius:7},enabled:{color:semantic.done.ink,backgroundColor:semantic.done.surface},off:{color:semantic.muted.ink,backgroundColor:semantic.muted.surface},row:{flexDirection:'row',gap:6,alignItems:'stretch'},footer:{padding:10,borderTopWidth:1,borderColor:blue.tileBorder,backgroundColor:blue.night},footerChoice:{flex:1,minWidth:0,justifyContent:'center'},
  button:{...buttons.tile,paddingHorizontal:9,paddingVertical:6,minHeight:44,justifyContent:'center',alignSelf:'stretch',alignItems:'center'},
  buttonLabel:{textAlign:'center'},danger:{backgroundColor:blue.paper,borderColor:blue.ember},dangerLabel:{...buttons.label,color:blue.ember},disabled:{opacity:.55},note:{backgroundColor:'#fff8e7',borderWidth:1,borderColor:blue.paperBorder,borderRadius:6,padding:9,gap:4},
  noteTitle:{fontSize:14,fontWeight:'700',color:blue.ink},tag:{fontSize:11,fontWeight:'800',letterSpacing:.8,alignSelf:'flex-start',paddingHorizontal:5,paddingVertical:4,borderRadius:4},cloudTag:{color:semantic.plan.ink,backgroundColor:semantic.plan.surface},deviceTag:{color:semantic.care.ink,backgroundColor:semantic.care.surface},
  review:{borderWidth:1,borderRadius:8,padding:10,gap:8},normalReview:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border},eraseReview:{backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border},
});

const paletteBase_buttons=buttons;
const paletteBase_s=s;
