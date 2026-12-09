import { useEffect, useRef, useState } from 'react';
import { Animated, Image, PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';
import { worldPalette } from '../theme/worldPalette';
import type { RoomLivingState } from '@foundation/core';
import RoomAtmosphereOverlay from './RoomAtmosphereOverlay';

const chairSide = require('../../assets/x-room-attic.webp');
const cupboardSide = require('../../assets/x-room-cupboard.webp');
const seated = require('../../assets/room-props/x-attic-chair.png');
const standing = require('../../assets/room-props/x-attic-idle.png');
const spriteSize = Image.resolveAssetSource(standing);
const spriteAspect = spriteSize.width > 0 && spriteSize.height > 0 ? spriteSize.width / spriteSize.height : 0.62;

type Point = { x: number; y: number };
type Scene = 'rising' | 'out' | 'entering' | 'beside' | 'leaving' | 'empty' | 'returning';
const route: Record<Scene, { from: Point; to: Point; milliseconds: number }> = {
  rising: { from:{x:.825,y:.633},to:{x:.80,y:.704},milliseconds:490 },
  out: { from:{x:.80,y:.704},to:{x:.94,y:.73},milliseconds:650 },
  entering: { from:{x:.12,y:.73},to:{x:.61,y:.77},milliseconds:1160 },
  beside: { from:{x:.61,y:.77},to:{x:.61,y:.77},milliseconds:0 },
  leaving: { from:{x:.61,y:.77},to:{x:.12,y:.73},milliseconds:1120 },
  empty: { from:{x:.12,y:.73},to:{x:.12,y:.73},milliseconds:0 },
  returning: { from:{x:.94,y:.73},to:{x:.80,y:.704},milliseconds:650 },
};
const contents = [
  ['Old olive coat','His usual one.'],
  ['Folded scarf','Patched near the end.'],
  ['Spare blanket','Kept for cold evenings.'],
] as const;

// Second half of the live room. Account rewards stay under the existing server-authoritative flow.
export default function ConnectedRoomPreview({ start, reduceMotion, onBack, onPlay, onLetters, onExplore, living }: {
  start: 'chair' | 'rug'; reduceMotion: boolean; onBack: () => void;
  onPlay: () => void; onLetters: () => void; onExplore: () => void;
  living: RoomLivingState;
}) {
  const [scene,setScene]=useState<Scene>(start==='chair'?'rising':'out');
  const [open,setOpen]=useState(false);
  const [cupboardToolsOpen,setCupboardToolsOpen]=useState(false);
  const [size,setSize]=useState({width:0,height:0});
  const exit=useRef(false);
  const progress=useRef(new Animated.Value(0)).current;
  const backRef=useRef(onBack);
  backRef.current=onBack;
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
        if(exit.current){setOpen(false);setScene('returning');}
        else setScene('empty');
      } else if(scene==='returning')backRef.current();
    };
    if(reduceMotion){ go();return ()=>{alive=false;}; }
    const move=Animated.timing(progress,{toValue:1,duration:route[scene].milliseconds,useNativeDriver:true,isInteraction:false});
    move.start(({finished})=>{if(finished)go();});
    return ()=>{alive=false;move.stop();};
  },[scene,reduceMotion,progress,size.width,size.height]);


  function back(){
    setCupboardToolsOpen(false);
    if(scene==='beside'){exit.current=true; setOpen(false);setScene('leaving');}
    else if(scene==='empty'){setOpen(false);backRef.current();}
    else if(scene==='leaving'){exit.current=true; setOpen(false);}
  }
  const swipeBack=useRef(back);swipeBack.current=back;
  const swipe=useRef(PanResponder.create({
    onMoveShouldSetPanResponder:(_,g)=>g.dx>32 && g.dx>Math.abs(g.dy)*1.6,
    onPanResponderRelease:(_,g)=>{if(g.dx>55)swipeBack.current();},
  })).current;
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
    <Image source={second?cupboardSide:chairSide} style={styles.full} resizeMode="stretch" accessible={false}/>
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
    </Animated.View>}
    <View style={styles.header}>
      {toggle('‹ Chair',back,!second||scene==='entering')}
      {toggle(cupboardToolsOpen?'✕':'⋯',()=>setCupboardToolsOpen(v=>!v),
        scene==='rising'||scene==='entering','More room actions')}
    </View>
    {second&&cupboardToolsOpen&&<View style={styles.cupboardMenu}>
      {toggle('Play with X',()=>{setCupboardToolsOpen(false);onPlay();})}
      {toggle('Letters',()=>{setCupboardToolsOpen(false);onLetters();})}
      {toggle('Furniture',()=>{setCupboardToolsOpen(false);onExplore();})}
      {scene==='beside'&&toggle('Let X go back',()=>{
        setCupboardToolsOpen(false);setOpen(false);setScene('leaving');
      })}
    </View>}
    {second&&scene!=='entering'&&!open&&<View style={styles.hotspot}>
      {toggle('▣',()=>{setCupboardToolsOpen(false);setOpen(true);},false,'Open cupboard')}
    </View>}
    {second&&open&&<View style={styles.panel} accessibilityLabel="Inside X’s cupboard">
      <View style={styles.row}><Text accessibilityRole="header" style={styles.heading}>X’s cupboard</Text>
        {toggle('Close cupboard',()=>setOpen(false))}</View>
      {contents.map(([name,note])=><View style={styles.item} key={name}>
        <Text style={styles.label}>{name}</Text><Text style={styles.note}>{note}</Text>
      </View>)}
    </View>}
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
  hotspot:{position:'absolute',zIndex:4,left:'35%',top:'42%'},footer:{position:'absolute',zIndex:5,left:10,right:10,bottom:16,
    alignItems:'center',gap:8},
  panel:{position:'absolute',zIndex:8,left:'8%',right:'8%',top:'19%',padding:12,gap:8,backgroundColor:'#332219f7',borderWidth:2,
    borderColor:'#9f7850',borderRadius:9},
  row:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:6},
  heading:{fontSize:17,fontWeight:'800',color:worldPalette.cream,flexShrink:1},
  item:{padding:7,borderRadius:5,backgroundColor:'#241a14'},
  note:{color:'#e4c7a2',fontSize:14},
});
