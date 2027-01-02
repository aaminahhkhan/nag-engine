import { blueHourButtons as buttonArt } from '../theme/blueHourButtons';
import {useEffect,useLayoutEffect,useRef,useState,type ComponentRef,type ReactNode} from 'react';
import {Animated,Image,Platform,Pressable,StyleSheet,Text,View} from 'react-native';
import {PUZZLE_BOX_HINTS,type PuzzleBoxState} from '@foundation/core';
import {worldPalette} from '../theme/worldPalette';
import {usePanelKeyboard} from '../lib/usePanelKeyboard';
import RoomInteractionBackdrop from './RoomInteractionBackdrop';

const shelf=require('../../assets/x-room-attic.webp');
const cupboard=require('../../assets/x-room-cupboard.webp');
const shut=require('../../assets/room-props/puzzle-box-shut.png');
const open=require('../../assets/room-props/puzzle-box-open.png');
const dials=[
  [['○','new moon'],['◔','quarter moon'],['◐','half moon'],['◕','almost full moon']],
  [['▯','blank page'],['▤','lined page'],['▧','sketched page'],['▣','filled page']],
  [['·','dot'],['✧','outline star'],['✷','full star'],['✦','small bright star']],
] as const;

export function RoomPuzzleProp(){
  return <Image source={shut} accessible={false} resizeMode="contain" testID="room-activity-pixel-prop"
    style={{width:36,height:25}} />;
}

function PuzzleBoxArt({opened,animate}:{opened:boolean;animate:boolean}){
  const [lift]=useState(()=>new Animated.Value(animate?0:1));
  const hinge=useRef<ComponentRef<typeof Animated.View>>(null);
  const [baseLoaded,setBaseLoaded]=useState(false);
  const [lidLoaded,setLidLoaded]=useState(false);
  const ready=opened&&baseLoaded&&lidLoaded;
  useLayoutEffect(()=>{
    if(!ready)return;
    if(!animate){lift.setValue(1);return;}
    const lid:unknown=hinge.current;
    if(Platform.OS==='web'&&typeof HTMLElement!=='undefined'&&lid instanceof HTMLElement&&typeof lid.animate==='function'){
      // Start with the art commit and let the browser advance the hinge independently of JS frames.
      const opening=lid.animate([{transform:'scaleY(0.08)'},{transform:'scaleY(1)'}],
        {duration:380,easing:'ease-in-out',fill:'forwards'});
      return ()=>opening.cancel();
    }
    const opening=Animated.timing(lift,{toValue:1,duration:380,useNativeDriver:Platform.OS!=='web',isInteraction:false});
    opening.start();
    return ()=>opening.stop();
  },[animate,lift,ready]);
  // Keep the same closed artwork mounted until both halves can replace it.
  return <>
    {!ready&&<Image testID="puzzle-lid-shut" source={shut} accessible={false} resizeMode="stretch"
      style={[StyleSheet.absoluteFill,{width:'100%',height:'100%'}]}/>}
    {opened&&<View testID={ready?'puzzle-lid-open':undefined} pointerEvents="none"
      accessible={ready} accessibilityRole={ready?'image':undefined}
      accessibilityLabel={ready?'Opened puzzle box with a brass star':undefined} aria-hidden={!ready}
      style={[StyleSheet.absoluteFill,!ready&&s.loadingArt]}>
      <View style={s.openBase}>
        <Image source={open} accessible={false} resizeMode="stretch" style={s.openBaseArt}
          onLoad={()=>setBaseLoaded(true)}/>
      </View>
      <Animated.View ref={hinge} testID="puzzle-open-hinge" style={[s.openLid,{
        transform:[{scaleY:lift.interpolate({inputRange:[0,1],outputRange:[.08,1]})}],
      }]}>
        <Image source={open} accessible={false} resizeMode="stretch" style={s.openLidArt}
          onLoad={()=>setLidLoaded(true)}/>
      </Animated.View>
    </View>}
  </>;
}

