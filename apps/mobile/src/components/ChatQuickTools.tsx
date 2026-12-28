import {useRef,useState,type ComponentRef} from 'react';
import {searchChatTools} from '@foundation/core';
import {Keyboard,Platform,Pressable,StyleSheet,Text,TextInput,View,type ViewProps} from 'react-native';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons} from '../theme/blueHourButtons';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {visualSemantics as semantic} from '../theme/visualSemantics';

export type ChatTool={label:string;action:()=>void;disabled?:boolean;hint?:string;keywords?:readonly string[]};
const PAGE=8;
const groupTone=(id:string)=>id==='checkins'?semantic.care:id==='study'?semantic.pending:id==='x'?semantic.muted:semantic.plan;
export type ChatToolGroup={id:string;label:string;description:string;tools:readonly ChatTool[];note?:string};

/** Inline, bounded by the existing chat scroll view. No overlay or second
 * navigation stack; opening the tray never changes the user's plan. */
export default function ChatQuickTools({groups,selected,onSelect,onAction}:{groups:readonly ChatToolGroup[];selected:string;onSelect:(id:string)=>void;onAction:(action:()=>void)=>void}){
 const s=usePaletteStyles(styles),art=usePaletteStyles(blueHourButtons);
 const group=groups.find(g=>g.id===selected)??groups[0];
 const tone=groupTone(group.id);
 const [query,setQuery]=useState(''),[limit,setLimit]=useState(PAGE);
 const searching=!!query.trim(),results=searching?searchChatTools(groups,query):[];
 const displayed=results.slice(0,limit);
 const clear=()=>{setQuery('');setLimit(PAGE);Keyboard.dismiss();};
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
 const toolRow=(tool:ChatTool,index:number,count:number,searchGroup?:{groupId:string;groupLabel:string})=>{
   const marker=searchGroup?groupTone(searchGroup.groupId):null;
   return <Pressable key={searchGroup?searchGroup.groupId+'|'+tool.label:tool.label} accessibilityRole="button" accessibilityLabel={tool.label}
     accessibilityHint={searchGroup?(searchGroup.groupLabel+(tool.hint?' · '+tool.hint:'')):tool.hint}
     accessibilityState={{disabled:!!tool.disabled}} disabled={tool.disabled}
     onPress={()=>{if(tool.disabled)return;if(searching)Keyboard.dismiss();onAction(tool.action);}}
     style={({pressed})=>[s.action,index===count-1&&s.lastAction,tool.disabled&&s.disabled,pressed&&s.actionPressed]}>
     <View style={s.actionCopy}>
       {!!searchGroup&&marker&&<Text style={[s.resultCategory,{color:marker.ink,backgroundColor:marker.surface,borderColor:marker.border}]}>{searchGroup.groupLabel}</Text>}
       <Text style={s.actionLabel}>{tool.label}</Text>
       {!!searchGroup&&!!tool.hint&&<Text style={s.actionHint}>{tool.hint}</Text>}
       {searching&&tool.disabled&&<Text style={s.actionHint}>Not available right now</Text>}
     </View><View accessible={false} importantForAccessibility="no" aria-hidden style={s.chevron}/>
   </Pressable>;
 };
 return <View testID="chat-quick-tools" style={s.panel}>
  <Text accessibilityRole="header" style={s.title}>Quick actions</Text>
  <Text style={s.hint}>Find something X can do, or keep typing your own message.</Text>
  <View style={s.searchRow}>
    <TextInput accessibilityLabel="Search X actions" testID="chat-action-search" value={query} onChangeText={value=>{setQuery(value);setLimit(PAGE);}}
      placeholder="Find an action…" placeholderTextColor={blue.secondary} style={s.searchInput} maxLength={80} autoCapitalize="none" autoCorrect={false}
      returnKeyType="search" submitBehavior="blurAndSubmit" onSubmitEditing={()=>Keyboard.dismiss()}/>
    {query.length>0&&<Pressable accessibilityRole="button" accessibilityLabel="Clear action search" onPress={clear} style={({pressed})=>[s.clearSearch,pressed&&art.pressed]}><Text style={s.clearSearchText}>Clear</Text></Pressable>}
  </View>
  {searching?<View style={s.searchResults} testID="chat-action-results">
    <View style={s.resultSummary}><Text accessibilityRole="header" style={s.resultTitle}>Matching actions</Text><Text accessibilityLiveRegion="polite" style={s.resultCount}>{results.length} {results.length===1?'match':'matches'}</Text></View>
    {displayed.length?<View style={s.actions}>{displayed.map((row,index)=>toolRow(row.tool,index,displayed.length,row))}</View>:
       <View style={s.noMatch}><Text style={s.resultTitle}>No matching action</Text><Text style={s.hint}>Try “exam”, “reminder”, “water” or “quiz”. You can still type your own message.</Text></View>}
    {results.length>limit&&<Pressable accessibilityRole="button" onPress={()=>setLimit(previous=>previous+PAGE)} style={({pressed})=>[s.more,pressed&&art.pressed]}><Text style={s.clearSearchText}>Show more actions ({results.length-limit})</Text></Pressable>}
    <Text style={s.note}>Search stays on this device. Choosing a result opens its usual prompt or review. Nothing is sent just by searching.</Text>
  </View>:<>
  <View accessibilityRole="tablist" accessibilityLabel="Chat quick action categories" style={s.tabs} {...(Platform.OS==='web'?{onKeyDown:tabKeys}:{})}>
   {groups.map(g=><Pressable key={g.id} ref={node=>{tabs.current[g.id]=node;}} accessibilityRole="tab" accessibilityState={{selected:g.id===group.id}} aria-selected={g.id===group.id} {...(Platform.OS==='web'?{tabIndex:g.id===group.id?0 as const:-1 as const}:{})}
    onPress={()=>onSelect(g.id)} style={({pressed})=>[s.tab,g.id===group.id&&s.tabSelected,g.id===group.id&&{backgroundColor:tone.surface,borderColor:tone.ink,borderBottomColor:tone.ink},pressed&&art.pressed]}>
    <Text style={[s.tabText,g.id===group.id&&s.tabSelectedText,g.id===group.id&&{color:tone.ink}]}>{g.label}</Text>
   </Pressable>)}
  </View>
  <Text style={[s.description,{color:tone.ink,backgroundColor:tone.surface,borderColor:tone.border}]}>{group.description}</Text>
  <View style={s.actions}>{group.tools.map((tool,index)=>toolRow(tool,index,group.tools.length))}</View>
  {!!group.note&&<Text style={s.note}>{group.note}</Text>}
  </>}
 </View>;
}

