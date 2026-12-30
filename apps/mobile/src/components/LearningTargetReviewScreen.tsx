import {useEffect,useRef,useState,type ComponentRef} from 'react';
import {AppState,BackHandler,Platform,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {filterLearningTargetReview,formatProjectDate,learningKindLabels,type LearningTargetFilter,type LearningTargetReviewRow} from '@foundation/core';
import BlueHourHeader from './BlueHourHeader';
import QuestArtBadge from './QuestArtBadge';
import FocusedSectionTabs from './FocusedSectionTabs';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';

const PAGE_SIZE=5;
const filters=[{id:'all',label:'All targets'},{id:'passed',label:'Passed',accessibleLabel:'Target passed'},{id:'upcoming',label:'Today & later'}] as const;
export default function LearningTargetReviewScreen({rows,day,initialFilter,stale,onVerify,onOpen,onOpenLibrary,onClose}:{rows:readonly LearningTargetReviewRow[];day:string;initialFilter:LearningTargetFilter;stale:boolean;onVerify:()=>Promise<boolean>;onOpen:(cardId:string,stepId:string)=>boolean;onOpenLibrary:()=>boolean;onClose:()=>void}){
 const s=usePaletteStyles(styles),buttons=usePaletteStyles(art);
 const [filter,setFilter]=useState<LearningTargetFilter>(initialFilter),[page,setPage]=useState(0),[busy,setBusy]=useState(false),[invalid,setInvalid]=useState(false);
 const live=useRef({stale,onVerify,onOpen,onOpenLibrary,onClose});live.current={stale,onVerify,onOpen,onOpenLibrary,onClose};
 const scroll=useRef<ComponentRef<typeof ScrollView>>(null),mounted=useRef(true),locked=useRef(false),closed=useRef(false);
 const close=()=>{if(closed.current)return;closed.current=true;live.current.onClose();};
 useEffect(()=>{
  mounted.current=true;closed.current=false;
  const back=Platform.OS==='web'?null:BackHandler.addEventListener('hardwareBackPress',()=>{close();return true;});
  const sub=AppState.addEventListener('change',state=>{if(state!=='active')close();});
  const hide=()=>{if(typeof document!=='undefined'&&document.visibilityState==='hidden')close();};
  const key=(e:KeyboardEvent)=>{if(e.key==='Escape'&&!e.isComposing){e.preventDefault();close();}};
  if(Platform.OS==='web'&&typeof document!=='undefined'){document.addEventListener('visibilitychange',hide);document.addEventListener('keydown',key,true);}
  return()=>{mounted.current=false;back?.remove();sub.remove();if(Platform.OS==='web'&&typeof document!=='undefined'){document.removeEventListener('visibilitychange',hide);document.removeEventListener('keydown',key,true);}};
 },[]);
 const verifyThen=async(action:()=>void)=>{
  if(locked.current||closed.current||live.current.stale||invalid)return;
  locked.current=true;setBusy(true);
  try{
   if(!await live.current.onVerify()||live.current.stale){if(mounted.current&&!closed.current)setInvalid(true);return;}
   if(!mounted.current||closed.current)return;
   action();scroll.current?.scrollTo({y:0,animated:false});
  }catch{if(mounted.current&&!closed.current)setInvalid(true);}
  finally{locked.current=false;if(mounted.current&&!closed.current)setBusy(false);}
 };
 const filtered=filterLearningTargetReview(rows,filter),pages=Math.max(1,Math.ceil(filtered.length/PAGE_SIZE)),unavailable=stale||invalid;
 const count=(n:number,label:string,tone:typeof semantic.plan|typeof semantic.pending|typeof semantic.care)=><View style={[s.metric,{backgroundColor:tone.surface,borderColor:tone.border}]}><Text style={[s.number,{color:tone.ink}]}>{n}</Text><Text style={[s.metricLabel,{color:tone.ink}]}>{label}</Text></View>;
 const button=(label:string,action:()=>void,disabled=false,primary=false,accessibleLabel=label)=><Pressable accessibilityRole="button" accessibilityLabel={accessibleLabel} accessibilityState={{disabled}} disabled={disabled} onPress={action} style={({pressed})=>[primary?s.primary:s.button,disabled&&s.disabled,pressed&&buttons.pressed]}><Text style={primary?buttons.label:s.buttonLabel}>{label}</Text></Pressable>;
 return <View style={s.root} testID="roadmap-target-review">
  <BlueHourHeader title="Roadmap targets" back={{label:'Close roadmap targets',visibleLabel:'← Chat',onPress:close}}/>
  <ScrollView ref={scroll} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
   {unavailable?<View style={s.warning}><Text accessibilityRole="alert" style={s.warningTitle}>Saved targets changed</Text><Text style={s.copy}>Close this review and reload Cards before asking again. No records were changed.</Text></View>:<>
    <View style={s.hero}><QuestArtBadge id="plan" tone={semantic.plan}/><View style={s.grow}><Text style={s.kicker}>X · YOUR SAVED ROADMAP</Text><Text accessibilityRole="header" style={s.title}>{rows.length} open dated {rows.length===1?'step':'steps'}</Text><Text style={s.meta}>As of {formatProjectDate(day)} · targets are personal goals, not bookings.</Text></View></View>
    <View style={s.paper}>
     <View style={s.metrics}>{count(rows.filter(r=>r.period==='passed').length,'Passed',semantic.pending)}{count(rows.filter(r=>r.period==='today').length,'Today',semantic.plan)}{count(rows.filter(r=>r.period==='later').length,'Later',semantic.care)}</View>
     <FocusedSectionTabs sections={filters} selected={filter} label="Filter roadmap target dates" paper disabled={busy} onSelect={next=>{if(next!==filter)void verifyThen(()=>{setFilter(next);setPage(0);});}}/>
     <Text accessibilityLiveRegion="polite" style={s.meta}>{filtered.length?('Showing '+(page*PAGE_SIZE+1)+'–'+Math.min(filtered.length,(page+1)*PAGE_SIZE)+' of '+filtered.length+' matching targets'):'No targets in this view'}</Text>
     {pages>1&&<View style={s.pager}>{button('Previous',()=>void verifyThen(()=>setPage(n=>n-1)),busy||page===0,false,'Previous targets')}<Text style={s.page}>Page {page+1} of {pages}</Text>{button('Next',()=>void verifyThen(()=>setPage(n=>n+1)),busy||page+1>=pages,false,'Next targets')}</View>}
    </View>
    {!filtered.length?<View style={s.paper}><Text accessibilityRole="header" style={s.heading}>No matching targets</Text><Text style={s.copy}>This is just what is saved, not a judgment about your work.</Text></View>:filtered.slice(page*PAGE_SIZE,(page+1)*PAGE_SIZE).map(row=><View key={JSON.stringify([row.card.id,row.step.id])} testID={'roadmap-target-row-'+row.card.id+'-'+row.step.id} style={s.paper}>
      <View style={s.badges}><View style={[s.tag,row.waiting?s.waiting:s.ready]}><Text style={[s.tagLabel,row.waiting?s.waitingInk:s.readyInk]}>{row.waiting?'Waiting for prerequisites':'Ready'}</Text></View><Text style={s.meta}>{learningKindLabels[row.step.kind]}</Text></View>
      <Text accessibilityRole="header" style={s.heading}>{row.step.title}</Text>
      <Text style={s.source}>{row.card.title}</Text><Text style={s.meta}>{row.card.dueDate?'Project deadline · '+formatProjectDate(row.card.dueDate):'No project deadline'} · {row.step.minutes===null?'No estimate':row.step.minutes+' min'}</Text>
      <Text style={[s.target,row.period==='passed'&&s.passed]}>{row.label}</Text>
      {row.canOpen?button('Open saved step',()=>void verifyThen(()=>{if(live.current.onOpen(row.card.id,row.step.id))closed.current=true;else setInvalid(true);}),busy,true,'Open roadmap target: '+row.step.title+' · '+row.card.title+' · '+(row.card.dueDate?formatProjectDate(row.card.dueDate):'No deadline')+' · '+row.label+' · '+learningKindLabels[row.step.kind]+' · '+(row.step.minutes===null?'No estimate':row.step.minutes+' min')+' · '+(row.waiting?'Waiting':'Ready')):<Text style={s.copy}>Two saved targets look identical. Open Cards to identify the correct project.</Text>}
     </View>)}
    {filtered.some(row=>!row.canOpen)&&<View style={s.paper}>{button('Open project library',()=>void verifyThen(()=>{if(live.current.onOpenLibrary())closed.current=true;else setInvalid(true);}),busy)}</View>}
    <Text style={s.footer}>Only open dated steps are shown. Checked, completed-card, archived and undated steps stay in Cards. Nothing is scheduled, checked or rewarded by this review.</Text>
   </>}
  </ScrollView>
 </View>;
}
const styles=StyleSheet.create({
 root:{flex:1,minHeight:0,backgroundColor:blue.night},content:{padding:12,gap:9,paddingBottom:18},hero:{padding:11,gap:9,flexDirection:'row',alignItems:'center',backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderWidth:1,borderRadius:10},grow:{flex:1,minWidth:0,gap:3},kicker:{color:semantic.plan.ink,fontSize:10,letterSpacing:.5,fontWeight:'800'},title:{color:semantic.plan.ink,fontSize:21,lineHeight:26,fontWeight:'800'},meta:{color:blue.secondary,fontSize:12,lineHeight:18},paper:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:10,padding:10,gap:7},metrics:{flexDirection:'row',gap:6},metric:{flex:1,minWidth:0,alignItems:'center',justifyContent:'center',borderRadius:7,padding:6,backgroundColor:semantic.care.surface,borderWidth:1,borderColor:semantic.care.border},number:{fontSize:23,fontWeight:'800',color:semantic.care.ink},metricLabel:{color:semantic.care.ink,fontSize:11,fontWeight:'700',textAlign:'center'},heading:{color:blue.ink,fontSize:17,lineHeight:21,fontWeight:'800'},copy:{color:blue.ink,fontSize:13,lineHeight:19},source:{color:semantic.plan.ink,fontSize:14,fontWeight:'800'},badges:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:6,flexWrap:'wrap'},tag:{borderRadius:6,padding:5},waiting:{backgroundColor:semantic.pending.surface},ready:{backgroundColor:semantic.care.surface},tagLabel:{fontSize:12,fontWeight:'800'},waitingInk:{color:semantic.pending.ink},readyInk:{color:semantic.care.ink},target:{color:semantic.plan.ink,fontWeight:'800',fontSize:13,lineHeight:18},passed:{color:semantic.pending.ink},warning:{padding:12,gap:6,backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border,borderWidth:1,borderRadius:9},warningTitle:{fontSize:17,fontWeight:'800',color:semantic.pending.ink},button:{...art.tile,minHeight:48,minWidth:48,justifyContent:'center',paddingHorizontal:6,flexShrink:1},buttonLabel:{...art.label,fontSize:12,textAlign:'center'},primary:{...art.primary,minHeight:48,alignItems:'center',justifyContent:'center',padding:8},disabled:{opacity:.55},pager:{flexDirection:'row',gap:5,alignItems:'center',justifyContent:'space-between'},page:{color:blue.ink,fontSize:12,fontWeight:'700',textAlign:'center',flexShrink:0},footer:{fontSize:12,lineHeight:18,color:blue.cream}
});
