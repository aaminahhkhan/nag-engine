import {Image, Pressable, StyleSheet, View} from 'react-native';
import {pixelRendering} from '../theme/pixelArt';

const openDrawer = require('../../assets/room-drawer-open.png');
const foldedNote = require('../../assets/room-drawer-note.png');
const noteCenter = 0.43625;
const targetSize = 44;

export function drawerOverviewMaxHeight(height: number) {
  // Keep the information below the complete envelope target, even after rotation.
  const envelopeBottom = noteCenter * height + targetSize * 1.5;
  return Math.max(0, Math.min(height * 0.45, height - envelopeBottom - 4));
}

export default function RoomDrawerScene({note,onOpen,hasPhotos=false,photoLabel="Inspect X’s photo packet",onPhotos,onLetters}: {
  note?:string; onOpen?:()=>void; hasPhotos?:boolean; photoLabel?:string; onPhotos?:()=>void; onLetters?:()=>void;
}) {
  const envelope=<View pointerEvents="none" testID="room-drawer-letter-art" style={styles.envelope}>
    <View style={styles.flap}/><View style={styles.seal}/>
  </View>;
  return <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
    <Image source={openDrawer} testID="room-drawer-open-art" pointerEvents="none" accessible={false} resizeMode="stretch" style={[styles.art,pixelRendering]}/>
    {note && <>
      <Image source={foldedNote} testID="room-drawer-note-art" pointerEvents="none" accessible={false} resizeMode="stretch" style={[styles.art,pixelRendering]}/>
      {onOpen && <Pressable testID="room-drawer-note-opener"
        accessibilityRole="button" accessibilityLabel={`Inspect note in the drawer: ${note}`}
        onPress={onOpen} style={styles.note}/>}
    </>}
    {hasPhotos&&(onPhotos?<Pressable testID="room-drawer-photo-packet" accessibilityRole="button" accessibilityLabel={photoLabel}
      onPress={onPhotos} style={styles.photoTouch}>
      <View pointerEvents="none" testID="room-drawer-photo-packet-art" style={styles.photoStack}><View style={styles.photoFace}/></View>
    </Pressable>:<View pointerEvents="none" style={styles.photoTouch}>
      <View style={styles.photoStack}><View style={styles.photoFace}/></View>
    </View>)}
    {onLetters?<Pressable testID="room-drawer-letters" accessibilityRole="button" accessibilityLabel="Inspect the future-letter envelope"
      onPress={onLetters} style={styles.letterTouch}>{envelope}</Pressable>
      :<View pointerEvents="none" style={styles.letterTouch}>{envelope}</View>}
  </View>;
}

const styles=StyleSheet.create({
  art:{...StyleSheet.absoluteFill,width:'100%',height:'100%',pointerEvents:'none'},
  // Centre of the paper's registered (63,166)–(102,183) grid footprint.
  note:{position:'absolute',left:'42.31%',top:`${noteCenter * 100}%`,width:targetSize,height:targetSize,
    transform:[{translateX:-targetSize/2},{translateY:-targetSize/2}]},
  photoTouch:{position:'absolute',left:'57%',top:'40.2%',width:44,height:44,transform:[{translateX:-22},{translateY:-22}],justifyContent:'center',alignItems:'center'},
  // Set against the drawer's front lip, below the folded note. The 44 dp
  // target starts at the edge of the note's target even in a short viewport.
  letterTouch:{position:'absolute',left:'43%',top:`${noteCenter * 100}%`,width:targetSize,height:targetSize,
    transform:[{translateX:-targetSize/2},{translateY:targetSize/2}],
    alignItems:'center',paddingTop:2},
  envelope:{width:25,height:14,borderRadius:2,borderWidth:1,borderColor:'#76533e',backgroundColor:'#e9bf84',
    transform:[{rotate:'-6deg'}],alignItems:'center',overflow:'hidden'},
  flap:{position:'absolute',top:-6,width:24,height:13,transform:[{rotate:'25deg'}],
    borderBottomWidth:1,borderRightWidth:1,borderColor:'#946848',backgroundColor:'#f7d7a5'},
  seal:{position:'absolute',top:6,width:5,height:5,borderRadius:2,backgroundColor:'#8c4146'},
  photoStack:{width:22,height:19,backgroundColor:'#ead9b2',borderWidth:1,borderColor:'#785638',transform:[{rotate:'-12deg'}],padding:2,paddingBottom:5},
  photoFace:{flex:1,backgroundColor:'#685245',borderWidth:1,borderColor:'#c4a675'},
});
