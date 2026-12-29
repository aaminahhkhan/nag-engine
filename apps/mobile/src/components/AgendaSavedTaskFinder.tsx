import {useEffect,useRef,useState} from 'react';
import {Keyboard,Pressable,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native';
import {agendaSavedTaskQuery,formatProjectDate,profileDayKey,type AgendaSavedTaskRange,type SavedTaskQuery} from '@foundation/core';
import BlueHourHeader from './BlueHourHeader';
import ChatSavedTaskLookup from './ChatSavedTaskLookup';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';

type Props={owner:string;today:string;zone:string;ready:boolean;onBack:()=>void;onOpen:(day:string)=>void;canOpen:(day:string)=>boolean};
const choices:{id:AgendaSavedTaskRange;label:string}[]=[
 {id:'all',label:'All saved dates'},{id:'past',label:'Past 30 days'},{id:'upcoming',label:'Today & later'},{id:'date',label:'One date'},
];
/** One transient form, one explicit read. A changed field cancels its open
 * result instead of presenting old matches under a new query. */
export default function AgendaSavedTaskFinder({owner,today,zone,ready,onBack,onOpen,canOpen}:Props){
 const scope=JSON.stringify([owner,today,zone]);
 return <FinderForm key={scope} owner={owner} today={today} zone={zone} ready={ready} onBack={onBack} onOpen={onOpen} canOpen={canOpen}/>;
}
function FinderForm({owner,today,zone,ready,onBack,onOpen,canOpen}:Props){
 const s=usePaletteStyles(styles),buttons=usePaletteStyles(art),serial=useRef(0);
 const [term,setTerm]=useState(''),[range,setRange]=useState<AgendaSavedTaskRange>('all'),[day,setDay]=useState(today);
 const [request,setRequest]=useState<{query:SavedTaskQuery;serial:number}|null>(null),[error,setError]=useState('');
 const current=ready&&profileDayKey(new Date(),zone)===today;
 useEffect(()=>{if(!current)setRequest(null);},[current]);
 const clear=()=>{setRequest(null);setError('');};
 const submit=()=>{
  if(!current)return;
  const query=agendaSavedTaskQuery(term,today,range,day);
  if(!query){setRequest(null);setError(term.trim().length<2?'Enter at least two characters from the saved task name.':'Choose a valid task name and date from the past 30 days through 365 days ahead.');return;}
  Keyboard.dismiss();setError('');setRequest({query,serial:++serial.current});
 };
 return <View style={s.root} testID="agenda-saved-task-finder">
  <BlueHourHeader title="Find a task" back={{label:'Agenda',onPress:onBack}}/>
  <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
   {!request&&<><View style={s.hero}><Text style={s.kicker}>YOUR SAVED AGENDA</Text><Text accessibilityRole="header" style={s.title}>Find the day you need</Text>
    <Text style={s.copy}>Search part of a task name, from 30 days ago through 365 days ahead. Open the actual saved day to review it.</Text></View>
   <View style={s.form}>
    <Text style={s.label}>Task name</Text>
    <TextInput accessibilityLabel="Search saved task names" placeholder="e.g. chapter, test, tuition" placeholderTextColor={blue.secondary}
      maxLength={120} value={term} editable={current} onChangeText={v=>{setTerm(v);clear();}} onSubmitEditing={submit} returnKeyType="search" style={s.input}/>
    <Text style={s.label}>Search dates</Text>
    <View accessibilityRole="radiogroup" accessibilityLabel="Saved task date range" style={s.choices}>
     {choices.map(c=><Pressable key={c.id} accessibilityRole="radio" accessibilityLabel={c.label} accessibilityState={{checked:range===c.id,disabled:!current}} disabled={!current}
      onPress={()=>{setRange(c.id);clear();}} style={[s.choice,range===c.id&&s.chosen]}>
      <Text style={[s.choiceText,range===c.id&&s.chosenText]}>{range===c.id?'✓ ':''}{c.label}</Text></Pressable>)}
    </View>
    {range==='date'&&<View style={s.dateField}><Text style={s.label}>Exact date (YYYY-MM-DD)</Text><TextInput accessibilityLabel="Saved task search date" maxLength={10}
      autoCapitalize="none" value={day} editable={current} onChangeText={v=>{setDay(v);clear();}} style={s.input} placeholder="YYYY-MM-DD"/></View>}
    <Text style={s.hint}>Profile date: {formatProjectDate(today)} · {zone}</Text>
    {!current&&<Text accessibilityRole="alert" style={s.warning}>Your Agenda or calendar cannot be verified right now. Return to Agenda and refresh before searching.</Text>}
    {!!error&&<Text accessibilityRole="alert" style={s.warning}>{error}</Text>}
    <Pressable accessibilityRole="button" accessibilityLabel="Search saved tasks" accessibilityState={{disabled:!current}} disabled={!current} onPress={submit}
      style={({pressed})=>[buttons.primary,s.primary,!current&&s.disabled,pressed&&buttons.pressed]}><Text style={buttons.label}>Search saved tasks</Text></Pressable>
   </View></>}
   {request&&<ChatSavedTaskLookup key={request.serial} owner={owner} today={today} zone={zone} query={request.query} matchMode="contains"
    ready={current} onClose={()=>setRequest(null)} onOpen={onOpen} canOpen={canOpen}/>}
   {!request&&<Text style={s.note}>Only existing saved entries are searched. Uncreated future routines, notes and other people’s records are not included. Nothing is changed.</Text>}
  </ScrollView>
 </View>;
}
const styles=StyleSheet.create({
 root:{flex:1,backgroundColor:blue.night},content:{padding:12,paddingBottom:30,gap:10},
 hero:{backgroundColor:semantic.plan.surface,borderRadius:12,borderWidth:1,borderColor:semantic.plan.border,padding:12,gap:5},
 kicker:{color:semantic.plan.ink,fontSize:10,fontWeight:'800',letterSpacing:1},title:{fontSize:21,lineHeight:25,fontWeight:'800',color:blue.ink},
 copy:{fontSize:14,lineHeight:20,color:blue.secondary},form:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:12,padding:12,gap:8},
 label:{color:blue.ink,fontSize:13,fontWeight:'800'},input:{backgroundColor:'#fffbf0',minHeight:44,paddingHorizontal:10,borderColor:blue.paperBorder,borderWidth:1,borderRadius:7,fontSize:15,color:blue.ink},
 choices:{flexDirection:'row',flexWrap:'wrap',gap:6},choice:{minHeight:44,width:'48%',borderRadius:6,borderWidth:1,borderColor:blue.paperBorder,backgroundColor:semantic.muted.surface,justifyContent:'center',paddingHorizontal:8},
 chosen:{backgroundColor:semantic.care.surface,borderColor:semantic.care.border},choiceText:{color:semantic.muted.ink,fontSize:12,fontWeight:'700'},chosenText:{color:semantic.care.ink,fontWeight:'800'},
 hint:{fontSize:11,lineHeight:16,color:blue.secondary},dateField:{gap:6},warning:{fontSize:13,lineHeight:18,color:semantic.pending.ink,backgroundColor:semantic.pending.surface,padding:8,borderRadius:6},
 primary:{minHeight:48,justifyContent:'center',alignItems:'center',paddingHorizontal:10,borderRadius:7},disabled:{opacity:.5},
 note:{fontSize:12,lineHeight:18,color:blue.cream,paddingHorizontal:5}
});
