import {usePaletteStyles} from '../theme/PlayerPalette';
import {useEffect,useLayoutEffect,useRef,useState,type ComponentRef} from 'react';
import {Image,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {PROOF_BACKUP_MAX_BYTES,PROOF_BACKUP_MAX_CARDS,sameAchievementCard,safeAchievementBackupPhoto,type AchievementProofCard,type ProofBackupList,type ProofBackupMeta} from '@foundation/core';
import {listAchievementBackups,readAchievementBackup,removeAchievementBackup,saveAchievementBackup} from '../lib/achievementBackup';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
import type {useAchievementProof} from '../lib/useAchievementProof';

type Review={kind:'upload';card:AchievementProofCard;revision:number}|{kind:'restore';card:AchievementProofCard}|{kind:'remove';meta:ProofBackupMeta;revision:number};
export default function AchievementBackupPanel({owner,archive,onBusyChange,onReviewChange,onClose,onReload}:{owner:string;archive:ReturnType<typeof useAchievementProof>;onBusyChange:(busy:boolean)=>void;onReviewChange:(pending:boolean)=>void;onClose:()=>void;onReload:()=>void}){
  const buttons=usePaletteStyles(paletteBase_buttons);
  const styles=usePaletteStyles(paletteBase_styles);

 const [source,setSource]=useState<'device'|'account'>('device'),[list,setList]=useState<ProofBackupList|null>(null),[review,setReview]=useState<Review|null>(null);
 const scroll=useRef<ComponentRef<typeof ScrollView>>(null);
 const [notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[photoReady,setPhotoReady]=useState(false);
 const live=useRef(true),lock=useRef(false),latest=useRef({owner,archive});
 latest.current={owner,archive};
 useEffect(()=>{live.current=true;return()=>{live.current=false;onBusyChange(false);};},[onBusyChange,owner]);
 const current=()=>live.current&&latest.current.owner===owner;
 useLayoutEffect(()=>{onReviewChange(!!review);return()=>onReviewChange(false);},[review,onReviewChange]);
 useLayoutEffect(()=>{scroll.current?.scrollTo({y:0,animated:false});},[review?.kind,source]);
 function begin(){
  if(lock.current||archive.busy||!current())return false;
  lock.current=true;setBusy(true);onBusyChange(true);setNotice('');return true;
 }
 function end(){lock.current=false;if(current()){setBusy(false);onBusyChange(false);}}
 function error(e:unknown){if(current())setNotice(e instanceof Error?e.message:'Couldn’t check the private backup. Try again.');}
 async function refresh(){
  if(!begin())return;
  try{const data=await listAchievementBackups(owner,current);if(current()){setList(data);setReview(null);setSource('account');}}
  catch(e){error(e);}finally{end();}
 }
 async function prepareUpload(card:AchievementProofCard){
  if(!begin())return;
  try{
   if(!safeAchievementBackupPhoto(card.photo)){setNotice('This older photo could not be verified for private transfer. Keep it on this device or choose a new normalized photo.');return;}
   // A read-only list establishes the reviewed revision. No photo bytes go
   // to the server until the separate confirmation below.
   const snapshot=await listAchievementBackups(owner,current);
   if(current()){
    setList(snapshot);setReview({kind:'upload',card,revision:snapshot.revision});
   }
  }catch(e){error(e);}finally{end();}
 }
 async function upload(){
  if(review?.kind!=='upload'||!begin())return;
  const chosen=review;
  try{
   const local=latest.current.archive.cards.find(c=>c.id===chosen.card.id);
   if(!local||!sameAchievementCard(local,chosen.card)||!safeAchievementBackupPhoto(chosen.card.photo)){setReview(null);setNotice('The local memory changed. Review it again before copying.');return;}
   const transferred=await latest.current.archive.transferCurrent(chosen.card,(sourceCurrent,verifyLocal)=>
    saveAchievementBackup(owner,chosen.revision,chosen.card,()=>current()&&sourceCurrent(),verifyLocal));
   if(!current())return;
   if(!transferred.ok){setReview(null);setNotice('The local memory changed. Review it again before copying.');return;}
   const result=transferred.value;
   if(result.outcome==='saved'||result.outcome==='already_saved'){
    setReview(null);setList(null);setNotice('Private account copy saved. Your device memory and rewards stayed unchanged.');
   }else if(result.outcome==='quota'){
    setReview(null);setNotice('Private backup limit reached. Remove a cloud copy first; your local memories are unchanged.');
   }else{
    setReview(null);setList(null);setNotice(result.outcome==='conflict'?'A different cloud copy uses this memory ID. Nothing was overwritten.':'Your backup list changed. Review the copy again before saving.');
   }
  }catch(e){error(e);}finally{end();}
 }
 async function prepareRestore(meta:ProofBackupMeta){
  if(!begin())return;
  try{const card=await readAchievementBackup(owner,meta,current);if(current()){setPhotoReady(false);setReview({kind:'restore',card});}}
  catch(e){error(e);}finally{end();}
 }
 async function restore(){
  if(review?.kind!=='restore'||!photoReady||!begin())return;
  const card=review.card;
  try{
   const existing=latest.current.archive.cards.find(c=>c.id===card.id);
   if(existing){
    setReview(null);setNotice(sameAchievementCard(existing,card)?'This exact memory is already on this device.':'A different memory has this ID locally. Nothing was replaced.');return;
   }
   if(!current())return;
   const saved=await latest.current.archive.save(card);
   if(current()){
    if(saved){setReview(null);setNotice('Restored this memory on this device. Your cloud copy remains private.');}
    else setNotice('Couldn’t restore the memory. Your cloud copy is unchanged.');
   }
  }catch(e){error(e);}finally{end();}
 }
 async function remove(){
  if(review?.kind!=='remove'||!begin())return;
  const selected=review;
  try{
   const result=await removeAchievementBackup(owner,selected.revision,selected.meta,current);
   if(!current())return;
   setReview(null);setList(null);
   setNotice(result.outcome==='removed'||result.outcome==='already_removed'?'Cloud copy removed. Your device memory was not deleted.':'The cloud copy changed. Review the backup list again before removing it.');
  }catch(e){error(e);}finally{end();}
 }
 const disabled=busy||archive.busy;
 const action=(label:string,onPress:()=>void,primary=false,unavailable=false,danger=false)=><Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled||unavailable} accessibilityState={{disabled:disabled||unavailable}}
  onPress={onPress} style={({pressed})=>[buttons.tile,styles.button,primary&&buttons.primary,danger&&styles.danger,(disabled||unavailable)&&styles.disabled,pressed&&buttons.pressed]}><Text style={[buttons.label,styles.buttonText]}>{label}</Text></Pressable>;
 return <View style={styles.root} testID="achievement-backup-panel">
  <View style={styles.backRow}><Text accessibilityRole="header" style={styles.screenHeading}>Private account backup</Text>{action('Close private backups',onClose)}</View>
  <ScrollView ref={scroll} style={styles.scroll} contentContainerStyle={styles.content}>
  {!!archive.error&&<View style={styles.panel}><Text style={styles.error} accessibilityLiveRegion="polite">{archive.error}</Text>{action('Reload memories',onReload)}</View>}
  {review?<View style={styles.panel} testID="proof-backup-review">
    <Text accessibilityRole="header" style={styles.heading}>{review.kind==='upload'?'Review private upload':review.kind==='restore'?'Review memory to restore':'Remove private cloud copy?'}</Text>
    {review.kind==='remove'?<><Text style={styles.title}>{review.meta.title}</Text><Text style={styles.note}>Only the account copy will be removed. Copies already restored on other devices remain until you remove them there. Rewards do not change.</Text></>:<>
      <Image source={{uri:'data:'+review.card.photo.mime+';base64,'+review.card.photo.base64}} resizeMode="contain" style={styles.photo} accessible accessibilityLabel="Reviewed backup photo"
        onLoad={review.kind==='restore'?()=>setPhotoReady(true):undefined}
        onError={review.kind==='restore'?()=>{setPhotoReady(false);setNotice('The cloud photo could not be opened. It will not be saved to this device.');}:undefined}/>
      <Text style={styles.title}>{review.card.title}</Text><Text style={styles.note}>{review.card.note}</Text>
      <Text style={styles.note}>{review.kind==='upload'?'Only this normalized photo, title and note will be uploaded to your private account. Your local memory stays here.':'Only this selected photo and note will be saved on this device. Existing memories are never overwritten.'}</Text>
    </>}
    {!!notice&&<Text accessibilityLiveRegion="polite" style={styles.error}>{notice}</Text>}
  </View>:<>
    <View style={styles.panel}>
     <Text accessibilityRole="header" style={styles.heading}>Your private copies</Text>
     <Text style={styles.note}>Your photos stay on this device unless you confirm an account copy. Restore on another signed-in device. Not public, not end-to-end encrypted, and no AI or reward effect.</Text>
     <Text style={styles.note}>Optional free storage: up to {PROOF_BACKUP_MAX_CARDS} copies or about {PROOF_BACKUP_MAX_BYTES/1_000_000} MB of encoded records. No automatic uploads.</Text>
     <View style={styles.actions}>{action('Device memories',()=>setSource('device'),source==='device')}{action(busy?'Checking private backups…':'View account backups',()=>void refresh(),source==='account')}</View>
     {!!notice&&<Text accessibilityLiveRegion="polite" style={styles.note}>{notice}</Text>}
    </View>
    {source==='device'?<View style={styles.panel}>
      <Text style={styles.title}>Memories on this device</Text>
      {!archive.cards.length&&<Text style={styles.note}>No memories on this device to back up.</Text>}
      {archive.cards.map(card=><View key={card.id} style={styles.line}><Text style={styles.note}>{card.title}</Text>{action('Back up: '+card.title,()=>void prepareUpload(card))}</View>)}
    </View>:<View style={styles.panel}>
      <Text style={styles.title}>Cloud copies{list?' · '+list.rows.length+'/'+PROOF_BACKUP_MAX_CARDS:''}</Text>
      {list?<><Text style={styles.note}>{Math.ceil(list.usedBytes/1024)} KB encoded · photos are only opened when you choose a restore.</Text>
        {!list.rows.length&&<Text style={styles.note}>No private account copies yet.</Text>}
        {list.rows.map(meta=><View key={meta.id} style={styles.line}>
          <Text style={styles.title}>{meta.title}</Text><Text style={styles.note}>Backed up {new Date(meta.backedUpAt).toLocaleDateString()}</Text>
          <View style={styles.actions}>{action('Review restore: '+meta.title,()=>void prepareRestore(meta))}
           {action('Remove cloud copy: '+meta.title,()=>setReview({kind:'remove',meta,revision:list.revision}),false,false,true)}</View>
        </View>)}</>:<Text style={styles.note}>Refresh the account list to see current copies.</Text>}
    </View>}
  </>}
  </ScrollView>
  {review&&<View style={styles.dock} testID="achievement-backup-dock">
   {review.kind==='remove'?action('Confirm remove cloud copy',()=>void remove(),false,false,true):
    review.kind==='upload'?action('Confirm private backup',()=>void upload(),true):action('Restore selected memory',()=>void restore(),true,!photoReady)}
   {action('Cancel backup review',()=>{setReview(null);setNotice('Nothing changed.');})}
  </View>}
 </View>;
}

const styles=StyleSheet.create({
 root:{flex:1,minHeight:0},scroll:{flex:1,minHeight:0},content:{padding:12,gap:10,paddingBottom:24},backRow:{flexDirection:'row',alignItems:'center',gap:7,padding:10},screenHeading:{color:blue.cream,fontSize:17,fontWeight:'800',flex:1},error:{color:blue.ember,fontSize:13,lineHeight:19,fontWeight:'700'},dock:{padding:10,gap:6,borderTopWidth:1,borderColor:blue.tileBorder,backgroundColor:blue.night},
 panel:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:8,gap:8,padding:12},
 heading:{color:blue.ink,fontWeight:'800',fontSize:17},title:{color:blue.ink,fontWeight:'700',fontSize:15},
 note:{color:blue.ink,fontSize:13,lineHeight:19},review:{gap:7,borderTopWidth:1,borderColor:blue.paperBorder,paddingTop:8},
 line:{gap:5,borderTopWidth:1,borderColor:blue.paperBorder,paddingVertical:7},
 photo:{width:'100%',height:155,backgroundColor:'#FFF8E7',borderRadius:6},
 actions:{flexDirection:'row',flexWrap:'wrap',gap:6},button:{minHeight:44,justifyContent:'center',alignItems:'center',paddingHorizontal:8,paddingVertical:6},buttonText:{textAlign:'center',fontSize:13},danger:{borderColor:blue.ember,backgroundColor:'#422735'},disabled:{opacity:.55},
});

const paletteBase_buttons=buttons;
const paletteBase_styles=styles;
