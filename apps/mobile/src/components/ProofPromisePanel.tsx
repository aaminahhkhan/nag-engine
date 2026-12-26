import {useEffect,useRef,useState} from 'react';
import {Image,Pressable,StyleSheet,Text,TextInput,View} from 'react-native';
import * as Crypto from 'expo-crypto';
import {formatProjectDate,parseProofPromiseLink,readAchievementCard,sameAchievementCard,safeAchievementBackupPhoto,type AchievementProofCard,type ProofBackupMeta,type ProofBackupList,type ProofPromiseLink} from '@foundation/core';
import {useAchievementProof} from '../lib/useAchievementProof';
import {listAchievementBackups,readAchievementBackup} from '../lib/achievementBackup';
import AsyncStorage from '../lib/accountStorage';
import {supabase} from '../lib/supabase';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';

type Props={owner:string;promiseId:string;startsAt:string;day:string;zone:string;disabled:boolean;onReviewChange:(active:boolean)=>void;onOpenShelf?:()=>void;onSaved?:()=>void};
type Reviewed={source:'device'|'backup';card:AchievementProofCard;meta?:ProofBackupMeta;requestId:string;day:string;zone:string};
const eligible=(date:string,startsAt:string)=>Number.isFinite(Date.parse(date))&&Date.parse(date)>=Date.parse(startsAt);
function Action({label,onPress,disabled=false,primary=false,selected=false}:{label:string;onPress:()=>void;disabled?:boolean;primary?:boolean;selected?:boolean}){
 const styles=usePaletteStyles(base);
 return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[styles.button,primary&&styles.primary,selected&&styles.selected,disabled&&styles.disabled]}><Text style={[styles.buttonText,selected&&styles.selectedText]}>{label}</Text></Pressable>;
}

export default function ProofPromisePanel(props:Props){
 const [open,setOpen]=useState(false);
 const change=useRef(props.onReviewChange);change.current=props.onReviewChange;
 useEffect(()=>()=>change.current(false),[props.owner,props.promiseId]);
 function close(){setOpen(false);change.current(false);}
 return open?<ProofEditor {...props} onClose={close} onSaved={()=>{close();props.onSaved?.();}}/>:
  <Action label="Attach photo and note" disabled={props.disabled} onPress={()=>{setOpen(true);change.current(true);}}/>;
}

