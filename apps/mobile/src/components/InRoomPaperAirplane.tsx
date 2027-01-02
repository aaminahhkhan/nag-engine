import { usePanelKeyboard } from '../lib/usePanelKeyboard';
import RoomInteractionBackdrop from './RoomInteractionBackdrop';
import { blueHourButtons as buttonArt } from '../theme/blueHourButtons';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Animated, AppState, BackHandler, Easing, Image, Platform, Pressable, StyleSheet, Text, View, type ViewProps, type ViewStyle } from 'react-native';
import { roomAirplanePose, roomAirplaneLandingScore, ROOM_AIRPLANE_DURATION_MS, type WardrobeItemId } from '@foundation/core';

import WalkingRoomSprite from './WalkingRoomSprite';
import OutfittedX from './XOutfitLayer';
import { roomPoseLayout } from './roomPoseLayout';
import { foregroundArtCrop } from './roomCrossing';
import { roomDuskColor } from './RoomAtmosphereOverlay';
import { observeRoomForeground, readRoomForeground } from './roomForeground';

type Phase = 'paper' | 'rise' | 'approach' | 'folding' | 'folded' | 'release' | 'flying' | 'landed' | 'retrieve' | 'lift' | 'carry' | 'return' | 'sit';
const chairArt=require('../../assets/room-props/x-attic-chair.png');
const idleArt=require('../../assets/room-props/x-attic-idle.png');
const holdArt=require('../../assets/room-props/x-attic-plane-hold.png');
const releaseArt=require('../../assets/room-props/x-attic-plane-release.png');
const foregroundArt=require('../../assets/room-props/x-room-crossing-furniture.webp');
// Exposed tabletop on the original artwork, to the left of the clay pot.
const sideTableSurface={x:320/390,y:371/520};
const roomFurniture={
  left: `${foregroundArtCrop.x/390*100}%`,
  top: `${foregroundArtCrop.y/520*100}%`,
  width: `${foregroundArtCrop.width/390*100}%`,
  height: `${foregroundArtCrop.height/520*100}%`,
} as const;
const deskFoot={x:.50,y:.694};
// Resting X uses the idle image at its natural size, aligned to the rug box.
const idleSize={width:80,height:112};
const rugTop=1-.24-.216;
const rugLeft=.415;
const releaseWrist={x:75/80,y:39/112};
const holdWrist={x:73/80,y:53/112};
const planeWidth=51, planeHeight=35;
type Point=Readonly<{x:number;y:number}>;
type Frame = Readonly<{x:number;y:number;rotation:number}>;
const samples=Array.from({length:26},(_,i)=>i/25);
const aimPresets = [
  { label:'Balanced', power:.8, angle:40, table:false },
  { label:'High arc', power:1, angle:67, table:false },
  { label:'Low glide', power:.46, angle:20, table:false },
  { label:'Side table', power:1, angle:46, table:true },
] as const;
export function sampledPath(power:number, angleDeg:number, origin:Point, table=false):readonly Frame[] {
  const throwParams={power,angleDeg,wind:.08};
  const floorEnd=roomAirplanePose({...throwParams,elapsedMs:ROOM_AIRPLANE_DURATION_MS});
  return samples.map(t=>{
    const f=roomAirplanePose({...throwParams,elapsedMs:t*ROOM_AIRPLANE_DURATION_MS});
    // Transfer the launch point to X's palm while leaving the landing point
    // (and therefore the existing score) unchanged.
    return {
      x:f.x+(origin.x-.25)*(1-t)+(table?(sideTableSurface.x-floorEnd.x)*t:0),
      y:f.y+(origin.y-.51)*(1-t)**2+(table?(sideTableSurface.y-floorEnd.y)*t**2:0),
      rotation:f.rotationDeg-(table?44*t**2:0),
    };
  });
}
function flickAim(dx:number,dy:number) {
  if(dx<25 || dx<=Math.abs(dy)*.25)return null;
  return {
    power:Math.min(1,Math.max(.4,Math.hypot(dx,dy)/180)),
    angle:Math.min(75,Math.max(15,Math.atan2(Math.max(0,-dy),dx)*180/Math.PI)),
  };
}

const paperPlaneArt=require('../../assets/room-props/paper-airplane-folded.png');
function PaperPlane() {
  return <Image source={paperPlaneArt} style={styles.paperCraft}
    resizeMode="contain" accessible={false}/>;
}

function facePixel(x:number,y:number,width:number,height:number,backgroundColor:string):ViewStyle {
  return {position:'absolute',left:`${x/idleSize.width*100}%`,top:`${y/idleSize.height*100}%`,
    width:`${width/idleSize.width*100}%`,height:`${height/idleSize.height*100}%`,backgroundColor};
}

