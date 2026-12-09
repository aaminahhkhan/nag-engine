import { useEffect, useRef, useState, type ComponentRef, type RefObject } from 'react';
import { Animated, Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { roomHandRevealBox, type Hand, type RpsRound } from '@foundation/core';
import type { RoomGameStore } from '../lib/useRoomGames';
import { worldPalette as c } from '../theme/worldPalette';

export type WorldProps={
  onClose:()=>void;
  panelRef:RefObject<ComponentRef<typeof View>|null>;
  reduceMotion:boolean;
};
const hands=['rock','paper','scissors'] as const;
const handImages={
  rock:require('../../assets/room-props/hand-rock.png'),
  paper:require('../../assets/room-props/hand-paper.png'),
  scissors:require('../../assets/room-props/hand-scissors.png'),
};
const starArt=require('../../assets/room-moments/paper-star.png');
const patterns=[{x:'16%',y:'23%'},{x:'31%',y:'26%'},{x:'28%',y:'17%'},{x:'19%',y:'35%'}] as const;
const roundMs=25_000;
const starLife=1_650;
const bestWrites=new Map<string,Promise<void>>();

export function WorldButton({title,press,disabled,main}:{
  title:string;press:()=>void;disabled?:boolean;main?:boolean;
}) {
  return <Pressable accessibilityRole="button" accessibilityState={{disabled}} disabled={disabled} onPress={press}
    style={({pressed})=>[styles.button,main && styles.primary,disabled&&styles.disabled,pressed&&styles.pressed]}>
    <Text style={[styles.buttonText,main&&styles.primaryText]}>{title}</Text>
  </Pressable>;
}
export function WorldScene({children,title,onClose,panelRef}:WorldProps&{title:string;children:React.ReactNode}) {
  return <View testID="world-game-scene" ref={panelRef} style={styles.scene} pointerEvents="box-none"
    accessibilityViewIsModal onAccessibilityEscape={onClose} accessibilityLabel={title}
    role={Platform.OS==='web'?'dialog':undefined} aria-modal={Platform.OS==='web'?true:undefined}
    tabIndex={Platform.OS==='web'?-1:undefined}>
    {children}
    <View style={styles.header}>
      <Text accessibilityRole="header" style={styles.title}>{title}</Text>
      <WorldButton title="Done" press={onClose}/>
    </View>
  </View>;
}

export function RoomHandGame({store,reduceMotion,onClose,panelRef,onWatching,roomSize,pose,warning}:WorldProps&{
  store:RoomGameStore;onWatching:(watching:boolean)=>void;
  roomSize:{width:number;height:number};pose:'chair'|'rug';warning:boolean;
}) {
  const [beat,setBeat]=useState(0);
  const [chosen,setChosen]=useState<Hand|null>(null);
  const [round,setRound]=useState<RpsRound|null>(null);
  const locked=useRef(false);
  const play=useRef(store.play);play.current=store.play;
  const score=store.data?.score;
  useEffect(()=>{
    if(!chosen)return;
    if(reduceMotion){
      setRound(play.current(chosen));setChosen(null);locked.current=false;return;
    }
    onWatching(true);
    const timings=[
      setTimeout(()=>setBeat(2),260),setTimeout(()=>setBeat(3),500),
      setTimeout(()=>{
        setRound(play.current(chosen));
        locked.current=false;
        setChosen(null);setBeat(0);
      },760),
    ];
    return()=>{timings.forEach(clearTimeout);onWatching(false);};
  },[chosen,reduceMotion,onWatching]);
  function choose(hand:Hand) {
    if(locked.current||!store.ready)return;
    locked.current=true;setRound(null);setBeat(1);setChosen(hand);
  }
  const xHand=roomHandRevealBox(roomSize,pose,warning);
  const status=round ? `You: ${round.player} · X: ${round.x} · ${round.result==='win'?'You won':round.result==='lose'?'X won':'Draw'}` : 'Pick a hand. X will show his at the same time.';
  return <WorldScene title="Rock, paper, scissors" onClose={onClose} panelRef={panelRef} reduceMotion={reduceMotion}>
    <View pointerEvents="none" style={styles.speech}>
      <Text style={styles.speechText} accessibilityLiveRegion="polite">
        {chosen ? ['','“One…”','“Two…”','“Three!”'][beat] : round ? `“${round.xLine}”` : '“Hands ready?”'}
      </Text>
    </View>
    {round && <View style={styles.scene} pointerEvents="none">
      <View testID="x-revealed-hand" style={[styles.xHand,{left:xHand.left,top:xHand.top}]}>
        <Image source={handImages[round.x]} style={{width:xHand.size,height:xHand.size*.93,transform:[{scaleX:pose==='chair'?-1:1},{rotate:pose==='chair'?'9deg':'-9deg'}]}} resizeMode="contain" accessible={false}/>
        <Text style={styles.tag}>X</Text>
      </View>
      <View testID="player-revealed-hand" style={styles.playerHand}>
        <Image source={handImages[round.player]} style={styles.playerArt} resizeMode="contain" accessible={false}/>
        <Text style={styles.tag}>You</Text>
      </View>
    </View>}
    <View style={styles.hud}>
      <Text style={styles.copy} accessibilityLiveRegion="polite">{chosen?'Wait for three…':status}</Text>
      <View style={styles.row}>
        {hands.map(hand=><Pressable key={hand} accessibilityRole="button"
          accessibilityLabel={hand[0].toUpperCase()+hand.slice(1)} accessibilityState={{disabled:!!chosen||!store.ready}}
          disabled={!!chosen||!store.ready} onPress={()=>choose(hand)} style={[styles.handPick,!!chosen&&styles.disabled]}>
          <Image source={handImages[hand]} style={styles.pickArt} resizeMode="contain" accessible={false}/>
          <Text style={styles.buttonText}>{hand[0].toUpperCase()+hand.slice(1)}</Text>
        </Pressable>)}
      </View>
      {!!score&&<Text style={styles.score}>You {score.wins} · X {score.losses} · Draws {score.draws}</Text>}
      {!!store.error&&<Text style={styles.copy}>{store.error}</Text>}
    </View>
  </WorldScene>;
}
export function RoomWindowStars({ownerKey,reduceMotion,onClose,panelRef}:WorldProps&{ownerKey:string}) {
  const [state,setState]=useState<'ready'|'playing'|'finished'>('ready');
  const [seconds,setSeconds]=useState(25);
  const [score,setScore]=useState(0);
  const [best,setBest]=useState(0);
  const [ready,setReady]=useState(false);
  const [error,setError]=useState('');
  const [star,setStar]=useState(0);
  const roundEnd=useRef(0);
  const landed=useRef(0);
  const caught=useRef<number|null>(null);
  const sequence=useRef(0);
  const fall=useRef(new Animated.Value(0)).current;
  const area=useRef(560);
  const key='@lifequest/falling-stars/v1/'+ownerKey;
  useEffect(()=>{
    let live=true;
    setReady(false);
    void (bestWrites.get(key)??Promise.resolve()).catch(()=>{}).then(()=>AsyncStorage.getItem(key)).then(raw=>{
      if(!live)return;
      const value=Number(raw);
      setBest(Number.isSafeInteger(value)&&value>=0?value:0);setReady(true);
    }).catch(()=>{if(live)setError('Your best score couldn’t load.');});
    return()=>{live=false;};
  },[key]);
  useEffect(()=>{
    if(state!=='playing')return;
    const timer=setInterval(()=>{
      const left=Math.max(0,Math.ceil((roundEnd.current-Date.now())/1000));
      setSeconds(left);
      if(left===0){setState('finished');return;}
      if(Date.now()>=landed.current)spawn();
    },100);
    return()=>clearInterval(timer);
  },[state]);
  useEffect(()=>{
    if(state!=='playing')return;
    fall.setValue(0);
    if(reduceMotion)return;
    const drift=Animated.timing(fall,{toValue:1,duration:starLife,useNativeDriver:true,isInteraction:false});
    drift.start();return()=>drift.stop();
  },[fall,star,state,reduceMotion]);
  useEffect(()=>{
    if(state!=='finished'||score<=best)return;
    setBest(score);
    const saved=(bestWrites.get(key)??Promise.resolve()).catch(()=>{}).then(()=>AsyncStorage.setItem(key,String(score)));
    bestWrites.set(key,saved);
    void saved.catch(()=>setError('Your best score couldn’t save on this device.'))
      .finally(()=>{if(bestWrites.get(key)===saved)bestWrites.delete(key);});
  },[state,score,best,key]);
  function spawn(){
    landed.current=Date.now()+starLife;
    const id=++sequence.current;setStar(id);
  }
  function start(){
    if(!ready)return;
    setScore(0);setSeconds(25);
    roundEnd.current=Date.now()+roundMs;
    spawn();setState('playing');
  }
  function catchStar(){
    if(state!=='playing'||Date.now()>=roundEnd.current||Date.now()>=landed.current||caught.current===star)return;
    caught.current=star;setScore(count=>count+1);spawn();
  }
  const spot=reduceMotion?patterns[3]:patterns[(star-1+patterns.length)%patterns.length];
  return <WorldScene title="Stars at the window" onClose={onClose} panelRef={panelRef} reduceMotion={reduceMotion}>
    <View style={styles.starField} pointerEvents="box-none" onLayout={event=>{area.current=event.nativeEvent.layout.height;}}>
      {state==='playing'&&<Animated.View style={[styles.starAnchor,{left:spot.x,top:spot.y,transform:[
        {translateX:-23},{translateY:reduceMotion?0:fall.interpolate({inputRange:[0,1],outputRange:[0,area.current*.25]})},
      ]}]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Catch glowing star" onPress={catchStar} style={styles.starTouch}>
          <View pointerEvents="none" style={styles.glow}/>
          <Image source={starArt} style={styles.starImage} accessible={false} resizeMode="contain"/>
        </Pressable>
      </Animated.View>}
    </View>
    <View style={styles.speech} pointerEvents="none">
      <Text style={styles.speechText}>
        {state==='ready'?'“Over by the window. See them?”':state==='finished'?'“That last one nearly landed in my tea.”':'“There’s one!”'}
      </Text>
    </View>
    <View style={styles.hud}>
      <Text style={styles.copy}>{state==='ready'?'Catch the stars as they fall past the window.':state==='finished'?'The sky’s gone quiet.':'Tap the glowing star before it reaches the desk.'}</Text>
      <Text style={styles.score} accessibilityLiveRegion="none">Caught {score} · {seconds}s · Best {best}</Text>
      {state!=='playing' ? <WorldButton title={state==='ready'?'Start catching':'Play again'} press={start} disabled={!ready} main/>
        : <WorldButton title="Finish round" press={()=>{setState('finished');setSeconds(0);}}/>}
      {!!error&&<Text style={styles.copy}>{error}</Text>}
    </View>
  </WorldScene>;
}

const styles=StyleSheet.create({
  scene:{position:'absolute',top:0,left:0,right:0,bottom:0,zIndex:8},
  header:{position:'absolute',left:10,right:10,top:9,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:6,zIndex:10},
  title:{fontSize:16,color:c.cream,fontWeight:'800',backgroundColor:'#1c2428ed',borderRadius:6,padding:9,flexShrink:1},
  hud:{position:'absolute',left:10,right:10,bottom:8,padding:8,gap:6,borderRadius:8,borderWidth:1,borderColor:'#9d825f',backgroundColor:'#17262ef5'},
  speech:{position:'absolute',left:'36%',right:'20%',top:'40%',backgroundColor:'#f3e2c4',borderWidth:1,
    borderColor:'#5a4235',borderRadius:7,padding:6,zIndex:10},
  speechText:{fontSize:14,color:'#3a2b23',fontWeight:'700'},
  row:{flexDirection:'row',gap:5,flexWrap:'wrap'},
  copy:{fontSize:13,lineHeight:18,color:c.cream},
  score:{fontSize:13,color:c.amber,fontWeight:'800'},
  button:{minHeight:44,alignSelf:'flex-start',paddingHorizontal:10,justifyContent:'center',backgroundColor:c.panel,
    borderWidth:1,borderColor:'#a08465',borderRadius:7},
  buttonText:{color:c.cream,fontSize:13,fontWeight:'800'},
  primary:{backgroundColor:c.amber},
  primaryText:{color:c.ink},
  disabled:{opacity:.55},
  pressed:{opacity:.72},
  handPick:{width:74,minHeight:54,justifyContent:'center',alignItems:'center',gap:2,backgroundColor:c.panel,
    borderWidth:1,borderColor:'#977b5c',borderRadius:7},
  pickArt:{width:26,height:22},
  xHand:{position:'absolute',alignItems:'center'},
  playerHand:{position:'absolute',left:'35%',top:'72%',alignItems:'center'},
  playerArt:{width:43,height:40,transform:[{rotate:'20deg'}]},
  tag:{fontWeight:'800',fontSize:11,color:c.amber,backgroundColor:'#302720e8',paddingHorizontal:4,borderRadius:4},
  starField:{position:'absolute',top:0,bottom:0,right:0,left:0,zIndex:9},
  starAnchor:{position:'absolute'},
  starTouch:{height:48,width:48,justifyContent:'center',alignItems:'center'},
  glow:{width:36,height:36,borderRadius:20,backgroundColor:'#ffeebd40',position:'absolute'},
  starImage:{width:27,height:27},
});
