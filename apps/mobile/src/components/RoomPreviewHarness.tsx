import {useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import {ROOM_SULK_MS, recordRoomExit, type RoomExitMemory, type RewardsState} from '@foundation/core';
import PhoneFrame from './PhoneFrame';
import XRoomScene from './XRoomScene';

/**
 * Isolated visual QA harness for a build with the hard-coded .invalid backend
 * AND EXPO_PUBLIC_LIFEQUEST_ROOM_PREVIEW=1. Not reachable in production builds.
 * Never writes auth, wallet, or production database data.
 */
const initialRoom: RewardsState = {
  coins:0,level:1,tasks:0,best_streak:0,gift_day:1,claimed_today:false,
  room_open:true,owned:['star_jar'],claimed:[],equipped:null,outfit_owned:['starter_coat'],equipped_outfit:'starter_coat',outcome:'',
  star_jar_available:true,
};
export default function RoomPreviewHarness({photoReview,onQAHome}:{photoReview?:'earned'|'locked'|'other';onQAHome?:()=>void}={}){
  const [state,setState]=useState<RewardsState>(()=>photoReview==='earned'?{...initialRoom,level:20}:initialRoom);
  const [message,setMessage]=useState('');
  const [inRoom,setInRoom]=useState(true);
  const [sulkEndsAt,setSulkEndsAt]=useState(0);
  const [exitMemory,setExitMemory]=useState<RoomExitMemory|null>(null);
  const exitRoom=()=>{
    const now=Date.now();
    setExitMemory(before=>recordRoomExit(before,now));
    setSulkEndsAt(now+ROOM_SULK_MS);
    setMessage('');
    setInRoom(false);
  };
  return <PhoneFrame>
    <View style={styles.root} testID="lifequest-room-offline-preview">
      {inRoom ? <XRoomScene state={state} busy={false} error=""
        onHome={onQAHome??(()=>setMessage('Offline QA: Home navigation is disabled.'))}
        onShop={()=>setMessage('Offline QA: Shop does not use the backend.')}
        onChat={()=>setMessage('Offline QA: Chat is disabled without a test account.')}
        onPoke={()=>{}} onDismiss={()=>{}} onRefresh={()=>{}}
        onEquip={id=>setState(current=>({...current,equipped:id??null}))}
        sulkEndsAt={sulkEndsAt} onExit={exitRoom} onQuiet={()=>setSulkEndsAt(Date.now()+ROOM_SULK_MS)}
        noteKey={photoReview==='other'?'offline-room-photo-other/2026-12-09':photoReview?'offline-room-photo-review/2026-12-09':'offline-room-preview/2026-12-09'}
        noteRecipient="Visitor" exitMemory={exitMemory} trust={photoReview==='earned'?75:photoReview?0:null}/>
        : <View style={styles.fixtureHome}>
          <Text style={styles.noticeText}>Back outside X’s room.</Text>
          <Pressable accessibilityRole="button" onPress={()=>setInRoom(true)} style={styles.noticeButton}>
            <Text style={styles.noticeText}>Re-enter X’s room</Text>
          </Pressable>
        </View>}
      {!!message&&<View style={styles.notice}><Text style={styles.noticeText}>{message}</Text></View>}
    </View>
  </PhoneFrame>;
}
const styles=StyleSheet.create({
  root:{flex:1,width:'100%',minHeight:0},
  notice:{position:'absolute',top:76,left:12,right:12,zIndex:99,
    backgroundColor:'#f5e0ba',padding:7,borderRadius:6},
  fixtureHome:{flex:1,justifyContent:'center',alignItems:'center',gap:14,backgroundColor:'#f5e0ba'},
  noticeButton:{padding:10,borderRadius:6,backgroundColor:'#dfbf90'},
  noticeText:{fontSize:12,color:'#2a2118',fontWeight:'700',textAlign:'center'},
});

