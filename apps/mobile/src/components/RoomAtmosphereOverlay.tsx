import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, StyleSheet, View } from 'react-native';
import { type RoomLivingState } from '@foundation/core';

export const roomDuskColor='#09101f';
export function roomDuskOpacity(state:RoomLivingState, daylight:number){
  const nightShade = state.lampOn ? 0.035 : state.candleOn ? 0.13 : 0.23;
  const dayShade = state.lampOn ? 0.012 : state.candleOn ? 0.020 : 0.025;
  return Math.round((nightShade + (dayShade - nightShade) * daylight) * 1000) / 1000;
}

export function RoomDusk({state,daylight}:{state:RoomLivingState;daylight:number}){
  return <View testID="room-world-dusk" pointerEvents="none" accessible={false}
    style={[styles.dusk,{opacity:roomDuskOpacity(state,daylight)}]}/>;
}

// Paint and occlusion masks use the chair half of the 1464 × 1040 panorama.
const curtainPanels = [
  {side:'left',x:68,width:123,source:require('../../assets/room-props/window-curtain-left.png')},
  {side:'right',x:181,width:135,source:require('../../assets/room-props/window-curtain-right.png')},
] as const;

function RoomCurtains({open,roomWidth,reduceMotion,shade}:{
  open:boolean;roomWidth:number;reduceMotion:boolean;shade:number;
}) {
  const [coverage]=useState(()=>new Animated.Value(open?0:1));
  useEffect(()=>{
    const target=open?0:1;
    if(reduceMotion){
      coverage.setValue(target);
      return;
    }
    const animation=Animated.timing(coverage,{
      toValue:target,
      duration:360,
      easing:Easing.inOut(Easing.cubic),
      useNativeDriver:false,
      isInteraction:false,
    });
    animation.start();
    return ()=>animation.stop();
  },[coverage,open,reduceMotion]);

  return <View pointerEvents="none" accessible={false} testID="room-window-curtains"
    style={styles.curtains}>
    {curtainPanels.map(({side,x,width,source})=>{
      const panelWidth=width/780*roomWidth;
      const artPosition=[styles.curtainArt,{width:panelWidth,[side]:0}];
      return <View key={side} style={[styles.curtainSlot,{left:x/780*roomWidth,width:panelWidth}]}>
        <Animated.View testID={'room-curtain-'+side} style={[styles.curtainClip,{[side]:0,
          width:coverage.interpolate({inputRange:[0,1],outputRange:[0,panelWidth]})}]}>
          <Image source={source} accessible={false} resizeMode="stretch" style={artPosition}/>
          <Image source={source} accessible={false} resizeMode="stretch"
            style={[artPosition,{opacity:shade,tintColor:roomDuskColor}]}/>
        </Animated.View>
      </View>;
    })}
  </View>;
}

/** Only the glass carries moving rain. Paint the fabric above these marks. */
function WindowRain() {
  const [phase]=useState(()=>new Animated.Value(0));
  useEffect(()=>{
    const rain=Animated.loop(Animated.sequence([
      Animated.timing(phase,{toValue:1,duration:2100,useNativeDriver:true,isInteraction:false}),
      Animated.timing(phase,{toValue:0,duration:2300,useNativeDriver:true,isInteraction:false}),
    ]));
    rain.start();
    return ()=>rain.stop();
  },[phase]);

  return <Animated.View testID="room-window-ambient-rain" pointerEvents="none" accessible={false}
    style={[styles.rain,{
      opacity:phase.interpolate({inputRange:[0,1],outputRange:[0,.18]}),
      transform:[{translateY:phase.interpolate({inputRange:[0,1],outputRange:[0,5]})}],
    }]}>
    <View style={[styles.rainMark,{left:'17.4%',top:'17.8%',height:'2.3%'}]}/>
    <View style={[styles.rainMark,{left:'26%',top:'19.6%',height:'2.1%'}]}/>
    <View style={[styles.rainMark,{left:'27.1%',top:'32.4%',height:'1.8%'}]}/>
  </Animated.View>;
}

