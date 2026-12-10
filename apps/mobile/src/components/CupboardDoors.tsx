import {useEffect, useRef, useState} from 'react';
import {Animated, Image, Pressable, StyleSheet, Text, View} from 'react-native';

const cupboardScene = require('../../assets/x-room-cupboard.webp');

type Props={
  width:number;
  height:number;
  open:boolean;
  reduceMotion:boolean;
  canInspect:boolean;
  starterName?:string;
  onInspect:(item:'coat'|'scarf'|'blanket')=>void;
};
/**
 * Uses actual pixels of the cupboard backdrop for each door, so its doors
 * match the scene instead of replacing the furniture with a generic modal.
 */
export default function CupboardDoors({width,height,open,reduceMotion,canInspect,starterName,onInspect}:Props){
  const progress=useRef(new Animated.Value(open?1:0)).current;
  const [visible,setVisible]=useState(open);
  useEffect(()=>{
    if(reduceMotion){progress.setValue(open?1:0);setVisible(open);return;}
    if(open)setVisible(true);
    const animation=Animated.timing(progress,{toValue:open?1:0,duration:480,
      isInteraction:false,useNativeDriver:true});
    animation.start(({finished})=>{if(finished&&!open)setVisible(false);});
    return ()=>animation.stop();
  },[open,progress,reduceMotion]);
  if(!visible||width<=0||height<=0)return null;
  // Boundaries measured from x-room-cupboard.webp. Keep normalized so the
  // doors align on Android portrait and resized web views.
  const left=width*.201;
  const top=height*.215;
  const fullWidth=width*.345;
  const fullHeight=height*.425;
  const half=fullWidth/2;
  // Keep the outside hinges fixed. As the door rotates away from the
  // viewer, foreshorten it toward the hinge rather than sliding onto the wall.
  const swing=progress.interpolate({inputRange:[0,1],outputRange:[1,.13]});
  const leftShift=progress.interpolate({inputRange:[0,1],outputRange:[0,-half*.435]});
  const rightShift=progress.interpolate({inputRange:[0,1],outputRange:[0,half*.435]});
  const interiorOpacity=progress.interpolate({inputRange:[0,.45,1],outputRange:[0,.7,1]});
  const leftCrop=()=>{
    return <Image source={cupboardScene} resizeMode="stretch"
      style={{position:'absolute',width,height,left:-left,top:-top}} accessible={false}/>;
  };
  const rightCrop=()=>{
    return <Image source={cupboardScene} resizeMode="stretch"
      style={{position:'absolute',width,height,left:-(left+half),top:-top}} accessible={false}/>;
  };
  return <View style={{position:'absolute',left,top,width:fullWidth,height:fullHeight,zIndex:4}}
    pointerEvents="box-none">
    <Animated.View style={[styles.interior,{opacity:interiorOpacity}]} pointerEvents="none">
      <View style={styles.rail}/>
      <View style={styles.coatHanger}/>
      <View style={styles.coatShoulder}/>
      <View style={styles.coatBody}/>
      <View style={styles.coatHem}/>
      <View style={styles.scaff}/>
      <View style={styles.blanketStack}/>
      <View style={styles.bottomShelf}/>
    </Animated.View>

    <Animated.View pointerEvents="none" style={{position:'absolute',left:0,top:0,
      width:half,height:fullHeight,overflow:'hidden',transform:[{translateX:leftShift},{scaleX:swing}]}}>
      {leftCrop()}
    </Animated.View>
    <Animated.View pointerEvents="none" style={{position:'absolute',left:half,top:0,
      width:half,height:fullHeight,overflow:'hidden',transform:[{translateX:rightShift},{scaleX:swing}]}}>
      {rightCrop()}
    </Animated.View>
    {canInspect&&<>
      {starterName&&<Pressable accessibilityRole="button" accessibilityLabel={starterName+', free starter outfit'}
        onPress={()=>onInspect('coat')} style={styles.coatTouch}/>}
      <Pressable accessibilityRole="button" accessibilityLabel="Inspect folded scarf"
        onPress={()=>onInspect('scarf')} style={styles.scarfTouch}/>
      <Pressable accessibilityRole="button" accessibilityLabel="Inspect spare blanket"
        onPress={()=>onInspect('blanket')} style={styles.blanketTouch}/>
    </>}
    <Animated.View pointerEvents="none" style={[styles.openHint,{
      opacity:progress.interpolate({inputRange:[0,.7,1],outputRange:[0,0,1]})}]}>
      <Text style={styles.openHintText}>Starter coat · Free</Text>
    </Animated.View>
  </View>;
}
const styles=StyleSheet.create({
  interior:{...StyleSheet.absoluteFill,backgroundColor:'#241811',
    borderWidth:5,borderColor:'#71482f',overflow:'hidden'},
  rail:{position:'absolute',left:'7%',right:'7%',top:'12%',height:5,
    backgroundColor:'#986d48'},
  coatHanger:{position:'absolute',top:'14%',left:'29%',width:7,height:10,
    borderColor:'#d2b486',borderWidth:2,borderBottomWidth:0},
  coatShoulder:{position:'absolute',left:'10%',top:'23%',width:'55%',height:'13%',
    backgroundColor:'#69704a',borderTopLeftRadius:5,borderTopRightRadius:5,
    borderColor:'#a0a577',borderTopWidth:3},
  coatBody:{position:'absolute',left:'16%',top:'32%',width:'43%',height:'48%',
    backgroundColor:'#424f38',borderLeftWidth:5,borderLeftColor:'#677047',
    borderRightWidth:4,borderRightColor:'#303a2f'},
  coatHem:{position:'absolute',left:'16%',top:'80%',width:'43%',height:'6%',
    backgroundColor:'#7a7951'},
  scaff:{position:'absolute',right:'13%',top:'23%',width:'14%',height:'47%',
    backgroundColor:'#9e675b',borderLeftWidth:4,borderLeftColor:'#c98b74'},
  blanketStack:{position:'absolute',right:'9%',bottom:'12%',width:'33%',height:'12%',
    backgroundColor:'#bca176',borderTopWidth:5,borderTopColor:'#d8bf8d'},
  bottomShelf:{position:'absolute',left:'5%',right:'5%',bottom:'7%',height:6,
    backgroundColor:'#845636'},
  coatTouch:{position:'absolute',left:'8%',top:'19%',width:'53%',height:'62%',minWidth:44},
  scarfTouch:{position:'absolute',right:0,top:'19%',width:'39%',height:'47%',minWidth:44},
  blanketTouch:{position:'absolute',right:0,top:'69%',width:'39%',height:'25%',minWidth:44,minHeight:44},
  openHint:{position:'absolute',bottom:6,left:5,right:5,paddingVertical:3,
    alignItems:'center',backgroundColor:'#1b1814db',borderRadius:4},
  openHintText:{color:'#f2ddba',fontSize:10,fontWeight:'800',textAlign:'center'},
});
