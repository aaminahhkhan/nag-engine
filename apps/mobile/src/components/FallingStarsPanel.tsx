import {useRoomAndroidBack} from '../lib/useRoomAndroidBack';
import RoomInteractionBackdrop from './RoomInteractionBackdrop';
import { blueHourButtons as buttonArt } from '../theme/blueHourButtons';
import {useCallback,useEffect,useRef,useState} from 'react';
import {Animated,Easing,Platform,Pressable,StyleSheet,Text,View} from 'react-native';
import AsyncStorage from '../lib/accountStorage';
import {usePanelKeyboard} from '../lib/usePanelKeyboard';
import {worldPalette} from '../theme/worldPalette';
import {atticGlass} from './rainWindowGeometry';
import {catchRoomStar,pauseStarRound,readBestStarScore,resumeStarRound,starRoundAt,startStarRound,STAR_ROUND_MS,STAR_SLOT_MS,type StarRound} from './fallingStarsRound';
import {observeRoomForeground,readRoomForeground} from './roomForeground';

type Phase='ready'|'playing'|'paused'|'finished';
type Size={width:number;height:number};
const paths=[
  [.35,.17,.40,.53], [.76,.29,.54,.43], [.29,.34,.30,.49], [.68,.11,.44,.50],
] as const;
const sprite=[
  '....g....','....g....','...gcg...','..gcccg..','ggccwccgg',
  '..gcccg..','...gcg...','....g....','....g....',
];
const gold={g:'#e8ab60',c:'#fbd890',w:'#fff6ce'};
const writes=new Map<string,Promise<number>>();
function storeBest(key:string,score:number):Promise<number>{
  const save=async()=>{
    const raw=await AsyncStorage.getItem(key);
    const previous=readBestStarScore(raw);
    if(score<=previous)return previous;
    if(!await AsyncStorage.compareAndSetItem(key,raw,String(score))) {
      throw Error('The best score changed before saving.');
    }
    return score;
  };
  const write=(writes.get(key)??Promise.resolve()).catch(()=>{}).then(()=>
    Platform.OS==='web'&&typeof navigator!=='undefined'&&navigator.locks
      ? navigator.locks.request('lifequest:'+key,save) : save());
  writes.set(key,write);
  return write.finally(()=>{if(writes.get(key)===write)writes.delete(key);});
}

function FallingStar({slot,slotStartedAt,size,reduceMotion,onCatch}:{
  slot:number;slotStartedAt:number;size:Size;reduceMotion:boolean;onCatch:(slot:number)=>void;
}){
  const [motion]=useState(()=>new Animated.Value(0));
  const [lane,fromY,toX,toY]=paths[slot%paths.length];
  const x=size.width*(atticGlass.left+atticGlass.width*lane);
  const y=size.height*(atticGlass.top+atticGlass.height*fromY);
  const dx=size.width*toX-x,dy=size.height*toY-y;
  useEffect(()=>{
    if(reduceMotion){motion.setValue(1);return;}
    const delay=240,duration=1_040;
    const age=Math.max(0,performance.now()-slotStartedAt);
    const fraction=Math.min(1,Math.max(0,(age-delay)/duration));
    const ease=Easing.inOut(Easing.quad);
    const from=ease(fraction);
    motion.setValue(from);
    if(from>=1)return;
    const animation=Animated.timing(motion,{toValue:1,delay:Math.max(0,delay-age),
      duration:duration*(1-fraction),easing:t=>(ease(fraction+(1-fraction)*t)-from)/(1-from),
      useNativeDriver:true,isInteraction:false});
    animation.start();
    return ()=>animation.stop();
  },[motion,reduceMotion,slotStartedAt]);
  return <Animated.View style={[styles.starFloat,{left:x-29,top:y-29,transform:[
    {translateX:motion.interpolate({inputRange:[0,1],outputRange:[0,dx]})},
    {translateY:motion.interpolate({inputRange:[0,1],outputRange:[0,dy]})},
  ]}]}>
    <Pressable testID={`room-falling-star-${slot}`} accessibilityRole="button"
      accessibilityLabel="Catch glowing star" onPress={()=>onCatch(slot)} style={styles.hit}>
      {!reduceMotion&&<View pointerEvents="none" style={styles.trail}/>}
      <View pointerEvents="none" style={styles.starPlate}/><View pointerEvents="none" style={styles.sprite}>{sprite.map((row,i)=>
        <View style={styles.pixels} key={i}>{[...row].map((p,j)=><View key={j}
          style={[styles.pixel,p!=='.'&&{backgroundColor:gold[p as keyof typeof gold]}]}/>)}</View>)}</View>
    </Pressable>
  </Animated.View>;
}

