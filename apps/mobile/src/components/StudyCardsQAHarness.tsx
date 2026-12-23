import {useEffect,useState} from 'react';
import {AppState,Pressable,Text,View} from 'react-native';
import {profileDayKey} from '@foundation/core';
import {useProjectCards} from '../lib/useProjectCards';
import {blueHourButtons} from '../theme/blueHourButtons';
import PhoneFrame from './PhoneFrame';
import ProjectCardsScreen from './ProjectCardsScreen';

const owners=['offline-android-study-owner-a','offline-android-study-owner-b'] as const;
const zone='Asia/Karachi';
const currentDay=()=>profileDayKey(new Date(),zone)!;

/** Mounted only in explicit .invalid QA builds. Uses real account-scoped
 * storage and the real Project Cards UI, not seeded successes or fake results. */
function StudyOwner({owner,index,onSwitch,onBack}:{owner:string;index:number;onSwitch:()=>void;onBack:()=>void}){
 const projects=useProjectCards(owner,zone);
 const [day,setDay]=useState(currentDay);
 useEffect(()=>{
  const refresh=()=>setDay(currentDay());
  const timer=setInterval(refresh,1000);
  const listener=AppState.addEventListener('change',state=>{if(state==='active')refresh()});
  return()=>{clearInterval(timer);listener.remove()};
 },[]);
 return <View style={{flex:1,minHeight:0}}>
  <Pressable accessibilityRole="button" accessibilityLabel="Switch fictional study owner" disabled={projects.saving}
   onPress={onSwitch} style={{...blueHourButtons.tile,minHeight:44,justifyContent:'center',alignItems:'center'}}>
    <Text style={blueHourButtons.label}>Fictional study owner {index===0?'A':'B'} · switch</Text>
  </Pressable>
  <ProjectCardsScreen projects={projects} today={day} onHome={onBack} onAgenda={onBack}/>
 </View>;
}
export default function StudyCardsQAHarness({onBack}:{onBack:()=>void}){
 const [index,setIndex]=useState(0);
 return <PhoneFrame><StudyOwner key={owners[index]} index={index} owner={owners[index]} onSwitch={()=>setIndex(v=>1-v)} onBack={onBack}/></PhoneFrame>;
}
