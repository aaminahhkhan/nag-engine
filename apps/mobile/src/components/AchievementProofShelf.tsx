import {usePaletteStyles} from '../theme/PlayerPalette';
import { useEffect,useRef,useState } from 'react';
import { ActivityIndicator, Image, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import * as Crypto from 'expo-crypto';
import * as ImagePicker from 'expo-image-picker';
import { buildAchievementCard,validateAchievementDraft,type AchievementDraft,type AchievementProofCard } from '@foundation/core';
import { normalizeAchievementPhoto } from '../lib/normalizeAchievementPhoto';
import { useAchievementProof } from '../lib/useAchievementProof';
import { blueHourHome as blue } from '../theme/blueHourHome';
import { blueHourButtons as buttonArt } from '../theme/blueHourButtons';
import AchievementBackupPanel from './AchievementBackupPanel';
import { BlueHourReveal, RewardGlint } from './BlueHourMotion';

const blank=():AchievementDraft=>({title:'',note:'',photo:null});
const photoUri=(photo:NonNullable<AchievementDraft['photo']>)=>'data:'+photo.mime+';base64,'+photo.base64;

export default function AchievementProofShelf({owner}:{owner:string}){
  const buttonArt=usePaletteStyles(paletteBase_buttonArt);
  const styles=usePaletteStyles(paletteBase_styles);

  const archive=useAchievementProof(owner);
  const [draft,setDraft]=useState<AchievementDraft|null>(null);
  const [review,setReview]=useState<AchievementProofCard|null>(null);
  const [message,setMessage]=useState('');
  const [celebrate,setCelebrate]=useState<string|null>(null);
  const [removing,setRemoving]=useState<string|null>(null);
  const [picking,setPicking]=useState(false);
  const [backupBusy,setBackupBusy]=useState(false);
  const [photoReady,setPhotoReady]=useState(false);
  const picker=useRef(false);
  const live=useRef(true);
  useEffect(()=>{live.current=true;return()=>{live.current=false;};},[]);
  const blocked=archive.busy||picking||backupBusy;
  const action=(label:string,onPress:()=>void,disabled=blocked,primary=false)=>
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
      style={({pressed})=>[styles.button,primary&&buttonArt.primary,disabled&&styles.disabled,pressed&&buttonArt.pressed]}>
      <Text style={buttonArt.label}>{label}</Text>
    </Pressable>;

  async function choosePhoto(camera=false){
    if(picker.current||!draft||review)return;
    picker.current=true;setPicking(true);setMessage('');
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
      if(draft.photo?.base64!==photo.base64)setPhotoReady(false);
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
    if(!review)return;
    if(await archive.save(review)&&live.current){
      setCelebrate(review.id);setReview(null);setDraft(null);setMessage('');
    }
  }
  const photoFrame=(photo:NonNullable<AchievementDraft['photo']>,label:string,preview=false)=>
    <View style={styles.photoFrame}><Image source={{uri:photoUri(photo)}} resizeMode="contain" style={styles.photo}
      accessible accessibilityLabel={label} testID={preview?'achievement-draft-photo':'achievement-proof-photo'}
      onLoad={preview?()=>setPhotoReady(true):undefined}
      onError={preview?()=>{setPhotoReady(false);setMessage('That photo could not be opened. Choose another one.');}:undefined}/></View>;

  return <View style={styles.section} testID="achievement-proof-shelf">
    <View style={styles.intro}>
      <Text style={styles.eyebrow}>MY MEMORIES</Text>
      <Text accessibilityRole="header" style={styles.heading}>Personal achievements</Text>
      <Text style={styles.introCopy}>Keep the things that mattered to you. Give X a photo and a few words about what you did.</Text>
      <Text style={styles.introPrivacy}>Private on this device by default. Photos added here are reduced before saving. No automatic uploads or AI sharing. These cards don’t grant Coins, XP or trust.</Text>
    </View>
    {!!archive.error&&<><Text style={styles.alert} accessibilityLiveRegion="polite">{archive.error}</Text>{archive.ready&&action('Reload memories',()=>void archive.reload(),blocked)}</>}
    {!archive.ready?(archive.error?action('Retry memories',()=>void archive.reload(),archive.busy):<ActivityIndicator color={blue.gold}/>):<>
      {!draft&&!removing&&<AchievementBackupPanel owner={owner} archive={archive} onBusyChange={setBackupBusy}/>}
      {!draft&&action('New achievement',()=>{setPhotoReady(false);setDraft(blank());setReview(null);setMessage('');setCelebrate(null);},blocked,true)}
      {celebrate&&<RewardGlint label="X: “…fine. That deserves a card.”"/>}
      {draft&&<BlueHourReveal trigger={review?'review':'draft'} enter style={styles.card}>
        <Text style={styles.stamp}>{review?'REVIEW YOUR MEMORY':'X: “Show me.”'}</Text>
        {!review&&<>
          <Text style={styles.label}>What did you accomplish?</Text>
          <TextInput accessibilityLabel="Achievement title" value={draft.title} maxLength={80} editable={!blocked}
            onChangeText={title=>setDraft(old=>old?{...old,title}:old)} style={styles.input} placeholder="e.g. Finished my first demo" placeholderTextColor={blue.secondary}/>
          <Text style={styles.label}>Tell X about it</Text>
          <TextInput accessibilityLabel="Achievement note" value={draft.note} maxLength={500} multiline editable={!blocked}
            onChangeText={note=>setDraft(old=>old?{...old,note}:old)} style={[styles.input,styles.note]} placeholder="What happened, and why was it important?" placeholderTextColor={blue.secondary}/>
          {draft.photo?photoFrame(draft.photo,'Selected achievement proof',true):<View style={[styles.photoFrame,styles.emptyPhoto]}>
            <Text style={styles.label}>No photo attached</Text><Text style={styles.copy}>Choose a photo or take one on your phone.</Text></View>}
          <View style={styles.row}>{action(picking?'Opening photo picker…':'Choose photo',()=>void choosePhoto())}
            {Platform.OS!=='web'&&action('Take photo',()=>void choosePhoto(true))}
            {draft.photo&&action('Remove photo',()=>{setPhotoReady(false);setDraft(old=>old?{...old,photo:null}:old);})}</View>
          <View style={styles.row}>{action('Review achievement',reviewDraft,blocked,true)}
            {action('Discard achievement',()=>{setDraft(null);setReview(null);setMessage('');})}</View>
        </>}
        {review&&<>
          {photoFrame(review.photo,'Achievement proof preview')}
          <Text style={styles.cardTitle}>{review.title}</Text><Text style={styles.copy}>{review.note}</Text>
          <Text style={styles.copy}>“I can see your photo. You know what happened better than I do.”</Text>
          <Text style={styles.privacy}>Confirm this is your own record. X checks that a photo and note are present, not whether the event is true.</Text>
          <View style={styles.row}>{action('Keep as memory',()=>void save(),blocked,true)}
            {action('Edit achievement',()=>{setReview(null);setMessage('');})}
            {action('Discard achievement',()=>{setDraft(null);setReview(null);setMessage('');})}</View>
        </>}
        {!!message&&<Text accessibilityLiveRegion="polite" style={styles.problem}>{message}</Text>}
      </BlueHourReveal>}
      {!archive.cards.length&&!draft&&<View style={styles.empty}><Text style={styles.copy}>A little shelf for your first achievement.</Text></View>}
      {archive.cards.map(card=><View key={card.id} style={styles.card} testID="personal-achievement-card">
        <Text style={styles.stamp}>KEPT MEMORY</Text>{photoFrame(card.photo,'Saved achievement proof')}
        <Text style={styles.cardTitle}>{card.title}</Text><Text style={styles.copy}>{card.note}</Text>
        <Text style={styles.privacy}>{new Date(card.createdAt).toLocaleDateString()}</Text>
        {removing===card.id?<View style={styles.row}>
          <Text style={styles.problem}>Remove this photo and note from this device? Any private account backup is managed separately.</Text>
          {action('Confirm remove memory',()=>void archive.remove(card.id).then(ok=>{if(ok)setRemoving(null);}))}
          {action('Keep memory',()=>setRemoving(null))}
        </View>:action('Remove memory',()=>setRemoving(card.id))}
      </View>)}
    </>}
  </View>;
}
const styles=StyleSheet.create({
  section:{gap:10,paddingVertical:6},intro:{gap:5},eyebrow:{color:blue.gold,fontSize:11,fontWeight:'800',letterSpacing:1.2},
  heading:{color:blue.cream,fontSize:20,fontWeight:'800'},copy:{color:blue.ink,fontSize:14,lineHeight:20},
  introCopy:{color:blue.cream,fontSize:14,lineHeight:20},introPrivacy:{color:'#d6c7de',fontSize:12,lineHeight:17},
  privacy:{fontSize:12,lineHeight:17,color:blue.secondary},alert:{color:blue.cream,backgroundColor:blue.ember,padding:9,borderRadius:5},
  card:{backgroundColor:blue.paper,borderWidth:1,borderColor:blue.paperBorder,borderRadius:8,padding:12,gap:8},
  empty:{padding:12,borderRadius:8,backgroundColor:blue.paper},stamp:{color:blue.ember,fontWeight:'800',fontSize:11,letterSpacing:1.4},
  cardTitle:{color:blue.ink,fontSize:19,fontWeight:'800'},label:{color:blue.ink,fontWeight:'700',fontSize:14},
  input:{borderWidth:1,borderColor:blue.paperBorder,borderRadius:5,backgroundColor:'#fff8e7',color:blue.ink,minHeight:44,paddingHorizontal:10,paddingVertical:8},
  note:{minHeight:86,textAlignVertical:'top'},photoFrame:{borderWidth:1,borderColor:blue.paperBorder,padding:7,backgroundColor:'#fff8e7',borderRadius:6},
  photo:{width:'100%',height:178},emptyPhoto:{minHeight:96,justifyContent:'center',alignItems:'center',gap:6},
  button:{...buttonArt.tile,minHeight:44,paddingHorizontal:10,paddingVertical:6,justifyContent:'center',alignSelf:'flex-start'},
  row:{flexDirection:'row',flexWrap:'wrap',gap:6},disabled:{opacity:.55},problem:{color:blue.ember,fontWeight:'700',fontSize:13},
});

const paletteBase_buttonArt=buttonArt;
const paletteBase_styles=styles;
