import { useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Animated, Image, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { chairActorBox, chairFloor, chairFoot, rugFoot, roomWalkDelta, standingActorBox } from '@foundation/core';
import { worldPalette } from '../theme/worldPalette';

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
const contents = [
  ['coat','Old olive coat','His usual one.','The cuff is shiny where he rubs it while thinking.'],
  ['scarf','Folded scarf','Patched near the end.','Two slightly crooked stitches. He fixed it himself.'],
  ['blanket','Spare blanket','Kept for cold evenings.','“Take it if you’re cold. Just leave me one corner.” — X'],
] as const;

// Design-review only. It deliberately has no wallet or unlock rules of its own.
type ItemId = typeof contents[number][0];

export default function ConnectedRoomPreview({ account, start, reduceMotion, onBack, onInspectClue, clueReply }: {
  account: string; start: 'chair' | 'rug'; reduceMotion: boolean; onBack: () => void; onInspectClue?: () => void; clueReply?: string;
}) {
  const [scene,setScene]=useState<Scene>(start==='chair'?'rising':'out');
  const [open,setOpen]=useState(false);
  const [selected,setSelected]=useState<ItemId|null>(null);
  const [seen,setSeen]=useState<{key:string;ids:ItemId[]}|null>(null);
  const writes=useRef<{key:string;ids:ItemId[];job:Promise<void>}|null>(null);
  const seenKey='@lifequest/cupboard-seen/v1/'+account;
  useEffect(()=>{
    let active=true;
    void AsyncStorage.getItem(seenKey).then(raw=>{
      let parsed:unknown;
      try{parsed=JSON.parse(raw??'null');}catch{parsed=null;}
      const ids=Array.isArray(parsed)?contents.map(([id])=>id).filter(id=>parsed.includes(id)):[];
      if(active)setSeen({key:seenKey,ids});
    }).catch(()=>{});
    return ()=>{active=false;};
  },[seenKey]);
  function inspect(id:ItemId){
    setSelected(id);
    if(seen?.key!==seenKey)return;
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
  const progress=useRef(new Animated.Value(0)).current;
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
    if(scene==='beside'){
      if (reduceMotion) return;
      const timer=setTimeout(()=>setScene('leaving'),18_000);
      return ()=>clearTimeout(timer);
    }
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
    // Switch poses on one frame. Cross-fading shows two faces and two bodies.
    const plantFeet = scene==='rising' ? setTimeout(()=>{if(alive)setRiseStanding(true);},220) : null;
    move.start(({finished})=>{if(finished)go();});
    return ()=>{alive=false;move.stop();if(plantFeet!==null)clearTimeout(plantFeet);};
  },[scene,reduceMotion,progress,size.width,size.height]);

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
      if(selected)setSelected(null);
      else if(open)closeCupboard();
      else swipeBack.current();
    };
    document.addEventListener('keydown',onKey);
    return ()=>document.removeEventListener('keydown',onKey);
  },[open,selected]);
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
  return <View style={styles.root} onLayout={e=>setSize(e.nativeEvent.layout)} {...swipe.panHandlers}>
    <Image source={second?cupboardSide:chairSide} style={styles.full} resizeMode="stretch" accessible={false}/>
    {showSeated&&width>0&&<Image source={seated} resizeMode="stretch" accessible accessibilityRole="image" accessibilityLabel={status} style={{position:'absolute',...seatedBox}}/>}
    {!showSeated&&scene!=='empty'&&width>0&&<Animated.View accessible accessibilityRole="image" accessibilityLabel={status} pointerEvents="none"
      style={{position:'absolute',...box,
        transform:[{translateX:moving?progress.interpolate({inputRange:[0,1],outputRange:[0,dx]}):0},
          {translateY:moving?progress.interpolate({inputRange:[0,1],outputRange:[0,dy]}):0}]}}>
      <View style={{flex:1,transform:[{scaleX:direction}]}}>
        {legSwing?<><View style={{height:height*80/112,overflow:'hidden'}}>
          <Image source={standing} resizeMode="stretch" accessible={false} style={{width,height}}/>
        </View>{leg(0)}{leg(1)}</>:
          <Image source={standing} resizeMode="stretch" style={styles.full} accessible={false}/>}
      </View>
    </Animated.View>}
    <View style={styles.header}>
      {toggle('‹ Chair side',back,scene==='returning')}
      <Text style={styles.badge}>Room preview</Text>
    </View>
    {second&&scene!=='entering'&&!open&&<View style={styles.hotspot}>{toggle('Open cupboard',()=>{setOpen(true);onInspectClue?.();})}</View>}
    {second&&open&&<View style={styles.panel} accessibilityLabel="Inside X’s cupboard">
      <View style={styles.row}><Text accessibilityRole="header" style={styles.heading}>X’s cupboard</Text>
        {toggle('Close cupboard',closeCupboard)}</View>
      {!!clueReply && <Text accessibilityLiveRegion="polite" style={styles.note}>{clueReply}</Text>}
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.items}>
        {contents.map(([id,name,note,detail])=>{
          const expanded=selected===id;
          const familiar=seen?.key===seenKey&&seen.ids.includes(id);
          return <View style={styles.item} key={id}>
            <Pressable accessibilityRole="button" accessibilityLabel={name}
              accessibilityState={{expanded}} style={styles.inspect} onPress={()=>expanded?setSelected(null):inspect(id)}>
              <View style={styles.inspectCopy}><Text style={styles.label}>{name}</Text><Text style={styles.note}>{note}</Text></View>
              <Text style={styles.marker}>{expanded?'−':familiar?'Seen ›':'›'}</Text>
            </Pressable>
            {expanded&&<Text accessibilityLiveRegion="polite" style={styles.detail}>{detail}</Text>}
          </View>;
        })}
      </ScrollView>
    </View>}
    <View style={styles.footer} pointerEvents="box-none">
      {scene==='beside'&&toggle('X heads back',()=>setScene('leaving'))}
      <Text accessibilityLiveRegion="polite" style={styles.badge}>{status}</Text>
    </View>
  </View>;
}

