import type {ReactNode} from 'react';
import { blueHourButtons as buttonArt } from '../theme/blueHourButtons';
import {useLayoutEffect,useRef,useState} from 'react';
import {Animated,Platform,Pressable,StyleSheet,Text,View} from 'react-native';
import {huntProgress,PUZZLE_BOX_HINTS,ROOM_HUNT_CLUES,type HuntSpot,type HuntState} from '@foundation/core';
import {worldPalette} from '../theme/worldPalette';
import {usePanelKeyboard} from '../lib/usePanelKeyboard';

type Side='chair'|'cupboard';
type Item={spot:HuntSpot;label:string;x:number;y:number;swatch:readonly [string,string];pixels:string[]};
const spots:Record<Side,Item[]>={
  chair:[
    {spot:'desk',label:'Search the desk',x:30,y:56,swatch:['#231a1a','#c5a580'],
      pixels:['..++++...','.+xxxx+..','.+xxx++..','..+x+....','...+.....']},
    {spot:'window',label:'Search the rainy window',x:28,y:34,swatch:['#8fa9b4','#c7d5bb'],
      pixels:['..++++...','..xx++...','..x+x+...','..++x+...','..++++...']},
    {spot:'bookshelf',label:'Search the bookshelf',x:48,y:32,swatch:['#b08059','#e0c394'],
      pixels:['..++++...','..+x++...','..+xx+...','..+x++...','..++++...']},
  ],
  cupboard:[
    {spot:'wardrobe',label:'Search the wardrobe',x:43,y:45,swatch:['#85583f','#dec49a'],
      pixels:['..+++....','.+x+x+...','.+xxx+...','.+x+x+...','..+++....']},
    {spot:'bed',label:'Search the stool and blanket',x:79,y:53,swatch:['#ad875b','#f5e3aa'],
      pixels:['...++....','..++.....','.+++.....','..++++...','...++....']},
  ],
};
const lantern=['....+....','....+....','..+++++..','....+....','....+....'];
const puzzleClueBySpot: Partial<Record<HuntSpot,{source:string;hint:string}>>={
  window:{source:'Etching on the window',hint:PUZZLE_BOX_HINTS[0]},
  desk:{source:'Open notebook on the desk',hint:PUZZLE_BOX_HINTS[1]},
  bookshelf:{source:'Paper tucked between the books',hint:PUZZLE_BOX_HINTS[2]},
};
export function roomHuntSpotFound(hunt:HuntState,spot:HuntSpot){
  return ROOM_HUNT_CLUES.some(clue=>clue.spot===spot&&hunt.found.includes(clue.id));
}
function HuntMarker({item,found,reduceMotion,onSearch}:{
  item:Item;found:boolean;reduceMotion:boolean;onSearch:(spot:HuntSpot)=>void;
}){
  const {spot,label,x,y,swatch,pixels}=item;
  const reveal=useRef(new Animated.Value(1)).current;
  const wasFound=useRef(found);
  useLayoutEffect(()=>{
    const discovered=found&&!wasFound.current;
    wasFound.current=found;
    if(!discovered||reduceMotion){
      reveal.setValue(1);
      return;
    }
    reveal.setValue(0);
    const motion=Animated.timing(reveal,{toValue:1,duration:280,useNativeDriver:true,isInteraction:false});
    motion.start();
    return ()=>motion.stop();
  },[found,reduceMotion,reveal]);
  return <Pressable accessibilityRole="button" accessibilityLabel={label}
    accessibilityState={{selected:found}} testID={`hunt-${spot}-${found?'found':'hidden'}`}
    style={[s.hotspot,{left:`${x}%`,top:`${y}%`}]} onPress={()=>onSearch(spot)}>
    <Animated.View pointerEvents="none" testID={found?`hunt-clue-art-${spot}`:undefined}
      style={[s.art,!found&&s.glow,found&&{opacity:reveal.interpolate({inputRange:[0,1],outputRange:[.45,1]}),
        transform:[{translateY:reveal.interpolate({inputRange:[0,1],outputRange:[3,0]})}]}]}>
      {(found?pixels:lantern).map((row,i)=><View key={i} style={s.row}>
        {[...row].map((p,j)=><View key={j} style={[s.pixel,p!=='.'&&
          {backgroundColor:found?swatch[p==='x'?0:1]:'#f6d698'}]}/>)}
      </View>)}
    </Animated.View>
    {!found&&<Text style={s.searchCue} accessible={false}>LOOK</Text>}
    {found&&<Text style={s.foundCue} accessible={false}>✓</Text>}
  </Pressable>;
}

