import { useEffect, useRef, useState, type RefObject, type ComponentRef } from 'react';
import { Animated, Easing, Image, PanResponder, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { airplaneFrame, planeOnRoomArt, roomFoldedPlane, roomPaperBasket, chairActorBox, chairFloor, rugFoot, standingActorBox, type AirplaneFlight } from '@foundation/core';
import WalkingRoomSprite from './WalkingRoomSprite';
import ChairSideEye from './ChairSideEye';
import type { RoomGameStore } from '../lib/useRoomGames';
import { worldPalette as color } from '../theme/worldPalette';

const chairArt=require('../../assets/room-props/x-attic-chair.png');
const idleArt=require('../../assets/room-props/x-attic-idle.png');
const holdArt=require('../../assets/room-props/x-attic-plane-hold.png');
const releaseArt=require('../../assets/room-props/x-attic-plane-release.png');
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

export default function RoomAirplane({store,reduceMotion,onClose,panelRef,onWatching,roomSize,pose}: {
  store:RoomGameStore; reduceMotion:boolean; onClose:()=>void;
  panelRef:RefObject<ComponentRef<typeof View>|null>; onWatching:(watching:boolean)=>void;
  roomSize:{width:number;height:number};pose:'chair'|'rug';
}) {
  const [planeStage,setPlaneStage]=useState<'sheet'|'approach'|'folding'|'folded'>('sheet');
  const fold=useRef(new Animated.Value(0)).current;
  const stride=useRef(new Animated.Value(0)).current;
  const walk=useRef(new Animated.Value(0)).current;
  const windup=useRef<ReturnType<typeof setTimeout>|null>(null);
  const [throwing,setThrowing]=useState(false);
  const initialPose=useRef(pose).current;
  const [angle,setAngle]=useState(1);
  const [power,setPower]=useState(1);
  const [breeze,setBreeze]=useState(0);
  const [attempt,setAttempt]=useState<{angleDeg:number;power:number;wind:number;origin:{x:number;y:number}}|null>(null);
  const [flight,setFlight]=useState<AirplaneFlight|null>(null);
  const scoring=useRef(store.recordFlight);scoring.current=store.recordFlight;
  const moving=!!attempt&&!flight?.finished;
  const behindDesk={x:.493,y:.685};
  const from=initialPose==='chair'?chairFloor:rugFoot;
  const fromBox=standingActorBox(roomSize,from);
  const deskBox=standingActorBox(roomSize,behindDesk);
  const chair=chairActorBox(roomSize);
  const onDesk=planeStage==='sheet'||planeStage==='approach';
  const releasePose=throwing||moving;
  const handPoint=(release:boolean)=>{
    const wrist=release?{x:75/80,y:39/112}:{x:73/80,y:53/112};
    return roomSize.width>0&&roomSize.height>0 ? {
      x:(deskBox.left+wrist.x*deskBox.width)/roomSize.width,
      y:(deskBox.top+wrist.y*deskBox.height)/roomSize.height,
    }:roomFoldedPlane;
  };
  const held=handPoint(false);
  useEffect(()=>()=>{if(windup.current!==null)clearTimeout(windup.current);},[]);
  useEffect(()=>{
    if(planeStage!=='approach')return;
    if(reduceMotion){setPlaneStage('folding');return;}
    walk.setValue(0);
    const steps=Animated.loop(Animated.sequence([
      Animated.timing(stride,{toValue:1,duration:155,useNativeDriver:true,isInteraction:false}),
      Animated.timing(stride,{toValue:0,duration:155,useNativeDriver:true,isInteraction:false}),
    ]));
    const route=Animated.timing(walk,{toValue:1,duration:850,easing:Easing.inOut(Easing.quad),useNativeDriver:true,isInteraction:false});
    steps.start();route.start(({finished})=>{if(finished)setPlaneStage('folding');});
    return()=>{route.stop();steps.stop();};
  },[planeStage,reduceMotion,walk,stride]);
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
    const animation=Animated.timing(fold,{toValue:1,duration:670,useNativeDriver:true,isInteraction:false});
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
    if(moving||throwing||windup.current!==null||!store.ready||planeStage!=='folded')return;
    const shot={angleDeg:customAim??aims[angle].degrees,power:customPower??powers[power].power,wind:wind[breeze],origin:handPoint(true)};
    const release=()=>{
      windup.current=null;setFlight(airplaneFrame({...shot,elapsedMs:0}));setAttempt(shot);setThrowing(false);
    };
    if(reduceMotion){release();return;}
    setThrowing(true);setFlight(null);setAttempt(null);windup.current=setTimeout(release,230);
  }
  const frame=flight;
  const landed=frame?.finished===true;
  const spot=frame?planeOnRoomArt(frame,attempt?.origin):throwing?handPoint(true):held;
  const line=throwing?'“Ready?”':moving?'There it goes.':landed
    ? frame.score>=95?'“Right by the basket. I knew you could do it.”':'“On the rug. At least the lamp survived.”'
    :planeStage==='folding'?'X presses the crease flat.':planeStage==='sheet'?'“Here’s a sheet. The basket’s by the rug.”'
    :planeStage==='approach'?'X goes to the desk.':'“Pull back on the plane and let go, or tap Throw.”';
  const cycle=(value:number)=>(value+1)%3;
  return <View ref={panelRef} style={styles.room} testID="room-airplane-scene"
    accessibilityViewIsModal onAccessibilityEscape={onClose} accessibilityLabel="Paper airplane in X’s room"
    role={Platform.OS==='web'?'dialog':undefined} aria-modal={Platform.OS==='web'?true:undefined}
    tabIndex={Platform.OS==='web'?-1:undefined} pointerEvents="box-none">
    <View pointerEvents="none" style={styles.room}>
      {planeStage==='sheet' && <View style={[styles.actor,initialPose==='chair'?chair:fromBox]}>
        <Image source={initialPose==='chair'?chairArt:idleArt} accessible={false} resizeMode="stretch" style={styles.picture}/>
        {initialPose==='chair'&&!reduceMotion&&<ChairSideEye/>}
      </View>}
      {planeStage==='approach' && <Animated.View testID="x-walks-to-paper" style={[styles.actor,fromBox,{transform:[
        {translateX:walk.interpolate({inputRange:[0,1],outputRange:[0,deskBox.left-fromBox.left]})},
        {translateY:walk.interpolate({inputRange:[0,1],outputRange:[0,deskBox.top-fromBox.top]})},
      ]}]}>
        <WalkingRoomSprite width={fromBox.width} height={fromBox.height} stride={stride} facing={-1}/>
      </Animated.View>}
      {!onDesk && <Image testID={releasePose?'x-releases-plane':'x-holds-plane'} source={landed?idleArt:releasePose?releaseArt:holdArt}
        accessible={false} resizeMode="stretch" style={[styles.actor,deskBox]}/>}

      <Image accessible={false} source={basket} resizeMode="contain"
        style={[styles.basket,{left:pct(roomPaperBasket.x),top:pct(roomPaperBasket.y)}]}/>
      {planeStage==='folded' ? <Image accessible={false} source={glider} resizeMode="contain" testID="room-airplane-sprite"
        style={[styles.plane,{left:pct(spot.x),top:pct(spot.y),transform:[
          {translateX:-15},{translateY:-8},{rotate:`${frame?.rotationDeg??-10}deg`},
        ]}]}/> : <Animated.View style={[styles.sheet,{left:pct(onDesk?roomFoldedPlane.x:held.x),top:pct(onDesk?roomFoldedPlane.y:held.y),
          transform:[{translateX:-11},{translateY:-8},{rotate:'-12deg'},
            {scaleY:fold.interpolate({inputRange:[0,1],outputRange:[1,.25]})}]}]}>
          <View style={styles.crease}/>
      </Animated.View>}
    </View>
    {planeStage==='folded'&&!throwing&&!moving&&!landed&&<View testID="held-plane-pull" {...drag.panHandlers} style={[styles.pull,{left:pct(held.x),top:pct(held.y)}]}/>}
    <View style={styles.header}>
      <Text accessibilityRole="header" style={styles.name}>Paper airplane</Text>
      <Pick label="Done" onPress={onClose}/>
    </View>
    <View style={styles.hud}>
      <Text style={styles.copy} accessibilityLiveRegion="polite">{line}</Text>
      {landed && <Text style={styles.score}>Score {frame.score} · Best {store.data?.airplaneBest??0}</Text>}
      {!!store.error && <Text style={styles.score}>{store.error}</Text>}
      <View style={styles.row}>
        {planeStage==='sheet' && <Pick label="Fold paper" onPress={()=>setPlaneStage('approach')} primary/>}
        {!throwing && !moving && planeStage==='folded' && <>
          <Pick label={`Aim: ${aims[angle].name}`} onPress={()=>setAngle(cycle)}/>
          <Pick label={`Power: ${powers[power].name}`} onPress={()=>setPower(cycle)}/>
          <Pick label={landed?'Throw again':'Throw'} onPress={()=>launch()} disabled={!store.ready} primary/>
        </>}
      </View>
      {!throwing && !moving && planeStage==='folded' && <Pressable accessibilityRole="button" accessibilityLabel={'Change breeze: '+windLines[breeze]} onPress={()=>setBreeze(cycle)} style={styles.breeze}>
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
  actor:{position:'absolute',zIndex:1},
  picture:{width:'100%',height:'100%'},
  pull:{position:'absolute',width:64,height:58,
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
