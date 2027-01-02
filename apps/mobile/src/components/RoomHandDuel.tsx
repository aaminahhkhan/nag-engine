import { blueHourButtons as buttonArt } from '../theme/blueHourButtons';
import {useCallback,useEffect,useRef,useState} from 'react';
import {Animated,Image,Platform,Pressable,StyleSheet,Text,View,type ViewStyle} from 'react-native';
import type {Hand,RpsRound,RpsScore} from '@foundation/core';
import {usePanelKeyboard} from '../lib/usePanelKeyboard';
import {worldPalette} from '../theme/worldPalette';
import {observeRoomForeground,readRoomForeground} from './roomForeground';

const hands=['rock','paper','scissors'] as const;
const art={
  rock:require('../../assets/room-props/hand-rock.png'),
  paper:require('../../assets/room-props/hand-paper.png'),
  scissors:require('../../assets/room-props/hand-scissors.png'),
};
type Pose='chair'|'rug'|'cupboard';
type Presentation={hand:Hand|null;count?:number};
export type DuelPresentation=Presentation|null;
const wrist={
  chair:{x:.38,y:.57,aspect:73/116},
  rug:{x:.85,y:.65,aspect:80/112},
  cupboard:{x:.85,y:.65,aspect:80/112},
} satisfies Record<Pose,{x:number;y:number;aspect:number}>;

/** Child of the actual actor, not an independent room coordinate. Match the
 * visible contained sprite so the wrist remains aligned at any screen size. */
export function RoomDuelGesture({pose,presentation}:{pose:Pose;presentation:Presentation}) {
  const [size,setSize]=useState({width:0,height:0});
  const anchor=wrist[pose];
  const width=Math.min(size.width,size.height*anchor.aspect);
  const height=width/anchor.aspect;
  const artWidth=Math.max(12,Math.min(20,width*.30));
  const hand=presentation.hand;
  const bob=presentation.count===2?-4:0;
  return <View pointerEvents="none" style={styles.full}
    onLayout={e=>{const {width,height}=e.nativeEvent.layout;setSize(last=>last.width===width&&last.height===height?last:{width,height});}}>
    {!!hand&&width>0&&<Image testID="x-duel-hand" accessibilityRole="image"
      accessibilityLabel={presentation.count?'X is counting down':`X shows ${hand}`} source={art[hand]} style={{
        position:'absolute',width:artWidth,height:artWidth*128/136,
        left:(size.width-width)/2+width*anchor.x-artWidth*.28,top:(size.height-height)/2+height*anchor.y-artWidth*.5+bob,
        transform:pose==='chair'?[{scaleX:-1}]:[],
      }}/>}
  </View>;
}

function PlayerDuelHand({hand,reduceMotion}:{hand:Hand;reduceMotion:boolean}) {
  const reveal=useRef(new Animated.Value(reduceMotion?1:0)).current;
  useEffect(()=>{
    if(reduceMotion){reveal.setValue(1);return;}
    const motion=Animated.timing(reveal,{toValue:1,duration:180,useNativeDriver:true});
    motion.start();
    return ()=>motion.stop();
  },[reduceMotion,reveal]);
  return <Animated.View pointerEvents="none" style={[styles.playerHand,{
    opacity:reveal,transform:[{translateY:reveal.interpolate({inputRange:[0,1],outputRange:[8,0]})}],
  }]}>
    <Image testID="player-duel-hand" accessibilityRole="image" accessibilityLabel={`You show ${hand}`}
      source={art[hand]} style={styles.revealedIcon}/>
  </Animated.View>;
}

