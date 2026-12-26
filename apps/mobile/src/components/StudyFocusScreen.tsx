import {useCallback,useEffect,useLayoutEffect,useRef,useState} from 'react';
import {BackHandler,Platform,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {applyFocusLogReview,formatProjectDate,profileDayKey,studySessionClock,updateCardFocus,verifyStudyFocusSeed,type FocusAction,type FocusLogReview,type StudyFocusSeed} from '@foundation/core';
import type {useProjectCards} from '../lib/useProjectCards';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttonArt} from '../theme/blueHourButtons';
import BlueHourHeader from './BlueHourHeader';
import CardFocusTimer from './CardFocusTimer';
import {ProjectDraftContext} from './ProjectDraftGuard';

/** The Agenda handoff is a preview of a particular owned study block, not
 * permission to start or mark it. Saved local timers resume after reload. */
export default function StudyFocusScreen({projects,today,seed,onBack,onOpenCard,registerLeave}:{
 projects:ReturnType<typeof useProjectCards>;today:string;seed?:StudyFocusSeed;onBack:()=>void;onOpenCard:(id:string)=>void;registerLeave:(guard:((next:()=>void)=>boolean)|null)=>void;
}){
 const styles=usePaletteStyles(paletteStyles),art=usePaletteStyles(paletteButtons);
 const {cards,ready,saving,error,retryLoad,write,ownerId,timeZone}=projects;
 const [notice,setNotice]=useState(''),[useSaved,setUseSaved]=useState(false),[leaving,setLeaving]=useState<(()=>void)|null>(null),[drafts,setDrafts]=useState<ReadonlySet<symbol>>(()=>new Set());
 const scope=useRef({ownerId,today,timeZone});scope.current={ownerId,today,timeZone};
 const validated=ready&&!useSaved?verifyStudyFocusSeed(seed,ownerId,today,timeZone,cards):null;
 const active=ready?cards.find(c=>!!c.focusSession):undefined;
 const activeTarget=active?.focusSession?.studyTarget;
 const matchesActive=!!seed&&!!activeTarget&&active?.id===seed.cardId&&activeTarget.id===seed.target.id;
 const selected=notice?undefined:active&&(useSaved||!seed||matchesActive)&&activeTarget?active:validated??undefined;
 const conflict=!!active&&(!selected||selected.id!==active.id||!activeTarget||!!seed&&!useSaved&&!matchesActive);
 const planned=selected&&!active?seed?.target:undefined;
 const target=selected?.focusSession?.studyTarget??planned;
 const guard=()=>scope.current.ownerId===ownerId&&scope.current.timeZone===timeZone&&scope.current.today===today&&profileDayKey(new Date(),timeZone)===today;
 const register=useCallback((id:symbol,value:boolean)=>setDrafts(before=>{if(before.has(id)===value)return before;const next=new Set(before);if(value)next.add(id);else next.delete(id);return next;}),[]);
 useLayoutEffect(()=>{registerLeave(next=>{if(saving)return true;if(!drafts.size)return false;setLeaving(()=>next);return true;});return()=>registerLeave(null);},[registerLeave,saving,drafts]);
 const goBack=()=>{if(saving)return;if(leaving){setLeaving(null);return;}onBack();};
 useEffect(()=>{if(Platform.OS==='web')return;const sub=BackHandler.addEventListener('hardwareBackPress',()=>{goBack();return true;});return()=>sub.remove();},[saving,leaving,drafts,onBack]);
 const act=async(action:FocusAction)=>{
   if(!selected||conflict||saving||!guard())return false;
   let changed=false;
   const allowed=()=>guard();
   const ok=await write(existing=>{
     if(action.kind==='start-study'&&(!seed||!verifyStudyFocusSeed(seed,ownerId,today,timeZone,existing)||JSON.stringify(action.target)!==JSON.stringify(seed.target)))return existing;
     if(action.kind==='start')return existing;
     const next=updateCardFocus(existing,selected.id,action,today,Date.now());changed=next!==existing;return next;
   },allowed);
   return ok&&changed;
 };
 const log=async(review:FocusLogReview)=>{
   if(!selected||conflict||saving||!guard())return {ok:false,error:'The profile calendar changed. Reopen the saved timer.'};
   let changed=false,blocker='';
   const ok=await write(existing=>{const result=applyFocusLogReview(existing,review,today,timeZone,Date.now());if('error'in result){blocker=result.error;return existing;}changed=result.cards!==existing;return result.cards;},guard);
   if(ok&&changed)setNotice(review.credit.kind==='planned'?'Focus session saved. The reviewed study block is marked studied.':review.credit.kind==='new'?'Focus session saved. Separate study time was recorded.':'Focus session saved as a private note. No study block was changed.');
   return {ok:ok&&changed,error:blocker||(!ok?'Could not confirm the local save. Reopen the saved timer before trying again.':undefined)};
 };
 const action=(label:string,onPress:()=>void,primary=false)=><Pressable accessibilityRole="button" disabled={saving} onPress={onPress} style={[styles.action,primary?art.primary:art.tile,saving&&styles.disabled]}><Text style={art.label}>{label}</Text></Pressable>;
 return <ProjectDraftContext.Provider value={register}><View style={styles.root} testID="study-focus-screen">
   <BlueHourHeader title="Study focus" back={{label:'Back to Agenda',visibleLabel:'Agenda',onPress:goBack,disabled:saving||!!leaving}}/>
   {leaving?<View style={styles.message}><Text accessibilityRole="header" style={styles.heading}>Leave this focus review?</Text><Text style={styles.copy}>The saved timer remains. Unsaved study credit will not be recorded.</Text>{action('Keep reviewing',()=>setLeaving(null),true)}{action('Leave review',()=>{setLeaving(null);leaving();})}</View>:null}
   <ScrollView style={[styles.scroll,leaving&&styles.hidden]} pointerEvents={leaving?'none':'auto'} accessibilityElementsHidden={!!leaving} importantForAccessibility={leaving?'no-hide-descendants':'auto'} aria-hidden={!!leaving} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
   {!ready?<View style={styles.message}><Text style={styles.copy}>{error||'Opening saved study plans…'}</Text>{!!error&&action('Retry study plans',retryLoad)}</View>:notice?<View style={[styles.message,styles.saved]} testID="study-focus-saved"><Text accessibilityRole="header" style={[styles.heading,styles.savedInk]}>Focus saved</Text><Text accessibilityLiveRegion="polite" style={[styles.copy,styles.savedInk]}>{notice}</Text><Text style={[styles.copy,styles.savedInk]}>No XP or Coins were awarded by this local timer.</Text>{action('Return to study agenda',onBack,true)}</View>:conflict?<View style={styles.message}><Text accessibilityRole="header" style={styles.heading}>A focus timer is already open</Text><Text style={styles.copy}>{active?.title}. Finish or discard that session before starting another.</Text>{activeTarget?action('Open saved study timer',()=>setUseSaved(true),true):active?action('Open active card',()=>onOpenCard(active.id),true):null}</View>:selected&&target?<>
    <View style={[styles.message,styles.planned]}><Text accessibilityRole="header" style={[styles.heading,styles.planInk]}>{selected.title}</Text><Text style={[styles.copy,styles.planInk]}>{target.minutes} min planned</Text><Text style={[styles.copy,styles.planInk]}>{formatProjectDate(target.day)}{studySessionClock(target)?' · '+studySessionClock(target):' · No scheduled time'}</Text></View>
    <CardFocusTimer card={selected} today={today} zone={timeZone} disabled={saving} anotherCardActive={false} plannedTarget={planned} focusedLayout onAction={act} onLog={log}/>
   </>:<View style={styles.message}><Text accessibilityRole="header" style={styles.heading}>{seed?'That study block changed':'No saved study timer'}</Text><Text style={styles.copy}>{seed?'Open the current block from Agenda. Nothing was started or marked studied.':'Choose today’s study block in Agenda to begin a local focus timer.'}</Text>{action('Return to study agenda',onBack,true)}</View>}
   </ScrollView>
 </View></ProjectDraftContext.Provider>;
}
const styles=StyleSheet.create({root:{flex:1,minHeight:0,backgroundColor:blue.night},scroll:{flex:1,minHeight:0},hidden:{display:'none'},content:{padding:12,gap:12,paddingBottom:28},message:{backgroundColor:blue.tile,borderColor:blue.tileBorder,borderWidth:1,borderRadius:9,padding:12,gap:8},saved:{backgroundColor:semantic.done.surface,borderColor:semantic.done.border},savedInk:{color:semantic.done.ink},planned:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border},planInk:{color:semantic.plan.ink},heading:{color:blue.cream,fontSize:19,fontWeight:'800'},copy:{color:blue.cream,fontSize:14,lineHeight:20},action:{minHeight:44,alignItems:'center',justifyContent:'center',padding:8},disabled:{opacity:.5}});
const paletteStyles=styles,paletteButtons=buttonArt;
