import {useRef,useState,type ComponentRef} from 'react';
import {partitionChatTools,searchChatTools} from '@foundation/core';
import {Keyboard,Platform,Pressable,StyleSheet,Text,TextInput,View,type ViewProps} from 'react-native';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons} from '../theme/blueHourButtons';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {visualSemantics as semantic} from '../theme/visualSemantics';

export type ChatTool={label:string;action:()=>void;disabled?:boolean;hint?:string;keywords?:readonly string[];section?:string};
const PAGE=8;
const groupTone=(id:string)=>id==='checkins'?semantic.care:id==='study'?semantic.pending:id==='x'?semantic.muted:semantic.plan;
export type ChatToolGroup={id:string;label:string;description:string;tools:readonly ChatTool[];note?:string};
type SectionTone=typeof semantic.plan|typeof semantic.care|typeof semantic.pending|typeof semantic.muted|typeof semantic.deadline;
type SectionInfo={id:string;label:string;description:string;tone:SectionTone};
const catalogue:Record<string,readonly SectionInfo[]>={
 today:[
  {id:'day',label:'For today',description:'What’s left, what fits, and time to breathe.',tone:semantic.plan},
  {id:'calendar',label:'Your calendar',description:'Look back or ahead to saved plans.',tone:semantic.pending},
  {id:'care',label:'Daily care',description:'Your private water, meals and sleep records.',tone:semantic.care},
  {id:'medication',label:'Medication & supplements',description:'Review your own reminder schedules and outcomes.',tone:semantic.muted},
 ],
 tasks:[
  {id:'everyday',label:'Everyday tasks',description:'Find, create or edit one item.',tone:semantic.plan},
  {id:'repeat',label:'Repeat routines',description:'Manage habits and their dates.',tone:semantic.pending},
  {id:'commitments',label:'Protected time',description:'Keep fixed commitments safe.',tone:semantic.care},
  {id:'batch',label:'Plan together',description:'Review more than one responsibility.',tone:semantic.muted},
 ],
 study:[
  {id:'work',label:'Study & focus',description:'Choose a session, record time or catch up.',tone:semantic.care},
  {id:'cards',label:'Exams & projects',description:'Review actual cards, dates and status.',tone:semantic.pending},
  {id:'recall',label:'Revision & recall',description:'Chapters, practice and saved questions.',tone:semantic.plan},
  {id:'learning',label:'Learning & teaching',description:'Skills, next steps and lesson preparation.',tone:semantic.muted},
  {id:'records',label:'Progress & evidence',description:'Your own notes, links and selected files.',tone:semantic.deadline},
 ],
 checkins:[
  {id:'reflect',label:'Pause & reflect',description:'Take a moment without changing your plan.',tone:semantic.care},
  {id:'history',label:'Look back',description:'Review the history you’ve actually recorded.',tone:semantic.pending},
 ],
 x:[
  {id:'talk',label:'Spend time with X',description:'Talk, listen or play a little.',tone:semantic.muted},
  {id:'memories',label:'Private memories',description:'Choose what you want to keep and review.',tone:semantic.care},
  {id:'promises',label:'Promises',description:'Review your own commitments.',tone:semantic.pending},
  {id:'ai',label:'Optional local AI',description:'Only the configured local model, when you choose.',tone:semantic.plan},
 ],
};
const otherSection:SectionInfo={id:'other',label:'More actions',description:'Other available tools.',tone:semantic.muted};


/** Inline, bounded by the existing chat scroll view. No overlay or second
 * navigation stack; opening the tray never changes the user's plan. */
