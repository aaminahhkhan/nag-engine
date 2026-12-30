import {useMemo,useState} from 'react';
import {Pressable,ScrollView,Text,View} from 'react-native';
import {inspectMedicationPhoneQueue,reviewMedicationSchedule,medicationAlertIdentifier,type MedicationStore} from '@foundation/core';
import PhoneFrame from './PhoneFrame';
import MedicationQueueReview from './MedicationQueueReview';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';

/** Explicit offline visual QA only; no native OS access or actual medicine. */
export default function MedicationQueuePreviewHarness(){
 const [owner,setOwner]=useState('A'),[mode,setMode]=useState<'valid'|'missing'|'fail'>('valid'),[reads,setReads]=useState(0),[controls,setControls]=useState(false);
 const a=useMemo<MedicationStore>(()=>({version:1,reminders:[
  {id:'fixture-private-a',name:'PRIVATE NAME',dose:'PRIVATE DOSE',unit:'sample',instructions:'PRIVATE INSTRUCTIONS',source:'fixture',times:['13:00'],startDate:'2026-12-23',endDate:'2026-12-24',active:true,createdAt:'2026-12-23T08:00:00Z',timeZone:'UTC'},
  {id:'fixture-private-b',name:'OTHER PRIVATE NAME',dose:'sample',unit:'sample',instructions:'',source:'fixture',times:['10:00'],startDate:'2026-12-23',endDate:'2026-12-23',active:true,createdAt:'2026-12-23T08:00:00Z',timeZone:'UTC'}],
  records:[{id:'snooze-record',reminderId:'fixture-private-b',scheduledDate:'2026-12-23',scheduledTime:'10:00',outcome:'snoozed',recordedAt:'2026-12-23T10:58:00Z',correctionOf:null}]}),[]);
 const b=useMemo<MedicationStore>(()=>({version:1,reminders:[],records:[]}),[]),source=owner==='A'?a:b;
 const request=(identifier:string,data:Record<string,unknown>,at:number)=>({identifier,content:{data,title:'PRIVATE TITLE',body:'PRIVATE BODY'},trigger:{type:'date',repeats:false,channelId:'medication-reminders',value:at}});
 const regular=reviewMedicationSchedule(a,'UTC',new Date('2026-12-23T11:00:00Z')).items.map(i=>request(i.id,{kind:'medication-reminder',owner:'A',reminderId:i.reminderId,scheduledDate:i.scheduledDate,scheduledTime:i.scheduledTime,lifeQuestAtMs:+i.triggerTime},+i.triggerTime));
 const slot={reminderId:'fixture-private-b',scheduledDate:'2026-12-23',scheduledTime:'10:00'},at=Date.parse('2026-12-23T11:08:00Z');
 const snooze=request(medicationAlertIdentifier(slot,true)!,{kind:'medication-snooze',owner:'A',...slot,lifeQuestAtMs:at},at);
 const unrelated=request('lq-med:foreign:2026-12-23:1500',{kind:'medication-reminder',owner:'other',reminderId:'foreign',scheduledDate:'2026-12-23',scheduledTime:'15:00',lifeQuestAtMs:Date.parse('2026-12-23T15:00:00Z')},Date.parse('2026-12-23T15:00:00Z'));
 const action=(label:string,fn:()=>void)=><Pressable accessibilityRole="button" onPress={fn} style={[buttons.tile,{minHeight:44,padding:8,justifyContent:'center'}]}><Text style={buttons.label}>{label}</Text></Pressable>;
 return <PhoneFrame><ScrollView contentContainerStyle={{padding:12,gap:8,backgroundColor:blue.night}}>
 <View style={{padding:10,gap:6,backgroundColor:blue.paper,borderRadius:8}}><Text style={{color:blue.ink,fontWeight:'800'}}>Fictional private Android queue · visual QA only</Text>
 <Text style={{color:blue.ink}}>Queue reads: {reads}</Text>{action(controls?'Hide fixture controls':'Fixture controls',()=>setControls(v=>!v))}
 {controls&&<>{action('Switch fixture owner',()=>setOwner(v=>v==='A'?'B':'A'))}{action('Use missing fixture request',()=>setMode('missing'))}{action('Fail fixture read',()=>setMode('fail'))}</>}</View>
 <View style={{padding:10,backgroundColor:blue.paper,borderRadius:10}}><MedicationQueueReview platform="android" zone="UTC" profileReady log={{owner,store:source,ready:true,saving:false,error:'',notificationStatus:'ok',verifyCurrent:async expected=>expected===source}}
 read={async(o,store,zone,guard)=>{setReads(v=>v+1);await new Promise(r=>setTimeout(r,20));if(!guard()||mode==='fail')return null;return inspectMedicationPhoneQueue(mode==='missing'?[snooze,regular[0],unrelated]:[snooze,...regular,unrelated],o,store,zone,new Date());}}/></View>
 </ScrollView></PhoneFrame>;
}
