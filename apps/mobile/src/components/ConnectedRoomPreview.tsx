import { useEffect, useRef, useState } from 'react';
import { Animated, Image, PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';
import { worldPalette } from '../theme/worldPalette';
import {starterWardrobeOutfit,type RoomLivingState,type RoomLivingAction} from '@foundation/core';
import CupboardDoors from './CupboardDoors';
import {RoomDuelGesture,type DuelPresentation} from './RoomHandDuel';
import RoomAtmosphereOverlay from './RoomAtmosphereOverlay';

const chairSide = require('../../assets/x-room-attic.webp');
const cupboardSide = require('../../assets/x-room-cupboard.webp');
const seated = require('../../assets/room-props/x-attic-chair.png');
const standing = require('../../assets/room-props/x-attic-idle.png');
const spriteSize = typeof Image.resolveAssetSource === 'function' ? Image.resolveAssetSource(standing) : undefined;
const spriteAspect = spriteSize && typeof spriteSize.width === 'number' && typeof spriteSize.height === 'number' && spriteSize.width > 0 && spriteSize.height > 0 ? spriteSize.width / spriteSize.height : 0.62;

type Point = { x: number; y: number };
type Scene = 'rising' | 'out' | 'entering' | 'beside' | 'leaving' | 'empty' | 'returning';
const route: Record<Scene, { from: Point; to: Point; milliseconds: number }> = {
  rising: { from:{x:.825,y:.633},to:{x:.80,y:.704},milliseconds:490 },
  out: { from:{x:.80,y:.704},to:{x:1.14,y:.73},milliseconds:900 },
  entering: { from:{x:-.14,y:.73},to:{x:.61,y:.77},milliseconds:1300 },
  beside: { from:{x:.61,y:.77},to:{x:.61,y:.77},milliseconds:0 },
  leaving: { from:{x:.61,y:.77},to:{x:-.14,y:.73},milliseconds:1300 },
  empty: { from:{x:-.14,y:.73},to:{x:-.14,y:.73},milliseconds:0 },
  returning: { from:{x:1.14,y:.73},to:{x:.80,y:.704},milliseconds:900 },
};
const mementos={scarf:'Folded scarf. Patched near the end.',blanket:'Spare blanket. Kept for cold evenings.'} as const;

// Second half of the live room. Account rewards stay under the existing server-authoritative flow.
export default function ConnectedRoomPreview({ start, reduceMotion, onBack, onPlay, onLetters, onExplore, onTouchProp, living, livingReady, speech, requestReturn, onArrive, duel, onPresence }: {
  start: 'chair' | 'rug'; reduceMotion: boolean; onBack: () => void;
  onPlay: () => void; onLetters: () => void; onExplore: () => void;
  onTouchProp: (action:RoomLivingAction) => void; living: RoomLivingState; livingReady:boolean;
  speech?:string|null; requestReturn?:boolean; onArrive?:()=>void;
  duel:DuelPresentation;onPresence:(present:boolean)=>void;
}) {
  const [scene,setScene]=useState<Scene>(start==='chair'?'rising':'out');
  // Derive the cupboard door from shared room state, so the furniture panel
  // and the actual physical wardrobe cannot disagree or silently reset.
  const open=living.wardrobeOpened;
  const starter=starterWardrobeOutfit(living);
  const [inspected,setInspected]=useState<string|null>(null);
  const [cupboardToolsOpen,setCupboardToolsOpen]=useState(false);
  const [size,setSize]=useState({width:0,height:0});
  const exit=useRef(false);
  useEffect(()=>{
    if(!inspected)return;
    const timer=setTimeout(()=>setInspected(null),3200);
    return ()=>clearTimeout(timer);
  },[inspected]);
  const progress=useRef(new Animated.Value(0)).current;
  const backRef=useRef(onBack);
  backRef.current=onBack;
  const arriveRef=useRef(onArrive);
  arriveRef.current=onArrive;
  useEffect(()=>{if(scene==='beside'&&livingReady)arriveRef.current?.();},[scene,livingReady]);
  useEffect(()=>{onPresence(scene==='beside');},[onPresence,scene]);
  const second = scene==='entering'||scene==='beside'||scene==='leaving'||scene==='empty';
  const returning=scene==='leaving'||scene==='returning';
  // Do not composite duplicated cropped body sprites as legs: that creates
  // phantom limbs and inconsistent proportions. Use the original full sprite.
  const path=scene==='out'&&start==='rug'
    ? { ...route.out, from:{x:.54,y:.76} } : route[scene];

  useEffect(()=>{
    if(!size.width||!size.height)return;
    if(scene==='beside') return; // Stay with X until the user chooses to leave.
    if(scene==='empty')return;
    progress.setValue(0);
    let alive=true;
    const go = () => {
      if(!alive)return;
      if(scene==='rising')setScene('out');
      else if(scene==='out')setScene('entering');
      else if(scene==='entering')setScene('beside');
      else if(scene==='leaving'){
        if(exit.current){setScene('returning');}
        else setScene('empty');
      } else if(scene==='returning')backRef.current();
    };
    if(reduceMotion){ go();return ()=>{alive=false;}; }
    const move=Animated.timing(progress,{toValue:1,duration:route[scene].milliseconds,useNativeDriver:true,isInteraction:false});
    move.start(({finished})=>{if(finished)go();});
    return ()=>{alive=false;move.stop();};
  },[scene,reduceMotion,progress,size.width,size.height]);


  function back(){
    if(duel)return;
    setCupboardToolsOpen(false);
    if(open)onTouchProp('wardrobe');
    if(scene==='beside'){exit.current=true;setScene('leaving');}
    else if(scene==='empty')backRef.current();
    else if(scene==='leaving')exit.current=true;
  }
  const swipeBack=useRef(back);swipeBack.current=back;
  const swipe=useRef(PanResponder.create({
    onMoveShouldSetPanResponder:(_,g)=>g.dx>32 && g.dx>Math.abs(g.dy)*1.6,
    onPanResponderRelease:(_,g)=>{if(g.dx>55)swipeBack.current();},
  })).current;
  useEffect(()=>{
    if(!requestReturn)return;
    setCupboardToolsOpen(false);
    if(scene==='beside'){exit.current=true;setScene('leaving');}
    else if(scene==='leaving')exit.current=true;
    else if(scene==='empty')backRef.current();
  },[requestReturn,scene]);

  // One canonical sprite aspect ratio across seated, rising, walking and returning.
  // Fit inside the scene without independently stretching head or limbs.
  const width=Math.min(size.width*.19,size.height*.188*spriteAspect);
  const height=width/spriteAspect;
  const dx=(path.to.x-path.from.x)*size.width, dy=(path.to.y-path.from.y)*size.height;
  // With reduced motion, skip interpolation but still render the final pose.
  const from=scene==='beside'||scene==='empty'||reduceMotion?path.to:path.from;
  const moving=!reduceMotion && route[scene].milliseconds>0;
  const direction=returning?-1:1;
  const toggle=(label:string,fn:()=>void,disabled=false,accessibleName=label)=><Pressable
    accessibilityRole="button" accessibilityLabel={accessibleName}
    style={styles.button} onPress={fn} disabled={disabled}>
    <Text style={styles.label}>{label}</Text>
  </Pressable>;
  const status=scene==='beside'?'X is standing beside the cupboard.'
    : scene==='leaving'||scene==='empty'?'X has gone back to his chair. You can still look inside.'
    : scene==='rising'?'X is getting up from the chair.':'X is walking.';

  return <View style={styles.root} onLayout={e=>{const {width,height}=e.nativeEvent.layout;setSize(prev=>prev.width===width&&prev.height===height?prev:{width,height});}} {...swipe.panHandlers}>
    <Image source={chairSide} style={styles.full} resizeMode="stretch" accessible={false}/>
    {second && scene!=='entering' && <Image source={cupboardSide} style={styles.full}
      resizeMode="stretch" accessible={false}/>}
    {scene==='entering' && <Animated.Image source={cupboardSide} resizeMode="stretch"
      accessible={false} style={[styles.full,{opacity:progress.interpolate({
        inputRange:[0,.45,1],outputRange:[0,1,1]})}]}/>}
    {scene==='returning' && <Animated.Image source={cupboardSide} resizeMode="stretch"
      accessible={false} style={[styles.full,{opacity:progress.interpolate({
        inputRange:[0,.55,1],outputRange:[1,0,0]})}]}/>}
    <RoomAtmosphereOverlay side="cupboard" state={living}/>
    {scene!=='empty'&&width>0&&<Animated.View accessible accessibilityRole="image" accessibilityLabel={status} pointerEvents="none"
      style={{position:'absolute',zIndex:2,width,height,left:from.x*size.width-width/2,top:from.y*size.height-height,
        transform:[{translateX:moving?progress.interpolate({inputRange:[0,1],outputRange:[0,dx]}):0},
          {translateY:moving?progress.interpolate({inputRange:[0,1],outputRange:[0,dy]}):0}]}}>
      <View style={{flex:1,transform:[{scaleX:direction}]}}>
        {scene==='rising'&&!reduceMotion?
          <><Animated.Image source={seated} resizeMode="contain" accessible={false}
            style={[styles.full,{opacity:progress.interpolate({inputRange:[0,.5,1],outputRange:[1,0,0]})}]}/>
          <Animated.Image source={standing} resizeMode="contain" accessible={false}
            style={[styles.full,{opacity:progress.interpolate({inputRange:[0,.4,1],outputRange:[0,0,1]})}]}/></>:
          <Image source={standing} resizeMode="contain" style={styles.full} accessible={false}/>}
      </View>
      {scene==='beside'&&duel&&<RoomDuelGesture pose="cupboard" presentation={duel}/>}
    </Animated.View>}
    {!duel&&<View style={styles.header}>
      {toggle('‹ Chair',back,!second||scene==='entering')}
      {toggle(cupboardToolsOpen?'✕':'⋯',()=>setCupboardToolsOpen(v=>!v),
        scene==='rising'||scene==='entering','More room actions')}
    </View>}
    {second&&cupboardToolsOpen&&<View style={styles.cupboardMenu}>
      {toggle('Play with X',()=>{setCupboardToolsOpen(false);onPlay();})}
      {toggle('Letters',()=>{setCupboardToolsOpen(false);onLetters();})}
      {toggle('Furniture',()=>{setCupboardToolsOpen(false);onExplore();})}
      {scene==='beside'&&toggle('Let X go back',()=>{
        setCupboardToolsOpen(false);setScene('leaving');
      })}
    </View>}
    {second&&scene!=='entering'&&<>
      {!duel&&!open&&living.cupboardUnlocked&&<Pressable accessibilityRole="button" accessibilityLabel="Open X's cupboard doors"
        accessibilityHint="Inspect the clothes inside the wardrobe" style={styles.wardrobeTouch}
        onPress={()=>{setCupboardToolsOpen(false);onTouchProp('wardrobe');}}/>}
      {!duel&&<><Pressable accessibilityRole="button" accessibilityLabel="Lantern on the wall"
        style={styles.lanternTouch} onPress={()=>onTouchProp('lamp')}/>
      <Pressable accessibilityRole="button" accessibilityLabel="Fold the blanket on the stool"
        style={styles.blanketTouch} onPress={()=>onTouchProp('make-bed')}/>
      <Pressable accessibilityRole="button" accessibilityLabel="Read a book by the rug"
        style={styles.booksTouch} onPress={()=>onTouchProp('read-book')}/>
      <Pressable accessibilityRole="button" accessibilityLabel="Look at X's hanging scarf"
        style={styles.scarfTouch} onPress={()=>setInspected('X: “That old scarf is still my favourite.”')}/></>}
      <CupboardDoors width={size.width} height={size.height} open={open} reduceMotion={reduceMotion}
        canInspect={!duel&&open} starterName={starter?.name}
        onInspect={item=>setInspected(item==='coat'&&starter
          ? starter.name+' · Free starter outfit. It’s the coat X already wears.'
          : item==='coat'?'':mementos[item])}/>
      {!duel&&!livingReady&&<Text style={styles.lockedBadge}>Opening room memories…</Text>}
      {!duel&&open&&<Pressable accessibilityRole="button" accessibilityLabel="Close cupboard doors"
        onPress={()=>{setInspected(null);onTouchProp('wardrobe');}}
        style={styles.closeWardrobe}><Text style={styles.closeWardrobeText}>×</Text></Pressable>}
      {!duel&&!!(inspected||speech)&&<View style={styles.sceneSpeech} pointerEvents="none">
        <Text accessibilityLiveRegion="polite" style={styles.sceneSpeechText}>{inspected||speech}</Text>
      </View>}
    </>}
    {scene!=='beside'&&scene!=='empty'&&<View style={styles.footer} pointerEvents="box-none">
      <Text accessibilityLiveRegion="polite" style={styles.badge}>{status}</Text>
    </View>}
  </View>;
}

const styles=StyleSheet.create({
  root:{position:'absolute',top:0,bottom:0,left:0,right:0,zIndex:20,overflow:'hidden',backgroundColor:worldPalette.dusk},
  full:{width:'100%',height:'100%',position:'absolute',left:0,top:0},
  header:{position:'absolute',zIndex:5,top:10,left:10,right:10,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:4,flexWrap:'wrap'},
  button:{backgroundColor:worldPalette.panel,borderColor:'#a18c6f',borderWidth:1,borderRadius:9,
    paddingHorizontal:11,paddingVertical:7,minHeight:44,justifyContent:'center'},
  label:{color:worldPalette.cream,fontSize:14,fontWeight:'700'},
  badge:{color:worldPalette.cream,fontSize:13,backgroundColor:'#1b272df0',padding:7,borderRadius:6,textAlign:'center'},
  cupboardMenu:{position:'absolute',zIndex:9,right:10,top:63,
    backgroundColor:'#1b272df0',borderRadius:10,borderColor:'#a18c6f',
    borderWidth:1,padding:8,gap:6,minWidth:146},
  wardrobeTouch:{position:'absolute',zIndex:5,left:'17%',top:'17%',width:'36%',height:'36%'},
  closeWardrobe:{position:'absolute',zIndex:8,left:'47%',top:'17%',width:44,height:44,
    alignItems:'center',justifyContent:'center',backgroundColor:'#211913dc',
    borderRadius:5,borderWidth:1,borderColor:'#a57f52'},
  closeWardrobeText:{color:worldPalette.cream,fontSize:24,fontWeight:'800'},
  lanternTouch:{position:'absolute',zIndex:3,left:'0%',top:'13%',width:'11%',height:'16%'},
  blanketTouch:{position:'absolute',zIndex:3,left:'66%',top:'46%',width:'30%',height:'12%'},
  booksTouch:{position:'absolute',zIndex:3,left:'0%',top:'79%',width:'27%',height:'21%'},
  scarfTouch:{position:'absolute',zIndex:3,left:'56%',top:'22%',width:'13%',height:'25%'},
  lockedBadge:{position:'absolute',left:'17%',top:'55%',color:worldPalette.cream,backgroundColor:'#332219',padding:6},
  sceneSpeech:{position:'absolute',zIndex:10,left:'12%',right:'12%',bottom:'10%',
    backgroundColor:'#efdbbaf2',borderRadius:8,borderWidth:2,borderColor:'#4a3224',
    padding:8,alignItems:'center'},
  sceneSpeechText:{color:'#2f251c',fontSize:13,fontWeight:'700',textAlign:'center'},
  hotspot:{position:'absolute',zIndex:4,left:'35%',top:'42%'},footer:{position:'absolute',zIndex:5,left:10,right:10,bottom:16,
    alignItems:'center',gap:8},
  panel:{position:'absolute',zIndex:8,left:'8%',right:'8%',top:'19%',padding:12,gap:8,backgroundColor:'#332219f7',borderWidth:2,
    borderColor:'#9f7850',borderRadius:9},
  row:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:6},
  heading:{fontSize:17,fontWeight:'800',color:worldPalette.cream,flexShrink:1},
  item:{padding:7,borderRadius:5,backgroundColor:'#241a14'},
  note:{color:'#e4c7a2',fontSize:14},
});
