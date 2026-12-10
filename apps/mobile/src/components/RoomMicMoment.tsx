import { blueHourButtons as buttonArt } from '../theme/blueHourButtons';
import { roomPoseLayout } from './roomPoseLayout';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { MIC_MOMENT_TIMING, micMomentBeatAt } from '@foundation/core';

const dancing = require('../../assets/room-props/x-attic-mic.png');
const caught = require('../../assets/room-props/x-attic-mic-caught.png');
const reactions = [
  { caught: '…You saw nothing.', hiding: 'I’m not here.' },
  { caught: 'That was a sound check. Obviously.', hiding: 'The chair is taking questions.' },
  { caught: 'How long have you been there?', hiding: 'Give me a second. I’m busy disappearing.' },
  { caught: 'Okay. Pretend you just walked in.', hiding: 'Can we start that entrance over?' },
  { caught: 'I had a whole chorus left, you know.', hiding: 'And that’s the end of the show.' },
];

const atticArt = require('../../assets/x-room-attic.webp');

function ChairGrip({far = false}: {far?: boolean}) {
  return <View style={[styles.hand,far?styles.handFar:styles.handNear]}>
    <View style={styles.cuff}/>
    <View style={styles.knuckles}/>
    <View style={styles.fingers}>
      <View style={styles.fingerShort}/>
      <View style={styles.finger}/>
      <View style={styles.finger}/>
      <View style={styles.fingerShort}/>
    </View>
    <View style={styles.thumb}/>
  </View>;
}

function BehindChair() {
  return <View pointerEvents="none" style={styles.hiding} accessible accessibilityRole="image"
    accessibilityLabel="X is hiding behind the armchair, gripping the sides" testID="mic-hiding-hands">
    <View style={styles.hairShadow}/>
    <View style={styles.hairTuft}/>
    <ChairGrip/>
    <ChairGrip far/>
  </View>;
}

export default function RoomMicMoment({reduceMotion, onEnd}: {reduceMotion:boolean;onEnd:()=>void}) {
  const [reaction] = useState(() => reactions[Math.floor(Math.random() * reactions.length)]);
  const [elapsed,setElapsed] = useState(0);
  const [stageSize,setStageSize] = useState({width:0,height:0});
  const sway=useRef(new Animated.Value(0)).current;
  const dart=useRef(new Animated.Value(0)).current;
  const end=useRef(onEnd);
  end.current=onEnd;
  const beat = micMomentBeatAt(elapsed,reduceMotion);
  useEffect(()=>{
    const startedAt=Date.now();
    const timers=Object.values(MIC_MOMENT_TIMING).map(delay=>setTimeout(()=>{
      setElapsed(Math.max(delay,Date.now()-startedAt));
      if(delay===MIC_MOMENT_TIMING.endAt)end.current();
    },delay));
    return ()=>timers.forEach(clearTimeout);
  },[]);
  useEffect(()=>{
    if(reduceMotion||beat!=='dance'){sway.setValue(0);return;}
    const movement=Animated.loop(Animated.sequence([
      Animated.timing(sway,{toValue:1,duration:310,useNativeDriver:true,isInteraction:false}),
      Animated.timing(sway,{toValue:-1,duration:330,useNativeDriver:true,isInteraction:false}),
    ]));
    movement.start();
    return ()=>movement.stop();
  },[beat,reduceMotion,sway]);
  useEffect(()=>{
    if(beat!=='dash'){dart.setValue(0);return;}
    const move=Animated.timing(dart,{toValue:1,duration:MIC_MOMENT_TIMING.hiddenAt-MIC_MOMENT_TIMING.dashAt,
      easing:Easing.in(Easing.quad),useNativeDriver:true,isInteraction:false});
    move.start();
    return ()=>move.stop();
  },[beat,dart]);
  const isDashing=beat==='dash';
  const line=beat==='caught'?reaction.caught:beat==='hide'?reaction.hiding:null;
  return <View pointerEvents="box-none" style={styles.stage}
    onLayout={event=>{const {width,height}=event.nativeEvent.layout;setStageSize({width,height});}}>
    {beat==='hide' ? <BehindChair/> : beat!=='done' && <Animated.View pointerEvents="none"
      style={[styles.figure,{transform:[
        {translateX:isDashing ? dart.interpolate({inputRange:[0,1],outputRange:[0,stageSize.width*.37]})
          : sway.interpolate({inputRange:[-1,1],outputRange:[-6,6]})},
        {translateY:isDashing ? dart.interpolate({inputRange:[0,1],outputRange:[0,-stageSize.height*.06]}) : 0},
        {rotate:isDashing ? dart.interpolate({inputRange:[0,1],outputRange:['0deg','12deg']}) : '0deg'},
      ],opacity:isDashing?dart.interpolate({inputRange:[0,.77,1],outputRange:[1,1,0]}):1}]}
      accessible accessibilityRole="image"
      accessibilityLabel={beat==='dance'?'X sways with a microphone':beat==='caught'?'X freezes and lowers the microphone':'X darts right behind the chair'}
      testID={beat==='dance'?'mic-dancing-x':beat==='caught'?'mic-caught-x':'mic-dashing-x'}>
      <Image source={beat==='dance'?dancing:caught} resizeMode="stretch" style={styles.sprite} accessible={false}/>
    </Animated.View>}
    {isDashing && <>
      <View pointerEvents="none" aria-hidden style={styles.chairOcclusion}>
        <Image source={atticArt} resizeMode="stretch" style={styles.matchedChair} accessible={false}/>
      </View>
      <Animated.View pointerEvents="none" aria-hidden testID="mic-dash-trail"
        style={[styles.swoosh,{opacity:dart.interpolate({inputRange:[0,.24,.63,1],outputRange:[0,.72,.45,0]}),
          transform:[{translateX:dart.interpolate({inputRange:[0,1],outputRange:[0,stageSize.width*.13]})},{rotate:'-15deg'}]}]}>
        <View style={[styles.streak,{width:'76%',top:4,left:2}]}/>
        <View style={[styles.streak,{width:'52%',top:10,left:12}]}/>
        <View style={[styles.streak,{width:'28%',top:16,left:0}]}/>
      </Animated.View>
    </>}
    {line && <Text accessibilityLiveRegion="polite" style={styles.words}>{line}</Text>}
    <Pressable accessibilityRole="button" onPress={()=>end.current()} style={styles.skip}>
      <Text style={styles.skipText}>Skip moment</Text>
    </Pressable>
  </View>;
}

