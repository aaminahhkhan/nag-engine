import {useEffect,useMemo,useRef,useState} from 'react';
import {Image,Keyboard,Pressable,StyleSheet,Text,TextInput,View} from 'react-native';
import * as Crypto from 'expo-crypto';
import {formatProjectDate,profileDayKey,parseProofPromiseLink,safeAchievementBackupPhoto,type AchievementProofCard,type ProofBackupMeta,type ProofBackupList,type ProofPromiseLink} from '@foundation/core';
import {useAchievementProof} from '../lib/useAchievementProof';
import {listAchievementBackups,readAchievementBackup} from '../lib/achievementBackup';
import {supabase} from '../lib/supabase';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';

type Props={owner:string;promiseId:string;startsAt:string;day:string;zone:string;disabled:boolean;onReviewChange:(active:boolean)=>void;onOpenShelf?:()=>void;onSaved?:()=>void};
type Reviewed={source:'device'|'backup';card:AchievementProofCard;meta?:ProofBackupMeta;requestId:string;day:string;zone:string};
const eligible=(date:string,startsAt:string)=>Number.isFinite(Date.parse(date))&&Date.parse(date)>=Date.parse(startsAt);
const PAGE_SIZE=6;
const savedStamp=(date:string,zone:string)=>{try{return new Intl.DateTimeFormat('en-GB',{timeZone:zone,day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).format(new Date(date));}catch{return date;}};
type MemoryMeta={id:string;title:string;createdAt:string};
function memoryRows<T extends MemoryMeta>(rows:readonly T[],startsAt:string,zone:string){
 const ordered=rows.filter(c=>eligible(c.createdAt,startsAt)).slice().sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt)||a.id.localeCompare(b.id));
 const totals=new Map<string,number>(),seen=new Map<string,number>();
 const titleKey=(c:T)=>c.title.trim().toLocaleLowerCase();
 for(const c of ordered){const k=titleKey(c);totals.set(k,(totals.get(k)??0)+1);}
 const dateFormat=new Intl.DateTimeFormat('en-GB',{timeZone:zone,day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
 return ordered.map(card=>{const k=titleKey(card),index=(seen.get(k)??0)+1;seen.set(k,index);
  const total=totals.get(k)??1,stamp=new Date(card.createdAt),savedDay=profileDayKey(stamp,zone);
  return {card,description:'Saved '+dateFormat.format(stamp)+(total>1?' · '+index+' of '+total+' with this title':''),day:savedDay??'',duplicate:total>1};
 });
}
function Action({label,onPress,disabled=false,primary=false,selected=false,display=label}:{label:string;onPress:()=>void;disabled?:boolean;primary?:boolean;selected?:boolean;display?:string}){
 const styles=usePaletteStyles(base);
 return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled,selected}} disabled={disabled} onPress={onPress} style={[styles.button,primary&&styles.primary,selected&&styles.selected,disabled&&styles.disabled]}><Text style={[styles.buttonText,selected&&styles.selectedText]}>{display}</Text></Pressable>;
}

export default function ProofPromisePanel(props:Props){
 const [open,setOpen]=useState(false);
 const change=useRef(props.onReviewChange);change.current=props.onReviewChange;
 useEffect(()=>()=>change.current(false),[props.owner,props.promiseId]);
 function close(){setOpen(false);change.current(false);}
 return open?<ProofEditor key={props.owner+'/'+props.promiseId} {...props} onClose={close} onSaved={()=>{close();props.onSaved?.();}}/>:
  <Action label="Attach photo and note" disabled={props.disabled} onPress={()=>{setOpen(true);change.current(true);}}/>;
}

