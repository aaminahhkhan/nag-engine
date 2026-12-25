import {useRef,type ComponentRef} from 'react';
import {Platform,Pressable,StyleSheet,Text,View,type ViewProps} from 'react-native';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
import {blueHourHome as blue} from '../theme/blueHourHome';

export type FocusedSection<T extends string>={id:T;label:string;accessibleLabel?:string};
/** Compact, consistent section picker with real web keyboard navigation and
 * native accessible selected state. The caller owns view and draft semantics. */
export default function FocusedSectionTabs<T extends string>({sections,selected,onSelect,label,disabled=false,wrap=false}:{sections:readonly FocusedSection<T>[];selected:T;onSelect:(id:T)=>void;label:string;disabled?:boolean;wrap?:boolean}){
 const styles=usePaletteStyles(base);
 const refs=useRef<Partial<Record<T,ComponentRef<typeof Pressable>|null>>>({});
 type KeyEvent=Parameters<NonNullable<ViewProps['onKeyDown']>>[0];
 const keyDown=(event:KeyEvent,id:T)=>{
  if(disabled||!('key' in event))return;
  const key=event.key,at=sections.findIndex(item=>item.id===id);
  const n=key==='ArrowRight'||key==='ArrowDown'?(at+1)%sections.length:key==='ArrowLeft'||key==='ArrowUp'?(at+sections.length-1)%sections.length:key==='Home'?0:key==='End'?sections.length-1:key===' '||key==='Spacebar'||key==='Enter'?at:-1;
  if(n<0)return;event.preventDefault();event.stopPropagation();const next=sections[n].id;onSelect(next);
  // Every tab stays mounted. Focus synchronously while handling the key so a
  // later click or typing focus cannot be stolen by a queued animation frame.
  (refs.current[next] as unknown as {focus?:(options?:{preventScroll?:boolean})=>void}|null)?.focus?.({preventScroll:true});
 };
 return <View style={[styles.tabs,wrap&&styles.wrap]} accessibilityRole="tablist" accessibilityLabel={label}>
  {sections.map(item=><Pressable key={item.id} ref={node=>{refs.current[item.id]=node;}} accessibilityRole="tab" accessibilityLabel={item.accessibleLabel??item.label}
   accessibilityState={{selected:selected===item.id,disabled}} aria-selected={selected===item.id} disabled={disabled} {...(Platform.OS==='web'?{tabIndex:selected===item.id?0:-1,onKeyDown:(event:KeyEvent)=>keyDown(event,item.id)}:{})}
   onPress={()=>onSelect(item.id)} style={({pressed})=>[styles.tab,wrap&&styles.wrappedTab,selected===item.id&&styles.active,disabled&&styles.disabled,pressed&&buttons.pressed]}>
   <Text style={selected===item.id?styles.activeLabel:styles.label}>{item.label}</Text>
  </Pressable>)}
 </View>;
}
const base=StyleSheet.create({
 tabs:{flexDirection:'row',gap:6,paddingHorizontal:12,paddingVertical:8,borderBottomWidth:1,borderColor:blue.tileBorder},
 wrap:{flexWrap:'wrap'},wrappedTab:{flexBasis:'28%',flexGrow:1},tab:{...buttons.tile,minHeight:46,flex:1,minWidth:0,justifyContent:'center',alignItems:'center',padding:4},active:{...buttons.selected},
 label:{...buttons.label,fontSize:12,textAlign:'center'},activeLabel:{...buttons.selectedLabel,fontSize:12,textAlign:'center'},disabled:{opacity:.55},
});
