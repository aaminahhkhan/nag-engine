import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { PUZZLE_BOX_HINTS, chairActorBox, chairFloor, rugFoot, standingActorBox } from '@foundation/core';
import type { RoomGameStore } from '../lib/useRoomGames';
import WalkingRoomSprite from './WalkingRoomSprite';
import { WorldButton, WorldScene, type WorldProps } from './RoomWorldGames';

const boxShut = require('../../assets/room-props/puzzle-box-shut.png');
const boxOpen = require('../../assets/room-props/puzzle-box-open.png');
const kettle = require('../../assets/room-props/tea-kettle.png');
const cup = require('../../assets/room-props/tea-cup.png');
const deskFront = require('../../assets/room-props/attic-desk-front.png');
const teaTable = require('../../assets/room-props/attic-tea-table.png');
const standingX = require('../../assets/room-props/x-attic-idle.png');
const chairX = require('../../assets/room-props/x-attic-chair.png');
const snacks = require('../../assets/room-props/tea-snacks.png');
const emptyCup = require('../../assets/room-props/tea-cup-empty.png');
const sharedBiscuits = require('../../assets/room-props/tea-snacks-shared.png');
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
  const [beat,setBeat]=useState<'rise'|'fetch'|'reach'|'pull'|'serve'|'return'>('rise');
  const [quiet,setQuiet]=useState(false);
  const [tasted,setTasted]=useState(false);
  const [saveState,setSaveState]=useState<'idle'|'saving'|'failed'>('idle');
  const finished=useRef(false);
  const mounted=useRef(true);
  const steam=useRef(new Animated.Value(0)).current;
  const travel=useRef(new Animated.Value(0)).current;
  const stride=useRef(new Animated.Value(0)).current;
  const stopAnimation=useRef<(()=>void)|null>(null);
  const locked=useRef(false);
  const initialPose=useRef(pose).current;
  const firstFoot=useRef(pose==='chair'?chairFloor:rugFoot).current;
  useEffect(()=>()=>stopAnimation.current?.(),[]);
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
  function takeServing() {
    if(tasted||(phase!=='served'&&phase!=='sharing')||finished.current)return;
    setTasted(true);
    setPhase('sharing');
  }
  function finish() {
    if(!memory||finished.current)return;
    finished.current=true;
    setError('');
    setSaveState('saving');
    // Reads and writes share the account's queue, including across a quick
    // close/reopen. Never display a completed moment before storage succeeds.
    const pending=writes.get(key);
    const saving=(async()=>{
      await pending?.catch(()=>{});
      const saved=decode(await AsyncStorage.getItem(key));
      const next={sessions:saved.sessions+1,lastServed:choice};
      await AsyncStorage.setItem(key,JSON.stringify(next));
      return next;
    })();
    const write=saving.then(()=>{});
    writes.set(key,write);
    void write.catch(()=>{});
    void saving.then(next=>{
      if(!mounted.current)return;
      setMemory(next);
      setSaveState('idle');
      setPhase('finished');
    },()=>{
      if(!mounted.current)return;
      finished.current=false;
      setSaveState('failed');
      setError('This moment couldn’t be saved. Try again?');
    }).finally(()=>{if(writes.get(key)===write)writes.delete(key);});
  }
  const served=phase==='served'||phase==='sharing'||phase==='finished';
  const moving=phase==='pulling';
  const walking=moving&&(beat==='fetch'||beat==='pull'||beat==='return');
  useEffect(()=>{
    if(!walking||world.reduceMotion)return;
    const walk=Animated.loop(Animated.sequence([
      Animated.timing(stride,{toValue:1,duration:152,useNativeDriver:true,isInteraction:false}),
      Animated.timing(stride,{toValue:0,duration:152,useNativeDriver:true,isInteraction:false}),
    ]));
    walk.start();
    return ()=>{walk.stop();stride.setValue(0);};
  },[walking,world.reduceMotion,stride]);
  const width=Math.min(125,roomSize.width*.31,roomSize.height*.24);
  const height=width*60/86;
  const tableEnd={x:roomSize.width*.61,y:roomSize.height*.783};
  // Floor beside the bookcase, to the right of the desk/chair silhouette.
  // Only the folded table crosses the desk mask; X stays on the visible aisle.
  const gapFoot={x:.548,y:.612};
  const aisleFoot={x:.62,y:.665};
  const start={x:roomSize.width*.385,y:roomSize.height*.608};
  const first=standingActorBox(roomSize,firstFoot);
  const seated=chairActorBox(roomSize);
  const marks=[
    {at:.07,state:'fetch'},
    {at:.29,state:'reach'},
    {at:.42,state:'pull'},
    {at:.68,state:'serve'},
    {at:.86,state:'return'},
  ] as const;
  function serve(next:Choice){
    if(!memory||locked.current)return;
    locked.current=true;
    setChoice(next);
    if(world.reduceMotion){onSeated();setPhase('served');return;}
    travel.setValue(0);
    setBeat('rise');
    setPhase('pulling');
    const duration=3900;
    const run=Animated.timing(travel,{toValue:1,duration,easing:Easing.linear,useNativeDriver:true,isInteraction:false});
    // Union of scene beats is kept in sync with the actor/table timeline.
    // Schedule one callback per beat, never update React state per animation frame.
    const pending=marks.map(m=>setTimeout(()=>{if(mounted.current)setBeat(m.state);},Math.round(m.at*duration)));
    stopAnimation.current=()=>{pending.forEach(clearTimeout);run.stop();};
    run.start(({finished})=>{pending.forEach(clearTimeout);if(finished&&mounted.current){onSeated();setPhase('served');}});

  }
  const actorOffset=(axis:'x'|'y')=>{
    const n=axis==='x'?roomSize.width:roomSize.height;
    return travel.interpolate({inputRange:[0,.07,.205,.29,.42,.68,.86,1],outputRange:[
      0,0,(aisleFoot[axis]-firstFoot[axis])*n,
      (gapFoot[axis]-firstFoot[axis])*n,(gapFoot[axis]-firstFoot[axis])*n,
      (axis==='x'?.75:.75)*n-firstFoot[axis]*n,(axis==='x'?.75:.75)*n-firstFoot[axis]*n,
      (axis==='x'?chairFloor.x:chairFloor.y)*n-firstFoot[axis]*n,
    ]});
  };
  const showTable=served||(moving&&beat!=='rise'&&beat!=='fetch'&&beat!=='reach');
  const seating=beat==='rise'&&initialPose==='chair';
  const cupDrop=travel.interpolate({inputRange:[0,.7,.78,.85,1],outputRange:[-13,-13,0,0,0]});
  const servingRevealed=served||(moving&&(beat==='serve'||beat==='return'));
  const servingArt=choice==='tea'?cup:snacks;
  const visitorArt=tasted?(choice==='tea'?emptyCup:sharedBiscuits):servingArt;
  return <WorldScene title="Tea with X" {...world}>
    {!moving && <Image source={phase==='choose'&&pose==='rug'?standingX:chairX} accessible accessibilityLabel="X"
      resizeMode="stretch" style={[styles.teaActor,phase==='choose'&&pose==='rug'?first:seated]}/>}
    {moving && seating && <Image source={chairX} accessible accessibilityLabel="X starts from his chair" resizeMode="stretch" style={[styles.teaActor,seated]}/>}
    {moving && !seating && <Animated.View pointerEvents="none" testID="x-fetching-tea-table" accessible accessibilityRole="image" accessibilityLabel={beat==='reach'?'X reaches into the gap beside the desk':beat==='pull'?'X pulls the table out':'X walks across the room'} style={[styles.teaActor,first,
      {transform:[{translateX:actorOffset('x')},{translateY:actorOffset('y')}]}]}>
      {walking ? <WalkingRoomSprite width={first.width} height={first.height} stride={stride} facing={beat==='fetch'||beat==='pull'?-1:1}/>
        : <Image source={standingX} accessible={false} resizeMode="stretch" style={[styles.picture,beat==='reach'&&{transform:[{scaleX:-1},{rotate:'-4deg'}]}]}/>} 
    </Animated.View>}
    {phase==='choose' && <TeaTableProp onPress={()=>serve('tea')}/>}
    {showTable && <Animated.View testID="tea-table-in-room" style={[styles.teaTable,
      {width,height,left:tableEnd.x-width/2,top:tableEnd.y-height,opacity:moving
        ?travel.interpolate({inputRange:[0,.42,.485,1],outputRange:[0,0,1,1]}):1,
      transform:moving?[
        {translateX:travel.interpolate({inputRange:[0,.42,.505,.68,1],outputRange:[start.x-tableEnd.x,start.x-tableEnd.x,roomSize.width*.49-tableEnd.x,0,0]})},
        {translateY:travel.interpolate({inputRange:[0,.42,.505,.68,1],outputRange:[start.y-tableEnd.y,start.y-tableEnd.y,roomSize.height*.633-tableEnd.y,0,0]})},
      ]:[]}]} pointerEvents={served?'box-none':'none'}>
      <Image source={teaTable} accessible={false} resizeMode="stretch" style={styles.picture}/>
      {servingRevealed&&<>
        <Animated.Image pointerEvents="none" testID="x-serving-on-table" source={servingArt} accessible={false} resizeMode="contain"
          style={[styles.xSharingArt,{width:width*.28,height:width*.24,top:height*.32-width*.24,
            transform:moving?[{translateY:cupDrop}]:[]}]}/>
        {moving ? <Animated.Image source={servingArt} accessible={false} resizeMode="contain"
          style={{position:'absolute',left:'19%',top:height*.42-width*.25,width:width*.29,height:width*.25,
            opacity:travel.interpolate({inputRange:[0,.75,.82,1],outputRange:[0,0,1,1]}),
            transform:[{translateY:travel.interpolate({inputRange:[0,.75,.845,1],outputRange:[-10,-10,0,0]})}]}}/>
        : <Pressable accessibilityRole="button" accessibilityLabel={choice==='tea'?'Take your cup':'Take your plate'}
          disabled={tasted||phase==='finished'||saveState==='saving'} onPress={takeServing}
          style={[styles.servingTarget,{left:width*.19-7,top:height*.42-32}]}>
          <Image testID="your-serving-on-table" source={visitorArt} accessible={false} resizeMode="contain"
            style={{width:width*.29,height:width*.25,position:'absolute',left:7,bottom:12}}/>
        </Pressable>}
        {steaming && <Animated.View pointerEvents="none" style={[styles.steam,{opacity:world.reduceMotion?0.66:steam.interpolate({inputRange:[0,0.32,1],outputRange:[0.15,0.8,0]}),
          transform:[{translateY:steam.interpolate({inputRange:[0,1],outputRange:[0,-14]})}]}]}><Text style={styles.steamText}>∿</Text></Animated.View>}
      </>}
    </Animated.View>}
    {moving && <Image pointerEvents="none" testID="tea-desk-foreground" accessible={false} source={deskFront}
      resizeMode="stretch" style={styles.deskFront}/>}
    {memory && phase!=='pulling' && !(phase==='sharing'&&quiet) && <View pointerEvents="none"
      style={[styles.teaSpeech, phase==='choose'&&initialPose==='rug'&&styles.rugTeaSpeech]}>
      <Text accessibilityLiveRegion="polite" style={styles.teaSpeechCopy}>{phase==='choose'
        ?'“Hang on. I’ve got a little table for this.”':phase==='served'?greetings[choice][memory.sessions%2]
          :phase==='sharing'?(tasted
            ?(choice==='tea'?'“Still warm? I can put the kettle back on.”':'“I saved you the one with chocolate.”')
            :'“We can leave the rest of the day out there for a minute.”'):'“Leave the dishes. I’ll get them.”'}</Text>
      <View style={styles.teaTail}/>
    </View>}
    <View style={styles.note}>
      {(!!error||!memory||moving||phase==='sharing'&&quiet) && <Text accessibilityLiveRegion="polite" style={styles.quietCaption}>{error || (!memory?'Setting up…'
        :moving ? (beat==='serve'?'X sets out the dishes.':beat==='return'?'X goes back to his chair.':'')
        :'Rain at the window. X doesn’t fill the silence.')}</Text>}
      <View style={styles.row}>
        {phase==='choose'&&<><WorldButton title="Pour tea" disabled={!memory} press={()=>serve('tea')}/>
          <WorldButton title="Share biscuits" disabled={!memory} press={()=>serve('snack')}/></>}
        {phase==='served'&&<WorldButton title="Sit with X" press={()=>setPhase('sharing')}/>}
        {phase==='sharing'&&<><WorldButton title={quiet?'Talk again':'Stay quiet'} press={()=>setQuiet(v=>!v)}/>
          <WorldButton title={saveState==='saving'?'Saving…':saveState==='failed'?'Try saving again':'Finish the moment'}
            disabled={saveState==='saving'} press={finish}/></>}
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
  deskFront:{position:'absolute',left:0,top:'39.2857%',width:'47.4359%',height:'37.8571%',zIndex:3},
  teaSpeech:{position:'absolute',right:'25%',top:'40%',maxWidth:'55%',zIndex:4,backgroundColor:'#f2dfbd',
    borderColor:'#976f45',borderRadius:8,borderWidth:1,padding:7},
  rugTeaSpeech:{right:'50%',top:'54%',maxWidth:'44%'},
  teaTail:{position:'absolute',right:-4,top:16,width:7,height:7,backgroundColor:'#f2dfbd',transform:[{rotate:'45deg'}]},
  teaSpeechCopy:{fontSize:13,lineHeight:18,color:'#422e22'},
  quietCaption:{color:'#f4dcc0',backgroundColor:'#1c2932d9',borderRadius:6,paddingHorizontal:8,fontSize:13,lineHeight:19},
  teaActor:{position:'absolute',zIndex:1},
  teaTable:{position:'absolute',zIndex:2},
  xSharingArt:{position:'absolute',left:'55%'},
  servingTarget:{position:'absolute',width:48,height:44},
  steam:{position:'absolute',left:'26%',top:'-14%'},
  steamText:{color:'#f0dbc2',fontSize:21,lineHeight:21},
});