const styles=StyleSheet.create({
  root:{position:'absolute',top:0,bottom:0,left:0,right:0,zIndex:20,overflow:'hidden',backgroundColor:worldPalette.dusk},
  full:{width:'100%',height:'100%',position:'absolute',left:0,top:0},
  header:{position:'absolute',top:10,left:10,right:10,flexDirection:'row',alignItems:'center',justifyContent:'space-between'},
  button:{backgroundColor:worldPalette.panel,borderColor:'#a18c6f',borderWidth:1,borderRadius:9,
    paddingHorizontal:11,paddingVertical:7,minHeight:44,justifyContent:'center'},
  label:{color:worldPalette.cream,fontSize:14,fontWeight:'700'},
  badge:{color:worldPalette.cream,fontSize:13,backgroundColor:'#1b272df0',padding:7,borderRadius:6,textAlign:'center'},
  hotspot:{position:'absolute',left:'35%',top:'42%'},footer:{position:'absolute',left:10,right:10,bottom:16,
    alignItems:'center',gap:8},
  panel:{position:'absolute',left:'8%',right:'8%',top:'19%',maxHeight:'63%',padding:12,gap:8,backgroundColor:'#332219f7',borderWidth:2,
    borderColor:'#9f7850',borderRadius:9},
  row:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:6},
  heading:{fontSize:17,fontWeight:'800',color:worldPalette.cream,flexShrink:1},
  items:{gap:8},
  item:{padding:7,borderRadius:5,backgroundColor:'#241a14'},
  note:{color:'#e4c7a2',fontSize:14},
  inspect:{minHeight:44,flexDirection:'row',alignItems:'center',gap:6,justifyContent:'space-between'},
  inspectCopy:{flexShrink:1},
  marker:{color:'#e9c47c',fontSize:12,fontWeight:'700'},
  detail:{color:worldPalette.cream,fontSize:14,lineHeight:20,borderTopColor:'#624635',borderTopWidth:1,
    paddingBottom:4,paddingTop:7,marginTop:1},
});