export default function RoomHunt({side,hunt,line,error,saveRetry,reduceMotion,onSearch,onCross,onBack,onClose}:{
  side:Side;hunt:HuntState;line:string;error:string;saveRetry:ReactNode;reduceMotion:boolean;onSearch:(spot:HuntSpot)=>void;
  onCross:()=>void;onBack:()=>void;onClose:()=>void;
}){
  const panel=usePanelKeyboard('room-hunt',onBack,side);
  const [inspected,setInspected]=useState<HuntSpot|null>(null);
  const puzzleClue=side==='chair'&&inspected?puzzleClueBySpot[inspected]:undefined;
  function search(spot:HuntSpot){
    setInspected(spot);
    onSearch(spot);
  }
  const progress=huntProgress(hunt);
  const sideComplete=spots[side].every(item=>roomHuntSpotFound(hunt,item.spot));
  const status=progress.complete
    ? 'Every secret found. Room Explorer is in Keepsakes.'
    : line || (sideComplete ? 'This side is clear. Keep searching on the other side.'
      : 'Tap a LOOK marker on the furniture to inspect it.');
  return <View ref={panel} pointerEvents="box-none" style={s.layer}
    accessibilityLabel="Search for secrets in X’s room" accessibilityViewIsModal
    onAccessibilityEscape={onBack} role={Platform.OS==='web'?'dialog':undefined}
    aria-modal={Platform.OS==='web'?true:undefined} tabIndex={Platform.OS==='web'?-1:undefined}>
    <View pointerEvents="box-none" style={s.top}>
      <Text accessibilityRole="header" style={s.title}>ROOM SEARCH</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="✕" onPress={onClose} style={s.button}>
        <Text style={s.buttonText}>✕</Text>
      </Pressable>
    </View>
    {spots[side].map(item=><HuntMarker key={item.spot} item={item}
      found={roomHuntSpotFound(hunt,item.spot)} reduceMotion={reduceMotion} onSearch={search}/>)}
    <View pointerEvents="box-none" style={s.bottom}>
      <Text style={s.progress}>{progress.found} / {progress.total} secrets</Text>
      <Text accessibilityLiveRegion="polite" style={s.line}>{error || status}</Text>
      {puzzleClue&&<View style={s.puzzleClue} testID="room-found-puzzle-clue" accessibilityLiveRegion="polite">
        <Text style={s.clueSource}>Puzzle clue · {puzzleClue.source}</Text>
        <Text style={s.clueHint}>{puzzleClue.hint}</Text>
      </View>}
      {saveRetry}
      <Pressable accessibilityRole="button" onPress={()=>{setInspected(null);onCross();}}
        style={[s.button,sideComplete&&!progress.complete&&buttonArt.primary]}>
        <Text style={s.buttonText}>{side==='chair'?'Search cupboard side ›':'‹ Search chair side'}</Text>
      </Pressable>
    </View>
  </View>;
}
const s=StyleSheet.create({
  layer:{...StyleSheet.absoluteFill,zIndex:50},
  top:{position:'absolute',top:63,left:10,right:10,flexDirection:'row',justifyContent:'space-between',alignItems:'center'},
  title:{color:'#f6ddb0',backgroundColor:'#33251ded',fontSize:14,fontWeight:'800',padding:8,borderRadius:7},
  hotspot:{position:'absolute',width:48,height:48,marginLeft:-24,marginTop:-24,alignItems:'center',justifyContent:'center'},
  art:{alignItems:'center',justifyContent:'center'},
  searchCue:{fontSize:8,letterSpacing:.6,color:'#ffe9b6',fontWeight:'900'},
  foundCue:{position:'absolute',right:1,top:1,fontSize:15,backgroundColor:'#202f2b',color:'#d6e9b0',borderRadius:9,paddingHorizontal:3},
  progress:{color:'#ffd88d',fontSize:12,fontWeight:'900'},
  glow:{shadowColor:'#ffe6b1',shadowOpacity:.8,shadowRadius:6,shadowOffset:{width:0,height:0}},
  row:{flexDirection:'row'},
  pixel:{width:2.5,height:2.5},
  bottom:{position:'absolute',bottom:13,left:12,right:12,alignItems:'center',gap:3,
    padding:8,borderRadius:9,borderWidth:1,borderColor:'#a38262',backgroundColor:'#272538f4'},
  line:{color:worldPalette.cream,fontSize:13,lineHeight:18,
    textAlign:'center',paddingVertical:7,paddingHorizontal:11,maxWidth:305},
  puzzleClue:{alignSelf:'stretch',paddingVertical:6,paddingHorizontal:10,
    backgroundColor:'#ead6aa',borderColor:'#b48e60',borderWidth:1,borderRadius:5},
  clueSource:{color:'#514033',fontSize:11,fontWeight:'800'},
  clueHint:{color:'#382b24',fontSize:13,lineHeight:18},
  button:{ ...buttonArt.tile, minHeight:44,minWidth:44,paddingHorizontal:11,
    alignItems:'center',justifyContent:'center'
  },
  buttonText:{ ...buttonArt.label, fontSize:13 },
});