export default function RoomPuzzleCloseup({box,side,reduced,error,saveRetry,saving,onRotate,onLatch,onBack}:{
  box:PuzzleBoxState;side:'chair'|'cupboard';reduced:boolean;error:string;saveRetry:ReactNode;saving:boolean;
  onRotate:(i:0|1|2)=>void;onLatch:()=>void;onBack:()=>void;
}){
  const approach=useRef(new Animated.Value(reduced?1:0)).current;
  const [controlsReady,setControlsReady]=useState(reduced);
  const [clue,setClue]=useState<number|null>(null);
  const openedOnEntry=useRef(box.opened).current;
  const panel=usePanelKeyboard('room-puzzle',onBack,box.opened?'opened':'dials');
  useEffect(()=>{
    if(reduced){approach.setValue(1);setControlsReady(true);return;}
    if(controlsReady)return;
    let active=true;
    const motion=Animated.timing(approach,{toValue:1,duration:260,useNativeDriver:true});
    motion.start(({finished})=>{if(active&&finished)setControlsReady(true);});
    return ()=>{active=false;motion.stop();};
  },[approach,controlsReady,reduced]);
  const read=()=>setClue(i=>i===null?0:(i+1)%PUZZLE_BOX_HINTS.length);
  return <View ref={panel} style={s.stage} role={Platform.OS==='web'?'dialog':undefined} accessibilityViewIsModal
    aria-modal={Platform.OS==='web'?true:undefined} tabIndex={Platform.OS==='web'?-1:undefined}
    accessibilityLabel="X’s puzzle box" onAccessibilityEscape={onBack}>
    <RoomInteractionBackdrop/>
    <View style={[s.top,side==='chair'&&s.belowHeading]} pointerEvents="box-none">
      <Pressable accessibilityRole="button" accessibilityLabel="‹ Back to room objects"
        onPress={onBack} style={s.back}><Text style={s.button}>‹ Room</Text></Pressable>
    </View>
    <View style={s.center} pointerEvents="box-none">
      <Animated.View style={[s.shelfScene,{transform:[
        {translateX:approach.interpolate({inputRange:[0,1],outputRange:[side==='chair'?84:4,0]})},
        {translateY:approach.interpolate({inputRange:[0,1],outputRange:[side==='chair'?-135:-44,0]})},
        {scale:approach.interpolate({inputRange:[0,1],outputRange:[.16,1]})},
      ]}]}>
      <View pointerEvents="none" style={s.shelfArt} testID="puzzle-closeup-support-shelf">
        <Image source={side==='chair'?shelf:cupboard} accessible={false} resizeMode="stretch"
          style={side==='chair'?s.shelfCrop:s.cupboardCrop}/>
      </View>
      <View pointerEvents="none" style={s.shelfTop} />
      <View pointerEvents="none" style={s.shelfLip} />
      <View style={s.box}>
        <PuzzleBoxArt opened={box.opened} animate={!reduced&&!openedOnEntry}/>
        {!box.opened&&controlsReady&&<>
          <Pressable accessibilityRole="button" accessibilityLabel="Read a clue on the lid"
            onPress={read} style={s.carving}><Text style={s.marks}>·   ·   ·</Text></Pressable>
          <View style={s.dials} pointerEvents="box-none">
            {box.dials.map((dial,i)=>{
              const [icon,description]=dials[i][dial];
              return <Pressable accessibilityRole="button" accessibilityLabel={`Rotate puzzle dial ${i+1}: ${description}`}
                testID={`puzzle-dial-${i+1}-${dial}`} onPress={()=>onRotate(i as 0|1|2)} key={i}
                style={s.dialTarget}>
                <View style={s.dial}><Text style={s.icon}>{icon}</Text></View>
              </Pressable>;
            })}
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Lift the brass latch"
            onPress={()=>{setClue(null);onLatch();}} style={s.latch}/>
        </>}
      </View>
      </Animated.View>
      <Text accessibilityLiveRegion="polite" style={s.note}>{error||(box.opened
        ? (saving?'A brass star. Saving to Keepsakes…':'A brass star. Saved in Keepsakes.')
        : clue!==null?`${clue+1}. ${PUZZLE_BOX_HINTS[clue]}`
          : box.attempts?'Still locked. The dials haven’t moved.':'Tap the marks for a clue, then try the latch.')}</Text>
      {saveRetry}
    </View>
  </View>;
}

