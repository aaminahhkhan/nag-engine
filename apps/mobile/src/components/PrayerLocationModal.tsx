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
const presetFor=(lat:string,lng:string)=>lat.trim()&&lng.trim()?PRAYER_CITY_PRESETS.find(city=>Number(lat)===city.lat&&Number(lng)===city.lng):undefined;
const clocks=[['Fajr','Fajr','Sunrise'],['Dhuhr','Dhuhr','Asr'],['Asr','Asr','Maghrib'],['Maghrib','Maghrib','Isha'],['Isha','Isha','NextFajr']] as const;

export default function PrayerLocationModal({location,timezone,onClose,onPreview,onSave}:Props){
  const buttons=usePaletteStyles(paletteBase_buttons);
  const styles=usePaletteStyles(paletteBase_styles);

 const motion=useBlueHourMotion();
 const [lat,setLat]=useState(location?.lat===undefined?'':String(location.lat));
 const [lng,setLng]=useState(location?.lng===undefined?'':String(location.lng));
 const [method,setMethod]=useState(location?.method??1),[school,setSchool]=useState(location?.school??1);
 const [manual,setManual]=useState(()=>location?.lat!==undefined&&location.lng!==undefined&&!presetFor(String(location.lat),String(location.lng)));
 const [calculation,setCalculation]=useState(false);
 const preset=presetFor(lat,lng);
 const choice=prayerLocationChoice(lat,lng,method,school);
 const methodLabel=PRAYER_METHODS.find(item=>item.id===method)?.label??'Choose a method';
 const schoolLabel=PRAYER_SCHOOLS.find(item=>item.id===school)?.label??'Choose an Asr setting';
 const [review,setReview]=useState<PrayerLocationReview|null>(null),[busy,setBusy]=useState<'preview'|'save'|null>(null);
 const [error,setError]=useState(''),[saved,setSaved]=useState('');
 const lock=useRef(false);
 const change=(edit:()=>void)=>{if(lock.current)return;setReview(null);setSaved('');setError('');edit();};
 const preview=async()=>{
   if(lock.current)return;
   const choice=prayerLocationChoice(lat,lng,method,school);
   if(!choice){
     if(!prayerLocationChoice(lat,lng,1,1))setManual(true);
     if(!PRAYER_METHODS.some(m=>m.id===method)||!PRAYER_SCHOOLS.some(s=>s.id===school))setCalculation(true);
     setError('Enter valid latitude and longitude, and choose a calculation method and Asr setting.');return;
   }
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
 const radio=(label:string,selected:boolean,press:()=>void,warm=false,city=false)=><Pressable key={label} accessibilityRole="radio" accessibilityLabel={label} aria-checked={selected}
   accessibilityState={{checked:selected,disabled:!!busy}} disabled={!!busy} onPress={press}
   style={[styles.option,city&&styles.cityOption,selected&&(warm?styles.selectedWarm:styles.selected)]}><Text style={[styles.optionText,selected&&(warm?styles.selectedWarmText:styles.selectedText)]}>{selected?'✓ ':''}{label}</Text></Pressable>;
 return <Modal visible transparent animationType={motion?'fade':'none'} onRequestClose={()=>{if(!lock.current)onClose();}}>
   <View style={styles.backdrop}><View style={[styles.sheet,saved&&styles.savedSheet]} testID="prayer-location-settings">
     <View style={styles.header}><View style={styles.headerIcon}><HomeQuestGlyph id="agenda"/></View><Text accessibilityRole="header" style={styles.title}>Prayer location</Text><Pressable accessibilityRole="button" accessibilityLabel="Close prayer location" disabled={!!busy} onPress={onClose} style={styles.close}><Text style={styles.closeText}>✕</Text></Pressable></View>
     {!!error&&<View style={styles.errorBanner}><Text accessibilityRole="alert" style={styles.error}>{error}</Text></View>}
     <ScrollView testID="prayer-location-scroll" key={review?'review':saved?'saved':'form'} style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
       {!review&&!saved&&<>
       <View style={[styles.card,styles.introCard]}>
         <View style={styles.reviewHeadingCopy}>
           <Text style={[styles.eyebrow,styles.introText]}>1 · LOCATION</Text>
           <Text style={[styles.heading,styles.introText]}>Your local timetable</Text>
           <Text style={[styles.hint,styles.introText]}>Profile timezone · {timezone}</Text>
         </View>
         {location?.lat!==undefined&&location.lng!==undefined&&<Text style={styles.hint}>Saved: {presetFor(String(location.lat),String(location.lng))?.name??'Custom coordinates'} · {location.lat.toFixed(2)}, {location.lng.toFixed(2)}{location.effective_date?' · from '+formatProjectDate(location.effective_date):''}</Text>}
         {location?.enabled===false&&<Text style={styles.hint}>The tracker is off. Saving the location will not turn it on.</Text>}
       </View>
       <View style={styles.card}>
         <Text accessibilityRole="header" style={styles.heading}>Choose your city</Text>
         <View style={styles.cityGrid}>{PRAYER_CITY_PRESETS.map(city=>radio(city.name,preset?.name===city.name,()=>change(()=>{setLat(String(city.lat));setLng(String(city.lng));setManual(false);}),false,true))}</View>
         <View testID="prayer-location-selection" style={[styles.selection,choice?styles.selectionReady:styles.selectionPending]}>
           <Text style={[styles.selectionHeading,{color:choice?meaning.care.ink:meaning.pending.ink}]}>{preset?.name??(choice?'Custom location':'No location chosen')}</Text>
           <Text style={[styles.hint,{color:choice?meaning.care.ink:meaning.pending.ink}]}>{choice?choice.lat.toFixed(2)+', '+choice.lng.toFixed(2):'Select a city or enter your own coordinates.'}</Text>
         </View>
         <Pressable accessibilityRole="button" accessibilityLabel="Manual coordinates" accessibilityState={{expanded:manual,disabled:!!busy}} aria-expanded={manual} disabled={!!busy} style={styles.disclosure} onPress={()=>setManual(v=>!v)}>
           <Text style={styles.disclosureText}>Manual coordinates</Text><Text accessible={false} style={styles.disclosureText}>{manual?'−':'+'}</Text>
         </Pressable>
         {manual&&<View style={styles.manualArea} testID="prayer-manual-coordinates">
           <Text style={styles.hint}>For a place not listed, enter the two coordinates yourself.</Text>
           <View style={styles.row}>
             <View style={styles.field}><Text style={[styles.hint,styles.coordinateLabel]}>Latitude (−90 to 90)</Text><TextInput accessibilityLabel="Latitude" value={lat} editable={!busy} autoCapitalize="none" maxLength={18} onChangeText={value=>change(()=>setLat(value))} style={styles.input}/></View>
             <View style={styles.field}><Text style={[styles.hint,styles.coordinateLabel]}>Longitude (−180 to 180)</Text><TextInput accessibilityLabel="Longitude" value={lng} editable={!busy} autoCapitalize="none" maxLength={18} onChangeText={value=>change(()=>setLng(value))} style={styles.input}/></View>
           </View>
         </View>}
       </View>
       <View style={styles.card}>
         <Text style={styles.eyebrow}>2 · CALCULATION</Text>
         <Pressable accessibilityRole="button" accessibilityLabel="Calculation settings" accessibilityState={{expanded:calculation,disabled:!!busy}} aria-expanded={calculation} disabled={!!busy} style={[styles.disclosure,styles.calculationDisclosure]} onPress={()=>setCalculation(v=>!v)}>
           <View style={styles.reviewHeadingCopy}><Text style={styles.disclosureText}>Calculation settings</Text><Text style={styles.hint}>{methodLabel} · {schoolLabel}</Text></View><Text accessible={false} style={styles.disclosureText}>{calculation?'−':'+'}</Text>
         </Pressable>
         {calculation&&<View testID="prayer-calculation-options" style={styles.manualArea}>
           <Text style={styles.heading}>Calculation method</Text><View style={styles.row}>{PRAYER_METHODS.map(item=>radio(item.label,method===item.id,()=>change(()=>setMethod(item.id)),true))}</View>
           <Text style={styles.heading}>Asr calculation</Text><View style={styles.row}>{PRAYER_SCHOOLS.map(item=>radio(item.label,school===item.id,()=>change(()=>setSchool(item.id)),true))}</View>
         </View>}
       </View>
       </>}
       {!!saved&&<View style={[styles.card,styles.savedCard]}><Text accessibilityLiveRegion="polite" style={[styles.heading,styles.savedText]}>{saved}</Text></View>}
       {review&&<View style={styles.card} testID="review-prayer-timetable">
         <View style={styles.reviewHeading}><HomeQuestGlyph id="agenda"/><View style={styles.reviewHeadingCopy}><Text accessibilityRole="header" style={[styles.heading,styles.reviewText]}>Review before saving</Text>
         <Text style={[styles.copy,styles.reviewText]}>{formatProjectDate(review.day)} · {review.timezone}</Text></View></View>
         <Text style={styles.reviewCity}>{presetFor(String(review.choice.lat),String(review.choice.lng))?.name??'Custom location'}</Text>
         <Text style={styles.hint}>{review.choice.lat.toFixed(2)}, {review.choice.lng.toFixed(2)} · {PRAYER_METHODS.find(m=>m.id===review.choice.method)?.label} · {PRAYER_SCHOOLS.find(s=>s.id===review.choice.school)?.label}</Text>
         {review.day!==review.today&&<Text style={styles.note}>Today’s recorded timetable stays as it is. The new location starts on {formatProjectDate(review.day)}.</Text>}
         {clocks.map(([label,start,end])=><View key={label} style={styles.timeRow}><Text style={styles.timeName}>{label}</Text><Text style={styles.time}>{review.times[start]} – {review.times[end]}{end==='NextFajr'?' next day':end==='Sunrise'?' sunrise':''}</Text></View>)}
         <Text style={styles.hint}>Calculated times may differ from your mosque’s timetable. Check them before using the tracker. Saving never marks prayers or awards XP.</Text>

       </View>}
       {!!busy&&<ActivityIndicator color={blue.violet}/>}
     </ScrollView>
     <View testID="prayer-location-action-dock" style={styles.dock}>
       {!review&&!saved&&<Text style={styles.dockPrivacy}>Review sends coordinates (2 decimals) to AlAdhan. No GPS or background tracking.</Text>}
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
 eyebrow:{fontSize:10,letterSpacing:1,fontWeight:'800',color:meaning.prayer.ink},
 cityGrid:{flexDirection:'row',flexWrap:'wrap',gap:7},cityOption:{flexBasis:'47%',flexGrow:1,minHeight:48,alignItems:'center'},
 selection:{borderWidth:1,borderRadius:7,padding:9,gap:2},selectionReady:{backgroundColor:meaning.care.surface,borderColor:meaning.care.border},selectionPending:{backgroundColor:meaning.pending.surface,borderColor:meaning.pending.border},
 selectionHeading:{fontWeight:'800',fontSize:15},disclosure:{minHeight:44,borderWidth:1,borderRadius:7,borderColor:meaning.plan.border,backgroundColor:meaning.plan.surface,flexDirection:'row',alignItems:'center',justifyContent:'space-between',padding:9,gap:7},disclosureText:{fontSize:13,fontWeight:'800',color:meaning.plan.ink},calculationDisclosure:{backgroundColor:meaning.prayer.surface,borderColor:meaning.prayer.border},
 manualArea:{gap:8},dockPrivacy:{color:blue.cream,fontSize:11,lineHeight:15,textAlign:'center'},reviewCity:{fontSize:17,fontWeight:'800',color:meaning.prayer.ink},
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
