import {useEffect,useState} from 'react';
import {Pressable,StyleSheet,Text,TextInput,View} from 'react-native';
import {formatProjectDate,validReviewedTaskDate,validReminderTime,type AgendaReadbackRow} from '@foundation/core';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {theme} from '../theme/theme';
import type {useOfflineMoveIntent} from '../lib/useOfflineMoveIntent';

export default function OfflineMovePanel({moves,online,today,source,onClose}:{moves:ReturnType<typeof useOfflineMoveIntent>;online:boolean;today:string|null;source:AgendaReadbackRow|null;onClose:()=>void}){
 const styles=usePaletteStyles(base),buttons=usePaletteStyles(art),[day,setDay]=useState(''),[clock,setClock]=useState(''),[error,setError]=useState('');
 useEffect(()=>{if(source&&today){setDay(new Date(Date.parse(today+'T00:00Z')+86400000).toISOString().slice(0,10));setClock('');setError('');}},[source?.id,today]);
 useEffect(()=>{if(source&&moves.items.some(note=>note.source.id===source.id))onClose();},[moves.items,source?.id,onClose]);
 const action=(label:string,onPress:()=>void,disabled=false,primary=false)=><Pressable accessibilityRole="button" accessibilityState={{disabled}} disabled={disabled}
  onPress={onPress} style={[styles.button,primary?buttons.primary:buttons.tile,disabled&&styles.disabled]}><Text style={buttons.label}>{label}</Text></Pressable>;
 if(!source&&!moves.items.length&&moves.ready&&!moves.notice&&!moves.damaged)return null;
 function record(){
  if(!source||!today||!validReviewedTaskDate(day,today)||clock.trim()&&!validReminderTime(clock.trim())){setError('Choose a real date and optional 24-hour clock.');return;}
  setError('');void moves.capture(source.id,{day,clock:clock.trim()||null});
 }
 return <View testID="offline-move-intentions" style={styles.panel}>
  <Text accessibilityRole="header" style={styles.heading}>Offline move notes</Text>
  <Text style={styles.copy}>{online?'Review the live one-off before changing it. Nothing moves just because you reconnect.':'Write down a proposed change. Your saved Agenda and reminders stay exactly as they are.'}</Text>
  {!!source&&!online&&<View style={styles.row}>
   <Text style={styles.heading}>{source.title}</Text><Text style={styles.copy}>Last saved: {formatProjectDate(source.day)} · {source.time??'No fixed clock'}</Text>
   <Text style={styles.copy}>Proposed date</Text><TextInput accessibilityLabel="Proposed task date" maxLength={10} editable={!moves.busy} value={day} onChangeText={v=>{setDay(v);setError('');}} style={styles.input} placeholder="YYYY-MM-DD"/>
   <Text style={styles.copy}>Proposed time (optional; blank keeps the saved clock)</Text><TextInput accessibilityLabel="Proposed task time" maxLength={5} editable={!moves.busy} value={clock} onChangeText={v=>{setClock(v);setError('');}} style={styles.input} placeholder="HH:MM"/>
   {!!error&&<Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
   {action('Record move note',record,moves.busy||!moves.ready,true)}
   {action('Cancel move note',onClose,moves.busy)}
  </View>}
  {!!moves.notice&&<Text accessibilityLiveRegion="polite" style={styles.copy}>{moves.notice}</Text>}
  {!moves.ready&&!moves.damaged&&action('Reload move notes',moves.retry,moves.busy)}
  {moves.damaged&&action(moves.confirmDamaged?'Confirm discard unreadable note':'Discard unreadable move note',moves.discardDamaged,moves.busy)}
  {moves.items.map(note=><View key={note.id} style={styles.row}>
   <Text style={styles.heading}>{note.source.title}</Text>
   <Text style={styles.copy}>{formatProjectDate(note.destination.day)} · {note.destination.clock??'Keep saved clock'} · Not applied</Text>
   {action('Review live move for '+note.source.title,()=>void moves.review(note.id),!online||moves.busy,true)}
   {action('Discard move note for '+note.source.title,()=>void moves.remove(note.id),moves.busy)}
  </View>)}
 </View>;
}
const base=StyleSheet.create({panel:{backgroundColor:theme.colors.surface,borderColor:theme.colors.border,borderRadius:12,borderWidth:1,padding:12,gap:8},heading:{fontSize:16,fontWeight:'800',color:theme.colors.textPrimary},copy:{fontSize:13,lineHeight:19,color:theme.colors.textSecondary},row:{borderTopColor:theme.colors.border,borderTopWidth:1,paddingTop:8,gap:7},input:{minHeight:44,backgroundColor:theme.colors.surfaceMuted,borderColor:theme.colors.border,borderRadius:8,borderWidth:1,paddingHorizontal:10,color:theme.colors.textPrimary},button:{minHeight:44,padding:9,justifyContent:'center'},disabled:{opacity:.55},error:{fontSize:13,color:theme.colors.errorText}});
