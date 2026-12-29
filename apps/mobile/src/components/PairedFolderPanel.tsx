import {useEffect,useRef,useState} from 'react';
import * as Crypto from 'expo-crypto';
import {Platform,Keyboard,Pressable,StyleSheet,Text,TextInput,View} from 'react-native';
import {createFolderTransfer,deletedAccountReceiptKey,type FolderTransfer} from '@foundation/core';
import {accountIsDeleted,accountStorageUnavailable} from '../lib/accountStorage';
import {readRememberedFolder,rememberedFolderAvailable,scanRememberedFolder,type RememberedFolder} from '../lib/rememberedFolder';
import {createPeerProofKey,derivePeerInvitation,describePeerInvitation,formatPeerCode,newPeerCode,normalizePeerCode,openPeerSnapshot,peerCryptoAvailable,sealPeerSnapshot} from '../lib/folderPeerCrypto';
import {exactPeerStatus,peerDeviceFields,peerOwnerCurrent,peerRpc,type PeerList,type PeerStatus} from '../lib/folderPeerApi';
import {createReceiverPeer,forgetDamagedPeerCredential,readPeerCredential,replacePeerCredential,type PeerCredential} from '../lib/folderPeerStore';
import {folderPickNotice,formatFileTimestamp} from '../lib/folderMetadata';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';

export function pairedFolderAvailable(){return peerCryptoAvailable();}
type Props={owner:string;scope:string;zone:string;canReceive:boolean;disabled:boolean;onImport:(snapshot:FolderTransfer)=>void;onClose:()=>void};
type Snapshot={text:string;snapshot:FolderTransfer;credentialRevision:string;folderRevision:string};
type Outgoing={sequence:number;message_id:string;sealed:string};
const pageSize=12;

/** Both devices must explicitly approve the connection. A paired receiver
 * cannot cause any filesystem access; the desktop checks and sends manually. */
