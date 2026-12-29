import {useEffect,useRef,useState} from 'react';
import {StyleSheet,Text,View} from 'react-native';
import {peerCryptoAvailable} from '../lib/folderPeerCrypto';
import {peerOwnerCurrent,peerRpc,type PeerList} from '../lib/folderPeerApi';
import {readPeerCredential,replacePeerCredential} from '../lib/folderPeerStore';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {StudyAction} from './StudySessionForm';
/** Owner can revoke a paired device even from a device that never held the
 * private key. Management cannot view, send or receive a folder list. */
export default function FolderPeerPrivacyControl({owner,disabled}:{owner:string;disabled:boolean}){
 const styles=usePaletteStyles(base);
 const [open,setOpen]=useState(false),[list,setList]=useState<PeerList|null>(null),[busy,setBusy]=useState(false),[confirm,setConfirm]=useState(false),[notice,setNotice]=useState('');
 const latest=useRef({owner,disabled});latest.current={owner,disabled};
 const live=useRef(false),serial=useRef(0),lock=useRef(false);
 useEffect(()=>{live.current=true;return()=>{live.current=false;serial.current++;};},[]);
 const valid=(at:number)=>live.current&&serial.current===at&&latest.current.owner===owner&&!latest.current.disabled;
 async function read(at:number){
  const result=await peerRpc(owner,'list',{},()=>valid(at));
  if(!('generation'in result)||'role'in result)throw Error('Unexpected connection receipt.');
  if(valid(at))setList(result);
 }
 async function run(fn:(at:number)=>Promise<void>){
  if(disabled||lock.current)return;lock.current=true;setBusy(true);setNotice('');const at=++serial.current;
  try{await fn(at);}catch{if(valid(at))setNotice('Could not verify the pairing. Refresh to retry.');}
  finally{lock.current=false;if(live.current)setBusy(false);}
 }
 const refresh=()=>void run(read);
 const revoke=()=>void run(async at=>{
  if(!confirm||!list?.pair_id||!await peerOwnerCurrent(owner,()=>valid(at)))return;
  const pair=list.pair_id,result=await peerRpc(owner,'revoke',{pair_id:pair},()=>valid(at));
  if(!valid(at))return;
  let localClean=true;
  if(result.status==='revoked'&&peerCryptoAvailable())try{
   const local=await readPeerCredential(owner);
   if(local?.pairId===pair)localClean=await replacePeerCredential(owner,local.revision,null,()=>valid(at));
  }catch{localClean=false;}
  setConfirm(false);await read(at);
  if(valid(at))setNotice(result.status==='revoked'?(localClean?'Pairing revoked. Its pending encrypted list was erased.':'Pairing revoked. Forget any old local connection in the folder tools.'):'Pairing changed. No replacement was revoked.');
 });
 return <View style={styles.panel} testID="peer-privacy-control">
  <Text accessibilityRole="header" style={styles.label}>Paired device access</Text>
  <Text style={styles.note}>Revoke a paired device connection on both devices. You cannot read a folder through this screen.</Text>
  {!open?<StudyAction label="Manage paired connection" disabled={disabled||busy} onPress={()=>{setOpen(true);refresh();}}/>:<>
   <Text style={styles.note}>{list?list.status==='none'?'No active pairing.':('Connection '+list.pair_id?.slice(-8)+' · '+(list.status==='active'?'paired':list.status==='invited'?'invited':'awaiting approval')):'Connection status is unverified.'}</Text>
   {!!list?.pair_id&&(!confirm?<StudyAction label="Revoke paired connection" disabled={disabled||busy} onPress={()=>setConfirm(true)}/>:<>
    <Text style={styles.note}>Revoke this exact pairing and erase its queued encrypted list? Original files and existing saved clues stay unchanged.</Text>
    <StudyAction label="Confirm revoke paired connection" disabled={disabled||busy} onPress={revoke}/>
    <StudyAction label="Keep paired connection" disabled={disabled||busy} onPress={()=>setConfirm(false)}/>
   </>)}
   <StudyAction label="Refresh paired connection" disabled={disabled||busy} onPress={refresh}/>
   <StudyAction label="Close pairing management" disabled={disabled||busy} onPress={()=>{serial.current++;setOpen(false);setList(null);setConfirm(false);setNotice('');}}/>
   {!!notice&&<Text accessibilityLiveRegion="polite" style={styles.note}>{notice}</Text>}
  </>}
 </View>;
}
const base=StyleSheet.create({panel:{gap:8},label:{fontWeight:'800',fontSize:17,color:blue.ink},note:{fontSize:13,lineHeight:19,color:blue.ink}});
