import { useEffect, useRef, useState } from 'react';
import { Animated, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { PUZZLE_BOX_HINTS, chairActorBox, chairFloor, rugFoot, standingActorBox } from '@foundation/core';
import type { RoomGameStore } from '../lib/useRoomGames';
import { WorldButton, WorldScene, type WorldProps } from './RoomWorldGames';

const boxShut = require('../../assets/room-props/puzzle-box-shut.png');
const boxOpen = require('../../assets/room-props/puzzle-box-open.png');
const kettle = require('../../assets/room-props/tea-kettle.png');
const cup = require('../../assets/room-props/tea-cup.png');
const teaTable = require('../../assets/room-props/attic-tea-table.png');
const standingX = require('../../assets/room-props/x-attic-idle.png');
const chairX = require('../../assets/room-props/x-attic-chair.png');
const snacks = require('../../assets/room-props/tea-snacks.png');
const symbols = [['●','◔','◐','◕'],['○','◔','◑','●'],['·','✧','✦','✶']] as const;

export function DeskPuzzleProp({onPress}:{onPress:()=>void}) {
  // The original room painting already has the little wooden chest.
  return <Pressable accessibilityRole="button" accessibilityLabel="Inspect the puzzle box on the desk"
    testID="desk-puzzle-prop" onPress={onPress} style={styles.deskBox}>
    <View pointerEvents="none" style={styles.marker}><Text style={styles.markerText}>✦</Text></View>
  </Pressable>;
}
export function TeaTableProp({onPress}:{onPress:()=>void}) {
  return <Pressable accessibilityRole="button" accessibilityLabel="Kettle on the side table"
    testID="side-table-kettle" onPress={onPress} style={styles.tableProp}>
    <Image source={kettle} accessible={false} resizeMode="contain" style={styles.picture}/>
  </Pressable>;
}

export function RoomPuzzleBox({store, ...world}:WorldProps & {store:RoomGameStore}) {
  const [hint,setHint] = useState<number|null>(null);
  const puzzle = store.data?.puzzle;
  const approach = useRef(new Animated.Value(world.reduceMotion?1:0)).current;
  useEffect(()=>{
    if(world.reduceMotion){approach.setValue(1);return;}
    const anim=Animated.timing(approach,{toValue:1,duration:240,useNativeDriver:true});
    anim.start();
    return ()=>anim.stop();
  },[approach,world.reduceMotion]);
  return <WorldScene title="X’s puzzle box" {...world}>
    <View pointerEvents="none" style={styles.roomShadow}/>
    <Animated.View style={[styles.boxCloseup,{transform:[
      {translateX:approach.interpolate({inputRange:[0,1],outputRange:[-90,0]})},
      {scale:approach.interpolate({inputRange:[0,1],outputRange:[0.18,1]})},
    ]}]}>
      <Image testID={puzzle?.opened?'puzzle-lid-open':'puzzle-lid-shut'} source={puzzle?.opened?boxOpen:boxShut}
        accessible={false} resizeMode="stretch" style={styles.picture}/>
      {puzzle && !puzzle.opened && <>
        <Pressable accessibilityRole="button" accessibilityLabel="Read the marks on the lid"
          onPress={()=>setHint(v=>v===null?0:(v+1)%3)} style={styles.lidTarget}/>
        <View style={styles.dials}>
          {puzzle.dials.map((dial,i)=><Pressable key={i} accessibilityRole="button"
            accessibilityLabel={`Dial ${i+1}, position ${dial}`} onPress={()=>store.rotate(i as 0|1|2)} style={styles.dial}>
            <Text style={styles.symbol}>{symbols[i][dial]}</Text>
          </Pressable>)}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Lift the brass latch"
          onPress={()=>{setHint(null);store.open();}} style={styles.latch}><View style={styles.latchHighlight}/></Pressable>
      </>}
    </Animated.View>
    <View style={styles.note}>
      <Text accessibilityLiveRegion="polite" style={styles.line}>{store.error || (!puzzle
        ? 'Opening your puzzle box…' : puzzle.opened
          ? 'The latch clicks. A brass star! It’s now in your keepsakes.'
          : hint!==null ? `Mark ${hint+1}: ${PUZZLE_BOX_HINTS[hint]}`
            : puzzle.attempts ? 'Still locked. The dials stay where you left them.'
              : '“It’s not stuck. See those marks on the lid?”')}</Text>
      {puzzle && !puzzle.opened && <View style={styles.row}>
        <WorldButton title="Read a clue" press={()=>setHint(v=>v===null?0:(v+1)%3)}/>
        <WorldButton title="Try latch" press={()=>{setHint(null);store.open();}}/>
      </View>}
    </View>
  </WorldScene>;
}

type Choice='tea'|'snack';
type Memory={sessions:number;lastServed:Choice|null};
const empty:Memory={sessions:0,lastServed:null};
const writes=new Map<string,Promise<void>>();
function decode(raw:string|null):Memory {
  try {
    const m=JSON.parse(raw??'null');
    return m && Number.isSafeInteger(m.sessions) && m.sessions>=0 &&
      (m.lastServed===null||m.lastServed==='tea'||m.lastServed==='snack')?m:empty;
  } catch{return empty;}
}
const greetings={
  tea:['“Grab the other cup. This one’s mine.”','“Tea again? Hang on, let me move my book.”'],
  snack:['“You take the good one. I already broke mine.”','“I thought I heard someone in the biscuit tin.”'],
};

export function RoomTea({ownerKey,roomSize,pose,onSeated,...world}:WorldProps & {
  ownerKey:string;roomSize:{width:number;height:number};pose:'chair'|'rug';onSeated:()=>void;
}) {
  const [choice,setChoice]=useState<Choice>('tea');
  const [phase,setPhase]=useState<'choose'|'pulling'|'served'|'sharing'|'finished'>('choose');
  const [memory,setMemory]=useState<Memory|null>(null);
  const [error,setError]=useState('');
  const [quiet,setQuiet]=useState(false);
  const finished=useRef(false);
  const mounted=useRef(true);
  const steam=useRef(new Animated.Value(0)).current;
  const travel=useRef(new Animated.Value(0)).current;
  const animation=useRef<Animated.CompositeAnimation|null>(null);
  const locked=useRef(false);
  const firstFoot=useRef(pose==='chair'?chairFloor:rugFoot).current;
  useEffect(()=>()=>animation.current?.stop(),[]);
  const key='@lifequest/tea-with-x/v1/'+ownerKey;
  useEffect(()=>{
    mounted.current=true;
    let active=true;
    void (async()=>{
      await writes.get(key)?.catch(()=>{});
      const saved=decode(await AsyncStorage.getItem(key));
      if(active)setMemory(saved);
    })().catch(()=>{if(active)setError('Couldn’t load shared moments on this device.');});
    return ()=>{active=false;mounted.current=false;};
  },[key]);
  const steaming=choice==='tea'&&(phase==='served'||phase==='sharing');
  useEffect(()=>{
    steam.setValue(0);
    if(!steaming||world.reduceMotion)return;
    const loop=Animated.loop(Animated.timing(steam,{toValue:1,duration:1150,useNativeDriver:true,isInteraction:false}));
    loop.start();return ()=>loop.stop();
  },[steam,steaming,world.reduceMotion]);
  function finish() {
    if(!memory||finished.current)return;
    finished.current=true;
    const next={sessions:memory.sessions+1,lastServed:choice};
    const write=AsyncStorage.setItem(key,JSON.stringify(next));
    writes.set(key,write);
    setPhase('finished');
    void write.then(()=>{if(mounted.current)setMemory(next);},()=>{if(mounted.current)setError('This moment couldn’t be saved.');})
      .finally(()=>{if(writes.get(key)===write)writes.delete(key);});
  }
  const served=phase==='served'||phase==='sharing'||phase==='finished';
  const moving=phase==='pulling';
  const width=Math.min(125,roomSize.width*.31,roomSize.height*.24);
  const height=width*60/86;
  const tableEnd={x:roomSize.width*.61,y:roomSize.height*.783};
  const start={x:roomSize.width*.41,y:roomSize.height*.666};
  const first=standingActorBox(roomSize,firstFoot);
  const seated=chairActorBox(roomSize);
  function serve(next:Choice){
    if(!memory||locked.current)return;
    locked.current=true;
    setChoice(next);
    if(world.reduceMotion){onSeated();setPhase('served');return;}
    travel.setValue(0);
    setPhase('pulling');
    const run=Animated.timing(travel,{toValue:1,duration:1960,useNativeDriver:true,isInteraction:false});
    animation.current=run;
    run.start(({finished})=>{if(finished&&mounted.current){onSeated();setPhase('served');}});
  }
  const actorOffset=(axis:'x'|'y')=>{
    const n=axis==='x'?roomSize.width:roomSize.height;
    return travel.interpolate({inputRange:[0,.32,.74,1],outputRange:[
      0,(axis==='x'?.47:.71)*n-firstFoot[axis]*n,
      (axis==='x'?.69:.76)*n-firstFoot[axis]*n,
      (axis==='x'?chairFloor.x:chairFloor.y)*n-firstFoot[axis]*n,
    ]});
  };
  const servingArt=choice==='tea'?cup:snacks;
  return <WorldScene title="Tea with X" {...world}>
    {!moving && <Image source={phase==='choose'&&pose==='rug'?standingX:chairX} accessible accessibilityLabel="X"
      resizeMode="stretch" style={[styles.teaActor,phase==='choose'&&pose==='rug'?first:seated]}/>}
    {moving && <Animated.View pointerEvents="none" testID="x-fetching-tea-table" style={[styles.teaActor,first,
      {transform:[{translateX:actorOffset('x')},{translateY:actorOffset('y')}]}]}>
      <Image source={standingX} accessible accessibilityLabel="X is bringing the table over" resizeMode="stretch" style={styles.picture}/>
    </Animated.View>}
    {phase==='choose' && <TeaTableProp onPress={()=>serve('tea')}/>}
    {(moving||served) && <Animated.View testID="tea-table-in-room" style={[styles.teaTable,
      {width,height,left:tableEnd.x-width/2,top:tableEnd.y-height,opacity:moving
        ?travel.interpolate({inputRange:[0,.31,.42,1],outputRange:[0,0,1,1]}):1,
      transform:moving?[
        {translateX:travel.interpolate({inputRange:[0,.32,.75,1],outputRange:[start.x-tableEnd.x,start.x-tableEnd.x,0,0]})},
        {translateY:travel.interpolate({inputRange:[0,.32,.75,1],outputRange:[start.y-tableEnd.y,start.y-tableEnd.y,0,0]})},
      ]:[]}]} pointerEvents={served?'box-none':'none'}>
      <Image source={teaTable} accessible={false} resizeMode="stretch" style={styles.picture}/>
      {served&&<>
        <Image pointerEvents="none" testID="x-serving-on-table" source={servingArt} accessible={false} resizeMode="contain"
          style={[styles.xSharingArt,{width:width*.28,height:width*.24,top:height*.32-width*.24}]}/>
        <Pressable accessibilityRole="button" accessibilityLabel={choice==='tea'?'Take your cup':'Take your plate'}
          disabled={phase!=='served'} onPress={()=>setPhase('sharing')}
          style={[styles.servingTarget,{left:width*.19-7,top:height*.42-32}]}>
          <Image testID="your-serving-on-table" source={servingArt} accessible={false} resizeMode="contain"
            style={{width:width*.29,height:width*.25,position:'absolute',left:7,bottom:12}}/>
        </Pressable>
        {steaming && <Animated.View pointerEvents="none" style={[styles.steam,{opacity:world.reduceMotion?0.66:steam.interpolate({inputRange:[0,0.32,1],outputRange:[0.15,0.8,0]}),
          transform:[{translateY:steam.interpolate({inputRange:[0,1],outputRange:[0,-14]})}]}]}><Text style={styles.steamText}>∿</Text></Animated.View>}
      </>}
    </Animated.View>}
    <View style={styles.note}>
      <Text accessibilityLiveRegion="polite" style={styles.line}>{error || (!memory?'Setting up…'
        :phase==='choose'?'“Hang on. I’ve got a little table for this.”'
        :phase==='pulling'?'X pulls the little table out from under the window.'
        :phase==='served'?greetings[choice][memory.sessions%2]
        :phase==='sharing'?(quiet?'Rain at the window. X doesn’t fill the silence.':'“We can leave the rest of the day out there for a minute.”')
        :'“Leave the dishes. I’ll get them.”')}</Text>
      <View style={styles.row}>
        {phase==='choose'&&<><WorldButton title="Pour tea" disabled={!memory} press={()=>serve('tea')}/>
          <WorldButton title="Share biscuits" disabled={!memory} press={()=>serve('snack')}/></>}
        {phase==='served'&&<WorldButton title="Sit with X" press={()=>setPhase('sharing')}/>}
        {phase==='sharing'&&<><WorldButton title={quiet?'Talk again':'Stay quiet'} press={()=>setQuiet(v=>!v)}/>
          <WorldButton title="Finish the moment" press={finish}/></>}
        {phase==='finished'&&memory&&<Text style={styles.count}>Moments shared: {memory.sessions}</Text>}
      </View>
    </View>
  </WorldScene>;
}
const styles=StyleSheet.create({
  picture:{width:'100%',height:'100%'},
  deskBox:{position:'absolute',left:'16%',top:'44.9%',width:'13%',height:'7.6%',minWidth:44,minHeight:44,alignItems:'flex-end',justifyContent:'flex-start',zIndex:4},
  marker:{paddingHorizontal:3,backgroundColor:'#3e2a20',borderColor:'#ba8b55',borderWidth:1,borderRadius:4},
  markerText:{color:'#ffda94',fontSize:12,lineHeight:15},
  tableProp:{position:'absolute',left:'87%',top:'61%',width:'12%',height:'6%',minWidth:44,minHeight:44,zIndex:5},
  roomShadow:{...StyleSheet.absoluteFill,backgroundColor:'#21151a80'},
  boxCloseup:{position:'absolute',left:'14%',width:'72%',top:'32%',aspectRatio:96/61},
  lidTarget:{position:'absolute',left:'13%',right:'13%',top:'13%',height:'31%',minHeight:44},
  dials:{position:'absolute',top:'46%',left:'12%',right:'12%',height:'36%',flexDirection:'row',justifyContent:'space-between',alignItems:'center'},
  dial:{backgroundColor:'#30221d',borderColor:'#c79250',borderWidth:3,borderRadius:28,width:'29%',maxWidth:53,aspectRatio:1,minWidth:44,minHeight:44,alignItems:'center',justifyContent:'center'},
  symbol:{color:'#ffe0a1',fontSize:26,fontWeight:'800'},
  latch:{position:'absolute',top:'76%',left:'41%',width:'18%',minWidth:44,minHeight:44,alignItems:'center',justifyContent:'flex-start'},
  latchHighlight:{marginTop:4,width:16,height:3,backgroundColor:'#f5b85e',borderRadius:1},
  note:{position:'absolute',left:10,right:10,bottom:14,alignItems:'center',gap:7},
  line:{maxWidth:340,backgroundColor:'#f2dfbd',color:'#422e22',borderColor:'#976f45',borderWidth:2,borderRadius:8,
    paddingHorizontal:10,paddingVertical:7,fontSize:14,lineHeight:20,textAlign:'center'},
  row:{flexDirection:'row',flexWrap:'wrap',justifyContent:'center',gap:6},
  count:{color:'#ffdfad',fontSize:13,backgroundColor:'#36261f',padding:6,borderRadius:5},
  teaActor:{position:'absolute',zIndex:1},
  teaTable:{position:'absolute',zIndex:2},
  xSharingArt:{position:'absolute',left:'55%'},
  servingTarget:{position:'absolute',width:48,height:44},
  steam:{position:'absolute',left:'26%',top:'-14%'},
  steamText:{color:'#f0dbc2',fontSize:21,lineHeight:21},
});
