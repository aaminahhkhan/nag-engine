import { StyleSheet, View } from 'react-native';
import { type RoomLivingState } from '@foundation/core';

/** Subtle world effects behind X and furniture. Touches pass through. */
export default function RoomAtmosphereOverlay({state,side}:{
  state:RoomLivingState;side:'chair'|'cupboard';
}) {
  return <View style={styles.cover} pointerEvents="none" accessible={false}>
    <View style={[styles.dusk,{opacity:state.lampOn?0.035:0.12}]}/>
    {state.lampOn && <View style={[styles.lampGlow,
      side==='chair'?styles.chairGlow:styles.cupboardGlow]}/>}
    {side==='cupboard'&&!state.curtainsOpen &&
      <View style={styles.curtainDim}/>}
    {side==='chair'&&state.wateredOn &&
      <View style={styles.plantGlow}/>}
  </View>;
}
const styles=StyleSheet.create({
  cover:{position:'absolute',top:0,right:0,bottom:0,left:0,zIndex:1},
  dusk:{...StyleSheet.absoluteFillObject,backgroundColor:'#09101f'},
  lampGlow:{position:'absolute',width:'44%',height:'49%',borderRadius:150,
    backgroundColor:'rgba(253,201,114,0.13)'},
  chairGlow:{left:'6%',top:'28%'},
  cupboardGlow:{left:'24%',top:'38%'},
  curtainDim:{position:'absolute',left:'6%',top:'17%',height:'37%',width:'34%',
    backgroundColor:'rgba(32,30,51,0.18)'},
  plantGlow:{position:'absolute',left:'78%',top:'18%',width:'9%',height:'10%',
    borderRadius:40,backgroundColor:'rgba(138,208,151,0.1)'},
});
