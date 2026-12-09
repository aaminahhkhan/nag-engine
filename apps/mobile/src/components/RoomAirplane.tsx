import { useEffect, useRef, useState, type RefObject, type ComponentRef } from 'react';
import { Animated, Image, PanResponder, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { airplaneFrame, planeOnRoomArt, roomFoldedPlane, roomPaperBasket, type AirplaneFlight } from '@foundation/core';
import type { RoomGameStore } from '../lib/useRoomGames';
import { worldPalette as color } from '../theme/worldPalette';

const glider = require('../../assets/room-props/paper-glider.png');
const basket = require('../../assets/room-props/paper-basket.png');
const aims=[{name:'Low',degrees:20},{name:'Middle',degrees:36},{name:'High',degrees:52}] as const;
const powers=[{name:'Soft',power:.38},{name:'Steady',power:.68},{name:'Strong',power:1}] as const;
const wind=[0,.6,-.6] as const;
const windLines=['Still air','Breeze right','Breeze left'] as const;
const pct=(n:number)=>`${n*100}%` as const;

export function FoldedPaperPlane({onPress}: {onPress:()=>void}) {
  return <Pressable accessibilityRole="button" accessibilityLabel="Folded paper plane on the desk"
    onPress={onPress} style={({pressed})=>[styles.deskPlane,pressed&&styles.pressed]}>
    <Image accessible={false} source={glider} resizeMode="contain" style={styles.deskArt}/>
  </Pressable>;
}

export default function RoomAirplane({store,reduceMotion,onClose,panelRef,onWatching}: {
  store:RoomGameStore; reduceMotion:boolean; onClose:()=>void;
  panelRef:RefObject<ComponentRef<typeof View>|null>; onWatching:(watching:boolean)=>void;
}) {
  const [planeStage,setPlaneStage]=useState<'sheet'|'folding'|'folded'>('sheet');
  const fold=useRef(new Animated.Value(0)).current;
  const [angle,setAngle]=useState(1);
  const [power,setPower]=useState(1);
  const [breeze,setBreeze]=useState(0);
  const [attempt,setAttempt]=useState<{angleDeg:number;power:number;wind:number}|null>(null);
  const [flight,setFlight]=useState<AirplaneFlight|null>(null);
  const scoring=useRef(store.recordFlight);scoring.current=store.recordFlight;
  const moving=!!attempt&&!flight?.finished;
  const nextLaunch=useRef<(dx:number,dy:number)=>void>(()=>{});
  nextLaunch.current=(dx,dy)=>{
    const motion=Math.hypot(dx,dy);
    if(motion<12)return;
    launch(Math.max(.2,Math.min(1,motion/95)),Math.max(14,Math.min(63,36-dy*.35)));
  };
  const drag=useRef(PanResponder.create({
    onMoveShouldSetPanResponder:(_,g)=>Math.hypot(g.dx,g.dy)>8,
    onPanResponderRelease:(_,g)=>nextLaunch.current(g.dx,g.dy),
  })).current;
  useEffect(()=>{
    if(planeStage!=='folding')return;
    if(reduceMotion){setPlaneStage('folded');return;}
    const animation=Animated.timing(fold,{toValue:1,duration:450,useNativeDriver:true,isInteraction:false});
    animation.start(({finished})=>{if(finished)setPlaneStage('folded');});
    return()=>animation.stop();
  },[planeStage,reduceMotion,fold]);
  useEffect(()=>{onWatching(moving);return()=>onWatching(false);},[moving,onWatching]);
  useEffect(()=>{
    if(!attempt)return;
    const started=performance.now();
    let id=0;
    function point(t:number){
      return airplaneFrame({...attempt!,elapsedMs:t});
    }
    function draw(now:number){
      let next=point(now-started);
      if(reduceMotion){
        for(let ms=0;ms<=2500;ms+=16){
          next=point(ms);
          if(next.finished)break;
        }
        if(!next.finished)next=point(2500);
      }
      setFlight(next);
      if(next.finished)scoring.current(next.score);
      else id=requestAnimationFrame(draw);
    }
    id=requestAnimationFrame(draw);
    return()=>cancelAnimationFrame(id);
  },[attempt,reduceMotion]);

  function launch(customPower?:number,customAim?:number){
    if(moving||!store.ready||planeStage!=='folded')return;
    const shot={angleDeg:customAim??aims[angle].degrees,power:customPower??powers[power].power,wind:wind[breeze]};
    setFlight(airplaneFrame({...shot,elapsedMs:0}));
    setAttempt(shot);
  }
  const frame=flight;
  const landed=frame?.finished===true;
  const spot=frame?planeOnRoomArt(frame):roomFoldedPlane;
  const line=moving?'There it goes.':landed
    ? frame.score>=95?'“Right by the basket. I knew you could do it.”':'“On the rug. At least the lamp survived.”'
    :planeStage==='folding'?'X watches the crease take shape.':planeStage==='sheet'?'“Here’s a sheet. The basket’s by the rug.”'
    :'“Pull back on the plane and let go, or tap Throw.”';
  const cycle=(value:number)=>(value+1)%3;
  return <View ref={panelRef} style={styles.room} testID="room-airplane-scene"
    accessibilityViewIsModal onAccessibilityEscape={onClose} accessibilityLabel="Paper airplane in X’s room"
    role={Platform.OS==='web'?'dialog':undefined} aria-modal={Platform.OS==='web'?true:undefined}
    tabIndex={Platform.OS==='web'?-1:undefined} pointerEvents="box-none">
    <View pointerEvents="none" style={styles.room}>
      <Image accessible={false} source={basket} resizeMode="contain"
        style={[styles.basket,{left:pct(roomPaperBasket.x),top:pct(roomPaperBasket.y)}]}/>
      {planeStage==='folded' ? <Image accessible={false} source={glider} resizeMode="contain" testID="room-airplane-sprite"
        style={[styles.plane,{left:pct(spot.x),top:pct(spot.y),transform:[
          {translateX:-15},{translateY:-8},{rotate:`${frame?.rotationDeg??-10}deg`},
        ]}]}/> : <Animated.View style={[styles.sheet,{left:pct(roomFoldedPlane.x),top:pct(roomFoldedPlane.y),
          transform:[{translateX:-11},{translateY:-8},{rotate:'-12deg'},
            {scaleY:fold.interpolate({inputRange:[0,1],outputRange:[1,.25]})}]}]}>
          <View style={styles.crease}/>
      </Animated.View>}
    </View>
    {planeStage==='folded'&&!moving&&!landed&&<View {...drag.panHandlers} style={styles.pull}/>}
    <View style={styles.header}>
      <Text accessibilityRole="header" style={styles.name}>Paper airplane</Text>
      <Pick label="Done" onPress={onClose}/>
    </View>
    <View style={styles.hud}>
      <Text style={styles.copy} accessibilityLiveRegion="polite">{line}</Text>
      {landed && <Text style={styles.score}>Score {frame.score} · Best {store.data?.airplaneBest??0}</Text>}
      {!!store.error && <Text style={styles.score}>{store.error}</Text>}
      <View style={styles.row}>
        {planeStage==='sheet' && <Pick label="Fold paper" onPress={()=>setPlaneStage('folding')} primary/>}
        {!moving && planeStage==='folded' && <>
          <Pick label={`Aim: ${aims[angle].name}`} onPress={()=>setAngle(cycle)}/>
          <Pick label={`Power: ${powers[power].name}`} onPress={()=>setPower(cycle)}/>
          <Pick label={landed?'Throw again':'Throw'} onPress={()=>launch()} disabled={!store.ready} primary/>
        </>}
      </View>
      {!moving && planeStage==='folded' && <Pressable accessibilityRole="button" accessibilityLabel={'Change breeze: '+windLines[breeze]} onPress={()=>setBreeze(cycle)} style={styles.breeze}>
        <Text style={styles.breezeText}>{windLines[breeze]} · change</Text>
      </Pressable>}
    </View>
  </View>;
}
function Pick({label,onPress,disabled,primary}: {label:string;onPress:()=>void;disabled?:boolean;primary?:boolean}) {
  return <Pressable accessibilityRole="button" accessibilityState={{disabled}} disabled={disabled} onPress={onPress}
    style={({pressed})=>[styles.button,primary&&styles.primary,disabled&&styles.disabled,pressed&&styles.pressed]}>
    <Text style={[styles.buttonText,primary&&styles.primaryText]}>{label}</Text>
  </Pressable>;
}
const styles=StyleSheet.create({
  room:{position:'absolute',left:0,top:0,right:0,bottom:0,zIndex:8},
  deskPlane:{position:'absolute',zIndex:3,left:pct(roomFoldedPlane.x),top:pct(roomFoldedPlane.y),transform:[{translateX:-22},{translateY:-22}],height:44,width:44,alignItems:'center',justifyContent:'center'},
  deskArt:{width:24,height:15,transform:[{rotate:'-12deg'}]},
  pull:{position:'absolute',left:pct(roomFoldedPlane.x),top:pct(roomFoldedPlane.y),width:64,height:58,
    transform:[{translateX:-32},{translateY:-29}],zIndex:9},
  sheet:{position:'absolute',width:22,height:17,backgroundColor:'#ebdab6',borderColor:'#45352a',borderWidth:1,zIndex:2},
  crease:{height:2,backgroundColor:'#b9a482',margin:3,transform:[{rotate:'-18deg'}]},
  plane:{position:'absolute',width:30,height:17,zIndex:2},
  basket:{position:'absolute',width:40,height:32,transform:[{translateX:-20},{translateY:-27}]},
  header:{position:'absolute',top:9,left:10,right:10,flexDirection:'row',alignItems:'center',justifyContent:'space-between',zIndex:9},
  name:{color:color.cream,backgroundColor:'#1c2428e8',borderRadius:6,padding:9,fontWeight:'800',fontSize:16},
  hud:{position:'absolute',bottom:8,left:10,right:10,gap:4,backgroundColor:'#17262ef2',borderColor:'#a28667',borderWidth:1,borderRadius:9,padding:8,zIndex:9},
  copy:{color:color.cream,fontSize:13,lineHeight:18},
  score:{color:color.amber,fontSize:13,fontWeight:'800'},
  row:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:6},
  button:{minHeight:44,paddingHorizontal:9,borderRadius:7,borderWidth:1,borderColor:'#8b7861',backgroundColor:color.panel,justifyContent:'center'},
  buttonText:{color:color.cream,fontSize:13,fontWeight:'800'},
  primary:{backgroundColor:color.amber,borderColor:color.amber},
  primaryText:{color:color.ink},
  disabled:{opacity:.55},
  pressed:{opacity:.72},
  breeze:{minHeight:44,alignSelf:'flex-start',justifyContent:'center',paddingHorizontal:4},
  breezeText:{color:color.amber,fontSize:12,fontWeight:'700'},
});