const styles=StyleSheet.create({
 panel:{padding:10,gap:9,borderWidth:1,borderColor:blue.paperBorder,borderRadius:10,backgroundColor:blue.paper},
 title:{color:blue.ink,fontSize:18,fontWeight:'800',lineHeight:23},
 hint:{color:blue.secondary,fontSize:13,lineHeight:19},
 searchRow:{flexDirection:'row',gap:6,alignItems:'center'},searchInput:{minHeight:44,flex:1,minWidth:0,borderWidth:1,borderColor:semantic.plan.ink,borderRadius:7,backgroundColor:'#fff8e9',color:blue.ink,paddingHorizontal:10,fontSize:14},
 clearSearch:{...blueHourButtons.tile,minHeight:44,minWidth:52,paddingHorizontal:8,justifyContent:'center',alignItems:'center',backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderBottomColor:semantic.plan.ink},clearSearchText:{color:semantic.plan.ink,fontSize:13,fontWeight:'800',textAlign:'center'},
 searchResults:{gap:7},resultSummary:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:6},resultTitle:{fontSize:15,fontWeight:'800',color:blue.ink},resultCount:{fontSize:12,fontWeight:'700',color:semantic.plan.ink},
 resultCategory:{alignSelf:'flex-start',fontSize:10,lineHeight:14,fontWeight:'800',borderWidth:1,borderRadius:4,paddingHorizontal:5,paddingVertical:1,marginBottom:3},noMatch:{padding:10,borderWidth:1,borderColor:semantic.muted.border,borderRadius:7,backgroundColor:semantic.muted.surface,gap:4},
 more:{minHeight:44,justifyContent:'center',alignItems:'center',borderWidth:1,borderColor:semantic.plan.border,borderRadius:7,backgroundColor:semantic.plan.surface,paddingHorizontal:8},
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
