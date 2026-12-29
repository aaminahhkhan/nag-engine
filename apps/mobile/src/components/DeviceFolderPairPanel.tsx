import {useEffect,useRef,useState} from 'react';
import {Platform,Pressable,StyleSheet,Text,TextInput,View} from 'react-native';
import {createFolderTransfer,type FolderTransfer} from '@foundation/core';
import {decryptFolderList,encryptFolderList,folderCodeHash,folderHandoff,formatFolderCode,normalizeFolderCode,type PreparedFolderCode,type HandoffReceipt} from '../lib/encryptedFolderHandoff';
import {folderPickNotice,formatFileTimestamp,type FolderPickResult} from '../lib/folderMetadata';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import FolderMetadataPicker,{folderPickerAvailable} from './FolderMetadataPicker';
import RememberedFolderPanel,{computerFolderSupported} from './RememberedFolderPanel';
import FocusedSectionTabs from './FocusedSectionTabs';
import {StudyAction} from './StudySessionForm';

type Props={owner:string;scope:string;zone:string;canReceive:boolean;disabled:boolean;onImport:(snapshot:FolderTransfer)=>void;onClose:()=>void};
type Offer=Extract<HandoffReceipt,{status:'created'|'pending'}>;
type Prepared={scope:string;text:string;snapshot:FolderTransfer};
const pageSize=12;
/** Explicit, single-use pairing. No device ID, background access or retained key. */
export default function DeviceFolderPairPanel({owner,scope,zone,canReceive,disabled,onImport,onClose}:Props){
 const styles=usePaletteStyles(base),buttons=usePaletteStyles(art);
 const [mode,setMode]=useState<'send'|'receive'>(canReceive?'receive':'send'),[prepared,setPrepared]=useState<Prepared|null>(null),[page,setPage]=useState(0);
 const [receipt,setReceipt]=useState<Offer|null>(null),[generated,setGenerated]=useState<PreparedFolderCode|null>(null),[confirmed,setConfirmed]=useState(false);
 const [waitingClock,setWaitingClock]=useState<{scope:string;snapshot:FolderTransfer}|null>(null);
 const [code,setCode]=useState(''),[busy,setBusy]=useState(false),[status,setStatus]=useState(''),[revokeReview,setRevokeReview]=useState(false),[rememberOpen,setRememberOpen]=useState(false);
 const latest=useRef({owner,scope,disabled,onImport});latest.current={owner,scope,disabled,onImport};
 const live=useRef(false),locked=useRef(false),epoch=useRef(0);
 useEffect(()=>{live.current=true;return()=>{live.current=false;epoch.current++;};},[]);
 useEffect(()=>{epoch.current++;setPrepared(null);setGenerated(null);setConfirmed(false);setReceipt(null);setCode('');setStatus('');setRevokeReview(false);setPage(0);setWaitingClock(null);setRememberOpen(false);if(!canReceive)setMode('send');},[scope,owner,canReceive]);
 const run=async(fn:(current:()=>boolean)=>Promise<void>)=>{
  if(disabled||locked.current||!live.current)return;
  const at=++epoch.current;
  const current=()=>live.current&&epoch.current===at&&latest.current.owner===owner&&latest.current.scope===scope&&!latest.current.disabled;
  locked.current=true;setBusy(true);setStatus('');
  try{await fn(current);}catch{if(current())setStatus('The request could not be confirmed. Your cards have not changed. Check any pending transfer before trying again.');}
  finally{locked.current=false;if(live.current)setBusy(false);}
 };
 const pick=(result:FolderPickResult)=>{
  if(!live.current||mode!=='send'||locked.current||disabled||latest.current.scope!==scope)return;
  setPrepared(null);setStatus('');setPage(0);
  if(result.status!=='ok'){setStatus(folderPickNotice(result.status));return;}
  const list=createFolderTransfer(result.files,Date.now());
  if('error'in list){setStatus(list.error);return;}
  if(!list.snapshot.files.length){setStatus('No filenames were found. Choose a folder containing the work you want to review.');return;}
  setPrepared({...list,scope});
 };
 const create=()=>void run(async current=>{
  if(!prepared||prepared.scope!==scope||receipt||generated)return;
  const candidate=await encryptFolderList(owner,prepared.text);
  if(!current())return;
  setGenerated(candidate);setConfirmed(false);
  // Key/code stays in memory; only the derived lookup hash and ciphertext leave.
  const r=await folderHandoff(owner,'create',current,candidate.hash,candidate.sealed);
  if(!current())return;
  if(r.status!=='created'&&r.status!=='pending')throw Error('Unexpected transfer result');
  setReceipt(r);
  if(r.matchesCode){setConfirmed(true);setPrepared(null);setStatus('Code ready. Open LifeQuest on your other signed-in device.');}
  else{setGenerated(null);setStatus('Another code is pending. Revoke that transfer before creating a new one.');}
 });
 const check=()=>void run(async current=>{
  const r=await folderHandoff(owner,'status',current,generated?.hash);
  if(!current())return;
  if(r.status==='pending'){
   setReceipt(r);
   if(generated&&r.matchesCode){setConfirmed(true);setPrepared(null);setStatus('Your encrypted code is ready to use.');}
   else{setGenerated(null);setConfirmed(false);setStatus('A transfer is pending. The code is only on its original device.');}
  }else if(r.status==='unavailable'){setReceipt(null);setGenerated(null);setConfirmed(false);setRevokeReview(false);setStatus('No active transfer. It may have expired, been received or been revoked.');}
  else throw Error('Unexpected transfer status');
 });
 const revoke=()=>void run(async current=>{
  if(!receipt||!revokeReview)return;
  const r=await folderHandoff(owner,'revoke',current,undefined,undefined,receipt.id);
  if(!current())return;
  if(r.status!=='revoked'&&r.status!=='unavailable')throw Error('Unexpected revoke result');
  setReceipt(null);setGenerated(null);setConfirmed(false);setRevokeReview(false);setStatus(r.status==='revoked'?'Transfer revoked. The code can no longer be used.':'That transfer is no longer active.');
 });
 const receive=()=>void run(async current=>{
  const normalized=normalizeFolderCode(code);if(!canReceive){setStatus('Add or reopen a card before receiving a list.');return;}if(!normalized){setStatus('Enter all 32 characters of the device code.');return;}
  const hash=await folderCodeHash(owner,normalized);
  if(!current())return;
  const r=await folderHandoff(owner,'claim',current,hash);
  if(!current())return;
  if(r.status==='unavailable'){setStatus('This code is not available for your account. It may be expired, already used or mistyped.');return;}
  if(r.status!=='claimed')throw Error('Unexpected claim receipt');
  try{
   const opened=await decryptFolderList(owner,normalized,hash,r.sealed,Date.now());
   if(!current())return;
   setCode('');
   if(opened.waitForClock){setWaitingClock({scope,snapshot:opened.snapshot});setStatus('The sender’s clock is slightly ahead. This list stays only in memory until your clock reaches its captured time.');return;}
   latest.current.onImport(opened.snapshot);
  }catch{if(current()){setCode('');setStatus('The received list could not be opened. The one-time code is spent; create a fresh transfer. No card changed.');}}
 });
 const action=(label:string,onPress:()=>void,inactive=false)=><Pressable accessibilityRole="button" disabled={disabled||busy||inactive} accessibilityState={{disabled:disabled||busy||inactive}} style={[buttons.primary,styles.action,(disabled||busy||inactive)&&styles.disabled]} onPress={onPress}><Text style={buttons.label}>{label}</Text></Pressable>;
 const canPick=folderPickerAvailable(),pages=Math.max(1,Math.ceil((prepared?.snapshot.files.length??0)/pageSize));
 if(rememberOpen&&mode==='send'&&!prepared&&!receipt&&!generated)return <RememberedFolderPanel owner={owner} scope={scope+'|remembered-transfer'} disabled={disabled||busy}
  onResult={result=>{setRememberOpen(false);pick(result);}} onClose={()=>setRememberOpen(false)}/>;
 return <View style={styles.panel} testID="device-folder-pair">
  <Text accessibilityRole="header" style={styles.heading}>Send once to another device</Text>
  <Text style={styles.note}>Use the same LifeQuest account on both devices. No live connection or background access; only an encrypted list you approve.</Text>
  {canPick&&canReceive&&<FocusedSectionTabs paper label="Device transfer mode" selected={mode} sections={[{id:'receive',label:'Receive code'},{id:'send',label:'Send list'}]} disabled={busy||disabled||!!generated||!!receipt||!!waitingClock} onSelect={next=>{setRememberOpen(false);setMode(next);setCode('');setPrepared(null);setPage(0);setStatus('');}}/>}
  {mode==='receive'&&canReceive&&!generated&&!waitingClock&&<View style={styles.card}>
    <Text style={styles.label}>On the receiving device</Text><Text style={styles.note}>Paste the private code from your other device. Receiving deletes the online offer and opens the usual card review. It does not save clues by itself.</Text>
    <TextInput accessibilityLabel="Private device code" value={code} onChangeText={setCode} editable={!busy&&!disabled} autoCapitalize="none" autoCorrect={false} maxLength={40} style={styles.input}/>
    {action('Open encrypted list',receive,!normalizeFolderCode(code))}
  </View>}
  {mode==='send'&&!receipt&&!generated&&canPick&&<View style={styles.card}>
   {!prepared&&<>
    <Text style={styles.label}>On your sending device</Text><Text style={styles.note}>Choose a narrow folder. Its filenames and reported dates will be included; no file contents or paths. You'll review the list before sharing.</Text>
    <FolderMetadataPicker scope={scope+'|encrypted-transfer'} label="Choose folder for encrypted transfer" disabled={disabled||busy} onResult={pick} inputTestId="folder-pair-source-input"/>
    {computerFolderSupported()&&<StudyAction label="Use a remembered computer folder" disabled={disabled||busy} onPress={()=>setRememberOpen(true)}/>}
   </>}
   {!!prepared&&prepared.scope===scope&&<View testID="folder-pair-prepared" style={styles.receipt}>
    <Text accessibilityRole="header" style={styles.label}>Review {prepared.snapshot.files.length} filenames</Text>
    <Text style={styles.note}>Captured {formatFileTimestamp(prepared.snapshot.capturedAt,zone)}. Nothing has left this device.</Text>
    {prepared.snapshot.files.slice(page*pageSize,(page+1)*pageSize).map((file,index)=><View key={page*pageSize+index} style={styles.file}><Text style={styles.fileName}>{file.name}</Text><Text style={styles.note}>{formatFileTimestamp(file.modifiedAt,zone)}</Text></View>)}
    {pages>1&&<View style={styles.row}><StudyAction label="Previous names" disabled={busy||disabled||page===0} onPress={()=>setPage(v=>v-1)}/><Text style={styles.note}>{page+1}/{pages}</Text><StudyAction label="Next names" disabled={busy||disabled||page===pages-1} onPress={()=>setPage(v=>v+1)}/></View>}
    <Text style={styles.note}>Share this whole list encrypted, with a one-time code valid for ten minutes. Expired offers cannot be opened; the next transfer request or account deletion removes them.</Text>
    {action('Create encrypted device code',create)}
    <StudyAction label="Discard list" disabled={busy||disabled} onPress={()=>setPrepared(null)}/>
   </View>}
  </View>}
  {waitingClock&&waitingClock.scope===scope&&<View style={styles.card}>
   <Text style={styles.label}>Wait for the local clock</Text>
   <Text style={styles.note}>List date: {formatFileTimestamp(waitingClock.snapshot.capturedAt,zone)}. No card has changed.</Text>
   {action('Review after clock catches up',()=>{if(waitingClock.scope!==latest.current.scope||latest.current.disabled||!canReceive)return;if(Date.now()<waitingClock.snapshot.capturedAt){setStatus('The captured time is still ahead of this device. Try again shortly.');return;}const snapshot=waitingClock.snapshot;setWaitingClock(null);latest.current.onImport(snapshot);})}
   <StudyAction label="Discard received list" disabled={busy||disabled} onPress={()=>{setWaitingClock(null);setStatus('Received list discarded. Create another code for a fresh transfer.');}}/>
  </View>}
  {receipt&&<View style={[styles.card,styles.offer]} testID="folder-pair-offer">
   <Text style={styles.label}>{confirmed&&generated&&receipt.matchesCode?'Your private device code':'One transfer pending'}</Text>
   {confirmed&&generated&&receipt.matchesCode&&<>
    <Text style={styles.note}>Copy this code to your other device. Keep it private. It is not saved to your account.</Text>
    <TextInput accessibilityLabel="Generated private device code" value={formatFolderCode(generated.code)} editable={false} multiline selectTextOnFocus style={styles.code}/>
    {Platform.OS==='web'&&typeof navigator!=='undefined'&&navigator.clipboard&&<StudyAction label="Copy device code" disabled={busy||disabled} onPress={()=>{if(latest.current.scope!==scope||latest.current.disabled)return;void navigator.clipboard.writeText(formatFolderCode(generated.code)).then(()=>{if(live.current&&latest.current.scope===scope)setStatus('Code copied. Paste it on your other device.');},()=>{if(live.current)setStatus('Select the code above and copy it manually.');});}}/>}
   </>}
   <Text style={styles.note}>Expires {new Date(receipt.expiresAt).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})} (local time). Use once only.</Text>
   {!revokeReview?<StudyAction label="Revoke pending transfer" disabled={busy||disabled} onPress={()=>setRevokeReview(true)}/>:<>
     <Text style={styles.note}>Revoke this exact pending transfer? Its code will no longer work. No saved cards will change.</Text>
     {action('Confirm revoke',revoke)}
     <StudyAction label="Keep transfer" disabled={busy||disabled} onPress={()=>setRevokeReview(false)}/>
   </>}
  </View>}
  {!!generated&&!confirmed&&!receipt&&<Text style={styles.note}>The code was not confirmed. Check pending transfer to recover it while this screen stays open.</Text>}
  <StudyAction label="Check pending transfer" disabled={busy||disabled} onPress={check}/>
  {!!status&&<Text accessibilityLiveRegion="polite" style={styles.status}>{status}</Text>}
  <StudyAction label="Close device transfer" disabled={busy||disabled} onPress={onClose}/>
 </View>;
}
const base=StyleSheet.create({
 panel:{borderWidth:1,borderColor:semantic.plan.border,backgroundColor:semantic.plan.surface,borderRadius:12,padding:10,gap:9},
 heading:{fontSize:17,fontWeight:'800',color:semantic.plan.ink},label:{fontSize:15,fontWeight:'800',color:blue.ink},note:{fontSize:13,lineHeight:19,color:blue.secondary},
 card:{backgroundColor:blue.paper,borderRadius:9,padding:9,gap:9},receipt:{gap:8},
 action:{minHeight:44,alignItems:'center',justifyContent:'center',paddingHorizontal:8},disabled:{opacity:.5},status:{backgroundColor:blue.paper,borderRadius:7,padding:8,color:blue.ink,fontSize:13,lineHeight:19},
 input:{minHeight:44,borderWidth:1,borderRadius:7,borderColor:blue.paperBorder,color:blue.ink,backgroundColor:blue.paper,padding:9,fontSize:14},
 code:{minHeight:58,borderWidth:1,borderRadius:7,borderColor:semantic.care.border,backgroundColor:semantic.care.surface,color:semantic.care.ink,padding:7,fontSize:14,fontWeight:'700',fontVariant:['tabular-nums']},
 offer:{backgroundColor:semantic.care.surface,borderWidth:1,borderColor:semantic.care.border},
 file:{borderBottomWidth:1,borderColor:blue.paperBorder,paddingVertical:5,gap:1},fileName:{fontSize:13,fontWeight:'700',color:blue.ink},row:{flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:5}
});
