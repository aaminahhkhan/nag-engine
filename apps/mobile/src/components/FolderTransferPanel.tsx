import {createElement,useEffect,useRef,useState} from 'react';
import {Platform,Pressable,StyleSheet,Text,View} from 'react-native';
import {createFolderTransfer,FOLDER_TRANSFER_FILENAME,MAX_FOLDER_TRANSFER_BYTES,parseFolderTransfer,parseNativeFolderTransfer,type FolderTransfer} from '@foundation/core';
import {folderEvidenceNative} from '../../modules/folder-evidence';
import {newTextPickerToken} from '../../modules/folder-evidence/pickerToken';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {StudyAction} from './StudySessionForm';
import FocusedSectionTabs from './FocusedSectionTabs';
import FolderMetadataPicker,{folderPickerAvailable} from './FolderMetadataPicker';
import {folderPickNotice,formatFileTimestamp,type FolderPickResult} from '../lib/folderMetadata';

const web=Platform.OS==='web';
export const folderTransferAvailable=()=>web&&typeof document!=='undefined'||!!folderEvidenceNative?.chooseText;
type Props={scope:string;zone:string;disabled:boolean;onImport:(snapshot:FolderTransfer)=>void;onClose:()=>void};
export default function FolderTransferPanel({scope,zone,disabled,onImport,onClose}:Props){
 const styles=usePaletteStyles(baseStyles),buttons=usePaletteStyles(art);
 const [section,setSection]=useState<'create'|'import'>('import'),[status,setStatus]=useState(''),[busy,setBusy]=useState(false);
 const [prepared,setPrepared]=useState<{scope:string;text:string;snapshot:FolderTransfer}|null>(null);
 const input=useRef<HTMLInputElement|null>(null),live=useRef(false),pending=useRef<{scope:string;token:string}|null>(null);
 const latest=useRef({scope,disabled,section,onImport});latest.current={scope,disabled,section,onImport};
 const invalidate=()=>{const old=pending.current;pending.current=null;if(old&&folderEvidenceNative)try{folderEvidenceNative.cancel(old.token);}catch{}};
 const clear=()=>{invalidate();setPrepared(null);setBusy(false);setStatus('');};
 useEffect(()=>{live.current=true;return()=>{live.current=false;invalidate();};},[]);
 useEffect(()=>{clear();setSection('import');},[scope,disabled]);
 const current=(request:{scope:string;token:string})=>live.current&&pending.current===request&&latest.current.scope===request.scope&&latest.current.section==='import'&&!latest.current.disabled;
 const finish=(request:{scope:string;token:string},result:ReturnType<typeof parseFolderTransfer>)=>{
  if(!current(request))return;
  pending.current=null;setBusy(false);
  if('error'in result)setStatus(result.error);else{clear();latest.current.onImport(result.snapshot);}
 };
 function prepare(result:FolderPickResult){
  if(!live.current||latest.current.section!=='create'||latest.current.disabled)return;
  clear();
  if(result.status!=='ok'){setStatus(folderPickNotice(result.status));return;}
  const created=createFolderTransfer(result.files,Date.now());
  if('error'in created)setStatus(created.error);else setPrepared({...created,scope:latest.current.scope});
 }
 function download(){
  if(disabled||busy||!prepared||!web||latest.current.scope!==prepared.scope||scope!==prepared.scope)return;
  try{
   const url=URL.createObjectURL(new Blob([prepared.text],{type:'text/plain;charset=utf-8'}));
   try{const anchor=document.createElement('a');anchor.download=FOLDER_TRANSFER_FILENAME;anchor.href=url;document.body.appendChild(anchor);try{anchor.click();}finally{anchor.remove();}}
   finally{setTimeout(()=>URL.revokeObjectURL(url),1000);}
   setPrepared(null);setStatus('Transfer file prepared. Move it yourself to the other device, then open it there. Keep it private.');
  }catch{setStatus('Could not create the download. Nothing was uploaded.');}
 }
 async function choose(){
  if(disabled||busy||section!=='import'||folderEvidenceNative&&pending.current)return;
  const request={scope,token:newTextPickerToken()};
  pending.current=request;setStatus('');setPrepared(null);
  if(folderEvidenceNative?.chooseText){
   setBusy(true);
   try{finish(request,parseNativeFolderTransfer(await folderEvidenceNative.chooseText(request.token),Date.now()));}
   catch{finish(request,{error:'Could not read the transfer file. Nothing was saved.'});}
  }else if(input.current)input.current.click();
 }
 async function read(event:{currentTarget:HTMLInputElement}){
  const chooser=event.currentTarget,request=pending.current,file=chooser.files?.length===1?chooser.files[0]:null;chooser.value='';
  if(!request||!current(request))return;
  if(!file){finish(request,{error:'No transfer file selected.'});return;}
  if(!/\.txt$/i.test(file.name)||file.size<1||file.size>MAX_FOLDER_TRANSFER_BYTES){finish(request,{error:'Choose a LifeQuest .txt folder list up to 16 KB.'});return;}
  setBusy(true);
  try{const bytes=new Uint8Array(await file.arrayBuffer());finish(request,bytes.length===file.size?parseFolderTransfer(bytes,Date.now()):{error:'The transfer file could not be read completely.'});}
  catch{finish(request,{error:'Could not read the transfer file. Nothing was saved.'});}
 }
 if(!folderTransferAvailable())return null;
 return <View style={styles.panel} testID="folder-transfer-panel">
  <Text accessibilityRole="header" style={styles.heading}>Computer folder handoff</Text>
  <Text style={styles.note}>Move a one-time list yourself. No computer connection, background monitoring or live sync.</Text>
  {web&&folderPickerAvailable()&&<FocusedSectionTabs paper label="Folder transfer mode" selected={section} sections={[{id:'create',label:'Make a list'},{id:'import',label:'Open a list'}]} disabled={disabled||busy} onSelect={id=>{if(id!==section){clear();setSection(id);}}}/>}
  {section==='create'&&web&&folderPickerAvailable()&&<View style={styles.section}>
   <Text style={styles.label}>On your computer</Text>
   <Text style={styles.note}>Choose a narrow folder, then download its names and modification dates only. The list contains all chosen filenames, which may be private. No file contents, paths or account details.</Text>
   <FolderMetadataPicker scope={scope+'|transfer'} label="Choose folder to make a list" disabled={disabled||busy} onResult={prepare} inputTestId="folder-transfer-export-input"/>
   {prepared&&prepared.scope===scope&&<View style={styles.receipt}>
    <Text style={styles.label}>{prepared.snapshot.files.length} filenames ready</Text>
    <Text style={styles.note}>Captured {formatFileTimestamp(prepared.snapshot.capturedAt,zone)}. Nothing has been uploaded or saved to your cards.</Text>
    <Pressable accessibilityRole="button" disabled={disabled||busy} style={[buttons.primary,styles.action]} onPress={download}><Text style={buttons.label}>Download private folder list</Text></Pressable>
    <StudyAction label="Discard prepared list" disabled={disabled||busy} onPress={clear}/>
   </View>}
  </View>}
  {section==='import'&&<View style={styles.section}>
   <Text style={styles.label}>On this device</Text>
   <Text style={styles.note}>Open a LifeQuest folder list you transferred. Its dates are supplied by that file, not a fresh check of the computer.</Text>
   {web&&createElement('input',{ref:input,type:'file',accept:'.txt,text/plain',disabled:disabled||busy,'data-testid':'folder-transfer-import-input','aria-hidden':true,tabIndex:-1,style:{display:'none'},onChange:read,onCancel:()=>{invalidate();setBusy(false);}})}
   <Pressable accessibilityRole="button" disabled={disabled||busy} onPress={()=>void choose()} style={[buttons.primary,styles.action,(disabled||busy)&&styles.disabled]}><Text style={buttons.label}>{busy?'Reading transfer file…':'Open transferred folder list'}</Text></Pressable>
  </View>}
  {!!status&&<Text accessibilityLiveRegion="polite" style={styles.note}>{status}</Text>}
  <StudyAction label="Close transfer tools" disabled={disabled} onPress={()=>{clear();onClose();}}/>
 </View>;
}
const baseStyles=StyleSheet.create({
 panel:{borderWidth:1,borderColor:semantic.plan.border,backgroundColor:semantic.plan.surface,borderRadius:12,padding:10,gap:9},
 heading:{fontSize:16,fontWeight:'800',color:semantic.plan.ink},label:{fontSize:14,fontWeight:'700',color:blue.ink},note:{fontSize:13,lineHeight:19,color:blue.secondary},
 section:{backgroundColor:blue.paper,borderRadius:9,padding:9,gap:7},receipt:{borderTopWidth:1,borderColor:blue.paperBorder,paddingTop:8,gap:6},
 action:{minHeight:44,alignItems:'center',justifyContent:'center',paddingHorizontal:8},disabled:{opacity:.5}
});
