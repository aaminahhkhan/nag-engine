import {useEffect,useRef,useState,type ComponentRef} from 'react';
import {AppState,BackHandler,Platform,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {formatProjectDate,namedCardNotes,namedNotesRange,recapCardNotes,type NamedNotesBasis,type NamedNotesWindow,type CardNotesReadRequest,type ProjectCard} from '@foundation/core';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import BlueHourHeader from './BlueHourHeader';
import FocusedSectionTabs from './FocusedSectionTabs';
import QuestArtBadge from './QuestArtBadge';

const basisTabs=[{id:'dated',label:'Note date'},{id:'recorded',label:'Date entered'}] as const;
const PAGE_SIZE=5;
const cardKinds=[{id:'all',label:'All cards'},{id:'exam',label:'Exams'},{id:'project',label:'Projects'}] as const;
const periods:readonly {id:NamedNotesWindow;label:string}[]=[{id:'today',label:'Today'},{id:'yesterday',label:'Yesterday'},{id:'week_to_date',label:'This week'},{id:'week',label:'7 days'},{id:'fortnight',label:'14 days'},{id:'month',label:'30 days'}];
export default function NamedCardNotesScreen({request,candidates,day,stale,onVerify,onClose,origin='chat'}:{origin?:'chat'|'cards';request:CardNotesReadRequest;candidates:readonly ProjectCard[];day:string;stale:boolean;onVerify:()=>Promise<boolean>;onClose:()=>void}){
 const s=usePaletteStyles(styles),buttons=usePaletteStyles(art);
 const all=request.kind==='all',fromCards=origin==='cards';
 const [period,setPeriod]=useState<NamedNotesWindow>(request.window);
 const window=fromCards&&all?period:request.window;
 const [periodOpen,setPeriodOpen]=useState(false),[filtersOpen,setFiltersOpen]=useState(false);
 const periodTrigger=useRef<ComponentRef<typeof Pressable>>(null);
 const periodLabel=periods.find(item=>item.id===window)?.label??'Date range';
 const [selected,setSelected]=useState<string|null>(!all&&candidates.length===1?candidates[0].id:null);
 const [kindFilter,setKindFilter]=useState<'all'|'exam'|'project'>('all');
 const [basis,setBasis]=useState<NamedNotesBasis>(request.basis),[page,setPage]=useState(0),[choicePage,setChoicePage]=useState(0),[busy,setBusy]=useState(false),[invalid,setInvalid]=useState(false);
 const live=useRef({stale,onVerify,onClose});live.current={stale,onVerify,onClose};
 const scroll=useRef<ComponentRef<typeof ScrollView>>(null),mounted=useRef(true),lock=useRef(false),closed=useRef(false);
 const close=()=>{if(closed.current)return;closed.current=true;live.current.onClose();};
 useEffect(()=>{
  mounted.current=true;closed.current=false;
  const back=Platform.OS==='web'?null:BackHandler.addEventListener('hardwareBackPress',()=>{close();return true;});
  const sub=AppState.addEventListener('change',state=>{if(state!=='active')close();});
  const hidden=()=>{if(typeof document!=='undefined'&&document.visibilityState==='hidden')close();};
  const key=(event:KeyboardEvent)=>{if(event.key==='Escape'&&!event.isComposing){event.preventDefault();close();}};
  if(Platform.OS==='web'&&typeof document!=='undefined'){document.addEventListener('visibilitychange',hidden);document.addEventListener('keydown',key,true);}
  return()=>{mounted.current=false;back?.remove();sub.remove();if(Platform.OS==='web'&&typeof document!=='undefined'){document.removeEventListener('visibilitychange',hidden);document.removeEventListener('keydown',key,true);}};
 },[]);
 const change=async(run:()=>void)=>{
  if(lock.current||live.current.stale||invalid||closed.current)return;
  lock.current=true;setBusy(true);
  try{
   const ok=await live.current.onVerify();
   if(!mounted.current||closed.current)return;
   if(!ok||live.current.stale){setInvalid(true);return;}
   run();scroll.current?.scrollTo({y:0,animated:false});
  }catch{if(mounted.current&&!closed.current)setInvalid(true);}
  finally{lock.current=false;if(mounted.current&&!closed.current)setBusy(false);}
 };
 const record=candidates.find(card=>card.id===selected);
 const namedResult=record&&request.kind!=='all'?namedCardNotes(record,day,request,basis):null;
 const allResult=all?recapCardNotes(candidates,day,window,basis):null;
 const notes=all?allResult?.notes.filter(row=>kindFilter==='all'||row.kind===kindFilter).map(row=>({key:JSON.stringify([row.cardId,row.noteId]),date:row.day,recordedOn:row.recordedOn,reportedStudyMinutes:row.reportedStudyMinutes,note:row.note,source:row}))??[]:namedResult?.notes.map(row=>({key:row.id,date:row.date,recordedOn:row.recordedOn,reportedStudyMinutes:row.reportedStudyMinutes,note:row.note,source:undefined}))??[];
 const range=namedNotesRange(day,window),pages=Math.max(1,Math.ceil(notes.length/PAGE_SIZE)),choicePages=Math.max(1,Math.ceil(candidates.length/PAGE_SIZE));
 const unavailable=stale||invalid||!range||(all?!allResult:!!record&&!namedResult);
 const button=(label:string,run:()=>void,disabled=false,primary=false)=><Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled}} disabled={disabled} onPress={run} style={({pressed})=>[primary?s.primary:s.button,disabled&&s.disabled,pressed&&buttons.pressed]}><Text style={primary?buttons.label:s.buttonLabel}>{label}</Text></Pressable>;
 const pageLabel=(n:number,total:number)=>'Page '+(n+1)+' of '+total;
 return <View style={s.root} testID={all?'all-card-notes-screen':'named-card-notes-screen'}>
  <BlueHourHeader title={all?'Progress notes':'Card notes'} back={{label:'Close card notes',visibleLabel:fromCards?'← Cards':'← Chat',onPress:close}}/>
  <ScrollView ref={scroll} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
   {unavailable?<View style={s.warning}><Text accessibilityRole="alert" style={s.warningTitle}>Saved notes changed</Text><Text style={s.copy}>{fromCards?'Close this review and reload Cards before opening it again.':'Close this review and reload Cards before asking again.'} No records were changed.</Text></View>:<>
    <View style={s.hero}><QuestArtBadge id={request.kind==='exam'?'cards':'plan'} tone={semantic.plan}/><View style={s.grow}><Text style={s.kicker}>{all?(fromCards?'CARDS · PRIVATE NOTES':'X · SAVED CARD NOTES'):'X · SAVED '+request.kind.toUpperCase()+' NOTES'}</Text><Text accessibilityRole="header" style={s.title}>{request.kind==='all'?'Your recorded progress':record?.title??request.title}</Text><Text style={s.meta}>{formatProjectDate(range.start)}{range.start!==range.end?' – '+formatProjectDate(range.end):''}</Text></View></View>
    {!all&&!candidates.length?<View style={s.paper}><Text style={s.heading}>No matching saved card</Text><Text style={s.copy}>Check the exact name and whether it is an exam or project in Cards. I haven’t guessed a different card.</Text></View>:!all&&!record?<View style={s.paper}>
      <Text accessibilityRole="header" style={s.heading}>Which saved card?</Text><Text style={s.copy}>More than one card has this name. Choose one to read its own notes.</Text>
      {candidates.slice(choicePage*PAGE_SIZE,(choicePage+1)*PAGE_SIZE).map((card,i)=><Pressable accessibilityRole="button" accessibilityLabel={'Choose saved card '+(choicePage*PAGE_SIZE+i+1)} key={card.id} disabled={busy} onPress={()=>void change(()=>{setSelected(card.id);setPage(0);})} style={({pressed})=>[s.choice,busy&&s.disabled,pressed&&buttons.pressed]}><Text style={s.heading}>{card.title}</Text><Text style={s.copy}>{card.archived?'Archived':card.completed?'Completed':'Active'} · {card.dueDate?formatProjectDate(card.dueDate):'No deadline'}</Text><Text style={s.meta}>{card.nextStep||'No next step saved'}</Text></Pressable>)}
      {choicePages>1&&<View style={s.pager}>{button('Previous cards',()=>void change(()=>setChoicePage(v=>v-1)),busy||choicePage===0)}<Text style={s.copy}>{pageLabel(choicePage,choicePages)}</Text>{button('Next cards',()=>void change(()=>setChoicePage(v=>v+1)),busy||choicePage+1>=choicePages)}</View>}
    </View>:(all?!!allResult:!!namedResult)&&<>
      <View style={s.paper}>
       <View style={s.metric}><View style={s.grow}><Text style={s.kicker}>{all?'ACROSS YOUR SAVED CARDS':record?.archived?'ARCHIVED CARD':record?.completed?'COMPLETED CARD':'PERSONAL PROGRESS'}</Text><Text accessibilityLiveRegion="polite" style={s.noteCount}>{notes.length} saved {notes.length===1?'note':'notes'}</Text></View>{!all&&candidates.length>1&&button('Choose another card',()=>void change(()=>{setSelected(null);setChoicePage(0);}),busy)}
        {fromCards&&all&&<Pressable ref={periodTrigger} accessibilityRole="button" accessibilityLabel="Change note period" accessibilityHint={periodLabel} accessibilityState={{expanded:periodOpen,disabled:busy}} aria-expanded={periodOpen} disabled={busy} onPress={()=>{setPeriodOpen(value=>!value);setFiltersOpen(false);}} style={({pressed})=>[s.button,busy&&s.disabled,pressed&&buttons.pressed]}><Text style={s.buttonLabel}>{periodLabel} {periodOpen?'↑':'↓'}</Text></Pressable>}
       </View>
       {fromCards&&all&&periodOpen&&<View style={s.periodControls}><Text style={s.kicker}>DATE RANGE</Text><FocusedSectionTabs sections={periods} selected={window} label="Progress note period" disabled={busy} paper wrap onSelect={next=>{if(next!==window)void change(()=>{setPeriod(next);setPage(0);setPeriodOpen(false);if(Platform.OS==='web')requestAnimationFrame(()=>{(periodTrigger.current as unknown as {focus?:(options:{preventScroll:boolean})=>void}|null)?.focus?.({preventScroll:true});});});}}/></View>}
       {fromCards&&all&&<Pressable accessibilityRole="button" accessibilityLabel="Filter notes" accessibilityHint={(cardKinds.find(item=>item.id===kindFilter)?.label??'All cards')+' · '+(basis==='dated'?'Note date':'Date entered')} accessibilityState={{expanded:filtersOpen,disabled:busy}} aria-expanded={filtersOpen} disabled={busy} onPress={()=>{setFiltersOpen(value=>!value);setPeriodOpen(false);}} style={({pressed})=>[s.filterSummary,busy&&s.disabled,pressed&&buttons.pressed]}><Text style={s.filterLabel}>{cardKinds.find(item=>item.id===kindFilter)?.label} · {basis==='dated'?'Note date':'Date entered'}</Text><Text style={s.filterLabel}>{filtersOpen?'↑':'↓'}</Text></Pressable>}
       {all&&(!fromCards||filtersOpen)&&<FocusedSectionTabs sections={cardKinds} selected={kindFilter} label="Filter card note sources" disabled={busy} paper onSelect={next=>{if(next!==kindFilter)void change(()=>{setKindFilter(next);setPage(0);});}}/>}
       {(!fromCards||filtersOpen)&&<FocusedSectionTabs sections={basisTabs} selected={basis} label="Choose note date basis" disabled={busy} paper onSelect={next=>{if(next!==basis)void change(()=>{setBasis(next);setPage(0);});}}/>}
       <Text style={s.copy}>{fromCards&&!filtersOpen?'Private authored notes only. No study or task credit.':(basis==='dated'?'Grouped by the date you chose for the note.':'Grouped by the date you actually entered it.')+' Only your authored notes. No measured study time or completed task is inferred.'}</Text>
      </View>
      {!notes.length?<View style={s.paper}><Text accessibilityRole="header" style={s.heading}>No saved notes in this period</Text><Text style={s.copy}>That doesn’t mean you did nothing.</Text></View>:<View style={s.paper}>
       <Text style={s.kicker}>SAVED NOTES · {pageLabel(page,pages).toUpperCase()}</Text>
       {notes.slice(page*PAGE_SIZE,(page+1)*PAGE_SIZE).map(note=><View key={note.key} style={s.note}>{note.source&&<View style={s.source}><Text style={s.heading}>{note.source.title}</Text><Text style={s.meta}>{note.source.kind==='exam'?'Exam':'Project'} · {note.source.archived?'Archived':note.source.completed?'Completed':'Active'} · {note.source.dueDate?'Due '+formatProjectDate(note.source.dueDate):'No deadline'}</Text></View>}<Text style={s.date}>{formatProjectDate(note.date)}</Text>{!!note.recordedOn&&<Text style={s.meta}>Entered {formatProjectDate(note.recordedOn)}</Text>}<Text selectable style={s.noteText}>{note.note}</Text>{note.reportedStudyMinutes!==undefined&&<Text style={s.meta}>{note.reportedStudyMinutes} min self-reported study · separate from checked study and timers</Text>}</View>)}
       {pages>1&&<View style={s.pager}>{button('Previous notes',()=>void change(()=>setPage(v=>v-1)),busy||page===0)}<Text style={s.copy}>{pageLabel(page,pages)}</Text>{button('Next notes',()=>void change(()=>setPage(v=>v+1)),busy||page+1>=pages)}</View>}
      </View>}
    </>}
    <Text style={s.footerCopy}>A private, read-only view of your saved notes. Note text stays out of chat history. Nothing is sent to AI or credited as a reward.</Text>
   </>}
  </ScrollView>
  <View style={s.dock}>{button(fromCards?'Back to Cards':'Back to Chat',close,false,true)}</View>
 </View>;
}
const styles=StyleSheet.create({
 filterSummary:{minHeight:44,paddingHorizontal:9,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8,borderWidth:1,borderRadius:8,borderColor:semantic.care.border,backgroundColor:semantic.care.surface},filterLabel:{color:semantic.care.ink,fontSize:13,fontWeight:'800'},periodControls:{gap:5,paddingBottom:8,borderBottomWidth:1,borderBottomColor:blue.paperBorder},root:{flex:1,minHeight:0,backgroundColor:blue.night},content:{padding:12,gap:10,paddingBottom:18},hero:{padding:11,gap:9,flexDirection:'row',alignItems:'center',backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderWidth:1,borderRadius:10},grow:{flex:1,minWidth:0,gap:3},kicker:{color:semantic.plan.ink,fontSize:10,letterSpacing:.6,fontWeight:'800'},title:{color:semantic.plan.ink,fontSize:21,lineHeight:26,fontWeight:'800'},meta:{color:blue.secondary,fontSize:12,lineHeight:18},paper:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:10,padding:11,gap:8},metric:{flexDirection:'row',alignItems:'center',gap:7},noteCount:{color:semantic.care.ink,fontSize:24,lineHeight:29,fontWeight:'800'},heading:{color:blue.ink,fontSize:15,lineHeight:20,fontWeight:'800'},copy:{color:blue.ink,fontSize:13,lineHeight:19},note:{padding:9,borderTopWidth:1,borderColor:blue.paperBorder,gap:4},date:{color:semantic.plan.ink,fontSize:13,fontWeight:'800'},source:{gap:2,padding:7,borderRadius:6,backgroundColor:semantic.care.surface},noteText:{color:blue.ink,fontSize:15,lineHeight:22},choice:{minHeight:56,padding:10,gap:3,backgroundColor:semantic.care.surface,borderColor:semantic.care.border,borderWidth:1,borderRadius:8},pager:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',justifyContent:'space-between',gap:5},button:{...art.tile,minHeight:44,justifyContent:'center',paddingHorizontal:7},buttonLabel:{...art.label,fontSize:12,textAlign:'center'},primary:{...art.primary,minHeight:46,alignItems:'center',justifyContent:'center',padding:8},disabled:{opacity:.55},warning:{padding:12,gap:6,backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border,borderWidth:1,borderRadius:9},warningTitle:{fontSize:17,fontWeight:'800',color:semantic.pending.ink},footerCopy:{color:blue.cream,fontSize:12,lineHeight:18},dock:{padding:10,borderTopWidth:1,borderColor:blue.paperBorder,backgroundColor:blue.paper}
});
