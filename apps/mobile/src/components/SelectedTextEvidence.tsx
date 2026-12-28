import {createElement,useEffect,useRef,useState} from 'react';
import {Platform,Pressable,StyleSheet,Text,View} from 'react-native';
import {checkSelectedTextFile,previewSelectedText,previewNativeSelectedText,type TextEvidencePreview} from '@foundation/core';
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
 * stored. Selecting a line merely fills a separate unsaved progress review. */
export default function SelectedTextEvidence({scope,disabled,open,onOpen,onChoose}:{scope:string;disabled:boolean;open:boolean;onOpen:(open:boolean)=>void;onChoose:(line:string,scope:string)=>void}){
 const buttons=usePaletteStyles(buttonArt);
 const input=useRef<HTMLInputElement|null>(null),request=useRef<symbol|null>(null),chooserRequest=useRef<{token:symbol;scope:string}|null>(null),nativeRequest=useRef<string|null>(null),live=useRef(false);
 const latest=useRef({scope,disabled,open,onChoose});latest.current={scope,disabled,open,onChoose};
 const [preview,setPreview]=useState<TextEvidencePreview|null>(null),[page,setPage]=useState(0),[selected,setSelected]=useState<number|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const invalidate=()=>{request.current=null;chooserRequest.current=null;const old=nativeRequest.current;nativeRequest.current=null;if(old)try{folderEvidenceNative?.cancel(old);}catch{}};
 const clear=()=>{invalidate();setPreview(null);setPage(0);setSelected(null);setError('');setBusy(false);};
 useEffect(()=>{live.current=true;return()=>{live.current=false;invalidate();};},[]);
 useEffect(()=>{clear();},[scope,open,disabled]);
 const openChooser=async()=>{
  if(disabled||busy||!open||nativeRequest.current)return;
  if(folderEvidenceNative?.chooseText){
   const token=newTextPickerToken(),captured=scope;
   nativeRequest.current=token;setPreview(null);setPage(0);setSelected(null);setError('');setBusy(true);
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
  request.current=token;setPreview(null);setPage(0);setSelected(null);setError('');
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
 const pages=preview?Math.ceil(preview.lines.length/PAGE):0;
 const chosen=preview?.lines.find(line=>line.number===selected);
 return <View testID="selected-text-review" style={styles.panel}>
  <Text accessibilityRole="header" style={styles.heading}>Review a local text file</Text>
  <Text style={styles.note}>Choose one UTF-8 .txt or .md file up to 16 KB. Only the line you choose goes into your unsaved note. Nothing is uploaded or sent to AI.</Text>
  {Platform.OS==='web'&&createElement('input',{ref:input,type:'file',accept:'.txt,.md,text/plain,text/markdown',disabled:disabled||busy,'aria-hidden':true,tabIndex:-1,'data-testid':'selected-text-input',style:{display:'none'},onChange:select})}
  {!preview&&<Pressable accessibilityRole="button" disabled={disabled||busy} onPress={()=>void openChooser()} style={[buttons.primary,styles.use,(disabled||busy)&&styles.disabled]}>
   <Text style={buttons.label}>{busy?'Reading chosen file…':'Choose text file'}</Text>
  </Pressable>}
  {!!error&&<Text accessibilityLiveRegion="polite" style={styles.note}>{error}</Text>}
  {preview&&<>
   <Text style={styles.heading}>{preview.name}</Text>
   <Text style={styles.note}>{preview.lines.length} selectable {preview.lines.length===1?'line':'lines'}{preview.skipped?' · '+preview.skipped+(preview.skipped===1?' line':' lines')+' over 400 characters omitted':''}. Choose a line to review before saving.</Text>
   <View accessibilityRole="radiogroup" accessibilityLabel="Choose one line from the file" style={styles.options}>
   {preview.lines.slice(page*PAGE,(page+1)*PAGE).map(line=><Pressable key={line.number} accessibilityRole="radio"
    accessibilityLabel={'Select line '+line.number+' from file: '+line.text} accessibilityState={{checked:selected===line.number,disabled}} aria-checked={selected===line.number}
    disabled={disabled} style={[styles.line,selected===line.number&&styles.chosen,disabled&&styles.disabled]} onPress={()=>setSelected(line.number)}>
     <Text style={[styles.number,selected===line.number&&styles.chosenInk]}>{selected===line.number?'●':'○'} Line {line.number}</Text><Text style={[styles.text,selected===line.number&&styles.chosenInk]}>{line.text}</Text>
    </Pressable>)}
   </View>
   {pages>1&&<View style={styles.row}><StudyAction label="Previous lines" disabled={disabled||page===0} onPress={()=>setPage(p=>p-1)}/><Text style={styles.note}>{page+1} / {pages}</Text><StudyAction label="Next lines" disabled={disabled||page+1>=pages} onPress={()=>setPage(p=>p+1)}/></View>}
   <Text accessibilityLiveRegion="polite" style={styles.note}>{chosen?'Line '+chosen.number+' selected. Review it before saving.':'No line selected.'}</Text>
   <Pressable accessibilityRole="button" disabled={disabled||!chosen} style={[buttons.primary,styles.use,(disabled||!chosen)&&styles.disabled]}
    onPress={()=>{if(chosen&&latest.current.scope===scope&&!latest.current.disabled){latest.current.onChoose(chosen.text,scope);clear();onOpen(false);}}}>
    <Text style={buttons.label}>Use selected line</Text>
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
 options:{gap:6},chosen:{backgroundColor:semantic.care.surface,borderColor:semantic.care.border,borderWidth:2},chosenInk:{color:semantic.care.ink},
 line:{minHeight:44,borderWidth:1,borderColor:theme.colors.border,borderRadius:10,padding:10,gap:6,backgroundColor:theme.colors.surface},
 number:{color:theme.colors.textSecondary,fontSize:12,fontWeight:'700'},text:{color:theme.colors.textPrimary,fontSize:14,lineHeight:20},
 use:{minHeight:44,alignItems:'center',justifyContent:'center',paddingHorizontal:8},row:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',flexWrap:'wrap',gap:6},disabled:{opacity:.5}
});
