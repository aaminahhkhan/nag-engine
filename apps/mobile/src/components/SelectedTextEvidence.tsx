import {createElement,useEffect,useRef,useState} from 'react';
import {Platform,Pressable,StyleSheet,Text,TextInput,View} from 'react-native';
import {checkSelectedTextFile,previewSelectedText,previewNativeSelectedText,searchTextEvidence,selectedTextExcerpt,type TextEvidencePreview} from '@foundation/core';
import {theme} from '../theme/theme';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourButtons as buttonArt} from '../theme/blueHourButtons';
import {StudyAction} from './StudySessionForm';
import {folderEvidenceNative} from '../../modules/folder-evidence';
import {newTextPickerToken} from '../../modules/folder-evidence/pickerToken';

const PAGE=6;
export function selectedTextPickerAvailable(){return !!folderEvidenceNative?.chooseText||Platform.OS==='web'&&typeof document!=='undefined';}
/** Only the user-selected file is read. No path, handle or whole-file text is
 * stored. Selecting exact lines merely fills a separate unsaved progress review. */
export default function SelectedTextEvidence({scope,disabled,open,onOpen,onChoose}:{scope:string;disabled:boolean;open:boolean;onOpen:(open:boolean)=>void;onChoose:(line:string,scope:string)=>void}){
 const buttons=usePaletteStyles(buttonArt);
 const input=useRef<HTMLInputElement|null>(null),request=useRef<symbol|null>(null),chooserRequest=useRef<{token:symbol;scope:string}|null>(null),nativeRequest=useRef<string|null>(null),live=useRef(false);
 const latest=useRef({scope,disabled,open,onChoose});latest.current={scope,disabled,open,onChoose};
 const [preview,setPreview]=useState<TextEvidencePreview|null>(null),[page,setPage]=useState(0),[selected,setSelected]=useState<number[]>([]),[query,setQuery]=useState(''),[multiple,setMultiple]=useState(false),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const invalidate=()=>{request.current=null;chooserRequest.current=null;const old=nativeRequest.current;nativeRequest.current=null;if(old)try{folderEvidenceNative?.cancel(old);}catch{}};
 const clear=()=>{invalidate();setPreview(null);setPage(0);setSelected([]);setQuery('');setMultiple(false);setError('');setBusy(false);};
 useEffect(()=>{live.current=true;return()=>{live.current=false;invalidate();};},[]);
 useEffect(()=>{clear();},[scope,open,disabled]);
 const openChooser=async()=>{
  if(disabled||busy||!open||nativeRequest.current)return;
  if(folderEvidenceNative?.chooseText){
   const token=newTextPickerToken(),captured=scope;
   nativeRequest.current=token;setPreview(null);setPage(0);setSelected([]);setQuery('');setMultiple(false);setError('');setBusy(true);
   const current=()=>live.current&&nativeRequest.current===token&&latest.current.scope===captured&&!latest.current.disabled&&latest.current.open;
   try{
    const payload=await folderEvidenceNative.chooseText(token);
    if(!current())return;
    const result=previewNativeSelectedText(payload);
    if('error'in result)setError(result.error);else setPreview(result.preview);
   }catch{if(current())setError('Could not read the selected file. Nothing was saved.');}
   finally{if(current()){nativeRequest.current=null;setBusy(false);}}
  }else if(input.current){chooserRequest.current={token:Symbol('text-chooser'),scope};input.current.click();}
 };
 const select=async(event:{currentTarget:HTMLInputElement})=>{
  const chooser=event.currentTarget,choice=chooserRequest.current;chooserRequest.current=null;
  const files=chooser.files,file=files?.length===1?files[0]:null;
  chooser.value='';
  if(!choice||!file||disabled||!open||latest.current.scope!==choice.scope||!live.current)return;
  const {token,scope:captured}=choice;
  request.current=token;setPreview(null);setPage(0);setSelected([]);setQuery('');setMultiple(false);setError('');
  const invalid=checkSelectedTextFile(file.name,file.type,file.size);
  if(invalid){setError(invalid);return;}
  setBusy(true);
  const current=()=>live.current&&request.current===token&&latest.current.scope===captured&&!latest.current.disabled&&latest.current.open;
  try{
   const bytes=new Uint8Array(await file.arrayBuffer());
   if(!current())return;
   const result=previewSelectedText(file.name,file.type,file.size,bytes);
   if('error'in result)setError(result.error);else setPreview(result.preview);
  }catch{if(current())setError('Could not read the selected file. Nothing was saved.');}
  finally{if(current()){request.current=null;setBusy(false);}}
 };
 if(!selectedTextPickerAvailable())return null;
 if(!open)return <StudyAction label="Review a text file" disabled={disabled} onPress={()=>onOpen(true)}/>;
 const matches=preview?searchTextEvidence(preview,query):[];
 const pages=Math.ceil(matches.length/PAGE);
 const chosen=preview?selectedTextExcerpt(preview,selected):null;
 const chooseLine=(number:number)=>{
  if(!preview)return;
  const next=multiple?(selected.includes(number)?selected.filter(n=>n!==number):[...selected,number]):[number];
  if(next.length&&!selectedTextExcerpt(preview,next)){setError('The selected lines exceed 400 characters together. Deselect a line first.');return;}
  setSelected(next);setError('');
 };
 return <View testID="selected-text-review" style={styles.panel}>
  <Text accessibilityRole="header" style={styles.heading}>Review a local text file</Text>
  <Text style={styles.note}>Choose one UTF-8 .txt or .md file up to 16 KB. Only the exact lines you choose go into your unsaved note. Nothing is uploaded or sent to AI.</Text>
  {Platform.OS==='web'&&createElement('input',{ref:input,type:'file',accept:'.txt,.md,text/plain,text/markdown',disabled:disabled||busy,'aria-hidden':true,tabIndex:-1,'data-testid':'selected-text-input',style:{display:'none'},onChange:select})}
  {!preview&&<Pressable accessibilityRole="button" disabled={disabled||busy} onPress={()=>void openChooser()} style={[buttons.primary,styles.use,(disabled||busy)&&styles.disabled]}>
   <Text style={buttons.label}>{busy?'Reading chosen file…':'Choose text file'}</Text>
  </Pressable>}
  {!!error&&<Text accessibilityLiveRegion="polite" style={styles.note}>{error}</Text>}
  {preview&&<>
   <Text style={styles.heading}>{preview.name}</Text>
   <Text style={styles.note}>{preview.lines.length} selectable {preview.lines.length===1?'line':'lines'}{preview.skipped?' · '+preview.skipped+(preview.skipped===1?' line':' lines')+' over 400 characters omitted':''}. Find the relevant lines, then review before saving.</Text>
   <TextInput accessibilityLabel="Find text in selected file" placeholder="Find a word or phrase" placeholderTextColor={theme.colors.textMuted} style={styles.search} value={query} maxLength={100} editable={!disabled}
    onChangeText={value=>{setQuery(value);setPage(0);setError('');}}/>
   {!!query.trim()&&<View style={styles.row}><Text accessibilityLiveRegion="polite" style={styles.note}>{matches.length} matching {matches.length===1?'line':'lines'}</Text><StudyAction label="Clear text search" disabled={disabled} onPress={()=>{setQuery('');setPage(0);setError('');}}/></View>}
   <StudyAction label={multiple?'Choose just one line':'Choose several lines'} disabled={disabled} onPress={()=>{setMultiple(!multiple);setSelected([]);setError('');}}/>
   {multiple&&<Text style={styles.note}>Choose lines in any order, including across searches. They will appear in original file order, up to 400 characters together.</Text>}
   {!matches.length&&<Text style={styles.note}>No matching lines in this file view. Try another word or clear the search.</Text>}
   <View accessibilityRole={multiple?'none':'radiogroup'} accessibilityLabel={multiple?'Choose lines from the file':'Choose one line from the file'} style={styles.options}>
   {matches.slice(page*PAGE,(page+1)*PAGE).map(line=><Pressable key={line.number} accessibilityRole={multiple?'checkbox':'radio'}
    accessibilityLabel={'Select line '+line.number+' from file: '+line.text} accessibilityState={{checked:selected.includes(line.number),disabled}} aria-checked={selected.includes(line.number)}
    disabled={disabled} style={[styles.line,selected.includes(line.number)&&styles.chosen,disabled&&styles.disabled]} onPress={()=>chooseLine(line.number)}>
     <Text style={[styles.number,selected.includes(line.number)&&styles.chosenInk]}>{multiple?(selected.includes(line.number)?'☑':'□'):(selected.includes(line.number)?'●':'○')} Line {line.number}</Text><Text style={[styles.text,selected.includes(line.number)&&styles.chosenInk]}>{line.text}</Text>
    </Pressable>)}
   </View>
   {pages>1&&<View style={styles.row}><StudyAction label="Previous lines" disabled={disabled||page===0} onPress={()=>setPage(p=>p-1)}/><Text style={styles.note}>{page+1} / {pages}</Text><StudyAction label="Next lines" disabled={disabled||page+1>=pages} onPress={()=>setPage(p=>p+1)}/></View>}
   <View style={multiple?styles.summary:undefined}>
    <Text accessibilityLiveRegion="polite" style={styles.note}>{chosen?(multiple?selected.length+' selected · '+chosen.length+' / 400 characters.': 'Line '+selected[0]+' selected. Review it before saving.'):'No line selected.'}</Text>
    {multiple&&!!chosen&&<><Text style={styles.text}>{chosen}</Text><StudyAction label="Clear selected lines" disabled={disabled} onPress={()=>{setSelected([]);setError('');}}/></>}
   </View>
   <Pressable accessibilityRole="button" disabled={disabled||!chosen} style={[buttons.primary,styles.use,(disabled||!chosen)&&styles.disabled]}
    onPress={()=>{if(chosen&&latest.current.scope===scope&&!latest.current.disabled){latest.current.onChoose(chosen,scope);clear();onOpen(false);}}}>
    <Text style={buttons.label}>{multiple?'Use selected lines':'Use selected line'}</Text>
   </Pressable>
   <StudyAction label="Choose a different file" disabled={disabled||busy} onPress={()=>{clear();void openChooser();}}/>
  </>}
  <Pressable accessibilityRole="button" disabled={disabled} onPress={()=>{clear();onOpen(false);}} style={[buttons.tile,styles.use,disabled&&styles.disabled]}>
   <Text style={buttons.label}>Cancel file review</Text>
  </Pressable>
 </View>;
}
const styles=StyleSheet.create({
 panel:{gap:8,paddingVertical:8,borderTopWidth:1,borderColor:theme.colors.border},
 heading:{color:theme.colors.textPrimary,fontSize:16,fontWeight:'700'},note:{color:theme.colors.textSecondary,fontSize:14,lineHeight:20},
 search:{minHeight:44,borderWidth:1,borderColor:theme.colors.border,borderRadius:8,paddingHorizontal:10,backgroundColor:theme.colors.surface,color:theme.colors.textPrimary},summary:{padding:10,gap:6,backgroundColor:semantic.care.surface,borderColor:semantic.care.border,borderWidth:1,borderRadius:10},options:{gap:6},chosen:{backgroundColor:semantic.care.surface,borderColor:semantic.care.border,borderWidth:2},chosenInk:{color:semantic.care.ink},
 line:{minHeight:44,borderWidth:1,borderColor:theme.colors.border,borderRadius:10,padding:10,gap:6,backgroundColor:theme.colors.surface},
 number:{color:theme.colors.textSecondary,fontSize:12,fontWeight:'700'},text:{color:theme.colors.textPrimary,fontSize:14,lineHeight:20},
 use:{minHeight:44,alignItems:'center',justifyContent:'center',paddingHorizontal:8},row:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',flexWrap:'wrap',gap:6},disabled:{opacity:.5}
});