/** Subtle world effects behind X and furniture. Touches pass through. */
export default function RoomAtmosphereOverlay({state,side,daylight,wateredToday=false,includeDusk=true,roomWidth,reduceMotion,animateRain=false}:{
  state:RoomLivingState;daylight:number;wateredToday?:boolean;includeDusk?:boolean;side:'chair'|'cupboard';
  roomWidth:number;reduceMotion:boolean;animateRain?:boolean;
}) {
  return <View style={styles.cover} pointerEvents="none" accessible={false}>
    {includeDusk&&<RoomDusk state={state} daylight={daylight}/>}
    {side==='chair'&&<>
      <View testID="room-window-daylight" style={[styles.windowLight,
        {opacity:daylight * (state.curtainsOpen ? 0.18 : 0.045)}]}/>
      {state.lampOn
        ? <View testID="room-wall-lamp-lit" style={styles.wallGlow}/>
        : <View testID="room-wall-lamp-unlit" style={styles.darkLantern}/>}
      {state.candleOn
        ? <View testID="room-candle-lit" style={styles.candleGlow}/>
        : <View testID="room-candle-unlit" style={styles.darkCandle}/>}
    </>}
    {side==='chair'&&animateRain&&!reduceMotion&&<WindowRain/>}
    {side==='chair'&&roomWidth>0&&<RoomCurtains open={state.curtainsOpen}
      roomWidth={roomWidth} reduceMotion={reduceMotion} shade={roomDuskOpacity(state,daylight)}/>}
    {side==='chair'&&wateredToday&&<View testID="window-plant-wet-soil" style={styles.wetSoil}>
      <View style={styles.soilGlint}/>
    </View>}
  </View>;
}
const styles=StyleSheet.create({
  cover:{position:'absolute',top:0,right:0,bottom:0,left:0,zIndex:1},
  dusk:{...StyleSheet.absoluteFill,backgroundColor:roomDuskColor},
  wallGlow:{position:'absolute',left:'73%',top:'11%',width:'20%',height:'16%',
    borderRadius:70,backgroundColor:'rgba(255,192,91,0.095)'},
  candleGlow:{position:'absolute',left:'1%',top:'43.8%',width:'16%',height:'13%',
    borderRadius:50,backgroundColor:'rgba(255,174,85,0.075)'},
  darkLantern:{position:'absolute',left:'79.75%',top:'16.55%',width:'6.4%',height:'4.6%',
    borderRadius:3,backgroundColor:'rgba(29,30,38,0.88)'},
  darkCandle:{position:'absolute',left:'6.6%',top:'46.15%',width:'2.6%',height:'3.35%',
    borderTopLeftRadius:5,borderBottomRightRadius:4,backgroundColor:'rgba(113,70,38,0.93)'},
  windowLight:{position:'absolute',left:'10%',top:'16%',width:'24%',height:'25%',
    borderTopLeftRadius:12,borderTopRightRadius:12,backgroundColor:'#f4d8a5'},
  rain:{...StyleSheet.absoluteFill},
  rainMark:{position:'absolute',width:2,backgroundColor:'#b5d7e9'},
  curtains:{position:'absolute',left:0,right:0,top:'10.9615%',height:'30.1923%'},
  curtainSlot:{position:'absolute',top:0,bottom:0},
  curtainClip:{position:'absolute',top:0,bottom:0,overflow:'hidden'},
  curtainArt:{position:'absolute',top:0,height:'100%'},
  wetSoil:{position:'absolute',left:'16.65%',top:'36.75%',width:'3.1%',height:'0.45%',
    backgroundColor:'#292a20'},
  soilGlint:{position:'absolute',left:'36%',top:0,width:'31%',height:1,backgroundColor:'#808770'},
  dropAnchor:{position:'absolute',left:'16.65%',top:'36.75%',width:'3.1%',height:8,zIndex:2},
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
