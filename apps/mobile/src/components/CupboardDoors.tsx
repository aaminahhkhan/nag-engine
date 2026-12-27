import {useEffect, useRef, useState} from 'react';
import {Image, Pressable, StyleSheet, View} from 'react-native';
import {pixelRendering} from '../theme/pixelArt';

// One image is kept mounted so every stage is decoded before the doors move.
const cupboardSwing = require('../../assets/room-cupboard-open.png');
const openedFrame = 10;
const columns = 6;
const rows = 2;
const swingDuration = 350;

type ArtProps={
  width:number;
  height:number;
  left:number;
  open:boolean;
  reduceMotion:boolean;
  onOpened:(opened:boolean)=>void;
};
type ItemProps={
  starterName?:string;
  onInspect:(item:'coat'|'scarf'|'blanket')=>void;
};

/** Frames reproject the original door paintings around their fixed hinges. */
export default function CupboardDoors({width,height,left,open,reduceMotion,onOpened}:ArtProps){
  const [ready,setReady]=useState(false);
  const [frame,setFrame]=useState(0);
  const frameRef=useRef(0);
  useEffect(()=>{
    if(!ready)return;
    const target=open?openedFrame:0;
    const from=frameRef.current;
    const show=(next:number)=>{frameRef.current=next;setFrame(next);};
    if(reduceMotion||from===target){show(target);return;}
    let started:number|undefined;
    let request:number;
    const tick=(time:number)=>{
      started??=time;
      const fraction=Math.min(1,(time-started)/(swingDuration*Math.abs(target-from)/openedFrame));
      show(Math.round(from+(target-from)*fraction));
      if(fraction<1)request=requestAnimationFrame(tick);
    };
    request=requestAnimationFrame(tick);
    return ()=>cancelAnimationFrame(request);
  },[open,ready,reduceMotion]);
  useEffect(()=>{onOpened(open&&frame===openedFrame);},[frame,onOpened,open]);
  if(width<=0||height<=0)return null;
  return <View style={[styles.frame,{left,width,height}]} pointerEvents="none">
    <Image testID={frame>0?'room-cupboard-open-art':undefined} source={cupboardSwing} resizeMode="stretch"
      onLoad={()=>setReady(true)} fadeDuration={0} accessible={false} pointerEvents="none"
      style={[styles.art,pixelRendering,{width:width*columns,height:height*rows,left:-width*(frame%columns),top:-height*Math.floor(frame/columns)}]}/>
  </View>;
}

export function CupboardItems({starterName,onInspect}:ItemProps){
  return <>
      {starterName&&<Pressable testID="room-cupboard-coat" accessibilityRole="button" accessibilityLabel={starterName+', free starter outfit'}
        onPress={()=>onInspect('coat')} style={styles.coatTouch}/>}
      <Pressable testID="room-cupboard-scarf" accessibilityRole="button" accessibilityLabel="Inspect folded scarf"
        onPress={()=>onInspect('scarf')} style={styles.scarfTouch}/>
      <Pressable accessibilityRole="button" accessibilityLabel="Inspect spare blanket"
        onPress={()=>onInspect('blanket')} style={styles.blanketTouch}/>
  </>;
}
const styles=StyleSheet.create({
  frame:{position:'absolute',top:0,overflow:'hidden'},
  art:{position:'absolute',top:0},
  coatTouch:{position:'absolute',left:'24%',width:'18%',top:'30%',height:'25%'},
  scarfTouch:{position:'absolute',left:'43%',width:'14%',top:'25%',height:'16%',minWidth:44},
  blanketTouch:{position:'absolute',left:'40%',width:'14%',top:'55%',height:'6%',minWidth:44,minHeight:44},
});