function ProofEditor({owner,promiseId,startsAt,day,zone,onClose,onSaved,onOpenShelf}:Props&{onClose:()=>void}){
 const styles=usePaletteStyles(base);
 const archive=useAchievementProof(owner);
 const [source,setSource]=useState<'device'|'backup'>('device'),[list,setList]=useState<ProofBackupList|null>(null),[query,setQuery]=useState(''),[page,setPage]=useState(0),[review,setReview]=useState<Reviewed|null>(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[ready,setReady]=useState(false),[photoFailed,setPhotoFailed]=useState(false);
 const reviewKey=useRef<string|null>(null);reviewKey.current=review?.requestId??null;
 const live=useRef(true),locked=useRef(false),identity=useRef({owner,promiseId,day,zone,startsAt});identity.current={owner,promiseId,day,zone,startsAt};
 useEffect(()=>{live.current=true;return()=>{live.current=false}},[owner,promiseId]);
 const current=()=>live.current&&identity.current.owner===owner&&identity.current.promiseId===promiseId;
 const begin=()=>{if(locked.current||!current())return false;locked.current=true;setBusy(true);setNotice('');Keyboard.dismiss();return true;};
 const finish=()=>{locked.current=false;if(current())setBusy(false);};
 async function readList(){
  if(!begin())return;
  setList(null);setPage(0);try{const next=await listAchievementBackups(owner,current);if(current())setList(next);}catch(e){if(current())setNotice(e instanceof Error?e.message:'Could not open account copies.');}finally{finish();}
 }
 function choose(card:AchievementProofCard,meta?:ProofBackupMeta){
  if(!eligible(card.createdAt,startsAt)||!safeAchievementBackupPhoto(card.photo)){setNotice('Choose a readable photo and note saved after you made this promise.');return;}
  Keyboard.dismiss();setReady(false);setPhotoFailed(false);setNotice('');setReview({source:meta?'backup':'device',card,meta,requestId:Crypto.randomUUID(),day,zone});
 }
 async function chooseBackup(meta:ProofBackupMeta){
  if(!begin())return;
  try{const card=await readAchievementBackup(owner,meta,current);if(current())choose(card,meta);}catch(e){if(current()){setList(null);setPage(0);setNotice(e instanceof Error?e.message:'Could not open this copy.');}}finally{finish();}
 }
 async function confirm(){
  if(!review||!ready||photoFailed||!begin())return;
  const r=review;
  try{
   if(!supabase)throw Error('Could not connect to save the proof reference.');
   const before=await supabase.auth.getSession();
   if(!current())return;if(before.error||before.data.session?.user.id!==owner){setNotice('Could not verify your signed-in account. Try again.');return;}
   const sameCalendar=()=>current()&&identity.current.day===r.day&&identity.current.zone===r.zone&&profileDayKey(new Date(),r.zone)===r.day&&eligible(r.card.createdAt,identity.current.startsAt);
   const expire=()=>{setReview(null);setReady(false);setNotice('Your profile day or time zone changed. Review the memory again.');};
   if(!sameCalendar()){expire();return;}
   const save=()=>supabase!.rpc('complete_proof_promise',{expected_owner:owner,expected_zone:r.zone,expected_day:r.day,expected_promise:promiseId,
    request_id:r.requestId,p_source:r.source,p_card_id:r.card.id,p_card_created_at:r.card.createdAt,p_backup_token:r.meta?.token??null});
   // Hold the same cooperative source lock used by the achievement shelf
   // through the exact reference request. No photo or note travels to SQL.
   const response=r.source==='device'?await archive.transferCurrent(r.card,async(active,verify)=>{
    if(!active()||!await verify()||!sameCalendar())return null;
    return save();
   }):{ok:true as const,value:await save()};
   if(!current())return;
   if(!sameCalendar()){setReview(null);setReady(false);setNotice('Your profile day or time zone changed during the request. Refresh saved promises to check the result.');return;}
   if(!response.ok||!response.value){
    setReview(null);setReady(false);setNotice('This device memory changed or was removed. Open your memories again.');void archive.reload();return;
   }
   const {data,error}=response.value;
   const after=await supabase.auth.getSession();
   if(!current()||after.error||after.data.session?.user.id!==owner)return;
   if(error){
    const message=error.message??'';
    if(/proof_already_linked|proof_backup_changed|proof_memory_date_changed|calendar_changed|active_proof_promise_required/.test(message)){
     setReview(null);setReady(false);if(/proof_backup_changed/.test(message)){setList(null);setPage(0);}setNotice(/proof_already_linked/.test(message)?'This memory already belongs to a finished promise. Choose a different one.':'The saved promise or memory changed. Review it again.');return;
    }
   }
   const receipt=!error&&parseProofPromiseLink(data,owner,promiseId);
   if(!receipt||receipt.id!==r.requestId||receipt.source!==r.source||receipt.cardId!==r.card.id||receipt.cardCreatedAt!==r.card.createdAt||receipt.reviewDay!==r.day||receipt.reviewZone!==r.zone||receipt.backupToken!==(r.meta?.token??null)){
    setNotice('Could not confirm this proof reference. Retry the same review or refresh saved promises.');return;
   }
   onSaved?.();
  }catch(e){if(current())setNotice(e instanceof Error?e.message:'Could not save this proof reference. Retry the same review.');}finally{finish();}
 }
 const localRows=useMemo(()=>memoryRows(archive.cards,startsAt,zone),[archive.cards,startsAt,zone]);
 const copyRows=useMemo(()=>memoryRows(list?.rows??[],startsAt,zone),[list,startsAt,zone]);
 const term=query.trim().toLocaleLowerCase();
 const matches=(row:{card:MemoryMeta;day:string})=>!term||row.card.title.toLocaleLowerCase().includes(term)||row.day===term;
 const all=source==='device'?localRows.filter(matches):copyRows.filter(matches);
 const lastPage=Math.max(0,Math.ceil(all.length/PAGE_SIZE)-1),visiblePage=Math.min(page,lastPage);
 const selectedRow=review?(review.source==='device'?localRows:copyRows).find(r=>r.card.id===review.card.id):null;
 const stale=!!review&&(day!==review.day||zone!==review.zone||!eligible(review.card.createdAt,startsAt));
 const openSource=(next:'device'|'backup')=>{setSource(next);setQuery('');setPage(0);setNotice('');Keyboard.dismiss();if(next==='backup')void readList();};
 return <View style={styles.panel} testID={'proof-editor-'+promiseId}>
  <View style={styles.top}><Text accessibilityRole="header" style={[styles.heading,styles.headingGrow]}>{review?'Review your proof memory':'Choose a proof memory'}</Text><Action label="Close proof review" display="Close" onPress={onClose} disabled={busy}/></View>
  {!review&&<Text style={styles.copy}>Select a saved photo and note. No upload or automatic rewards.</Text>}
  {review?<View style={styles.review}>
   <Image key={review.requestId} source={{uri:'data:'+review.card.photo.mime+';base64,'+review.card.photo.base64}} resizeMode="contain" style={styles.photo} accessible accessibilityLabel="Reviewed proof photo" onLoad={()=>{if(reviewKey.current===review.requestId){setPhotoFailed(false);setReady(true);}}} onError={()=>{if(reviewKey.current===review.requestId){setReady(false);setPhotoFailed(true);setNotice('This photo could not be opened. Choose another memory.');}}}/>
   <Text style={styles.title}>{review.card.title}</Text><Text style={styles.meta}>{selectedRow?.description??'Saved '+formatProjectDate(profileDayKey(new Date(review.card.createdAt),review.zone)??review.day)}</Text><Text style={styles.copy}>{review.card.note}</Text>
   <Text style={styles.copy}>X cannot verify what happened. No extra Trust, Coins or XP.</Text>
   <Text style={styles.copy}>{review.source==='device'?'Memory on this device. Only its ID and saved date are sent.':'Already-approved private account copy. Only its reference is saved.'}</Text>
   {stale&&<Text accessibilityRole="alert" style={styles.warning}>Your profile day or time zone changed. Review the memory again.</Text>}
   <Text style={styles.meta}>{ready?'Photo ready to review.':photoFailed?'Photo unavailable.':'Opening reviewed photo…'}</Text>
   <Action label="Confirm proof reference" onPress={()=>void confirm()} primary disabled={busy||!ready||stale}/>
   <Action label="Choose a different memory" onPress={()=>{setReview(null);setReady(false);setNotice('');}} disabled={busy}/>
  </View>:<>
   <View style={styles.row}><View style={styles.cell}><Action label="Device memories" selected={source==='device'} onPress={()=>openSource('device')} disabled={busy}/></View><View style={styles.cell}><Action label="Account copies" selected={source==='backup'} onPress={()=>openSource('backup')} disabled={busy}/></View></View>
   <TextInput accessibilityLabel="Find proof memory" value={query} onChangeText={value=>{setQuery(value);setPage(0);}} style={styles.input} maxLength={80} placeholder="Title or YYYY-MM-DD" placeholderTextColor={blue.secondary} editable={!busy}/>
   <Text style={styles.meta}>Saved in your profile time. Same titles have separate numbers.</Text>
   {source==='device'?<>
    {!archive.ready&&<Text style={styles.copy}>{archive.error||'Opening device memories…'}</Text>}
    {!!archive.error&&archive.ready&&<Text style={styles.warning}>{archive.error}</Text>}
    {archive.error&&<Action label="Retry device memories" onPress={()=>{setPage(0);void archive.reload();}} disabled={busy}/>}
    {archive.ready&&!all.length&&<Text style={styles.copy}>No matching photo and note saved after this promise started.</Text>}
   </>:<>
    {!list&&<Text style={styles.copy}>{busy?'Opening private account copies…':'Open account copies to try again.'}</Text>}
    {list&&!all.length&&<Text style={styles.copy}>No matching private account copy. You do not need to upload anything; device memories work too.</Text>}
   </>}
   {all.length>0&&<>
    <View style={styles.pager}>
     <Action label="Previous proof memories" display="Previous" onPress={()=>setPage(visiblePage-1)} disabled={busy||visiblePage===0}/>
     <Text accessibilityLiveRegion="polite" style={styles.meta}>{visiblePage*PAGE_SIZE+1}–{Math.min(all.length,(visiblePage+1)*PAGE_SIZE)} of {all.length}</Text>
     <Action label="Next proof memories" display="Next" onPress={()=>setPage(visiblePage+1)} disabled={busy||visiblePage===lastPage}/>
    </View>
    {all.slice(visiblePage*PAGE_SIZE,(visiblePage+1)*PAGE_SIZE).map(({card,description,duplicate})=><Pressable key={card.id} testID={'proof-memory-option-'+card.id}
      accessibilityRole="button" accessibilityLabel={(source==='device'?'Review memory: ':'Review account copy: ')+card.title+(duplicate?' · '+description:'')}
      accessibilityHint={description} disabled={busy} onPress={()=>{'photo' in card?choose(card):void chooseBackup(card);}} style={[styles.memoryRow,busy&&styles.disabled]}>
      <View style={styles.memoryText}><Text style={styles.memoryTitle}>{card.title}</Text><Text style={styles.memoryMeta}>{description}</Text></View><Text style={styles.memoryTitle}>›</Text>
     </Pressable>)}
   </>}
   {source==='backup'&&<Action label="Refresh account copies" onPress={()=>void readList()} disabled={busy}/>}
   {onOpenShelf&&<Action label="Open personal achievements" onPress={()=>{onClose();onOpenShelf();}} disabled={busy}/>}
  </>}
  {!!notice&&<Text accessibilityRole="alert" style={styles.warning}>{notice}</Text>}
 </View>;
}

export function ProofPromiseReceipt({owner,promiseId}:{owner:string;promiseId:string}){
 const styles=usePaletteStyles(base);
 const [open,setOpen]=useState(false),[receipt,setReceipt]=useState<ProofPromiseLink|null>(null),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
 const generation=useRef(0);
 useEffect(()=>{++generation.current;setOpen(false);setReceipt(null);setNotice('');setBusy(false);return()=>{generation.current++};},[owner,promiseId]);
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
  {open&&<View style={styles.panel}>{busy?<Text style={styles.copy}>Opening saved reference…</Text>:receipt?<><Text style={styles.title}>{receipt.source==='device'?'Device memory reference':'Private account copy reference'}</Text><Text style={styles.copy}>Saved {formatProjectDate(receipt.reviewDay)}. Photo and note were reviewed, not independently verified. The original memory may later be removed. No automatic Trust, XP or Coins.</Text><Text style={styles.meta}>Original memory saved {savedStamp(receipt.cardCreatedAt,receipt.reviewZone)} ({receipt.reviewZone}).</Text><Text selectable style={styles.meta}>Memory reference: {receipt.cardId}</Text></>:<><Text style={styles.copy}>{notice}</Text><Action label="Retry proof reference" onPress={()=>void read()}/></>}</View>}
 </View>;
}
const base=StyleSheet.create({panel:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:7,padding:9,gap:8},
 top:{flexDirection:'row',alignItems:'center',gap:6},headingGrow:{flex:1,minWidth:0},review:{gap:8,backgroundColor:semantic.care.surface,borderColor:semantic.care.border,borderWidth:1,borderRadius:8,padding:8},heading:{fontSize:18,lineHeight:23,fontWeight:'800',color:blue.ink},row:{flexDirection:'row',gap:6},cell:{flex:1,minWidth:0},pager:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:4},memoryRow:{minHeight:54,padding:8,borderRadius:8,borderWidth:1,borderColor:semantic.plan.border,backgroundColor:semantic.plan.surface,flexDirection:'row',alignItems:'center',gap:8},memoryText:{flex:1,minWidth:0,gap:3},memoryTitle:{fontSize:14,lineHeight:19,fontWeight:'700',color:semantic.plan.ink},memoryMeta:{fontSize:12,lineHeight:17,color:semantic.plan.ink},meta:{fontSize:12,lineHeight:17,color:blue.secondary},warning:{fontSize:13,lineHeight:19,color:blue.ink,fontWeight:'700'},title:{fontSize:14,fontWeight:'700',color:blue.ink},copy:{fontSize:13,lineHeight:19,color:blue.ink},
 button:{...buttons.tile,minHeight:44,paddingHorizontal:8,paddingVertical:7,justifyContent:'center',alignItems:'center'},primary:{...buttons.primary},buttonText:{...buttons.label,fontSize:12},selected:{...buttons.selected},selectedText:{...buttons.selectedLabel},disabled:{opacity:.5},photo:{width:'100%',height:145,backgroundColor:blue.paperBorder,borderRadius:5},input:{minHeight:44,borderWidth:1,borderColor:blue.paperBorder,borderRadius:6,backgroundColor:blue.paper,color:blue.ink,paddingHorizontal:8,fontSize:14}});
