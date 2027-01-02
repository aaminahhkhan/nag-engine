import { blueHourButtons as buttonArt } from '../theme/blueHourButtons';
import {useCallback,useEffect,useRef,useState,type ReactNode} from 'react';
import {Animated,BackHandler,Easing,Image,Platform,Pressable,StyleSheet,Text,View} from 'react-native';
import {usePanelKeyboard} from '../lib/usePanelKeyboard';
import {observeRoomForeground, readRoomForeground} from './roomForeground';
import WalkingRoomSprite from './WalkingRoomSprite';
import OutfittedX from './XOutfitLayer';
import {loadTeaMemory,saveTeaMoment,type TeaMemory as Memory} from '../lib/teaMemory';
import type {WardrobeItemId} from '@foundation/core';

type WorldProps={onClose:()=>void;reduceMotion:boolean};
function WorldButton({title,press,disabled}:{title:string;press:()=>void;disabled?:boolean}) {
  return <Pressable accessibilityRole="button" disabled={disabled} style={[styles.button,disabled&&{opacity:.55}]} onPress={press}>
    <Text style={styles.buttonText}>{title}</Text></Pressable>;
}
function WorldScene({children,title,onClose,phase,saving}:{children:ReactNode;title:string;onClose:()=>void;phase:string;saving:boolean}) {
  const panel = usePanelKeyboard('tea', onClose, phase);
  return <View ref={panel} tabIndex={Platform.OS==='web'?-1:undefined} style={StyleSheet.absoluteFill} accessibilityViewIsModal onAccessibilityEscape={onClose}
    accessibilityLabel={title} role={Platform.OS==='web'?'dialog':undefined} aria-modal={Platform.OS==='web'?true:undefined}>
    {children}
    <View style={styles.header}><Text accessibilityRole="header" style={styles.buttonText}>{title}</Text>
      <WorldButton title="Back to room" press={onClose} disabled={saving}/></View>
  </View>;
}
export function TeaTableProp({onPress}:{onPress:()=>void}) {
  return <Pressable accessibilityRole="button" accessibilityLabel="Kettle on the side table"
    testID="side-table-kettle" onPress={onPress} style={styles.tableProp}>
    <KettleSprite/>
  </Pressable>;
}
function KettleSprite(){
  return <Image testID="room-side-table-kettle-art" source={kettle} accessible={false}
    resizeMode="contain" style={styles.tableKettleArt}/>;
}
export function TravelingKettle(){
  return <View style={styles.tableProp} pointerEvents="none" accessible={false}>
    <KettleSprite/>
  </View>;
}
const kettle = require('../../assets/room-props/tea-kettle.png');
const cup = require('../../assets/room-props/tea-cup.png');
const deskFront = require('../../assets/room-props/attic-desk-front.png');
const teaTable = require('../../assets/room-props/attic-tea-table.png');
const standingX = require('../../assets/room-props/x-attic-idle.png');
const chairX = require('../../assets/room-props/x-attic-chair.png');
const snacks = require('../../assets/room-props/tea-snacks.png');
const emptyCup = require('../../assets/room-props/tea-cup-empty.png');
const sharedBiscuits = require('../../assets/room-props/tea-snacks-shared.png');

type RoomPoint = {x:number;y:number};
type Room = {width:number;height:number};
type ActorArt = Readonly<{width:number;height:number;headSpan:number;pivotX:number;pivotY:number}>;

// Landmarks in the original raster, not the transparent canvas. The seated
// anchor is the back of X's coat where it meets the cushion.
const seated: ActorArt = { width:73, height:116, headSpan:46, pivotX:49, pivotY:76 };
const idle: ActorArt = { width:80, height:112, headSpan:40, pivotX:49, pivotY:108 };
const priorChair = { left:.73, top:.441, width:.19, height:.188 };
const chairSeat = {
  x:priorChair.left + priorChair.width * seated.pivotX/seated.width,
  y:priorChair.top + priorChair.height * seated.pivotY/seated.height,
};
const rugFoot = {x:.54,y:.76};
const chairFloor = {x:.80,y:.704};
// The original feet were here before canvas padding was included in the box.

function actorBox(room:Room, anchor:RoomPoint, art:ActorArt, facing:1|-1=1) {
  const base = Math.max(0, Math.min(room.width * priorChair.width / seated.width,
    room.height * priorChair.height / seated.height));
  const scale = base * seated.headSpan / art.headSpan;
  const pivot = facing === 1 ? art.pivotX : art.width - art.pivotX;
  return {
    left:room.width * anchor.x - pivot * scale,
    top:room.height * anchor.y - art.pivotY * scale,
    width:art.width * scale,
    height:art.height * scale,
  };
}