const styles=StyleSheet.create({
  stage:{position:'absolute',top:0,left:0,bottom:0,right:0,zIndex:4},
  figure:{position:'absolute',...roomPoseLayout.mic},
  sprite:{width:'100%',height:'100%'},
  // Same scene width/height, reframed into the rectangle covering the armchair
  // so X visibly disappears behind the furniture, not through the foreground.
  chairOcclusion:{position:'absolute',left:'80%',top:'39%',width:'20%',height:'30%',overflow:'hidden'},
  matchedChair:{position:'absolute',width:'500%',height:'333.333%',left:'-400%',top:'-130%'},
  swoosh:{position:'absolute',left:'63%',top:'56%',width:'23%',height:21},
  streak:{position:'absolute',height:2,backgroundColor:'#e9c898',borderRadius:1},
  hiding:{position:'absolute',top:'41%',left:'80.5%',width:'18%',height:'13%'},
  hairShadow:{position:'absolute',left:'10%',top:0,width:13,height:5,backgroundColor:'#362419',
    borderColor:'#271a14',borderWidth:1,transform:[{rotate:'-14deg'}]},
  hairTuft:{position:'absolute',left:'11%',top:0,width:6,height:3,backgroundColor:'#795035',transform:[{rotate:'-19deg'}]},
  hand:{position:'absolute',width:15,height:16},
  handNear:{left:0,top:'30%',transform:[{rotate:'-21deg'}]},
  handFar:{right:1,top:'36%',transform:[{rotate:'20deg'},{scale:.88}]},
  cuff:{position:'absolute',top:0,left:2,right:2,height:7,backgroundColor:'#686647',borderColor:'#342d25',borderWidth:1},
  knuckles:{position:'absolute',top:5,left:1,right:1,height:6,backgroundColor:'#d99b68',borderColor:'#673f2f',borderWidth:1},
  fingers:{position:'absolute',top:9,left:2,flexDirection:'row',gap:1,alignItems:'flex-start'},
  finger:{width:2,height:5,backgroundColor:'#e9b680',borderBottomWidth:1,borderColor:'#9c694d'},
  fingerShort:{width:2,height:4,backgroundColor:'#e3aa74',borderBottomWidth:1,borderColor:'#9c694d'},
  thumb:{position:'absolute',top:8,right:-1,width:3,height:4,backgroundColor:'#cc8d5e',borderBottomWidth:1,borderColor:'#8a5a41'},
  words:{position:'absolute',top:'40%',right:'24%',maxWidth:'56%',backgroundColor:'#f3e2c4',color:'#2a211e',
    fontWeight:'700',fontSize:14,padding:8,borderWidth:2,borderColor:'#382d28',borderRadius:8},
  skip:{ ...buttonArt.tile, position:'absolute',bottom:'10%',alignSelf:'center',minHeight:44,paddingHorizontal:12,justifyContent:'center',
  },
  skipText:{ ...buttonArt.label, fontSize:13 },
});
