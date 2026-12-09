import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { worldPalette as color } from '../theme/worldPalette';

const cupboardArt = require('../../assets/room-props/cupboard-open-pixel.png');

// Normalized pixel regions match draw_cupboard.py. The furniture, not a list,
// is the navigation surface; the item name is still available to screen readers.
export const cupboardItems = [
  { id: 'coat', name: 'Old olive coat', detail: 'The cuff is shiny where he rubs it while thinking.',
    region: { left: '26%', top: '25%', width: '44%', height: '32%' } },
  { id: 'scarf', name: 'Folded scarf', detail: 'Two slightly crooked stitches. He fixed it himself.',
    region: { left: '27%', top: '62%', width: '44%', height: '14%' } },
  { id: 'blanket', name: 'Spare blanket', detail: '“Take it if you’re cold. Just leave me one corner.” — X',
    region: { left: '27%', top: '78%', width: '46%', height: '15%' } },
] as const;

export type CupboardItem = typeof cupboardItems[number]['id'];

export default function CupboardInterior({ selected, seen, width, height, onInspect, onClose, clueReply }: {
  selected: CupboardItem | null; seen: readonly CupboardItem[]; width: number; height: number;
  onInspect: (id: CupboardItem) => void; onClose: () => void; clueReply?: string;
}) {
  const item = cupboardItems.find(candidate => candidate.id === selected);
  const artworkWidth = Math.min(338, width > 0 ? Math.max(218, width - 32) : 270,
    height > 0 ? Math.max(218, (height - 218) * 5 / 6) : 270);
  return <View style={styles.overlay} accessibilityLabel="Inside X’s cupboard">
    <View style={styles.header}>
      <Text accessibilityRole="header" style={styles.title}>X’s cupboard</Text>
      <Pressable accessibilityRole="button" onPress={onClose} style={styles.close}>
        <Text style={styles.closeText}>Close cupboard</Text>
      </Pressable>
    </View>
    <ScrollView style={styles.scroll} contentContainerStyle={styles.layout} showsVerticalScrollIndicator={false}>
      <View style={[styles.artwork,{width:artworkWidth}]}>
        <Image source={cupboardArt} style={styles.pixels} resizeMode="contain" accessible={false}/>
        {cupboardItems.map(({ id, name, region }) => {
          const familiar = seen.includes(id);
          const active = selected === id;
          return <Pressable key={id} accessibilityRole="button" accessibilityLabel={name}
            accessibilityHint={familiar ? 'Previously inspected.' : 'Look closer.'}
            accessibilityState={{ expanded: active }} onPress={() => onInspect(id)}
            style={({pressed, focused}: {pressed: boolean; focused?: boolean}) => [
              styles.hit,region,(active || pressed || focused) && styles.hitActive,
            ]}>
              <View pointerEvents="none" style={[styles.glint,familiar && styles.glintSeen]} />
          </Pressable>;
        })}
      </View>
      <View style={styles.caption} accessibilityLiveRegion="polite">
        {item ? <>
          <Text style={styles.itemName}>{item.name}</Text>
          <Text style={styles.copy}>{item.detail}</Text>
        </> : <Text style={styles.copy}>Tap the coat, scarf, or blanket to look closer.</Text>}
        {!!clueReply && <Text style={styles.clue}>{clueReply}</Text>}
      </View>
    </ScrollView>
  </View>;
}

const styles = StyleSheet.create({
  overlay: { position:'absolute', zIndex:3, top:64, bottom:86, left:12, right:12, gap:5,
    backgroundColor:'#201a17fa', borderColor:'#976f51', borderWidth:1, borderRadius:12, overflow:'hidden' },
  header: { minHeight:52, flexDirection:'row', justifyContent:'space-between', alignItems:'center',
    paddingHorizontal:10, gap:7, borderBottomWidth:1, borderBottomColor:'#534032' },
  title: { color:color.cream, fontSize:17, fontWeight:'800', flexShrink:1 },
  close: { minWidth:44,minHeight:44,justifyContent:'center',paddingHorizontal:8 },
  closeText: { color:color.amber,fontSize:13,fontWeight:'700' },
  scroll:{flex:1, minHeight:0},
  layout: { flexGrow:1, alignItems:'center', justifyContent:'center', paddingHorizontal:8, paddingVertical:5, gap:7 },
  artwork: { position:'relative', aspectRatio:5/6, flexShrink:0 },
  pixels: { width:'100%',height:'100%' },
  hit: { position:'absolute', minWidth:44,minHeight:44, justifyContent:'center', alignItems:'flex-end',
    borderRadius:5,borderColor:'transparent',borderWidth:1 },
  hitActive: { borderColor:'#e9b677',backgroundColor:'#e9b6771c' },
  glint: { width:7,height:7,borderColor:'#603c26',borderWidth:1,marginRight:2,
    backgroundColor:color.amber,transform:[{rotate:'45deg'}] },
  glintSeen:{backgroundColor:'#8e8272'},
  caption: { minHeight:61, width:'100%', backgroundColor:'#37281f',borderColor:'#634a37',borderWidth:1,
    paddingHorizontal:10,paddingVertical:6,borderRadius:6,gap:3 },
  itemName: { color:color.amber,fontSize:15,fontWeight:'800' },
  copy: { color:color.cream,fontSize:14,lineHeight:19 },
  clue: { color:'#ddbf95',fontSize:13,lineHeight:18 },
});
