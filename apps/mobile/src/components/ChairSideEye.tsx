import { StyleSheet, View, type ViewStyle } from 'react-native';

// Four short pixel strokes over the 73 × 116 reading sprite. The face,
// head and shoulders stay still; only the direction of his eyes changes.
const ink = '#2c1b13';
const eyeWhite = '#f7dfbd';
function pixels(left: number, top: number, width: number, height: number, backgroundColor: string): ViewStyle {
  return {position:'absolute',left:`${left/73*100}%`,top:`${top/116*100}%`,
    width:`${width/73*100}%`,height:`${height/116*100}%`,backgroundColor};
}

export default function ChairSideEye() {
  return <View pointerEvents="none" aria-hidden style={styles.overlay} testID="x-chair-side-eye">
    <View style={pixels(39,25,1,4,'#e4bf96')}/>
    <View style={pixels(40,25,1,4,ink)}/>
    <View style={pixels(48,25,2,4,eyeWhite)}/>
    <View style={pixels(50,25,2,3,ink)}/>
    <View style={pixels(50,28,1,1,ink)}/>
  </View>;
}

const styles = StyleSheet.create({
  overlay:{position:'absolute',top:0,right:0,bottom:0,left:0},
});
