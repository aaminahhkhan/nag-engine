import {useEffect,useRef,useState,type ComponentRef} from 'react';
import {AppState,Keyboard,Platform,Pressable,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native';
import {appendListeningTurn,detectChatSupport,LISTENING_MAX_TEXT,LISTENING_MAX_TURNS,type ListeningStyle,type ListeningTurn} from '@foundation/core';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import BlueHourHeader from './BlueHourHeader';
import XPortrait from './XPortrait';

/** A separate ephemeral conversation surface, not a normal chat message or
 * memory draft. No storage, remote model, analytics or planner callbacks. */
export default function XListeningScreen({onClose,initialDraft=''}:{onClose:()=>void;initialDraft?:string}){
 const buttons=usePaletteStyles(art),styles=usePaletteStyles(base);
 // An urgent inline message was already deliberately submitted in Chat.
 // Show the safety response immediately in the private surface rather than
 // requiring a second Send. Ordinary inline text remains an unsent draft.
 const urgentInline=detectChatSupport(initialDraft)==='urgent';
 const [mode,setMode]=useState<ListeningStyle>('quiet'),[draft,setDraft]=useState(urgentInline?'':initialDraft),[turns,setTurns]=useState<ListeningTurn[]>(()=>urgentInline?appendListeningTurn([],initialDraft,'quiet')??[]:[]);
 const [sent,setSent]=useState(urgentInline?1:0);
 const textRef=useRef(urgentInline?'':initialDraft),feed=useRef<ComponentRef<typeof ScrollView>>(null),closed=useRef(false),closeRef=useRef(onClose);closeRef.current=onClose;
 const close=()=>{if(closed.current)return;closed.current=true;textRef.current='';setDraft('');setTurns([]);Keyboard.dismiss();closeRef.current();};
 useEffect(()=>{
  // AppState covers native. visibilitychange covers a hidden web tab; a
  // private conversation is deliberately not restored after backgrounding.
  const sub=AppState.addEventListener('change',state=>{if(state!=='active')close();});
  const hidden=()=>{if(typeof document!=='undefined'&&document.visibilityState==='hidden')close();};
  if(Platform.OS==='web'&&typeof document!=='undefined')document.addEventListener('visibilitychange',hidden);
  return()=>{sub.remove();if(Platform.OS==='web'&&typeof document!=='undefined')document.removeEventListener('visibilitychange',hidden);textRef.current='';};
 },[]);
 useEffect(()=>{if(turns.length){const frame=requestAnimationFrame(()=>feed.current?.scrollToEnd({animated:false}));return()=>cancelAnimationFrame(frame);}},[turns]);
 const send=()=>{
  if(closed.current)return;const text=textRef.current.trim();if(!text||text.length>LISTENING_MAX_TEXT)return;
  textRef.current='';setDraft('');setTurns(previous=>appendListeningTurn(previous,text,mode)??previous);setSent(n=>n+1);
 };
 return <View testID="x-private-listening" style={styles.root}>
  <BlueHourHeader title="Just listen" back={{label:'End private listening',visibleLabel:'End & clear',onPress:close}}/>
  <View style={styles.intro}>
   <View style={styles.head}><XPortrait size={38} testID="listening-x-portrait"/><View style={styles.headCopy}><Text style={styles.kicker}>PRIVATE PAUSE · NO AI</Text><Text style={styles.heading}>No need to solve anything.</Text></View></View>
   <Text style={styles.copy}>{sent===0?"X gives short, rule-based replies here. Nothing is sent to a model, saved to history or memory, or changes your plan. Leaving or backgrounding clears this pause.":"Local only · Not saved. Leaving or backgrounding clears this pause."}</Text>
   <View accessibilityRole="radiogroup" style={styles.modeRow}>
    {(['quiet','react'] as const).map(value=><Pressable key={value} accessibilityRole="radio" accessibilityLabel={value==='quiet'?'Quiet replies':'A little reaction'} aria-checked={mode===value} accessibilityState={{checked:mode===value}} onPress={()=>setMode(value)}
      style={({pressed})=>[styles.mode,mode===value&&styles.selected,pressed&&buttons.pressed]}><Text style={[styles.modeLabel,mode===value&&styles.selectedInk]}>{value==='quiet'?'Quiet replies':'A little reaction'}</Text></Pressable>)}
   </View>
  </View>
  <ScrollView ref={feed} testID="listening-feed" style={styles.feed} contentContainerStyle={styles.feedContent} keyboardShouldPersistTaps="handled">
   {turns.length===0&&<View style={styles.xBubble}><Text style={styles.speaker}>X</Text><Text style={styles.xText}>Go ahead. You don’t have to make it into a task.</Text></View>}
   {sent>LISTENING_MAX_TURNS&&<Text style={styles.notice}>Only the last {LISTENING_MAX_TURNS} exchanges stay in this pause.</Text>}
   {turns.map((turn,index)=><View key={String(sent-turns.length+index)} style={styles.exchange}>
     <View style={styles.youBubble}><Text style={styles.speaker}>You</Text><Text selectable style={styles.youText}>{turn.message}</Text></View>
     <View style={[styles.xBubble,turn.kind==='support'&&styles.support]}><Text style={styles.speaker}>X</Text><Text selectable accessibilityLiveRegion="polite" style={styles.xText}>{turn.reply}</Text></View>
   </View>)}
  </ScrollView>
  <View style={styles.composer}>
   <TextInput accessibilityLabel="Private listening message" placeholder="Tell X what happened…" placeholderTextColor={blue.secondary} style={styles.input} value={draft} maxLength={LISTENING_MAX_TEXT} multiline onChangeText={v=>{textRef.current=v;setDraft(v);}}/>
   <Pressable accessibilityRole="button" accessibilityLabel="Send private listening message" disabled={!draft.trim()} accessibilityState={{disabled:!draft.trim()}} style={({pressed})=>[buttons.primary,styles.send,!draft.trim()&&styles.disabled,pressed&&buttons.pressed]} onPress={send}><Text style={buttons.label}>Send</Text></Pressable>
  </View>
 </View>;
}
const base=StyleSheet.create({
 root:{flex:1,backgroundColor:blue.night},intro:{marginHorizontal:12,marginTop:9,gap:7,padding:10,borderRadius:10,backgroundColor:semantic.care.surface,borderWidth:1,borderColor:semantic.care.border},
 head:{flexDirection:'row',alignItems:'center',gap:8},headCopy:{flex:1,minWidth:0,gap:2},kicker:{fontSize:10,letterSpacing:.6,fontWeight:'800',color:semantic.care.ink},heading:{fontSize:16,lineHeight:21,fontWeight:'800',color:semantic.care.ink},copy:{fontSize:12,lineHeight:17,color:semantic.care.ink},
 modeRow:{flexDirection:'row',gap:6},mode:{flex:1,minWidth:0,minHeight:44,borderRadius:6,borderWidth:1,borderColor:semantic.care.border,backgroundColor:blue.paper,alignItems:'center',justifyContent:'center',paddingHorizontal:4},selected:{backgroundColor:'#c5e1d4',borderWidth:2,borderColor:semantic.care.ink},modeLabel:{color:blue.ink,fontWeight:'700',fontSize:12,textAlign:'center'},selectedInk:{color:semantic.care.ink,fontWeight:'800'},
 feed:{flex:1},feedContent:{padding:12,gap:9},exchange:{gap:6},notice:{color:blue.cream,fontSize:12,lineHeight:17,textAlign:'center'},youBubble:{alignSelf:'flex-end',maxWidth:'90%',padding:10,borderRadius:12,borderWidth:1,borderColor:blue.paperBorder,backgroundColor:blue.paper,gap:3},xBubble:{alignSelf:'flex-start',maxWidth:'90%',padding:10,borderRadius:12,borderWidth:1,borderColor:semantic.care.border,backgroundColor:semantic.care.surface,gap:3},support:{borderColor:semantic.pending.ink,backgroundColor:semantic.pending.surface},speaker:{fontSize:11,fontWeight:'800',color:blue.ink},youText:{fontSize:14,lineHeight:20,color:blue.ink},xText:{fontSize:14,lineHeight:20,color:blue.ink},
 composer:{padding:10,flexDirection:'row',alignItems:'flex-end',gap:8,borderTopWidth:1,borderTopColor:blue.tileBorder,backgroundColor:blue.tile},input:{flex:1,minWidth:0,minHeight:46,maxHeight:100,paddingHorizontal:9,paddingVertical:8,backgroundColor:blue.paper,borderRadius:7,borderWidth:1,borderColor:blue.paperBorder,fontSize:14,lineHeight:20,color:blue.ink},send:{minWidth:60,minHeight:46,alignItems:'center',justifyContent:'center',paddingHorizontal:9},disabled:{opacity:.55},
});
