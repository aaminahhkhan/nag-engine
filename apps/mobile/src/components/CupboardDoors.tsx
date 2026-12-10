import {useEffect, useRef, useState} from 'react';
import {Animated, Pressable, StyleSheet} from 'react-native';

const openCupboard = require('../../assets/room-cupboard-open.png');

type Props={
  width:number;
  height:number;
  open:boolean;
  reduceMotion:boolean;
  canInspect:boolean;
  starterName?:string;
  onInspect:(item:'coat'|'scarf'|'blanket')=>void;
};

/** The transparent open cabinet is registered to the same crop as the room. */
export default function CupboardDoors({width,height,open,reduceMotion,canInspect,starterName,onInspect}:Props){
  const progress=useRef(new Animated.Value(open?1:0)).current;
  const [visible,setVisible]=useState(open);
  useEffect(()=>{
    if(reduceMotion){progress.setValue(open?1:0);setVisible(open);return;}
    if(open)setVisible(true);
    const animation=Animated.timing(progress,{toValue:open?1:0,duration:200,
      isInteraction:false,useNativeDriver:true});
    animation.start(({finished})=>{if(finished&&!open)setVisible(false);});
    return ()=>animation.stop();
  },[open,progress,reduceMotion]);
  if(!visible||width<=0||height<=0)return null;
  return <Animated.View style={[styles.frame,{opacity:progress}]} pointerEvents="box-none"
    accessibilityElementsHidden={!canInspect} importantForAccessibility={canInspect?'auto':'no-hide-descendants'}>
    <Animated.Image testID="room-cupboard-open-art" source={openCupboard} resizeMode="stretch"
      style={styles.art} accessible={false} pointerEvents="none"/>
    {canInspect&&<>
      {starterName&&<Pressable accessibilityRole="button" accessibilityLabel={starterName+', free starter outfit'}
        onPress={()=>onInspect('coat')} style={styles.coatTouch}/>}
      <Pressable accessibilityRole="button" accessibilityLabel="Inspect folded scarf"
        onPress={()=>onInspect('scarf')} style={styles.scarfTouch}/>
      <Pressable accessibilityRole="button" accessibilityLabel="Inspect spare blanket"
        onPress={()=>onInspect('blanket')} style={styles.blanketTouch}/>
    </>}
  </Animated.View>;
}
const styles=StyleSheet.create({
  frame:{...StyleSheet.absoluteFill,zIndex:4},
  art:{...StyleSheet.absoluteFill,width:'100%',height:'100%'},
  coatTouch:{position:'absolute',left:'24%',width:'18%',top:'30%',height:'25%'},
  scarfTouch:{position:'absolute',left:'43%',width:'14%',top:'25%',height:'16%',minWidth:44},
  blanketTouch:{position:'absolute',left:'40%',width:'14%',top:'55%',height:'6%',minWidth:44,minHeight:44},
});
