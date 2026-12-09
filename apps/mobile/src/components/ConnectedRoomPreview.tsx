import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Animated, Image, PanResponder, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { chairActorBox, chairFloor, chairFoot, rugFoot, roomWalkDelta, standingActorBox } from '@foundation/core';
import { worldPalette } from '../theme/worldPalette';
import RoomLivingPanel from './RoomLivingPanel';
import RoomToolsMenu from './RoomToolsMenu';
import RoomFurnitureProps from './RoomFurnitureProps';
import RoomAtmosphereOverlay from './RoomAtmosphereOverlay';
import type { RoomLiving } from '../lib/useRoomLiving';
import CupboardInterior, { cupboardItems, type CupboardItem } from './CupboardInterior';

const chairSide = require('../../assets/x-room-attic.webp');
const cupboardSide = require('../../assets/x-room-cupboard.webp');
const seated = require('../../assets/room-props/x-attic-chair.png');
const standing = require('../../assets/room-props/x-attic-idle.png');

type Point = { x: number; y: number };
type Scene = 'rising' | 'out' | 'entering' | 'beside' | 'leaving' | 'empty' | 'returning';
const route: Record<Scene, { from: Point; to: Point; milliseconds: number }> = {
  rising: { from:chairFoot,to:chairFloor,milliseconds:490 },
  out: { from:chairFloor,to:{x:.94,y:.73},milliseconds:650 },
  entering: { from:{x:.12,y:.73},to:{x:.61,y:.77},milliseconds:1160 },
  beside: { from:{x:.61,y:.77},to:{x:.61,y:.77},milliseconds:0 },
  leaving: { from:{x:.61,y:.77},to:{x:.12,y:.73},milliseconds:1120 },
  empty: { from:{x:.12,y:.73},to:{x:.12,y:.73},milliseconds:0 },
  returning: { from:{x:.94,y:.73},to:chairFloor,milliseconds:650 },
};
export default function ConnectedRoomPreview({ account, start, reduceMotion, onBack, onInspectClue, clueReply, living }: {
  living?: RoomLiving; account: string; start: 'chair' | 'rug'; reduceMotion: boolean; onBack: () => void; onInspectClue?: () => void; clueReply?: string;
}) {
  const [scene,setScene]=useState<Scene>(start==='chair'?'rising':'out');
  const [open,setOpen]=useState(false);
  const [around,setAround]=useState(false);
  const [toolsOpen,setToolsOpen]=useState(false);
  const closeTools=useCallback(()=>setToolsOpen(false),[]);
  const [selected,setSelected]=useState<CupboardItem|null>(null);
  const [seen,setSeen]=useState<{key:string;ids:CupboardItem[]}|null>(null);
  const writes=useRef<{key:string;ids:CupboardItem[];job:Promise<void>}|null>(null);
  const seenKey='@lifequest/cupboard-seen/v1/'+account;
  useEffect(()=>{
    let active=true;
    void AsyncStorage.getItem(seenKey).then(raw=>{
      let parsed:unknown;
      try{parsed=JSON.parse(raw??'null');}catch{parsed=null;}
      const ids=Array.isArray(parsed)?cupboardItems.map(({ id })=>id).filter(id=>parsed.includes(id)):[];
      if(active)setSeen({key:seenKey,ids});
    }).catch(()=>{});
    return ()=>{active=false;};
  },[seenKey]);
  function inspect(id:CupboardItem){
    setSelected(id);
    if(seen?.key!==seenKey || seen.ids.includes(id))return;
    const prior=writes.current?.key===seenKey?writes.current:null;
    const ids=[...new Set([...(prior?.ids??seen.ids),id])];
    const job=(prior?.job??Promise.resolve()).catch(()=>{}).then(()=>AsyncStorage.setItem(seenKey,JSON.stringify(ids)));
    writes.current={key:seenKey,ids,job};
    void job.then(()=>{
      setSeen(previous=>previous?.key===seenKey?{key:seenKey,ids}:previous);
    }).catch(()=>{}).finally(()=>{if(writes.current?.job===job)writes.current=null;});
  }
  function closeCupboard(){setSelected(null);setOpen(false);}
  const [riseStanding,setRiseStanding]=useState(false);
  const [size,setSize]=useState({width:0,height:0});
  const exit=useRef(false);
  // Mount a new travel value for each leg. A completed 1 from the old
  // scene cannot flash X at the destination when the next room first draws.
  const progress=useMemo(()=>new Animated.Value(0),[scene]);
  const stride=useRef(new Animated.Value(0)).current;
  const backRef=useRef(onBack);
  backRef.current=onBack;
  const second = scene==='entering'||scene==='beside'||scene==='leaving'||scene==='empty';
  const walk = scene==='out'||scene==='entering'||scene==='leaving'||scene==='returning';
  const returning=scene==='leaving'||scene==='returning';
  const legSwing=walk&&!reduceMotion;
  const path=scene==='out'&&start==='rug'
    ? { ...route.out, from:rugFoot } : route[scene];

  useEffect(()=>{
    if(!size.width||!size.height)return;
    if(scene==='beside'||scene==='empty')return;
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
    // Switch poses on one frame. Cross-fading shows two faces and two bodies.
    const plantFeet = scene==='rising' ? setTimeout(()=>{if(alive)setRiseStanding(true);},220) : null;
    move.start(({finished})=>{if(finished)go();});
    return ()=>{alive=false;move.stop();if(plantFeet!==null)clearTimeout(plantFeet);};
  },[scene,reduceMotion,progress,size.width,size.height]);

  useEffect(()=>{
    if(scene!=='beside'||reduceMotion||open||around||toolsOpen)return;
    const timer=setTimeout(()=>setScene('leaving'),18_000);
    return ()=>clearTimeout(timer);
  },[scene,reduceMotion,open,around,toolsOpen]);

  useEffect(()=>{
    if(!legSwing)return;
    stride.setValue(0);
    const feet=Animated.loop(Animated.sequence([
      Animated.timing(stride,{toValue:1,duration:155,useNativeDriver:true,isInteraction:false}),
      Animated.timing(stride,{toValue:0,duration:155,useNativeDriver:true,isInteraction:false}),
    ]));
    feet.start();return ()=>feet.stop();
  },[legSwing,stride]);

  function back(){
    closeTools();
    if(scene==='beside'){exit.current=true; setOpen(false);setScene('leaving');}
    else if(scene==='empty'){setOpen(false);backRef.current();}
    else if(scene==='leaving'){exit.current=true; setOpen(false);}
    else if(scene!=='returning'){setOpen(false);backRef.current();}
  }
  const swipeBack=useRef(back);swipeBack.current=back;
  useEffect(()=>{
    if(Platform.OS!=='web'||typeof document==='undefined')return;
    const onKey=(event:KeyboardEvent)=>{
      if(event.defaultPrevented||event.key!=='Escape')return;
      event.preventDefault();
      if(toolsOpen)closeTools();
      else if(around)setAround(false);
      else if(selected)setSelected(null);
      else if(open)closeCupboard();
      else swipeBack.current();
    };
    document.addEventListener('keydown',onKey);
    return ()=>document.removeEventListener('keydown',onKey);
  },[open,selected,around,toolsOpen,closeTools]);
  const swipe=useRef(PanResponder.create({
    onMoveShouldSetPanResponder:(_,g)=>g.dx>32 && g.dx>Math.abs(g.dy)*1.6,
    onPanResponderRelease:(_,g)=>{if(g.dx>55)swipeBack.current();},
  })).current;
  const {dx,dy}=roomWalkDelta(size,path.from,path.to);
  const from=scene==='beside'||scene==='empty'||reduceMotion?path.to:path.from;
  const moving=!reduceMotion && route[scene].milliseconds>0;
  const direction=returning?-1:1;
  const box=standingActorBox(size,from,direction);
  const {width,height}=box;
  const seatedBox=chairActorBox(size);
  const rising=scene==='rising'&&!reduceMotion;
  const showSeated=rising&&!riseStanding;
  const toggle=(label:string,fn:()=>void,disabled=false)=><Pressable accessibilityRole="button" style={styles.button} onPress={fn} disabled={disabled}>
    <Text style={styles.label}>{label}</Text>
  </Pressable>;
  const status=scene==='beside'?'X is standing beside the cupboard.'
    : scene==='leaving'?'X is heading back to his chair.'
    : scene==='empty'?'X has gone back to his chair. You can still look inside.'
    : scene==='rising'?'X is getting up from the chair.':'X is walking.';
  // Separate the original lower legs only below the coat. Translate a lifted
  // foot by a few source pixels; never rotate clipped halves of the torso.
  const leg=(index:0|1)=>{
    const cut=width*48/80;
    const split=height*80/112;
    const lift=stride.interpolate({inputRange:[0,1],outputRange:index===0?[0,-height*3/112]:[-height*3/112,0]});
    const shift=stride.interpolate({inputRange:[0,1],outputRange:index===0?[-width*2/80,width*2/80]:[width*2/80,-width*2/80]});
    return <Animated.View key={index} style={{position:'absolute',left:index===0?0:cut,top:split,
      width:index===0?cut:width-cut,height:height-split,overflow:'hidden',transform:[{translateY:lift},{translateX:shift}]}}>
      <Image source={standing} resizeMode="stretch" accessible={false} style={{position:'absolute',left:index===0?0:-cut,top:-split,width,height}}/>
    </Animated.View>;
  };
  const [acted,setActed]=useState(false);
  if(around&&living)return <View style={styles.root}>
    <RoomLivingPanel side="cupboard" {...living} onAction={living.interact} onClose={()=>setAround(false)}/>
  </View>;
  return <View style={styles.root} onLayout={e=>setSize(e.nativeEvent.layout)} {...(!around && !toolsOpen ? swipe.panHandlers : {})}>
    <Image source={second?cupboardSide:chairSide} style={styles.full} resizeMode="stretch" accessible={false}/>
    {living?.ready && <RoomAtmosphereOverlay state={living.state} side={second?'cupboard':'chair'} localDay={living.localDay}/>}
    {showSeated&&width>0&&<Image source={seated} resizeMode="stretch" accessible accessibilityRole="image" accessibilityLabel={status} style={{position:'absolute',zIndex:2,...seatedBox}}/>}
    {!showSeated&&scene!=='empty'&&width>0&&<Animated.View accessible accessibilityRole="image" accessibilityLabel={status} pointerEvents="none"
      style={{position:'absolute',zIndex:2,...box,
        transform:[{translateX:moving?progress.interpolate({inputRange:[0,1],outputRange:[0,dx]}):0},
          {translateY:moving?progress.interpolate({inputRange:[0,1],outputRange:[0,dy]}):0}]}}>
      <View style={{flex:1,transform:[{scaleX:direction}]}}>
        {legSwing?<><View style={{height:height*80/112,overflow:'hidden'}}>
          <Image source={standing} resizeMode="stretch" accessible={false} style={{width,height}}/>
        </View>{leg(0)}{leg(1)}</>:
          <Image source={standing} resizeMode="stretch" style={styles.full} accessible={false}/>}
      </View>
    </Animated.View>}
    {!toolsOpen && <View style={styles.header}>
      {toggle('‹ Chair side',back,scene==='returning')}
      {(scene==='beside'||scene==='empty')&&!open&&<Pressable accessibilityRole="button" accessibilityLabel="More room actions"
        accessibilityState={{expanded:false}} testID="room-actions-toggle" style={[styles.button,styles.more]} onPress={()=>setToolsOpen(true)}>
        <Text style={styles.label}>⋯</Text>
      </Pressable>}
    </View>}
    {second&&(scene==='beside'||scene==='empty')&&!open&&!toolsOpen&&living?.ready&&
      <RoomFurnitureProps side="cupboard" living={living} onAction={action=>{living.interact(action);setActed(true);}}/>}
    {second&&scene!=='entering'&&!open&&!toolsOpen&&<Pressable accessibilityRole="button" accessibilityLabel="Open cupboard"
      style={styles.hotspot} onPress={()=>{setOpen(true);onInspectClue?.();}}>
      <View style={styles.cupboardMark}/>
    </Pressable>}
    {second&&open&&<CupboardInterior selected={selected}
      seen={seen?.key===seenKey?seen.ids:[]} width={size.width} height={size.height}
      onInspect={id=>selected===id?setSelected(null):inspect(id)} onClose={closeCupboard} clueReply={clueReply}/>}
    {!toolsOpen&&(!open&&(scene!=='beside'&&scene!=='empty'||acted))&&<View style={styles.footer} pointerEvents="none">
      <Text accessibilityLiveRegion="polite" style={styles.badge}>{acted&&(scene==='beside'||scene==='empty')&&living?.line ? living.line : status}</Text>
    </View>}
    {toolsOpen&&<RoomToolsMenu onClose={closeTools} maxHeight={Math.min(300,Math.max(180,size.height-28))} tools={[
      {label:'Open cupboard',run:()=>{closeTools();setOpen(true);onInspectClue?.();}},
      ...(living?.ready?[{label:'Furniture',run:()=>{closeTools();setAround(true);}}]:[]),
      ...(scene==='beside'?[{label:'Let X go back',run:()=>{closeTools();setScene('leaving');}}]:[]),
    ]}/>}
  </View>;
}

