import {usePaletteStyles} from '../theme/PlayerPalette';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { applyMemorySync, sameMemoryNote, type MemoryEntry,type MemorySyncView } from '@foundation/core';
import { readCloudMemory,writeCloudMemory } from '../lib/memoryCloud';
import type {usePlannerMemory} from '../lib/usePlannerMemory';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {BlueHourReveal} from './BlueHourMotion';

type Review =
  {kind:'enable'|'disable';revision:number}|
  {kind:'replace'|'import';revision:number;notes:MemoryEntry[];deviceSnapshot:string};

export default function MemoryCloudSync({owner,today,memory}:{
  owner:string;today:string;memory:ReturnType<typeof usePlannerMemory>;
}){
  const buttons=usePaletteStyles(paletteBase_buttons);
  const s=usePaletteStyles(paletteBase_s);

  const [open,setOpen]=useState(false);
  const [cloud,setCloud]=useState<MemorySyncView|null>(null);
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState('');
  const [mode,setMode]=useState<'upload'|'download'|null>(null);
  const [picked,setPicked]=useState<Record<string,'local'|'cloud'>>({});
  const [review,setReview]=useState<Review|null>(null);
  const live=useRef(true),lock=useRef(false);
  useEffect(()=>{live.current=true;return()=>{live.current=false;};},[]);
  const action=(label:string,onPress:()=>void,disabled=busy,primary=false,selected=false)=>
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled,selected}}
      disabled={disabled} onPress={onPress} style={({pressed})=>[
        s.button,primary&&buttons.primary,selected&&buttons.selected,disabled&&s.disabled,pressed&&buttons.pressed]}>
      <Text style={buttons.label}>{label}</Text></Pressable>;

  function clearDraft(){setMode(null);setPicked({});setReview(null);}
  async function refresh(){
    if(lock.current)return;
    lock.current=true;setBusy(true);setNotice('');clearDraft();
    try{
      const result=await readCloudMemory(owner,today);
      if(!live.current)return;
      if('error' in result){setCloud(null);setNotice(result.error);}
      else {setCloud(result.view);const ok=await memory.reconcileCloud(result.view);if(live.current&&!ok)setNotice('Cloud status loaded, but device copy cleanup failed. Refresh to retry.');}
    }finally{lock.current=false;if(live.current)setBusy(false);}
  }
  function beginUpload(){
    if(!cloud?.enabled)return;
    setMode('upload');setReview(null);setNotice('');
    // Default to preserving the current cloud state. No local note is selected
    // for upload until the player chooses it (even if chat consent is enabled).
    setPicked(Object.fromEntries(cloud.notes.map(note=>[note.id,'cloud'])));
  }
  function beginImport(){setMode('download');setReview(null);setPicked({});setNotice('');}
  function choose(id:string,side:'local'|'cloud'){
    setPicked(before=>{
      if(before[id]===side){const next={...before};delete next[id];return next;}
      return {...before,[id]:side};
    });
  }
  function constructReview(){
    if(!cloud?.enabled||!mode)return;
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
      notes:[...checked.state.notes],deviceSnapshot:JSON.stringify(memory.entries)});
  }
  async function confirm(){
    if(!review||lock.current)return;
    lock.current=true;setBusy(true);setNotice('');
    try{
      if(review.kind==='import'){
        // Refresh first: a different device may have revoked or changed the
        // shared selection since this review. Never import a stale copy.
        const current=await readCloudMemory(owner,today);
        if(!live.current)return;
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
      if(review.kind==='replace'&&JSON.stringify(memory.entries)!==review.deviceSnapshot){
        clearDraft();setNotice('Device notes changed. Review your selection again.');return;
      }
      const result=await writeCloudMemory(owner,today,review.kind,review.revision,
        review.kind==='replace'?review.notes:undefined);
      if(!live.current)return;
      clearDraft();
      if('error' in result){
        setCloud(null);setNotice(result.error);
      }else{
        setCloud(result.view);const cleaned=await memory.reconcileCloud(result.view);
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
      <Text style={s.detail}>{note.scope} · {note.kind} · {note.useInChat?'X can use in chat':'Private from chat'}
        {note.expiresOn?' · Until '+note.expiresOn:''}{note.plannerRestMinutes?' · '+note.plannerRestMinutes+' min rest':''}</Text></>;
  }
  const deviceById=new Map(memory.entries.map(note=>[note.id,note]));
  const cloudById=new Map((cloud?.notes??[]).map(note=>[note.id,note]));
  const allIds=[...new Set([...(cloud?.notes??[]).map(n=>n.id),...memory.entries.map(n=>n.id)])];
  return <View style={s.panel} testID="memory-cloud-sync">
    <Text accessibilityRole="header" style={s.title}>Private cloud memory</Text>
    <Text style={s.copy}>Optional. Your notes stay on this device unless you explicitly review and share them. Cloud copies are for the same signed-in account only. Imported copies are removed when revoked; independently edited device notes stay.</Text>
    {!open?action('Check cloud memory',()=>{setOpen(true);void refresh();},!memory.ready||memory.busy,true):<>
      <View style={s.row}>{action('Refresh cloud status',()=>void refresh())}
        {action('Close cloud memory',()=>{setOpen(false);setCloud(null);setNotice('');clearDraft();})}</View>
      {!!notice&&<Text accessibilityLiveRegion="polite" style={s.notice}>{notice}</Text>}
      {busy&&<Text accessibilityLiveRegion="polite" style={s.detail}>Checking…</Text>}
      {cloud&&<Text style={s.status}>{cloud.enabled?'Sync enabled · '+cloud.notes.length+' cloud notes':'Sync off · no cloud notes'}</Text>}
      {cloud&&!review&&!mode&&<View style={s.row}>
        {!cloud.enabled?action('Enable private sync',()=>setReview({kind:'enable',revision:cloud.revision}),busy,true):<>
          {action('Manage cloud copies',beginUpload,busy,true)}
          {action('Copy notes to this device',beginImport,busy||!cloud.notes.length||memory.busy)}
          {action('Disable and erase cloud memory',()=>setReview({kind:'disable',revision:cloud.revision}))}
        </>}
      </View>}
      {cloud&&mode&&!review&&<>
        <Text style={s.copy}>{mode==='upload'?
          'Current cloud copies are kept by default. Select device notes to add or replace, and deselect cloud notes to remove them.':
          'Choose cloud notes to copy. A matching ID replaces the device version only if you choose it.'}</Text>
        {(mode==='upload'?allIds:cloud.notes.map(n=>n.id)).map(id=>{
          const local=deviceById.get(id),remote=cloudById.get(id),same=!!local&&!!remote&&sameMemoryNote(local,remote);
          return <View key={id} style={s.note}>
            {remote&&<>
              <Text style={s.tag}>CLOUD NOTE</Text>{noteText(remote)}
              {mode==='upload'?action(picked[id]==='cloud'?'Keep cloud copy ✓':'Keep cloud copy',()=>choose(id,'cloud'),busy,false,picked[id]==='cloud')
                :action(picked[id]==='cloud'?'Copy selected ✓':local&&!same?'Replace device note':'Copy cloud note',()=>choose(id,'cloud'),busy,false,picked[id]==='cloud')}
            </>}
            {mode==='upload'&&local&&!same&&<>
              <Text style={s.tag}>DEVICE NOTE</Text>{noteText(local)}
              {action(picked[id]==='local'?'Share device note ✓':remote?'Use device version':'Share device note',()=>choose(id,'local'),busy,false,picked[id]==='local')}
            </>}
          </View>;
        })}
        <Text style={s.detail}>{Object.keys(picked).length} selected</Text>
        <View style={s.row}>{action(mode==='upload'?'Review cloud changes':'Review device copies',constructReview,busy,true)}
          {action('Cancel selection',clearDraft)}</View>
      </>}
      {review&&<BlueHourReveal trigger={review.kind} enter style={s.review}>
        <Text style={s.title}>{review.kind==='enable'?'Enable private cloud memory?':review.kind==='disable'?
          'Erase cloud memory?':review.kind==='replace'?'Review exact cloud selection':'Review device copies'}</Text>
        {review.kind==='enable'?<Text style={s.copy}>Enabling creates an empty private collection. You choose which notes to upload separately.</Text>
          :review.kind==='disable'?<Text style={s.copy}>All cloud copies are erased and stale upload drafts are invalidated. Independent device notes remain. Imported copies are removed when those devices reconnect.</Text>
          :('notes' in review&&<>
            <Text style={s.copy}>{review.kind==='replace'?
              'Only these '+review.notes.length+' selected notes will remain in the cloud. Unselected cloud notes will be removed.':
              'Copy '+review.notes.length+' selected notes to this device. Other notes stay unchanged.'}</Text>
            {review.notes.map(note=><View key={note.id} style={s.note}>{noteText(note)}</View>)}
          </>)}
        <View style={s.row}>{action(review.kind==='enable'?'Confirm enable sync':review.kind==='disable'?'Confirm erase cloud notes':
          review.kind==='replace'?'Confirm cloud changes':'Confirm device copies',()=>void confirm(),busy||memory.busy,true)}
          {action('Cancel cloud review',()=>setReview(null))}</View>
      </BlueHourReveal>}
    </>}
  </View>;
}
const s=StyleSheet.create({
  panel:{borderWidth:1,borderColor:blue.paperBorder,borderRadius:10,padding:12,gap:8,backgroundColor:blue.paper},
  title:{fontSize:17,color:blue.ink,fontWeight:'800'},copy:{fontSize:14,lineHeight:20,color:blue.ink},
  detail:{fontSize:12,color:blue.secondary,lineHeight:18},notice:{fontSize:13,lineHeight:19,color:blue.ember,fontWeight:'700'},
  status:{fontSize:14,fontWeight:'800',color:blue.violet},row:{flexDirection:'row',flexWrap:'wrap',gap:6},
  button:{...buttons.tile,paddingHorizontal:9,paddingVertical:6,minHeight:44,justifyContent:'center',alignSelf:'flex-start'},
  disabled:{opacity:.55},note:{backgroundColor:'#fff8e7',borderWidth:1,borderColor:blue.paperBorder,borderRadius:6,padding:9,gap:4},
  noteTitle:{fontSize:14,fontWeight:'700',color:blue.ink},tag:{fontSize:10,fontWeight:'800',color:blue.ember,letterSpacing:1},
  review:{borderWidth:2,borderColor:blue.violet,borderRadius:8,padding:10,gap:8},
});

const paletteBase_buttons=buttons;
const paletteBase_s=s;
