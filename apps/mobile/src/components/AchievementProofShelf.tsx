import {usePaletteStyles} from '../theme/PlayerPalette';
import {useCallback,useEffect,useLayoutEffect,useRef,useState,type ComponentRef} from 'react';
import {ActivityIndicator,Image,Modal,Platform,Pressable,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native';
import * as Crypto from 'expo-crypto';
import * as ImagePicker from 'expo-image-picker';
import {buildAchievementCard,validateAchievementDraft,type AchievementDraft,type AchievementProofCard} from '@foundation/core';
import {normalizeAchievementPhoto} from '../lib/normalizeAchievementPhoto';
import {useAchievementProof} from '../lib/useAchievementProof';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttonArt} from '../theme/blueHourButtons';
import AchievementBackupPanel from './AchievementBackupPanel';
import AchievementNoteShelf from './AchievementNoteShelf';
import {BlueHourReveal,RewardGlint} from './BlueHourMotion';
import type {AchievementLeaveGuard} from './AchievementsScreen';
import {usePanelKeyboard} from '../lib/usePanelKeyboard';

const blank=():AchievementDraft=>({title:'',note:'',photo:null});
const photoUri=(photo:NonNullable<AchievementDraft['photo']>)=>'data:'+photo.mime+';base64,'+photo.base64;

