import {StyleSheet,Text,View} from 'react-native';
import type {WardrobeItemId} from '@foundation/core';
import OutfittedX from './XOutfitLayer';
import {blueHourHome as blue} from '../theme/blueHourHome';

const standing=require('../../assets/room-props/x-attic-idle.png');
const seated=require('../../assets/room-props/x-attic-chair.png');

export default function WardrobeTryOn({outfit}:{outfit:WardrobeItemId}){
  return <View testID="wardrobe-physical-try-on" style={styles.stage}>
    <View style={styles.pose}><OutfittedX source={standing} outfit={outfit} style={styles.standing}/><Text style={styles.label}>Standing · walking</Text></View>
    <View style={styles.pose}><OutfittedX source={seated} outfit={outfit} pose="seated" style={styles.seated}/><Text style={styles.label}>Sitting · actions</Text></View>
  </View>;
}
const styles=StyleSheet.create({
  stage:{height:190,flexDirection:'row',alignItems:'flex-end',justifyContent:'space-evenly',backgroundColor:blue.tile,
    borderColor:blue.tileBorder,borderWidth:1,borderRadius:9,padding:8},
  pose:{height:'100%',flex:1,alignItems:'center',justifyContent:'flex-end',gap:4},
  standing:{width:80,height:112},seated:{width:80,height:112},
  label:{color:blue.cream,fontSize:11,fontWeight:'700'},
});
