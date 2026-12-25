import {useRef,type ComponentRef} from 'react';
import {Platform,Pressable,StyleSheet,Text,View,type ViewProps} from 'react-native';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons} from '../theme/blueHourButtons';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {visualSemantics as semantic} from '../theme/visualSemantics';

export type ChatTool={label:string;action:()=>void;disabled?:boolean;hint?:string};
export type ChatToolGroup={id:string;label:string;description:string;tools:readonly ChatTool[];note?:string};

/** Inline, bounded by the existing chat scroll view. No overlay or second
 * navigation stack; opening the tray never changes the user's plan. */
export default function ChatQuickTools({groups,selected,onSelect,onAction}:{groups:readonly ChatToolGroup[];selected:string;onSelect:(id:string)=>void;onAction:(action:()=>void)=>void}){
 const s=usePaletteStyles(styles),art=usePaletteStyles(blueHourButtons);
 const group=groups.find(g=>g.id===selected)??groups[0];
 const tone=group.id==='checkins'?semantic.care:group.id==='study'?semantic.pending:group.id==='x'?semantic.muted:semantic.plan;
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
  <Text accessibilityRole="header" style={s.title}>Quick actions</Text>
  <Text style={s.hint}>Pick a prompt or keep typing your own.</Text>
  <View accessibilityRole="tablist" accessibilityLabel="Chat quick action categories" style={s.tabs} {...(Platform.OS==='web'?{onKeyDown:tabKeys}:{})}>
   {groups.map(g=><Pressable key={g.id} ref={node=>{tabs.current[g.id]=node;}} accessibilityRole="tab" accessibilityState={{selected:g.id===group.id}} aria-selected={g.id===group.id} {...(Platform.OS==='web'?{tabIndex:g.id===group.id?0 as const:-1 as const}:{})}
    onPress={()=>onSelect(g.id)} style={({pressed})=>[s.tab,g.id===group.id&&s.tabSelected,g.id===group.id&&{backgroundColor:tone.surface,borderColor:tone.ink,borderBottomColor:tone.ink},pressed&&art.pressed]}>
    <Text style={[s.tabText,g.id===group.id&&s.tabSelectedText,g.id===group.id&&{color:tone.ink}]}>{g.label}</Text>
   </Pressable>)}
  </View>
  <Text style={[s.description,{color:tone.ink,backgroundColor:tone.surface,borderColor:tone.border}]}>{group.description}</Text>
  <View style={s.actions}>
   {group.tools.map((tool,index)=><Pressable key={tool.label} accessibilityRole="button" accessibilityLabel={tool.label} accessibilityHint={tool.hint}
    accessibilityState={{disabled:!!tool.disabled}} disabled={tool.disabled} onPress={()=>onAction(tool.action)}
    style={({pressed})=>[s.action,index===group.tools.length-1&&s.lastAction,tool.disabled&&s.disabled,pressed&&s.actionPressed]}>
     <View style={s.actionCopy}><Text style={s.actionLabel}>{tool.label}</Text>
     {!!tool.hint&&<Text style={s.actionHint}>{tool.hint}</Text>}</View>
     <View accessible={false} importantForAccessibility="no" aria-hidden style={s.chevron}/>
   </Pressable>)}
  </View>
  {!!group.note&&<Text style={s.note}>{group.note}</Text>}
 </View>;
}

const styles=StyleSheet.create({
 panel:{padding:10,gap:9,borderWidth:1,borderColor:blue.paperBorder,borderRadius:10,backgroundColor:blue.paper},
 title:{color:blue.ink,fontSize:18,fontWeight:'800',lineHeight:23},
 hint:{color:blue.secondary,fontSize:13,lineHeight:19},
 tabs:{flexDirection:'row',flexWrap:'wrap',gap:6},
 tab:{backgroundColor:'#fff8e9',minHeight:44, minWidth:44,paddingHorizontal:8,paddingVertical:6,justifyContent:'center',alignItems:'center',flexGrow:1,flexBasis:'30%',borderWidth:1,borderColor:blue.tileBorder,borderRadius:4},
 tabSelected:{...blueHourButtons.selected},
 tabText:{color:blue.ink,fontWeight:'700',fontSize:13,textAlign:'center'},
 tabSelectedText:{...blueHourButtons.selectedLabel},
 description:{fontWeight:'700',fontSize:13,lineHeight:19,padding:8,borderWidth:1,borderRadius:6},
 actions:{backgroundColor:'#fff8e9',borderWidth:1,borderColor:blue.paperBorder,borderRadius:7,overflow:'hidden'},
 action:{minHeight:48,paddingHorizontal:10,paddingVertical:7,flexDirection:'row',alignItems:'center',gap:10,borderBottomWidth:1,borderBottomColor:blue.paperBorder},
 actionCopy:{flex:1,minWidth:0},chevron:{width:7,height:7,borderRightWidth:2,borderTopWidth:2,borderColor:blue.secondary,transform:[{rotate:'45deg'}],flexShrink:0,marginRight:3},
 lastAction:{borderBottomWidth:0},actionPressed:{opacity:.82},
 actionLabel:{color:blue.ink,fontWeight:'700',fontSize:14,lineHeight:19},
 actionHint:{color:blue.secondary,fontSize:11,lineHeight:15,marginTop:3},
 disabled:{opacity:.55},
 note:{color:blue.secondary,fontSize:12,lineHeight:18,borderTopWidth:1,borderTopColor:blue.paperBorder,paddingTop:8},
});
