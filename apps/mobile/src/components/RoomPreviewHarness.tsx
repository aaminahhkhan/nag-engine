import {useState} from 'react';
import {StyleSheet, Text, View} from 'react-native';
import type {RewardsState} from '@foundation/core';
import PhoneFrame from './PhoneFrame';
import XRoomScene from './XRoomScene';

/**
 * Isolated visual QA harness for a build with the hard-coded .invalid backend
 * AND EXPO_PUBLIC_LIFEQUEST_ROOM_PREVIEW=1. Not reachable in production builds.
 * Never writes auth, wallet, or production database data.
 */
const initialRoom: RewardsState = {
  coins:0,level:1,tasks:0,best_streak:0,gift_day:1,claimed_today:false,
  room_open:true,owned:[],claimed:[],equipped:null,outcome:'',
  star_jar_available:false,
};
export default function RoomPreviewHarness(){
  const [state,setState]=useState<RewardsState>(initialRoom);
  const [message,setMessage]=useState('');
  return <PhoneFrame>
    <View style={styles.root} testID="lifequest-room-offline-preview">
      <XRoomScene state={state} busy={false} error=""
        onHome={()=>setMessage('Offline QA: Home navigation is disabled.')}
        onShop={()=>setMessage('Offline QA: Shop does not use the backend.')}
        onChat={()=>setMessage('Offline QA: Chat is disabled without a test account.')}
        onPoke={()=>{}} onDismiss={()=>{}} onRefresh={()=>{}}
        onEquip={id=>setState(current=>({...current,equipped:id??null}))}
        sulkEndsAt={0} onExit={()=>{}} onQuiet={()=>{}}
        noteKey="offline-room-preview/2026-12-09"
        noteRecipient="Visitor" exitMemory={null} trust={null}/>
      {!!message&&<View style={styles.notice}><Text style={styles.noticeText}>{message}</Text></View>}
    </View>
  </PhoneFrame>;
}
const styles=StyleSheet.create({
  root:{flex:1,width:'100%',minHeight:0},
  notice:{position:'absolute',top:76,left:12,right:12,zIndex:99,
    backgroundColor:'#f5e0ba',padding:7,borderRadius:6},
  noticeText:{fontSize:12,color:'#2a2118',fontWeight:'700',textAlign:'center'},
});
