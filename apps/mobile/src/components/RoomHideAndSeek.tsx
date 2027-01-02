import {useCallback,useEffect,useLayoutEffect,useRef,useState} from 'react';
import {Animated,BackHandler,Easing,Image,Platform,Pressable,StyleSheet,Text,View} from 'react-native';
import {beginHideSeekRound,searchHideSeekSpot,hidingSpots,type HideSeekRound,type HideSeekSpot,type WardrobeItemId} from '@foundation/core';
import {blueHourButtons as buttonArt} from '../theme/blueHourButtons';
import {roomPoseLayout} from './roomPoseLayout';
import WalkingRoomSprite from './WalkingRoomSprite';
import OutfittedX from './XOutfitLayer';
import RoomInteractionBackdrop from './RoomInteractionBackdrop';
import {usePanelKeyboard} from '../lib/usePanelKeyboard';

const standing=require('../../assets/room-props/x-attic-idle.png');
const seated=require('../../assets/room-props/x-attic-chair.png');
const sprite=typeof Image.resolveAssetSource==='function'?Image.resolveAssetSource(standing):undefined;
const aspect=sprite?.width&&sprite?.height?sprite.width/sprite.height:.62;
type Position={x:number;y:number};
type Phase='ready'|'hiding'|'searching'|'revealing'|'found'|'returning';
type Place={label:string;touch:Position;hidden:Position;emerge:Position;peek:'left'|'right';hint:string};
const rug:Position={x:.5375,y:.76};
const chairFloor:Position={x:.825,y:.688};
const cupboardFloor:Position={x:.61,y:.77};
// Same painted room coordinates as the regular props and poses. The search
// points sit directly on the desk, armchair and foreground table plant.
const places:Record<HideSeekSpot,Place>={
  desk:{label:'Look behind the desk',touch:{x:.24,y:.62},hidden:{x:.27,y:.66},emerge:{x:.42,y:.73},peek:'right',hint:'I thought I heard the desk creak.'},
  chair:{label:'Look behind the armchair',touch:{x:.82,y:.54},hidden:{x:.82,y:.65},emerge:{x:.68,y:.73},peek:'left',hint:'Something moved near the armchair.'},
  'table-plant':{label:'Look behind the table plant',touch:{x:.87,y:.76},hidden:{x:.87,y:.82},emerge:{x:.73,y:.8},peek:'left',hint:'A leaf near the little table moved.'},
  wardrobe:{label:'Look behind the wardrobe',touch:{x:.43,y:.50},hidden:{x:.49,y:.67},emerge:{x:.59,y:.74},peek:'right',hint:'I thought I heard the wardrobe creak.'},
  'blanket-stool':{label:'Look behind the blanket stool',touch:{x:.80,y:.62},hidden:{x:.80,y:.72},emerge:{x:.86,y:.8},peek:'left',hint:'The blanket on the stool shifted.'},
  'book-stack':{label:'Look behind the book stack',touch:{x:.16,y:.81},hidden:{x:.22,y:.88},emerge:{x:.35,y:.80},peek:'right',hint:'Something moved near the books.'},
};

function HideSeekAction({label,onPress,disabled=false}:{
  label:string;onPress:()=>void;disabled?:boolean;
}){
  return <Pressable accessibilityRole="button" accessibilityLabel={label}
    disabled={disabled} accessibilityState={{disabled}} style={[s.button,disabled&&s.disabled]} onPress={onPress}>
    <Text style={s.buttonText}>{label}</Text>
  </Pressable>;
}

/** This takes ownership of the room's single X sprite. No separate background
 * or guessing dialog: actual furniture is the search surface, and X returns
 * from his chosen world position before the everyday room resumes. */
