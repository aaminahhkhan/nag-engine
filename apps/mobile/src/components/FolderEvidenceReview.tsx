import {useProjectDraftGuard} from './ProjectDraftGuard';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {useEffect,useRef,useState,type ComponentRef} from 'react';
import {Platform,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {applyProjectFolderReview,profileDayKey,reviewProjectFolder,
 type FolderReview,type FolderReviewContext,type FolderReviewSelection,type FileClue} from '@foundation/core';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
import {StudyAction} from './StudySessionForm';
import FocusedSectionTabs from './FocusedSectionTabs';
import FolderMetadataPicker,{folderPickerAvailable} from './FolderMetadataPicker';
import {folderPickNotice,formatFileTimestamp,type FolderPickResult} from '../lib/folderMetadata';
import FolderTransferPanel,{folderTransferAvailable} from './FolderTransferPanel';
import DeviceFolderPairPanel from './DeviceFolderPairPanel';
import PairedFolderPanel,{pairedFolderAvailable} from './PairedFolderPanel';
import RememberedFolderPanel,{computerFolderSupported} from './RememberedFolderPanel';
import type {FolderTransfer} from '@foundation/core';
import type {useProjectCards} from '../lib/useProjectCards';

type Props={projects:ReturnType<typeof useProjectCards>;today:string;onClose:()=>void};
function same(a:FileClue|undefined,b:FileClue){return a?.name===b.name&&a.modifiedAt===b.modifiedAt;}
/** The native/desktop picker is explicitly invoked; only reviewed filenames
 * are saved through the existing guarded, account-local write. */
export default function FolderEvidenceReview({projects,today,onClose}:Props){
  const buttons=usePaletteStyles(paletteBase_buttons);
  const styles=usePaletteStyles(paletteBase_styles);

 const [transferOpen,setTransferOpen]=useState(false),[pairOpen,setPairOpen]=useState(false),[rememberOpen,setRememberOpen]=useState(false),[persistentOpen,setPersistentOpen]=useState(false);
 const [review,setReview]=useState<FolderReview|null>(null);
 const [section,setSection]=useState<'matches'|'attention'>('matches');
 const [selection,setSelection]=useState<FolderReviewSelection[]>([]),[status,setStatus]=useState(''),[busy,setBusy]=useState(false);
 useProjectDraftGuard(!!review);
 const context:FolderReviewContext={owner:projects.ownerId,day:today,zone:projects.timeZone};
 const latest=useRef({projects,context});latest.current={projects,context};
 const live=useRef(true),lock=useRef(false),scroll=useRef<ComponentRef<typeof ScrollView>>(null);
 const pickerScope=JSON.stringify([context.owner,context.day,context.zone,projects.cards.filter(c=>!c.completed).map(c=>[c.id,c.title,c.fileEvidence??null])]);
 useEffect(()=>{live.current=true;return()=>{live.current=false;};},[]);
 useEffect(()=>{setReview(null);setSelection([]);setStatus('');setTransferOpen(false);setPairOpen(false);setRememberOpen(false);setPersistentOpen(false);},[context.owner,context.day,context.zone]);
 const pickerAvailable=folderPickerAvailable();
 const available=projects.cards.filter(c=>!c.completed).length;
 const disabled=busy||projects.saving||!projects.ready;
 function reset(){setReview(null);setSelection([]);setStatus('');}
 function read(picked:FolderPickResult,transferredAt?:number){
  if(!live.current||lock.current||disabled)return;
  reset();
  if(picked.status!=='ok'){setStatus(folderPickNotice(picked.status));return;}
  const current=latest.current;
  const result=reviewProjectFolder(current.projects.cards,picked.files,current.context,Date.now(),transferredAt);
  if('error'in result){setStatus(result.error);return;}
  setSection(result.review.rows.some(row=>row.kind==='exact'||row.kind==='suggested')?'matches':'attention');
  setReview(result.review);
 }
 function importTransfer(snapshot:FolderTransfer){setTransferOpen(false);setPairOpen(false);setRememberOpen(false);setPersistentOpen(false);read({status:'ok',files:snapshot.files},snapshot.capturedAt);}
 function choose(cardId:string,file:FileClue){
  if(disabled)return;
  setSelection(before=>{
   const active=before.find(s=>s.cardId===cardId);
   const rest=before.filter(s=>s.cardId!==cardId);
   return same(active?.file,file)?rest:[...rest,{cardId,file}];
  });
 }
 function selectExact(){
  if(!review||disabled)return;
  setSelection(before=>{
   const exact=review.rows.filter(row=>row.kind==='exact').map(row=>({cardId:row.cardId,file:row.candidates[0]}));
   const ids=new Set(exact.map(s=>s.cardId));
   return [...before.filter(s=>!ids.has(s.cardId)),...exact];
  });
 }
 async function save(){
  if(!review||!selection.length||lock.current||disabled)return;
  const captured=review,selected=selection;
  const guard=()=>live.current&&latest.current.context.owner===captured.context.owner&&
   latest.current.context.day===captured.context.day&&latest.current.context.zone===captured.context.zone&&
   profileDayKey(new Date(),captured.context.zone)===captured.context.day;
  if(!guard()){reset();setStatus('The account or profile day changed. Choose the folder again.');return;}
  lock.current=true;setBusy(true);setStatus('');
  const outcome:{count?:number;error?:string}={};
  try{
   const ok=await latest.current.projects.write(before=>{
    const result=applyProjectFolderReview(before,captured,selected,latest.current.context,Date.now());
    if('error'in result){outcome.error=result.error;return before;}
    outcome.count=result.count;return result.cards;
   },guard);
   if(!live.current)return;
   if(!ok){setStatus('Could not save the selected clues. Nothing was overwritten. Reload if the cards changed.');return;}
   if(outcome.error||!outcome.count){reset();setStatus(outcome.error??'The reviewed folder could not be applied.');return;}
   const count=outcome.count;
   reset();setStatus('Saved '+count+' file clue'+(count===1?'':'s')+'. No card was marked complete.');
  }catch{if(live.current)setStatus('Could not save the selected clues. Try again.');}
  finally{lock.current=false;if(live.current)setBusy(false);}
 }
 const rowCounts=review?{
  exact:review.rows.filter(row=>row.kind==='exact').length,suggested:review.rows.filter(row=>row.kind==='suggested').length,
  other:review.rows.filter(row=>row.kind!=='exact'&&row.kind!=='suggested').length,
 }:null;
 const visibleRows=review?.rows.filter(row=>section==='matches'?(row.kind==='exact'||row.kind==='suggested'):(row.kind!=='exact'&&row.kind!=='suggested'))??[];
 return <View style={styles.root} testID="folder-evidence-review">
  <View style={styles.header}>
   <Text accessibilityRole="header" style={styles.heading}>{review?'Review before saving':transferOpen?'Transfer folder list':pairOpen?'Device transfer':rememberOpen?'Computer folder':persistentOpen?'Paired folder':'Check work in a folder'}</Text>
   <StudyAction label="Close folder review" disabled={disabled} onPress={onClose}/>
  </View>
  {review&&rowCounts&&<>
   <Text style={styles.summary}>{review.count} {review.transferredAt===undefined?'files selected':'transferred filenames'} · {rowCounts.exact} exact · {rowCounts.suggested} possible · {rowCounts.other} without a unique match</Text>
   {review.transferredAt!==undefined&&<Text style={styles.summary}>List dated {formatFileTimestamp(review.transferredAt,projects.timeZone)} · historical, not a live computer check.</Text>}
   <FocusedSectionTabs label="Folder review sections" selected={section} onSelect={id=>{setSection(id);scroll.current?.scrollTo({y:0,animated:false});}} disabled={disabled}
    sections={[{id:'matches',label:'Matches ('+(rowCounts.exact+rowCounts.suggested)+')',accessibleLabel:'Matches'},{id:'attention',label:'Needs attention ('+rowCounts.other+')',accessibleLabel:'Needs attention'}]}/>
  </>}
  <ScrollView ref={scroll} style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
   {!review&&transferOpen&&<FolderTransferPanel scope={pickerScope} zone={context.zone} disabled={disabled} onImport={importTransfer} onClose={()=>setTransferOpen(false)}/>}
   {!review&&pairOpen&&<DeviceFolderPairPanel owner={context.owner} scope={pickerScope} zone={context.zone} canReceive={available>0} disabled={disabled} onImport={importTransfer} onClose={()=>setPairOpen(false)}/>}
   {!review&&rememberOpen&&<RememberedFolderPanel owner={context.owner} scope={pickerScope+'|remembered-direct'} disabled={disabled} onResult={picked=>{setRememberOpen(false);read(picked);}} onClose={()=>setRememberOpen(false)}/>}
   {!review&&persistentOpen&&<PairedFolderPanel owner={context.owner} scope={pickerScope+'|persistent-pair'} zone={context.zone} canReceive={available>0} disabled={disabled} onImport={importTransfer} onClose={()=>setPersistentOpen(false)}/>}
   {!review&&!transferOpen&&!pairOpen&&!rememberOpen&&!persistentOpen&&<View style={styles.panel}>
    <Text style={styles.kicker}>YOUR FILES · YOUR CHOICE</Text>
    <Text style={styles.note}>{available?('Review filenames for '+available+' active '+(available===1?'card':'cards')+' at once.'): ('No active cards here. Add or reopen a card before receiving a list.'+(pickerAvailable?' You can still send a chosen folder to another device.':''))}</Text>
    <Text style={styles.note}>Direct checks stay on this device. No file contents or paths are read. A filename is not proof that work is finished.</Text>
    {!pickerAvailable&&<Text style={styles.note}>Folder checks work in a compatible desktop browser or supported Android build. You can record a filename manually on an individual card.</Text>}
    {pickerAvailable&&available>0&&<FolderMetadataPicker scope={pickerScope} label="Choose a folder" disabled={disabled}
     inputTestId="project-folder-input" onResult={picked=>read(picked)}/>}
    {computerFolderSupported()&&available>0&&<StudyAction label="Use a remembered computer folder" disabled={disabled} onPress={()=>setRememberOpen(true)}/>}
    {available>0&&folderTransferAvailable()&&<StudyAction label="Use a folder list from another device" disabled={disabled} onPress={()=>setTransferOpen(true)}/>}
    {(available>0||pickerAvailable)&&<StudyAction label="Send once between devices" disabled={disabled} onPress={()=>setPairOpen(true)}/>}
    {pairedFolderAvailable()&&<StudyAction label={Platform.OS==='web'?'Pair computer and another device':'Pair this Android device with computer'} disabled={disabled} onPress={()=>setPersistentOpen(true)}/>}
    <Text style={styles.note}>Existing clues are checked by full filename. Cards without clues may show possible matches. You choose which clues to save.</Text>
    {!!status&&<Text accessibilityLiveRegion="polite" style={styles.note}>{status}</Text>}
   </View>}
   {review&&rowCounts&&<View style={styles.panel}>
    {section==='matches'&&!!rowCounts.exact&&<StudyAction label="Select exact matches" disabled={disabled} onPress={selectExact}/>}
    {!visibleRows.length&&<Text style={styles.note}>{section==='matches'?'No unique matches in this folder. Your cards have not changed.':'No cards need attention in this check.'}</Text>}
    {visibleRows.map(row=><View style={styles.row} key={row.cardId}>
     <Text style={styles.label}>{row.title}</Text>
     {row.prior&&<Text style={styles.note}>Saved clue: {row.prior.name}</Text>}
     {row.kind==='older_snapshot'&&<Text style={styles.note}>Your saved clue is newer than this list. It stays unchanged.</Text>}
     {row.kind==='missing'&&<Text style={styles.note}>{review.transferredAt===undefined?'Not found in this folder. Your saved clue stays unchanged.':'Not listed in this transferred snapshot. Your saved clue stays unchanged.'}</Text>}
     {row.kind==='ambiguous'&&<Text style={styles.note}>More than one file has this name. Choose a narrower folder; nothing will be guessed.</Text>}
     {row.kind==='no_suggestion'&&<Text style={styles.note}>No unique matching filename found. Check the card manually if needed.</Text>}
     {row.kind==='exact'&&<Text style={styles.label}>{review.transferredAt===undefined?'Exact filename found':'Exact name in the transferred list'}</Text>}
     {row.kind==='suggested'&&<Text style={styles.note}>Possible matches, not confirmed work. Pick at most one.</Text>}
     {row.more&&<Text style={styles.note}>Showing the 5 most recent unique names. A narrower folder may help.</Text>}
     {row.candidates.map(file=>{
      const checked=same(selection.find(s=>s.cardId===row.cardId)?.file,file);
      return <Pressable accessibilityRole="checkbox" accessibilityLabel={'Select '+file.name+' for '+row.title}
       accessibilityState={{checked,disabled}} aria-checked={checked} disabled={disabled} key={JSON.stringify(file)} onPress={()=>choose(row.cardId,file)}
       style={[styles.option,checked&&styles.selected,disabled&&styles.disabled]}>
       <Text style={styles.optionName}>{checked?'✓':'□'} {file.name}</Text>
       <Text style={styles.note}>{formatFileTimestamp(file.modifiedAt,projects.timeZone)}</Text>
      </Pressable>;
     })}
    </View>)}
   </View>}
  </ScrollView>
  {review&&<View style={styles.dock}>
   {!!status&&<Text accessibilityLiveRegion="polite" style={styles.dockText}>{status}</Text>}
   <Text style={styles.dockText} accessibilityLiveRegion="polite">{selection.length} selected · only these filename clues will change.</Text>
   <Pressable accessibilityRole="button" accessibilityLabel="Save selected file clues" disabled={disabled||!selection.length} onPress={()=>void save()}
    style={[buttons.primary,styles.save,(disabled||!selection.length)&&styles.disabled]}><Text style={buttons.label}>{busy?'Saving…':'Save selected file clues'}</Text></Pressable>
   <Pressable accessibilityRole="button" disabled={disabled} onPress={()=>{reset();setStatus('Nothing was saved.');}} style={[buttons.tile,styles.save,disabled&&styles.disabled]}><Text style={buttons.label}>Discard folder review</Text></Pressable>
  </View>}
 </View>;
}
const styles=StyleSheet.create({
 root:{flex:1,minHeight:0,backgroundColor:blue.night},
 header:{paddingHorizontal:14,paddingVertical:8,backgroundColor:blue.paper,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:6},
 scroll:{flex:1,minHeight:0},content:{padding:12,gap:10},summary:{color:blue.cream,fontSize:13,lineHeight:18,paddingHorizontal:14,paddingTop:8},
 kicker:{color:blue.secondary,fontSize:11,fontWeight:'800',letterSpacing:.8},
 dock:{backgroundColor:blue.night,borderTopWidth:1,borderColor:blue.tileBorder,padding:10,gap:5},dockText:{color:blue.cream,fontSize:13,lineHeight:18},
 panel:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:12,gap:8,padding:12},
 heading:{fontSize:17,fontWeight:'700',color:blue.ink,flex:1},label:{fontSize:15,fontWeight:'700',color:blue.ink},note:{fontSize:13,lineHeight:19,color:blue.secondary},
 row:{borderTopWidth:1,borderColor:blue.paperBorder,gap:5,paddingVertical:9},
 option:{minHeight:44,borderWidth:1,borderColor:blue.paperBorder,borderRadius:8,padding:8,gap:3,backgroundColor:'#F8F2E3'},selected:{borderColor:'#7964A6',borderWidth:2,backgroundColor:'#EBE2F7'},
 optionName:{color:blue.ink,fontWeight:'600',fontSize:14},disabled:{opacity:.5},
 save:{minHeight:44,justifyContent:'center',alignItems:'center',paddingHorizontal:10},
});

const paletteBase_buttons=buttons;
const paletteBase_styles=styles;
