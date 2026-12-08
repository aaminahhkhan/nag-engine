import { useEffect, useRef, useState } from 'react';
import { Animated, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { roomPoseLayout } from './roomPoseLayout';

const sleepingX = require('../../assets/room-moments/rug-nap.png');

export default function RoomNapMoment({reduceMotion,onEnd}:{reduceMotion:boolean;onEnd:()=>void}) {
  const [stayed, setStayed] = useState(false);
  const breath = useRef(new Animated.Value(.3)).current;
  useEffect(()=>{
    if(reduceMotion) return;
    const quiet=Animated.loop(Animated.sequence([
      Animated.timing(breath,{toValue:.9,duration:1700,useNativeDriver:true,isInteraction:false}),
      Animated.timing(breath,{toValue:.3,duration:1800,useNativeDriver:true,isInteraction:false}),
    ]));
    quiet.start();
    return ()=>quiet.stop();
  },[breath,reduceMotion]);

  return <View pointerEvents="box-none" style={styles.layer} testID="rug-nap-moment">
    <Image source={sleepingX} style={styles.figure} resizeMode="stretch" accessible
      accessibilityLabel="X is asleep on the mat, tucked under an olive blanket"/>
    {!reduceMotion && <Animated.Text accessible={false} aria-hidden style={[styles.breath,{opacity:breath}]}>z</Animated.Text>}
    <Text style={styles.caption} accessibilityLiveRegion="polite">{stayed
      ? 'The rain keeps tapping at the window.'
      : 'X has fallen asleep on the mat. One hand is still outside the blanket.'}</Text>
    <View style={styles.actions}>
      {!stayed && <Pressable accessibilityRole="button" style={styles.button} onPress={()=>setStayed(true)}>
        <Text style={styles.label}>Stay a moment</Text>
      </Pressable>}
      <Pressable accessibilityRole="button" style={styles.button} onPress={onEnd}>
        <Text style={styles.label}>Let him sleep</Text>
      </Pressable>
    </View>
  </View>;
}

const styles=StyleSheet.create({
  layer:{position:'absolute',top:0,right:0,bottom:0,left:0,zIndex:4},
  figure:{position:'absolute',...roomPoseLayout.nap},
  breath:{position:'absolute',left:'34%',bottom:'28%',color:'#f5e2b5',fontSize:13,fontWeight:'800',
    textShadowColor:'#402e25',textShadowRadius:3},
  caption:{position:'absolute',bottom:'32%',left:'17%',right:'17%',color:'#f1e1bf',backgroundColor:'#30231ee8',
    borderColor:'#8b6b4a',borderWidth:1,borderRadius:8,padding:9,fontSize:14,lineHeight:20,textAlign:'center'},
  actions:{position:'absolute',bottom:'7%',left:12,right:12,flexDirection:'row',flexWrap:'wrap',gap:8,justifyContent:'center'},
  button:{minHeight:44,justifyContent:'center',backgroundColor:'#2c251f',borderColor:'#a68762',borderWidth:1,
    borderRadius:8,paddingHorizontal:11},
  label:{color:'#f5e8c7',fontSize:14,fontWeight:'700'},
});
