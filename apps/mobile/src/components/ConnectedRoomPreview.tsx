import { blueHourButtons as buttonArt } from '../theme/blueHourButtons';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Animated, BackHandler, Easing, Image, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { worldPalette } from '../theme/worldPalette';
import { usePanelKeyboard } from '../lib/usePanelKeyboard';
import { useRoomActionsKeyboard } from '../lib/useRoomActionsKeyboard';
import {starterWardrobeOutfit,wardrobeItems,type RoomLivingState,type RoomLivingAction,type WardrobeItemId} from '@foundation/core';
import CupboardDoors, {CupboardItems} from './CupboardDoors';
import {RoomDuelGesture,type DuelPresentation} from './RoomHandDuel';
import RoomAtmosphereOverlay, {RoomDusk,roomDuskColor,roomDuskOpacity} from './RoomAtmosphereOverlay';
import {CrossingStudyCompanion,type RoomCompanion} from './RoomStudyCompanion';
import {TravelingKettle} from './RoomTea';
import WalkingRoomSprite from './WalkingRoomSprite';
import OutfittedX from './XOutfitLayer';
import WardrobeTryOn from './WardrobeTryOn';
import {cupboardOrigin,foregroundArtCrop,roomCrossingRoute} from './roomCrossing';
import {observeRoomForeground,readRoomForeground} from './roomForeground';

const panorama = require('../../assets/room-props/x-room-crossing-panorama.webp');
const foreground = require('../../assets/room-props/x-room-crossing-furniture.webp');
const seated = require('../../assets/room-props/x-attic-chair.png');
const standing = require('../../assets/room-props/x-attic-idle.png');
// Intrinsic dimensions of the original standing sprite, also used by its walking leg cuts.
const spriteAspect = 80 / 112;

type Scene = 'rising' | 'out' | 'beside' | 'leaving' | 'returning' | 'empty' | 'panning';
const chairAspect=73/116;
// Match the existing quiet chair-side idle interval.
const cupboardIdleMs=38_000;
const mementos={scarf:'Folded scarf. Patched near the end.',blanket:'Spare blanket. Kept for cold evenings.'} as const;