export default function RoomHideAndSeek({pose,reduceMotion,outfit,onClose}:{
  pose:'chair'|'rug'|'cupboard';reduceMotion:boolean;outfit?:WardrobeItemId|null;onClose:(moved:boolean)=>void;
}){
  const [phase,setPhase]=useState<Phase>('ready');
  const [round,setRound]=useState<HideSeekRound|null>(null);
  const phaseRef=useRef<Phase>('ready');
  const roundRef=useRef<HideSeekRound|null>(null);
  const enter=useCallback((next:Phase)=>{phaseRef.current=next;setPhase(next);},[]);
  const [size,setSize]=useState({width:0,height:0});
  const side=pose==='cupboard'?'cupboard':'chair';
  const returnSpot=pose==='cupboard'?cupboardFloor:rug;
  const origin=pose==='chair'?chairFloor:returnSpot;
  const [path,setPath]=useState({from:origin,to:origin});
  const [count,setCount]=useState(0);
  const progress=useRef(new Animated.Value(0)).current;
  const stride=useRef(new Animated.Value(0)).current;
  const closeRef=useRef(onClose);closeRef.current=onClose;
  const exitAfterWalk=useRef(false);
  const returnToRoom=useCallback((from:Position)=>{
    exitAfterWalk.current=false;
    setPath({from,to:returnSpot});
    enter('returning');
  },[returnSpot,enter]);
  const stop=useCallback(()=>{
    const current=phaseRef.current;
    if(current==='returning')return;
    if(current==='ready'){
      closeRef.current(false);
      return;
    }
    if(current==='hiding'||current==='revealing'){
      exitAfterWalk.current=true;
      return;
    }
    returnToRoom(path.to);
  },[path.to,returnToRoom]);
  const panel=usePanelKeyboard('room-hide-seek',stop,phase);
  useEffect(()=>{
    if(Platform.OS!=='android')return;
    const back=BackHandler.addEventListener('hardwareBackPress',()=>{
      stop();
      return true;
    });
    return ()=>back.remove();
  },[stop]);
  const active=phase==='hiding'||phase==='revealing'||phase==='returning';
  const place=round?places[round.target]:null;
  const w=Math.min(size.width*.245,size.height*.216*aspect),h=w/aspect;
  const x=active?progress.interpolate({inputRange:[0,1],outputRange:[path.from.x*size.width,path.to.x*size.width]}):path.to.x*size.width;
  const y=active?progress.interpolate({inputRange:[0,1],outputRange:[path.from.y*size.height,path.to.y*size.height]}):path.to.y*size.height;
  const facing=path.from.x>path.to.x?-1:1;

  useLayoutEffect(()=>{
    if(!active)return;
    let alive=true;
    const finish=()=>{
      if(!alive)return;
      if(phase==='returning')closeRef.current(true);
      else if(exitAfterWalk.current)returnToRoom(path.to);
      else if(phase==='hiding')enter('searching');
      else enter('found');
    };
    if(reduceMotion){progress.setValue(1);finish();return()=>{alive=false;};}
    progress.setValue(0);stride.setValue(0);
    const steps=Animated.loop(Animated.sequence([1,0].map(toValue=>Animated.timing(stride,{toValue,duration:120,useNativeDriver:true,isInteraction:false}))));
    steps.start();
    const motion=Animated.timing(progress,{toValue:1,duration:phase==='hiding'?1150:580,
      easing:Easing.inOut(Easing.quad),useNativeDriver:true,isInteraction:false});
    motion.start(({finished})=>{if(finished){steps.stop();finish();}});
    return()=>{alive=false;steps.stop();motion.stop();};
  },[active,phase,path.to,progress,stride,reduceMotion,enter,returnToRoom]);

  function start(){
    if(phaseRef.current!=='ready'&&phaseRef.current!=='found')return;
    const next=beginHideSeekRound(Math.random(),roundRef.current?.target,side);
    roundRef.current=next;progress.setValue(0);setPath({from:path.to,to:places[next.target].hidden});setRound(next);enter('hiding');
  }
  function search(spot:HideSeekSpot){
    if(phaseRef.current!=='searching'||!roundRef.current)return;
    const next=searchHideSeekSpot(roundRef.current,spot);
    if(next===roundRef.current)return;
    roundRef.current=next;setRound(next);
    if(next.found){
      setCount(n=>n+1);progress.setValue(0);setPath({from:places[spot].hidden,to:places[spot].emerge});enter('revealing');
    }
  }
  const line=phase==='ready'?'X: “Close your eyes. Try to find me.”':phase==='hiding'?'X is finding his hiding place…':
    phase==='searching'?(round?.checked.length?place?.hint:'Look at the furniture. Where did X go?'):
    phase==='revealing'?'There he is!':phase==='found'?`X: “You found me. ${round?.checked.length===1?'How did you know?':'Not bad.'}”`:`X is heading back ${side==='chair'?'to the rug':'beside the cupboard'}.`;
  return <View ref={panel} testID="room-hide-seek" style={s.root}
    accessibilityLabel="Hide and seek with X" accessibilityViewIsModal onAccessibilityEscape={stop}
    role={Platform.OS==='web'?'dialog':undefined} aria-modal={Platform.OS==='web'?true:undefined}
    tabIndex={Platform.OS==='web'?-1:undefined} onLayout={e=>{const {width,height}=e.nativeEvent.layout;
    setSize(old=>old.width===width&&old.height===height?old:{width,height});}}>
    <RoomInteractionBackdrop/>
    {w>0&&(phase==='ready'&&pose==='chair'?<View testID="hide-seek-actor" pointerEvents="none" style={[s.actor,roomPoseLayout.chair]}>
      <OutfittedX source={seated} outfit={outfit} pose="seated" style={s.full}/>
    </View>:<Animated.View testID="hide-seek-actor" pointerEvents="none" style={[s.actor,{width:w,height:h,left:-w/2,top:-h,
      transform:[{translateX:x},{translateY:y}],opacity:phase==='hiding'?progress.interpolate({inputRange:[0,.65,1],outputRange:[1,1,0]}):
        phase==='returning'&&place&&path.from===place.hidden
          ?progress.interpolate({inputRange:[0,.3,1],outputRange:[0,1,1]}):1}]}>
      {phase==='searching'?
        // The actual hiding position is retained. Clip the actor behind the
        // physical prop; after a miss a tiny portion of his head peeks out.
        !!round?.checked.length&&<View testID="hide-seek-peek" style={{position:'absolute',top:h*.11,left:place?.peek==='left'?w*.22:w*.48,width:w*.18,height:h*.19,overflow:'hidden'}}>
          <Image accessible={false} source={standing} resizeMode="stretch" style={{position:'absolute',width:w,height:h,top:-h*.11,left:place?.peek==='left'?-w*.22:-w*.48}}/>
        </View>:
        active&&!reduceMotion?<WalkingRoomSprite width={w} height={h} stride={stride} facing={facing} outfit={outfit}/>:
        <OutfittedX source={standing} outfit={outfit} style={s.full}/>}
    </Animated.View>)}
    {phase==='hiding'&&<View pointerEvents="none" style={s.eyes}><Text style={s.eyesText}>No peeking…</Text></View>}
    <View style={s.top}><Text accessibilityRole="header" style={s.title}>Hide and seek</Text><HideSeekAction label="End game" onPress={stop} disabled={phase==='returning'}/></View>
    {phase==='searching'&&hidingSpots(side).map(spot=>{
      const p=places[spot],checked=round?.checked.includes(spot)===true;
      return <Pressable key={spot} testID={'hide-seek-search-'+spot} accessibilityRole="button" accessibilityLabel={p.label}
        accessibilityState={{disabled:checked}} disabled={checked} onPress={()=>search(spot)}
        style={[s.touch,{left:`${p.touch.x*100}%`,top:`${p.touch.y*100}%`},checked&&s.checked]}>
        <Text style={s.marker} accessible={false}>{checked?'✓':'Look'}</Text>
      </Pressable>;
    })}
    <View style={s.bottom}>
      {phase==='found'&&<Text style={s.count}>{count} {count===1?'round':'rounds'} found</Text>}
      <Text accessibilityLiveRegion="polite" style={s.line}>{line}</Text>
      {phase==='ready'&&<HideSeekAction label="Hide, X" onPress={start}/>}
      {phase==='found'&&<HideSeekAction label="Play again" onPress={start}/>}
      {phase==='searching'&&<Text style={s.count}>{round?.checked.length??0} / 3 places checked</Text>}
    </View>
  </View>;
}
const s=StyleSheet.create({
  root:{...StyleSheet.absoluteFill,zIndex:70},actor:{position:'absolute'},full:{width:'100%',height:'100%'},
  eyes:{...StyleSheet.absoluteFill,backgroundColor:'#211b24f5',alignItems:'center',justifyContent:'center'},eyesText:{color:'#f5e5c9',fontWeight:'800',fontSize:18},
  top:{position:'absolute',top:12,left:12,right:12,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},
  title:{backgroundColor:'#292438f0',color:'#ffebc8',borderRadius:7,padding:8,fontSize:17,fontWeight:'800'},
  button:{...buttonArt.tile,minHeight:44,minWidth:44,justifyContent:'center',alignItems:'center',paddingHorizontal:10},buttonText:{...buttonArt.label,fontSize:13},disabled:{opacity:.55},
  touch:{position:'absolute',marginLeft:-26,marginTop:-26,width:52,height:52,alignItems:'center',justifyContent:'center'},
  marker:{backgroundColor:'#332a21e8',borderWidth:1,borderColor:'#efd9a1',borderRadius:8,paddingHorizontal:5,paddingVertical:3,color:'#ffe6b0',fontSize:12,fontWeight:'800'},checked:{opacity:.6},
  bottom:{position:'absolute',bottom:12,left:12,right:12,padding:9,gap:6,alignItems:'center',backgroundColor:'#292438f5',borderWidth:1,borderColor:'#ac9162',borderRadius:10},
  line:{color:'#fff0d1',fontSize:14,lineHeight:20,textAlign:'center'},count:{color:'#f3d69c',fontSize:12,fontWeight:'700'},
});
