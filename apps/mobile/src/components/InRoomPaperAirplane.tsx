import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';
import { roomAirplanePose, ROOM_AIRPLANE_DURATION_MS } from '@foundation/core';

type Phase = 'paper' | 'folding' | 'folded' | 'flying' | 'landed';
type Frame = Readonly<{x:number;y:number;rotation:number}>;
const samples=Array.from({length:26},(_,i)=>i/25);
function sampledPath(power:number, angleDeg:number):readonly Frame[] {
  return samples.map(t=>{
    const f=roomAirplanePose({power,angleDeg,wind:0.08,elapsedMs:t*ROOM_AIRPLANE_DURATION_MS});
    return { x:f.x, y:f.y, rotation:f.rotationDeg };
  });
}
function PaperPlane({folded=false}:{folded?:boolean}) {
  return <View pointerEvents="none" style={[styles.paperCraft,folded&&styles.paperFolded]}>
    <View style={styles.wingTop}/>
    <View style={styles.wingBottom}/>
    <View style={styles.foldLine}/>
    <View style={styles.planeNose}/>
  </View>;
}
/** The airplane is drawn in world space above the actual room, not on a score card. */
export default function InRoomPaperAirplane({reduceMotion,onClose,onXLook}:{
  reduceMotion:boolean;onClose:()=>void;onXLook?:()=>void;
}) {
  const [phase,setPhase]=useState<Phase>('paper');
  const [size,setSize]=useState({width:0,height:0});
  const [power,setPower]=useState(.8);
  const [angle,setAngle]=useState(40);
  const [throwCount,setThrowCount]=useState(0);
  const progress=useRef(new Animated.Value(0)).current;
  const foldProgress=useRef(new Animated.Value(0)).current;
  const path=useMemo(()=>sampledPath(power,angle),[power,angle]);
  const last=path[path.length-1];
  // A natural upward-right finger flick sets the plane's angle and strength.
  // Tapping the plane remains an accessible alternative.
  const flightSwipe=useMemo(()=>PanResponder.create({
    onStartShouldSetPanResponder:()=>false,
    onMoveShouldSetPanResponder:(_,g)=>phase==='folded' && g.dx>18 && g.dx>Math.abs(g.dy)*.25,
    onPanResponderRelease:(_,g)=>{
      if(phase!=='folded'||g.dx<25)return;
      const newPower=Math.min(1,Math.max(.4,Math.hypot(g.dx,g.dy)/180));
      const newAngle=Math.min(75,Math.max(15,Math.atan2(Math.max(0,-g.dy),Math.max(g.dx,1))*180/Math.PI));
      setPower(newPower);
      setAngle(newAngle);
      setPhase('flying');
    },
  }),[phase]);
  useEffect(()=>{
    if(phase!=='folding')return;
    onXLook?.();
    if(reduceMotion){setPhase('folded');return;}
    foldProgress.setValue(0);
    let mounted=true;
    const animation=Animated.timing(foldProgress,{toValue:1,duration:550,
      useNativeDriver:true,isInteraction:false});
    animation.start(({finished})=>{if(mounted&&finished)setPhase('folded');});
    return ()=>{mounted=false;animation.stop();};
  },[phase,foldProgress,reduceMotion,onXLook]);
  useEffect(()=>{
    if(phase==='flying'||phase==='landed') onXLook?.();
  },[phase,onXLook]);
  const inputRange=samples;
  const x=progress.interpolate({inputRange,outputRange:path.map(p=>p.x*size.width),extrapolate:'clamp'});
  const y=progress.interpolate({inputRange,outputRange:path.map(p=>p.y*size.height),extrapolate:'clamp'});
  const rotation=progress.interpolate({inputRange,
    outputRange:path.map(p=>p.rotation+'deg'),extrapolate:'clamp'});
  useEffect(()=>{
    if(phase!=='flying'||!size.width||!size.height)return;
    let active=true;
    progress.stopAnimation();
    progress.setValue(0);
    if(reduceMotion){
      progress.setValue(1);
      setPhase('landed');
      setThrowCount(n=>n+1);
      return;
    }
    const movement=Animated.timing(progress,{toValue:1,duration:ROOM_AIRPLANE_DURATION_MS,
      useNativeDriver:true,isInteraction:false});
    movement.start(({finished})=>{
      if(!active||!finished)return;
      setPhase('landed');
      setThrowCount(n=>n+1);
    });
    return ()=>{active=false;movement.stop();};
  },[phase,progress,reduceMotion,size.height,size.width]);
  useEffect(()=>()=>{progress.stopAnimation();foldProgress.stopAnimation();},[progress,foldProgress]);
  const status=phase==='paper'
    ? 'X: “Shall I fold this?”'
    : phase==='folding'
    ? 'X is folding the paper at his desk.'
    : phase==='folded'
    ? 'X: “Flick it across the room, or tap to throw.”'
    : phase==='flying'
    ? 'X watches the paper plane glide across the room.'
    : throwCount>1
    ? 'X: “That one had more confidence than the last.”'
    : 'X: “It actually flew. Do you want it back?”';
  const button=(label:string,handler:()=>void)=>
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={handler}
      style={({pressed})=>[styles.action,pressed&&styles.pressed]}>
      <Text style={styles.actionText}>{label}</Text>
    </Pressable>;
  return <View style={styles.overlay} pointerEvents="box-none"
    onLayout={e=>{
      const {width,height}=e.nativeEvent.layout;
      setSize(prev=>prev.width===width&&prev.height===height?prev:{width,height});
    }}>
    {size.width>0&&size.height>0&&<>
      {phase==='paper' && <Pressable accessibilityRole="button" accessibilityLabel="Fold paper on X's desk"
        onPress={()=>setPhase('folding')} style={styles.deskPaper}>
        <View style={styles.flatPaper}><View style={styles.paperStripe}/></View>
      </Pressable>}
      {phase==='folding' && <Animated.View pointerEvents="none" style={[styles.deskPaper,{
        transform:[{scaleX:foldProgress.interpolate({inputRange:[0,.6,1],outputRange:[1,.3,.65]})},
          {rotate:foldProgress.interpolate({inputRange:[0,1],outputRange:['-16deg','-3deg']})}],
      }]}>
        <View style={styles.flatPaper}><View style={styles.paperStripe}/></View>
      </Animated.View>}
      {phase==='folded' && <Pressable accessibilityRole="button" accessibilityLabel="Throw folded airplane into room"
        onPress={()=>setPhase('flying')} {...flightSwipe.panHandlers} style={[styles.planeTrigger,
          {left:size.width*.25-22,top:size.height*.50-20}]}>
        <PaperPlane folded/>
      </Pressable>}
      {phase==='flying' && <Animated.View accessible accessibilityRole="image"
        accessibilityLabel="Paper airplane flying across X's room" pointerEvents="none"
        style={[styles.animatedPlane,{transform:[{translateX:x},{translateY:y},{rotate:rotation}]}]}>
        <PaperPlane folded/>
      </Animated.View>}
      {phase==='landed' && <Pressable accessibilityRole="button"
        accessibilityLabel="Pick up airplane from the floor"
        onPress={()=>setPhase('folded')}
        style={[styles.landedPlane,{left:last.x*size.width-17,top:last.y*size.height-12}]}>
        <View style={styles.floorShadow}/>
        <PaperPlane folded/>
      </Pressable>}
    </>}
    <View style={styles.topRow} pointerEvents="box-none">
      {button('‹ Back',onClose)}
      <Text style={styles.title}>PAPER AIRPLANE</Text>
    </View>
    <View style={styles.bottomRow}>
      <Text accessibilityLiveRegion="polite" style={styles.speech}>{status}</Text>
      {phase==='paper'&&button('Fold the paper',()=>setPhase('folding'))}
      {phase==='folded'&&button('Tap to throw · or flick the plane',()=>setPhase('flying'))}
      {phase==='landed'&&button('Pick it up and try again',()=>setPhase('folded'))}
    </View>
  </View>;
}
const styles=StyleSheet.create({
  overlay:{...StyleSheet.absoluteFillObject,zIndex:9},
  topRow:{position:'absolute',top:78,left:8,right:8,flexDirection:'row',
    alignItems:'center',justifyContent:'space-between',gap:8},
  title:{fontSize:11,letterSpacing:2,fontWeight:'900',color:'#f9e5b8',
    paddingHorizontal:6,paddingVertical:6,backgroundColor:'#25212ad9',borderRadius:4},
  bottomRow:{position:'absolute',bottom:68,left:10,right:10,alignItems:'center',gap:6},
  aimRow:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:5},
  aimText:{fontSize:12,color:'#f5e3c2',fontWeight:'800',textAlign:'center'},
  speech:{fontSize:13,color:'#f9e8cd',lineHeight:19,fontWeight:'600',
    backgroundColor:'#1b2735db',borderRadius:8,paddingHorizontal:9,paddingVertical:5,
    textAlign:'center',overflow:'hidden'},
  action:{minHeight:44,borderRadius:8,borderColor:'#a48862',borderWidth:1,
    backgroundColor:'#393029',paddingHorizontal:10,paddingVertical:7,
    justifyContent:'center',alignItems:'center'},
  actionText:{color:'#f9e8cd',fontSize:12,fontWeight:'800',textAlign:'center'},
  pressed:{opacity:.7},
  deskPaper:{position:'absolute',left:'18%',top:'49%',width:55,height:44,
    justifyContent:'center',alignItems:'center'},
  flatPaper:{width:22,height:18,backgroundColor:'#f1e4c8',borderWidth:2,borderColor:'#8e7758',
    transform:[{rotate:'-18deg'}],alignItems:'center',justifyContent:'center'},
  paperStripe:{height:2,width:12,backgroundColor:'#b1a083'},
  paperCraft:{width:34,height:24,position:'relative',transform:[{rotate:'-12deg'}]},
  paperFolded:{transform:[{rotate:'0deg'}]},
  wingTop:{position:'absolute',top:2,left:0,width:0,height:0,borderLeftWidth:30,
    borderTopWidth:10,borderBottomWidth:0,borderLeftColor:'#f7ebcf',borderTopColor:'transparent'},
  wingBottom:{position:'absolute',top:11,left:0,width:0,height:0,borderLeftWidth:29,
    borderTopWidth:0,borderBottomWidth:10,borderLeftColor:'#b8a98b',borderBottomColor:'transparent'},
  foldLine:{position:'absolute',left:5,top:10,width:23,height:2,
    backgroundColor:'#786f5e',transform:[{rotate:'-7deg'}]},
  planeNose:{position:'absolute',right:0,top:9,width:5,height:5,backgroundColor:'#fff7dd',
    transform:[{rotate:'45deg'}]},
  planeTrigger:{position:'absolute',width:52,height:45,alignItems:'center',justifyContent:'center'},
  animatedPlane:{position:'absolute',top:0,left:0,width:34,height:24,zIndex:10},
  landedPlane:{position:'absolute',width:50,height:44,alignItems:'center',justifyContent:'center'},
  floorShadow:{position:'absolute',width:32,height:7,borderRadius:9,bottom:7,
    backgroundColor:'#211a20a0'},
});
