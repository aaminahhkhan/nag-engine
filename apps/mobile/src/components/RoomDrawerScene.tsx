import {Image, Pressable, StyleSheet, View} from 'react-native';

const openDrawer = require('../../assets/room-drawer-open.png');
const foldedNote = require('../../assets/room-drawer-note.png');

export default function RoomDrawerScene({note, onOpen}: {note?: string; onOpen: () => void}) {
  return <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
    <Image source={openDrawer} testID="room-drawer-open-art" accessible={false} resizeMode="stretch" style={styles.art}/>
    {note && <>
      <Image source={foldedNote} testID="room-drawer-note-art" accessible={false} resizeMode="stretch" style={styles.art}/>
      <Pressable
        accessibilityRole="button" accessibilityLabel={`Inspect note in the drawer: ${note}`}
        onPress={onOpen} style={styles.note}/>
    </>}
  </View>;
}

const styles=StyleSheet.create({
  art:{...StyleSheet.absoluteFill,width:'100%',height:'100%',pointerEvents:'none'},
  // Centre of the paper's registered (63,166)–(102,183) grid footprint.
  note:{position:'absolute',left:'32.31%',top:'43.625%',width:'20%',minWidth:44,height:44,transform:[{translateY:-22}]},
});
