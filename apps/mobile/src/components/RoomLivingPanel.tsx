import { ScrollView, Pressable, StyleSheet, Text, View } from 'react-native';
import { type RoomLivingAction, type RoomLivingState } from '@foundation/core';
import { worldPalette } from '../theme/worldPalette';

type Side='chair'|'cupboard';
type Props={
  side:Side;
  state:RoomLivingState;
  ready:boolean;
  error:string;
  line:string;
  onAction:(action:RoomLivingAction)=>void;
  onClose:()=>void;
};
const library=[
  {title:'The desk lamp',note:'A little pool of light for late evenings.',action:'lamp' as const},
  {title:'Bookshelf',note:'A new page and a comment from X.',action:'read-book' as const},
  {title:'Little plant',note:'Water only once per local day.',action:'water-plant' as const},
  {title:'Desk',note:'Straighten up X’s pens and papers.',action:'tidy-desk' as const},
];
const cupboard=[
  {title:'Window curtains',note:'Let in the light or draw the curtains.',action:'curtains' as const},
  {title:'Wardrobe',note:'The olive coat, old scarf, and folded blanket.',action:'wardrobe' as const},
  {title:'Bed',note:'Tuck the blanket in or let it rest.',action:'make-bed' as const},
  {title:'Mirror',note:'X has something to say to your reflection.',action:'mirror' as const},
];
const labels:Record<RoomLivingAction,string>={
  lamp:'Switch lamp',curtains:'Move curtains','water-plant':'Water plant',
  'read-book':'Read with X','make-bed':'Tidy blanket',
  'tidy-desk':'Tidy desk',mirror:'Look in mirror',wardrobe:'Open / close',
  visit:'Visit',
};
function localDay():string {
  const n=new Date();
  return [n.getFullYear(),String(n.getMonth()+1).padStart(2,'0'),
    String(n.getDate()).padStart(2,'0')].join('-');
}
export default function RoomLivingPanel({side,state,ready,error,line,onAction,onClose}:Props) {
  const watered=state.wateredOn===localDay();
  const entries=side==='chair'?library:cupboard;
  const details:Record<Exclude<RoomLivingAction,'visit'>,string>={
    lamp:state.lampOn?'Lamp on · soft amber light':'Lamp off',
    curtains:state.curtainsOpen?'Curtains open':'Curtains closed',
    'water-plant':watered?'Watered today · resting':'Ready for a little water',
    'read-book':state.bookPage+' pages shared',
    'make-bed':state.bedMade?'Blanket folded neatly':'A slightly messy blanket',
    'tidy-desk':state.tidyDesk?'Papers organized':'Papers everywhere',
    mirror:state.mirrorChecks+' reflections',
    wardrobe:state.wardrobeOpened?'Wardrobe open · scarf available':'Wardrobe closed',
  };
  function button(label:string,press:()=>void,disabled=false) {
    return <Pressable accessibilityRole="button" accessibilityLabel={label}
      disabled={disabled} onPress={press}
      style={({pressed})=>[styles.button,disabled&&styles.disabled,pressed&&styles.pressed]}>
      <Text style={styles.buttonText}>{label}</Text>
    </Pressable>;
  }
  return <View accessibilityViewIsModal accessibilityLabel="Interactive room furniture" style={styles.root}>
    <View style={styles.header}>
      <View style={styles.headerText}>
        <Text style={styles.eyebrow}>X'S ROOM</Text>
        <Text accessibilityRole="header" style={styles.heading}>Around the room</Text>
      </View>
      {button('Back to room',onClose)}
    </View>
    <ScrollView contentContainerStyle={styles.content}>
      <Text style={styles.intro}>{side==='chair'
        ? 'Try the lamp, bookshelf, plant and desk.'
        : 'The window, wardrobe, blanket and mirror are yours to explore.'}</Text>
      {error!=='' && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
      {!ready && <Text style={styles.intro}>Loading your room…</Text>}
      <View style={[styles.scene,side==='cupboard'&&styles.sceneWindow]}>
        <View style={[styles.pixelLamp, state.lampOn && styles.pixelLit]}>
          <View style={[styles.pixelLight,state.lampOn&&styles.pixelLightOn]}/>
          <View style={styles.pixelStem}/>
          <View style={styles.pixelBase}/>
        </View>
        <View style={[styles.pixelWindow,!state.curtainsOpen&&styles.pixelCurtain]}>
          <Text style={styles.pixelSceneText}>{state.curtainsOpen?'☾':'▥'}</Text>
        </View>
        <View style={styles.pixelPlant}>
          <Text style={styles.pixelSceneText}>{watered?'✿':'♣'}</Text>
        </View>
        <View style={styles.pixelDesk}/>
        <Text style={styles.sceneCaption}>{state.lampOn?'The lamp casts a golden glow.': 'X’s quiet corner.'}</Text>
      </View>
      <View style={styles.grid}>
        {entries.map(entry=><View key={entry.action} style={styles.card}>
          <Text style={styles.cardTitle}>{entry.title}</Text>
          <Text style={styles.description}>{entry.note}</Text>
          <Text style={styles.stateText}>{details[entry.action]}</Text>
          {button(labels[entry.action],()=>onAction(entry.action),
            !ready || entry.action==='water-plant'&&watered)}
        </View>)}
      </View>
      <View style={styles.speech}>
        <Text accessibilityLiveRegion="polite" style={styles.speechText}>{line}</Text>
      </View>
      <Text style={styles.footer}>Your furniture choices are saved on this device. No coins or study progress are affected.</Text>
    </ScrollView>
  </View>;
}
const styles=StyleSheet.create({
  root:{position:'absolute',top:0,right:0,bottom:0,left:0,zIndex:70,backgroundColor:'#15212bf9'},
  header:{paddingHorizontal:12,paddingVertical:8,minHeight:60,flexDirection:'row',justifyContent:'space-between',
    alignItems:'center',gap:8,borderBottomColor:'#8b735a',borderBottomWidth:1},
  headerText:{flexShrink:1},
  eyebrow:{color:'#c6ae8a',fontSize:10,letterSpacing:2,fontWeight:'700'},
  heading:{fontSize:20,color:worldPalette.cream,fontWeight:'800'},
  content:{paddingHorizontal:12,paddingVertical:14,paddingBottom:44,gap:14},
  intro:{fontSize:14,color:'#e8dbc4',lineHeight:20},
  grid:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',gap:8},
  card:{width:'48%',borderRadius:9,backgroundColor:'#322a22',borderColor:'#947960',
    borderWidth:1,padding:10,gap:7,minHeight:184},
  cardTitle:{fontSize:16,color:'#fae3bc',fontWeight:'800'},
  description:{fontSize:12,color:'#ddd0b7',lineHeight:18,flexGrow:1},
  stateText:{fontSize:12,color:'#a8d5be',fontWeight:'700',lineHeight:18},
  button:{paddingHorizontal:8,paddingVertical:8,borderColor:'#bca17b',borderWidth:1,
    borderRadius:8,minHeight:44,alignItems:'center',justifyContent:'center',
    backgroundColor:worldPalette.panel},
  buttonText:{color:worldPalette.cream,fontSize:12,fontWeight:'700',textAlign:'center'},
  disabled:{opacity:0.55},
  pressed:{opacity:0.73},
  scene:{height:168,backgroundColor:'#24313c',borderWidth:2,borderColor:'#987555',borderRadius:5,
    position:'relative',overflow:'hidden'},
  sceneWindow:{backgroundColor:'#253e48'},
  pixelLamp:{position:'absolute',left:'13%',bottom:35,width:35,height:82,alignItems:'center'},
  pixelLit:{backgroundColor:'#6e583322'},
  pixelLight:{width:33,height:16,backgroundColor:'#5d5749',borderColor:'#aa9672',borderWidth:2},
  pixelLightOn:{backgroundColor:'#f5d488'},
  pixelStem:{width:6,height:44,backgroundColor:'#97744f'},
  pixelBase:{width:24,height:5,backgroundColor:'#ae8761'},
  pixelWindow:{position:'absolute',left:'54%',top:18,width:'33%',height:77,borderColor:'#bdab85',
    borderWidth:6,justifyContent:'center',alignItems:'center',backgroundColor:'#3b657b'},
  pixelCurtain:{backgroundColor:'#574955'},
  pixelSceneText:{fontSize:27,color:'#e7d29b',fontWeight:'800'},
  pixelPlant:{position:'absolute',left:'37%',bottom:34},
  pixelDesk:{position:'absolute',height:10,left:'5%',bottom:28,width:'50%',backgroundColor:'#9c7458'},
  sceneCaption:{position:'absolute',bottom:4,left:8,right:8,color:'#f6e6c9',fontSize:11},
  speech:{backgroundColor:'#f1dec0',borderRadius:8,padding:12,borderColor:'#503829',borderWidth:2},
  speechText:{fontSize:14,color:'#2b2422',lineHeight:21,fontWeight:'600'},
  footer:{color:'#b5b8b1',fontSize:12,lineHeight:17},
  error:{color:'#ffab9e',fontSize:13,lineHeight:19},
});