function StarAction({label,onPress,disabled=false}:{label:string;onPress:()=>void;disabled?:boolean}){
  return <Pressable accessibilityRole="button" disabled={disabled}
    onPress={onPress} style={({pressed})=>[styles.button,disabled&&styles.disabled,pressed&&styles.pressed]}>
    <Text style={styles.buttonText}>{label}</Text>
  </Pressable>;
}

export default function FallingStarsPanel({ownerKey,reduceMotion,onClose}:{
  ownerKey:string;reduceMotion:boolean;onClose:()=>void;
}){
  const [phase,setPhase]=useState<Phase>('ready');
  const [seconds,setSeconds]=useState(STAR_ROUND_MS/1000);
  const [score,setScore]=useState(0);
  const [slot,setSlot]=useState<number|null>(null);
  const [startedAt,setStartedAt]=useState(0);
  const [best,setBest]=useState<number|null>(null);
  const [readAttempt,setReadAttempt]=useState(0);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState('');
  const [size,setSize]=useState<Size>({width:0,height:0});
  const live=useRef<StarRound|null>(null);
  const mounted=useRef(false);
  const savingBest=useRef(false);
  const key='@lifequest/falling-stars/v1/'+ownerKey;
  const panel=usePanelKeyboard('falling-stars',dismiss,phase);
  useRoomAndroidBack(dismiss);

  useEffect(()=>{
    let active=true;
    mounted.current=true;
    (writes.get(key)??Promise.resolve()).catch(()=>{}).then(()=>AsyncStorage.getItem(key)).then(raw=>{
      if(!active)return;
      setBest(readBestStarScore(raw));
    }).catch(()=>{if(active)setError('Could not load your best score.');});
    return ()=>{active=false;mounted.current=false;live.current=null;};
  },[key,readAttempt]);

  const saveRound=useCallback((score:number)=>{
    if(savingBest.current)return;
    savingBest.current=true;
    setSaving(true);
    setError('');
    void storeBest(key,score).then(next=>{
      if(mounted.current)setBest(next);
    }).catch(()=>{
      if(mounted.current)setError('Could not save your best score.');
    }).finally(()=>{
      savingBest.current=false;
      if(mounted.current)setSaving(false);
    });
  },[key]);

  const finish=useCallback(()=>{
    const round=live.current;
    if(!round)return;
    live.current=null;
    setSlot(null);setPhase('finished');
    saveRound(round.score);
  },[saveRound]);
  useEffect(()=>observeRoomForeground(foreground=>{
    const round=live.current;
    if(foreground||!round||round.pausedAt!==undefined)return;
    const paused=pauseStarRound(round,performance.now());
    live.current=paused;
    setSeconds(Math.ceil(starRoundAt(paused,performance.now()).remaining/1000));
    setSlot(null);setPhase('paused');
  }),[]);
  useEffect(()=>{
    if(phase!=='playing')return;
    const id=setInterval(()=>{
      const round=live.current;
      if(!round||round.pausedAt!==undefined||!readRoomForeground())return;
      const field=starRoundAt(round,performance.now());
      setSeconds(Math.ceil(field.remaining/1000));
      if(field.remaining===0)finish();else setSlot(field.slot);
    },90);
    return ()=>clearInterval(id);
  },[phase,finish]);
  function start(){
    if(best===null||savingBest.current||error||live.current||!readRoomForeground())return;
    const round=startStarRound(performance.now());
    live.current=round;
    setStartedAt(round.startedAt);
    setError('');setSeconds(STAR_ROUND_MS/1000);setScore(0);setSlot(0);setPhase('playing');
  }
  function resume(){
    const round=live.current;
    if(!round||round.pausedAt===undefined||!readRoomForeground())return;
    const now=performance.now();
    const resumed=resumeStarRound(round,now);
    const field=starRoundAt(resumed,now);
    live.current=resumed;
    if(field.remaining===0){finish();return;}
    setStartedAt(resumed.startedAt);
    setSlot(field.slot);setPhase('playing');
  }
  function dismiss(){
    if(live.current)finish();
    else onClose();
  }
  const catchStar=useCallback((id:number)=>{
    const current=live.current;
    if(!current||!readRoomForeground())return;
    const next=catchRoomStar(current,id,performance.now());
    if(next===current)return;
    live.current=next;setScore(next.score);setSlot(null);
  },[]);
  useEffect(()=>{
    if(Platform.OS!=='web'||phase!=='playing'||slot===null||size.width<=0)return;
    const node=panel.current as unknown as HTMLElement|null;
    if(!node)return;
    const onKey=(event:KeyboardEvent)=>{
      if(event.key.toLowerCase()!=='c'||event.repeat||event.altKey||event.ctrlKey||event.metaKey)return;
      event.preventDefault();
      catchStar(slot);
    };
    node.addEventListener('keydown',onKey);
    return ()=>node.removeEventListener('keydown',onKey);
  },[catchStar,panel,phase,size.width,slot]);
  return <View ref={panel} style={styles.root} pointerEvents="box-none"
    accessibilityLabel="Catch falling stars inside X’s room" accessibilityViewIsModal onAccessibilityEscape={dismiss}
    role={Platform.OS==='web'?'dialog':undefined} aria-modal={Platform.OS==='web'?true:undefined}
    tabIndex={Platform.OS==='web'?-1:undefined}
    onLayout={e=>{const {width,height}=e.nativeEvent.layout;setSize({width,height});}}>
    <RoomInteractionBackdrop/>
    {phase==='playing'&&slot!==null&&size.width>0&&<FallingStar key={slot} slot={slot} size={size}
      slotStartedAt={startedAt+slot*STAR_SLOT_MS} reduceMotion={reduceMotion} onCatch={catchStar}/>}
    {phase!=='playing'&&<View style={styles.header}>
      <Text accessibilityRole="header" style={styles.title}>Falling stars</Text>
      {<StarAction label="‹ Back" onPress={dismiss}/>}
    </View>}
    <View style={styles.dock} pointerEvents="box-none">
      <View style={styles.scoreRow}>
        <Text style={styles.score}>Caught {score}</Text>
        <Text style={styles.score}>{seconds}s</Text>
        <Text style={styles.score}>{best===null?'Best —':'Best '+best}</Text>
        {(phase==='playing'||phase==='paused')&&<StarAction label="Stop round" onPress={finish}/>}
      </View>
      {Platform.OS==='web'&&phase==='playing'&&<Text style={styles.line}>Press C to catch a glowing star.</Text>}
      {!!error&&<Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
      {phase==='ready'&&<>
        <Text style={styles.line}>X: “Watch the window. Catch one before it fades.”</Text>
        <StarAction label={best!==null?'Start catching':error?'Best score unavailable':'Loading best score…'} onPress={start} disabled={best===null}/>
        {!!error&&<StarAction label="Retry loading score" onPress={()=>{
          setError('');
          setReadAttempt(attempt=>attempt+1);
        }}/>}
      </>}
      {phase==='paused'&&<>
        <Text accessibilityLiveRegion="polite" style={styles.line}>Round paused</Text>
        {<StarAction label="Resume round" onPress={resume}/>}
      </>}
      {phase==='finished'&&<>
        <Text accessibilityLiveRegion="polite" style={styles.line}>{score>0?'X: “You caught some. I thought they’d all get away.”':'X: “That one got past both of us.”'}</Text>
        {saving&&<Text accessibilityLiveRegion="polite" style={styles.line}>Saving score…</Text>}
        {error?<StarAction label="Retry saving score" onPress={()=>saveRound(score)}/>
          : <StarAction label="Play again" onPress={start} disabled={saving}/>}
      </>}
    </View>
  </View>;
}
const styles=StyleSheet.create({
  root:{...StyleSheet.absoluteFill,zIndex:65},
  header:{position:'absolute',top:50,left:10,right:10,minHeight:50,flexDirection:'row',
    alignItems:'center',justifyContent:'space-between',gap:8},
  title:{fontSize:15,fontWeight:'800',color:worldPalette.cream,backgroundColor:'#30241deb',
    borderRadius:7,paddingHorizontal:9,paddingVertical:6},
  starFloat:{position:'absolute',width:58,height:58,zIndex:5},
  hit:{width:58,height:58,alignItems:'center',justifyContent:'center'},
  trail:{position:'absolute',height:14,width:2,left:18,top:7,backgroundColor:'#eebf74a0',
    transform:[{rotate:'-28deg'}]},
  starPlate:{position:'absolute',width:39,height:39,borderRadius:20,backgroundColor:'#302032dd',
    borderColor:'#c28446',borderWidth:1},
  sprite:{shadowColor:'#ffd88b',shadowRadius:7,shadowOpacity:.85,shadowOffset:{width:0,height:0}},
  pixels:{flexDirection:'row'},pixel:{width:3,height:3},
  dock:{position:'absolute',bottom:18,left:10,right:10,gap:7,alignItems:'center'},
  scoreRow:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:10,backgroundColor:'#382820f0',
    paddingVertical:7,paddingHorizontal:11,borderRadius:7},
  score:{color:'#f7dca2',fontSize:13,fontWeight:'800'},
  line:{color:'#f1ddbf',fontSize:13,lineHeight:18,backgroundColor:'#382820f0',padding:8,borderRadius:7},
  button:{ ...buttonArt.tile, minWidth:44,minHeight:44,paddingHorizontal:11,
    justifyContent:'center',alignItems:'center'
  },
  buttonText:{ ...buttonArt.label, fontSize:12 },
  disabled:{opacity:.5},pressed:{opacity:.7},error:{color:'#ffb7ac',fontSize:12,backgroundColor:'#382820f0',padding:5},
});