export default function RoomHandDuel({score,available,reduceMotion,error,saveRetry,present,onPlay,onBack,onClose,onFindX}:{
  score:RpsScore;available:boolean;reduceMotion:boolean;error:string;saveRetry:React.ReactNode;
  present:(value:DuelPresentation)=>void;onPlay:(hand:Hand)=>RpsRound;onBack:()=>void;onClose:()=>void;onFindX?:()=>void;
}) {
  const [count,setCount]=useState<number|null>(null);
  const [round,setRound]=useState<RpsRound|null>(null);
  const busy=useRef(false);
  const timers=useRef<ReturnType<typeof setTimeout>[]>([]);
  const play=useRef(onPlay);play.current=onPlay;
  const eligible=useRef(false);
  eligible.current=available&&!error;
  const clearCountdown=useCallback(()=>{
    timers.current.forEach(clearTimeout);
    timers.current=[];
    busy.current=false;
  },[]);
  const cancelPending=useCallback(()=>{
    if(!busy.current)return;
    clearCountdown();
    setCount(null);
    present({hand:null});
  },[clearCountdown,present]);
  const returnToObjects = () => {cancelPending();onBack();};
  const focusPanel = usePanelKeyboard('hand-duel', returnToObjects, round ? 'result' : count === null ? 'choose' : 'counting');
  useEffect(()=>{
    present({hand:null});
    const stopObserving=observeRoomForeground(foreground=>{if(!foreground)cancelPending();});
    return ()=>{stopObserving();clearCountdown();present(null);};
  },[cancelPending,clearCountdown,present]);
  useEffect(()=>{
    if(available)return;
    cancelPending();
    setRound(null);
    present({hand:null});
  },[available,cancelPending,present]);

  function pick(choice:Hand){
    if(busy.current||round||!eligible.current||!readRoomForeground())return;
    busy.current=true;
    const reveal=()=>{
      if(!busy.current)return;
      if(!eligible.current||!readRoomForeground()){cancelPending();return;}
      clearCountdown();
      const result=play.current(choice);
      present({hand:result.x});setCount(null);setRound(result);
    };
    if(reduceMotion){reveal();return;}
    const step=(n:number)=>{setCount(n);present({hand:'rock',count:n});};
    step(1);
    timers.current=[setTimeout(()=>step(2),250),setTimeout(()=>step(3),500),setTimeout(reveal,760)];
  }
  function next(){
    setRound(null);present({hand:null});
  }
  function button(label:string,action:()=>void,contents?:React.ReactNode,disabled=false,extra?:ViewStyle){
    return <Pressable accessibilityRole="button" key={label} accessibilityLabel={label} onPress={action}
      disabled={disabled} style={[styles.button,extra,disabled&&styles.disabled]}>{contents??<Text style={styles.buttonText}>{label}</Text>}</Pressable>;
  }
  return <View ref={focusPanel} tabIndex={Platform.OS==='web'?-1:undefined} style={styles.layer} accessibilityViewIsModal onAccessibilityEscape={returnToObjects}
    role={Platform.OS==='web'?'dialog':undefined} aria-modal={Platform.OS==='web'?true:undefined} accessibilityLabel="Rock, paper, scissors">
    <View style={styles.top}><Text accessibilityRole="header" style={styles.title}>Rock, paper, scissors</Text>
      <View style={styles.nav}>
        {button('‹ Back to room objects',returnToObjects,<Text style={styles.buttonText}>‹ Back</Text>)}
        {button('Close hand duel',()=>{cancelPending();onClose();},<Text style={styles.buttonText}>✕</Text>)}
      </View></View>
    <View style={styles.bottom}>
      {!!error&&<Text accessibilityLiveRegion="polite" style={styles.score}>{error}</Text>}
      {saveRetry}
      {!available&&!error&&<Text accessibilityLiveRegion="polite" style={styles.score}>
        {onFindX?'X went back to the chair side.':'Wait for X to join you here.'}</Text>}
      {!available&&!error&&onFindX&&button('Find X on the chair side',()=>{cancelPending();onFindX();})}
      {count!==null&&<Text style={styles.speech}>{count}…</Text>}
      {round&&<View style={styles.result}>
        <PlayerDuelHand hand={round.player} reduceMotion={reduceMotion}/>
        <Text style={styles.resultCopy} accessibilityLiveRegion="polite" accessibilityLabel={`You chose ${round.player}. X chose ${round.x}. ${round.result==='win'?'You win.':round.result==='lose'?'X wins.':'A draw.'} ${round.xLine}`}>
          {round.result==='win'?'You won.':round.result==='lose'?'X won.':'A draw.'} “{round.xLine}”
        </Text>
      </View>}
      <Text style={styles.score}>You {score.wins} · X {score.losses} · Draws {score.draws}</Text>
      {round?button('Play another round',next):<View style={styles.row}>{hands.map(hand=>button(`Choose ${hand}`,()=>pick(hand),<>
        <Image source={art[hand]} accessible={false} style={styles.icon}/><Text style={styles.buttonText}>{hand}</Text>
      </>,!available||count!==null||!!error,styles.choice))}</View>}
    </View>
  </View>;
}
const styles=StyleSheet.create({
  full:{position:'absolute',left:0,right:0,top:0,bottom:0},
  layer:{position:'absolute',left:0,right:0,top:0,bottom:0,zIndex:52},
  top:{position:'absolute',left:10,right:10,top:12,flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:8},
  nav:{flexDirection:'row',gap:6},
  title:{color:worldPalette.cream,fontWeight:'800',fontSize:15,backgroundColor:'#382820eb',borderRadius:7,padding:8,flexShrink:1},
  bottom:{position:'absolute',left:12,right:12,bottom:12,alignItems:'center',gap:6},
  button:{ ...buttonArt.tile, minWidth:44,minHeight:44,paddingHorizontal:10,justifyContent:'center',alignItems:'center' },
  choice:{flexDirection:'row',gap:4,flex:1,minWidth:64,paddingHorizontal:4},
  buttonText:{ ...buttonArt.label, fontSize:13 },
  icon:{width:19,height:18},
  row:{flexDirection:'row',gap:6,width:'100%',maxWidth:345},
  score:{color:worldPalette.cream,backgroundColor:'#382820ee',paddingHorizontal:8,paddingVertical:4,borderRadius:6,fontWeight:'700',fontSize:12},
  speech:{alignSelf:'center',color:'#422e22',backgroundColor:'#f2dfbd',paddingHorizontal:14,paddingVertical:5,borderRadius:7,fontWeight:'800'},
  result:{backgroundColor:'#f2dfbd',padding:8,borderRadius:7,maxWidth:300,flexDirection:'row',alignItems:'center',gap:8},
  playerHand:{width:40,height:40,borderRadius:20,backgroundColor:'#dfc5a1',alignItems:'center',justifyContent:'center'},
  revealedIcon:{width:34,height:32},
  resultCopy:{color:'#422e22',flexShrink:1,fontWeight:'600',fontSize:14,lineHeight:19},
  disabled:{opacity:.55},
});
