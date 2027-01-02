import {useState} from 'react';
import {Pressable,ScrollView,Text,View} from 'react-native';
import {inspectAndroidPhoneQueue,profileDayKey,prayerReminderIdentifier,type DeviceAlertPreferences} from '@foundation/core';
import PhoneFrame from './PhoneFrame';
import PhoneQueueReview from './PhoneQueueReview';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';

/** Only the gated offline .invalid test fixture can use this fictional
 * Android-shaped queue. It is not an Android permission or delivery test. */
export default function PhoneQueuePreviewHarness(){
 const [owner,setOwner]=useState('A'),[reads,setReads]=useState(0),[mode,setMode]=useState<'valid'|'mixed'|'empty'|'fail'>('valid'),[controlsOpen,setControlsOpen]=useState(false);
 const [selected,setSelected]=useState<DeviceAlertPreferences>({task:true,study:true,care:true,prayer:true});
 const androidShape=(now:Date)=>{
  const base=Math.floor(now.getTime()/60000)*60000,day=profileDayKey(new Date(base+3600000),'UTC');
  const request=(identifier:string,data:Record<string,unknown>,at:number)=>({identifier,content:{data,title:'PRIVATE TITLE',body:'PRIVATE BODY'},trigger:{type:'date',repeats:false,channelId:'task-reminders',value:at}});
  const task=(o:string,id:string,at:number,beat:1|2,startsAt:number)=>request('task_occurrence:'+id+'_beat'+beat,{kind:'task-reminder',owner:o,taskId:'private-task',occurrenceId:id,day:profileDayKey(new Date(startsAt),'UTC'),zone:'UTC',startsAt,atMs:at,beat,lifeQuestAtMs:at},at);
  const study=base+90*60000,care=base+120*60000,careDay=profileDayKey(new Date(care),'UTC'),clock=new Date(care).toISOString().slice(11,16);
  const prayerAt=base+135*60000,prayerTarget={owner:'A',occurrenceId:'prayer-private',day:profileDayKey(new Date(prayerAt),'UTC')!,zone:'UTC',prayer:'asr' as const,atMs:prayerAt};
  const careId='lq-protected:'+JSON.stringify(['A','care-1',careDay,clock,'UTC',care]);
  return [task('A','a1',base+3600000,1,base+3600000),task('A','a1',base+75*60000,2,base+3600000),
    request('lq-study:'+JSON.stringify(['A','exam','session',study]),{kind:'study-reminder'},study),
    request(careId,{kind:'protected-reminder',owner:'A',windowId:'care-1',day:careDay,clock,zone:'UTC',atMs:care},care),
    request(prayerReminderIdentifier(prayerTarget),{kind:'prayer-reminder',...prayerTarget},prayerAt),
    task('B','foreign-secret',base+150*60000,1,base+150*60000),
    request('lq-med:private-dose',{kind:'medication-reminder',title:'MEDICATION SECRET'},base+3600000),
    request('task_occurrence:unverified_beat1',{kind:'task-reminder',owner:'A',taskId:'private-bad',occurrenceId:'unverified',day,zone:'UTC',startsAt:base+3600000,atMs:base+3600000,beat:1,lifeQuestAtMs:base+3600000},base+3660000)];
 };
 const control=(label:string,onPress:()=>void)=><Pressable accessibilityRole="button" onPress={onPress} style={[buttons.tile,{padding:8,minHeight:44,justifyContent:'center'}]}><Text style={buttons.label}>{label}</Text></Pressable>;
 return <PhoneFrame><ScrollView contentContainerStyle={{padding:12,gap:8,backgroundColor:blue.night}}>
  <View style={{padding:10,gap:6,backgroundColor:blue.paper,borderRadius:8}}>
   <Text style={{color:blue.ink,fontWeight:'800'}}>Fictional Android-shaped queue · visual QA only</Text>
   <Text testID="queue-fixture-reads" style={{color:blue.ink}}>Queue reads: {reads}</Text>
   {control(controlsOpen?'Hide fixture controls':'Fixture controls',()=>setControlsOpen(x=>!x))}
   {controlsOpen&&<>{control('Switch fixture owner',()=>setOwner(x=>x==='A'?'B':'A'))}
   {control(selected.prayer?'Pause fixture prayer category':'Resume fixture prayer category',()=>setSelected(x=>({...x,prayer:!x.prayer})))}
   {control(selected.task?'Pause fixture task category':'Resume fixture task category',()=>setSelected(x=>({...x,task:!x.task})))}
   {control('Include unverified fixture request',()=>setMode('mixed'))}{control('Use empty fixture queue',()=>setMode('empty'))}{control('Fail fixture read',()=>setMode('fail'))}</>}
  </View>
  <View style={{padding:10,backgroundColor:blue.paper,borderRadius:10}}>
   <PhoneQueueReview platform="android" owner={owner} zone="UTC" savedGlobal selected={selected} busy={false}
    read={async(o,guard)=>{setReads(x=>x+1);await new Promise(r=>setTimeout(r,20));if(!guard()||mode==='fail')return null;const now=new Date();return inspectAndroidPhoneQueue(mode==='empty'?[]:mode==='valid'?androidShape(now).slice(0,-1):androidShape(now),o,now);}}/>
  </View>
 </ScrollView></PhoneFrame>;
}