export default function ChatQuickTools({groups,selected,onSelect,onAction}:{groups:readonly ChatToolGroup[];selected:string;onSelect:(id:string)=>void;onAction:(action:()=>void)=>void}){
 const s=usePaletteStyles(styles),art=usePaletteStyles(blueHourButtons);
 const group=groups.find(g=>g.id===selected)??groups[0];
 const tone=groupTone(group.id);
 const [query,setQuery]=useState(''),[limit,setLimit]=useState(PAGE);
 const [scope,setScope]=useState<{group:string;id:string}|null>(null),[filterOpen,setFilterOpen]=useState(false);
 const filterButton=useRef<ComponentRef<typeof Pressable>>(null);
 const info=catalogue[group.id]??[];
 const sections=partitionChatTools(group.tools,info.map(row=>row.id)).map(section=>({...section,info:info.find(row=>row.id===section.id)??otherSection}));
 const focused=scope?.group===group.id?sections.find(section=>section.id===scope.id):undefined;
 const chooseGroup=(id:string)=>{setScope(null);setFilterOpen(false);onSelect(id);};
 const chooseSection=(id:string|null)=>{setScope(id?{group:group.id,id}:null);setFilterOpen(false);
  if(Platform.OS==='web')requestAnimationFrame(()=>{(filterButton.current as unknown as {focus?:()=>void}|null)?.focus?.();});};
 const visibleSections=focused?[focused]:sections;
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
  const id=groups[next].id;chooseGroup(id);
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
       {(!!searchGroup||!!focused)&&!!tool.hint&&<Text style={s.actionHint}>{tool.hint}</Text>}
       {searching&&tool.disabled&&<Text style={s.actionHint}>Not available right now</Text>}
     </View><View accessible={false} importantForAccessibility="no" aria-hidden style={s.chevron}/>
   </Pressable>;
 };
 return <View testID="chat-quick-tools" style={s.panel}>
  <Text accessibilityRole="header" style={s.title}>Quick actions</Text>
  <View style={s.searchRow}>
    <TextInput accessibilityLabel="Search X actions" accessibilityHint="Search available actions across every category, or keep typing in the chat below." testID="chat-action-search" value={query} onChangeText={value=>{setQuery(value);setLimit(PAGE);}}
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
    onPress={()=>chooseGroup(g.id)} style={({pressed})=>[s.tab,g.id===group.id&&s.tabSelected,g.id===group.id&&{backgroundColor:tone.surface,borderColor:tone.ink,borderBottomColor:tone.ink},pressed&&art.pressed]}>
    <Text style={[s.tabText,g.id===group.id&&s.tabSelectedText,g.id===group.id&&{color:tone.ink}]}>{g.label}</Text>
   </Pressable>)}
  </View>
  {sections.length>1&&<View style={s.filterArea}>
    <View style={s.filterRow}>
      <Pressable ref={filterButton} testID="chat-action-purpose-filter" accessibilityRole="button" accessibilityLabel="Filter actions by purpose"
        accessibilityHint={group.description+' '+(focused?'Showing '+focused.info.label:'Showing all '+group.tools.length+' actions')} accessibilityState={{expanded:filterOpen}} aria-expanded={filterOpen}
        onPress={()=>setFilterOpen(value=>!value)} style={({pressed})=>[s.filterButton,pressed&&art.pressed]}>
        <View style={s.actionCopy}><Text style={s.filterCaption}>Browse by purpose</Text>
         <Text style={s.filterCurrent}>{focused?focused.info.label:'All actions'} · {focused?focused.tools.length:group.tools.length}</Text></View>
        <Text accessible={false} importantForAccessibility="no" aria-hidden style={s.filterArrow}>{filterOpen?'−':'+'}</Text>
      </Pressable>
      {!!focused&&<Pressable accessibilityRole="button" accessibilityLabel="Show all category actions" onPress={()=>chooseSection(null)} style={({pressed})=>[s.resetFilter,pressed&&art.pressed]}><Text style={s.filterText}>All</Text></Pressable>}
    </View>
    {filterOpen&&<View testID="chat-action-purpose-options" style={s.filterOptions}>
      <Pressable accessibilityRole="button" accessibilityLabel="All category actions" accessibilityState={{selected:!focused}} onPress={()=>chooseSection(null)}
        style={({pressed})=>[s.filterChoice,!focused&&s.filterChoiceSelected,pressed&&art.pressed]}><Text style={s.filterText}>All actions</Text><Text style={s.sectionCount}>{group.tools.length}</Text></Pressable>
      {sections.map(section=><Pressable key={section.id} accessibilityRole="button" accessibilityLabel={'Show '+section.info.label+' actions'} accessibilityHint={section.info.description} accessibilityState={{selected:focused?.id===section.id}}
        onPress={()=>chooseSection(section.id)} style={({pressed})=>[s.filterChoice,focused?.id===section.id&&s.filterChoiceSelected,pressed&&art.pressed]}>
          <Text style={s.filterText}>{section.info.label}</Text><Text style={s.sectionCount}>{section.tools.length}</Text>
        </Pressable>)}
    </View>}
  </View>}
  <View testID="chat-action-sections" style={s.sections}>
    {visibleSections.map(section=><View key={section.id} testID={'chat-action-section-'+section.id} style={s.section}>
      <View style={[s.sectionHeading,{backgroundColor:section.info.tone.surface,borderColor:section.info.tone.border}]}>
        <View style={s.actionCopy}><Text accessibilityRole="header" style={[s.sectionTitle,{color:section.info.tone.ink}]}>{section.info.label}</Text>
          </View>
        <Text style={[s.sectionNumber,{color:section.info.tone.ink}]}>{section.tools.length}</Text>
      </View>
      <View style={s.actions}>{section.tools.map((tool,index)=>toolRow(tool,index,section.tools.length))}</View>
    </View>)}
  </View>
  {!!group.note&&<Text style={s.note}>{group.note}</Text>}
  </>}
 </View>;
}

