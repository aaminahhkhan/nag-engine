import {Image, Pressable, StyleSheet, View} from 'react-native';

const openDrawer = require('../../assets/room-drawer-open.png');
const foldedNote = require('../../assets/room-drawer-note.png');

export default function RoomDrawerScene({note, onOpen}: {note?: string; onOpen: () => void}) {
  return <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
    <Image source={openDrawer} testID="room-drawer-open-art" accessible={false} resizeMode="stretch" style={styles.art}/>
    {note && <Pressable
      accessibilityRole="button" accessibilityLabel={`Inspect note in the drawer: ${note}`}
      onPress={onOpen} style={styles.note}>
      <Image source={foldedNote} accessible={false} resizeMode="stretch" style={styles.paper}/>
    </Pressable>}
  </View>;
}

const styles=StyleSheet.create({
  art:{...StyleSheet.absoluteFill,width:'100%',height:'100%',pointerEvents:'none'},
  note:{position:'absolute',left:'20%',top:'42.25%',width:'20.51%',height:'9.75%',minWidth:44,minHeight:44},
  paper:{width:'100%',height:'100%'},
});
