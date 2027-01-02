import {useProjectDraftGuard} from './ProjectDraftGuard';
import {useEffect,useRef,useState} from 'react';
import {Pressable,StyleSheet,Text,TextInput,View} from 'react-native';
import {checkSavedFilename,type SavedFileCheck,findUniqueFolderClues,normalizeFileClue,type ProjectFileEvidence} from '@foundation/core';
import {theme} from '../theme/theme';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourButtons as buttonArt} from '../theme/blueHourButtons';
import {StudyAction} from './StudySessionForm';
import FolderMetadataPicker,{folderPickerAvailable} from './FolderMetadataPicker';
import {folderPickNotice,formatFileTimestamp,type FolderPickResult} from '../lib/folderMetadata';
import FocusedSectionTabs from './FocusedSectionTabs';

type Section='saved'|'find'|'manual';
type Draft={value:ProjectFileEvidence|undefined;prior:ProjectFileEvidence|undefined;scope:string};
export default function ProjectEvidence({saved,title,scope,zone,disabled,onChange}:{
 saved?:ProjectFileEvidence;title:string;scope:string;zone:string;disabled:boolean;
 onChange:(value:ProjectFileEvidence|undefined,prior:ProjectFileEvidence|undefined,scope:string)=>Promise<boolean>;
}){
 const buttons=usePaletteStyles(buttonArt);
 const canPick=folderPickerAvailable();
 const initialSection=():Section=>saved?'saved':canPick?'find':'manual';
 const [open,setOpen]=useState(false),[section,setSection]=useState<Section>(initialSection);
 const [phrase,setPhrase]=useState(''),[manual,setManual]=useState(''),[status,setStatus]=useState('');
 const [result,setResult]=useState<Extract<ReturnType<typeof findUniqueFolderClues>,{kind:'ok'}>|null>(null);
 const [checkedAt,setCheckedAt]=useState(0);
 const [recheck,setRecheck]=useState<{result:SavedFileCheck;at:number;name:string}|null>(null);
 const [draft,setDraft]=useState<Draft|null>(null),[busy,setBusy]=useState(false);
 const lock=useRef(false),mounted=useRef(true);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 useEffect(()=>{clearReview();setSection(initialSection());},[scope]);
 useProjectDraftGuard(open&&!!(phrase.trim()||manual.trim()||result||recheck||draft));
 const blocked=disabled||busy;
 const sameFolderCheck=!!draft?.value&&draft.value.source==='folder'&&!!draft.prior&&draft.prior.name.normalize('NFC').toLowerCase()===draft.value.name.normalize('NFC').toLowerCase();
 const sections=[...(saved?[{id:'saved' as const,label:'Saved clue'}]:[]),...(canPick?[{id:'find' as const,label:'Find in folder'}]:[]),{id:'manual' as const,label:'Enter filename'}];
 function clearReview(){
  setResult(null);setCheckedAt(0);setStatus('');setPhrase('');setManual('');setRecheck(null);setDraft(null);
 }
 function review(value:ProjectFileEvidence|undefined){
  setStatus('');setDraft({value,prior:saved,scope});
 }
 function inspect(picked:FolderPickResult){
  setResult(null);setRecheck(null);setStatus('');
  if(picked.status!=='ok'){setStatus(folderPickNotice(picked.status));return;}
  const found=findUniqueFolderClues(picked.files,phrase);
  if(found.kind!=='ok'){setStatus(folderPickNotice('unavailable'));return;}
  setCheckedAt(Date.now());setResult(found);
 }
 function inspectSaved(picked:FolderPickResult){
  setRecheck(null);setStatus('');
  if(picked.status!=='ok'){setStatus(folderPickNotice(picked.status));return;}
  if(saved)setRecheck({result:checkSavedFilename(picked.files,saved.name),at:Date.now(),name:saved.name});
 }
 function addManual(){
  const clue=normalizeFileClue(manual,null);
  if(!clue){setStatus('Enter the filename only, without any folders or path.');return;}
  review({...clue,checkedAt:Date.now(),source:'manual'});
 }
 async function save(){
  if(!draft||blocked||lock.current)return;
  const captured=draft;lock.current=true;setBusy(true);setStatus('');
  try{
   if(await onChange(captured.value,captured.prior,captured.scope)){if(mounted.current){clearReview();setStatus(captured.value?'File clue saved.':'File clue removed.');}}
   else if(mounted.current)setStatus('Could not save the reviewed clue. Reload the card if it changed. Nothing was overwritten.');
  }catch{if(mounted.current)setStatus('Could not save the reviewed clue. Try again.');}
  finally{lock.current=false;if(mounted.current)setBusy(false);}
 }
 return <View style={styles.panel}>
  <StudyAction label={open?'Hide file evidence':'File evidence'} disabled={blocked} onPress={()=>{if(open){clearReview();}else setSection(initialSection());setOpen(!open);}}/>
  {saved&&<Text style={styles.note}>File clue: {saved.name}. This does not mark {title} complete.</Text>}
  {open&&<>
   <Text style={styles.note}>Save one filename as a clue. Filename checks do not open, upload, or monitor your files.</Text>
   {draft?<View style={styles.panel}>
    <Text accessibilityRole="header" style={styles.heading}>{sameFolderCheck?'Confirm folder check':draft.value?'Review file clue':'Remove file clue'}</Text>
    <Text style={styles.note}>{sameFolderCheck?'Save a fresh filename check for “'+draft.value!.name+'”?':draft.value?(draft.prior?'Replace “'+draft.prior.name+'” with “'+draft.value.name+'”?':'Save “'+draft.value.name+'” as the file clue?'):'Forget “'+draft.prior?.name+'” from this card?'}</Text>
    <Text style={styles.note}>Your file won’t change and the card won’t be marked complete.</Text>
    <Pressable accessibilityRole="button" disabled={blocked} onPress={()=>void save()} style={[buttons.primary,styles.confirm,blocked&&styles.disabled]}>
     <Text style={buttons.label}>{sameFolderCheck?'Save folder check':draft.value?(draft.prior?'Replace file clue':'Confirm file clue'):'Remove saved clue'}</Text>
    </Pressable>
    <StudyAction label={draft.value?'Discard file clue draft':'Keep saved clue'} disabled={blocked} onPress={()=>{setDraft(null);setStatus('');}}/>
   </View>:<>
    <FocusedSectionTabs sections={sections} label="File evidence sections" selected={section} onSelect={id=>{setSection(id);setStatus('');}} disabled={blocked}/>
    {section==='saved'&&saved&&<View style={styles.panel}>
     <Text style={styles.note}>{saved.source==='folder'?'Filename checked':saved.source==='transfer'?'Transferred clue reviewed':'Recorded'} {formatFileTimestamp(saved.checkedAt,zone)}. Ask X “File clue for {title}” to recall it.</Text>
     {saved.source==='transfer'&&saved.transferredAt!==undefined&&<Text style={styles.note}>List dated {formatFileTimestamp(saved.transferredAt,zone)}. Not a live check of the computer.</Text>}
     {saved.modifiedAt!==null&&<Text style={styles.note}>File last modified {formatFileTimestamp(saved.modifiedAt,zone)}</Text>}
     {canPick&&<>
      <Text style={styles.note}>Select one folder to check whether this exact filename is still there. Dates use your profile time zone.</Text>
      <FolderMetadataPicker scope={scope+'|recheck'} label="Choose folder to recheck saved filename" disabled={blocked} onResult={inspectSaved} inputTestId="single-file-recheck-input"/>
      {recheck?.name===saved.name&&<>
       <Text accessibilityLiveRegion="polite" style={styles.note}>{recheck.result.kind==='found'?'Found one file with this name. Its contents were not checked.':
        recheck.result.kind==='ambiguous'?'More than one file has this name. Choose a narrower folder to check.':
        recheck.result.kind==='incomplete'?'Could not check the complete folder. Choose a smaller folder.':
        'This filename wasn’t found in the folder you chose. The saved clue hasn’t changed.'}</Text>
       {recheck.result.kind==='found'&&<StudyAction label="Review folder check" disabled={blocked} onPress={()=>{if(recheck.result.kind==='found')review({...recheck.result.file,source:'folder',checkedAt:recheck.at});}}/>}
      </>}
     </>}
     <StudyAction label="Forget saved clue" disabled={blocked} onPress={()=>review(undefined)}/>
    </View>}
    {section==='find'&&canPick&&<View style={styles.panel}>
     <Text style={styles.note}>Choose one folder and find unique filenames. No file contents are read. Dates use your profile time zone.</Text>
     <TextInput accessibilityLabel="Words to find in filenames" placeholder="e.g. Grade 10 test" value={phrase} maxLength={80} editable={!blocked}
      onChangeText={value=>{setPhrase(value);setResult(null);setStatus('');}} style={styles.input}/>
     {!!/[\p{L}\p{N}]/u.test(phrase)&&<FolderMetadataPicker scope={scope+'|find|'+phrase} label="Choose a folder to check" disabled={blocked} onResult={inspect} inputTestId="single-file-search-input"/>}
     {result&&<>
      <Text accessibilityLiveRegion="polite" style={styles.note}>{result.matches.length?'Possible matches. A filename is not proof the work is finished.':'No unique matching names found. That does not mean your work is unfinished.'}
       {result.ambiguous?' Duplicate filenames were excluded.':''}{result.limited?' Showing up to 10 matches.':''}</Text>
      {result.matches.map(clue=><View key={JSON.stringify(clue)}>
       {clue.modifiedAt!==null&&<Text style={styles.note}>{formatFileTimestamp(clue.modifiedAt,zone)}</Text>}
       <StudyAction label={'Save clue: '+clue.name} disabled={blocked} onPress={()=>review({...clue,checkedAt,source:'folder'})}/>
      </View>)}
      <StudyAction label="Clear folder results" disabled={blocked} onPress={()=>{setResult(null);setCheckedAt(0);}}/>
     </>}
    </View>}
    {section==='manual'&&<View style={styles.panel}>
     <Text style={styles.note}>Enter a filename yourself. This is a note, not a verified folder check.</Text>
     <TextInput accessibilityLabel="Filename to record manually" placeholder="e.g. Test final.pdf" value={manual} editable={!blocked} onChangeText={setManual} maxLength={180} style={styles.input}/>
     <StudyAction label="Review filename" disabled={blocked||!manual.trim()} onPress={addManual}/>
    </View>}
   </>}
   {!!status&&<Text accessibilityLiveRegion="polite" style={styles.note}>{status}</Text>}
  </>}
 </View>;
}
const styles=StyleSheet.create({
 panel:{gap:6,paddingTop:6,borderTopWidth:1,borderColor:theme.colors.border},
 confirm:{minHeight:44,alignSelf:'stretch',justifyContent:'center',alignItems:'center',paddingHorizontal:10},disabled:{opacity:.55},
 heading:{fontSize:16,fontWeight:'700',color:theme.colors.textPrimary},
 note:{color:theme.colors.textSecondary,fontSize:14,lineHeight:20},
 input:{minHeight:44,borderWidth:1,borderColor:theme.colors.border,borderRadius:8,paddingHorizontal:10,backgroundColor:theme.colors.surface,color:theme.colors.textPrimary}
});