export default function AchievementProofShelf({owner,registerLeave,onBusyChange}:{owner:string;registerLeave?:(guard:AchievementLeaveGuard|null)=>void;onBusyChange?:(busy:boolean)=>void}){
 const art=usePaletteStyles(buttonArt),s=usePaletteStyles(styles);
 const archive=useAchievementProof(owner);
 const [draft,setDraft]=useState<AchievementDraft|null>(null);
 const [review,setReview]=useState<AchievementProofCard|null>(null);
 const [selected,setSelected]=useState<string|null>(null);
 const [removing,setRemoving]=useState(false);
 const [backup,setBackup]=useState(false);
 const [writtenOpen,setWrittenOpen]=useState(false),[writtenBusy,setWrittenBusy]=useState(false);
 const writtenGuard=useRef<AchievementLeaveGuard|null>(null);
 const registerWrittenLeave=useCallback((guard:AchievementLeaveGuard|null)=>{writtenGuard.current=guard;},[]);
 const [backupBusy,setBackupBusy]=useState(false);
 const [search,setSearch]=useState('');
 const [message,setMessage]=useState('');
 const [celebrate,setCelebrate]=useState<string|null>(null);
 const [picking,setPicking]=useState(false),[saving,setSaving]=useState(false),[photoReady,setPhotoReady]=useState(false),[photoRevision,setPhotoRevision]=useState(0);
 const [leave,setLeave]=useState<(()=>void)|null>(null);
 const activePhoto=useRef<AchievementDraft['photo']>(null);activePhoto.current=draft?.photo??null;
 const backupPending=useRef(false);
 const onBackupReview=useCallback((pending:boolean)=>{backupPending.current=pending;},[]);
 const picker=useRef(false),mutation=useRef(false),live=useRef(true);
 const scroll=useRef<ComponentRef<typeof ScrollView>>(null);
 const leavePanel=usePanelKeyboard(leave?'achievement-leave-review':null,()=>setLeave(null));
 useEffect(()=>{live.current=true;return()=>{live.current=false;};},[]);
 const blocked=archive.busy||picking||saving||backupBusy||writtenBusy;
 useLayoutEffect(()=>{onBusyChange?.(blocked);return()=>onBusyChange?.(false);},[blocked,onBusyChange]);
 const dirty=!!draft&&(!!draft.title.trim()||!!draft.note.trim()||!!draft.photo||!!review);
 const clearDraft=()=>{setDraft(null);setReview(null);setPhotoReady(false);setMessage('');};
 const closeBackup=()=>{setBackup(false);backupPending.current=false;};
 const resetLocal=()=>{clearDraft();setSelected(null);setRemoving(false);closeBackup();};
 function guard(next:()=>void){
   if(writtenOpen&&writtenGuard.current)return writtenGuard.current(next);
   if(blocked||picker.current||mutation.current||leave)return true;
   if(dirty||(backup&&backupPending.current)){setLeave(()=>next);return true;}
   return false;
 }
 useLayoutEffect(()=>{registerLeave?.(guard);return()=>registerLeave?.(null);});
 const request=(next:()=>void)=>{if(!guard(next))next();};
 const goLibrary=()=>request(resetLocal);
 const mode=backup?'backup':draft?(review?'review':'draft'):selected?(removing?'remove':'detail'):'library';
 useLayoutEffect(()=>{scroll.current?.scrollTo({y:0,animated:false});},[mode]);
 const action=(label:string,onPress:()=>void,disabled=blocked,kind:'tile'|'primary'|'danger'='tile')=>
   <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled}} disabled={disabled} onPress={onPress}
     style={({pressed})=>[s.button,kind==='primary'&&art.primary,kind==='danger'&&s.danger,disabled&&s.disabled,pressed&&art.pressed]}>
    <Text style={[art.label,kind==='danger'&&s.dangerText,s.buttonLabel]}>{label}</Text>
   </Pressable>;

 async function choosePhoto(camera=false){
   if(picker.current||!draft||review)return;
   picker.current=true;setPicking(true);setMessage('');onBusyChange?.(true);
   try{
    if(camera&&Platform.OS!=='web'){
      const result=await ImagePicker.requestCameraPermissionsAsync();
      if(!result.granted){if(live.current)setMessage('Camera access was not granted. You can choose a photo instead.');return;}
    }
    const options:ImagePicker.ImagePickerOptions={mediaTypes:['images'],quality:1,base64:false,allowsEditing:false};
    const result=camera?await ImagePicker.launchCameraAsync(options):await ImagePicker.launchImageLibraryAsync(options);
    if(!live.current||result.canceled)return;
    const photo=await normalizeAchievementPhoto(result.assets[0].uri);
    if(!live.current)return;
    if(!photo){setMessage('Could not fit this photo in the memory archive. Try another photo.');return;}
    // A repeated selection of the same image must get a fresh load receipt.
    setPhotoReady(false);setPhotoRevision(n=>n+1);
    setDraft(old=>old?{...old,photo}:old);
   }catch{if(live.current)setMessage('Could not open a photo. Try again.');}
   finally{picker.current=false;if(live.current)setPicking(false);}
 }
 function reviewDraft(){
   if(!draft)return;
   const error=validateAchievementDraft(draft);
   if(error){setMessage(error);return;}
   if(!photoReady){setMessage('Wait for the photo to open, or choose another one.');return;}
   const built=buildAchievementCard(Crypto.randomUUID(),draft,new Date().toISOString());
   if('error' in built){setMessage(built.error);return;}
   if(archive.cards.some(card=>card.title===built.card.title&&card.note===built.card.note&&card.photo.base64===built.card.photo.base64)){
     setMessage('X: “You’ve already kept this memory.”');return;
   }
   setMessage('');setReview(built.card);
 }
 async function save(){
   if(!review||mutation.current)return;
   mutation.current=true;setSaving(true);onBusyChange?.(true);
   try{
    if(await archive.save(review)&&live.current){setCelebrate(review.id);setSearch('');clearDraft();}
   }finally{mutation.current=false;if(live.current)setSaving(false);}
 }
 async function remove(id:string){
   if(mutation.current||!removing)return;
   mutation.current=true;setSaving(true);onBusyChange?.(true);
   try{if(await archive.remove(id)&&live.current){setSelected(null);setRemoving(false);setCelebrate(null);}}
   finally{mutation.current=false;if(live.current)setSaving(false);}
 }
 const photoFrame=(photo:NonNullable<AchievementDraft['photo']>,label:string,preview=false)=>
   <View style={s.photoFrame}><Image key={preview?'draft-photo-'+photoRevision:label} source={{uri:photoUri(photo)}} resizeMode="contain" style={s.photo}
    accessible accessibilityLabel={label} testID={preview?'achievement-draft-photo':'achievement-proof-photo'}
    onLoad={preview?()=>{if(activePhoto.current===photo)setPhotoReady(true);}:undefined}
    onError={preview?()=>{if(activePhoto.current===photo){setPhotoReady(false);setMessage('That photo could not be opened. Choose another one.');}}:undefined}/></View>;
 const current=archive.cards.find(card=>card.id===selected)??null;
 const visible=archive.cards.filter(card=>!search.trim()||(card.title+' '+card.note).toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
 const reload=()=>{closeBackup();setSelected(null);setRemoving(false);void archive.reload();};
 if(writtenOpen)return <AchievementNoteShelf owner={owner} registerLeave={registerWrittenLeave} onBusyChange={setWrittenBusy} onBack={()=>{setWrittenOpen(false);setWrittenBusy(false);}}/>;
 return <View style={s.root} testID="achievement-proof-shelf">
   {backup&&archive.ready?<AchievementBackupPanel owner={owner} archive={archive} onBusyChange={setBackupBusy} onReviewChange={onBackupReview} onClose={()=>request(closeBackup)} onReload={()=>request(reload)}/>:<>
   <ScrollView ref={scroll} style={s.scroll} contentContainerStyle={s.section} keyboardShouldPersistTaps="handled">
    {mode==='library'&&<View style={s.intro}>
     <Text accessibilityRole="header" style={s.heading}>Personal achievements</Text>
     <Text style={s.introCopy}>Keep the things that mattered to you.</Text>
     <Text style={s.introPrivacy}>Private on this device. No automatic upload, AI sharing or reward.</Text>
    </View>}
    {!!archive.error&&<><Text style={s.alert} accessibilityLiveRegion="polite">{archive.error}</Text>{archive.ready&&action('Reload memories',reload,blocked)}</>}
    {!archive.ready?(archive.error?action('Retry memories',()=>void archive.reload(),archive.busy):<ActivityIndicator color={blue.gold}/>):<>
     {mode==='library'&&<>
       <View style={s.libraryTop}>
        <Text style={s.count}>{archive.cards.length} saved {archive.cards.length===1?'memory':'memories'}</Text>
        <View style={s.twoActions}>{action('New achievement',()=>{setPhotoReady(false);setDraft(blank());setReview(null);setMessage('');setCelebrate(null);},blocked,'primary')}
        {action('Manage private backups',()=>{setBackup(true);setCelebrate(null);},blocked)}</View>
        {action('Written memories',()=>{setWrittenOpen(true);setCelebrate(null);},blocked)}
       </View>
       {celebrate&&<RewardGlint label="X: “…fine. That deserves a card.”"/>}
       {!!archive.cards.length&&<TextInput accessibilityLabel="Find a saved achievement" value={search} onChangeText={setSearch} style={s.search} placeholder="Find a memory" placeholderTextColor={blue.secondary}/>}
       {!archive.cards.length?<View style={s.empty}><Text style={s.copy}>A little shelf for your first achievement.</Text></View>:!visible.length?<View style={s.empty}><Text style={s.copy}>No memories match your search.</Text></View>:visible.map(card=><Pressable key={card.id} accessibilityRole="button" accessibilityLabel={'Open memory: '+card.title} disabled={blocked} onPress={()=>{setSelected(card.id);setRemoving(false);setCelebrate(null);}} style={({pressed})=>[s.tile,pressed&&s.pressed,blocked&&s.disabled]} testID="personal-achievement-card">
        <View style={s.thumbFrame}><Image source={{uri:photoUri(card.photo)}} resizeMode="contain" style={s.thumb} accessible accessibilityLabel="Saved achievement proof" testID="achievement-proof-photo"/></View>
        <View style={s.tileText}><Text style={s.cardTitle}>{card.title}</Text><Text style={s.copy} numberOfLines={2}>{card.note}</Text><Text style={s.privacy}>{new Date(card.createdAt).toLocaleDateString()}</Text><Text style={s.openText}>Open memory ›</Text></View>
       </Pressable>)}
     </>}
     {draft&&<BlueHourReveal trigger={review?'review':'draft'} enter style={s.card}>
       <Text accessibilityRole="header" style={s.cardTitle}>{review?'Review your memory':'New achievement'}</Text>
       {!review?<>
        <Text style={s.label}>What did you accomplish?</Text>
        <TextInput accessibilityLabel="Achievement title" value={draft.title} maxLength={80} editable={!blocked}
          onChangeText={title=>setDraft(old=>old?{...old,title}:old)} style={s.input} placeholder="e.g. Finished my first demo" placeholderTextColor={blue.secondary}/>
        <Text style={s.label}>Tell X about it</Text>
        <TextInput accessibilityLabel="Achievement note" value={draft.note} maxLength={500} multiline editable={!blocked}
          onChangeText={note=>setDraft(old=>old?{...old,note}:old)} style={[s.input,s.note]} placeholder="What happened, and why was it important?" placeholderTextColor={blue.secondary}/>
        {draft.photo?<>{photoFrame(draft.photo,'Selected achievement proof',true)}<Text accessibilityLiveRegion="polite" style={s.privacy}>{photoReady?'Photo ready to review.':'Checking selected photo…'}</Text></>:<View style={[s.photoFrame,s.emptyPhoto]}><Text style={s.label}>No photo attached</Text><Text style={s.copy}>Choose a photo or take one on your phone.</Text></View>}
        <View style={s.row}>{action(picking?'Opening photo picker…':'Choose photo',()=>void choosePhoto())}
          {Platform.OS!=='web'&&action('Take photo',()=>void choosePhoto(true))}
          {draft.photo&&action('Remove photo',()=>{setPhotoReady(false);setPhotoRevision(n=>n+1);setDraft(old=>old?{...old,photo:null}:old);})}</View>
        <Text style={s.privacy}>The selected photo is reduced before saving. It stays on your device.</Text>
       </>:<>
        {photoFrame(review.photo,'Achievement proof preview')}
        <Text style={s.cardTitle}>{review.title}</Text><Text style={s.copy}>{review.note}</Text>
        <Text style={s.copy}>“I can see your photo. You know what happened better than I do.”</Text>
        <Text style={s.privacy}>Confirm this is your own record. X checks that a photo and note are present, not whether the event is true.</Text>
       </>}
       {!!message&&<Text accessibilityLiveRegion="polite" style={s.problem}>{message}</Text>}
     </BlueHourReveal>}
     {!!selected&&!draft&&(current?<View style={s.card} testID="personal-achievement-detail">
       <Text style={s.stamp}>{removing?'REMOVE DEVICE MEMORY':'KEPT MEMORY'}</Text>
       {photoFrame(current.photo,'Saved achievement proof')}
       <Text accessibilityRole="header" style={s.cardTitle}>{current.title}</Text><Text style={s.copy}>{current.note}</Text>
       <Text style={s.privacy}>{new Date(current.createdAt).toLocaleDateString()}</Text>
       {removing&&<Text style={s.problem}>Remove this photo and note from this device? Any private account backup is managed separately.</Text>}
     </View>:<View style={s.empty}><Text style={s.copy}>This memory is no longer on this device.</Text></View>)}
    </>}
   </ScrollView>
   {archive.ready&&mode!=='library'&&mode!=='backup'&&<View style={s.dock} testID="achievement-memory-dock">
     {mode==='draft'?<View style={s.twoActions}>{action('Discard achievement',goLibrary,blocked,'danger')}{action('Review achievement',reviewDraft,blocked||!!draft?.photo&&!photoReady,'primary')}</View>
     :mode==='review'?<><View style={s.twoActions}>{action('Edit achievement',()=>{setReview(null);setMessage('');})}{action('Keep as memory',()=>void save(),blocked,'primary')}</View>{action('Discard achievement',goLibrary,blocked,'danger')}</>
     :mode==='remove'&&current?<View style={s.twoActions}>{action('Keep memory',()=>setRemoving(false))}{action('Confirm remove memory',()=>void remove(current.id),blocked,'danger')}</View>
     :<View style={s.twoActions}>{action('Back to memories',goLibrary,blocked)}{current&&action('Remove memory',()=>setRemoving(true),blocked,'danger')}</View>}
   </View>}
   </>}
   {!!leave&&<Modal visible transparent animationType="none" onRequestClose={()=>setLeave(null)}>
    <View style={s.modalShade}><View ref={leavePanel} testID="achievement-leave-review" style={s.leavePanel} accessibilityViewIsModal role={Platform.OS==='web'?'dialog':undefined} aria-modal={Platform.OS==='web'?true:undefined} accessibilityLabel="Leave this unfinished memory?">
     <Text accessibilityRole="header" style={s.cardTitle}>{backup?'Leave this private backup review?':'Leave this unfinished memory?'}</Text>
     <Text style={s.copy}>{backup?'No upload or removal will happen. Keep the review or leave it.':'Nothing will be saved. Keep the draft or discard it.'}</Text>
     {action('Keep working',()=>setLeave(null),false,'primary')}
     {action('Discard and continue',()=>{const next=leave;setLeave(null);resetLocal();next?.();},false,'danger')}
    </View></View>
   </Modal>}
 </View>;
}
const styles=StyleSheet.create({
 root:{flex:1,minHeight:0},scroll:{flex:1,minHeight:0},section:{gap:10,padding:12,paddingBottom:24},intro:{gap:5},heading:{color:blue.cream,fontSize:22,fontWeight:'800'},copy:{color:blue.ink,fontSize:14,lineHeight:20},
 introCopy:{color:blue.cream,fontSize:14,lineHeight:20},introPrivacy:{color:blue.cream,fontSize:12,lineHeight:17,opacity:.85},
 privacy:{fontSize:12,lineHeight:17,color:blue.secondary},alert:{color:blue.cream,backgroundColor:blue.ember,padding:9,borderRadius:5},
 libraryTop:{gap:8},count:{color:blue.gold,fontSize:13,fontWeight:'800'},
 card:{backgroundColor:blue.paper,borderWidth:1,borderColor:blue.paperBorder,borderRadius:12,padding:12,gap:9},
 tile:{flexDirection:'row',gap:10,alignItems:'center',backgroundColor:blue.paper,borderWidth:1,borderColor:blue.paperBorder,borderRadius:12,padding:10,minHeight:94},
 thumbFrame:{width:86,height:86,padding:3,backgroundColor:'#fff8e7',borderRadius:8,overflow:'hidden',borderColor:blue.paperBorder,borderWidth:1},thumb:{width:'100%',height:'100%'},tileText:{flex:1,minWidth:0,gap:4},
 pressed:{opacity:.8},openText:{color:blue.violet,fontWeight:'800',fontSize:12},search:{minHeight:44,backgroundColor:blue.paper,borderRadius:8,paddingHorizontal:12,color:blue.ink,borderColor:blue.paperBorder,borderWidth:1},
 empty:{padding:12,borderRadius:8,backgroundColor:blue.paper},stamp:{color:blue.ember,fontWeight:'800',fontSize:11,letterSpacing:1.2},
 cardTitle:{color:blue.ink,fontSize:18,fontWeight:'800'},label:{color:blue.ink,fontWeight:'700',fontSize:14},
 input:{borderWidth:1,borderColor:blue.paperBorder,borderRadius:6,backgroundColor:'#fff8e7',color:blue.ink,minHeight:44,paddingHorizontal:10,paddingVertical:8},
 note:{minHeight:86,textAlignVertical:'top'},photoFrame:{borderWidth:1,borderColor:blue.paperBorder,padding:7,backgroundColor:'#fff8e7',borderRadius:8},
 photo:{width:'100%',height:178},emptyPhoto:{minHeight:96,justifyContent:'center',alignItems:'center',gap:6},
 button:{...buttonArt.tile,minHeight:44,paddingHorizontal:9,paddingVertical:7,justifyContent:'center',alignItems:'center',flexGrow:1,flexShrink:1,minWidth:0},buttonLabel:{textAlign:'center',fontSize:13},
 danger:{borderColor:blue.ember,backgroundColor:'#422735'},dangerText:{color:blue.cream},
 row:{flexDirection:'row',flexWrap:'wrap',gap:6},twoActions:{flexDirection:'row',gap:7,flexWrap:'nowrap'},disabled:{opacity:.55},problem:{color:blue.ember,fontWeight:'700',fontSize:13},
 dock:{padding:10,gap:6,borderTopWidth:1,borderColor:blue.tileBorder,backgroundColor:blue.night},
 modalShade:{flex:1,backgroundColor:'#19182bd9',justifyContent:'center',alignItems:'center',padding:16},
 leavePanel:{width:'100%',maxWidth:350,backgroundColor:blue.paper,padding:14,borderRadius:12,borderWidth:1,borderColor:blue.paperBorder,gap:10},
});
