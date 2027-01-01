import {useRef,useState,type ComponentRef} from 'react';
import {Platform,Pressable,ScrollView,StyleSheet,Text,View,type ViewProps} from 'react-native';
import {deadlineFocusHeading,deadlineFocusNoun,deadlineFocusSections,type DeadlineFocusRow,type DeadlineFocusTab,type ProjectBriefRequest} from '@foundation/core';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import BlueHourHeader from './BlueHourHeader';

const PAGE_SIZE=4;
function distance(row:DeadlineFocusRow){
 const state=row.deadlineState;
 switch(state.kind){
  case 'today':return 'Due today';
  case 'upcoming':return state.days+' '+(state.days===1?'day':'days')+' away';
  case 'past':return Math.abs(state.days)+' '+(state.days===-1?'day':'days')+' ago';
  case 'none':return 'No countdown';
  default:return 'Date needs review';
 }
}
export default function ProjectDeadlineFocusPanel({request,rows,stale,onOpen,onClose}:{request:ProjectBriefRequest;rows:readonly DeadlineFocusRow[];stale:boolean;onOpen:(id:string)=>void;onClose:()=>void}){
 const [tab,setTab]=useState<DeadlineFocusTab>('next'),[page,setPage]=useState(0),s=usePaletteStyles(styles),art=usePaletteStyles(buttons);
 const scroll=useRef<ComponentRef<typeof ScrollView>>(null),tabRefs=useRef<Partial<Record<DeadlineFocusTab,ComponentRef<typeof Pressable>|null>>>({});
 const sections=deadlineFocusSections(rows),noun=deadlineFocusNoun(request.kind),current=sections[tab],pages=Math.max(1,Math.ceil(current.length/PAGE_SIZE)),at=Math.min(page,pages-1);
 const cards=current.slice(at*PAGE_SIZE,(at+1)*PAGE_SIZE);
 const tone=tab==='next'?s.plan:tab==='review'?s.review:s.care;
 const ink=tab==='next'?s.planInk:tab==='review'?s.reviewInk:s.careInk;
 const tabs:readonly [DeadlineFocusTab,string][]=[['next','Next date'],['review','Date review'],['important','Important']];
 const select=(value:DeadlineFocusTab)=>{setTab(value);setPage(0);scroll.current?.scrollTo({y:0,animated:false});};
 const movePage=(value:number)=>{setPage(value);scroll.current?.scrollTo({y:0,animated:false});};
 type TabKeyEvent=Parameters<NonNullable<ViewProps['onKeyDown']>>[0];
 const tabKeys=(event:TabKeyEvent)=>{
  if(!('key' in event))return;
  const index=tabs.findIndex(t=>t[0]===tab),key=event.key;
  const next=key==='ArrowRight'?(index+1)%tabs.length:key==='ArrowLeft'?(index+tabs.length-1)%tabs.length:key==='Home'?0:key==='End'?tabs.length-1:-1;
  if(next<0)return;
  event.preventDefault();event.stopPropagation();const id=tabs[next][0];select(id);
  requestAnimationFrame(()=>{(tabRefs.current[id] as unknown as {focus?:()=>void}|null)?.focus?.();});
 };
 const button=(label:string,run:()=>void,disabled=false)=><Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled}} disabled={disabled} onPress={run} style={({pressed})=>[s.secondary,disabled&&s.disabled,pressed&&art.pressed]}><Text style={[s.secondaryInk,disabled&&s.disabledInk]}>{label}</Text></Pressable>;
 const summary=tab==='next'?(current.length===0?'No upcoming '+(noun==='card'?'card':noun)+' dates saved.':current.length===1?'One '+noun+' has the next saved date.':current.length+' '+noun+'s share the next saved date.'):tab==='review'?'Past dates and cards without a valid date. Not proof of missed work.':'Only cards you personally marked important.';
 return <View testID="chat-deadline-focus" style={s.root}>
  <BlueHourHeader title={deadlineFocusHeading(request)} back={{label:'Close deadline review',visibleLabel:'Chat',onPress:onClose}} focusBack/>
  <View style={s.fixed}>
   <View style={s.hero}>
    <Text style={s.kicker}>X · SAVED CARD DATES</Text>
    <Text style={s.copy}>{request.deadlineFocus==='priority'?'Compare saved dates and your important flags. Dates alone cannot tell readiness or free time.':'Earliest active saved date in your profile calendar. Ties stay together.'}</Text>
   </View>
   {!stale&&<View accessibilityRole="tablist" accessibilityLabel="Compare saved date categories" style={s.tabs} {...(Platform.OS==='web'?{onKeyDown:tabKeys}:{})}>
    {tabs.map(([key,label])=><Pressable key={key} ref={node=>{tabRefs.current[key]=node;}} accessibilityRole="tab" accessibilityState={{selected:tab===key}} aria-selected={tab===key} {...(Platform.OS==='web'?{tabIndex:tab===key?0 as const:-1 as const}:{})} accessibilityLabel={label+' '+sections[key].length} onPress={()=>select(key)} style={({pressed})=>[s.tab,key==='next'?s.plan:key==='review'?s.review:s.care,tab===key&&s.selected,pressed&&art.pressed]}>
     <Text style={[s.tabTitle,key==='next'?s.planInk:key==='review'?s.reviewInk:s.careInk]}>{label}</Text>
     <Text style={[s.tabCount,key==='next'?s.planInk:key==='review'?s.reviewInk:s.careInk]}>{sections[key].length}</Text>
    </Pressable>)}
   </View>}
  </View>
  <ScrollView ref={scroll} style={s.scroll} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
   {stale?<View style={s.card}><Text accessibilityLiveRegion="polite" style={s.warning}>Your saved cards or profile changed. Ask again when they are ready.</Text></View>:<>
   <View style={[s.summary,tone]}><Text accessibilityLiveRegion="polite" style={[s.summaryText,ink]}>{summary}</Text></View>
   {tab!=='next'&&!current.length&&<Text style={s.copy}>{tab==='review'?'No saved '+noun+' dates need this review.':'No active '+noun+'s marked important.'}</Text>}
   {cards.map((row,i)=><View key={row.id} style={s.card}>
    <View style={s.cardHeader}><Text testID="deadline-focus-title" style={s.cardTitle}>{row.title}</Text>{row.important&&<Text style={[s.flag,s.careInk]}>Important</Text>}</View>
    <Text style={s.meta}>{row.kind==='exam'?'Exam':'Project'} · Saved open card</Text>
    <View style={[s.dateBlock,row.deadlineState.kind==='today'||row.deadlineState.kind==='past'?s.review:row.deadlineState.kind==='upcoming'?s.plan:s.muted]}>
     <Text style={[s.dateDistance,row.deadlineState.kind==='today'||row.deadlineState.kind==='past'?s.reviewInk:row.deadlineState.kind==='upcoming'?s.planInk:s.mutedInk]}>{distance(row)}</Text>
     {row.dueLabel!==distance(row)&&<Text style={s.copy}>{row.dueLabel}</Text>}
    </View>
    <Text style={s.meta}>{row.nextStep?'Your saved next step':'No next step saved'}</Text>
    {!!row.nextStep&&<Text style={s.copy}>{row.nextStep}</Text>}
    <Pressable accessibilityRole="button" accessibilityLabel={'Open '+row.title+' · card '+(at*PAGE_SIZE+i+1)} onPress={()=>onOpen(row.id)} style={({pressed})=>[s.open,pressed&&art.pressed]}><Text style={art.label}>Open card</Text></Pressable>
   </View>)}
   <Text style={[s.copy,s.footerNote]}>Nothing was scheduled, edited or marked complete.</Text>
   </>}
  </ScrollView>
  {!stale&&pages>1&&<View style={s.pager}>{button('Previous page',()=>movePage(at-1),at===0)}<Text style={s.meta}>Page {at+1} of {pages}</Text>{button('Next page',()=>movePage(at+1),at===pages-1)}</View>}
 </View>;
}
const styles=StyleSheet.create({
 root:{flex:1,minHeight:0,backgroundColor:blue.night},fixed:{marginHorizontal:12,marginBottom:9,padding:10,gap:8,backgroundColor:blue.paper,borderWidth:1,borderColor:blue.paperBorder,borderRadius:12},scroll:{flex:1,minHeight:0},content:{paddingHorizontal:12,paddingBottom:14,gap:9},
 hero:{gap:3},kicker:{fontSize:11,fontWeight:'800',letterSpacing:1,color:blue.violet},copy:{color:blue.ink,fontSize:13,lineHeight:19},
 tabs:{flexDirection:'row',gap:5},tab:{flex:1,minWidth:0,minHeight:56,paddingVertical:6,paddingHorizontal:4,borderWidth:1,borderRadius:9,justifyContent:'center',alignItems:'center',gap:1},selected:{borderWidth:2,borderColor:blue.violet},tabTitle:{fontSize:11,fontWeight:'800',textAlign:'center'},tabCount:{fontSize:18,fontWeight:'800'},
 plan:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border},planInk:{color:semantic.plan.ink},
 review:{backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border},reviewInk:{color:semantic.pending.ink},
 care:{backgroundColor:semantic.care.surface,borderColor:semantic.care.border},careInk:{color:semantic.care.ink},
 muted:{backgroundColor:semantic.muted.surface,borderColor:semantic.muted.border},mutedInk:{color:semantic.muted.ink},
 summary:{padding:9,borderRadius:9,borderWidth:1},summaryText:{fontSize:13,lineHeight:19,fontWeight:'700'},warning:{color:semantic.pending.ink,fontSize:14,lineHeight:21},
 card:{borderColor:blue.paperBorder,borderWidth:1,borderRadius:10,backgroundColor:'#fffbf0',padding:10,gap:6},cardHeader:{flexDirection:'row',alignItems:'flex-start',gap:7},cardTitle:{flex:1,color:blue.ink,fontSize:16,lineHeight:21,fontWeight:'800'},flag:{fontSize:11,fontWeight:'700',padding:4,backgroundColor:semantic.care.surface,borderRadius:5},meta:{fontSize:12,color:blue.violet,fontWeight:'700',lineHeight:17},
 dateBlock:{padding:8,borderWidth:1,borderRadius:8,gap:3},dateDistance:{fontSize:19,lineHeight:24,fontWeight:'800'},
 open:{...buttons.primary,minHeight:46,padding:8,justifyContent:'center',alignItems:'center'},secondary:{minHeight:44,alignSelf:'flex-start',paddingHorizontal:8,paddingVertical:5,justifyContent:'center',borderWidth:1,borderRadius:7,backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border},secondaryInk:{color:semantic.plan.ink,fontWeight:'800',fontSize:12,textAlign:'center'},disabled:{backgroundColor:semantic.muted.surface,borderColor:semantic.muted.border},disabledInk:{color:semantic.muted.ink},
 footerNote:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:8,padding:8},pager:{flexDirection:'row',gap:5,flexWrap:'wrap',alignItems:'center',justifyContent:'space-between',backgroundColor:blue.paper,padding:8,marginHorizontal:12,marginBottom:8,borderRadius:10}
});
