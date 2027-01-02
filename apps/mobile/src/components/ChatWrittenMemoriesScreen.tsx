import {useEffect,useState} from 'react';
import {BackHandler,Platform,StyleSheet,View} from 'react-native';
import type {AchievementNoteReview,ChatAchievementMemoryIntent} from '@foundation/core';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourHome as blue} from '../theme/blueHourHome';
import BlueHourHeader from './BlueHourHeader';
import AchievementNoteShelf from './AchievementNoteShelf';
import type {AchievementLeaveGuard} from './AchievementsScreen';

/** A focused entry into the very same shelf and device book used by ordinary
 * Achievements. A cold direct route has no remembered chat draft. */
export default function ChatWrittenMemoriesScreen({owner,initialIntent,onBack,onSaved,registerLeave,backLabel='Chat'}:{owner:string;backLabel?:'Chat'|'Help';initialIntent?:Exclude<ChatAchievementMemoryIntent,{kind:'clarify'}>;onBack:()=>void;onSaved:(mode:AchievementNoteReview['mode'])=>void;registerLeave:(guard:AchievementLeaveGuard|null)=>void}){
 const styles=usePaletteStyles(base),[busy,setBusy]=useState(false);
 useEffect(()=>{if(Platform.OS==='web')return;const sub=BackHandler.addEventListener('hardwareBackPress',()=>{if(!busy)onBack();return true;});return()=>sub.remove();},[busy,onBack]);
 return <View style={styles.root} testID="chat-written-memories-screen">
   <BlueHourHeader title="Private notes" back={{label:backLabel,onPress:onBack,disabled:busy}}/>
   <AchievementNoteShelf owner={owner} initialIntent={initialIntent} registerLeave={registerLeave} onBusyChange={setBusy} onBack={onBack} backLabel={backLabel==='Help'?'Back to help':'Back to chat'} onSaved={onSaved}/>
 </View>;
}
const base=StyleSheet.create({root:{flex:1,minHeight:0,backgroundColor:blue.night}});
