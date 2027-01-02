import {Pressable,StyleSheet,Text,View} from 'react-native';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import HomeQuestGlyph from './HomeQuestGlyph';
export const shopShelves=[
 {id:'room',label:'Room goods',tone:semantic.plan,glyph:'shop'},
 {id:'wardrobe',label:'X’s wardrobe',tone:semantic.muted,glyph:'x_room'},
 {id:'your-look',label:'Your look',tone:semantic.care,glyph:'achievements'},
 {id:'grace',label:'Streak grace',tone:semantic.prayer,glyph:'rest'},
] as const;
export type ShopShelf=typeof shopShelves[number]['id'];
export default function ShopShelfNavigator({ready,onJump,notice}:{ready:Partial<Record<ShopShelf,number>>;onJump:(shelf:ShopShelf)=>void;notice?:string}){
 const art=usePaletteStyles(buttons),s=usePaletteStyles(base);
 return <View style={s.card} testID="shop-shelf-navigator">
   <Text accessibilityRole="header" style={s.title}>Shop shelves</Text>
   <Text style={s.copy}>Jump to the collection you want.</Text>
   <View style={s.grid}>{shopShelves.map(item=><Pressable key={item.id} accessibilityRole="button" accessibilityLabel={'Jump to '+item.label}
     disabled={ready[item.id]===undefined} accessibilityState={{disabled:ready[item.id]===undefined}} onPress={()=>onJump(item.id)}
     style={({pressed})=>[art.tile,s.tile,{backgroundColor:item.tone.surface,borderColor:item.tone.border,borderBottomColor:item.tone.border},ready[item.id]===undefined&&s.disabled,pressed&&art.pressed]}><HomeQuestGlyph id={item.glyph} size={14}/><Text style={[art.label,s.label,{color:item.tone.ink}]}>{item.label} ›</Text></Pressable>)}</View>
   {!!notice&&<Text accessibilityLiveRegion="polite" style={s.copy}>{notice}</Text>}
 </View>;
}
const base=StyleSheet.create({card:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:10,padding:10,gap:6},title:{fontSize:17,fontWeight:'800',color:blue.ink},copy:{fontSize:12,lineHeight:17,color:blue.secondary},grid:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',gap:6},tile:{width:'48.5%',minHeight:44,justifyContent:'center',alignItems:'center',flexDirection:'row',gap:4,paddingHorizontal:5,paddingVertical:5},label:{fontSize:12,textAlign:'center',flexShrink:1},disabled:{opacity:.6}});