function ProofEditor({owner,promiseId,startsAt,day,zone,onClose,onSaved,onOpenShelf}:Props&{onClose:()=>void}){
 const styles=usePaletteStyles(base);
 const archive=useAchievementProof(owner);
 const [source,setSource]=useState<'device'|'backup'>('device'),[list,setList]=useState<ProofBackupList|null>(null),[query,setQuery]=useState(''),[review,setReview]=useState<Reviewed|null>(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[ready,setReady]=useState(false);
 const live=useRef(true),locked=useRef(false),identity=useRef({owner,promiseId,day,zone});identity.current={owner,promiseId,day,zone};
 useEffect(()=>{live.current=true;return()=>{live.current=false}},[owner,promiseId]);
 const current=()=>live.current&&identity.current.owner===owner&&identity.current.promiseId===promiseId;
 const begin=()=>{if(locked.current||!current())return false;locked.current=true;setBusy(true);setNotice('');return true;};
 const finish=()=>{locked.current=false;if(current())setBusy(false);};
 async function readList(){
  if(!begin())return;
  try{const next=await listAchievementBackups(owner,current);if(current())setList(next);}catch(e){if(current())setNotice(e instanceof Error?e.message:'Could not open account copies.');}finally{finish();}
 }
 function choose(card:AchievementProofCard,meta?:ProofBackupMeta){
  if(!eligible(card.createdAt,startsAt)||!safeAchievementBackupPhoto(card.photo)){setNotice('Choose a readable photo and note saved after you made this promise.');return;}
  setReady(false);setNotice('');setReview({source:meta?'backup':'device',card,meta,requestId:Crypto.randomUUID(),day,zone});
 }
 async function chooseBackup(meta:ProofBackupMeta){
  if(!begin())return;
  try{const card=await readAchievementBackup(owner,meta,current);if(current())choose(card,meta);}catch(e){if(current())setNotice(e instanceof Error?e.message:'Could not open this copy.');}finally{finish();}
 }
 async function confirm(){
  if(!review||!ready||!begin())return;
  const r=review;
  try{
   if(!supabase)throw Error('Could not connect to save the proof reference.');
   const before=await supabase.auth.getSession();
   if(!current())return;if(before.error||before.data.session?.user.id!==owner){setNotice('Could not verify your signed-in account. Try again.');return;}
   if(identity.current.day!==r.day||identity.current.zone!==r.zone){setReview(null);setNotice('Your profile day or time zone changed. Review the memory again.');return;}
   if(r.source==='device'){
    const raw=await AsyncStorage.getItem('@lifequest/achievement-proof/v1/'+encodeURIComponent(owner)+'/'+r.card.id);
    let card:AchievementProofCard|null=null;try{card=readAchievementCard(raw?JSON.parse(raw):null);}catch{}
    if(!current())return;
    if(!card||!sameAchievementCard(card,r.card)){setReview(null);setNotice('This device memory changed or was removed. Open your memories again.');void archive.reload();return;}
   }
   if(!current())return;
   const {data,error}=await supabase.rpc('complete_proof_promise',{expected_owner:owner,expected_zone:r.zone,expected_day:r.day,expected_promise:promiseId,
    request_id:r.requestId,p_source:r.source,p_card_id:r.card.id,p_card_created_at:r.card.createdAt,p_backup_token:r.meta?.token??null});
   const after=await supabase.auth.getSession();
   if(!current()||after.error||after.data.session?.user.id!==owner)return;
   if(error){
    const message=error.message??'';
    if(/proof_already_linked|proof_backup_changed|proof_memory_date_changed|calendar_changed|active_proof_promise_required/.test(message)){
     setReview(null);setNotice(/proof_already_linked/.test(message)?'This memory already belongs to a finished promise. Choose a different one.':'The saved promise or memory changed. Review it again.');return;
    }
   }
   const receipt=!error&&parseProofPromiseLink(data,owner,promiseId);
   if(!receipt||receipt.id!==r.requestId||receipt.source!==r.source||receipt.cardId!==r.card.id||receipt.cardCreatedAt!==r.card.createdAt||receipt.reviewDay!==r.day||receipt.reviewZone!==r.zone||receipt.backupToken!==(r.meta?.token??null)){
    setNotice('Could not confirm this proof reference. Retry the same review or refresh saved promises.');return;
   }
   onSaved?.();
  }catch(e){if(current())setNotice(e instanceof Error?e.message:'Could not save this proof reference. Retry the same review.');}finally{finish();}
 }
 const matches=(value:string)=>value.toLowerCase().includes(query.trim().toLowerCase());
 const local=archive.cards.filter(c=>eligible(c.createdAt,startsAt)&&matches(c.title));
 const copies=(list?.rows??[]).filter(c=>eligible(c.createdAt,startsAt)&&matches(c.title));
 return <View style={styles.panel} testID={'proof-editor-'+promiseId}>
  <Text accessibilityRole="header" style={styles.title}>{review?'Review your proof memory':'Choose a proof memory'}</Text>
  <Text style={styles.copy}>X checks that you selected a saved photo and note. It cannot verify what happened. No extra Trust, Coins or XP; photos are not uploaded here.</Text>
  {review?<View style={styles.review}>
   <Image source={{uri:'data:'+review.card.photo.mime+';base64,'+review.card.photo.base64}} resizeMode="contain" style={styles.photo} accessible accessibilityLabel="Reviewed proof photo" onLoad={()=>setReady(true)} onError={()=>{setReady(false);setNotice('This photo could not be opened. Choose another memory.');}}/>
   <Text style={styles.title}>{review.card.title}</Text><Text style={styles.copy}>{review.card.note}</Text>
   <Text style={styles.copy}>{review.source==='device'?'Memory on this device. Only its ID and saved date are sent.':'Already-approved private account copy. Only its reference is saved.'}</Text>
   <Action label="Confirm proof reference" onPress={()=>void confirm()} primary disabled={busy||!ready}/>
   <Action label="Choose a different memory" onPress={()=>{setReview(null);setNotice('');}} disabled={busy}/>
  </View>:<>
   <View style={styles.row}><Action label="Device memories" selected={source==='device'} onPress={()=>{setSource('device');setQuery('');setNotice('');}} disabled={busy}/><Action label="Account copies" selected={source==='backup'} onPress={()=>{setSource('backup');setQuery('');void readList();}} disabled={busy}/></View>
   <TextInput accessibilityLabel="Find proof memory" value={query} onChangeText={setQuery} style={styles.input} placeholder="Find by title" placeholderTextColor={blue.secondary} editable={!busy}/>
   {source==='device'?<>
    {!archive.ready&&<Text style={styles.copy}>{archive.error||'Opening device memories…'}</Text>}
    {archive.error&&<Action label="Retry device memories" onPress={()=>void archive.reload()} disabled={busy}/>}
    {local.slice(0,12).map(c=><Action key={c.id} label={'Review memory: '+c.title} onPress={()=>choose(c)} disabled={busy}/>)}
    {archive.ready&&!local.length&&<Text style={styles.copy}>No matching photo and note saved after this promise started.</Text>}
   </>:<>
    {!list&&<Text style={styles.copy}>{busy?'Opening private account copies…':'Open account copies to try again.'}</Text>}
    {copies.slice(0,12).map(c=><Action key={c.id} label={'Review account copy: '+c.title} onPress={()=>void chooseBackup(c)} disabled={busy}/>)}
    {list&&!copies.length&&<Text style={styles.copy}>No matching private account copy. You do not need to upload anything; device memories work too.</Text>}
   </>}
   {(source==='device'?local.length:copies.length)>12&&<Text style={styles.copy}>Type a few letters to narrow your memories.</Text>}
   {onOpenShelf&&<Action label="Open personal achievements" onPress={()=>{onClose();onOpenShelf();}} disabled={busy}/>}
  </>}
  {!!notice&&<Text accessibilityRole="alert" style={styles.copy}>{notice}</Text>}
  <Action label="Close proof review" onPress={onClose} disabled={busy}/>
 </View>;
}

export function ProofPromiseReceipt({owner,promiseId}:{owner:string;promiseId:string}){
 const styles=usePaletteStyles(base);
 const [open,setOpen]=useState(false),[receipt,setReceipt]=useState<ProofPromiseLink|null>(null),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
 const generation=useRef(0);
 useEffect(()=>{++generation.current;setOpen(false);setReceipt(null);setNotice('');return()=>{generation.current++};},[owner,promiseId]);
 async function read(){
  if(!supabase||busy)return;const token=++generation.current;setOpen(true);setBusy(true);setNotice('');setReceipt(null);
  try{
   const before=await supabase.auth.getSession();if(token!==generation.current||before.error||before.data.session?.user.id!==owner)return;
   const {data,error}=await supabase.from('proof_promise_links').select('id,user_id,promise_id,result_id,source,card_id,card_created_at,review_day,review_zone,backup_token').eq('user_id',owner).eq('promise_id',promiseId).maybeSingle();
   const after=await supabase.auth.getSession();if(token!==generation.current)return;
   if(error||after.error||after.data.session?.user.id!==owner){setNotice('Could not verify this proof reference. Try again.');return;}
   if(!data){setNotice('No proof reference was saved for this promise.');return;}
   const parsed=parseProofPromiseLink(data,owner,promiseId);if(parsed)setReceipt(parsed);else setNotice('Could not verify this proof reference. Try again.');
  }catch{if(token===generation.current)setNotice('Could not verify this proof reference. Try again.');}
  finally{if(token===generation.current)setBusy(false);}
 }
 return <View style={{gap:6}} testID={'proof-receipt-'+promiseId}><Action label={open?'Hide proof reference':'View proof reference'} disabled={busy} onPress={()=>{if(open){++generation.current;setOpen(false);setReceipt(null);}else void read();}}/>
  {open&&<View style={styles.panel}>{busy?<Text style={styles.copy}>Opening saved reference…</Text>:receipt?<><Text style={styles.title}>{receipt.source==='device'?'Device memory reference':'Private account copy reference'}</Text><Text style={styles.copy}>Saved {formatProjectDate(receipt.reviewDay)}. Photo and note were reviewed, not independently verified. The original memory may later be removed. No automatic Trust, XP or Coins.</Text></>:<><Text style={styles.copy}>{notice}</Text><Action label="Retry proof reference" onPress={()=>void read()}/></>}</View>}
 </View>;
}
const base=StyleSheet.create({panel:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:7,padding:9,gap:8},
 review:{gap:7},row:{flexDirection:'row',flexWrap:'wrap',gap:6},title:{fontSize:14,fontWeight:'700',color:blue.ink},copy:{fontSize:13,lineHeight:19,color:blue.ink},
 button:{...buttons.tile,minHeight:44,paddingHorizontal:8,paddingVertical:7,justifyContent:'center',alignItems:'center'},primary:{...buttons.primary},buttonText:{...buttons.label,fontSize:12},selected:{...buttons.selected},selectedText:{...buttons.selectedLabel},disabled:{opacity:.5},photo:{width:'100%',height:145,backgroundColor:blue.paperBorder,borderRadius:5},input:{minHeight:44,borderWidth:1,borderColor:blue.paperBorder,borderRadius:6,backgroundColor:blue.paper,color:blue.ink,paddingHorizontal:8,fontSize:14}});
