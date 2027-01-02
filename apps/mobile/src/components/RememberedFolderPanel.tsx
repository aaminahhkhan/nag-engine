import {useEffect,useRef,useState} from 'react';
import {Platform,Pressable,StyleSheet,Text,View} from 'react-native';
import {deletedAccountReceiptKey} from '@foundation/core';
import {accountIsDeleted,accountStorageUnavailable} from '../lib/accountStorage';
import {supabase} from '../lib/supabase';
import {chooseRememberedFolder,createRememberedFolder,forgetDamagedRememberedFolder,readRememberedFolder,rememberedFolderAvailable,replaceRememberedFolder,scanRememberedFolder,type RememberedFolder} from '../lib/rememberedFolder';
import {folderPickNotice,type FolderPickResult} from '../lib/folderMetadata';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import {blueHourButtons as art} from '../theme/blueHourButtons';

export function computerFolderSupported(){return Platform.OS==='web'&&rememberedFolderAvailable();}
export function computerFolderManagementAvailable(){return Platform.OS==='web'&&typeof indexedDB!=='undefined';}

type Props={owner:string;scope:string;disabled:boolean;onResult?:(result:FolderPickResult)=>void;managementOnly?:boolean;onClose?:()=>void};
type State={kind:'loading'|'unavailable'}|{kind:'ready';folder:RememberedFolder|null};
/** One remembered, owner-scoped read-only folder on this browser. No implicit
 * scan when the screen opens, no permission request except on an explicit
 * button, and no saved clue or transfer until the existing review confirms. */
