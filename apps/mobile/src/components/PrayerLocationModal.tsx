import {usePaletteStyles} from '../theme/PlayerPalette';
import {useRef,useState} from 'react';
import {ActivityIndicator,Modal,Pressable,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native';
import {PRAYER_CITY_PRESETS,PRAYER_METHODS,PRAYER_SCHOOLS,prayerLocationChoice,formatProjectDate,type PrayerLocationChoice,type PrayerLocationReview} from '@foundation/core';
import type {PrayerLocationConfig} from '../lib/useLifeQuestData';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
import {useBlueHourMotion} from './BlueHourMotion';
import HomeQuestGlyph from './HomeQuestGlyph';
import {visualSemantics as meaning} from '../theme/visualSemantics';

type Props={location:PrayerLocationConfig;timezone:string;onClose:()=>void;
 onPreview:(choice:PrayerLocationChoice)=>Promise<PrayerLocationReview>;onSave:(review:PrayerLocationReview)=>Promise<void>};
const clocks=[['Fajr','Fajr','Sunrise'],['Dhuhr','Dhuhr','Asr'],['Asr','Asr','Maghrib'],['Maghrib','Maghrib','Isha'],['Isha','Isha','NextFajr']] as const;

export default function PrayerLocationModal({location,timezone,onClose,onPreview,onSave}:Props){
  const buttons=usePaletteStyles(paletteBase_buttons);
  const styles=usePaletteStyles(paletteBase_styles);

 const motion=useBlueHourMotion();
 const [lat,setLat]=useState(location?.lat===undefined?'':String(location.lat));
 const [lng,setLng]=useState(location?.lng===undefined?'':String(location.lng));
 const [method,setMethod]=useState(location?.method??1),[school,setSchool]=useState(location?.school??1);
 const [review,setReview]=useState<PrayerLocationReview|null>(null),[busy,setBusy]=useState<'preview'|'save'|null>(null);
 const [error,setError]=useState(''),[saved,setSaved]=useState('');
 const lock=useRef(false);
 const change=(edit:()=>void)=>{if(lock.current)return;setReview(null);setSaved('');setError('');edit();};
 const preview=async()=>{
   if(lock.current)return;
   const choice=prayerLocationChoice(lat,lng,method,school);
   if(!choice){setError('Enter valid latitude and longitude, and choose a calculation method and Asr setting.');return;}
   lock.current=true;setBusy('preview');setError('');setReview(null);setSaved('');
   try{setReview(await onPreview(choice));}catch(e){setError(e instanceof Error?e.message:'Could not verify the timetable.');}
   finally{lock.current=false;setBusy(null);}
 };
 const save=async()=>{
   if(lock.current||!review)return;
   const confirmed=review;lock.current=true;setBusy('save');setError('');
   try{await onSave(confirmed);setSaved('Location saved from '+formatProjectDate(confirmed.day)+'. Earlier prayer records are unchanged.');setReview(null);}
   catch(e){setError(e instanceof Error?e.message:'Could not confirm the save. Refresh and review again.');setReview(null);}
   finally{lock.current=false;setBusy(null);}
 };
 const action=(label:string,press:()=>void,primary=false,disabled=!!busy)=><Pressable accessibilityRole="button" accessibilityLabel={label}
   onPress={press} disabled={disabled} accessibilityState={{disabled}} style={({pressed})=>[primary?styles.primary:styles.button,disabled&&styles.disabled,pressed&&!disabled&&buttons.pressed]}><Text style={[primary?buttons.label:styles.secondaryText,disabled&&styles.disabledText]}>{label}</Text></Pressable>;
 const radio=(label:string,selected:boolean,press:()=>void,warm=false)=><Pressable key={label} accessibilityRole="radio" accessibilityLabel={label} aria-checked={selected}
   accessibilityState={{checked:selected,disabled:!!busy}} disabled={!!busy} onPress={press}
   style={[styles.option,selected&&(warm?styles.selectedWarm:styles.selected)]}><Text style={[styles.optionText,selected&&(warm?styles.selectedWarmText:styles.selectedText)]}>{selected?'✓ ':''}{label}</Text></Pressable>;
 return <Modal visible transparent animationType={motion?'fade':'none'} onRequestClose={()=>{if(!lock.current)onClose();}}>
   <View style={styles.backdrop}><View style={[styles.sheet,saved&&styles.savedSheet]} testID="prayer-location-settings">
     <View style={styles.header}><View style={styles.headerIcon}><HomeQuestGlyph id="agenda"/></View><Text accessibilityRole="header" style={styles.title}>Prayer location</Text><Pressable accessibilityRole="button" accessibilityLabel="Close prayer location" disabled={!!busy} onPress={onClose} style={styles.close}><Text style={styles.closeText}>✕</Text></Pressable></View>
     {!!error&&<View style={styles.errorBanner}><Text accessibilityRole="alert" style={styles.error}>{error}</Text></View>}
     <ScrollView testID="prayer-location-scroll" key={review?'review':saved?'saved':'form'} style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
       {!review&&!saved&&<>
       <View style={[styles.card,styles.introCard]}>
         <Text style={[styles.heading,styles.introText]}>Your local timetable</Text><Text style={[styles.copy,styles.introText]}>Choose a city or enter coordinates. Prayer times must match your LifeQuest timezone: {timezone}.</Text>
         {location?.lat!==undefined&&location.lng!==undefined&&<Text style={styles.hint}>Saved location: {location.lat.toFixed(2)}, {location.lng.toFixed(2)}{location.effective_date?' · from '+formatProjectDate(location.effective_date):''}</Text>}
         {location?.enabled===false&&<Text style={styles.hint}>The tracker is off. Saving the location will not turn it on.</Text>}
         <Text style={[styles.hint,styles.introText]}>Coordinates are rounded to two decimals and sent to AlAdhan for calculation. No live GPS or background location tracking.</Text>
       </View>
       <View style={styles.card}>
         <Text style={styles.heading}>Location</Text>
         <View style={styles.row}>{PRAYER_CITY_PRESETS.map(city=>radio(city.name,Number(lat)===city.lat&&Number(lng)===city.lng,()=>change(()=>{setLat(String(city.lat));setLng(String(city.lng));})))}</View>
         <View style={styles.row}>
           <View style={styles.field}><Text style={[styles.hint,styles.coordinateLabel]}>Latitude (−90 to 90)</Text><TextInput accessibilityLabel="Latitude" value={lat} editable={!busy} autoCapitalize="none" maxLength={18} onChangeText={value=>change(()=>setLat(value))} style={styles.input} placeholder="31.45"/></View>
           <View style={styles.field}><Text style={[styles.hint,styles.coordinateLabel]}>Longitude (−180 to 180)</Text><TextInput accessibilityLabel="Longitude" value={lng} editable={!busy} autoCapitalize="none" maxLength={18} onChangeText={value=>change(()=>setLng(value))} style={styles.input} placeholder="73.14"/></View>
         </View>
         </View>
       <View style={styles.card}>
         <Text style={styles.heading}>Calculation method</Text><View style={styles.row}>{PRAYER_METHODS.map(item=>radio(item.label,method===item.id,()=>change(()=>setMethod(item.id)),true))}</View>
         <Text style={styles.heading}>Asr calculation</Text><View style={styles.row}>{PRAYER_SCHOOLS.map(item=>radio(item.label,school===item.id,()=>change(()=>setSchool(item.id)),true))}</View>
       </View></>}
       {!!saved&&<View style={[styles.card,styles.savedCard]}><Text accessibilityLiveRegion="polite" style={[styles.heading,styles.savedText]}>{saved}</Text></View>}
       {review&&<View style={styles.card} testID="review-prayer-timetable">
         <View style={styles.reviewHeading}><HomeQuestGlyph id="agenda"/><View style={styles.reviewHeadingCopy}><Text accessibilityRole="header" style={[styles.heading,styles.reviewText]}>Review before saving</Text>
         <Text style={[styles.copy,styles.reviewText]}>{formatProjectDate(review.day)} · {review.timezone}</Text></View></View>
         <Text style={styles.hint}>{review.choice.lat.toFixed(2)}, {review.choice.lng.toFixed(2)} · {PRAYER_METHODS.find(m=>m.id===review.choice.method)?.label} · {PRAYER_SCHOOLS.find(s=>s.id===review.choice.school)?.label}</Text>
         {review.day!==review.today&&<Text style={styles.note}>Today’s recorded timetable stays as it is. The new location starts on {formatProjectDate(review.day)}.</Text>}
         {clocks.map(([label,start,end])=><View key={label} style={styles.timeRow}><Text style={styles.timeName}>{label}</Text><Text style={styles.time}>{review.times[start]} – {review.times[end]}{end==='NextFajr'?' next day':end==='Sunrise'?' sunrise':''}</Text></View>)}
         <Text style={styles.hint}>Calculated times may differ from your mosque’s timetable. Check them before using the tracker. Saving never marks prayers or awards XP.</Text>

       </View>}
       {!!busy&&<ActivityIndicator color={blue.violet}/>}
     </ScrollView>
     <View testID="prayer-location-action-dock" style={styles.dock}>
       {saved?action('Done',onClose,true):review?<>{action(busy==='save'?'Saving location…':'Confirm prayer location',()=>void save(),true)}{action('Discard review',()=>setReview(null))}</>:action(busy==='preview'?'Checking timetable…':'Review prayer times',()=>void preview(),true)}
     </View>
   </View></View>
 </Modal>;
}
const styles=StyleSheet.create({
 backdrop:{flex:1,backgroundColor:'rgba(26,24,52,.65)',justifyContent:'center',alignItems:'center',padding:10},
 sheet:{backgroundColor:blue.night,maxWidth:410,width:'100%',height:'90%',maxHeight:'92%',borderColor:blue.violet,borderWidth:1,borderRadius:14,padding:9,gap:6},
 savedSheet:{height:224},
 scroll:{flex:1,minHeight:0},
 dock:{flexShrink:0,gap:6,paddingTop:7,borderTopWidth:1,borderTopColor:blue.tileBorder},
 headerIcon:{width:36,height:36,borderRadius:8,borderColor:meaning.prayer.border,borderWidth:1,backgroundColor:meaning.prayer.surface,alignItems:'center',justifyContent:'center',flexShrink:0},
 header:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',padding:4,gap:6},
 title:{fontSize:20,color:blue.cream,fontWeight:'800',flex:1},close:{...buttons.tile,minWidth:44,minHeight:44,justifyContent:'center',alignItems:'center'},closeText:{...buttons.label,fontSize:18},content:{gap:9,paddingBottom:12},
 card:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:10,padding:10,gap:8},
 introCard:{backgroundColor:meaning.plan.surface,borderColor:meaning.plan.border},introText:{color:meaning.plan.ink},
 savedCard:{backgroundColor:meaning.done.surface,borderColor:meaning.done.border},savedText:{color:meaning.done.ink},
 reviewHeading:{flexDirection:'row',alignItems:'center',gap:8,backgroundColor:meaning.prayer.surface,borderColor:meaning.prayer.border,borderWidth:1,padding:8,borderRadius:7},
 reviewHeadingCopy:{flex:1,minWidth:0,gap:2},reviewText:{color:meaning.prayer.ink},
 errorBanner:{backgroundColor:meaning.deadline.surface,borderColor:meaning.deadline.border,borderWidth:1,borderRadius:7,padding:8,flexShrink:0},
 heading:{fontSize:17,fontWeight:'800',color:blue.ink},copy:{fontSize:14,lineHeight:20,color:blue.ink},
 note:{fontSize:13,lineHeight:19,color:meaning.pending.ink,backgroundColor:meaning.pending.surface,borderColor:meaning.pending.border,borderWidth:1,borderRadius:6,padding:8,fontWeight:'700'},hint:{fontSize:12,lineHeight:17,color:blue.ink,opacity:.85},
 error:{fontSize:14,lineHeight:20,color:meaning.deadline.ink,fontWeight:'700'},row:{flexDirection:'row',flexWrap:'wrap',gap:6},
 field:{flex:1,minWidth:105,gap:4},coordinateLabel:{minHeight:34},input:{minHeight:44,borderWidth:1,borderColor:blue.paperBorder,borderRadius:7,padding:8,backgroundColor:'#fffaf0',color:blue.ink},
 option:{minHeight:44,justifyContent:'center',borderWidth:1,borderColor:blue.paperBorder,borderRadius:7,padding:8},
 selected:{borderWidth:1,padding:8,borderColor:meaning.plan.ink,backgroundColor:meaning.plan.surface},selectedText:{color:meaning.plan.ink},selectedWarm:{borderColor:meaning.prayer.ink,backgroundColor:meaning.prayer.surface},selectedWarmText:{color:meaning.prayer.ink},optionText:{color:blue.ink,fontSize:13,fontWeight:'700'},
 primary:{...buttons.primary,minHeight:44,padding:8,justifyContent:'center',alignItems:'center'},button:{...buttons.tile,minHeight:44,padding:8,justifyContent:'center',alignItems:'center',backgroundColor:meaning.muted.surface,borderColor:meaning.muted.border},secondaryText:{color:meaning.muted.ink,fontWeight:'700'},disabled:{backgroundColor:meaning.muted.surface,borderColor:meaning.muted.border},disabledText:{color:meaning.muted.ink},
 timeRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8,paddingVertical:5,borderBottomWidth:1,borderBottomColor:blue.paperBorder},
 timeName:{color:blue.ink,fontSize:14,fontWeight:'800'},time:{color:blue.ink,fontSize:14,fontVariant:['tabular-nums'],flexShrink:1,textAlign:'right'},
});

const paletteBase_buttons=buttons;
const paletteBase_styles=styles;
