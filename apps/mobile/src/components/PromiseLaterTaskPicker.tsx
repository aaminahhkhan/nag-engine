import {useRef,useState} from 'react';
import {Keyboard,Pressable,StyleSheet,Text,TextInput,View} from 'react-native';
import {formatProjectDate,profileDayKey,promiseOneOffSearchQuery,type SavedTaskQuery,type SavedTaskRow} from '@foundation/core';
import ChatSavedTaskLookup from './ChatSavedTaskLookup';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';
type Props={owner:string;today:string;zone:string;ready:boolean;initialTerm:string;onChoose:(row:SavedTaskRow,description:string)=>void;onClose:()=>void};
export default function PromiseLaterTaskPicker(props:Props){
 return <Finder key={JSON.stringify([props.owner,props.today,props.zone])} {...props}/>;
}
function Finder({owner,today,zone,ready,initialTerm,onChoose,onClose}:Props){
 const s=usePaletteStyles(styles),buttons=usePaletteStyles(art),serial=useRef(0);
 const [term,setTerm]=useState(initialTerm),[date,setDate]=useState(''),[request,setRequest]=useState<{query:SavedTaskQuery;serial:number}|null>(null),[error,setError]=useState('');
 const current=ready&&profileDayKey(new Date(),zone)===today;
 const submit=()=>{
  if(!current)return;
  const query=promiseOneOffSearchQuery(term,today,date);
  if(!query){setError('Enter at least two characters and, if supplied, a real date from today through 365 days ahead.');return;}
  Keyboard.dismiss();setError('');setRequest({query,serial:++serial.current});
 };
 return <View style={s.panel} testID="promise-later-task-picker">
  {!request&&<>
    <Text accessibilityRole="header" style={s.title}>Find a saved one-off</Text>
    <Text style={s.copy}>Search actual pending tasks from {formatProjectDate(today)} through one year ahead. The promise follows the chosen task, not another with the same name.</Text>
    <TextInput accessibilityLabel="Saved one-off name" placeholder="Part of its saved name" placeholderTextColor={blue.secondary} maxLength={120} value={term} editable={current} onChangeText={v=>{setTerm(v);setError('');}} style={s.input}/>
    <TextInput accessibilityLabel="Optional exact one-off date" placeholder="YYYY-MM-DD (optional)" placeholderTextColor={blue.secondary} autoCapitalize="none" autoCorrect={false} maxLength={10} value={date} editable={current} onChangeText={v=>{setDate(v);setError('');}} style={s.input}/>
    {!current&&<Text accessibilityRole="alert" style={s.error}>Wait for the verified Agenda calendar before searching.</Text>}
    {!!error&&<Text accessibilityRole="alert" style={s.error}>{error}</Text>}
    <Pressable accessibilityRole="button" accessibilityState={{disabled:!current}} disabled={!current} onPress={submit} style={[buttons.primary,s.primary,!current&&s.disabled]}><Text style={buttons.label}>Search pending one-offs</Text></Pressable>
   </>}
  {request&&<ChatSavedTaskLookup key={request.serial} owner={owner} today={today} zone={zone} ready={current} query={request.query} matchMode="contains"
    onClose={()=>setRequest(null)} onChoosePromiseTask={onChoose}/>}
  <Pressable accessibilityRole="button" onPress={onClose} style={s.cancel}><Text style={s.cancelText}>Cancel later task search</Text></Pressable>
 </View>;
}
const styles=StyleSheet.create({
 panel:{gap:8,padding:10,borderRadius:9,borderWidth:1,borderColor:semantic.plan.border,backgroundColor:semantic.plan.surface},title:{fontSize:17,lineHeight:22,fontWeight:'800',color:semantic.plan.ink},
 copy:{fontSize:13,lineHeight:19,color:semantic.plan.ink},input:{minHeight:48,backgroundColor:blue.paper,borderWidth:1,borderColor:blue.paperBorder,borderRadius:7,paddingHorizontal:10,fontSize:15,color:blue.ink},
 primary:{minHeight:48,justifyContent:'center',alignItems:'center',padding:8,borderRadius:7},disabled:{opacity:.5},error:{backgroundColor:semantic.pending.surface,color:semantic.pending.ink,padding:8,borderRadius:6,fontSize:13,lineHeight:19},
 cancel:{minHeight:44,justifyContent:'center',alignItems:'center'},cancelText:{color:semantic.paperLink,fontWeight:'800',fontSize:13}
});