// Second half of the live room. Account rewards stay under the existing server-authoritative flow.
export default function ConnectedRoomPreview({ companion, companionProgress, start, startChairArt=seated, outfit, ownedOutfits, onEquip, equipBusy, equipError, reduceMotion, onBack, onPlay, onLetters, onExplore, onTouchProp, chairSideProps, living, daylight, wateredToday, livingReady, speech, activitiesOpen, interactionPaused, interactionRevision, requestReturn, onArrive, duel, onPresence, onArtFailure, hideSeekActive=false, activityModalOpen=false }: {
  start: 'chair' | 'rug'; startChairArt?:number; reduceMotion: boolean; onBack: () => void;
  companion?: RoomCompanion|null; companionProgress: Animated.Value;
  outfit?:WardrobeItemId|null;
  ownedOutfits:readonly WardrobeItemId[];
  onEquip:(id:WardrobeItemId)=>void;
  equipBusy:boolean;
  equipError:string;
  onPlay: () => void; onLetters: () => void; onExplore: () => void;
  onTouchProp: (action:RoomLivingAction) => Promise<boolean>; living: RoomLivingState; daylight:number; wateredToday:boolean; livingReady:boolean;
  chairSideProps:ReactNode;
  speech?:string|null; activitiesOpen:boolean; interactionPaused:boolean; interactionRevision:number; requestReturn?:boolean; onArrive?:()=>void;
  duel:DuelPresentation;onPresence:(present:boolean)=>void;onArtFailure:()=>void;
  hideSeekActive?:boolean;
  activityModalOpen?:boolean;
}) {
  const [scene,setScene]=useState<Scene>(start==='chair'?'rising':'out');
  // Derive the cupboard door from shared room state, so the furniture panel
  // and the actual physical wardrobe cannot disagree or silently reset.
  const open=living.wardrobeOpened;
  const [doorsOpened,setDoorsOpened]=useState(false);
  const starter=starterWardrobeOutfit(living);
  const stageRef = useRef<ComponentRef<typeof View>>(null);
  const [trying,setTrying]=useState<WardrobeItemId|null>(null);
  const owned=wardrobeItems.filter(item=>ownedOutfits.includes(item.id));
  const preview=trying ? owned.find(item=>item.id===trying) : undefined;
  const endTryOn=useCallback(()=>{
    if(equipBusy)return;
    setTrying(null);
    if(Platform.OS==='web'){
      requestAnimationFrame(()=>{
        const stage=stageRef.current as unknown as HTMLElement|null;
        if(stage&&stage.ownerDocument.activeElement===stage.ownerDocument.body){
          stage.querySelector<HTMLElement>('[data-testid="room-cupboard-coat"]')?.focus({preventScroll:true});
        }
      });
    }
  },[equipBusy]);
  const tryOnDialog=usePanelKeyboard(preview?'room-closeup':null,endTryOn,preview?preview.id+':'+outfit+':'+equipBusy:undefined,'cupboard-try-on-back');
  useEffect(()=>{
    if(!preview||Platform.OS==='web')return;
    const back=BackHandler.addEventListener('hardwareBackPress',()=>{endTryOn();return true;});
    return ()=>back.remove();
  },[preview,endTryOn]);
  const [inspected,setInspected]=useState<string|null>(null);
  const [cupboardToolsOpen,setCupboardToolsOpen]=useState(false);
  const [size,setSize]=useState({width:0,height:0});
  const [loaded,setLoaded]=useState({panorama:false,foreground:false,chair:false,standing:false});
  const markLoaded=(art:keyof typeof loaded)=>setLoaded(old=>old[art]?old:{...old,[art]:true});
  const sceneReady=size.width>0&&size.height>0&&loaded.panorama&&loaded.foreground&&loaded.standing&&
    (start!=='chair'||reduceMotion||loaded.chair);

  const doorFocus = useRef<{open:boolean}|null>(null);
  const controlsBlocked=!sceneReady||hideSeekActive||activityModalOpen||!!preview;
  const arrived = sceneReady && (scene === 'beside' || scene === 'empty');
  useLayoutEffect(()=>{
    if(Platform.OS==='web'){
      (stageRef.current as unknown as HTMLElement|null)?.toggleAttribute('inert',controlsBlocked);
    }
  },[controlsBlocked]);
  useLayoutEffect(() => {
    if (Platform.OS !== 'web') return;
    const stage = stageRef.current as unknown as HTMLElement | null;
    if (!stage) return;
    if (!arrived||stage.hasAttribute('inert')) return;
    const active = stage.ownerDocument.activeElement;
    if (active && active !== stage.ownerDocument.body && !active.closest('[inert]')) return;
    stage.querySelector<HTMLElement>('[data-testid="room-crossing-back"]')?.focus({preventScroll:true});
  }, [arrived, sceneReady,hideSeekActive]);

  useLayoutEffect(()=>{
    const request=doorFocus.current;
    if(!request)return;
    if(!arrived||controlsBlocked||interactionPaused||activitiesOpen||duel){
      doorFocus.current=null;
      return;
    }
    if(request.open!==open||open&&!doorsOpened)return;
    doorFocus.current=null;
    const stage=stageRef.current as unknown as HTMLElement|null;
    if(!stage||stage.ownerDocument.activeElement!==stage.ownerDocument.body)return;
    const target=open
      ? stage.querySelector<HTMLElement>('[data-testid="room-cupboard-coat"]') ??
        stage.querySelector<HTMLElement>('[data-testid="room-cupboard-scarf"]')
      : stage.querySelector<HTMLElement>('[data-testid="room-cupboard-open"]');
    target?.focus({preventScroll:true});
  },[arrived,controlsBlocked,interactionPaused,activitiesOpen,duel,doorsOpened,open]);

  const stride=useRef(new Animated.Value(0)).current;
  useEffect(()=>{
    if(!inspected)return;
    const timer=setTimeout(()=>setInspected(null),3200);
    return ()=>clearTimeout(timer);
  },[inspected]);
  // X can leave independently, but never abandons the player during a game,
  // a furniture/letter panel, or a visible inspection. A backgrounded visit
  // has no accumulated idle time. Use the same movement as the explicit
  // 'Let X go back' action, without moving the camera or shutting the doors.
  useLayoutEffect(()=>{
    if(scene!=='beside'||!sceneReady||!livingReady||interactionPaused||activitiesOpen||hideSeekActive||
      cupboardToolsOpen||inspected||preview||speech||duel||requestReturn)return;
    let timer:ReturnType<typeof setTimeout>|undefined;
    const clear=()=>{if(timer!==undefined)clearTimeout(timer);timer=undefined;};
    const sync=(foreground:boolean)=>{
      clear();
      if(!foreground)return;
      timer=setTimeout(()=>{
        if(!readRoomForeground())return;
        setScene('leaving');
      },cupboardIdleMs);
    };
    const stop=observeRoomForeground(sync);
    return ()=>{clear();stop();};
  },[scene,sceneReady,livingReady,interactionPaused,activitiesOpen,hideSeekActive,cupboardToolsOpen,inspected,preview,speech,duel,requestReturn,interactionRevision]);
  const progress=useMemo(()=>new Animated.Value(0),[scene]);
  const backRef=useRef(onBack);
  backRef.current=onBack;
  const arriveRef=useRef(onArrive);
  arriveRef.current=onArrive;
  useEffect(()=>{if(scene==='beside'&&livingReady)arriveRef.current?.();},[scene,livingReady]);
  useEffect(()=>{onPresence(scene==='beside');},[onPresence,scene]);
  const second=scene==='beside'||scene==='leaving'||scene==='returning'||scene==='empty';
  const cupboardActions = useRoomActionsKeyboard(second && cupboardToolsOpen && !controlsBlocked && !duel, setCupboardToolsOpen);
  const independentDeparture=scene==='leaving';
  const traveling=scene==='out'||scene==='leaving'||scene==='returning';
  const moving=traveling && !reduceMotion;
  const direction=scene==='leaving'||scene==='returning'||scene==='panning'?-1:1;
  const route=scene==='panning'
    ? [{at:0,x:.5375,y:.76,camera:cupboardOrigin},{at:1,x:.5375,y:.76,camera:0}]
    : roomCrossingRoute(second?'cupboard':start,scene==='returning');
  const companionTravel=!reduceMotion
    ? scene==='out'?'out':scene==='panning'||scene==='returning'?'back':undefined
    : undefined;
  const active=scene==='rising'||traveling||scene==='panning';
  const canGreetCompanion=!!companion&&second&&!active&&!cupboardToolsOpen&&!inspected
    &&!controlsBlocked&&!interactionPaused&&!activitiesOpen&&!duel;
  const at=active&&!reduceMotion?0:1;
  const index=scene==='beside'?0:at;
  const point=route[index===1?route.length-1:0]!;
  const width=Math.min(size.width*.245,size.height*.216*spriteAspect);
  const height=width/spriteAspect;
  const W=size.width,H=size.height;
  const floor=(y:number)=>y===.76 ? .652*H+height/2 : y*H;
  const interpolate=(key:'x'|'y'|'camera',scale:number)=>progress.interpolate({
    inputRange:route.map(p=>p.at),outputRange:route.map(p=>key==='y'?floor(p.y):p[key]*scale),extrapolate:'clamp',
  });
  const camera=scene==='rising'?0:(traveling||scene==='panning')&&!reduceMotion
    ?interpolate('camera',-W):-(scene==='empty'?cupboardOrigin:point.camera)*W;

  // Layout changes reproject the path above using the current progress.
  // Restarting this effect on width/height changes rewinds X and the camera.
  useEffect(()=>{
    if(!sceneReady||!active)return;
    let alive=true;
    const done=()=>{
      if(!alive)return;
      if(scene==='rising')setScene('out');
      else if(scene==='out')setScene('beside');
      else if(scene==='leaving')setScene('empty');
      else backRef.current();
    };
    if(reduceMotion){done();return ()=>{alive=false;};}
    progress.setValue(0);
    stride.setValue(0);
    const steps=Animated.loop(Animated.sequence([1,0].map(toValue=>Animated.timing(stride,{
      toValue,duration:146,easing:Easing.inOut(Easing.quad),useNativeDriver:true,isInteraction:false,
    }))));
    if(traveling)steps.start();
    const move=Animated.timing(progress,{toValue:1,duration:scene==='rising'?360:scene==='panning'?600:start==='chair'?1550:1720,
      easing:scene==='rising'?Easing.inOut(Easing.quad):Easing.linear,useNativeDriver:true,isInteraction:false});
    move.start(({finished})=>{if(finished){steps.stop();done();}});
    return ()=>{alive=false;steps.stop();move.stop();};
  },[scene,reduceMotion,progress,stride,sceneReady,active,traveling,start]);

  function back(){
    if(duel || hideSeekActive || (scene!=='beside' && scene!=='empty'))return;
    setCupboardToolsOpen(false);
    if(open)onTouchProp('wardrobe');
    setScene(scene==='empty'?'panning':'returning');
  }
  function moveDoors(nextOpen:boolean) {
    const stage=Platform.OS==='web' ? stageRef.current as unknown as HTMLElement|null : null;
    const opener=nextOpen?'room-cupboard-open':'room-cupboard-close';
    const active=stage?.ownerDocument.activeElement;
    const request=active?.getAttribute('data-testid')===opener ? {open:nextOpen} : null;
    doorFocus.current=request;
    if(nextOpen)setCupboardToolsOpen(false);
    else setInspected(null);
    void onTouchProp('wardrobe').then(saved=>{
      if(!saved&&doorFocus.current===request)doorFocus.current=null;
    });
  }
  const swipeBack=useRef(back);swipeBack.current=back;
  const swipe=useRef(PanResponder.create({
    onMoveShouldSetPanResponder:(_,g)=>g.dx>32 && g.dx>Math.abs(g.dy)*1.6,
    onPanResponderRelease:(_,g)=>{if(g.dx>55)swipeBack.current();},
  })).current;
  useEffect(()=>{
    if(!requestReturn || (scene!=='beside'&&scene!=='empty'))return;
    setCupboardToolsOpen(false);
    setScene(scene==='empty'?'panning':'returning');
  },[requestReturn,scene]);

  const stepX=moving||scene==='panning'&&!reduceMotion?interpolate('x',W):point.x*W;
  const stepY=moving||scene==='panning'&&!reduceMotion?interpolate('y',H):floor(point.y);
  const chairW=Math.min(W*.19,H*.188*chairAspect);
  const chairH=chairW/chairAspect;
  // Begin on the exact seated art, tip forward on the cushion, then plant
  // the standing feet before the stride starts. Never cross-fade two bodies.
  const chairLeft=.825*W-chairW/2;
  const chairTop=.535*H-chairH/2;
  const toggle=(label:string,fn:()=>void,disabled=false,accessibleName=label,testID?:string)=><Pressable testID={testID}
    accessibilityRole="button" accessibilityLabel={accessibleName}
    style={styles.button} onPress={fn} disabled={disabled}>
    <Text style={styles.label}>{label}</Text>
  </Pressable>;
  const foregroundPosition={left:foregroundArtCrop.x*W/390,top:foregroundArtCrop.y*H/520,
    width:foregroundArtCrop.width*W/390,height:foregroundArtCrop.height*H/520};
  const status=scene==='beside'?'X is standing beside the cupboard.'
    : scene==='empty'?'X went back to the other side. You can still look inside.'
    : scene==='rising'?'X is getting up from the chair.':'X is walking.';

  return <><View ref={stageRef} testID="room-crossing-stage" style={[styles.root,!sceneReady&&styles.preparing]} pointerEvents={controlsBlocked?'none':'auto'}
    accessibilityElementsHidden={controlsBlocked} importantForAccessibility={controlsBlocked?'no-hide-descendants':'auto'}
    aria-hidden={controlsBlocked} onLayout={e=>{const {width,height}=e.nativeEvent.layout;setSize(prev=>prev.width===width&&prev.height===height?prev:{width,height});}} {...(!controlsBlocked?swipe.panHandlers:{})}>
    <Image source={standing} style={styles.preload} accessible={false}
      onLoad={()=>markLoaded('standing')} onError={onArtFailure}/>
    {start==='chair'&&<Image source={startChairArt} style={styles.preload} accessible={false}
      onLoad={()=>markLoaded('chair')} onError={onArtFailure}/>}
    {W>0&&<Animated.View testID="room-crossing-world" pointerEvents={canGreetCompanion?'box-none':'none'}
      style={{position:'absolute',top:0,left:0,width:(1+cupboardOrigin)*W,height:H,transform:[{translateX:camera}]}}>
      <Image source={panorama} testID="room-crossing-panorama" style={styles.full} resizeMode="stretch" accessible={false}
        onLoad={()=>markLoaded('panorama')} onError={onArtFailure}/>
      <CupboardDoors width={W} height={H} left={cupboardOrigin*W} open={open} reduceMotion={reduceMotion}
        onOpened={setDoorsOpened}/>
      <RoomDusk state={living} daylight={daylight}/>
      <View pointerEvents="none" style={{position:'absolute',left:0,top:0,width:W,height:H}}>
        <RoomAtmosphereOverlay side="chair" state={living} daylight={daylight} wateredToday={wateredToday} includeDusk={false}
          roomWidth={W} reduceMotion={reduceMotion}/>
        {chairSideProps}
      </View>
      {scene==='rising'&&!reduceMotion&&<Animated.View testID="room-crossing-rise"
        style={{position:'absolute',zIndex:2,left:chairLeft,top:chairTop,width:chairW,height:chairH,
          opacity:progress.interpolate({inputRange:[0,.56,.561,1],outputRange:[1,1,0,0]}),
          transform:[
            {translateX:progress.interpolate({inputRange:[0,1],outputRange:[0,-chairW*.08]})},
            {translateY:progress.interpolate({inputRange:[0,.35,1],outputRange:[0,chairH*.04,chairH*.10]})},
            {rotate:progress.interpolate({inputRange:[0,1],outputRange:['0deg','-8deg']})},
          ]}}><OutfittedX source={startChairArt} outfit={outfit} pose="seated" resizeMode="stretch" style={styles.full}/></Animated.View>}
      {scene==='rising'&&!reduceMotion&&<Animated.View testID="room-crossing-plant-feet"
        style={{position:'absolute',zIndex:2,left:W*.825-width/2,top:H*.688-height,width,height,
          opacity:progress.interpolate({inputRange:[0,.56,.561,1],outputRange:[0,0,1,1]}),
          transform:[{scaleY:progress.interpolate({inputRange:[0,.56,1],outputRange:[.91,.91,1]})},
            {translateY:progress.interpolate({inputRange:[0,.56,1],outputRange:[height*.045,height*.045,0]})}],
        }}><OutfittedX source={standing} outfit={outfit} style={styles.full}/></Animated.View>}
      {scene!=='empty'&&scene!=='rising'&&!hideSeekActive&&<Animated.View testID="room-crossing-x" accessible accessibilityRole="image"
        accessibilityLabel={status} pointerEvents="none" style={{position:'absolute',zIndex:2,width,height,left:-width/2,top:-height,
          transform:[{translateX:stepX},{translateY:stepY}]}}>
        {moving?<WalkingRoomSprite width={width} height={height} stride={stride} facing={direction} outfit={outfit}/>:
          <OutfittedX source={standing} outfit={preview?.id??outfit} fillImageFrame style={styles.full}/>}
        {scene==='beside'&&duel&&<RoomDuelGesture pose="cupboard" presentation={duel}/>}
      </Animated.View>}
      {companion && sceneReady && !controlsBlocked && !interactionPaused && !activitiesOpen && !duel &&
        <CrossingStudyCompanion companion={companion} chairProgress={companionProgress} crossingProgress={progress}
          width={W} height={H} side={second?'cupboard':'chair'} travel={companionTravel}
          allowGreeting={canGreetCompanion}/>}
      <Image source={foreground} testID="room-crossing-foreground" pointerEvents="none" resizeMode="stretch" accessible={false}
        style={[styles.crossingForeground,foregroundPosition]}
        onLoad={()=>markLoaded('foreground')} onError={onArtFailure}/>
      <Image source={foreground} testID="room-crossing-foreground-dusk" pointerEvents="none" resizeMode="stretch" accessible={false}
        style={[styles.crossingForeground,foregroundPosition,{tintColor:roomDuskColor,opacity:roomDuskOpacity(living,daylight)}]}/>
      <View testID="room-crossing-tabletop-props" pointerEvents="none"
        style={{position:'absolute',left:0,top:0,width:W,height:H,zIndex:4}}>
        <TravelingKettle/>
      </View>
    </Animated.View>}
    {!duel&&!hideSeekActive&&!interactionPaused&&<View testID="room-cupboard-navigation" style={styles.header}>
      {toggle('‹ Chair',back,scene!=='beside'&&scene!=='empty','‹ Chair','room-crossing-back')}
      {second&&open&&(!active||independentDeparture)&&toggle('Shut doors',()=>moveDoors(false),false,'Close cupboard doors','room-cupboard-close')}
      <Pressable ref={cupboardActions.trigger} accessibilityRole="button"
        accessibilityLabel={cupboardToolsOpen?'Hide room actions':'More room actions'}
        accessibilityState={{expanded:cupboardToolsOpen}} aria-expanded={cupboardToolsOpen} aria-controls={cupboardToolsOpen?"cupboard-room-actions":undefined}
        style={styles.button} onPress={()=>setCupboardToolsOpen(v=>!v)} disabled={active}>
        <Text style={styles.label}>{cupboardToolsOpen?'✕':'⋯'}</Text>
      </Pressable>
    </View>}
    {second&&cupboardToolsOpen&&!interactionPaused&&<View ref={cupboardActions.panel} nativeID="cupboard-room-actions" style={styles.cupboardMenu}>
      {toggle('Play with X',()=>{setCupboardToolsOpen(false);onPlay();})}
      {toggle('Letters',()=>{setCupboardToolsOpen(false);onLetters();})}
      {toggle('Furniture',()=>{setCupboardToolsOpen(false);onExplore();})}
      {scene==='beside'&&toggle('Let X go back',()=>{
        setCupboardToolsOpen(false);setScene('leaving');
      })}
    </View>}
    {second&&scene!=='returning'&&<>
      {!duel&&!open&&living.cupboardUnlocked&&<Pressable testID="room-cupboard-open" accessibilityRole="button" accessibilityLabel="Open X's cupboard doors"
        accessibilityHint="Inspect the clothes inside the wardrobe" style={styles.wardrobeTouch}
        onPress={()=>moveDoors(true)}/>}
      {!duel&&<><Pressable accessibilityRole="button" accessibilityLabel="Lantern on the wall"
        style={styles.lanternTouch} onPress={()=>onTouchProp('lamp')}/>
      <Pressable accessibilityRole="button" accessibilityLabel="Fold the blanket on the stool"
        style={styles.blanketTouch} onPress={()=>onTouchProp('make-bed')}/>
      <Pressable accessibilityRole="button" accessibilityLabel="Read a book by the rug"
        style={styles.booksTouch} onPress={()=>onTouchProp('read-book')}/>
      {!open&&<Pressable accessibilityRole="button" accessibilityLabel="Look at X's hanging scarf"
        style={styles.scarfTouch} onPress={()=>setInspected('X: “That old scarf is still my favourite.”')}/>}</>}
      {!duel&&open&&doorsOpened&&<CupboardItems starterName={starter?.name}
        onInspect={item=>{
          if(item==='coat'){
            if(!arrived||!owned.length)return;
            setInspected(null);
            setCupboardToolsOpen(false);
            setTrying(owned.find(garment=>garment.id===outfit)?.id??owned[0].id);
          }else setInspected(mementos[item]);
        }}/>}
      {!duel&&!livingReady&&<Text style={styles.lockedBadge}>Opening room memories…</Text>}
      {!duel&&!activitiesOpen&&!hideSeekActive&&!preview&&!!(inspected||speech)&&<View style={styles.sceneSpeech} pointerEvents="none" testID="cupboard-room-speech">
        <Text accessibilityLiveRegion="polite" style={styles.sceneSpeechText}>{inspected||speech}</Text>
      </View>}
    </>}
    {active&&<View style={styles.footer} pointerEvents="box-none">
      <Text accessibilityLiveRegion="polite" style={styles.badge}>{status}</Text>
    </View>}
  </View>
  {preview&&<View ref={tryOnDialog} style={styles.tryOn} accessibilityLabel="X’s cupboard wardrobe"
    accessibilityViewIsModal aria-modal={Platform.OS==='web'?true:undefined}
    role={Platform.OS==='web'?'dialog':undefined} tabIndex={Platform.OS==='web'?-1:undefined}
    onAccessibilityEscape={endTryOn}>
    <View style={styles.tryOnHeader}>
      <Text accessibilityRole="header" style={styles.tryOnTitle}>X’s wardrobe</Text>
      <Pressable testID="cupboard-try-on-back" accessibilityRole="button" accessibilityLabel="Back to cupboard"
        disabled={equipBusy} style={styles.button} onPress={endTryOn}>
        <Text style={styles.label}>Back</Text>
      </Pressable>
    </View>
    <ScrollView style={styles.tryOnScroll} contentContainerStyle={styles.tryOnContent}>
      <View style={styles.garments}>
        {owned.map(item=><Pressable key={item.id} accessibilityRole="button" accessibilityLabel={'Try on '+item.name}
          accessibilityState={{selected:preview.id===item.id,disabled:equipBusy}} disabled={equipBusy}
          onPress={()=>setTrying(item.id)} style={[styles.button,preview.id===item.id&&buttonArt.selected]}>
          <Text style={[styles.label,preview.id===item.id&&buttonArt.selectedLabel]}>{item.name}</Text>
        </Pressable>)}
      </View>
      <Text accessibilityLiveRegion="polite" style={styles.tryOnText}>
        {preview.id==='starter_coat'?'Free starter outfit. It’s the coat X started with. ':''}
        {preview.id===outfit?'X is wearing this now.':'Trying it on. Save to keep this outfit.'}
      </Text>
      {scene==='empty'&&<WardrobeTryOn outfit={preview.id}/>}
      {!!equipError&&<Text accessibilityLiveRegion="polite" style={styles.tryOnText}>{equipError}</Text>}
    </ScrollView>
    {preview.id!==outfit&&<Pressable testID="cupboard-save-outfit" accessibilityRole="button"
      accessibilityLabel={'Equip '+preview.name} disabled={equipBusy} accessibilityState={{disabled:equipBusy}}
      onPress={()=>onEquip(preview.id)} style={[styles.button,buttonArt.primary,equipBusy&&styles.saving]}>
      <Text style={[styles.label,buttonArt.selectedLabel]}>{equipBusy?'Saving…':'Equip '+preview.name}</Text>
    </Pressable>}
  </View>}
  </>;
}