const styles=StyleSheet.create({
  root:{position:'absolute',top:0,bottom:0,left:0,right:0,zIndex:20,overflow:'hidden',backgroundColor:worldPalette.dusk},
  full:{width:'100%',height:'100%',position:'absolute',left:0,top:0},
  header:{position:'absolute',zIndex:4,top:10,left:10,right:10,flexDirection:'row',alignItems:'center',justifyContent:'space-between'},
  button:{backgroundColor:worldPalette.panel,borderColor:'#a18c6f',borderWidth:1,borderRadius:9,
    paddingHorizontal:11,paddingVertical:7,minHeight:44,justifyContent:'center'},
  more:{minWidth:44,alignItems:'center'},
  label:{color:worldPalette.cream,fontSize:14,fontWeight:'700'},
  badge:{color:worldPalette.cream,fontSize:13,backgroundColor:'#1b272df0',padding:7,borderRadius:6,textAlign:'center'},
  cupboardMark:{width:9,height:9,borderRadius:5,backgroundColor:'#d8be83de',borderColor:'#534436',borderWidth:1},
  hotspot:{position:'absolute',zIndex:3,left:'28%',top:'34%',width:'20%',height:'18%',minHeight:44,minWidth:44,alignItems:'center',justifyContent:'center'},footer:{position:'absolute',zIndex:4,left:10,right:10,bottom:16,
    alignItems:'center',gap:8},
});
