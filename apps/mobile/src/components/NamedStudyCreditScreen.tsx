import {useEffect,useRef,useState,type ComponentRef} from 'react';
import {AppState,BackHandler,Platform,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {formatProjectDate,namedStudyCreditDetail,namedStudyChapterBreakdown,studyCreditRead,type NamedStudyCreditRequest,type ProjectCard} from '@foundation/core';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import BlueHourHeader from './BlueHourHeader';
import QuestArtBadge from './QuestArtBadge';

const PAGE=5;
const stateLabel=(card:ProjectCard)=>card.archived?'Archived':card.completed?'Completed':'Active';
const typeLabel=(card:ProjectCard)=>card.kind==='exam'?'Exam':'Project';

/** A named historical read is scoped to one exact card. Keep detail out of
 * the conversational transcript, and verify the original owner bytes before
 * each selection or page. There is no study check, inference, or write. */
export default function NamedStudyCreditScreen({owner,request:initialRequest,candidates,day,stale,onVerify,onClose,origin='chat'}:{
 owner:string;request:NamedStudyCreditRequest;candidates:readonly ProjectCard[];day:string;stale:boolean;
 onVerify:()=>Promise<boolean>;onClose:()=>void;origin?:'chat'|'records'|'archive';
}){
 const s=usePaletteStyles(styles),buttons=usePaletteStyles(art);
 const direct=origin!=='chat',backLabel=origin==='archive'?'Back to archived card':direct?'Back to Records':'Back to Chat';
 const [request,setRequest]=useState(initialRequest);
 const [periodChoice,setPeriodChoice]=useState('This week');
 const [chapterView,setChapterView]=useState(false);
 const [selected,setSelected]=useState<string|null>(candidates.length===1?candidates[0].id:null);
 const [page,setPage]=useState(0),[choicePage,setChoicePage]=useState(0),[busy,setBusy]=useState(false),[invalid,setInvalid]=useState(false);
 const live=useRef({stale,onVerify,onClose});live.current={stale,onVerify,onClose};
 const mounted=useRef(false),closed=useRef(false),lock=useRef(false),invalidRef=useRef(false);
 const scroll=useRef<ComponentRef<typeof ScrollView>>(null);
 const invalidate=()=>{invalidRef.current=true;setInvalid(true);};
 const close=()=>{if(closed.current)return;closed.current=true;live.current.onClose();};
 useEffect(()=>{
  mounted.current=true;closed.current=false;
  const back=Platform.OS==='web'?null:BackHandler.addEventListener('hardwareBackPress',()=>{close();return true;});
  const sub=AppState.addEventListener('change',state=>{if(state!=='active')close();});
  const hidden=()=>{if(document.visibilityState==='hidden')close();};
  const key=(event:KeyboardEvent)=>{if(event.key==='Escape'&&!event.isComposing){event.preventDefault();close();}};
  const changed=(event:StorageEvent)=>{if(event.storageArea===window.localStorage&&(event.key===null||event.key==='@lifequest/project-cards/v1/'+owner))invalidate();};
  if(Platform.OS==='web'){document.addEventListener('visibilitychange',hidden);document.addEventListener('keydown',key,true);window.addEventListener('storage',changed);}
  return()=>{mounted.current=false;back?.remove();sub.remove();if(Platform.OS==='web'){document.removeEventListener('visibilitychange',hidden);document.removeEventListener('keydown',key,true);window.removeEventListener('storage',changed);}};
 },[owner]);
 async function change(run:()=>void,resetScroll=true){
  if(lock.current||closed.current||live.current.stale||invalidRef.current)return;
  lock.current=true;setBusy(true);
  try{
   const ok=await live.current.onVerify();
   if(!mounted.current||closed.current)return;
   if(!ok||live.current.stale||invalidRef.current){invalidate();return;}
   run();if(resetScroll)scroll.current?.scrollTo({y:0,animated:false});
  }catch{if(mounted.current&&!closed.current)invalidate();}
  finally{lock.current=false;if(mounted.current&&!closed.current)setBusy(false);}
 }
 const card=candidates.find(c=>c.id===selected);
 const result=card?namedStudyCreditDetail(card,request,day):null;
 const unavailable=stale||invalid||!!card&&!result;
 const chapterAvailable=!!card&&card.kind==='exam'&&((card.chapters?.length??0)>0||(card.studyPlan?.sessions??[]).some(row=>!!row.chapterId));
 const chapterRows=chapterView&&chapterAvailable&&card?namedStudyChapterBreakdown(card,request,day):null;
 const end=request.range.end;
 const period=formatProjectDate(request.range.start)+(request.range.start===end?'':' – '+formatProjectDate(end));
 const pages=Math.max(1,Math.ceil((chapterView?(chapterRows?.length??0):(result?.days.length??0))/PAGE)),choicePages=Math.max(1,Math.ceil(candidates.length/PAGE));
 const action=(label:string,run:()=>void,disabled=false,primary=false)=><Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} accessibilityState={{disabled}} onPress={run}
   style={({pressed})=>[primary?s.primary:s.secondary,disabled&&s.disabled,pressed&&buttons.pressed]}><Text style={primary?buttons.label:s.secondaryText}>{label}</Text></Pressable>;
 const pager=(current:number,total:number,previous:()=>void,next:()=>void,noun:string)=>total>1&&<View style={s.pager}>{action('Previous '+noun,previous,busy||current<=0)}<Text style={s.copy}>{current+1} / {total}</Text>{action('Next '+noun,next,busy||current+1>=total)}</View>;
 return <View testID="named-study-credit-screen" style={s.root}>
  <BlueHourHeader title="Study record" focusBack back={{label:'Close study record',visibleLabel:origin==='archive'?'← Archive':direct?'← Records':'← Chat',onPress:close}}/>
  <ScrollView ref={scroll} style={s.scroll} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
   {unavailable?<View style={s.warning}><Text accessibilityRole="alert" style={s.heading}>Saved study records changed</Text><Text style={s.copy}>Close this review and reload Cards before opening it again. No minutes or tasks were changed.</Text></View>:<>
    <View style={s.hero}><QuestArtBadge id="cards" tone={semantic.plan}/><View style={s.grow}><Text style={s.kicker}>{direct?'CARD · SAVED STUDY TIME':'X · SAVED STUDY TIME'}</Text>
     <Text accessibilityRole="header" style={s.heroTitle}>{card?.title??request.title}</Text>
     <Text style={s.meta}>{period}</Text>{end>day&&<Text style={s.meta}>{'Checked through '+formatProjectDate(day)}</Text>}{card&&<Text style={s.meta}>{typeLabel(card)} · {stateLabel(card)}</Text>}</View></View>
    {direct&&<View style={s.periodPicker} accessibilityRole="radiogroup" accessibilityLabel="Study period">
      {['Today','This week','Last week','Last 30 days'].map(label=><Pressable key={label} accessibilityRole="radio" accessibilityLabel={label} accessibilityState={{checked:periodChoice===label,disabled:busy}} disabled={busy}
        onPress={()=>void change(()=>{const range=studyCreditRead('Study time '+label,day);if(range?.kind==='range'){setRequest({...initialRequest,range});setPeriodChoice(label);setPage(0);}})}
        style={({pressed})=>[s.periodButton,periodChoice===label&&s.periodSelected,pressed&&buttons.pressed]}><Text style={[s.periodLabel,periodChoice===label&&s.periodSelectedText]}>{periodChoice===label?'✓ ':''}{label}</Text></Pressable>)}
    </View>}
    {candidates.length===0?<View style={s.paper}><Text accessibilityRole="header" style={s.heading}>No matching saved card</Text><Text style={s.copy}>Check the exact title in Cards. I haven't substituted another card or all your study.</Text></View>:
    !card?<View style={s.paper}><Text accessibilityRole="header" style={s.heading}>Which saved card?</Text><Text style={s.copy}>More than one saved card has this name. Choose one; their minutes stay separate.</Text>
     {candidates.slice(choicePage*PAGE,(choicePage+1)*PAGE).map((c,i)=><Pressable key={c.id} accessibilityRole="button" accessibilityLabel={'Choose study card '+(choicePage*PAGE+i+1)} disabled={busy}
       onPress={()=>void change(()=>{setSelected(c.id);setPage(0);})} style={({pressed})=>[s.choice,pressed&&buttons.pressed]}>
       <View style={s.grow}><Text style={s.heading}>{c.title}</Text><Text style={s.copy}>{typeLabel(c)} · {stateLabel(c)} · {c.dueDate?formatProjectDate(c.dueDate):'No deadline'}</Text>{!!c.nextStep&&<Text style={s.copy} numberOfLines={2}>{'Next step: '+c.nextStep}</Text>}</View><Text style={s.arrow}>›</Text></Pressable>)}
     {pager(choicePage,choicePages,()=>void change(()=>setChoicePage(p=>p-1)),()=>void change(()=>setChoicePage(p=>p+1)),'cards')}
    </View>:result&&<>
     <View style={s.paper} testID="named-study-summary">
      <Text style={s.kicker}>CHECKED AS STUDIED</Text><Text accessibilityRole="header" style={s.metric}>{result.credited} min</Text>
      <Text style={s.copy}>Saved checks use the recorded completion date, where available.</Text>
      {result.legacy>0&&<View style={s.amber}><Text style={s.amberText}>{result.legacy} min from older checks with no recorded completion date. Their original planned dates are used.</Text></View>}
      <View style={s.focusRow}><Text style={s.focusLabel}>Saved focus timers</Text><Text style={s.focusValue}>{result.focus} min</Text></View>
      <Text style={s.copy}>Timer minutes are separate; they may describe the same study.</Text>
      {result.reported>0&&<><View style={s.reportRow}><Text style={s.reportLabel}>Self-reported study</Text><Text style={s.reportValue}>{result.reported} min</Text></View><Text style={s.copy}>Your estimates are not added to checked study or timers.</Text></>}
      {result.unchecked>0&&<View style={s.amber}><Text style={s.amberText}>{result.unchecked} min past planned, unchecked</Text></View>}
      {result.planned>0&&<View style={s.plan}><Text style={s.planText}>{result.planned} min still planned{request.range.end>day?' through '+formatProjectDate(request.range.end):''}</Text></View>}
      {candidates.length>1&&action('Choose a different card',()=>void change(()=>{setSelected(null);setPage(0);}),busy)}
     </View>
     {direct&&chapterAvailable&&<View style={s.viewPicker}>
      {(['By date','By chapter'] as const).map(label=><Pressable key={label} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{selected:chapterView===(label==='By chapter'),disabled:busy}} disabled={busy}
       onPress={()=>void change(()=>{setChapterView(label==='By chapter');setPage(0);},false)} style={({pressed})=>[s.periodButton,chapterView===(label==='By chapter')&&s.periodSelected,pressed&&buttons.pressed]}><Text style={[s.periodLabel,chapterView===(label==='By chapter')&&s.periodSelectedText]}>{chapterView===(label==='By chapter')?'✓ ':''}{label}</Text></Pressable>)}
     </View>}
     {direct&&chapterView&&chapterAvailable?<View style={s.paper} testID="study-chapter-breakdown"><Text accessibilityRole="header" style={s.heading}>Saved chapter links</Text>
       <Text style={s.copy}>Saved chapter links are used exactly. Unlinked sessions stay separate, and timers and self-reported estimates remain above.</Text>
       {!chapterRows?<Text accessibilityRole="alert" style={s.copy}>Chapter links could not be verified.</Text>:chapterRows.length===0?<Text style={s.copy}>No checked or planned sessions in this period.</Text>:chapterRows.slice(page*PAGE,(page+1)*PAGE).map(row=><View key={row.key} testID={'study-chapter-'+(row.chapterId??row.key)} style={s.dateRow}>
        <Text style={s.dateTitle}>{row.label}</Text><View style={s.dateValues}>{row.credited>0&&<Text style={s.dateCopy}>{row.credited} min checked</Text>}{row.planned>0&&<Text style={s.dateCopy}>{row.planned} min planned</Text>}{row.unchecked>0&&<Text style={s.dateCopy}>{row.unchecked} min unchecked</Text>}</View>
       </View>)}
       {pager(page,pages,()=>void change(()=>setPage(p=>p-1)),()=>void change(()=>setPage(p=>p+1)),'chapters')}
     </View>:<View style={s.paper}><Text accessibilityRole="header" style={s.heading}>Saved dates</Text>
      {result.days.length===0?<Text style={s.copy}>No study checks, timers, personal study logs or open plans are saved for this period. That doesn’t mean you did nothing.</Text>:result.days.slice(page*PAGE,(page+1)*PAGE).map(row=><View testID={'study-date-'+row.date} key={row.date} style={s.dateRow}>
       <Text style={s.dateTitle}>{formatProjectDate(row.date)}</Text>
       <View style={s.dateValues}>{row.credited>0&&<Text style={s.dateCopy}>{row.credited} min checked</Text>}{row.legacy>0&&<Text style={s.dateCopy}>{row.legacy} min use the original planned date</Text>}{row.focus>0&&<Text style={s.dateCopy}>{row.focus} min focus (separate)</Text>}{row.reported>0&&<Text style={s.dateCopy}>{row.reported} min self-reported (separate)</Text>}{row.planned>0&&<Text style={s.dateCopy}>{row.planned} min planned</Text>}{row.unchecked>0&&<Text style={s.dateCopy}>{row.unchecked} min unchecked</Text>}</View>
      </View>)}
      {result.noRecordDates>0&&<Text style={s.copy}>{result.noRecordDates} other {result.noRecordDates===1?'date has':'dates have'} no saved records in the selected period.</Text>}
      {pager(page,pages,()=>void change(()=>setPage(p=>p-1)),()=>void change(()=>setPage(p=>p+1)),'dates')}
     </View>}
    </>}
    <Text style={s.footer}>Read only · Your own device records, not a measure of all your work. Nothing is sent to AI or changed.</Text>
   </>}
  </ScrollView>
  <View style={s.dock}>{action(backLabel,close,false,true)}</View>
 </View>;
}
const styles=StyleSheet.create({
 root:{flex:1,minHeight:0,backgroundColor:blue.night},scroll:{flex:1},content:{padding:12,gap:10,paddingBottom:18},
 hero:{flexDirection:'row',alignItems:'center',gap:10,padding:12,borderRadius:10,backgroundColor:semantic.plan.surface,borderWidth:1,borderColor:semantic.plan.border},
 grow:{flex:1,minWidth:0,gap:4},kicker:{fontSize:10,fontWeight:'800',letterSpacing:.8,color:semantic.plan.ink},heroTitle:{fontSize:20,lineHeight:25,fontWeight:'800',color:semantic.plan.ink},meta:{fontSize:12,lineHeight:17,color:semantic.plan.ink},
 paper:{backgroundColor:blue.paper,borderWidth:1,borderColor:blue.paperBorder,borderRadius:10,padding:12,gap:9},
 heading:{fontSize:16,lineHeight:21,fontWeight:'800',color:blue.ink},copy:{fontSize:13,lineHeight:19,color:blue.secondary},metric:{fontSize:34,lineHeight:40,fontWeight:'800',color:semantic.done.ink},
 focusRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8,backgroundColor:semantic.care.surface,borderRadius:7,padding:10},focusLabel:{color:semantic.care.ink,fontWeight:'800',fontSize:13,flex:1},focusValue:{color:semantic.care.ink,fontWeight:'800',fontSize:16},
 reportRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8,backgroundColor:semantic.pending.surface,borderRadius:7,padding:10},reportLabel:{color:semantic.pending.ink,fontWeight:'800',fontSize:13,flex:1},reportValue:{color:semantic.pending.ink,fontWeight:'800',fontSize:16},
 amber:{backgroundColor:semantic.pending.surface,borderRadius:6,padding:8},amberText:{color:semantic.pending.ink,fontSize:13,lineHeight:18,fontWeight:'700'},plan:{backgroundColor:semantic.plan.surface,padding:8,borderRadius:6},planText:{color:semantic.plan.ink,fontSize:13,lineHeight:18,fontWeight:'700'},
 choice:{minHeight:60,borderWidth:1,borderColor:blue.paperBorder,padding:9,borderRadius:7,gap:6,flexDirection:'row',alignItems:'center',backgroundColor:semantic.muted.surface},arrow:{fontSize:24,color:semantic.plan.ink,fontWeight:'800'},
 dateRow:{borderTopWidth:1,borderTopColor:blue.paperBorder,paddingTop:8,gap:5},dateTitle:{fontSize:14,fontWeight:'800',color:blue.ink},dateValues:{gap:2},dateCopy:{fontSize:13,lineHeight:18,color:blue.ink},
 warning:{backgroundColor:blue.paper,borderRadius:10,padding:14,gap:10,borderWidth:1,borderColor:semantic.pending.border},footer:{fontSize:12,lineHeight:18,color:blue.cream},
 periodPicker:{flexDirection:'row',flexWrap:'wrap',gap:6},viewPicker:{flexDirection:'row',gap:6},periodButton:{flexBasis:'46%',flexGrow:1,minHeight:48,backgroundColor:blue.paper,borderWidth:1,borderColor:blue.paperBorder,borderRadius:8,alignItems:'center',justifyContent:'center',padding:7},periodLabel:{fontSize:13,fontWeight:'800',color:blue.ink,textAlign:'center'},periodSelected:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.ink,borderWidth:2},periodSelectedText:{color:semantic.plan.ink},
 dock:{padding:10,borderTopWidth:1,borderTopColor:blue.tileBorder,backgroundColor:blue.night},primary:{...art.primary,minHeight:48,paddingHorizontal:8,alignItems:'center',justifyContent:'center'},secondary:{...art.tile,backgroundColor:blue.paper,borderColor:blue.paperBorder,borderBottomColor:blue.paperBorder,minHeight:44,paddingHorizontal:8,justifyContent:'center',alignItems:'center'},secondaryText:{fontSize:12,fontWeight:'800',color:blue.ink,textAlign:'center'},disabled:{opacity:.5},pager:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:4}
});
