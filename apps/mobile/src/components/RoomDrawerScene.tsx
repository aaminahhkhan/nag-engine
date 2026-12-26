import {Image, Pressable, StyleSheet, View} from 'react-native';
import {pixelRendering} from '../theme/pixelArt';

const openDrawer = require('../../assets/room-drawer-open.png');
const foldedNote = require('../../assets/room-drawer-note.png');

export default function RoomDrawerScene({note, onOpen,hasPhotos=false,onPhotos}: {note?: string; onOpen?: () => void;hasPhotos?:boolean;onPhotos?:()=>void}) {
  return <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
    <Image source={openDrawer} testID="room-drawer-open-art" accessible={false} resizeMode="stretch" style={[styles.art,pixelRendering]}/>
    {note && <>
      <Image source={foldedNote} testID="room-drawer-note-art" accessible={false} resizeMode="stretch" style={[styles.art,pixelRendering]}/>
      {onOpen && <Pressable testID="room-drawer-note-opener"
        accessibilityRole="button" accessibilityLabel={`Inspect note in the drawer: ${note}`}
        onPress={onOpen} style={styles.note}/>}
    </>}
    {hasPhotos&&(onPhotos?<Pressable testID="room-drawer-photo-packet" accessibilityRole="button" accessibilityLabel="Inspect X’s photo packet"
      onPress={onPhotos} style={styles.photoTouch}>
      <View pointerEvents="none" style={styles.photoStack}><View style={styles.photoFace}/></View>
    </Pressable>:<View pointerEvents="none" style={styles.photoTouch}>
      <View style={styles.photoStack}><View style={styles.photoFace}/></View>
    </View>)}
  </View>;
}

const styles=StyleSheet.create({
  art:{...StyleSheet.absoluteFill,width:'100%',height:'100%',pointerEvents:'none'},
  // Centre of the paper's registered (63,166)–(102,183) grid footprint.
  note:{position:'absolute',left:'42.31%',top:'43.625%',width:44,height:44,transform:[{translateX:-22},{translateY:-22}]},
  photoTouch:{position:'absolute',left:'57%',top:'40.2%',width:44,height:44,transform:[{translateX:-22},{translateY:-22}],justifyContent:'center',alignItems:'center'},
  photoStack:{width:22,height:19,backgroundColor:'#ead9b2',borderWidth:1,borderColor:'#785638',transform:[{rotate:'-12deg'}],padding:2,paddingBottom:5},
  photoFace:{flex:1,backgroundColor:'#685245',borderWidth:1,borderColor:'#c4a675'},
});