export default function RememberedFolderPanel({owner,scope,disabled,onResult,managementOnly=false,onClose}:Props){
 const styles=usePaletteStyles(base),buttons=usePaletteStyles(art);
 const [state,setState]=useState<State>({kind:'loading'}),[candidate,setCandidate]=useState<RememberedFolder|null>(null);
 const [busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[forget,setForget]=useState(false),[forgetDamaged,setForgetDamaged]=useState(false);
 const latest=useRef({owner,scope,disabled,onResult});latest.current={owner,scope,disabled,onResult};
 const mounted=useRef(false),epoch=useRef(0),lock=useRef(false);
 const current=(at:number)=>mounted.current&&epoch.current===at&&latest.current.owner===owner&&latest.current.scope===scope&&!latest.current.disabled&&
   !accountIsDeleted(owner)&&!accountStorageUnavailable(owner)&&!hasRetirement(owner);
 const verify=async(at:number)=>{
  if(!current(at)||!supabase)return false;
  const session=await supabase.auth.getSession();
  return !session.error&&session.data.session?.user.id===owner&&current(at);
 };
 const refresh=async(at:number)=>{
  if(!await verify(at)){if(current(at))setState({kind:'unavailable'});return;}
  const folder=await readRememberedFolder(owner);
  if(await verify(at)){setState({kind:'ready',folder});setCandidate(null);setForget(false);setForgetDamaged(false);}
 };
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;epoch.current++;};},[]);
 useEffect(()=>{
  const at=++epoch.current;setState({kind:'loading'});setCandidate(null);setNotice('');setForget(false);setForgetDamaged(false);
  if(disabled){setState({kind:'unavailable'});return;}
  void refresh(at).catch(()=>{if(current(at))setState({kind:'unavailable'});});
 },[owner,scope,disabled]);
 async function run(fn:(at:number)=>Promise<void>){
  if(disabled||lock.current)return;
  lock.current=true;setBusy(true);setNotice('');
  const at=++epoch.current;
  try{await fn(at);}catch(error){if(current(at)){
   setNotice((error as {name?:string})?.name==='AbortError'?'Folder selection cancelled. Nothing was changed.':'Could not confirm the folder connection. Refresh its status and try again.');
  }}finally{lock.current=false;if(mounted.current)setBusy(false);}
 }
 const choose=()=>void run(async at=>{
  // No await before the native browser picker; it needs the active click.
  if(!current(at)||managementOnly||state.kind!=='ready'||state.folder||candidate)return;
  const handle=await chooseRememberedFolder();
  if(await verify(at))setCandidate(createRememberedFolder(owner,handle));
 });
 const remember=()=>void run(async at=>{
  if(!candidate||state.kind!=='ready'||state.folder||!await verify(at))return;
  const saved=await replaceRememberedFolder(owner,null,candidate,()=>current(at));
  if(!await verify(at))return;
  await refresh(at);
  if(current(at))setNotice(saved?'Folder remembered. Nothing has been checked or sent.':'A folder connection changed. Review the current connection.');
 });
 const remove=()=>void run(async at=>{
  if(state.kind!=='ready'||!state.folder||!forget||!await verify(at))return;
  const removed=await replaceRememberedFolder(owner,state.folder.revision,null,()=>current(at));
  if(!await verify(at))return;
  await refresh(at);
  if(current(at))setNotice(removed?'Folder forgotten. LifeQuest no longer holds its grant.':'The connection changed in another tab. No replacement was removed.');
 });
 const check=()=>void run(async at=>{
  if(managementOnly||!latest.current.onResult||state.kind!=='ready'||!state.folder||!current(at))return;
  const exact=state.folder;
  // Request browser permission only on this actual user gesture. Permission
  // does not read any files; verify the owner and the saved revision before
  // traversal, even if another tab replaced or removed the grant meanwhile.
  const allowed=await exact.handle.requestPermission({mode:'read'});
  const same=async()=>{
   if(!await verify(at))return false;
   const now=await readRememberedFolder(owner);
   return now?.revision===exact.revision&&current(at);
  };
  if(!await same()){await refresh(at);if(current(at))setNotice('The folder connection changed. No filenames were read or saved.');return;}
  if(allowed!=='granted'){setNotice('Folder access was not granted. Nothing was checked.');return;}
  const result=await scanRememberedFolder(exact.handle,same);
  if(!await same()){await refresh(at);if(current(at))setNotice('The folder connection changed during the check. Nothing was saved.');return;}
  if(result.status==='ok')latest.current.onResult?.(result);
  else setNotice(folderPickNotice(result.status));
 });
 const removeDamaged=()=>void run(async at=>{
  if(!forgetDamaged||state.kind!=='unavailable'||!await verify(at))return;
  const removed=await forgetDamagedRememberedFolder(owner,()=>current(at));
  if(!await verify(at))return;
  await refresh(at);
  if(current(at))setNotice(removed?'Unreadable folder connection removed. Original files and clues are unchanged.':'No unreadable connection was removed.');
 });
 const reload=()=>void run(async at=>{setState({kind:'loading'});try{await refresh(at);}catch{if(current(at))setState({kind:'unavailable'});}});
 const folder=state.kind==='ready'?state.folder:null;
 const action=(label:string,onPress:()=>void,tone:'primary'|'tile'|'danger'='tile',extraDisabled=false)=>{
  const inactive=busy||disabled||extraDisabled;
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled:inactive}} disabled={inactive}
   onPress={onPress} style={[buttons[tone],styles.action,inactive&&styles.disabled]}><Text style={tone==='danger'?buttons.dangerLabel:buttons.label}>{label}</Text></Pressable>;
 };
 return <View style={styles.panel} testID="remembered-computer-folder">
  <Text accessibilityRole="header" style={styles.heading}>Remembered computer folder</Text>
  <Text style={styles.note}>Only this browser, for this LifeQuest account. A connection never runs in the background. File names and dates are checked only when you ask.</Text>
  {managementOnly&&<Text style={styles.note}>The browser grant is not portable or included in exports. Forget it here, or remove access in your browser’s site permissions. Other devices are separate.</Text>}
  {state.kind==='loading'&&<Text style={styles.note}>Checking saved connection…</Text>}
  {state.kind==='unavailable'&&<>
   <Text style={styles.note}>Connection status is unavailable. No folder was checked.</Text>
   {!forgetDamaged?action('Review removal of unreadable connection',()=>setForgetDamaged(true)):<>
    <Text style={styles.note}>Remove an unreadable local connection only? A valid connection or another account’s connection cannot be removed this way.</Text>
    {action('Remove unreadable connection',removeDamaged,'danger')}
    {action('Cancel removal',()=>setForgetDamaged(false))}
   </>}
  </>}
  {state.kind==='ready'&&!folder&&!candidate&&<>
   <Text style={styles.note}>No folder remembered.</Text>
   {!managementOnly&&action('Choose computer folder',choose,'primary',!computerFolderSupported())}
  </>}
  {candidate&&<View style={styles.review}>
   <Text style={styles.label}>{candidate.label}</Text>
   <Text style={styles.note}>Remember access to this exact folder and its subfolders on this browser? Your browser may ask for permission again when you check. No file contents, paths or filenames have been read or sent.</Text>
   {action('Remember this folder',remember,'primary')}
   {action('Cancel folder connection',()=>setCandidate(null))}
  </View>}
  {folder&&<View style={styles.review}>
   <Text style={styles.kicker}>SAVED ON THIS BROWSER</Text><Text style={styles.label}>{folder.label}</Text>
   {!managementOnly&&!!onResult&&!forget&&action(busy?'Checking connection…':'Check remembered folder',check,'primary')}
   {!forget?action('Forget remembered folder',()=>setForget(true)):<>
    <Text style={styles.note}>Forget this exact connection? Saved clues and original files stay unchanged. If it was paired, revoke that pairing separately to erase any pending shared list.</Text>
    {action('Confirm forget folder',remove,'danger')}
    {action('Keep folder connection',()=>setForget(false))}
   </>}
  </View>}
  {!candidate&&!forget&&!forgetDamaged&&action('Refresh folder connection',reload)}
  {!!notice&&<Text accessibilityLiveRegion="polite" style={styles.note}>{notice}</Text>}
  {!!onClose&&action('Back to folder tools',onClose)}
 </View>;
}
function hasRetirement(owner:string){
 try{return typeof localStorage!=='undefined'&&localStorage.getItem(deletedAccountReceiptKey(owner))!==null;}catch{return true;}
}
const base=StyleSheet.create({
 panel:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:10,padding:12,gap:8},
 review:{backgroundColor:semantic.care.surface,borderColor:semantic.care.border,borderWidth:1,borderRadius:8,padding:10,gap:8},
 action:{minHeight:48,justifyContent:'center',alignItems:'center',paddingHorizontal:10,paddingVertical:8},disabled:{opacity:.55},
 heading:{fontSize:17,fontWeight:'800',color:blue.ink},label:{fontSize:15,fontWeight:'800',color:semantic.care.ink},kicker:{fontSize:11,letterSpacing:.6,fontWeight:'800',color:semantic.care.ink},note:{fontSize:13,lineHeight:19,color:blue.ink},
});