const styles=StyleSheet.create({
 panel:{padding:8,gap:6,borderWidth:1,borderColor:blue.paperBorder,borderRadius:10,backgroundColor:blue.paper},
 title:{color:blue.ink,fontSize:18,fontWeight:'800',lineHeight:21},
 hint:{color:blue.secondary,fontSize:13,lineHeight:19},
 searchRow:{flexDirection:'row',gap:6,alignItems:'center'},searchInput:{minHeight:44,flex:1,minWidth:0,borderWidth:1,borderColor:semantic.plan.ink,borderRadius:7,backgroundColor:'#fff8e9',color:blue.ink,paddingHorizontal:10,fontSize:14},
 clearSearch:{...blueHourButtons.tile,minHeight:44,minWidth:52,paddingHorizontal:8,justifyContent:'center',alignItems:'center',backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderBottomColor:semantic.plan.ink},clearSearchText:{color:semantic.plan.ink,fontSize:13,fontWeight:'800',textAlign:'center'},
 searchResults:{gap:7},resultSummary:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:6},resultTitle:{fontSize:15,fontWeight:'800',color:blue.ink},resultCount:{fontSize:12,fontWeight:'700',color:semantic.plan.ink},
 resultCategory:{alignSelf:'flex-start',fontSize:10,lineHeight:14,fontWeight:'800',borderWidth:1,borderRadius:4,paddingHorizontal:5,paddingVertical:1,marginBottom:3},noMatch:{padding:10,borderWidth:1,borderColor:semantic.muted.border,borderRadius:7,backgroundColor:semantic.muted.surface,gap:4},
 more:{minHeight:44,justifyContent:'center',alignItems:'center',borderWidth:1,borderColor:semantic.plan.border,borderRadius:7,backgroundColor:semantic.plan.surface,paddingHorizontal:8},
 tabs:{flexDirection:'row',flexWrap:'wrap',gap:4},
 tab:{backgroundColor:'#fff8e9',minHeight:44, minWidth:44,paddingHorizontal:8,paddingVertical:6,justifyContent:'center',alignItems:'center',flexGrow:1,flexBasis:'30%',borderWidth:1,borderColor:blue.tileBorder,borderRadius:4},
 tabSelected:{...blueHourButtons.selected},
 tabText:{color:blue.ink,fontWeight:'700',fontSize:13,textAlign:'center'},
 tabSelectedText:{...blueHourButtons.selectedLabel},
 filterArea:{gap:6},filterRow:{flexDirection:'row',alignItems:'stretch',gap:6},
 filterButton:{...blueHourButtons.tile,flex:1,minHeight:44,flexDirection:'row',gap:6,alignItems:'center',paddingHorizontal:9,paddingVertical:3,borderColor:blue.tileBorder,backgroundColor:blue.tile,borderBottomColor:blue.shadow},
 filterCurrent:{color:'#fff7e8',fontSize:15,fontWeight:'800',lineHeight:20},
 filterCaption:{color:'#d9cfe8',fontSize:11,fontWeight:'700',lineHeight:13},
 filterText:{color:blue.ink,fontSize:14,fontWeight:'800',lineHeight:19},
 filterArrow:{color:'#fff7e8',fontSize:21,fontWeight:'700',width:24,textAlign:'center'},
 resetFilter:{...blueHourButtons.tile,minWidth:48,minHeight:44,backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderBottomColor:semantic.plan.ink,justifyContent:'center',alignItems:'center'},
 filterOptions:{borderWidth:1,borderRadius:7,borderColor:blue.paperBorder,backgroundColor:'#fff8e9',padding:4,gap:3},
 filterChoice:{minHeight:44,padding:8,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:7,borderWidth:1,borderColor:'transparent',borderRadius:5},
 filterChoiceSelected:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.ink},
 sectionCount:{color:blue.secondary,fontSize:13,fontWeight:'700',flexShrink:0},
 sections:{gap:14},section:{gap:4},sectionHeading:{flexDirection:'row',gap:8,alignItems:'center',borderWidth:1,borderRadius:7,paddingHorizontal:9,paddingVertical:4},
 sectionTitle:{fontSize:14,lineHeight:19,fontWeight:'800'},
 sectionNumber:{fontSize:14,fontWeight:'800',minWidth:24,textAlign:'center'},
 actions:{backgroundColor:'#fff8e9',borderWidth:1,borderColor:blue.paperBorder,borderRadius:7,overflow:'hidden'},
 action:{minHeight:48,paddingHorizontal:10,paddingVertical:7,flexDirection:'row',alignItems:'center',gap:10,borderBottomWidth:1,borderBottomColor:blue.paperBorder},
 actionCopy:{flex:1,minWidth:0},chevron:{width:7,height:7,borderRightWidth:2,borderTopWidth:2,borderColor:blue.secondary,transform:[{rotate:'45deg'}],flexShrink:0,marginRight:3},
 lastAction:{borderBottomWidth:0},actionPressed:{opacity:.82},
 actionLabel:{color:blue.ink,fontWeight:'700',fontSize:14,lineHeight:19},
 actionHint:{color:blue.secondary,fontSize:11,lineHeight:15,marginTop:3},
 disabled:{opacity:.55},
 note:{color:blue.secondary,fontSize:12,lineHeight:18,borderTopWidth:1,borderTopColor:blue.paperBorder,paddingTop:8},
});
