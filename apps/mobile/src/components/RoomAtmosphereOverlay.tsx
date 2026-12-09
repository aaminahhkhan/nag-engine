import { Image, StyleSheet, View } from 'react-native';
import type { RoomLivingState } from '@foundation/core';

const curtains=require('../../assets/room-props/attic-drawn-curtains.png');
const glow=require('../../assets/room-props/attic-lantern-glow.png');
/** Anchored effects: fabric goes behind the sill, light comes from the actual lamp. */
export default function RoomAtmosphereOverlay({state,side,localDay}:{
  state:RoomLivingState;localDay:string;side:'chair'|'cupboard';
}) {
  const near=side==='chair';
  return <View style={styles.cover} pointerEvents="none" accessible={false}>
    {near&&!state.curtainsOpen && <Image testID="drawn-curtains-art" source={curtains} accessible={false} style={styles.curtains} resizeMode="stretch"/>}
    {state.lampOn ? <Image testID="lit-lantern-glow" source={glow} accessible={false}
      style={[styles.glow,near?styles.nearLight:styles.farLight]} resizeMode="stretch"/>:
      <View testID="dim-lantern-shade" style={[styles.shade, near?styles.nearShade:styles.farShade]}/>}
    {near&&state.wateredOn===localDay && <View testID="wet-sill-plant" style={styles.wetLeaves}>
      <View style={styles.drop}/><View style={[styles.drop,{left:5,top:5,opacity:.68}]}/>
    </View>}
    {!near&&state.bedMade&&<View style={styles.blanketSeam} testID="tidy-blanket-seam"/>}
  </View>;
}
const styles=StyleSheet.create({
  cover:{...StyleSheet.absoluteFill,zIndex:1},
  curtains:{position:'absolute',left:'11.3%',top:'15.1%',width:'23.33%',height:'24.43%'},
  glow:{position:'absolute',width:'60%',height:'43%'},
  nearLight:{left:'52.5%',top:'4.6%'},
  farLight:{left:'-29.1%',top:'4.8%'},
  shade:{position:'absolute',backgroundColor:'#20160c8a',width:'6.6%',height:'6.9%',borderRadius:9},
  nearShade:{left:'79.2%',top:'15.4%'},
  farShade:{left:'-2%',top:'15.8%'},
  wetLeaves:{position:'absolute',left:'17%',top:'34.2%'},
  drop:{position:'absolute',width:3,height:4,backgroundColor:'#c7d9be',borderRadius:2},
  blanketSeam:{position:'absolute',left:'74%',top:'57%',width:'15%',height:2,
    backgroundColor:'#d6b284aa',transform:[{rotate:'6deg'}]},
});
