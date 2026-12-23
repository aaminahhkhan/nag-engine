import {usePaletteStyles} from '../theme/PlayerPalette';
import {useEffect,useRef,useState,type ComponentRef} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native';
import * as Crypto from 'expo-crypto';
import {careDay,careDuration,careSummary,formatProjectDate,MAX_CARE_ENTRIES,reviewedCareEntry,validProjectDate,type CareEntry,type CareInput} from '@foundation/core';
import {useDailyCareLog} from '../lib/useDailyCareLog';
import BlueHourHeader from './BlueHourHeader';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';

const shift=(day:string,n:number)=>new Date(Date.parse(day+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
export default function DailyCareScreen({owner,today,zone,now,profileReady,onBack}:{owner:string;today:string;zone:string;now:Date;profileReady:boolean;onBack:()=>void}){
  const buttons=usePaletteStyles(paletteBase_buttons);
  const styles=usePaletteStyles(paletteBase_styles);

 const log=useDailyCareLog(owner);
 const [day,setDay]=useState(today),[dayDraft,setDayDraft]=useState(today),[editor,setEditor]=useState<CareInput|null>(null);
 const [editing,setEditing]=useState<CareEntry|null>(null),[error,setError]=useState(''),[notice,setNotice]=useState(''),[removeId,setRemoveId]=useState<string|null>(null);
 const previousToday=useRef(today),locked=useRef(false);
 const scroll=useRef<ComponentRef<typeof ScrollView>>(null);
 useEffect(()=>{if(day===previousToday.current&&!editor){setDay(today);setDayDraft(today);}previousToday.current=today;},[today]);
 const editable=log.ready&&profileReady&&!log.saving;
 const summary=careSummary(log.entries,day);
 const clockNow=()=>{try{return new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(now);}catch{return '';}};
 const showDay=(candidate:string)=>{
   if(!validProjectDate(candidate)||candidate>today){setError('Choose today or a date in the past.');return;}
   setDay(candidate);setDayDraft(candidate);setError('');setNotice('');setRemoveId(null);
 };
 const start=(kind:CareInput['kind'],entry?:CareEntry)=>{
   if(!editable||locked.current)return;
   setRemoveId(null);setEditing(entry??null);setError('');setNotice('');
   if(entry?.kind==='water')setEditor({kind:'water',day:entry.day,time:entry.time,ml:String(entry.ml)});
   else if(entry?.kind==='sleep')setEditor({kind:'sleep',startDay:entry.startDay,startTime:entry.startTime,wakeDay:entry.wakeDay,wakeTime:entry.wakeTime});
   else if(kind==='water')setEditor({kind,day,time:day===today?clockNow():'',ml:''});
   else setEditor({kind,startDay:shift(day,-1),startTime:'',wakeDay:day,wakeTime:day===today?clockNow():''});
   scroll.current?.scrollTo({y:0,animated:false});
 };
 const editZone=editing?.zone??zone;
 const preview=editor?reviewedCareEntry(editor,editZone,editing?.id??'preview',now,log.entries):null;
 const save=async()=>{
   if(!editor||!editable||locked.current)return;
   if(!editing&&log.entries.length>=MAX_CARE_ENTRIES){setError('The local log is full. Export your records, then remove entries you no longer need.');return;}
   const id=editing?.id??Crypto.randomUUID();
   const reviewed=reviewedCareEntry(editor,editZone,id,now,log.entries);
   if('error' in reviewed){setError(reviewed.error);return;}
   locked.current=true;setError('');
   try{
     const ok=await log.write(rows=>{
       const latest=reviewedCareEntry(editor,editZone,id,now,rows);
       if('error' in latest||editing&&!rows.some(row=>row.id===editing.id))throw Error('Care entry changed');
       return editing?rows.map(row=>row.id===id?latest.value:row):[...rows,latest.value];
     });
     if(ok){setDay(careDay(reviewed.value));setDayDraft(careDay(reviewed.value));setNotice(editing?'Record updated.':'Recorded.');setEditor(null);setEditing(null);}
   }finally{locked.current=false;}
 };
 const remove=async(id:string)=>{
   if(!editable||locked.current)return;
   locked.current=true;
   try{if(await log.write(rows=>rows.filter(row=>row.id!==id))){setRemoveId(null);setNotice('Record removed.');}}finally{locked.current=false;}
 };
 const action=(label:string,fn:()=>void,primary=false,disabled=false)=><Pressable accessibilityRole="button" accessibilityLabel={label} onPress={fn} disabled={disabled} style={({pressed})=>[primary?styles.primary:styles.button,disabled&&styles.disabled,pressed&&buttons.pressed]}><Text style={buttons.label}>{label}</Text></Pressable>;
 const field=(label:string,value:string,change:(v:string)=>void,placeholder?:string,number=false,maxLength=10)=><View style={styles.field}><Text style={styles.label}>{label}</Text><TextInput accessibilityLabel={label} editable={editable} value={value} onChangeText={v=>{setError('');change(v);}} style={styles.input} placeholder={placeholder} keyboardType={number?'number-pad':'default'} maxLength={maxLength}/></View>;
 return <View style={styles.root} testID="daily-care-screen">
  <BlueHourHeader title="Daily care" back={{label:'Health log',onPress:onBack,disabled:log.saving}}/>
  <ScrollView ref={scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
   <View style={styles.intro}><Text style={styles.kicker}>A LITTLE CARE, EVERY DAY</Text><Text style={styles.title}>Water &amp; sleep</Text><Text style={styles.lightCopy}>Record what happened, when you feel like it. These private records are not tasks and never earn or remove rewards.</Text></View>
   {!!log.error&&<View style={styles.card}><Text accessibilityRole="alert" style={styles.error}>{log.error}</Text>{!log.ready&&action('Retry daily care',log.retry)}</View>}
   {!log.ready&&!log.error&&<Text accessibilityLiveRegion="polite" style={styles.lightCopy}>Opening private records…</Text>}
   {profileReady&&log.ready&&<>
    {editor?<View style={styles.card} testID="daily-care-editor">
      <Text accessibilityRole="header" style={styles.heading}>{editing?'Edit record':editor.kind==='water'?'Record water':'Record sleep'}</Text>
      <Text style={styles.hint}>Actual dates and times · {editZone}{editing&&editZone!==zone?' (original record timezone)':''}</Text>
      {editor.kind==='water'?<>
        <View style={styles.row}>{field('Water date',editor.day,value=>setEditor({...editor,day:value}),'YYYY-MM-DD')}{field('Water time',editor.time,value=>setEditor({...editor,time:value}),'HH:MM',false,5)}</View>
        {field('Amount (mL)',editor.ml,value=>setEditor({...editor,ml:value}),'e.g. 250',true,5)}
        <View style={styles.row}>{[150,250,500].map(ml=><Pressable accessibilityRole="button" key={ml} disabled={!editable} onPress={()=>{setEditor({...editor,ml:String(ml)});setError('');}} style={[styles.amount,editor.ml===String(ml)&&styles.amountActive]}><Text style={styles.amountText}>{ml} mL</Text></Pressable>)}</View>
        <Text style={styles.hint}>Enter the amount you drank. A preset only fills in the field.</Text>
      </>:<>
        <Text style={styles.label}>Fell asleep</Text><View style={styles.row}>{field('Sleep start date',editor.startDay,value=>setEditor({...editor,startDay:value}),'YYYY-MM-DD')}{field('Sleep start time',editor.startTime,value=>setEditor({...editor,startTime:value}),'HH:MM',false,5)}</View>
        <Text style={styles.label}>Woke up</Text><View style={styles.row}>{field('Wake date',editor.wakeDay,value=>setEditor({...editor,wakeDay:value}),'YYYY-MM-DD')}{field('Wake time',editor.wakeTime,value=>setEditor({...editor,wakeTime:value}),'HH:MM',false,5)}</View>
        {!!preview&&'value' in preview&&preview.value.kind==='sleep'&&<View style={styles.preview}><Text style={styles.heading}>{careDuration((Date.parse(preview.value.endsAt)-Date.parse(preview.value.startsAt))/60000)}</Text><Text style={styles.hint}>Calculated elapsed time · appears on the date you woke.</Text></View>}
      </>}
      {!!error&&<Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      <View style={styles.row}>{action('Save care record',()=>void save(),true,!editable)}{action('Cancel care record',()=>{setEditing(null);setEditor(null);setError('');},false,log.saving)}</View>
    </View>:<>
      <View style={styles.card}>
       <View style={styles.dateHead}>{action('Previous day',()=>showDay(shift(day,-1)))}<Text accessibilityRole="header" style={styles.heading}>{day===today?'Today':formatProjectDate(day)}</Text>{action('Next day',()=>showDay(shift(day,1)),false,day===today)}</View>
       <View style={styles.row}>{field('View date',dayDraft,setDayDraft,'YYYY-MM-DD')}{action('Show date',()=>showDay(dayDraft))}{day!==today&&action('Today',()=>showDay(today))}</View>
       {!!error&&<Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      </View>
      <View style={styles.statRow}>
       <View style={[styles.stat,styles.water]}><Text style={styles.statIcon}>◈ WATER</Text><Text testID="water-total" style={styles.statValue}>{summary.waterMl} mL</Text><Text style={styles.hint}>{summary.waterCount} recorded {summary.waterCount===1?'drink':'drinks'}</Text>{action('Record water',()=>start('water'),true,!editable)}</View>
       <View style={[styles.stat,styles.sleep]}><Text style={styles.statIcon}>☾ SLEEP</Text><Text testID="sleep-total" style={styles.statValue}>{summary.sleepCount?careDuration(summary.sleepMinutes):'Not logged'}</Text><Text style={styles.hint}>{summary.sleepCount} {summary.sleepCount===1?'interval':'intervals'} ending this day</Text>{action('Record sleep',()=>start('sleep'),true,!editable)}</View>
      </View>
      {!!notice&&<Text accessibilityLiveRegion="polite" style={styles.notice}>{notice}</Text>}
      <View style={styles.card}><Text accessibilityRole="header" style={styles.heading}>Your records</Text>
       {log.entries.filter(entry=>careDay(entry)===day).length===0&&<Text style={styles.copy}>Nothing recorded for this day. It doesn’t mean you did nothing.</Text>}
       {log.entries.filter(entry=>careDay(entry)===day).sort((a,b)=>(a.kind==='water'?a.at:a.endsAt).localeCompare(b.kind==='water'?b.at:b.endsAt)).map(entry=><View key={entry.id} style={styles.record}>
         <Text style={styles.heading}>{entry.kind==='water'?'Water · '+entry.ml+' mL':'Sleep · '+careDuration((Date.parse(entry.endsAt)-Date.parse(entry.startsAt))/60000)}</Text>
         <Text style={styles.copy}>{entry.kind==='water'?entry.time:formatProjectDate(entry.startDay)+' '+entry.startTime+' → '+formatProjectDate(entry.wakeDay)+' '+entry.wakeTime}</Text>
         <Text style={styles.hint}>{entry.zone}</Text>
         {removeId===entry.id?<><Text style={styles.error}>Remove only this record?</Text><View style={styles.row}>{action('Confirm remove care record',()=>void remove(entry.id),true,!editable)}{action('Keep care record',()=>setRemoveId(null),false,log.saving)}</View></>:
          <View style={styles.row}>{action('Edit '+(entry.kind==='water'?'water':'sleep')+' record',()=>start(entry.kind,entry),false,!editable)}{action('Remove '+(entry.kind==='water'?'water':'sleep')+' record',()=>setRemoveId(entry.id),false,!editable)}</View>}
       </View>)}
      </View><Text style={styles.lightCopy}>Only your entered records are counted. No automatic water goal, sleep judgement, calendar changes or phone alerts. Stored on this device; export or delete from Your data & privacy.</Text>
    </>}
   </>}
  </ScrollView>
 </View>;
}
const styles=StyleSheet.create({
 root:{flex:1,backgroundColor:blue.night},content:{padding:10,gap:10,paddingBottom:24},intro:{padding:10,gap:5,borderWidth:1,borderColor:blue.violet,borderRadius:12,backgroundColor:'#302b48'},
 kicker:{color:blue.gold,fontSize:11,fontWeight:'800',letterSpacing:1},title:{color:blue.cream,fontSize:24,fontWeight:'800'},lightCopy:{color:blue.cream,fontSize:13,lineHeight:19},
 card:{backgroundColor:blue.paper,borderRadius:10,borderWidth:1,borderColor:blue.paperBorder,padding:11,gap:9},
 heading:{color:blue.ink,fontSize:17,fontWeight:'800'},label:{color:blue.ink,fontSize:12,fontWeight:'700'},copy:{color:blue.ink,fontSize:14,lineHeight:20},hint:{color:blue.ink,fontSize:12,lineHeight:17,opacity:.85},
 row:{flexDirection:'row',flexWrap:'wrap',gap:6,alignItems:'flex-end'},field:{minWidth:100,flex:1,gap:4},input:{minHeight:44,padding:8,borderRadius:6,borderWidth:1,borderColor:blue.paperBorder,backgroundColor:'#fffaf0',color:blue.ink},
 dateHead:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',flexWrap:'wrap',gap:5},statRow:{flexDirection:'row',gap:7},
 stat:{flex:1,minWidth:0,padding:10,borderRadius:11,borderWidth:1,borderColor:blue.paperBorder,gap:9,justifyContent:'space-between'},
 water:{backgroundColor:'#dbe5ed'},sleep:{backgroundColor:'#ecdff5'},statIcon:{color:blue.ink,fontSize:12,fontWeight:'800',letterSpacing:1},statValue:{color:blue.ink,fontSize:21,fontWeight:'800'},
 primary:{...buttons.primary,minHeight:44,padding:8,justifyContent:'center',alignItems:'center'},button:{...buttons.tile,minHeight:44,padding:8,justifyContent:'center',alignItems:'center'},
 disabled:{opacity:.5},amount:{minHeight:44,justifyContent:'center',borderWidth:1,borderColor:blue.paperBorder,borderRadius:7,padding:8},amountActive:{backgroundColor:'#dbe5ed',borderColor:blue.violet,borderWidth:2,padding:7},amountText:{color:blue.ink,fontSize:13,fontWeight:'800'},
 preview:{padding:8,backgroundColor:'#ecdff5',borderColor:blue.paperBorder,borderRadius:7,borderWidth:1,gap:4},
 notice:{color:blue.gold,fontSize:14,fontWeight:'700'},error:{color:blue.ember,fontSize:13,lineHeight:19,fontWeight:'700'},record:{borderColor:blue.paperBorder,borderTopWidth:1,paddingTop:9,gap:6},
});

const paletteBase_buttons=buttons;
const paletteBase_styles=styles;
