import { blueHourButtons as buttonArt } from '../theme/blueHourButtons';
import { roomPoseLayout } from './roomPoseLayout';
import { useEffect, useRef } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import {windowMomentLine,type WardrobeItemId} from '@foundation/core';
import OutfittedX from './XOutfitLayer';

const figure = require('../../assets/room-props/x-attic-idle.png');

export default function RoomWindowMoment({trust,onEnd,outfit}:{trust:number;onEnd:()=>void;outfit?:WardrobeItemId|null}) {
  const end=useRef(onEnd);
  end.current=onEnd;
  useEffect(()=>{
    const timer=setTimeout(()=>end.current(),8000);
    return ()=>clearTimeout(timer);
  },[]);
  return <View pointerEvents="box-none" style={styles.layer} testID="window-moment">
    <View style={styles.figure} accessible accessibilityRole="image" accessibilityLabel="X turns toward the rainy window">
      <OutfittedX source={figure} outfit={outfit} resizeMode="stretch" style={styles.sprite}/>
    </View>
    <Text style={styles.speech} accessibilityLiveRegion="polite">{windowMomentLine(trust)}</Text>
    <Pressable accessibilityRole="button" onPress={()=>end.current()} style={styles.stay}>
      <Text style={styles.label}>Back to room</Text>
    </Pressable>
  </View>;
}
const styles=StyleSheet.create({
  layer:{position:'absolute',top:0,bottom:0,left:0,right:0,zIndex:4},
  figure:{position:'absolute',...roomPoseLayout.window},
  sprite:{width:'100%',height:'100%',transform:[{scaleX:-1}]},
  speech:{position:'absolute',top:'36%',left:'13%',maxWidth:'65%',padding:8,borderRadius:8,
    color:'#322720',backgroundColor:'#ecd8b3',borderColor:'#6c513d',borderWidth:2,fontSize:14},
  stay:{ ...buttonArt.tile, position:'absolute',bottom:'10%',alignSelf:'center',minHeight:44,justifyContent:'center',
    paddingHorizontal:10,
  },
  label:{ ...buttonArt.label, fontSize:14 },
});

