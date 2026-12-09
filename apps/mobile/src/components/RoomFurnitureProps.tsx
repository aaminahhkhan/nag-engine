import { Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import type { RoomLiving } from '../lib/useRoomLiving';
import type { RoomLivingAction } from '@foundation/core';

type Spot={position:ViewStyle; action:RoomLivingAction; label:(living:RoomLiving)=>string; selected?:(living:RoomLiving)=>boolean};
const chair:Spot[]=[
  {action:'lamp',position:{left:'76%',top:'13%',width:'14%',height:'10%'},
    label:l=>l.state.lampOn?'Dim the hanging lantern':'Light the hanging lantern',selected:l=>l.state.lampOn},
  {action:'curtains',position:{left:'28%',top:'13%',width:'13%',height:'8%'},
    label:l=>l.state.curtainsOpen?'Draw the curtains':'Open the curtains',selected:l=>l.state.curtainsOpen},
  {action:'water-plant',position:{left:'11%',top:'32%',width:'13%',height:'9%'},
    label:l=>l.state.wateredOn===l.localDay?'Check the watered plant':'Water the plant on the windowsill'},
  {action:'read-book',position:{left:'45%',top:'19%',width:'13%',height:'10%'},
    label:()=> 'Pick a book from the bookcase'},
];
const far:Spot[]=[
  {...chair[0],position:{left:0,top:'13%',width:'11%',height:'10%'}},
  {action:'make-bed',position:{left:'68%',top:'51%',width:'24%',height:'9%'},
    label:l=>l.state.bedMade?'Loosen the blanket fold':'Straighten the blanket fold',
    selected:l=>l.state.bedMade},
];

export default function RoomFurnitureProps({side,living,onAction}:{
  side:'chair'|'cupboard';living:RoomLiving;onAction:(action:RoomLivingAction)=>void;
}){
  return <>{(side==='chair'?chair:far).map(spot=>{
    const selected=spot.selected?.(living);
    return <Pressable key={spot.action} accessibilityRole="button" accessibilityLabel={spot.label(living)}
      accessibilityState={selected===undefined?undefined:{selected}}
      testID={'room-furniture-'+spot.action} onPress={()=>onAction(spot.action)}
      style={({pressed})=>[styles.hit,spot.position,pressed&&styles.pressed]}>
      <View pointerEvents="none" style={[styles.rune,selected&&styles.active]}>
        <Text style={styles.dot} accessible={false}>·</Text>
      </View>
    </Pressable>;
  })}</>;
}
const styles=StyleSheet.create({
  hit:{position:'absolute',zIndex:4,minWidth:44,minHeight:44,borderRadius:7,
    justifyContent:'flex-end',alignItems:'flex-end',padding:2},
  pressed:{backgroundColor:'#f1d08f45'},
  rune:{width:13,height:13,borderRadius:3,borderWidth:1,borderColor:'#b19654',
    backgroundColor:'#3c3522ed',alignItems:'center',justifyContent:'center'},
  active:{backgroundColor:'#6d4a20ed'},
  dot:{color:'#f3d78d',fontSize:17,lineHeight:13,fontWeight:'900'},
});
