import {usePaletteStyles} from '../theme/PlayerPalette';
import { blueHourButtons as buttonArt } from '../theme/blueHourButtons';
import BlueHourHeader from './BlueHourHeader';
import { useState } from 'react';
import * as Crypto from 'expo-crypto';
import { Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { saveMemoryEntry, validateMemoryEntry, type MemoryDraft, type MemoryEntry } from '@foundation/core';
import { theme } from '../theme/theme';
import MemoryCloudSync from './MemoryCloudSync';
import type { usePlannerMemory } from '../lib/usePlannerMemory';

const scopes = { study:'Study', routine:'Routine', rest:'Rest' } as const;
function blankMemory(draft?:MemoryDraft): MemoryEntry {
  return {id:Crypto.randomUUID(),text:draft?.text ?? '',scope:draft?.scope ?? 'study',kind:'preference',updatedAt:'',expiresOn:null,useInChat:false};
}

const kinds = { preference:'Preference', commitment:'Commitment', temporary:'Temporary' } as const;

export default function MemoryScreen({ memory, today, onHome, draft,ownerId }: {
  memory: ReturnType<typeof usePlannerMemory>; today: string; onHome: () => void; draft?:MemoryDraft;ownerId:string;
}) {
  const styles=usePaletteStyles(paletteBase_styles);

  const [edit,setEdit]=useState<MemoryEntry|null>(()=>draft?blankMemory(draft):null);
  const [forget,setForget]=useState<string|null>(null);
  const [validation,setValidation]=useState('');
  const [notice,setNotice]=useState('');
  const [restMinutes,setRestMinutes]=useState('');
  const update=(patch:Partial<MemoryEntry>)=>setEdit(current=>current?{...current,...patch}:current);
  const action=(label:string,onPress:()=>void,disabled=memory.busy, selected?:boolean)=>
    <Pressable accessibilityRole="button" accessibilityState={{disabled,selected}} disabled={disabled}
      style={[styles.action,selected&&styles.selected,disabled&&styles.disabled]} onPress={onPress}>
      <Text style={styles.link}>{label}</Text></Pressable>;

  async function save() {
    if (!edit) return;
    const minutes=edit.scope==='rest'&&edit.kind!=='commitment'&&restMinutes.trim()
      ? /^\d{1,3}$/.test(restMinutes.trim()) ? Number(restMinutes) : NaN : undefined;
    const planned={...edit,plannerRestMinutes:minutes};
    const error=validateMemoryEntry(planned,today);
    if(error){setValidation(error);return;}
    const entry={...planned,updatedAt:new Date().toISOString()};
    let duplicate=false;
    if(await memory.write(items=>{
      const next=saveMemoryEntry(items,entry,today);
      if('error' in next)return items;
      duplicate=next.outcome==='duplicate';
      return next.entries;
    })){
      setEdit(null);setValidation('');
      setNotice(duplicate?'This exact memory is already saved.':
        entry.useInChat?'Saved on this device. X can use it in chat.':'Saved on this device. X won’t use it in chat.');
    }
  }
  return <View style={styles.root}>
    <BlueHourHeader title="X’s memory" back={{label:'Home',onPress:onHome}} />
    <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
      <Text style={styles.copy}>X remembers only notes you save. They stay on this device unless you choose to share them. You choose which X can use in chat. Nothing is sent to AI.</Text>
      {!!memory.error&&<Text accessibilityLiveRegion="polite" style={styles.error}>{memory.error}</Text>}
      {!memory.ready&&!!memory.error&&action(edit?'Close draft and reload saved memory':'Reload saved memory',()=>{setEdit(null);setForget(null);setValidation('');setNotice('');memory.retry();},memory.busy)}
      {!!memory.syncNotice&&<Text accessibilityLiveRegion="polite" style={styles.copy}>{memory.syncNotice}</Text>}
      {!!notice&&<Text accessibilityLiveRegion="polite" style={styles.copy}>{notice}</Text>}
      {!edit&&memory.ready&&<MemoryCloudSync key={ownerId} owner={ownerId} today={today} memory={memory}/>}
      {action('Add memory',()=>{setEdit(blankMemory());setRestMinutes('');setForget(null);setValidation('');setNotice('');},!memory.ready||memory.busy)}
      {edit&&<View style={styles.card}>
        {draft&&<Text style={styles.copy}>Review this note before saving. This won’t create a task or reminder.</Text>}
        <Text style={styles.label}>What should X remember?</Text>
        <TextInput accessibilityLabel="Memory note" style={styles.input} value={edit.text}
          onChangeText={text=>update({text})} maxLength={180} placeholder="e.g. I prefer quiet evenings" />
        <View style={styles.row}>{Object.entries(scopes).map(([key,label])=><View key={key}>{action(label,
          ()=>update({scope:key as MemoryEntry['scope']}),memory.busy,edit.scope===key)}</View>)}</View>
        <View style={styles.row}>{Object.entries(kinds).map(([key,label])=><View key={key}>{action(label,
          ()=>update({kind:key as MemoryEntry['kind'],expiresOn:key==='temporary'?edit.expiresOn??today:null}),
          memory.busy,edit.kind===key)}</View>)}</View>
        {edit.kind==='temporary'&&<TextInput accessibilityLabel="Expires on" style={styles.input} value={edit.expiresOn??''}
          onChangeText={expiresOn=>update({expiresOn})} placeholder="YYYY-MM-DD" maxLength={10}/>}
        {edit.scope==='rest' && edit.kind!=='commitment' && <>
          <Text style={styles.label}>Rest before flexible work (optional)</Text>
          <TextInput accessibilityLabel="Minutes to keep for rest" style={styles.input} value={restMinutes}
            onChangeText={setRestMinutes} keyboardType="number-pad" maxLength={3} placeholder="e.g. 15"/>
          <Text style={styles.copy}>A number gives X and Agenda permission to keep that many minutes for rest in each new free window. The newest active setting wins. Leave blank for no rule on this note. Your note text stays private unless you share it below.</Text>
        </>}
        <View style={styles.row}><Text style={styles.label}>Let X use this in chat</Text>
          <Switch accessibilityLabel="Let X use this in chat" value={edit.useInChat}
            onValueChange={useInChat=>update({useInChat})}/></View>
        {!!validation&&<Text accessibilityLiveRegion="polite" style={styles.error}>{validation}</Text>}
        <View style={styles.row}>{action('Save memory',()=>void save(),!memory.ready||memory.busy)}
          {action('Cancel',()=>{setEdit(null);setValidation('');})}</View>
      </View>}
      {memory.ready&&!memory.entries.length&&!edit&&<Text style={styles.copy}>No saved memories yet.</Text>}
      {memory.entries.map(entry=><View style={styles.card} key={entry.id}>
        <Text style={styles.label}>{scopes[entry.scope]} · {kinds[entry.kind]}</Text>
        <Text style={styles.copy}>{entry.text}</Text>
        {memory.managedIds.includes(entry.id)&&<Text style={styles.copy}>Imported cloud copy · removed if revoked; editing makes it device-only.</Text>}
        <Text style={styles.copy}>{entry.useInChat?'Can be used in chat':'Not used in chat'}
          {entry.expiresOn?entry.expiresOn<today?' · Expired':` · Until ${entry.expiresOn}`:''}</Text>
        {!!entry.plannerRestMinutes&&<Text style={styles.copy}>{entry.plannerRestMinutes} min rest setting</Text>}
        {forget===entry.id?<View style={styles.row}>{action('Confirm forget',()=>void memory.write(items=>
          items.filter(item=>item.id!==entry.id)).then(ok=>{if(ok){setForget(null);setEdit(null);}}))}
          {action('Keep memory',()=>setForget(null))}</View>
          :<View style={styles.row}>{action('Edit memory',()=>{setEdit(entry);setRestMinutes(entry.plannerRestMinutes===undefined?'':String(entry.plannerRestMinutes));setForget(null);setValidation('');setNotice('');})}
            {action('Forget memory',()=>setForget(entry.id))}</View>}
      </View>)}
    </ScrollView>
  </View>;
}

const styles=StyleSheet.create({
  root:{flex:1,minHeight:0,backgroundColor:theme.colors.surface},
  body:{padding:14,gap:12},
  card:{backgroundColor:theme.colors.surfaceMuted,borderColor:theme.colors.border,borderWidth:1,borderRadius:12,padding:12,gap:7},
  label:{fontWeight:'700',color:theme.colors.textPrimary},
  copy:{fontSize:15,lineHeight:22,color:theme.colors.textPrimary},
  row:{flexDirection:'row',flexWrap:'wrap',gap:6,alignItems:'center'},
  action:{ ...buttonArt.tile, minHeight:44,paddingHorizontal:9,alignSelf:'flex-start',justifyContent:'center' },
  link:{ ...buttonArt.label },
  selected:{ ...buttonArt.selected },
  disabled:{opacity:0.55},
  error:{color:theme.colors.errorText},
  input:{minHeight:44,borderWidth:1,borderColor:theme.colors.border,borderRadius:8,paddingHorizontal:10,
    color:theme.colors.textPrimary,backgroundColor:theme.colors.surface},
});

const paletteBase_styles=styles;
