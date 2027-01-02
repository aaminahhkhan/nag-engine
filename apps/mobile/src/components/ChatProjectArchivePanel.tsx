import {useRef,useState,type ComponentRef} from 'react';
import {Platform,Pressable,StyleSheet,Text,View,type ViewProps} from 'react-native';
import {formatProjectDate,type ChatArchiveRequest,type ProjectCard} from '@foundation/core';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';

export default function ChatProjectArchivePanel({request,rows,checking,stale,onOpen,onClose}:{request:ChatArchiveRequest;rows:readonly ProjectCard[];checking:boolean;stale:boolean;onOpen:(card:ProjectCard)=>void;onClose:()=>void}){
 const styles=usePaletteStyles(base),buttons=usePaletteStyles(art),[limit,setLimit]=useState(5),[selected,setSelected]=useState<string|null>(null);
 const radioRefs=useRef<Record<string,ComponentRef<typeof Pressable>|null>>({});
 type KeyEvent=Parameters<NonNullable<ViewProps['onKeyDown']>>[0];
 const eligible=rows.slice(0,limit).filter(c=>!c.focusSession);
 const radioKey=(event:KeyEvent,id:string)=>{
  if(!('key'in event)||checking||stale)return;const key=event.key,index=eligible.findIndex(c=>c.id===id);
  if(index<0||!eligible.length)return;
  const next=key==='ArrowRight'||key==='ArrowDown'?(index+1)%eligible.length:key==='ArrowLeft'||key==='ArrowUp'?(index+eligible.length-1)%eligible.length:key==='Home'?0:key==='End'?eligible.length-1:key===' '||key==='Spacebar'||key==='Enter'?index:-1;
  if(next<0)return;event.preventDefault();event.stopPropagation();const picked=eligible[next].id;setSelected(picked);
  requestAnimationFrame(()=>{(radioRefs.current[picked] as unknown as {focus?:(options?:{preventScroll?:boolean})=>void}|null)?.focus?.({preventScroll:false});});
 };
 const radioTab=eligible.some(c=>c.id===selected)?selected:eligible[0]?.id;
 const browse=request.action==='browse',choice=rows.find(c=>c.id===selected&&!c.focusSession);
 const title=browse?'Archived '+(request.kind==='all'?'cards':request.kind+'s'):request.action==='archive'?'Choose a card to archive':'Choose a card to restore';
 const button=(label:string,onPress:()=>void,disabled=false,primary=false,visibleLabel=label)=><Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled}} disabled={disabled} onPress={onPress} style={({pressed})=>[styles.button,primary?buttons.primary:buttons.tile,disabled&&styles.disabled,pressed&&buttons.pressed]}><Text style={buttons.label}>{visibleLabel}</Text></Pressable>;
 const cardContents=(card:ProjectCard)=><><Text style={styles.name}>{card.title}</Text><Text style={styles.meta}>{card.kind==='exam'?'Exam':'Project'} · {card.archived?'Archived '+formatProjectDate(card.archived.day):card.completed?'Marked complete':'Open'}</Text><Text style={styles.copy}>{card.dueDate?'Saved date: '+formatProjectDate(card.dueDate):'No saved date'}</Text>{!!card.nextStep&&<Text style={styles.copy} numberOfLines={2}>Next step: {card.nextStep}</Text>}</>;
 return <View style={styles.panel} testID="chat-archive-panel">
  <View style={styles.hero}><Text style={styles.kicker}>SAVED WORK</Text><Text accessibilityRole="header" style={styles.title}>{title}</Text><Text style={styles.copy}>{browse?'These cards are out of active planning. Their original records stay on this device.':request.action==='archive'?'Choose the exact saved card. You’ll review putting it aside before anything changes.':'Choose the exact saved card. Restoring never turns old study alerts back on.'}</Text></View>
  {stale?<Text accessibilityLiveRegion="polite" style={styles.warning}>The saved cards or profile changed. Ask again before choosing a card.</Text>:checking?<Text accessibilityLiveRegion="polite" style={styles.copy}>Checking your saved cards…</Text>:<>
   <Text style={styles.copy}>{rows.length} matching {rows.length===1?'card':'cards'}{request.title&&rows.length>1?' · Same name; choose the right one.':''}</Text>
   {!rows.length&&<Text style={styles.copy}>{request.title?'No card matches that exact name in this view.':browse?'You have no archived cards here.':'No matching cards.'}</Text>}
   <View accessibilityRole={browse?undefined:'radiogroup'} accessibilityLabel={browse?undefined:'Choose exact saved card'} style={styles.cards}>
   {rows.slice(0,limit).map((card,index)=>browse?<View key={card.id} style={styles.card}>
    {cardContents(card)}{button('Open archived card · '+card.title+' · card '+(index+1),()=>onOpen(card),false,false,'Open saved card')}
   </View>:<Pressable key={card.id} ref={node=>{radioRefs.current[card.id]=node;}} {...(Platform.OS==='web'?{tabIndex:radioTab===card.id?0:-1,onKeyDown:(event:KeyEvent)=>radioKey(event,card.id)}:{})} accessibilityRole="radio" accessibilityLabel={'Select '+card.title+' · card '+(index+1)}
     accessibilityHint={(card.dueDate?'Saved date '+formatProjectDate(card.dueDate)+'. ':'No saved date. ')+(card.nextStep||'')}
     accessibilityState={{checked:selected===card.id,disabled:!!card.focusSession}} aria-checked={selected===card.id}
     disabled={!!card.focusSession} onPress={()=>setSelected(card.id)}
     style={({pressed})=>[styles.card,styles.radioCard,selected===card.id&&styles.selected,pressed&&buttons.pressed]}>
      <View style={styles.cardCopy}>{cardContents(card)}{!!card.focusSession&&<Text style={styles.warning}>Log or discard this focus session before archiving.</Text>}</View>
      <Text accessible={false} style={styles.mark}>{selected===card.id?'✓':'○'}</Text>
   </Pressable>)}
   </View>
   {rows.length>limit&&button('Show more saved cards',()=>setLimit(v=>v+5))}
   {!browse&&rows.length>0&&button('Review selected card',()=>{if(choice)onOpen(choice);},!choice,true)}
  </>}
  {button('Close archive overview',onClose)}
 </View>;
}
const base=StyleSheet.create({
 panel:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:12,padding:10,gap:8},
 hero:{backgroundColor:semantic.muted.surface,borderColor:semantic.muted.border,borderWidth:1,borderRadius:8,padding:10,gap:4},
 kicker:{fontSize:11,fontWeight:'800',letterSpacing:1,color:semantic.muted.ink},title:{fontSize:18,fontWeight:'800',color:semantic.muted.ink},
 copy:{fontSize:13,lineHeight:19,color:blue.ink},warning:{fontSize:13,lineHeight:19,color:semantic.pending.ink,backgroundColor:semantic.pending.surface,borderRadius:7,padding:8},
 cards:{gap:8},card:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderWidth:1,borderRadius:8,padding:9,gap:5},
 radioCard:{flexDirection:'row',minHeight:56,alignItems:'center',gap:8,borderWidth:2},cardCopy:{flex:1,minWidth:0,gap:4},
 selected:{backgroundColor:semantic.care.surface,borderColor:semantic.care.ink},mark:{fontSize:22,color:semantic.care.ink,fontWeight:'800'},
 name:{fontSize:16,fontWeight:'800',color:semantic.plan.ink},meta:{fontSize:12,fontWeight:'700',color:semantic.plan.ink},
 button:{minHeight:44,paddingHorizontal:10,paddingVertical:6,justifyContent:'center',alignItems:'center'},disabled:{opacity:.55},
});
