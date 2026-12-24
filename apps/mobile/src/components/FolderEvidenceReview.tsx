import {useProjectDraftGuard} from './ProjectDraftGuard';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {createElement,useEffect,useRef,useState} from 'react';
import {Platform,Pressable,StyleSheet,Text,View} from 'react-native';
import {applyProjectFolderReview,FILE_SCAN_LIMIT,folderFileMetadata,profileDayKey,reviewProjectFolder,
 type FolderReview,type FolderReviewContext,type FolderReviewSelection,type FileClue} from '@foundation/core';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
import {StudyAction} from './StudySessionForm';
import type {useProjectCards} from '../lib/useProjectCards';

type Props={projects:ReturnType<typeof useProjectCards>;today:string;initialOpen?:boolean;onClose?:()=>void};
function same(a:FileClue|undefined,b:FileClue){return a?.name===b.name&&a.modifiedAt===b.modifiedAt;}
const stamp=(value:number|null,zone:string)=>{
 if(value===null)return 'File date unavailable';
 try{return new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short',timeZone:zone}).format(new Date(value));}
 catch{return 'File date unavailable';}
};

/** The real browser picker is invoked only by an explicit user gesture.
 * It emits local metadata, not file handles, paths, bytes or network requests. */
export default function FolderEvidenceReview({projects,today,initialOpen=false,onClose}:Props){
  const buttons=usePaletteStyles(paletteBase_buttons);
  const styles=usePaletteStyles(paletteBase_styles);

 const [open,setOpen]=useState(initialOpen),[review,setReview]=useState<FolderReview|null>(null);
 const [selection,setSelection]=useState<FolderReviewSelection[]>([]),[status,setStatus]=useState(''),[busy,setBusy]=useState(false);
 useProjectDraftGuard(open&&!!review);
 const context:FolderReviewContext={owner:projects.ownerId,day:today,zone:projects.timeZone};
 const latest=useRef({projects,context});latest.current={projects,context};
 const live=useRef(true),lock=useRef(false);
 const picker=useRef<HTMLInputElement|null>(null);
 useEffect(()=>{live.current=true;return()=>{live.current=false;};},[]);
 useEffect(()=>{setReview(null);setSelection([]);setStatus('');},[context.owner,context.day,context.zone]);
 const web=Platform.OS==='web'&&typeof document!=='undefined'&&'webkitdirectory' in document.createElement('input');
 const available=projects.cards.filter(c=>!c.completed).length;
 if(!web||!available)return initialOpen?<View style={styles.panel}><Text accessibilityRole="header" style={styles.heading}>Check work in a folder</Text><Text style={styles.note}>{!web?'Folder checks work in a compatible desktop browser. On this phone, use File evidence on an individual card and record a filename manually. No files have been opened.':'There are no active project or exam cards to check. Add or reopen a card first.'}</Text></View>:null;
 const disabled=busy||projects.saving||!projects.ready;
 function reset(){setReview(null);setSelection([]);setStatus('');}
 function read(files:FileList){
  if(!live.current||lock.current||disabled)return;
  reset();
  // Reject an oversized selection BEFORE looking at any individual filenames.
  const metadata=files.length>FILE_SCAN_LIMIT?{length:files.length}:folderFileMetadata(files);
  const current=latest.current;
  const result=reviewProjectFolder(current.projects.cards,metadata,current.context,Date.now());
  if('error'in result){setStatus(result.error);return;}
  setReview(result.review);
 }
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
 return <View style={styles.panel} testID="folder-evidence-review">
  <Text accessibilityRole="header" style={styles.heading}>Check work in a folder</Text>
  <Text style={styles.note}>Review filenames for {available} active {available===1?'card':'cards'} at once. Only the folder you choose is checked. No file contents, paths or uploads.</Text>
  <StudyAction label={open?'Close folder review':'Check project files'} disabled={disabled} onPress={()=>{if(open&&onClose){onClose();return;}setOpen(!open);reset();}}/>
  {open&&<>
   {createElement('input',{
    ref:picker,type:'file',webkitdirectory:'',multiple:true,disabled,
    'aria-hidden':true,tabIndex:-1,'data-testid':'project-folder-input',
    style:{display:'none'},
    onChange:(event:{currentTarget:HTMLInputElement})=>{
     const input=event.currentTarget;
     try{if(input.files)read(input.files);}finally{input.value='';}
    },
   })}
   <Text style={styles.note}>Existing clues are checked by full filename. Cards without a clue may show possible matches based on their name. A filename is not proof that work is finished.</Text>
   <StudyAction label="Choose a folder" disabled={disabled} onPress={()=>picker.current?.click()}/>
   {!!status&&<Text accessibilityLiveRegion="polite" style={styles.note}>{status}</Text>}
   {review&&rowCounts&&<View style={styles.results}>
    <Text accessibilityRole="header" style={styles.heading}>Review before saving</Text>
    <Text style={styles.note}>{review.count} files selected · {rowCounts.exact} exact · {rowCounts.suggested} possible · {rowCounts.other} without a unique match</Text>
    {!!rowCounts.exact&&<StudyAction label="Select exact matches" disabled={disabled} onPress={selectExact}/>}
    {review.rows.map(row=><View style={styles.row} key={row.cardId}>
     <Text style={styles.label}>{row.title}</Text>
     {row.prior&&<Text style={styles.note}>Saved clue: {row.prior.name}</Text>}
     {row.kind==='missing'&&<Text style={styles.note}>Not found in this folder. Your saved clue stays unchanged.</Text>}
     {row.kind==='ambiguous'&&<Text style={styles.note}>More than one file has this name. Choose a narrower folder; nothing will be guessed.</Text>}
     {row.kind==='no_suggestion'&&<Text style={styles.note}>No unique matching filename found. Check the card manually if needed.</Text>}
     {row.kind==='exact'&&<Text style={styles.label}>Exact filename found</Text>}
     {row.kind==='suggested'&&<Text style={styles.note}>Possible matches, not confirmed work. Pick at most one.</Text>}
     {row.more&&<Text style={styles.note}>Showing the 5 most recent unique names. A narrower folder may help.</Text>}
     {row.candidates.map(file=>{
      const checked=same(selection.find(s=>s.cardId===row.cardId)?.file,file);
      return <Pressable accessibilityRole="checkbox" accessibilityLabel={'Select '+file.name+' for '+row.title}
       accessibilityState={{checked,disabled}} aria-checked={checked} disabled={disabled} key={JSON.stringify(file)} onPress={()=>choose(row.cardId,file)}
       style={[styles.option,checked&&styles.selected,disabled&&styles.disabled]}>
       <Text style={styles.optionName}>{checked?'✓':'□'} {file.name}</Text>
       <Text style={styles.note}>{stamp(file.modifiedAt,projects.timeZone)}</Text>
      </Pressable>;
     })}
    </View>)}
    <Text style={styles.note}>{selection.length} selected · only these filename clues will change.</Text>
    <View style={styles.actions}>
     <Pressable accessibilityRole="button" accessibilityLabel="Save selected file clues" disabled={disabled||!selection.length} onPress={()=>void save()}
       style={[buttons.primary,styles.save,(disabled||!selection.length)&&styles.disabled]}><Text style={buttons.label}>{busy?'Saving…':'Save selected file clues'}</Text></Pressable>
     <StudyAction label="Discard folder review" disabled={disabled} onPress={()=>{reset();setStatus('Nothing was saved.');}}/>
    </View>
   </View>}
  </>}
 </View>;
}
const styles=StyleSheet.create({
 panel:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:12,gap:8,padding:12},
 heading:{fontSize:17,fontWeight:'700',color:blue.ink},label:{fontSize:15,fontWeight:'700',color:blue.ink},note:{fontSize:13,lineHeight:19,color:blue.secondary},
 row:{borderTopWidth:1,borderColor:blue.paperBorder,gap:5,paddingVertical:9},
 results:{gap:7},option:{minHeight:44,borderWidth:1,borderColor:blue.paperBorder,borderRadius:8,padding:8,gap:3,backgroundColor:'#F8F2E3'},selected:{borderColor:'#7964A6',borderWidth:2,backgroundColor:'#EBE2F7'},
 optionName:{color:blue.ink,fontWeight:'600',fontSize:14},disabled:{opacity:.5},
 actions:{flexDirection:'row',flexWrap:'wrap',gap:6},save:{minHeight:44,justifyContent:'center',paddingHorizontal:10},
});

const paletteBase_buttons=buttons;
const paletteBase_styles=styles;
