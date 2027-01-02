import {useEffect,useRef,useState,type ComponentRef} from 'react';
import {BackHandler,Platform,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import BlueHourHeader from './BlueHourHeader';
import QuestArtBadge from './QuestArtBadge';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import {canSaveArchive,saveReviewedLocalFile} from '../lib/archiveFile';
import {GuestCopyWaitingError,type GuestCopyReview,type GuestPlannerState} from '../lib/useGuestPlanner';

export default function GuestPlanCopyScreen({guest,onBack}:{guest:GuestPlannerState;onBack:()=>void}){
 const [review,setReview]=useState<GuestCopyReview|null>(null),[include,setInclude]=useState(false),[problem,setProblem]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[page,setPage]=useState(0);
 const [revision,setRevision]=useState(guest.loadRevision);
 const mounted=useRef(true),saving=useRef(false),initialPrepared=useRef(false),scroll=useRef<ComponentRef<typeof ScrollView>>(null);
 const current=useRef({guest,review});current.current={guest,review};
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;}},[]);
 const prepare=(selected:boolean,initial=false)=>{
  if(saving.current||guest.loading||guest.saving)return;
  try{
   const next=guest.prepareCopy(selected);
   initialPrepared.current=true;
   setInclude(selected);setProblem('');setNotice('');setReview(next);setPage(0);setRevision(guest.loadRevision);
  }catch(e){
   if(initial&&e instanceof GuestCopyWaitingError)return;
   initialPrepared.current=true;
   setInclude(selected);setNotice('');setReview(null);setPage(0);
   setProblem(e instanceof Error?e.message:'Could not read this local plan.');
  }
 };
 // The first requested review can wait for an in-flight local load/write.
 // After the first snapshot (or permanent refusal), never silently replace
 // reviewed bytes on a subsequent refresh or peer change.
 useEffect(()=>{
  if(!initialPrepared.current&&guest.ready&&guest.guestMode&&!guest.damaged&&!guest.loading&&!guest.saving)prepare(false,true);
 },[guest.ready,guest.guestMode,guest.damaged,guest.loading,guest.saving,guest.loadRevision,guest.prepareCopy]);
 const goBack=()=>{if(!saving.current)onBack();};
 useEffect(()=>{if(Platform.OS==='web')return;const sub=BackHandler.addEventListener('hardwareBackPress',()=>{goBack();return true;});return()=>sub.remove();});
 const waiting=!initialPrepared.current&&guest.guestMode&&!guest.damaged;
 const stale=!guest.ready||!guest.guestMode||guest.loading||guest.damaged||guest.saving||revision!==guest.loadRevision;
 const lines=review?.copy.text.trimEnd().split('\n')??[],pages=Math.max(1,Math.ceil(lines.length/18));
 const hasItems=!!review&&(review.copy.localCount+review.copy.importedCount>0);
 const save=async()=>{
  if(!review||saving.current||stale||!hasItems||!canSaveArchive)return;
  const exact=review;saving.current=true;setBusy(true);setProblem('');setNotice('');
  try{
   const guard=async()=>{
    if(!mounted.current||current.current.review!==exact||!await current.current.guest.verifyCopy(exact)||!mounted.current||current.current.review!==exact)
      throw Error('The saved local plan changed. Review a fresh copy before saving.');
   };
   const result=await saveReviewedLocalFile(exact.copy.text,exact.copy.filename,'text/plain',guard);
   if(mounted.current)setNotice(result==='saved'?'Copy saved in your chosen folder.':result==='download-started'?'Download started. Keep the file somewhere private.':'No file saved. Your local plan is unchanged.');
  }catch(e){if(mounted.current)setProblem(e instanceof Error?e.message:'Could not save this local plan.');}
  finally{saving.current=false;if(mounted.current)setBusy(false);}
 };
 const button=(label:string,onPress:()=>void,disabled=false,primary=false)=><Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled}} disabled={disabled} onPress={onPress} style={({pressed})=>[primary?s.primary:s.button,disabled&&s.disabled,pressed&&art.pressed]}><Text style={primary?art.label:s.label}>{label}</Text></Pressable>;
 const move=(next:number)=>{setPage(next);scroll.current?.scrollTo({y:0,animated:false});};
 return <View style={s.root} testID="guest-copy-screen">
  <BlueHourHeader title="Private copy" back={{label:'Back to offline plan',visibleLabel:'← Plan',onPress:goBack,disabled:busy}}/>
  <ScrollView ref={scroll} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
   <View style={s.intro}><QuestArtBadge id="cards" tone={semantic.plan}/><View style={s.grow}><Text accessibilityRole="header" style={s.title}>Keep your offline plan</Text><Text style={s.copy}>Save a readable text file. No account or upload required.</Text></View></View>
   {(guest.importArchive.length>0||include)&&<Pressable accessibilityRole="checkbox" accessibilityLabel="Include imported originals" accessibilityState={{checked:include,disabled:busy||waiting||stale}} aria-checked={include} disabled={busy||waiting||stale} onPress={()=>prepare(!include)} style={[s.option,include&&s.selected]}><Text style={s.check}>{include?'✓':'□'}</Text><View style={s.grow}><Text style={s.optionTitle}>Include imported originals</Text><Text style={s.copy}>{guest.importArchive.length} local archived {guest.importArchive.length===1?'task':'tasks'} · no account data</Text></View></Pressable>}
   {waiting&&<View style={s.paper}><Text accessibilityLiveRegion="polite" style={s.copy}>Preparing the saved local plan…</Text></View>}
   {stale&&!waiting?<View style={s.warning}><Text accessibilityRole="alert" style={s.copy}>The local plan changed or is unavailable. Review the current saved copy.</Text>{button('Review current local plan',()=>prepare(include),busy||!guest.ready||!guest.guestMode||guest.loading||guest.saving||guest.damaged)}</View>:null}
   {!!problem&&<View style={s.warning}><Text accessibilityRole="alert" style={s.copy}>{problem}</Text>{!stale&&button('Review current local plan',()=>prepare(include),busy||!guest.ready||!guest.guestMode||guest.loading||guest.saving||guest.damaged)}</View>}
   {!!notice&&<Text accessibilityLiveRegion="polite" style={s.notice}>{notice}</Text>}
   {!!review&&!stale&&!waiting&&<View style={s.paper}>
    <Text style={s.kicker}>EXACT TEXT REVIEW · PAGE {page+1}/{pages}</Text>
    <Text accessibilityRole="header" style={s.title}>{review.copy.localCount} local · {review.copy.importedCount} imported</Text>
    <Text style={s.copy}>{review.copy.datedChecks} dated local {review.copy.datedChecks===1?'check':'checks'} · {review.copy.pendingCount} awaiting import confirmation</Text>
    <View style={s.preview} testID="guest-copy-preview"><Text selectable style={s.previewText}>{lines.slice(page*18,(page+1)*18).join('\n')}</Text></View>
    <View style={s.pageRow}>{button('Previous page',()=>move(page-1),busy||page===0)}<Text style={s.copy}>Page {page+1}/{pages}</Text>{button('Next page',()=>move(page+1),busy||page+1>=pages)}</View>
   </View>}
   <Text style={s.caption}>Your tasks and checkmarks stay unchanged. This is a personal record, not a restorable app backup. Text may contain private task names.</Text>
  </ScrollView>
  <View style={s.dock}>{button(busy?'Saving private copy…':'Save private text file',()=>void save(),busy||waiting||stale||!hasItems||!canSaveArchive,true)}<Text style={s.dockNote}>Keep the text file private.</Text>{!canSaveArchive&&<Text style={s.dockNote}>File saving is available on Android and the web in this build.</Text>}</View>
 </View>;
}
const s=StyleSheet.create({
 root:{flex:1,backgroundColor:blue.night},content:{padding:12,gap:10,paddingBottom:16},intro:{flexDirection:'row',alignItems:'center',gap:9,backgroundColor:semantic.care.surface,borderColor:semantic.care.border,borderWidth:1,borderRadius:9,padding:10},grow:{flex:1,minWidth:0,gap:3},
 title:{fontSize:18,lineHeight:23,fontWeight:'800',color:semantic.plan.ink},copy:{fontSize:13,lineHeight:18,color:blue.ink},option:{flexDirection:'row',gap:8,alignItems:'center',minHeight:52,backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:8,padding:10},selected:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.ink},check:{fontSize:23,fontWeight:'800',color:semantic.plan.ink},optionTitle:{fontSize:14,fontWeight:'800',color:blue.ink},
 paper:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:10,padding:10,gap:7},kicker:{fontSize:10,letterSpacing:.6,fontWeight:'800',color:semantic.plan.ink},preview:{backgroundColor:'#fffaf0',borderWidth:1,borderColor:blue.paperBorder,borderRadius:7,padding:9},previewText:{color:blue.ink,fontSize:13,lineHeight:19},pageRow:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',justifyContent:'space-between',gap:4},
 button:{...art.tile,minHeight:44,justifyContent:'center',alignItems:'center',paddingHorizontal:7},label:{...art.label,fontSize:12,textAlign:'center'},primary:{...art.primary,minHeight:46,justifyContent:'center',alignItems:'center',padding:9},disabled:{opacity:.5},dock:{padding:10,gap:5,backgroundColor:blue.paper,borderTopWidth:1,borderColor:blue.paperBorder},
 dockNote:{fontSize:11,textAlign:'center',color:blue.secondary},warning:{backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border,borderWidth:1,borderRadius:7,padding:8,gap:6},notice:{backgroundColor:semantic.care.surface,color:semantic.care.ink,padding:9,borderRadius:8,fontWeight:'700'},caption:{fontSize:12,lineHeight:17,color:blue.paper,padding:3},
});