const s=StyleSheet.create({
  stage:{...StyleSheet.absoluteFill,zIndex:52,backgroundColor:'#20162077'},
  top:{position:'absolute',left:12,right:12,top:12,zIndex:2,alignItems:'flex-end'},
  belowHeading:{top:62},
  back:{ ...buttonArt.tile, minHeight:44,paddingHorizontal:12,justifyContent:'center' },
  button:{ ...buttonArt.label, fontSize:13 },
  center:{...StyleSheet.absoluteFill,justifyContent:'center',alignItems:'center',gap:10,paddingHorizontal:12},
  shelfScene:{width:'92%',maxWidth:360,aspectRatio:1.52,justifyContent:'flex-end',alignItems:'center'},
  shelfArt:{...StyleSheet.absoluteFill,overflow:'hidden',borderRadius:7,
    borderWidth:2,borderColor:'#725338',backgroundColor:'#302118'},
  shelfCrop:{position:'absolute',width:'291%',height:'560%',left:'-191%',top:'-87%'},
  cupboardCrop:{position:'absolute',width:'250%',height:'350%',left:'-52%',top:'-84%'},
  shelfTop:{position:'absolute',bottom:12,left:2,right:2,height:'18%',backgroundColor:'#76503a',
    borderTopColor:'#ae7950',borderTopWidth:2},
  shelfLip:{position:'absolute',bottom:1,left:2,right:2,height:13,backgroundColor:'#422a20',
    borderTopColor:'#ba875c',borderTopWidth:3},
  box:{width:'77%',maxWidth:280,bottom:10,aspectRatio:384/244},
  loadingArt:{opacity:0},
  // The opening art is split at its hinge so the base and prize stay planted.
  openLid:{position:'absolute',left:0,right:0,top:0,height:'48%',overflow:'hidden',transformOrigin:'center bottom'},
  openLidArt:{position:'absolute',width:'100%',height:'208.333333%',top:0},
  openBase:{position:'absolute',left:0,right:0,bottom:0,height:'52%',overflow:'hidden'},
  openBaseArt:{position:'absolute',width:'100%',height:'192.307692%',bottom:0},
  carving:{position:'absolute',left:'15%',right:'15%',top:'13%',height:'30%',minHeight:44,alignItems:'center',justifyContent:'center'},
  marks:{color:'#f9d28a',fontWeight:'900',fontSize:25,textShadowColor:'#55351c',textShadowOffset:{width:0,height:1},textShadowRadius:1},
  dials:{position:'absolute',left:'14%',right:'14%',top:'46%',height:'32%',flexDirection:'row',justifyContent:'space-between',alignItems:'center'},
  dialTarget:{width:46,height:46,alignItems:'center',justifyContent:'center'},
  dial:{width:34,height:34,borderWidth:2,borderColor:'#d6a264',borderRadius:17,backgroundColor:'#3b271e',alignItems:'center',justifyContent:'center'},
  icon:{color:'#fff1c7',fontSize:19,fontWeight:'700'},
  latch:{position:'absolute',left:'41%',width:'18%',top:'76%',height:'24%',minWidth:48,minHeight:48},
  note:{maxWidth:300,textAlign:'center',borderRadius:6,backgroundColor:'#342720f5',color:worldPalette.cream,paddingVertical:8,paddingHorizontal:12,fontSize:13,lineHeight:18},
});
