import {useRef,type ComponentRef} from 'react';
import {Platform,Pressable,StyleSheet,Text,View,type ViewProps} from 'react-native';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons} from '../theme/blueHourButtons';
import {usePaletteStyles} from '../theme/PlayerPalette';

export type ChatTool={label:string;action:()=>void;disabled?:boolean;hint?:string};
export type ChatToolGroup={id:string;label:string;description:string;tools:readonly ChatTool[];note?:string};

/** Inline, bounded by the existing chat scroll view. No overlay or second
 * navigation stack; opening the tray never changes the user's plan. */
export default function ChatQuickTools({groups,selected,onSelect,onAction}:{groups:readonly ChatToolGroup[];selected:string;onSelect:(id:string)=>void;onAction:(action:()=>void)=>void}){
 const s=usePaletteStyles(styles),art=usePaletteStyles(blueHourButtons);
 const group=groups.find(g=>g.id===selected)??groups[0];
 const tabs=useRef<Record<string,ComponentRef<typeof Pressable>|null>>({});
 type TabKeyEvent=Parameters<NonNullable<ViewProps['onKeyDown']>>[0];
 const tabKeys=(event:TabKeyEvent)=>{
  if(!('key' in event))return;
  const index=groups.findIndex(g=>g.id===group.id),key=event.key;
  const next=key==='ArrowRight'?(index+1)%groups.length:key==='ArrowLeft'?(index+groups.length-1)%groups.length:
    key==='Home'?0:key==='End'?groups.length-1:-1;
  if(next<0)return;
  event.preventDefault();event.stopPropagation();
  const id=groups[next].id;onSelect(id);
  requestAnimationFrame(()=>{(tabs.current[id] as unknown as {focus?:()=>void}|null)?.focus?.();});
 };
 return <View testID="chat-quick-tools" style={s.panel}>
  <Text accessibilityRole="header" style={s.title}>What shall we do?</Text>
  <Text style={s.hint}>Pick a prompt or keep typing your own.</Text>
  <View accessibilityRole="tablist" accessibilityLabel="Chat quick action categories" style={s.tabs} {...(Platform.OS==='web'?{onKeyDown:tabKeys}:{})}>
   {groups.map(g=><Pressable key={g.id} ref={node=>{tabs.current[g.id]=node;}} accessibilityRole="tab" accessibilityState={{selected:g.id===group.id}} aria-selected={g.id===group.id} {...(Platform.OS==='web'?{tabIndex:g.id===group.id?0 as const:-1 as const}:{})}
    onPress={()=>onSelect(g.id)} style={({pressed})=>[s.tab,g.id===group.id&&s.tabSelected,pressed&&art.pressed]}>
    <Text style={[s.tabText,g.id===group.id&&s.tabSelectedText]}>{g.label}</Text>
   </Pressable>)}
  </View>
  <Text style={s.description}>{group.description}</Text>
  <View style={s.actions}>
   {group.tools.map(tool=><Pressable key={tool.label} accessibilityRole="button" accessibilityLabel={tool.label} accessibilityHint={tool.hint}
    accessibilityState={{disabled:!!tool.disabled}} disabled={tool.disabled} onPress={()=>onAction(tool.action)}
    style={({pressed})=>[s.action,tool.disabled&&s.disabled,pressed&&art.pressed]}>
     <Text style={s.actionLabel}>{tool.label}</Text>
     {!!tool.hint&&<Text style={s.actionHint}>{tool.hint}</Text>}
   </Pressable>)}
  </View>
  {!!group.note&&<Text style={s.note}>{group.note}</Text>}
 </View>;
}

const styles=StyleSheet.create({
 panel:{padding:12,gap:10,borderWidth:1,borderColor:blue.tileBorder,borderRadius:10,backgroundColor:blue.tile},
 title:{color:blue.cream,fontSize:18,fontWeight:'800',lineHeight:23},
 hint:{color:blue.cream,fontSize:13,lineHeight:19},
 tabs:{flexDirection:'row',flexWrap:'wrap',gap:6},
 tab:{...blueHourButtons.tile,backgroundColor:blue.night,minHeight:44,paddingHorizontal:10,paddingVertical:6,justifyContent:'center',alignItems:'center',flexGrow:1},
 tabSelected:{...blueHourButtons.selected},
 tabText:{...blueHourButtons.label,fontSize:13,textAlign:'center'},
 tabSelectedText:{...blueHourButtons.selectedLabel},
 description:{color:blue.gold,fontWeight:'700',fontSize:13,lineHeight:19},
 actions:{flexDirection:'row',flexWrap:'wrap',gap:7},
 action:{...blueHourButtons.tile,backgroundColor:blue.night,minHeight:48,padding:9,justifyContent:'center',flexGrow:1,flexBasis:'46%',minWidth:0},
 actionLabel:{...blueHourButtons.label,fontSize:14,lineHeight:19},
 actionHint:{color:blue.cream,fontSize:11,lineHeight:15,marginTop:3},
 disabled:{opacity:.55},
 note:{color:blue.cream,fontSize:12,lineHeight:18,borderTopWidth:1,borderTopColor:blue.tileBorder,paddingTop:8},
});
