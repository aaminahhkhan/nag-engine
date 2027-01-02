import { Animated, Image, View, type ImageSourcePropType } from 'react-native';
import type {WardrobeItemId} from '@foundation/core';
import {XOutfitLayer} from './XOutfitLayer';
const standing=require('../../assets/room-props/x-attic-idle.png');

/** Paint X once, using cropped legs that take alternating short steps. */
export default function WalkingRoomSprite({width,height,stride,facing=1,sprite=standing,outfit}:{
  width:number;height:number;stride:Animated.Value;facing?:1|-1;sprite?:ImageSourcePropType;outfit?:WardrobeItemId|null;
}) {
  if(width<=0||height<=0)return null;
  const cut=width*48/80, legTop=height*80/112;
  return <View style={{width,height,transform:[{scaleX:facing}]}}>
    <View style={{height:legTop,overflow:'hidden'}}>
      <Image source={sprite} accessible={false} resizeMode="stretch" style={{width,height}}/>
    </View>
    {([0,1] as const).map(i=><Animated.View key={i}
      style={{position:'absolute',left:i===0?0:cut,top:legTop,width:i===0?cut:width-cut,height:height-legTop,
        overflow:'hidden',transform:[
          {translateY:stride.interpolate({inputRange:[0,1],outputRange:i===0?[0,-height*3/112]:[-height*3/112,0]})},
          {translateX:stride.interpolate({inputRange:[0,1],outputRange:i===0?[-width*2/80,width*2/80]:[width*2/80,-width*2/80]})},
        ]}}>
      <Image source={sprite} accessible={false} resizeMode="stretch"
        style={{width,height,position:'absolute',left:i===0?0:-cut,top:-legTop}}/>
    </Animated.View>)}
    <XOutfitLayer outfit={outfit} pose="standing"/>
  </View>;
}

