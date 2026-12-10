import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { type RoomLivingState } from '@foundation/core';

/** Subtle world effects behind X and furniture. Touches pass through. */
export default function RoomAtmosphereOverlay({state,side,wateredToday=false}:{
  state:RoomLivingState;wateredToday?:boolean;side:'chair'|'cupboard';
}) {
  return <View style={styles.cover} pointerEvents="none" accessible={false}>
    <View style={[styles.dusk,{opacity:state.lampOn?0.035:0.12}]}/>
    {state.lampOn && <View style={[styles.lampGlow,
      side==='chair'?styles.chairGlow:styles.cupboardGlow]}/>}
    {side==='chair'&&!state.curtainsOpen &&
      <View style={styles.curtainDim}/>}
    {side==='chair'&&wateredToday&&<View testID="window-plant-wet-soil" style={styles.wetSoil}>
      <View style={styles.soilGlint}/>
    </View>}
  </View>;
}
const styles=StyleSheet.create({
  cover:{position:'absolute',top:0,right:0,bottom:0,left:0,zIndex:1},
  dusk:{...StyleSheet.absoluteFill,backgroundColor:'#09101f'},
  lampGlow:{position:'absolute',width:'44%',height:'49%',borderRadius:150,
    backgroundColor:'rgba(253,201,114,0.13)'},
  chairGlow:{left:'1%',top:'45%',width:'37%',height:'28%'},
  cupboardGlow:{left:'0%',top:'13%',width:'32%',height:'30%'},
  curtainDim:{position:'absolute',left:'7%',top:'15%',height:'29%',width:'30%',
    backgroundColor:'rgba(32,30,51,0.18)'},
  wetSoil:{position:'absolute',left:'15.2%',top:'37.1%',width:'3.1%',height:'0.45%',
    backgroundColor:'#292a20'},
  soilGlint:{position:'absolute',left:'36%',top:0,width:'31%',height:1,backgroundColor:'#808770'},
  dropAnchor:{position:'absolute',left:'15.2%',top:'37.1%',width:'3.1%',height:8,zIndex:2},
  drop:{position:'absolute',width:2,height:3,backgroundColor:'#9cbac0',shadowColor:'#283333',
    shadowOpacity:0.6,shadowRadius:0,shadowOffset:{width:1,height:1}},
});

const drops=[{left:'12%',delay:0},{left:'53%',delay:90},{left:'82%',delay:170}] as const;

/** A one-shot stream ends at the pot rim, never on a floating panel. */
export function PlantWatering({pour}:{pour:number}) {
  const progress=useRef(drops.map(()=>new Animated.Value(0))).current;
  useEffect(()=>{
    const animation=Animated.parallel(progress.map((value,i)=>{
      value.setValue(0);
      return Animated.timing(value,{toValue:1,duration:380,delay:drops[i].delay,useNativeDriver:true});
    }));
    animation.start();
    return ()=>animation.stop();
  },[pour,progress]);
  return <View testID="window-plant-water-drops" pointerEvents="none" accessible={false} style={styles.dropAnchor}>
    {drops.map(({left},i)=><Animated.View key={left} style={[styles.drop,{left,
      opacity:progress[i].interpolate({inputRange:[0,0.18,0.86,1],outputRange:[0,1,0.85,0]}),
      transform:[{translateY:progress[i].interpolate({inputRange:[0,1],outputRange:[-22,0]})}],
    }]}/>)}
  </View>;
}
