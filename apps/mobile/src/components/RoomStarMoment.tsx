import { roomPoseLayout } from './roomPoseLayout';
import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

const paperStar = require('../../assets/room-moments/paper-star.png');
const chairSprite = require('../../assets/room-props/x-attic-chair.png');

export default function RoomStarMoment({onEnd}:{onEnd:()=>void}) {
  const [phase, setPhase] = useState<'folding'|'offering'|'holding'>('folding');
  const line = phase === 'folding' ? 'Wait. One corner keeps sticking out.'
    : phase === 'offering' ? 'Okay. Not perfectly even, but it stands up.'
      : 'Oh. I thought you’d spot the crooked one first.';
  return <View pointerEvents="box-none" style={styles.layer} testID="paper-star-moment">
    <Image source={chairSprite} resizeMode="stretch" style={styles.figure} accessible
      accessibilityLabel="X is sitting in his chair" />
    {phase === 'folding' ? <Text accessible accessibilityLabel="Folded paper" style={styles.paper}>◇</Text>
      : phase === 'offering' ? <Image source={paperStar} style={styles.offeredStar} accessible
        accessibilityLabel="Folded paper star" resizeMode="contain" />
      : <View style={styles.closeUp}>
        <Image source={paperStar} style={styles.heldStar} resizeMode="contain" accessible accessibilityLabel="Folded paper star in close-up" />
        <Text style={styles.caption}>X’s paper star</Text>
      </View>}
    <Text style={styles.speech} accessibilityLiveRegion="polite">{line}</Text>
    <View style={styles.actions}>
      {phase !== 'holding' && <Pressable accessibilityRole="button" style={styles.button}
        onPress={()=>setPhase(phase === 'folding' ? 'offering' : 'holding')}>
        <Text style={styles.label}>{phase === 'folding' ? 'Watch him finish' : 'Hold the star'}</Text>
      </Pressable>}
      <Pressable accessibilityRole="button" style={styles.button} onPress={onEnd}>
        <Text style={styles.label}>{phase === 'holding' ? 'Set it down' : 'Back to room'}</Text>
      </Pressable>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  layer:{position:'absolute',top:0,bottom:0,left:0,right:0,zIndex:4},
  figure:{position:'absolute',...roomPoseLayout.chair},
  paper:{position:'absolute',left:'77%',top:'54%',fontSize:26,color:'#f7d69c',textShadowColor:'#3d2a20',textShadowRadius:3},
  offeredStar:{position:'absolute',left:'78%',top:'53.7%',width:'6%',height:'3%'},
  closeUp:{position:'absolute',bottom:'18%',alignSelf:'center',minWidth:144,padding:12,alignItems:'center',
    backgroundColor:'#2f2527',borderColor:'#bc9165',borderWidth:2,borderRadius:8,gap:4},
  heldStar:{width:65,height:65},
  caption:{color:'#f0e0ba',fontSize:13,fontWeight:'700'},
  speech:{position:'absolute',top:'34%',right:'12%',maxWidth:'66%',backgroundColor:'#ecd8b3',color:'#322720',
    padding:8,borderRadius:8,borderColor:'#6c513d',borderWidth:2,fontSize:14},
  actions:{position:'absolute',bottom:'10%',alignSelf:'center',flexDirection:'row',flexWrap:'wrap',justifyContent:'center',gap:8},
  button:{minHeight:44,justifyContent:'center',paddingHorizontal:10,borderRadius:8,
    backgroundColor:'#28211de8',borderColor:'#927b5a',borderWidth:1},
  label:{color:'#f0e0ba',fontSize:14,fontWeight:'700'},
});