const styles=StyleSheet.create({
  root:{position:'absolute',top:0,bottom:0,left:0,right:0,zIndex:20,overflow:'hidden',backgroundColor:worldPalette.dusk},
  preparing:{opacity:0},
  preload:{position:'absolute',width:1,height:1,opacity:0},
  crossingForeground:{position:'absolute',top:0,zIndex:3},
  full:{width:'100%',height:'100%',position:'absolute',left:0,top:0},
  header:{position:'absolute',zIndex:5,top:10,left:10,right:10,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:4,flexWrap:'wrap'},
  button:{ ...buttonArt.tile,
    paddingHorizontal:11,paddingVertical:7,minHeight:44,justifyContent:'center'
  },
  label:{ ...buttonArt.label, fontSize:14 },
  badge:{color:worldPalette.cream,fontSize:13,backgroundColor:'#1b272df0',padding:7,borderRadius:6,textAlign:'center'},
  cupboardMenu:{position:'absolute',zIndex:9,right:10,top:63,
    backgroundColor:'#1b272df0',borderRadius:10,borderColor:'#a18c6f',
    borderWidth:1,padding:8,gap:6,minWidth:146},
  wardrobeTouch:{position:'absolute',zIndex:5,left:'17%',top:'17%',width:'36%',height:'36%'},
  lanternTouch:{position:'absolute',zIndex:3,left:'0%',top:'13%',width:'11%',height:'16%'},
  blanketTouch:{position:'absolute',zIndex:3,left:'66%',top:'46%',width:'30%',height:'12%'},
  booksTouch:{position:'absolute',zIndex:3,left:'0%',top:'79%',width:'27%',height:'21%'},
  scarfTouch:{position:'absolute',zIndex:3,left:'56%',top:'22%',width:'13%',height:'25%'},
  tryOn:{position:'absolute',zIndex:21,top:10,left:10,right:10,maxHeight:'56%',padding:9,gap:7,
    backgroundColor:'#213139',borderRadius:10,borderColor:'#af9677',borderWidth:1},
  tryOnHeader:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},
  tryOnTitle:{color:worldPalette.cream,fontWeight:'800',fontSize:16,flexShrink:1},
  tryOnScroll:{minHeight:0,flexShrink:1},
  tryOnContent:{gap:7},
  garments:{flexDirection:'row',flexWrap:'wrap',gap:5},
  tryOnText:{color:worldPalette.cream,fontSize:13},
  saving:{opacity:.65},
  lockedBadge:{position:'absolute',left:'17%',top:'55%',color:worldPalette.cream,backgroundColor:'#332219',padding:6},
  sceneSpeech:{position:'absolute',zIndex:10,left:'12%',right:'12%',bottom:'10%',
    backgroundColor:'#efdbbaf2',borderRadius:8,borderWidth:2,borderColor:'#4a3224',
    padding:8,alignItems:'center'},
  sceneSpeechText:{color:'#2f251c',fontSize:13,fontWeight:'700',textAlign:'center'},
  hotspot:{position:'absolute',zIndex:4,left:'35%',top:'42%'},footer:{position:'absolute',zIndex:5,left:10,right:10,bottom:16,
    alignItems:'center',gap:8},
  panel:{position:'absolute',zIndex:8,left:'8%',right:'8%',top:'19%',padding:12,gap:8,backgroundColor:'#332219f7',borderWidth:2,
    borderColor:'#9f7850',borderRadius:9},
  row:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:6},
  heading:{fontSize:17,fontWeight:'800',color:worldPalette.cream,flexShrink:1},
  item:{padding:7,borderRadius:5,backgroundColor:'#241a14'},
  note:{color:'#e4c7a2',fontSize:14},
});

