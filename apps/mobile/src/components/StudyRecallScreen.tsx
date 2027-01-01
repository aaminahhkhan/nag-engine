import {useCallback,useEffect,useLayoutEffect,useRef,useState} from 'react';
import {BackHandler,Platform,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {applyStudyRecallRound,applyNamedRecallRound,verifyNamedRecallSeed,formatProjectDate,profileDayKey,studySessionClock,verifyStudyRecallSeed,type RevisionRound,type StudyRecallSeed,type NamedRecallSeed} from '@foundation/core';
import type {useProjectCards} from '../lib/useProjectCards';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttonArt} from '../theme/blueHourButtons';
import BlueHourHeader from './BlueHourHeader';
import RevisionPractice from './RevisionPractice';
import {ProjectDraftContext} from './ProjectDraftGuard';

/** Exact linked chapter practice. Reuses the existing recall library/round;
 * no editor, other chapter, automatic grade, study credit or reward. */
export default function StudyRecallScreen({projects,today,seed,onBack,registerLeave}:{
 projects:ReturnType<typeof useProjectCards>;today:string;seed?:StudyRecallSeed|NamedRecallSeed;onBack:()=>void;registerLeave:(guard:((next:()=>void)=>boolean)|null)=>void;
}){
 const styles=usePaletteStyles(paletteStyles),art=usePaletteStyles(paletteButtons);
 const {cards,ready,saving,error,write,verifyCurrent,ownerId,timeZone}=projects;
 const [source,setSource]=useState(seed),[checked,setChecked]=useState(false),[failed,setFailed]=useState(false),[earlyApproved,setEarlyApproved]=useState(false);
 const [leaving,setLeaving]=useState<(()=>void)|null>(null),[drafts,setDrafts]=useState<ReadonlySet<symbol>>(()=>new Set());
 const scope=useRef({ownerId,today,timeZone,cards,ready,source,checked,earlyApproved});scope.current={ownerId,today,timeZone,cards,ready,source,checked,earlyApproved};
 const live=useRef(true),lock=useRef(false);
 useEffect(()=>{live.current=true;return()=>{live.current=false;};},[]);
 const named=!!source&&'kind'in source;
 const verify=(seed:typeof source,owner:string,day:string,zone:string,records:typeof cards)=>seed&&'kind'in seed?verifyNamedRecallSeed(seed,owner,day,zone,records):verifyStudyRecallSeed(seed,owner,day,zone,records);
 const current=ready?verify(source,ownerId,today,timeZone,cards):null;
 const guard=()=>{const s=scope.current;return live.current&&s.ownerId===ownerId&&s.today===today&&s.timeZone===timeZone&&profileDayKey(new Date(),timeZone)===today;};
 useEffect(()=>{
   if(checked||failed||!ready||saving||!source)return;
   let alive=true;
   const validate=async()=>{
    if(!current||!guard()){if(alive)setFailed(true);return;}
    const ok=await verifyCurrent(cards);
    if(!alive||!live.current)return;
    const p=scope.current;
    if(!ok||!guard()||!verify(source,p.ownerId,p.today,p.timeZone,p.cards)){setFailed(true);return;}
    setChecked(true);
   };
   void validate();return()=>{alive=false;};
 },[ready,saving,source,checked,failed,cards,ownerId,today,timeZone,verifyCurrent]);
 const register=useCallback((id:symbol,value:boolean)=>setDrafts(before=>{if(before.has(id)===value)return before;const next=new Set(before);if(value)next.add(id);else next.delete(id);return next;}),[]);
 useLayoutEffect(()=>{registerLeave(next=>{if(saving||lock.current)return true;if(!drafts.size)return false;setLeaving(()=>next);return true;});return()=>registerLeave(null);},[registerLeave,saving,drafts]);
 const back=()=>{if(saving||lock.current)return;if(leaving){setLeaving(null);return;}onBack();};
 useEffect(()=>{if(Platform.OS==='web')return;const sub=BackHandler.addEventListener('hardwareBackPress',()=>{back();return true;});return()=>sub.remove();},[saving,leaving,drafts,onBack]);
 const log=async(round:RevisionRound)=>{
   if(!source||!checked||!current||!guard()||saving||lock.current)return {ok:false,error:'The saved study block or calendar changed. Reopen it from Agenda.'};
   const original=source,early=earlyApproved;
   lock.current=true;
   try{
     let replacement:StudyRecallSeed|NamedRecallSeed|undefined,blocker='';
     const stillCurrent=()=>guard()&&scope.current.source===original&&scope.current.checked&&scope.current.earlyApproved===early;
     const ok=await write(before=>{
       if(!stillCurrent())return before;
       const result='kind'in original?applyNamedRecallRound(before,original,round,ownerId,today,timeZone):applyStudyRecallRound(before,original,round,ownerId,today,timeZone,early);
       if('error'in result){blocker=result.error;return before;}
       replacement=result.seed;return result.cards;
     },stillCurrent);
     if(ok&&replacement&&live.current){setSource(replacement);return {ok:true};}
     return {ok:false,error:blocker||'Could not confirm the saved recall result. Reload the study block before trying again.'};
   }finally{lock.current=false;}
 };
 const action=(label:string,onPress:()=>void,primary=false)=><Pressable accessibilityRole="button" accessibilityLabel={label} disabled={saving} onPress={onPress} style={[styles.action,primary?art.primary:art.tile,saving&&styles.disabled]}><Text style={art.label}>{label}</Text></Pressable>;
 const isFuture=!!source&&!('kind'in source)&&source.session.day>today;
 const showPractice=checked&&!!source&&(!isFuture||earlyApproved);
 return <ProjectDraftContext.Provider value={register}><View style={styles.root} testID="study-recall-screen">
   <BlueHourHeader title={named?"Chapter quiz":"Chapter recall"} back={{label:named?'Back to Chat':'Back to Agenda',visibleLabel:named?'Chat':'Agenda',onPress:back,disabled:saving||!!leaving}}/>
   {leaving?<View style={styles.message}><Text accessibilityRole="header" style={styles.heading}>Leave this recall review?</Text><Text style={styles.copy}>{named?'Your unsaved practice will not be recorded. Your saved questions stay as they are.':'Your unsaved practice will not be recorded. The booked study block stays as it is.'}</Text>{action('Keep practising',()=>setLeaving(null),true)}{action('Leave without saving',()=>{setLeaving(null);leaving();})}</View>:null}
   <ScrollView style={[styles.scroll,leaving&&styles.hidden]} pointerEvents={leaving?'none':'auto'} accessibilityElementsHidden={!!leaving} importantForAccessibility={leaving?'no-hide-descendants':'auto'} aria-hidden={!!leaving} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
    {!source||failed||checked&&!current&&!saving?<View style={styles.message}><Text accessibilityRole="header" style={styles.heading}>{named?'Reopen the saved chapter quiz':'Reopen the saved study block'}</Text><Text style={styles.copy}>{error||'The account, date, study block or recall questions changed. No unsaved result was recorded.'}</Text>{action(named?'Return to Chat':'Return to study agenda',onBack,true)}</View>:!checked?<View style={styles.message}><Text style={styles.copy}>{error||'Checking your saved chapter and recall questions…'}</Text>{!!error&&action(named?'Return to Chat':'Return to study agenda',onBack)}</View>:null}
    {checked&&source&&current&&'kind'in source&&<View style={[styles.message,styles.planned]} testID="named-recall-source"><Text style={[styles.kicker,styles.planInk]}>{source.original.title}</Text><Text accessibilityRole="header" style={[styles.heading,styles.planInk]}>{source.syllabusChapters[0].subject}</Text><Text style={[styles.copy,styles.planInk]}>{source.syllabusChapters.map(c=>c.title).join(' · ')}</Text><Text style={[styles.copy,styles.planInk]}>Saved questions only. No study credit or rewards.</Text>{source.syllabusChapters.some(c=>!source.questions.some(q=>q.chapterId===c.id))&&<Text style={[styles.copy,styles.planInk]}>No authored questions for: {source.syllabusChapters.filter(c=>!source.questions.some(q=>q.chapterId===c.id)).map(c=>c.title).join(', ')}</Text>}</View>}
    {checked&&source&&current&&!('kind'in source)&&<View style={[styles.message,styles.planned]} testID="study-recall-source"><Text style={[styles.kicker,styles.planInk]}>{source.original.title}</Text><Text accessibilityRole="header" style={[styles.heading,styles.planInk]}>{source.chapter.title}</Text><Text style={[styles.copy,styles.planInk]}>{formatProjectDate(source.session.day)} · {studySessionClock(source.session)??'Untimed'} · {source.session.minutes} min planned</Text><Text style={[styles.copy,styles.planInk]}>{source.questions.length} {source.questions.length===1?'question':'questions'} due by {formatProjectDate(source.targetDay)}. A recall result does not mark the block studied or earn rewards.</Text></View>}
    {checked&&source&&current&&!('kind'in source)&&isFuture&&!earlyApproved&&<View style={[styles.message,styles.early]} testID="study-recall-early"><Text accessibilityRole="header" style={[styles.heading,styles.earlyInk]}>Practise before the booked day?</Text><Text style={[styles.copy,styles.earlyInk]}>This block is planned for {formatProjectDate(source.session.day)}. If you choose early practice, results are recorded today. Cards not yet due keep their saved review dates.</Text>{action('Practise early',()=>setEarlyApproved(true),true)}{action('Keep my study plan',onBack)}</View>}
    {showPractice&&source&&<RevisionPractice questions={source.questions} chapters={'kind'in source?source.syllabusChapters:[source.chapter]} today={today} timeZone={timeZone} initialOpen namedScope={'kind'in source} studyDate={'kind'in source?undefined:source.targetDay} forecastStale={!current&&!saving} saving={saving||!current} verifyRetry={async()=>guard()&&!!current&&await verifyCurrent(cards)&&guard()&&scope.current.source===source} onLogResult={log} onChange={async()=>({ok:false,error:'Edit recall questions from the full exam card.'})}/>}
   </ScrollView>
 </View></ProjectDraftContext.Provider>;
}
const styles=StyleSheet.create({root:{flex:1,minHeight:0,backgroundColor:blue.night},scroll:{flex:1,minHeight:0},hidden:{display:'none'},content:{padding:12,gap:12,paddingBottom:28},message:{backgroundColor:blue.tile,borderColor:blue.tileBorder,borderWidth:1,borderRadius:9,padding:12,gap:8},planned:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border},planInk:{color:semantic.plan.ink},early:{backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border},earlyInk:{color:semantic.pending.ink},heading:{color:blue.cream,fontSize:19,fontWeight:'800'},kicker:{fontSize:12,fontWeight:'800',letterSpacing:.6},copy:{color:blue.cream,fontSize:14,lineHeight:20},action:{minHeight:44,alignItems:'center',justifyContent:'center',padding:8},disabled:{opacity:.5}});
const paletteStyles=styles,paletteButtons=buttonArt;