// These strokes sit over the eyes and mouth shared by the release and idle
// sprites. The throw's Animated.Value also drives the downward glance.
function AirplaneExpression({glance,landed}:{glance:number|Animated.AnimatedInterpolation<number>;landed:boolean}) {
  return <Animated.View pointerEvents="none" accessible={false} aria-hidden
    testID={landed?'x-airplane-landing-expression':'x-airplane-flight-glance'}
    style={[StyleSheet.absoluteFill,{opacity:glance}]}>
    <View style={facePixel(47,21,2,2,'#f6e4c5')}/>
    <View style={facePixel(47,24,2,2,'#291b14')}/>
    <View style={facePixel(55,21,2,2,'#f6e4c5')}/>
    <View style={facePixel(55,24,2,2,'#291b14')}/>
    {landed&&<>
      <View style={facePixel(52,30,2,1,'#8d472b')}/>
      <View style={facePixel(54,29,1,1,'#8d472b')}/>
    </>}
  </Animated.View>;
}
/** The airplane is drawn in world space above the actual room, not on a score card. */
export default function InRoomPaperAirplane({reduceMotion,onClose,onLanded,pose,outfit,furnitureShade}:{
  reduceMotion:boolean;furnitureShade:number;onClose:()=>void;pose:'chair'|'rug';onLanded?:(score:number)=>void;outfit?:WardrobeItemId|null;
}) {
  const [phase,setPhase]=useState<Phase>('paper');
  const closeRef=useRef(onClose);
  closeRef.current=onClose;
  const exitRequested=useRef(false);
  const leftOnFloor=useRef(false);
  const requestClose=useCallback(()=>{
    if(exitRequested.current)return;
    if(phase==='paper'||reduceMotion){onClose();return;}
    exitRequested.current=true;
    // Finish the current route before starting back from the desk.
    if(phase==='rise'||phase==='approach'||phase==='retrieve'||phase==='lift'||phase==='carry')return;
    leftOnFloor.current=phase==='landed';
    setPhase('return');
  },[phase,reduceMotion,onClose]);
  const panel = usePanelKeyboard('paper-airplane', requestClose);
  useEffect(()=>{
    if(Platform.OS!=='android')return;
    const back=BackHandler.addEventListener('hardwareBackPress',()=>{
      requestClose();
      return true;
    });
    return ()=>back.remove();
  },[requestClose]);
  const heldPlane=useRef<ComponentRef<typeof Pressable>>(null);
  const nativeTouch=useRef<{id:number;x:number;y:number}|null>(null);
  const [size,setSize]=useState({width:0,height:0});
  const [aimIndex,setAimIndex]=useState(0);
  const aim=aimPresets[aimIndex];
  const [power,setPower]=useState<number>(aimPresets[0].power);
  const [angle,setAngle]=useState<number>(aimPresets[0].angle);
  const [tableShot,setTableShot]=useState(false);
  const [throwCount,setThrowCount]=useState(0);
  const [interrupted,setInterrupted]=useState(false);
  const landedRef=useRef(onLanded);
  landedRef.current=onLanded;
  const progress=useRef(new Animated.Value(0)).current;
  const foldProgress=useRef(new Animated.Value(0)).current;
  const rise=useRef(new Animated.Value(0)).current;
  const [walk]=useState(()=>new Animated.Value(0));
  const [returnProgress]=useState(()=>new Animated.Value(0));
  const sit=useRef(new Animated.Value(0)).current;
  const [retrieveProgress]=useState(()=>new Animated.Value(0));
  const liftProgress=useRef(new Animated.Value(0)).current;
  const [carryProgress]=useState(()=>new Animated.Value(0));
  const stride=useRef(new Animated.Value(0)).current;
  const fromChair=useRef(pose).current==='chair';
  const restingLayout=fromChair?roomPoseLayout.chair:roomPoseLayout.rug;
  const roomMeasured=size.width>0&&size.height>0;
  const startFolding=()=>setPhase(reduceMotion?'folded':fromChair?'rise':'approach');
  const launching=useRef(false);
  const windowBlurred=useRef(false);
  const interruptThrow=useCallback(()=>{
    if(!launching.current||exitRequested.current)return;
    launching.current=false;
    setInterrupted(true);
    setPhase('folded');
  },[]);
  useEffect(()=>{
    // Keep this subscription across the release-to-flight handoff. Android
    // can take window focus away before the activity background event arrives.
    const unobserve=observeRoomForeground(foreground=>{if(!foreground)interruptThrow();});
    if(Platform.OS!=='android')return unobserve;
    const blur=AppState.addEventListener('blur',()=>{
      windowBlurred.current=true;
      interruptThrow();
    });
    const focus=AppState.addEventListener('focus',()=>{windowBlurred.current=false;});
    return ()=>{blur.remove();focus.remove();unobserve();};
  },[interruptThrow]);
  const height=Math.min(size.width*.245*112/80,size.height*.216);
  const width=height*80/112;
  const atDesk={left:deskFoot.x*size.width-width/2,top:deskFoot.y*size.height-height,width,height};
  const start=fromChair
    ? {left:.815*size.width-width/2,top:.68*size.height-height,width,height}
    : {left:rugLeft*size.width+(idleSize.width-width)/2,
       top:rugTop*size.height+(idleSize.height-height)/2,width,height};
  const hand=(wrist:Point)=>({x:(atDesk.left+wrist.x*width)/Math.max(1,size.width),
    y:(atDesk.top+wrist.y*height)/Math.max(1,size.height)});
  const release=hand(releaseWrist);
  const path=useMemo(()=>sampledPath(power,angle,release,tableShot),[power,angle,release.x,release.y,tableShot]);
  const last=path[path.length-1];
  const eyeHeight=(atDesk.top+height*23/idleSize.height)/Math.max(1,size.height);
  const flightGlance=progress.interpolate({inputRange:samples,extrapolate:'clamp',
    outputRange:path.map(point=>Math.max(0,Math.min(1,(point.y-eyeHeight-.045)/.12)))});
  // Stop just beside the plane, with feet on the floor rather than on its shadow.
  const pickup={left:last.x*size.width-width*.92,top:(last.y+.025)*size.height-height,width,height};
  const carryWrist={x:width*(1-holdWrist.x),y:height*holdWrist.y};
  const lifting=phase==='lift';
  const returning=phase==='return';
  const sitting=phase==='sit';
  const chairMotion=sitting?sit:rise;
  const walking=phase==='approach'||phase==='retrieve'||phase==='carry'||returning;
  const routeProgress=returning?returnProgress:phase==='retrieve'?retrieveProgress:phase==='carry'?carryProgress:walk;
  const routeStart=phase==='approach'?start:phase==='carry'?pickup:atDesk;
  const routeEnd=returning?start:phase==='retrieve'?pickup:atDesk;
  const rugRoute=!fromChair&&(phase==='approach'||returning);
  const facing=phase==='retrieve'||returning&&routeEnd.left>=routeStart.left?1:-1;
  const web = Platform.OS === 'web';
  const deskAnchor={left:`${deskFoot.x*100}%` as const,top:`${deskFoot.y*100}%` as const};
  // Keep the paper attached to the rendered wrist while the layout event catches up.
  const paperAtWrist=(wrist:Point,halfWidth:number,halfHeight:number)=>{
    const offsetX=(wrist.x-.5)*width-halfWidth;
    const offsetY=(wrist.y-1)*height-halfHeight;
    return web
      ? {...deskAnchor,marginLeft:offsetX,marginTop:offsetY}
      : {left:deskFoot.x*size.width+offsetX,top:deskFoot.y*size.height+offsetY};
  };
  const refreshWebRoomSize=useCallback(()=>{
    if(!web)return;
    const node=panel.current as unknown as HTMLElement|null;
    if(!node)return;
    const {width,height}=node.getBoundingClientRect();
    if(width>0&&height>0)setSize(previous=>previous.width===width&&previous.height===height?previous:{width,height});
  },[panel,web]);
  const walkScale=rugRoute
    ? routeProgress.interpolate({inputRange:[0,1],outputRange:returning?[1,idleSize.width/width]:[idleSize.width/width,1]})
    : 1;
  const walkLeft = routeProgress.interpolate({inputRange:[0,1],
    outputRange:[routeStart,routeEnd].map(point=>
      `${(point.left+width/2)*100/Math.max(1,size.width)}%`)});
  const walkTop = routeProgress.interpolate({inputRange:[0,1],
    outputRange:[routeStart,routeEnd].map(point=>
      `${(point.top+height)*100/Math.max(1,size.height)}%`)});
  const holdSceneFocus=(retiringControls:string)=>{
    if(!web)return;
    const dialog=panel.current as unknown as HTMLElement|null;
    const focused=dialog?.ownerDocument.activeElement;
    // Move focus before the active control is disabled or unmounted. Keep
    // independent controls, such as Back, focused if the player chose them.
    if(dialog&&focused&&dialog.contains(focused)&&focused.matches(retiringControls)){
      dialog.focus({preventScroll:true});
    }
  };
  const requestThrow=useRef<(power?:number,angle?:number)=>void>(()=>{});
  requestThrow.current=(nextPower,nextAngle)=>{
    if(phase!=='folded'||launching.current||exitRequested.current||windowBlurred.current||!readRoomForeground())return;
    launching.current=true;
    holdSceneFocus('[data-testid="plane-next-action"], [data-testid="plane-in-hand"], [data-testid="plane-aim"]');
    setInterrupted(false);
    setPower(nextPower ?? aim.power);
    setAngle(nextAngle ?? aim.angle);
    setTableShot(nextPower===undefined&&aim.table);
    progress.setValue(0);
    if(reduceMotion)refreshWebRoomSize();
    setPhase(reduceMotion?'flying':'release');
  };
  useEffect(()=>{
    if((phase!=='rise'&&!sitting)||!roomMeasured)return;
    if(reduceMotion){
      if(exitRequested.current)closeRef.current();
      else setPhase('folded');
      return;
    }
    const motion=Animated.timing(chairMotion,{toValue:1,duration:330,easing:Easing.inOut(Easing.quad),
      useNativeDriver:true,isInteraction:false});
    motion.start(({finished})=>{
      if(!finished)return;
      if(sitting)closeRef.current();
      else setPhase('approach');
    });
    return ()=>motion.stop();
  },[phase,sitting,reduceMotion,chairMotion,roomMeasured]);
  useEffect(()=>{
    if(!walking||!roomMeasured)return;
    const next=phase==='approach'?'folding':phase==='retrieve'?'lift':'folded';
    if(reduceMotion){
      if(exitRequested.current)closeRef.current();
      else setPhase(next);
      return;
    }
    routeProgress.setValue(0);
    stride.setValue(0);
    const steps=Animated.loop(Animated.sequence([1,0].map(toValue=>
      Animated.timing(stride,{toValue,duration:150,useNativeDriver:true,isInteraction:false}))));
    const route=Animated.timing(routeProgress,{toValue:1,duration:phase==='approach'||returning?820:1050,
      easing:Easing.inOut(Easing.quad),useNativeDriver:true,isInteraction:false});
    steps.start();
    route.start(({finished})=>{
      if(!finished)return;
      if(returning){
        if(fromChair)setPhase('sit');
        else closeRef.current();
      }else if(exitRequested.current&&next!=='lift')setPhase('return');
      else setPhase(next);
    });
    return ()=>{route.stop();steps.stop();};
  },[phase,walking,reduceMotion,routeProgress,stride,roomMeasured,fromChair,returning]);
  useEffect(()=>{
    if(!lifting)return;
    liftProgress.setValue(0);
    const lift=Animated.timing(liftProgress,{toValue:1,duration:460,
      easing:Easing.inOut(Easing.quad),useNativeDriver:!web,isInteraction:false});
    lift.start(({finished})=>{if(finished)setPhase('carry');});
    return ()=>lift.stop();
  },[lifting,liftProgress,web]);
  // Observe the original native down before the child Pressable becomes
  // responder. Gesture deltas from a later responder grant lose that distance.
  const nativeFlick:ViewProps={
    onStartShouldSetResponderCapture:({nativeEvent})=>{
      const [touch]=nativeEvent.touches;
      nativeTouch.current=nativeEvent.touches.length===1&&touch
        ?{id:touch.identifier,x:touch.pageX,y:touch.pageY}:null;
      return false;
    },
    onMoveShouldSetResponderCapture:({nativeEvent})=>{
      const start=nativeTouch.current;
      const [touch]=nativeEvent.touches;
      return !!start&&nativeEvent.touches.length===1&&touch?.identifier===start.id&&
        Math.hypot(touch.pageX-start.x,touch.pageY-start.y)>12;
    },
    onResponderRelease:({nativeEvent})=>{
      const start=nativeTouch.current;
      nativeTouch.current=null;
      if(!start||nativeEvent.touches.length)return;
      const touch=nativeEvent.changedTouches.find(value=>value.identifier===start.id);
      const aim=touch&&flickAim(touch.pageX-start.x,touch.pageY-start.y);
      if(aim)requestThrow.current(aim.power,aim.angle);
    },
    onResponderTerminate:()=>{nativeTouch.current=null;},
  };
  useEffect(()=>{
    if(Platform.OS!=='web'||phase!=='folded')return;
    const node=heldPlane.current as unknown as HTMLElement | null;
    const win=node?.ownerDocument.defaultView;
    if(!node||!win)return;
    let start:{id:number;x:number;y:number}|null=null;
    let suppressClick=false;
    const down=(event:PointerEvent)=>{
      if(start||!event.isPrimary||event.button!==0)return;
      start={id:event.pointerId,x:event.clientX,y:event.clientY};
      suppressClick=false;
    };
    const move=(event:PointerEvent)=>{
      if(!start||start.id!==event.pointerId||suppressClick)return;
      if(Math.hypot(event.clientX-start.x,event.clientY-start.y)<=12)return;
      suppressClick=true;
      try{node.setPointerCapture(event.pointerId);}catch{/* Window listeners still see the release. */}
    };
    const finish=(event:PointerEvent,commit:boolean)=>{
      if(!start||start.id!==event.pointerId)return;
      const dx=event.clientX-start.x,dy=event.clientY-start.y;
      const aim=commit?flickAim(dx,dy):null;
      suppressClick=suppressClick||!commit||Math.hypot(dx,dy)>12;
      start=null;
      if(aim){
        requestThrow.current(aim.power,aim.angle);
      }else if(commit&&!suppressClick&&event.pointerType!=='mouse'){
        // A compatibility click isn't guaranteed after a browser touch sequence.
        const rect=node.getBoundingClientRect();
        if(event.clientX>=rect.left&&event.clientX<=rect.right&&event.clientY>=rect.top&&event.clientY<=rect.bottom){
          requestThrow.current();
        }
      }
    };
    const up=(event:PointerEvent)=>finish(event,true);
    const cancel=(event:PointerEvent)=>finish(event,false);
    const lostCapture=(event:PointerEvent)=>{
      // The image can lose its implicit touch capture when the button takes over.
      if(event.target===node)cancel(event);
    };
    const click=(event:MouseEvent)=>{
      // Preserve keyboard and assistive activation, which emit a zero-detail click.
      if(!suppressClick||event.detail===0)return;
      event.preventDefault();
      event.stopPropagation();
    };
    const drag=(event:DragEvent)=>event.preventDefault();
    node.addEventListener('pointerdown',down);
    node.addEventListener('lostpointercapture',lostCapture);
    node.addEventListener('click',click,true);
    node.addEventListener('dragstart',drag);
    win.addEventListener('pointermove',move);
    win.addEventListener('pointerup',up);
    win.addEventListener('pointercancel',cancel);
    return ()=>{
      node.removeEventListener('pointerdown',down);
      node.removeEventListener('lostpointercapture',lostCapture);
      node.removeEventListener('click',click,true);
      node.removeEventListener('dragstart',drag);
      win.removeEventListener('pointermove',move);
      win.removeEventListener('pointerup',up);
      win.removeEventListener('pointercancel',cancel);
      if(start&&node.hasPointerCapture(start.id))node.releasePointerCapture(start.id);
    };
  },[phase]);
  useEffect(()=>{
    if(phase!=='folding')return;
    if(reduceMotion){setPhase('folded');return;}
    foldProgress.setValue(0);
    let mounted=true;
    const animation=Animated.timing(foldProgress,{toValue:1,duration:550,
      useNativeDriver:true,isInteraction:false});
    animation.start(({finished})=>{if(mounted&&finished)setPhase('folded');});
    return ()=>{mounted=false;animation.stop();};
  },[phase,foldProgress,reduceMotion]);
  const inputRange=samples;
  // On the web, percentages let the browser resize the scene and plane
  // together, even before React Native Web sends the next layout event.
  const x=progress.interpolate({inputRange,outputRange:path.map(p=>p.x*size.width-planeWidth/2),extrapolate:'clamp'});
  const y=progress.interpolate({inputRange,outputRange:path.map(p=>p.y*size.height-planeHeight/2),extrapolate:'clamp'});
  const left=progress.interpolate({inputRange,outputRange:path.map(p=>p.x*100+'%'),extrapolate:'clamp'});
  const top=progress.interpolate({inputRange,outputRange:path.map(p=>p.y*100+'%'),extrapolate:'clamp'});
  const rotation=progress.interpolate({inputRange,
    outputRange:path.map(p=>p.rotation+'deg'),extrapolate:'clamp'});
  useEffect(()=>{
    if((phase!=='release'&&phase!=='flying')||!roomMeasured)return;
    let active=true;
    let stop=()=>{};
    const ready=()=>{
      if(!active||!launching.current||exitRequested.current)return false;
      if(!windowBlurred.current&&readRoomForeground())return true;
      interruptThrow();
      return false;
    };
    const finish=()=>{
      if(!ready())return;
      active=false;
      launching.current=false;
      setPhase('landed');
      setThrowCount(n=>n+1);
      if(!tableShot)landedRef.current?.(roomAirplaneLandingScore({power,angleDeg:angle,wind:.08}));
    };
    if(ready()){
      if(phase==='release'){
        const timer=setTimeout(()=>{
          if(!ready())return;
          // Sample the rendered wrist even if rotation's layout callback is late.
          refreshWebRoomSize();
          setPhase('flying');
        },180);
        stop=()=>clearTimeout(timer);
      }else{
        // A resize reprojects the path while preserving the same throw.
        progress.stopAnimation();
        progress.setValue(0);
        if(reduceMotion){
          progress.setValue(1);
          finish();
        }else{
          const movement=Animated.timing(progress,{toValue:1,duration:ROOM_AIRPLANE_DURATION_MS,
            easing:Easing.linear,useNativeDriver:!web,isInteraction:false});
          stop=()=>movement.stop();
          movement.start(({finished})=>{if(finished)finish();});
        }
      }
    }
    return ()=>{active=false;stop();};
  },[phase,progress,reduceMotion,roomMeasured,power,angle,tableShot,web,refreshWebRoomSize,interruptThrow]);
  useEffect(()=>()=>{progress.stopAnimation();foldProgress.stopAnimation();},[progress,foldProgress]);
  const retry=()=>{
    if(phase!=='landed'||exitRequested.current)return;
    holdSceneFocus('[data-testid="plane-next-action"], [data-testid="plane-waits-on-floor"]');
    if(!reduceMotion)refreshWebRoomSize();
    launching.current=false;
    retrieveProgress.setValue(0);
    carryProgress.setValue(0);
    setPhase(reduceMotion?'folded':'retrieve');
  };
  useLayoutEffect(()=>{
    if (Platform.OS !== 'web' || phase === 'paper') return;
    const node = panel.current as unknown as HTMLElement | null;
    if (!node) return;
    const doc = node.ownerDocument;
    // The initiating control disappears as X starts moving. Keep keyboard
    // focus in the scene, then offer the next action when it becomes available.
    if (doc.activeElement !== doc.body && doc.activeElement !== node) return;
    (node.querySelector<HTMLElement>('[data-testid="plane-next-action"]') ?? node)
      .focus({preventScroll:true});
  },[panel,phase]);
  const landed=phase==='landed';
  const status=phase==='paper'
    ? 'X: “Shall I fold this?”'
    : phase==='rise'
    ? 'X gets up from the chair.'
    : phase==='approach'
    ? 'X walks over to the desk.'
    : phase==='folding'
    ? 'X is folding the paper at his desk.'
    : phase==='folded'
    ? interrupted ? 'X held on to the plane. Throw again when you’re ready.'
      : 'X: “Pick an aim, or flick the plane from my hand.”'
    : phase==='release'
    ? 'X takes aim.'
    : phase==='flying'
    ? 'X watches the paper plane glide across the room.'
    : phase==='retrieve'||lifting
    ? 'X: “Hang on, I’ll get it.”'
    : phase==='carry'
    ? 'X brings the paper plane back.'
    : returning
    ? 'X walks back from the desk.'
    : sitting
    ? 'X settles into the chair.'
    : tableShot
    ? 'X: “It landed on the side table.”'
    : throwCount>1
    ? 'X: “That one had more confidence than the last.”'
    : 'X: “It actually flew. Do you want it back?”';
  const button=(label:string,handler:()=>void,testID?:string)=>
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={handler} testID={testID}
      style={({pressed})=>[styles.action,pressed&&styles.pressed]}>
      <Text style={styles.actionText}>{label}</Text>
    </Pressable>;
  return <View ref={panel} style={styles.overlay} pointerEvents="box-none"
    testID="room-plane-dialog" accessibilityLabel="Paper airplane"
    accessibilityViewIsModal onAccessibilityEscape={requestClose}
    aria-modal={web ? true : undefined} role={web ? 'dialog' : undefined} tabIndex={web ? -1 : undefined}
    onLayout={e=>{
      const {width,height}=e.nativeEvent.layout;
      setSize(prev=>prev.width===width&&prev.height===height?prev:{width,height});
    }}>
    <RoomInteractionBackdrop/>
    {roomMeasured&&<>
      {phase==='paper' && <OutfittedX testID="x-before-folding-plane" source={fromChair?chairArt:idleArt} outfit={outfit}
        pose={fromChair?'seated':'standing'} style={[styles.actor,restingLayout]}/>}
      {(phase==='rise'||sitting) && <Animated.View
        testID={sitting?'x-sits-after-plane':'x-rises-for-paper'} pointerEvents="none"
        style={[styles.actor,roomPoseLayout.chair,{transform:[
          {translateX:chairMotion.interpolate({inputRange:[0,1],outputRange:sitting?[-5,0]:[0,-5]})},
          {translateY:chairMotion.interpolate({inputRange:[0,1],outputRange:sitting?[6,0]:[0,6]})},
          {rotate:chairMotion.interpolate({inputRange:[0,1],outputRange:sitting?['-9deg','0deg']:['0deg','-9deg']})},
        ]}]}>
        <OutfittedX source={chairArt} outfit={outfit} pose="seated" style={StyleSheet.absoluteFill}/>
      </Animated.View>}
      {walking && roomMeasured && <Animated.View
        testID={returning?'x-walks-back-from-plane':phase==='approach'?'x-walks-to-paper'
          :phase==='retrieve'?'x-walks-to-landed-plane':'x-carries-plane-back'}
        pointerEvents="none" style={[styles.actor,web
          // The route follows the visible frame while its layout callback catches up.
          ? {left:walkLeft,top:walkTop,width,height,marginLeft:-width/2,marginTop:-height,transform:[{scale:walkScale}]}
          : [routeStart,{transform:[
            {translateX:routeProgress.interpolate({inputRange:[0,1],outputRange:[0,routeEnd.left-routeStart.left]})},
            {translateY:routeProgress.interpolate({inputRange:[0,1],outputRange:[0,routeEnd.top-routeStart.top]})},
            {scale:walkScale},
          ]}]]}>
        <WalkingRoomSprite width={width} height={height} stride={stride} outfit={outfit}
          facing={facing} sprite={phase==='carry'?holdArt:undefined}/>
        {phase==='carry'&&<View pointerEvents="none" style={[styles.animatedPlane,
          {left:carryWrist.x-planeWidth/2,top:carryWrist.y-planeHeight/2}]}
          testID="plane-in-carrying-hand"><PaperPlane/></View>}
      </Animated.View>}
      {lifting&&<OutfittedX testID="x-lifts-landed-plane" source={holdArt} outfit={outfit}
        pose="plane" resizeMode="stretch"
        style={[styles.actor,web?{
          left:`${(pickup.left+width/2)*100/size.width}%`,top:`${(last.y+.025)*100}%`,
          width,height,marginLeft:-width/2,marginTop:-height,
        }:pickup,{transform:[{scaleX:-1}]}]}/>}
      {lifting&&<Animated.View pointerEvents="none" testID="plane-being-lifted"
        style={[styles.animatedPlane,web?{
          left:liftProgress.interpolate({inputRange:[0,1],outputRange:[`${last.x*100}%`,
            `${(pickup.left+carryWrist.x)*100/size.width}%`]}),
          top:liftProgress.interpolate({inputRange:[0,1],outputRange:[`${last.y*100}%`,
            `${(pickup.top+carryWrist.y)*100/size.height}%`]}),
          marginLeft:-planeWidth/2,marginTop:-planeHeight/2,
        }:{transform:[
          {translateX:liftProgress.interpolate({inputRange:[0,1],
            outputRange:[last.x*size.width-planeWidth/2,pickup.left+carryWrist.x-planeWidth/2]})},
          {translateY:liftProgress.interpolate({inputRange:[0,1],
            outputRange:[last.y*size.height-planeHeight/2,pickup.top+carryWrist.y-planeHeight/2]})},
        ]}]}>
        <PaperPlane/>
      </Animated.View>}
      {phase!=='paper'&&phase!=='rise'&&!sitting&&!walking&&!lifting&&<OutfittedX
        testID={phase==='release'||phase==='flying'?'x-releases-plane':'x-holds-plane'}
        source={phase==='landed'?idleArt:phase==='release'||phase==='flying'?releaseArt:holdArt}
        outfit={outfit} pose={phase==='landed'?'standing':'plane'} resizeMode="stretch"
        style={[styles.actor,web
          ? {...deskAnchor,width,height,marginLeft:-width/2,marginTop:-height}
          : atDesk]}>
        {landed?<AirplaneExpression landed glance={1}/>
          :phase==='flying'&&!reduceMotion?<AirplaneExpression landed={false} glance={flightGlance}/>:null}
      </OutfittedX>}
      {phase==='paper' && <Pressable accessibilityRole="button" accessibilityLabel="Fold paper on X's desk"
        onPress={startFolding} style={styles.deskPaper}>
        <View style={styles.flatPaper}><View style={styles.paperStripe}/></View>
      </Pressable>}
      {phase==='folding' && <Animated.View pointerEvents="none" style={[styles.deskPaper,paperAtWrist(holdWrist,27,22),{
        transform:[{scaleX:foldProgress.interpolate({inputRange:[0,.6,1],outputRange:[1,.3,.65]})},
          {rotate:foldProgress.interpolate({inputRange:[0,1],outputRange:['-16deg','-3deg']})}],
      }]}>
        <View style={styles.flatPaper}><View style={styles.paperStripe}/></View>
      </Animated.View>}
      {phase==='folded' && <View pointerEvents="box-none"
        {...(web?{}:nativeFlick)} style={[styles.planeTrigger,paperAtWrist(holdWrist,26,22.5)]}>
        <Pressable ref={heldPlane} accessibilityRole="button" accessibilityLabel="Throw folded airplane into room"
          testID="plane-in-hand" onPress={()=>requestThrow.current()} style={styles.planePress}>
          <PaperPlane/>
          <Text accessible={false} pointerEvents="none" testID="plane-hand-cue" style={styles.worldCue}>Tap or flick</Text>
        </Pressable>
      </View>}
      {phase==='release'&&<View pointerEvents="none"
        style={[styles.animatedPlane,paperAtWrist(releaseWrist,planeWidth/2,planeHeight/2)]}>
        <PaperPlane/>
      </View>}
      {phase==='flying' && <View pointerEvents="none" style={[styles.flightFurniture,roomFurniture]}
        testID="plane-flight-furniture" accessible={false}>
        <Image source={foregroundArt} accessible={false} resizeMode="stretch" style={styles.furnitureImage}/>
        <Image source={foregroundArt} accessible={false} resizeMode="stretch"
          style={[styles.furnitureImage,{tintColor:roomDuskColor,opacity:furnitureShade}]}/>
      </View>}
      {phase==='flying' && <Animated.View accessible accessibilityRole="image" testID="plane-in-flight"
        accessibilityLabel="Paper airplane flying across X's room" pointerEvents="none"
        style={[styles.animatedPlane,!tableShot&&styles.behindFurniture,web
          ? {left,top,marginLeft:-planeWidth/2,marginTop:-planeHeight/2,transform:[{rotate:rotation}]}
          : {transform:[{translateX:x},{translateY:y},{rotate:rotation}]}]}>
        <PaperPlane/>
      </Animated.View>}
      {(phase==='landed'||phase==='retrieve'||leftOnFloor.current) && <Pressable
        testID="plane-waits-on-floor"
        accessibilityRole={phase==='landed'?'button':undefined}
        accessibilityLabel={phase==='landed'
          ? tableShot?'Pick up airplane from the side table':'Pick up airplane from the floor'
          : undefined}
        accessible={phase==='landed'} disabled={phase!=='landed'}
        onPress={retry}
        style={[styles.landedPlane,{left:`${last.x*100}%`,top:`${last.y*100}%`}]}>
        <View style={[styles.floorShadow,tableShot&&styles.tableShadow]}/>
        {phase==='landed'&&<View pointerEvents="none" style={styles.landingHalo} testID="plane-landing-highlight"/>}
        <PaperPlane/>
        {phase==='landed'&&<Text accessible={false} pointerEvents="none" style={styles.worldCue}>Pick up</Text>}
      </Pressable>}
    </>}
    <View style={styles.topRow} pointerEvents="box-none">
      {button('‹ Back',requestClose)}
      <Text style={styles.title}>PAPER AIRPLANE</Text>
    </View>
    {landed&&<View pointerEvents="none" style={[styles.landingReaction,{
      right:deskAnchor.left,bottom:`${(1-deskFoot.y)*100}%`,
      marginRight:width/2+8,marginBottom:height*.38,
    }]}>
      <Text accessibilityLiveRegion="polite" style={[styles.speech,styles.landingSpeech]}>{status}</Text>
    </View>}
    <View pointerEvents="box-none" style={[styles.bottomRow,landed&&styles.landingDock,
      size.height<=360&&styles.compactDock]}>
      {!landed&&<Text accessibilityLiveRegion="polite" style={styles.speech}>{status}</Text>}
      {phase==='paper'&&button('Fold the paper',startFolding)}
      {phase==='folded'&&<View style={styles.aimRow} pointerEvents="box-none">
        <Pressable accessibilityRole="button" accessibilityLabel={`Aim: ${aim.label}`} testID="plane-aim"
          accessibilityHint="Switches between balanced, high arc, low glide, and side table"
          onPress={()=>setAimIndex(index=>(index+1)%aimPresets.length)}
          style={({pressed})=>[styles.action,styles.aimAction,pressed&&styles.pressed]}>
          <Text style={styles.aimText}>{`Aim: ${aim.label}`}</Text>
        </Pressable>
        {button('Tap to throw · or flick the plane',()=>requestThrow.current(),'plane-next-action')}
      </View>}
      {landed&&button('Pick it up and try again',retry,'plane-next-action')}
    </View>
  </View>;
}
const styles=StyleSheet.create({
  actor:{position:'absolute'},
  overlay:{...StyleSheet.absoluteFill,zIndex:9},
  topRow:{position:'absolute',zIndex:11,top:12,left:8,right:8,flexDirection:'row',
    alignItems:'center',justifyContent:'space-between',gap:8},
  title:{fontSize:11,letterSpacing:2,fontWeight:'900',color:'#f9e5b8',
    paddingHorizontal:6,paddingVertical:6,backgroundColor:'#25212ad9',borderRadius:4},
  bottomRow:{position:'absolute',zIndex:11,bottom:68,left:10,right:10,alignItems:'center',gap:6},
  landingReaction:{position:'absolute',left:10,alignItems:'flex-end'},
  landingSpeech:{width:'100%',maxWidth:190},
  landingDock:{bottom:12},
  compactDock:{bottom:12,right:'48%',alignItems:'flex-start'},
  aimRow:{flexDirection:'row',alignItems:'stretch',justifyContent:'center',gap:6},
  aimAction:{width:108,backgroundColor:'#dbe9e8',borderColor:'#7eafac',paddingHorizontal:6},
  aimText:{fontSize:12,color:'#233c42',fontWeight:'800',textAlign:'center'},
  speech:{fontSize:13,color:'#f9e8cd',lineHeight:19,fontWeight:'600',
    backgroundColor:'#1b2735db',borderRadius:8,paddingHorizontal:9,paddingVertical:5,
    textAlign:'center',overflow:'hidden'},
  action:{ ...buttonArt.tile, minHeight:44,
    paddingHorizontal:10,paddingVertical:7,
    justifyContent:'center',alignItems:'center'
  },
  actionText:{ ...buttonArt.label, fontSize:12,textAlign:'center' },
  pressed:{opacity:.7},
  deskPaper:{position:'absolute',left:'18%',top:'49%',width:55,height:44,
    justifyContent:'center',alignItems:'center'},
  flatPaper:{width:22,height:18,backgroundColor:'#f1e4c8',borderWidth:2,borderColor:'#8e7758',
    transform:[{rotate:'-18deg'}],alignItems:'center',justifyContent:'center'},
  paperStripe:{height:2,width:12,backgroundColor:'#b1a083'},
  paperCraft:{width:planeWidth,height:planeHeight},
  planeTrigger:{position:'absolute',width:52,height:45},
  planePress:{width:'100%',height:'100%',alignItems:'center',justifyContent:'center',
    ...(Platform.OS==='web'?{touchAction:'none',userSelect:'none'}:{})},
  animatedPlane:{position:'absolute',top:0,left:0,width:planeWidth,height:planeHeight,zIndex:10},
  behindFurniture:{zIndex:6},
  flightFurniture:{position:'absolute',zIndex:7},
  furnitureImage:{width:'100%',height:'100%',position:'absolute'},
  tableShadow:{bottom:11,width:24,height:4},
  // The landing point belongs to the artwork. Percent offsets update in
  // the same layout pass as the room, before the next onLayout callback.
  landedPlane:{position:'absolute',width:50,height:44,marginLeft:-25,marginTop:-22,
    alignItems:'center',justifyContent:'center'},
  worldCue:{position:'absolute',bottom:'95%',minWidth:68,textAlign:'center',backgroundColor:'#332644f7',
    color:'#fff1cf',borderColor:'#c3a478',borderWidth:1,borderRadius:5,paddingVertical:3,paddingHorizontal:4,fontSize:10,fontWeight:'800'},
  landingHalo:{position:'absolute',bottom:3,width:46,height:24,borderRadius:18,borderWidth:2,
    borderColor:'#f4d591',backgroundColor:'#514353c9'},
  floorShadow:{position:'absolute',width:32,height:7,borderRadius:9,bottom:7,
    backgroundColor:'#211a20a0'},
});

