import { StyleSheet, View } from 'react-native';
import { type RoomLivingState } from '@foundation/core';

/** Subtle world effects behind X and furniture. Touches pass through. */
export default function RoomAtmosphereOverlay({state,side,localDay}:{
  state:RoomLivingState;localDay:string;side:'chair'|'cupboard';
}) {
  return <View style={styles.cover} pointerEvents="none" accessible={false}>
    <View style={[styles.dusk,{opacity:state.lampOn?0.035:0.12}]}/>
    {state.lampOn && <View style={[styles.lampGlow,
      side==='chair'?styles.chairGlow:styles.cupboardGlow]}/>}
    {side==='chair'&&!state.curtainsOpen &&
      <View style={styles.curtainDim}/>}
    {side==='chair'&&state.wateredOn===localDay &&
      <View style={styles.plantGlow}/>}
  </View>;
}
const styles=StyleSheet.create({
  cover:{position:'absolute',top:0,right:0,bottom:0,left:0,zIndex:1},
  dusk:{position:'absolute',left:0,top:0,right:0,bottom:0,backgroundColor:'#09101f'},
  lampGlow:{position:'absolute',width:'44%',height:'49%',borderRadius:150,
    backgroundColor:'rgba(253,201,114,0.13)'},
  chairGlow:{left:'6%',top:'28%'},
  cupboardGlow:{left:'24%',top:'38%'},
  curtainDim:{position:'absolute',left:'9%',top:'18%',height:'22%',width:'26%',borderRadius:6,
    backgroundColor:'rgba(43,26,32,0.48)'},
  plantGlow:{position:'absolute',left:'78%',top:'18%',width:'9%',height:'10%',
    borderRadius:40,backgroundColor:'rgba(138,208,151,0.1)'},
});
