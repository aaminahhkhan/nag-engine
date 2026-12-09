import { useEffect, useRef, useState } from 'react';
import { Animated, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { PUZZLE_BOX_HINTS } from '@foundation/core';
import type { RoomGameStore } from '../lib/useRoomGames';
import { WorldButton, WorldScene, type WorldProps } from './RoomWorldGames';

const boxShut = require('../../assets/room-props/puzzle-box-shut.png');
const boxOpen = require('../../assets/room-props/puzzle-box-open.png');
const kettle = require('../../assets/room-props/tea-kettle.png');
const cup = require('../../assets/room-props/tea-cup.png');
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

export function RoomTea({ownerKey,...world}:WorldProps & {ownerKey:string}) {
  const [choice,setChoice]=useState<Choice>('tea');
  const [phase,setPhase]=useState<'choose'|'served'|'sharing'|'finished'>('choose');
  const [memory,setMemory]=useState<Memory|null>(null);
  const [error,setError]=useState('');
  const [quiet,setQuiet]=useState(false);
  const finished=useRef(false);
  const mounted=useRef(true);
  const steam=useRef(new Animated.Value(0)).current;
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
  function serve(next:Choice){if(memory){setChoice(next);setPhase('served');}}
  return <WorldScene title="At the side table" {...world}>
    {!served && <TeaTableProp onPress={()=>serve('tea')}/>}
    {served && <View style={styles.servedArea} pointerEvents="box-none">
      <View pointerEvents="none" style={styles.xServing}><Image source={choice==='tea'?cup:snacks} accessible={false} resizeMode="contain" style={styles.picture}/></View>
      <Pressable accessibilityRole="button" accessibilityLabel={choice==='tea'?'Take your cup':'Take your plate'}
        disabled={phase!=='served'} onPress={()=>setPhase('sharing')} style={styles.yourServing}>
        <Image source={choice==='tea'?cup:snacks} accessible={false} resizeMode="contain" style={styles.yourServingArt}/>
      </Pressable>
      {steaming && <Animated.View pointerEvents="none" style={[styles.steam,{opacity:world.reduceMotion?0.66:steam.interpolate({inputRange:[0,0.32,1],outputRange:[0.15,0.8,0]}),
        transform:[{translateY:steam.interpolate({inputRange:[0,1],outputRange:[0,-14]})}]}]}><Text style={styles.steamText}>∿</Text></Animated.View>}
    </View>}
    <View style={styles.note}>
      <Text accessibilityLiveRegion="polite" style={styles.line}>{error || (!memory?'Setting the side table…'
        :phase==='choose'?'“Want a cup? Kettle’s right there.”'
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
  servedArea:{position:'absolute',left:'86%',top:'63%',width:'13%',height:'5.2%'},
  xServing:{position:'absolute',left:'57%',width:'43%',top:0,height:'75%'},
  yourServing:{position:'absolute',left:0,width:44,top:'10%',height:44,justifyContent:'flex-start'},
  yourServingArt:{width:'62%',height:'69%'},
  steam:{position:'absolute',left:'28%',top:'-16%'},
  steamText:{color:'#f0dbc2',fontSize:21,lineHeight:21},
});