export default function PairedFolderPanel({owner,scope,zone,canReceive,disabled,onImport,onClose}:Props){
 const styles=usePaletteStyles(base),buttons=usePaletteStyles(art);
 const [local,setLocal]=useState<PeerCredential|null>(null),[damaged,setDamaged]=useState(false),[loaded,setLoaded]=useState(false);
 const [remote,setRemote]=useState<PeerList|null>(null),[status,setStatus]=useState<PeerStatus|null>(null),[grant,setGrant]=useState<RememberedFolder|null>(null);
 const [mode,setMode]=useState<'sender'|'receiver'|null>(null),[code,setCode]=useState(''),[invitation,setInvitation]=useState<{pairId:string;code:string}|null>(null);
 const [busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[revoke,setRevoke]=useState(false),[forget,setForget]=useState(false),[repair,setRepair]=useState(false),[discard,setDiscard]=useState(false);
 const [prepared,setPrepared]=useState<Snapshot|null>(null),[outgoing,setOutgoing]=useState<Outgoing|null>(null),[page,setPage]=useState(0);
 const [waiting,setWaiting]=useState<{snapshot:FolderTransfer;pairId:string;revision:string}|null>(null);
 const latest=useRef({owner,scope,disabled,canReceive,onImport});latest.current={owner,scope,disabled,canReceive,onImport};
 const mounted=useRef(false),epoch=useRef(0),locked=useRef(false);
 const current=(at:number)=>mounted.current&&epoch.current===at&&latest.current.owner===owner&&latest.current.scope===scope&&!latest.current.disabled&&
   !accountIsDeleted(owner)&&!accountStorageUnavailable(owner)&&(Platform.OS!=='web'||!retired(owner));
 const verified=(at:number)=>peerOwnerCurrent(owner,()=>current(at));
 function clearDraft(){setPrepared(null);setOutgoing(null);setPage(0);setWaiting(null);}
 async function readList(at:number){
  const result=await peerRpc(owner,'list',{},()=>current(at));
  if(!('generation'in result)||'role'in result)throw Error('Unexpected connection list.');
  return result;
 }
 async function exactLocal(at:number,c:PeerCredential){
  if(!await verified(at))return false;
  const now=await readPeerCredential(owner);return current(at)&&now?.revision===c.revision&&now.pairId===c.pairId&&now.deviceId===c.deviceId;
 }
 async function exactGrant(at:number,c:PeerCredential){
  if(!await exactLocal(at,c)||c.role!=='sender'||!c.scopeId)return false;
  const now=await readRememberedFolder(owner);return current(at)&&now?.revision===c.scopeId;
 }
 async function getStatus(at:number,c:PeerCredential){
  if(!await exactLocal(at,c))return null;
  const result=await peerRpc(owner,'status',await peerDeviceFields(c),()=>current(at));
  if(!await exactLocal(at,c))return null;
  return exactPeerStatus(result,c)?result:null;
 }
 async function updateCredential(at:number,c:PeerCredential,change:Partial<Pick<PeerCredential,'scopeId'|'lastReceived'>>){
  const next={...c,...change,revision:Crypto.randomUUID()};
  if(!await exactLocal(at,c)||!await replacePeerCredential(owner,c.revision,next,()=>current(at))||!await verified(at))return null;
  if((await readPeerCredential(owner))?.revision!==next.revision||!current(at))return null;
  setLocal(next);return next;
 }
 async function refresh(at:number){
  if(!await verified(at))return;
  let c:PeerCredential|null=null,unreadable=false,g:RememberedFolder|null=null;
  try{c=await readPeerCredential(owner);}catch{unreadable=true;}
  if(rememberedFolderAvailable())try{g=await readRememberedFolder(owner);}catch{}
  const list=await readList(at);if(!await verified(at))return;
  let exact:PeerStatus|null=null;
  if(c&&list.pair_id===c.pairId&&list.status!=='none')exact=await getStatus(at,c);
  if(exact&&c&&c.role==='receiver'&&c.scopeId===null){
   c=await updateCredential(at,c,{scopeId:exact.scope_id});if(!c)exact=null;
  }
  if(!await verified(at))return;
  setLoaded(true);setDamaged(unreadable);setLocal(c);setGrant(g);setRemote(list);setStatus(exact);setMode(null);setRevoke(false);setForget(false);setRepair(false);setDiscard(false);
  if(!exact||exact.phase!=='active')clearDraft();
 }
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;epoch.current++;};},[]);
 useEffect(()=>{
  const at=++epoch.current;setLoaded(false);setLocal(null);setRemote(null);setStatus(null);setGrant(null);setInvitation(null);setMode(null);setCode('');setNotice('');clearDraft();
  if(!disabled)void refresh(at).catch(()=>{if(current(at))setNotice('Could not verify your connection. Refresh to try again.');});
 },[owner,scope,disabled]);
 async function run(fn:(at:number)=>Promise<void>){
  if(disabled||locked.current)return;locked.current=true;setBusy(true);setNotice('');const at=++epoch.current;
  try{await fn(at);}catch{if(current(at))setNotice('The request was not confirmed. Refresh the connection before trying again.');}
  finally{locked.current=false;if(mounted.current)setBusy(false);}
 }
 const refreshAction=()=>void run(refresh);
 const startInvitation=()=>void run(async at=>{
  if(!grant||local||damaged||!await verified(at))return;
  const list=await readList(at);if(list.status!=='none'||(await readRememberedFolder(owner))?.revision!==grant.revision){await refresh(at);setNotice('The connection or selected folder changed. Review it again.');return;}
  const raw=newPeerCode(),derived=await derivePeerInvitation(owner,raw),c:PeerCredential={owner,revision:Crypto.randomUUID(),pairId:derived.pairId,deviceId:Crypto.randomUUID(),role:'sender',scopeId:grant.revision,key:derived.key,proofKey:await createPeerProofKey(),lastReceived:0};
  if(!await verified(at)||(await readRememberedFolder(owner))?.revision!==grant.revision||!await replacePeerCredential(owner,null,c,()=>current(at)))throw Error('Local connection changed.');
  if(!await exactGrant(at,c))return;
  setLocal(c);setInvitation({pairId:c.pairId,code:raw});
  const result=await peerRpc(owner,'invite',{...await peerDeviceFields(c),scope_id:c.scopeId,generation:list.generation,invite_hash:derived.inviteHash},()=>current(at));
  if(!await exactLocal(at,c))return;
  if(!exactPeerStatus(result,c)){await refresh(at);setNotice('Another connection changed. No replacement was made.');return;}
  await refresh(at);if(current(at))setNotice('Invitation ready. Enter the code on your other signed-in device.');
 });
 const join=()=>void run(async at=>{
  if(!canReceive||local||damaged||!normalizePeerCode(code)||!await verified(at))return;
  const derived=await describePeerInvitation(owner,code),list=await readList(at);
  if(list.status!=='invited'||list.pair_id!==derived.pairId){setNotice('That invitation is not available for this account. Check the code or ask the computer for a new one.');return;}
  if(!await verified(at))return;
  const c=await createReceiverPeer(owner,code,derived.pairId,Crypto.randomUUID(),Crypto.randomUUID(),()=>current(at));
  if(!c)throw Error('Local connection changed.');
  if(!await exactLocal(at,c))return;
  setLocal(c);setCode('');Keyboard.dismiss();
  const result=await peerRpc(owner,'join',{...await peerDeviceFields(c),join_proof:derived.joinProof},()=>current(at));
  if(!await exactLocal(at,c))return;
  await refresh(at);if(current(at))setNotice(exactPeerStatus(result,c)?'Request sent. Approve it on the computer before sharing.':'The invitation changed. No connection was approved.');
 });
 const approve=()=>void run(async at=>{
  if(!local||local.role!=='sender'||status?.phase!=='requested')return;
  if(!await exactGrant(at,local)){await refresh(at);if(current(at))setNotice('The original remembered folder changed. Revoke the invitation and choose a new one.');return;}
  if(!status.receiver_id)return;
  const result=await peerRpc(owner,'approve',{...await peerDeviceFields(local),receiver_id:status.receiver_id},()=>current(at));
  if(!await exactLocal(at,local))return;
  await refresh(at);if(current(at))setNotice(exactPeerStatus(result,local)&&result.phase==='active'?'Connection approved. Nothing has been checked or sent.':'The connection changed. Refresh before sharing.');
 });
 const prepare=()=>void run(async at=>{
  if(!local||local.role!=='sender'||status?.phase!=='active'||!grant||grant.revision!==local.scopeId||!current(at))return;
  const c=local,g=grant;
  // User activation is required for permission; no metadata is read yet.
  const allowed=await g.handle.requestPermission({mode:'read'});
  const live=await getStatus(at,c);
  if(live?.phase!=='active'||!await exactGrant(at,c)){await refresh(at);setNotice('The connection or folder changed. No list was prepared.');return;}
  if(allowed!=='granted'){setNotice('Folder access was not granted. Nothing was checked.');return;}
  const result=await scanRememberedFolder(g.handle,()=>exactGrant(at,c));
  if(!await exactGrant(at,c)|| (await getStatus(at,c))?.phase!=='active'){await refresh(at);setNotice('The connection changed during the check. Nothing was sent.');return;}
  if(result.status!=='ok'){setNotice(folderPickNotice(result.status));return;}
  const list=createFolderTransfer(result.files,Date.now());
  if('error'in list||!list.snapshot.files.length){setNotice('No complete nonempty list was prepared. Choose a narrower folder.');return;}
  setPrepared({...list,credentialRevision:c.revision,folderRevision:g.revision});setOutgoing(null);setPage(0);
 });
 const send=()=>void run(async at=>{
  const c=local,payload=prepared;
  if(!c||!payload||payload.credentialRevision!==c.revision||payload.folderRevision!==c.scopeId||!await exactGrant(at,c)){clearDraft();await refresh(at);if(current(at))setNotice('The original folder connection changed. The prepared list was discarded without sending.');return;}
  const live=await getStatus(at,c);if(live?.phase!=='active'){clearDraft();await refresh(at);if(current(at))setNotice('Pairing is no longer active. Nothing was sent.');return;}
  let message=outgoing;
  if(message&&live.sequence===message.sequence&&live.message_id===message.message_id){
   clearDraft();await refresh(at);if(current(at))setNotice('The exact encrypted list was already sent.');return;
  }
  if(live.message_outcome==='pending'||message&&live.sequence!==message.sequence-1){setNotice('A different list is pending or the sequence changed. Review the connection before sending.');await refresh(at);return;}
  if(!message){
   const sequence=live.sequence+1,message_id=crypto.randomUUID();
   const sealed=await sealPeerSnapshot(c.key,{owner,pairId:c.pairId,scopeId:payload.folderRevision,messageId:message_id,sequence},payload.text);
   message={sequence,message_id,sealed};if(current(at))setOutgoing(message);
  }
  if(!await exactGrant(at,c)){clearDraft();await refresh(at);if(current(at))setNotice('The original folder connection changed. Nothing was sent.');return;}
  const result=await peerRpc(owner,'publish',{...await peerDeviceFields(c),scope_id:payload.folderRevision,...message},()=>current(at));
  if(!await exactLocal(at,c))return;
  if(exactPeerStatus(result,c)&&(result.status==='published'||result.status==='known_message')){
   clearDraft();await refresh(at);if(current(at))setNotice('Encrypted list sent. Open it on your paired device within ten minutes.');
  }else{await refresh(at);if(current(at))setNotice('The connection or sequence changed. Nothing new was confirmed.');}
 });
 const receive=()=>void run(async at=>{
  const c=local,shown=status;
  if(!canReceive||!c||c.role!=='receiver'||!c.scopeId||shown?.phase!=='active'||shown.message_outcome!=='pending'||!shown.message_id||shown.sequence<=c.lastReceived||!await exactLocal(at,c))return;
  const result=await peerRpc(owner,'receive',{...await peerDeviceFields(c),sequence:shown.sequence,message_id:shown.message_id},()=>current(at));
  if(!await exactLocal(at,c))return;
  if(result.status!=='received'||!('sealed'in result)||result.scope_id!==c.scopeId){await refresh(at);setNotice('That exact list is not available. Ask the computer to send a fresh list.');return;}
  try{
   const opened=await openPeerSnapshot(c.key,{owner,pairId:c.pairId,scopeId:c.scopeId,messageId:result.message_id,sequence:result.sequence},result.sealed,Date.now());
   const saved=await updateCredential(at,c,{lastReceived:result.sequence});
   if(!saved||!current(at))throw Error('Local receipt changed.');
   // Check the exact pair once more before exposing a decrypted list. A
   // confirmed revoke while the asynchronous claim was underway wins.
   if((await getStatus(at,saved))?.phase!=='active'||!current(at))throw Error('Connection changed.');
   if(opened.waitForClock){setWaiting({snapshot:opened.snapshot,pairId:saved.pairId,revision:saved.revision});setNotice('The sender’s clock is slightly ahead. Review this list when your clock catches up.');return;}
   latest.current.onImport(opened.snapshot);
  }catch{if(current(at))setNotice('The list could not be opened safely. It has been consumed; ask for a fresh encrypted list.');}
 });
 const reviewWaiting=()=>void run(async at=>{
  if(!waiting||!local||local.revision!==waiting.revision||local.pairId!==waiting.pairId||!canReceive||!await exactLocal(at,local)||(await getStatus(at,local))?.phase!=='active')return;
  if(Date.now()<waiting.snapshot.capturedAt){setNotice('The captured time is still ahead of this device. Try again shortly.');return;}
  latest.current.onImport(waiting.snapshot);setWaiting(null);
 });
 const discardPending=()=>void run(async at=>{
  if(!discard||!local||local.role!=='sender'||status?.message_outcome!=='pending'||!status.message_id||!await exactLocal(at,local))return;
  const result=await peerRpc(owner,'discard',{...await peerDeviceFields(local),sequence:status.sequence,message_id:status.message_id},()=>current(at));
  await refresh(at);if(current(at))setNotice(exactPeerStatus(result,local)&&result.status==='discarded'?'Pending encrypted list discarded. The connection stays active.':'That exact list is no longer pending.');
 });
 const disconnect=()=>void run(async at=>{
  if(!revoke||!remote?.pair_id||!await verified(at))return;
  const id=remote.pair_id,result=await peerRpc(owner,'revoke',{pair_id:id},()=>current(at));
  if(!await verified(at))return;
  if(result.status==='revoked'){
   let cleaned=true;try{if(local?.pairId===id)cleaned=await replacePeerCredential(owner,local.revision,null,()=>current(at));}catch{cleaned=false;}
   setInvitation(null);clearDraft();await refresh(at);if(current(at))setNotice(cleaned?'Connection revoked. Its pending list was erased. Existing saved clues stay unchanged.':'Connection revoked. Its pending list was erased; forget the old local connection separately.');
  }else{await refresh(at);if(current(at))setNotice('The connection changed. No replacement was revoked.');}
 });
 const clearLocal=()=>void run(async at=>{
  if(!forget||!local||!await exactLocal(at,local))return;
  const list=await readList(at);
  if(list.pair_id===local.pairId){await refresh(at);setNotice('This connection still exists. Revoke it first.');return;}
  const removed=await replacePeerCredential(owner,local.revision,null,()=>current(at));
  setInvitation(null);clearDraft();await refresh(at);if(current(at))setNotice(removed?'Old local connection removed.':'The local connection changed.');
 });
 const clearUnreadable=()=>void run(async at=>{
  if(!repair||!damaged||!await verified(at))return;
  const removed=await forgetDamagedPeerCredential(owner,()=>current(at));await refresh(at);
  if(current(at))setNotice(removed?'Unreadable local connection removed. Revoke any remote connection separately.':'No unreadable connection was removed.');
 });
 const act=(label:string,fn:()=>void,tone:'primary'|'tile'|'danger'='tile',blocked=false)=><Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled:busy||disabled||blocked}} disabled={busy||disabled||blocked} onPress={fn}
  style={[buttons[tone],styles.action,(busy||disabled||blocked)&&styles.dim]}><Text style={tone==='danger'?buttons.dangerLabel:buttons.label}>{label}</Text></Pressable>;
 const ready=loaded&&remote!==null,active=status?.phase==='active',sender=status?.role==='sender',receiver=status?.role==='receiver';
 const inviteVisible=!!invitation&&invitation.pairId===status?.pair_id&&status?.phase==='invited'&&sender;
 const pages=Math.max(1,Math.ceil((prepared?.snapshot.files.length??0)/pageSize));
 return <View style={styles.panel} testID="paired-folder-panel">
  <Text accessibilityRole="header" style={styles.heading}>Paired computer folder</Text>
  <Text style={styles.note}>Pair a signed-in computer and another device for up to 90 days. The computer checks one remembered folder only when you ask, then you choose whether to send an encrypted filename list. The receiving device cannot access your files.</Text>
  {!ready&&<Text style={styles.note}>{busy?'Checking connection…':'Connection status is not verified.'}</Text>}
  {ready&&remote.status==='none'&&!local&&!damaged&&!mode&&<>
   <Text style={styles.kicker}>NO PAIRED CONNECTION</Text>
   {grant&&act('Pair this computer',()=>setMode('sender'),'primary')}
   {!grant&&rememberedFolderAvailable()&&<Text style={styles.note}>On your computer, remember a specific folder in the folder tools first.</Text>}
   {canReceive&&act(Platform.OS==='web'?'Pair a receiving browser':'Pair this Android device',()=>setMode('receiver'),grant?'tile':'primary')}
  </>}
  {ready&&remote.status==='invited'&&!local&&!damaged&&!mode&&canReceive&&act('Enter computer invitation',()=>setMode('receiver'),'primary')}
  {mode==='sender'&&grant&&!local&&<View style={styles.review}>
   <Text style={styles.label}>{grant.label}</Text><Text style={styles.note}>Pair a receiving device for this remembered folder and its subfolders. The invitation lasts ten minutes; the computer must approve the other device before any list can be sent.</Text>
   {act('Create device invitation',startInvitation,'primary')}{act('Cancel pairing',()=>setMode(null))}
  </View>}
  {mode==='receiver'&&!local&&<View style={styles.review}>
   <Text style={styles.label}>Enter the private invitation</Text><Text style={styles.note}>Use the 64-character code displayed by your computer. It stays on your devices. The computer must approve your request.</Text>
   <TextInput accessibilityLabel="Private pairing invitation" value={code} onChangeText={setCode} autoCorrect={false} autoCapitalize="none" maxLength={80} editable={!busy&&!disabled} style={styles.input}/>
   {act('Request paired connection',join,'primary',!normalizePeerCode(code))}{act('Cancel pairing',()=>{setMode(null);setCode('');})}
  </View>}
  {remote&&remote.status!=='none'&&!mode&&<View style={styles.review}>
   <Text style={styles.kicker}>{remote.status==='active'?'PAIRED':remote.status==='requested'?'AWAITING COMPUTER APPROVAL':'INVITATION OPEN'} · {remote.pair_id?.slice(-8)}</Text>
   <Text style={styles.note}>Expires {remote.expires_at?formatFileTimestamp(Date.parse(remote.expires_at),zone):'unverified'}.</Text>
   {!status&&<Text style={styles.note}>This account has a connection, but this device has no verified device key for it. You can revoke it without reading any list.</Text>}
   {inviteVisible&&<>
    <Text style={styles.label}>Private device invitation</Text><TextInput accessibilityLabel="Generated pairing invitation" value={formatPeerCode(invitation!.code)} editable={false} multiline selectTextOnFocus style={styles.input}/>
    {typeof navigator!=='undefined'&&navigator.clipboard&&act('Copy pairing invitation',()=>{void navigator.clipboard.writeText(formatPeerCode(invitation!.code)).then(()=>{if(mounted.current)setNotice('Invitation copied. Keep it private.');},()=>{if(mounted.current)setNotice('Select and copy the invitation manually.');});})}
   </>}
   {sender&&status?.phase==='invited'&&!inviteVisible&&<Text style={styles.note}>The invitation code is not stored. If you did not copy it, revoke this invitation and create a new one.</Text>}
   {sender&&grant&&grant.revision===local?.scopeId&&<Text style={styles.label}>Folder: {grant.label}</Text>}
   {status?.receiver_id&&<View style={styles.deviceCode}><Text style={styles.kicker}>RECEIVING DEVICE CODE</Text><Text style={styles.code}>{status.receiver_id.slice(-8).toUpperCase()}</Text></View>}
   {sender&&status?.phase==='requested'&&<>
    <Text style={styles.note}>Compare this code on the receiving device. Approve only if they match.</Text>
    {act('Approve receiving device',approve,'primary',!grant||grant.revision!==local?.scopeId)}
   </>}
   {receiver&&status?.phase==='requested'&&<Text style={styles.note}>Waiting for the computer to explicitly approve this device.</Text>}
   {active&&sender&&(!grant||grant.revision!==local?.scopeId)&&<Text style={styles.note}>The original remembered folder is no longer connected. Revoke this pair and choose a new folder if needed.</Text>}
   {active&&sender&&!prepared&&status?.message_outcome!=='pending'&&act('Check paired folder',prepare,'primary',!grant||grant.revision!==local?.scopeId)}
   {active&&status?.message_outcome==='pending'&&<><Text style={styles.label}>One encrypted list is waiting</Text>
    {status.pending_expires_at&&<Text style={styles.note}>Available until {formatFileTimestamp(Date.parse(status.pending_expires_at),zone)}.</Text>}
    {receiver&&act('Open paired folder list',receive,'primary',!canReceive||status.sequence<=(local?.lastReceived??0))}
    {sender&&(!discard?act('Discard pending paired list',()=>setDiscard(true)):<>{act('Confirm discard paired list',discardPending,'danger')}{act('Keep pending list',()=>setDiscard(false))}</>)}
   </>}
   {active&&status?.message_outcome&&status.message_outcome!=='pending'&&<Text style={styles.note}>Last encrypted list: {status.message_outcome}.</Text>}
  </View>}
  {prepared&&active&&sender&&<View style={styles.review}>
   <Text accessibilityRole="header" style={styles.label}>Review {prepared.snapshot.files.length} filenames</Text>
   <Text style={styles.note}>Captured {formatFileTimestamp(prepared.snapshot.capturedAt,zone)}. Only reviewed names and reported dates will be sent, encrypted. Upload happens only if you confirm. An unopened list expires in ten minutes and is erased on revoke or the next connection request after expiry.</Text>
   {prepared.snapshot.files.slice(page*pageSize,(page+1)*pageSize).map((f,i)=><View key={page*pageSize+i} style={styles.file}><Text style={styles.label}>{f.name}</Text><Text style={styles.note}>{formatFileTimestamp(f.modifiedAt,zone)}</Text></View>)}
   {pages>1&&<View style={styles.row}>{act('Previous names',()=>setPage(v=>v-1),'tile',page===0)}<Text style={styles.note}>{page+1}/{pages}</Text>{act('Next names',()=>setPage(v=>v+1),'tile',page===pages-1)}</View>}
   {act(outgoing?'Retry exact encrypted list':'Send encrypted paired list',send,'primary')}{act('Discard prepared list',clearDraft)}
  </View>}
  {waiting&&<View style={styles.review}><Text style={styles.label}>Wait for the local clock</Text>{act('Review after clock catches up',reviewWaiting,'primary')}{act('Discard received list',()=>setWaiting(null))}</View>}
  {remote?.pair_id&&remote.status!=='none'&&(!revoke?act('Revoke paired connection',()=>setRevoke(true),'danger'):<View style={styles.review}>
   <Text style={styles.note}>Revoke this exact pairing on both devices and erase its queued encrypted list? Saved clues and original files remain unchanged.</Text>{act('Confirm revoke paired connection',disconnect,'danger')}{act('Keep paired connection',()=>setRevoke(false))}
  </View>)}
  {local&&remote&&remote.pair_id!==local.pairId&&(!forget?act('Forget old local connection',()=>setForget(true)):<>{act('Confirm forget old connection',clearLocal,'danger')}{act('Keep old local connection',()=>setForget(false))}</>)}
  {damaged&&(!repair?act('Review unreadable local connection',()=>setRepair(true)):<>{act('Remove unreadable local connection',clearUnreadable,'danger')}{act('Cancel local repair',()=>setRepair(false))}</>)}
  {act('Refresh paired connection',refreshAction)}
  {!!notice&&<Text accessibilityLiveRegion="polite" style={styles.note}>{notice}</Text>}
  {act('Back to folder tools',onClose)}
 </View>;
}
function retired(owner:string){try{return localStorage.getItem(deletedAccountReceiptKey(owner))!==null;}catch{return true;}}
const base=StyleSheet.create({
 panel:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:10,padding:12,gap:8},
 review:{backgroundColor:semantic.care.surface,borderColor:semantic.care.border,borderWidth:1,borderRadius:8,padding:10,gap:8},
 heading:{fontSize:17,fontWeight:'800',color:blue.ink},label:{fontSize:15,fontWeight:'800',color:semantic.care.ink},kicker:{fontSize:11,letterSpacing:.6,fontWeight:'800',color:semantic.care.ink},note:{fontSize:13,lineHeight:19,color:blue.ink},
 action:{minHeight:48,justifyContent:'center',alignItems:'center',paddingHorizontal:10,paddingVertical:8},dim:{opacity:.55},
 input:{minHeight:48,borderColor:blue.paperBorder,borderWidth:1,borderRadius:6,backgroundColor:blue.paper,color:blue.ink,padding:9,fontSize:14},
 deviceCode:{backgroundColor:blue.paper,borderColor:semantic.care.border,borderWidth:1,borderRadius:7,padding:8,gap:3},code:{fontSize:19,fontWeight:'800',letterSpacing:2,color:semantic.care.ink},
 file:{borderTopWidth:1,borderColor:semantic.care.border,paddingTop:7,gap:2},row:{flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:6},
});