function chairActorBox(room:Room) {
  return actorBox(room,chairSeat,seated);
}

/** Each source retains its native aspect; only the shared head reference sets scale. */
function standingActorBox(room:Room,foot:RoomPoint,facing:1|-1=1) {
  return actorBox(room,foot,idle,facing);
}


type Choice='tea'|'snack';
const teaMotion={
  rise:{from:0,to:.07,next:'fetch'},
  fetch:{from:.07,to:.29,next:'reach'},
  reach:{from:.29,to:.42,next:'pull'},
  pull:{from:.42,to:.68,next:'serve'},
  serve:{from:.68,to:.86,next:'return'},
  return:{from:.86,to:1,next:null},
} as const;
type TeaBeat=keyof typeof teaMotion;
const teaMotionMs=3900;
const greetings={
  tea:['“Grab the other cup. This one’s mine.”','“Tea again? Hang on, let me move my book.”'],
  snack:['“You take the good one. I already broke mine.”','“I thought I heard someone in the biscuit tin.”'],
};

export function RoomTea({ownerKey,pose,onSeated,outfit,onClose,reduceMotion}:WorldProps & {
  ownerKey:string;pose:'chair'|'rug';onSeated:()=>void;outfit?:WardrobeItemId|null;
}) {
  const [roomSize,setRoomSize]=useState({width:0,height:0});
  const [choice,setChoice]=useState<Choice>('tea');
  const [phase,setPhase]=useState<'choose'|'pulling'|'served'|'sharing'|'finished'>('choose');
  const [memory,setMemory]=useState<Memory|null>(null);
  const [readFailed,setReadFailed]=useState(false);
  const [readAttempt,setReadAttempt]=useState(0);
  const [error,setError]=useState('');
  const [beat,setBeat]=useState<TeaBeat>('rise');
  const [quiet,setQuiet]=useState(false);
  const [tasted,setTasted]=useState(false);
  const [saveState,setSaveState]=useState<'idle'|'saving'|'failed'>('idle');
  const finished=useRef(false);
  const mounted=useRef(true);
  const steam=useRef(new Animated.Value(0)).current;
  const travel=useRef(new Animated.Value(0)).current;
  const stride=useRef(new Animated.Value(0)).current;
  const seatedCallback=useRef(onSeated);
  seatedCallback.current=onSeated;
  const locked=useRef(false);
  const initialPose=useRef(pose).current;
  const firstFoot=useRef(pose==='chair'?chairFloor:rugFoot).current;


  useEffect(()=>{
    mounted.current=true;
    let active=true;
    void loadTeaMemory(ownerKey).then(
      saved=>{if(active)setMemory(saved);},
      ()=>{if(active)setReadFailed(true);},
    );
    return ()=>{active=false;mounted.current=false;};
  },[ownerKey,readAttempt]);

  function retryRead() {
    setReadFailed(false);
    setReadAttempt(value=>value+1);
  }
  const steaming=choice==='tea'&&(phase==='served'||phase==='sharing');
  useEffect(()=>{
    steam.setValue(0);
    if(!steaming||reduceMotion)return;
    const loop=Animated.loop(Animated.timing(steam,{toValue:1,duration:1150,useNativeDriver:true,isInteraction:false}));
    loop.start();return ()=>loop.stop();
  },[steam,steaming,reduceMotion]);
  function takeServing() {
    if(tasted||(phase!=='served'&&phase!=='sharing')||finished.current)return;
    setTasted(true);
    setPhase('sharing');
  }
  const dismiss=useCallback(()=>{
    if (!finished.current || phase === 'finished') onClose();
  },[onClose,phase]);
  useEffect(()=>{
    if (Platform.OS !== 'android') return;
    const back=BackHandler.addEventListener('hardwareBackPress',()=>{
      dismiss();
      return true;
    });
    return ()=>back.remove();
  },[dismiss]);
  function finish() {
    if(!memory||finished.current)return;
    finished.current=true;
    setError('');
    setSaveState('saving');
    void saveTeaMoment(ownerKey,choice).then(next=>{
      if(!mounted.current)return;
      setMemory(next);
      setSaveState('idle');
      setPhase('finished');
    },()=>{
      if(!mounted.current)return;
      finished.current=false;
      setSaveState('failed');
      setError('This moment couldn’t be saved. Try again?');
    });
  }
  const served=phase==='served'||phase==='sharing'||phase==='finished';
  const moving=phase==='pulling';
  const walking=moving&&(beat==='fetch'||beat==='pull'||beat==='return');
  useEffect(()=>{
    if(!walking||reduceMotion)return;
    const walk=Animated.loop(Animated.sequence([
      Animated.timing(stride,{toValue:1,duration:152,useNativeDriver:true,isInteraction:false}),
      Animated.timing(stride,{toValue:0,duration:152,useNativeDriver:true,isInteraction:false}),
    ]));
    walk.start();
    return ()=>{walk.stop();stride.setValue(0);};
  },[walking,reduceMotion,stride]);
  const width=Math.min(125,roomSize.width*.31,roomSize.height*.24);
  const height=width*60/86;
  const tableEnd={x:roomSize.width*.67,y:roomSize.height*.765};
  // Floor beside the bookcase, to the right of the desk/chair silhouette.
  // Only the folded table crosses the desk mask; X stays on the visible aisle.
  const gapFoot={x:.548,y:.612};
  const aisleFoot={x:.62,y:.665};
  const start={x:roomSize.width*.385,y:roomSize.height*.608};
  const first=standingActorBox(roomSize,firstFoot);
  const seated=chairActorBox(roomSize);
  useEffect(()=>{
    if(!moving)return;
    if(reduceMotion){
      seatedCallback.current();
      setPhase('served');
      return;
    }
    const section=teaMotion[beat];
    const duration=Math.round((section.to-section.from)*teaMotionMs);
    let elapsed=0;
    let startedAt: number | undefined;
    let run: Animated.CompositeAnimation | undefined;
    let active=true;
    // Commit the pose before starting its movement. Foreground time controls
    // both the actor and the table, so returning cannot skip the served beat.
    travel.setValue(section.from);
    const unsubscribe=observeRoomForeground(visible=>{
      if(!visible){
        if(startedAt===undefined)return;
        elapsed=Math.min(duration,elapsed+performance.now()-startedAt);
        startedAt=undefined;
        run?.stop();
        run=undefined;
        travel.setValue(section.from+(section.to-section.from)*elapsed/duration);
        return;
      }
      if(run)return;
      startedAt=performance.now();
      run=Animated.timing(travel,{
        toValue:section.to,duration:Math.max(0,duration-elapsed),
        easing:Easing.linear,useNativeDriver:true,isInteraction:false,
      });
      run.start(({finished})=>{
        if(!finished||!active||!mounted.current||!readRoomForeground())return;
        startedAt=undefined;
        if(section.next!==null){setBeat(section.next);return;}
        seatedCallback.current();
        setPhase('served');
      });
    });
    return ()=>{active=false;unsubscribe();run?.stop();};
  },[beat,moving,travel,reduceMotion]);
  function serve(next:Choice){
    if(!memory||locked.current||!roomSize.width)return;
    locked.current=true;
    setChoice(next);
    if(reduceMotion){onSeated();setPhase('served');return;}
    travel.setValue(0);
    setBeat('rise');
    setPhase('pulling');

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
  return <View style={styles.layer} onLayout={e=>setRoomSize(old=>{const next=e.nativeEvent.layout;return old.width===next.width&&old.height===next.height?old:next;})} pointerEvents="box-none"><WorldScene title="Tea with X" phase={phase+':'+saveState+':'+(memory?'ready':readFailed?'read-failed':'reading')} saving={saveState==='saving'} onClose={dismiss}>
    {!moving && <View accessible accessibilityRole="image" accessibilityLabel="X"
      style={[styles.teaActor,phase==='choose'&&pose==='rug'?first:seated]}>
      <OutfittedX source={phase==='choose'&&pose==='rug'?standingX:chairX} outfit={outfit}
        pose={phase==='choose'&&pose==='rug'?'standing':'seated'} resizeMode="stretch" style={styles.picture}/>
    </View>}
    {moving && seating && <View accessible accessibilityRole="image" accessibilityLabel="X starts from his chair" style={[styles.teaActor,seated]}>
      <OutfittedX source={chairX} outfit={outfit} pose="seated" resizeMode="stretch" style={styles.picture}/>
    </View>}
    {moving && !seating && <Animated.View pointerEvents="none" testID="x-fetching-tea-table" accessible accessibilityRole="image" accessibilityLabel={beat==='reach'?'X reaches into the gap beside the desk':beat==='pull'?'X pulls the table out':'X walks across the room'} style={[styles.teaActor,first,
      {transform:[{translateX:actorOffset('x')},{translateY:actorOffset('y')}]}]}>
      {walking ? <WalkingRoomSprite width={first.width} height={first.height} stride={stride} facing={beat==='fetch'||beat==='pull'?-1:1} outfit={outfit}/>
        : <View style={[styles.picture,beat==='reach'&&{transform:[{scaleX:-1},{rotate:'-4deg'}]}]}>
          <OutfittedX source={standingX} outfit={outfit} pose="standing" resizeMode="stretch" style={styles.picture}/>
        </View>}
    </Animated.View>}
    {showTable && <Animated.View testID="tea-table-in-room" style={[styles.teaTable,
      {width,height,left:tableEnd.x-width/2,top:tableEnd.y-height,opacity:moving
        ?travel.interpolate({inputRange:[0,.42,.485,1],outputRange:[0,0,1,1]}):1,
      transform:moving?[
        {translateX:travel.interpolate({inputRange:[0,.42,.505,.68,1],outputRange:[start.x-tableEnd.x,start.x-tableEnd.x,roomSize.width*.49-tableEnd.x,0,0]})},
        {translateY:travel.interpolate({inputRange:[0,.42,.505,.68,1],outputRange:[start.y-tableEnd.y,start.y-tableEnd.y,roomSize.height*.633-tableEnd.y,0,0]})},
      ]:[]}]} pointerEvents={served?'box-none':'none'}>
      <View style={styles.tableContactShadow} pointerEvents="none"/>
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
          {!tasted&&phase!=='finished'&&<Text accessible={false} pointerEvents="none"
            style={styles.servingCue} testID="tea-serving-cue">{choice==='tea'?'Your cup':'Your plate'}</Text>}
        </Pressable>}
        {steaming && <Animated.View pointerEvents="none" style={[styles.steam,{opacity:reduceMotion?0.66:steam.interpolate({inputRange:[0,0.32,1],outputRange:[0.15,0.8,0]}),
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
      {(!!error||!memory||moving||phase==='sharing'&&quiet) && <Text accessibilityLiveRegion="polite" style={styles.quietCaption}>{error || (readFailed?'Couldn’t read saved moments. Your history was left untouched.':!memory?'Reading saved moments…'
        :moving ? (beat==='serve'?'X sets out the dishes.':beat==='return'?'X goes back to his chair.':'')
        :'Rain at the window. X doesn’t fill the silence.')}</Text>}
      <View style={styles.row}>
        {phase==='choose'&&(readFailed
          ?<WorldButton title="Retry saved moments" press={retryRead}/>
          :<><WorldButton title="Pour tea" disabled={!memory||!roomSize.width} press={()=>serve('tea')}/>
            <WorldButton title="Share biscuits" disabled={!memory||!roomSize.width} press={()=>serve('snack')}/></>)}
        {phase==='served'&&<WorldButton title="Sit with X" press={()=>setPhase('sharing')}/>}
        {phase==='sharing'&&<><WorldButton title={quiet?'Talk again':'Stay quiet'} press={()=>setQuiet(v=>!v)} disabled={saveState==='saving'}/>
          <WorldButton title={saveState==='saving'?'Saving…':saveState==='failed'?'Try saving again':'Finish the moment'}
            disabled={saveState==='saving'} press={finish}/></>}
        {phase==='finished'&&memory&&<Text style={styles.count} accessibilityLiveRegion="polite">Moments shared: {memory.sessions}</Text>}
      </View>
    </View>
  </WorldScene></View>;
}
const styles=StyleSheet.create({
  layer:{position:'absolute',left:0,right:0,top:0,bottom:0,zIndex:20},
  picture:{width:'100%',height:'100%'},
  // Keep the art on the front of the table, separate from the note on X's
  // chair. The transparent hit area stays a comfortable 44px or larger.
  tableProp:{position:'absolute',right:0,top:'69.4%',width:'13%',height:'8%',
    minWidth:44,minHeight:44,zIndex:5,alignItems:'center',justifyContent:'center'},
  tableKettleArt:{width:'58%',height:'55%'},
  header:{position:'absolute',left:10,right:10,top:12,flexDirection:'row',alignItems:'center',justifyContent:'space-between',zIndex:5},
  button:{ ...buttonArt.tile, minHeight:44,justifyContent:'center',paddingHorizontal:11 },
  buttonText:{ ...buttonArt.label, fontSize:14 },
  note:{position:'absolute',left:10,right:10,bottom:14,alignItems:'center',gap:7},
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
  tableContactShadow:{position:'absolute',left:'8%',right:'12%',bottom:0,height:'16%',borderRadius:30,
    backgroundColor:'#27172183'},
  servingCue:{position:'absolute',top:35,left:3,minWidth:62,textAlign:'center',paddingVertical:3,
    color:'#fbecd2',backgroundColor:'#443051f1',borderColor:'#d4b078',borderWidth:1,borderRadius:4,fontSize:10,fontWeight:'800'},
  xSharingArt:{position:'absolute',left:'55%'},
  servingTarget:{position:'absolute',width:48,height:44},
  steam:{position:'absolute',left:'26%',top:'-14%'},
  steamText:{color:'#f0dbc2',fontSize:21,lineHeight:21},
});
