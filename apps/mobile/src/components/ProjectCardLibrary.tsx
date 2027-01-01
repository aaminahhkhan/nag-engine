import QuestArtBadge from './QuestArtBadge';
import ProjectCardStatus,{cardStatusHint} from './ProjectCardStatus';
import {Fragment,useEffect,useLayoutEffect,useMemo,useRef,useState,type ComponentRef} from 'react';
import {Keyboard,Platform,Pressable,StyleSheet,Text,TextInput,View,type LayoutChangeEvent,type ViewProps} from 'react-native';
import {sortProjectLibrary,projectLibraryPage,PROJECT_LIBRARY_PAGE_SIZE,importantProjectCards,formatProjectDate,projectDeadlineReviewCards,projectLibraryMatch,projectFollowUpReview,savedProjectCheckIns,type CardLibraryMatch,type ProjectCard,type ProjectLibrarySort} from '@foundation/core';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourButtons as buttonArt} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import {theme} from '../theme/theme';

export type ProjectLibraryFilter='all'|'attention'|'followups'|'important'|'exam'|'project'|'complete'|'archived';
const filterTone=(id:ProjectLibraryFilter)=>(id==='attention'||id==='important')?semantic.pending:id==='exam'?semantic.plan:(id==='project'||id==='followups')?semantic.care:id==='complete'?semantic.done:semantic.muted;
const cardTone=(card:ProjectCard)=>card.archived?semantic.muted:card.completed?semantic.done:card.kind==='exam'?semantic.plan:semantic.care;
const primaryFilters:readonly ProjectLibraryFilter[]=['all','exam','project'];
const defaultFilters:readonly {id:ProjectLibraryFilter;label:string}[]=[{id:'all',label:'Current'},{id:'attention',label:'Date review'},{id:'followups',label:'X check-ins'},{id:'important',label:'Important'},{id:'exam',label:'Exams'},{id:'project',label:'Projects'},{id:'complete',label:'Completed'},{id:'archived',label:'Archived'}];

/** A concise library, not a duplicate detail editor. All actions and reviews
 * remain on the exact saved card after deliberate selection. */
export default function ProjectCardLibrary({cards,today,disabled,preparing=false,onOpen,filter,query,onFilter,onQuery,sort,onSort,page,onPage,onLayout,onReload,reloadDisabled,peerChanged}:{cards:readonly ProjectCard[];today:string|null;disabled:boolean;preparing?:boolean;onOpen:(id:string,match?:CardLibraryMatch)=>void;filter:ProjectLibraryFilter;query:string;onFilter:(v:ProjectLibraryFilter)=>void;onQuery:(v:string)=>void;sort:ProjectLibrarySort;onSort:(v:ProjectLibrarySort)=>void;page:number;onPage:(page:number,scroll:boolean)=>void;onLayout:(event:LayoutChangeEvent)=>void;onReload:()=>void;reloadDisabled:boolean;peerChanged:boolean}){
 const styles=usePaletteStyles(paletteBase);
 const important=useMemo(()=>importantProjectCards(cards),[cards]);
 const savedFollowUps=useMemo(()=>savedProjectCheckIns(cards,'0001-01-01','9999-12-31'),[cards]);
 const followups=useMemo(()=>projectFollowUpReview(cards,today),[cards,today]);
 const followUpGroups=useMemo(()=>new Map((followups??[]).map(row=>[row.card.id,row.group])),[followups]);
 const filters=defaultFilters.filter(f=>(f.id!=='archived'||filter==='archived'||cards.some(c=>c.archived))&&(f.id!=='important'||filter==='important'||important.length>0)&&(f.id!=='followups'||filter==='followups'||savedFollowUps.length>0));
 // The full collection, not a search's temporary result or category,
 // determines the layout. A selected review category always remains
 // visible even when the additional choices are collapsed or remounted.
 const dense=cards.length>PROJECT_LIBRARY_PAGE_SIZE;
 const [reviewOpen,setReviewOpen]=useState(false);
 const mainFilters=filters.filter(f=>primaryFilters.includes(f.id));
 const extraFilters=filters.filter(f=>!primaryFilters.includes(f.id));
 const visibleFilters=dense?[...mainFilters,...extraFilters.filter(f=>reviewOpen||f.id===filter)]:filters;
 useEffect(()=>setReviewOpen(false),[dense]);
 const radioRefs=useRef<Partial<Record<ProjectLibraryFilter,ComponentRef<typeof Pressable>|null>>>({});
 type KeyEvent=Parameters<NonNullable<ViewProps['onKeyDown']>>[0];
 const radioKey=(event:KeyEvent,id:ProjectLibraryFilter)=>{
  if(disabled||!('key' in event))return;
  const key=event.key,at=visibleFilters.findIndex(item=>item.id===id);
  const next=key==='ArrowRight'||key==='ArrowDown'?(at+1)%visibleFilters.length:key==='ArrowLeft'||key==='ArrowUp'?(at+visibleFilters.length-1)%visibleFilters.length:key==='Home'?0:key==='End'?visibleFilters.length-1:key===' '||key==='Spacebar'||key==='Enter'?at:-1;
  if(next<0)return;event.preventDefault();event.stopPropagation();
  const choice=visibleFilters[next].id;onFilter(choice);
  requestAnimationFrame(()=>{(radioRefs.current[choice] as unknown as {focus?:(options?:{preventScroll?:boolean})=>void}|null)?.focus?.({preventScroll:true});});
 };

 const attention=useMemo(()=>projectDeadlineReviewCards(cards,today,'attention'),[cards,today]);
 const counts=useMemo(()=>({attention:attention.length,followups:savedFollowUps.length,important:important.length,all:cards.filter(c=>!c.archived&&!c.completed).length,exam:cards.filter(c=>!c.archived&&!c.completed&&c.kind==='exam').length,project:cards.filter(c=>!c.archived&&!c.completed&&c.kind==='project').length,complete:cards.filter(c=>!c.archived&&c.completed).length,archived:cards.filter(c=>c.archived).length}),[cards,attention,important,savedFollowUps]);
 const groups=useMemo(()=>{const map=new Map<string,string[]>();for(const c of cards){const name=c.title.trim().toLocaleLowerCase(),ids=map.get(name);if(ids)ids.push(c.id);else map.set(name,[c.id]);}return map;},[cards]);
 const reorder=filter!=='followups'&&filter!=='attention'&&filter!=='important';
 const rows=useMemo(()=>{
  const q=query.trim();
  const ordered=filter==='followups'?(followups??[]).map(row=>row.card):sortProjectLibrary((filter==='attention'?attention:filter==='important'?important:cards).filter(c=>filter==='archived'?!!c.archived:!c.archived&&(filter==='complete'?!!c.completed:!c.completed&&(filter==='all'||filter==='attention'||filter==='important'||c.kind===filter))),reorder?sort:'deadline');
  return ordered.map(card=>({card,match:q?projectLibraryMatch(card,q):null,group:filter==='followups'?followUpGroups.get(card.id):undefined})).filter(row=>!q||row.match!==null);
 },[cards,attention,important,followups,followUpGroups,filter,query,reorder,sort]);
 const window=projectLibraryPage(rows,page);
 const [sortOpen,setSortOpen]=useState(false);
 useEffect(()=>setSortOpen(false),[filter,query]);
 const canSort=reorder&&rows.length>1;
 const compactSort=canSort&&(dense||window.pages===1);
 const toggleSort=()=>{Keyboard.dismiss();if(dense&&!sortOpen)setReviewOpen(false);setSortOpen(value=>!value);};
 const toggleReview=()=>{Keyboard.dismiss();if(!reviewOpen)setSortOpen(false);setReviewOpen(value=>!value);};
 useEffect(()=>{if(page!==window.page)onPage(window.page,false);},[page,window.page,onPage]);
 const topPrev=useRef<ComponentRef<typeof Pressable>>(null),topNext=useRef<ComponentRef<typeof Pressable>>(null),focusPage=useRef<'previous'|'next'|null>(null);
 const sortRefs=useRef<Partial<Record<ProjectLibrarySort,ComponentRef<typeof Pressable>|null>>>({});
 const sortKey=(event:KeyEvent,id:ProjectLibrarySort)=>{
  if(disabled||!('key' in event)||typeof event.key!=='string'||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End',' ','Spacebar','Enter'].includes(event.key))return;
  event.preventDefault();event.stopPropagation();
  const next=event.key==='Home'?'deadline':event.key==='End'?'name':event.key===' '||event.key==='Spacebar'||event.key==='Enter'?id:id==='name'?'deadline':'name';
  onSort(next);requestAnimationFrame(()=>{(sortRefs.current[next] as unknown as {focus?:(o?:{preventScroll:boolean})=>void}|null)?.focus?.({preventScroll:true});});
 };
 const browse=(next:number)=>{if(disabled)return;Keyboard.dismiss();focusPage.current=next<window.page?'previous':'next';onPage(next,true);};
 useLayoutEffect(()=>{
  const direction=focusPage.current;if(!direction)return;focusPage.current=null;
  if(Platform.OS==='web'){const frame=requestAnimationFrame(()=>{
   const target=((direction==='next'&&window.page+1<window.pages)||window.page===0)?topNext.current:topPrev.current;
   (target as unknown as {focus?:(o?:{preventScroll:boolean})=>void}|null)?.focus?.({preventScroll:false});
  });return()=>cancelAnimationFrame(frame);}
 },[window.page,window.pages]);
 const pager=(label:string,next:number,unavailable:boolean)=><Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled:disabled||unavailable}} disabled={disabled||unavailable} onPress={()=>browse(next)} style={({pressed})=>[styles.pageButton,(disabled||unavailable)&&styles.disabled,pressed&&buttonArt.pressed]}><Text style={styles.pageButtonText}>{next<window.page?'← Previous':'Next →'}</Text></Pressable>;
 return <View style={styles.library} testID="project-card-library" onLayout={onLayout}>
   <View style={styles.header}><QuestArtBadge id="cards" tone={semantic.plan}/><View style={styles.headerCopy}><Text accessibilityRole="header" style={styles.heading}>Your cards</Text><Text accessibilityLiveRegion="polite" style={styles.summary}>{preparing?'Preparing saved cards…':counts.all+' current · '+counts.complete+' completed'+(counts.archived?' · '+counts.archived+' archived':'')}</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Reload saved cards" accessibilityState={{disabled:reloadDisabled}} disabled={reloadDisabled} onPress={onReload} style={({pressed})=>[styles.reload,reloadDisabled&&styles.disabled,pressed&&buttonArt.pressed]}><Text style={styles.reloadLabel}>Reload</Text></Pressable></View>
   {peerChanged&&<View style={styles.reviewHint} testID="library-peer-change"><Text accessibilityRole="alert" style={styles.reviewTitle}>Saved cards changed in another tab</Text><Text style={styles.reviewCopy}>Reload your saved cards before opening a card. The saved records are untouched.</Text></View>}
   {cards.length>0&&<View style={styles.searchField}>
    <TextInput accessibilityLabel="Search cards" placeholder="Find a card, subject or topic…" placeholderTextColor={theme.colors.textMuted} value={query} onChangeText={onQuery} editable={!disabled} style={styles.search} maxLength={100}/>
    {!!query&&<Pressable accessibilityRole="button" accessibilityLabel="Clear card search" disabled={disabled} onPress={()=>onQuery('')} style={({pressed})=>[styles.clear,pressed&&buttonArt.pressed]}><Text style={styles.clearLabel}>Clear</Text></Pressable>}
    {compactSort&&!dense&&<Pressable accessibilityRole="button" accessibilityLabel="Sort cards" aria-expanded={sortOpen} accessibilityState={{expanded:sortOpen,disabled}} disabled={disabled} onPress={toggleSort} style={({pressed})=>[styles.clear,pressed&&buttonArt.pressed]}><Text style={styles.clearLabel}>{sortOpen?'Close':sort==='name'?'A–Z':'Sort'}</Text></Pressable>}
   </View>}
   {dense&&<View style={styles.denseBrowseBar} testID="dense-card-browse-controls">
    <Pressable accessibilityRole="button" accessibilityLabel="Review and history filters" aria-expanded={reviewOpen} accessibilityState={{expanded:reviewOpen,disabled}} disabled={disabled}
      accessibilityHint={counts.attention+' date review, '+counts.followups+' X check-ins, '+counts.important+' important, '+counts.complete+' completed, '+counts.archived+' archived cards'}
      onPress={toggleReview} style={({pressed})=>[styles.denseReview,reviewOpen&&styles.denseReviewOpen,disabled&&styles.disabled,pressed&&buttonArt.pressed]}>
      <Text style={styles.denseReviewTitle}>Review &amp; history {reviewOpen?'↑':'↓'}</Text>
      <Text style={styles.denseReviewCount}>Date review {counts.attention} · Check-ins {counts.followups}</Text>
    </Pressable>
    {compactSort&&<Pressable accessibilityRole="button" accessibilityLabel="Sort cards" aria-expanded={sortOpen} accessibilityState={{expanded:sortOpen,disabled}} disabled={disabled}
      onPress={toggleSort} style={({pressed})=>[styles.denseSort,sortOpen&&styles.denseReviewOpen,disabled&&styles.disabled,pressed&&buttonArt.pressed]}>
      <Text style={styles.denseReviewTitle}>{sortOpen?'Close sort':'Sort · '+(sort==='name'?'A–Z':'Deadline')}</Text>
    </Pressable>}
   </View>}
   <View style={styles.filters} accessibilityRole="radiogroup" accessibilityLabel="Filter cards">
    {visibleFilters.map(({id,label})=><Pressable key={id} ref={node=>{radioRefs.current[id]=node;}} {...(Platform.OS==='web'?{tabIndex:filter===id?0:-1,onKeyDown:(event:KeyEvent)=>radioKey(event,id)}:{})} disabled={disabled} accessibilityRole="radio" accessibilityLabel={id==='followups'?'X check-ins':(id==='exam'?'Exam':id==='project'?'Project':label)+' cards'} accessibilityState={{checked:filter===id,disabled}} aria-checked={filter===id} onPress={()=>onFilter(id)} style={({pressed})=>[styles.filter,dense&&!reviewOpen&&!primaryFilters.includes(id)&&styles.visibleReviewSelection,filter===id&&[styles.selectedFilter,{backgroundColor:filterTone(id).surface,borderColor:filterTone(id).ink,borderBottomColor:filterTone(id).ink}],pressed&&buttonArt.pressed]}>
     <Text style={[styles.filterText,filter===id&&{color:filterTone(id).ink,fontWeight:'800'}]}>{label} {counts[id]}</Text>
    </Pressable>)}
   </View>
   {filter==='important'&&<View style={styles.reviewHint}><Text style={styles.reviewTitle}>Marked important by you</Text><Text style={styles.reviewCopy}>Only active cards you flagged. Earlier deadlines stay first.</Text></View>}
   {filter==='attention'&&<View style={styles.reviewHint}><Text style={styles.reviewTitle}>{today?'Review saved dates':'Calendar unavailable'}</Text><Text style={styles.reviewCopy}>{today?'Past or current deadlines, and cards with no valid date. A missing date can be intentional. Nothing is marked or moved.':'Refresh your profile calendar before reviewing saved dates.'}</Text></View>}
   {filter==='followups'&&<View style={[styles.reviewHint,styles.followUpHint]} testID="check-in-review-summary"><Text style={[styles.reviewTitle,styles.followUpInk]}>{followups?'Review your X check-ins':'Calendar unavailable'}</Text><Text style={[styles.reviewCopy,styles.followUpInk]}>{followups?'Your chosen follow-up dates, not deadlines. Earlier dates do not mean missed work. Open a card to review its date.':'Refresh your profile calendar before reviewing dates.'}</Text>{followups&&<Text style={[styles.reviewTitle,styles.followUpInk]}>{followups.filter(row=>row.group==='today').length} today · {followups.filter(row=>row.group==='earlier').length} earlier · {followups.filter(row=>row.group==='upcoming').length} upcoming</Text>}</View>}
   {!!query.trim()&&<Text accessibilityLiveRegion="polite" style={styles.matchCount}>{rows.length} {rows.length===1?'matching card':'matching cards'} in this group</Text>}
   {reorder&&rows.length>1&&(!compactSort||sortOpen)&&<View style={styles.browseControls}>
    <Text style={styles.browseTitle}>Browse by</Text>
    <View accessibilityRole="radiogroup" accessibilityLabel="Card sort order" style={styles.sortRow}>
     {([{id:'deadline',label:'Deadline'},{id:'name',label:'Name A–Z'}] as const).map(item=><Pressable key={item.id} ref={node=>{sortRefs.current[item.id]=node;}} {...(Platform.OS==='web'?{tabIndex:sort===item.id?0:-1,onKeyDown:(event:KeyEvent)=>sortKey(event,item.id)}:{})} accessibilityRole="radio" accessibilityLabel={'Sort by '+(item.id==='name'?'name':'deadline')} accessibilityState={{checked:sort===item.id,disabled}} aria-checked={sort===item.id} disabled={disabled} onPress={()=>onSort(item.id)} style={({pressed})=>[styles.sortChoice,sort===item.id&&styles.sortSelected,pressed&&buttonArt.pressed]}><Text style={sort===item.id?styles.sortSelectedText:styles.sortText}>{item.label}</Text></Pressable>)}
    </View>
   </View>}
   {window.pages>1&&<View style={styles.pageSummary} testID="project-library-page-navigation">
    <Pressable ref={topPrev} accessibilityRole="button" accessibilityLabel="Previous cards page from header" accessibilityState={{disabled:disabled||window.page===0}} disabled={disabled||window.page===0} onPress={()=>browse(window.page-1)} style={({pressed})=>[styles.pageArrow,(disabled||window.page===0)&&styles.disabled,pressed&&buttonArt.pressed]}><Text style={styles.arrowLabel}>‹</Text></Pressable>
    <View style={styles.pageCaption}><Text accessibilityLiveRegion="polite" style={styles.pageCount}>Showing {window.start+1===window.end?String(window.end):(window.start+1)+'–'+window.end} of {window.total} cards</Text><Text style={styles.matchCount}>Page {window.page+1} of {window.pages}</Text></View>
    <Pressable ref={topNext} accessibilityRole="button" accessibilityLabel="Next cards page from header" accessibilityState={{disabled:disabled||window.page+1>=window.pages}} disabled={disabled||window.page+1>=window.pages} onPress={()=>browse(window.page+1)} style={({pressed})=>[styles.pageArrow,(disabled||window.page+1>=window.pages)&&styles.disabled,pressed&&buttonArt.pressed]}><Text style={styles.arrowLabel}>›</Text></Pressable>
   </View>}

   {!cards.length?<Text style={styles.empty}>No cards yet. Add an exam or ongoing project when you’re ready.</Text>:
    !rows.length?<Text accessibilityLiveRegion="polite" style={styles.empty}>{query.trim()?'No matching cards. Try another search.':filter==='followups'?(followups?'No active X check-ins in this group.':'Saved check-ins need a verified calendar.'):filter==='attention'?'No cards match this date review.':filter==='important'?'No active cards marked important.':filter==='archived'?'No archived cards.':filter==='complete'?'No completed cards yet.':'No current cards in this group.'}</Text>:null}
   {window.rows.map(({card,match,group},index)=>{const same=groups.get(card.title.trim().toLocaleLowerCase())??[];const suffix=same.length>1?' · card '+(same.indexOf(card.id)+1):'';const label='Open card: '+card.title+suffix,tone=cardTone(card);return <Fragment key={card.id}>{group&&window.rows[index-1]?.group!==group&&<Text accessibilityRole="header" style={styles.followUpGroup}>{group==='today'?'Today':group==='earlier'?'Earlier check-ins':'Upcoming check-ins'}</Text>}<Pressable testID={'project-library-card-'+card.id} accessibilityRole="button" accessibilityLabel={label} accessibilityHint={(card.kind==='exam'?'Exam':'Project')+(card.archived?', archived. ':card.completed?', completed. ':'. ')+(card.archived?'Read-only saved history.':cardStatusHint(card,today)+(match&&match.kind!=='title'&&match.kind!=='next-step'?'. Found '+match.label:'')+(card.pausedRevision?' Paused recall, '+card.pausedRevision.answers.length+' of '+card.pausedRevision.questions.length+' answered.':''))} disabled={disabled} onPress={()=>{Keyboard.dismiss();onOpen(card.id,filter==='followups'?undefined:match??undefined);}} style={({pressed})=>[styles.row,{backgroundColor:tone.surface,borderColor:tone.border,borderLeftColor:tone.ink},pressed&&buttonArt.pressed]}>
     <QuestArtBadge id={card.archived?'cards':card.completed?'achievements':card.kind==='exam'?'cards':'plan'} tone={tone} inset/>
     <View style={styles.rowBody}>
      <View style={styles.labels}><Text style={[styles.kicker,{color:tone.ink}]}>{card.kind==='exam'?'Exam':'Project'}{card.archived?' · Archived':card.completed?' · Complete':''}</Text>{!!card.focusSession&&<Text style={styles.focus}>Focus in progress</Text>}{!card.archived&&!!card.pausedRevision&&<Text style={styles.focus}>Paused recall · {card.pausedRevision.answers.length}/{card.pausedRevision.questions.length}</Text>}</View>
      <Text accessible={false} style={[styles.title,{color:tone.ink}]}>{card.title}{suffix}</Text>
      {card.archived?<Text style={[styles.meta,{color:tone.ink}]}>Archived {formatProjectDate(card.archived.day)} · records retained</Text>:<ProjectCardStatus card={card} today={today} checkInFirst={filter==='followups'} showProgress={filter!=='followups'}/>}
      {!!card.nextStep&&<Text style={[styles.next,{color:tone.ink}]} numberOfLines={2}>Next: {card.nextStep}</Text>}
      {!!match&&(match.kind==='chapter'||match.kind==='learning-step')&&<View style={styles.match}><Text style={[styles.matchKind,{color:tone.ink}]}>{match.kind==='chapter'?'FOUND IN SYLLABUS':'FOUND IN LEARNING PATH'}</Text><Text testID={'library-match-'+card.id} style={[styles.matchLabel,{color:tone.ink}]}>{match.label}</Text></View>}
     </View>
     <Text accessible={false} style={[styles.chevron,{color:tone.ink}]}>›</Text>
   </Pressable></Fragment>})}
   {window.pages>1&&<View style={styles.pager}>{pager('Previous cards page',window.page-1,window.page===0)}<Text style={styles.matchCount}>{window.page+1} / {window.pages}</Text>{pager('Next cards page',window.page+1,window.page+1>=window.pages)}</View>}
 </View>;
}
const paletteBase=StyleSheet.create({
 reload:{...buttonArt.tile,minHeight:44,justifyContent:'center',paddingHorizontal:7},reloadLabel:{...buttonArt.label,fontSize:12,textAlign:'center'},
 browseControls:{flexDirection:'row',alignItems:'center',gap:8,flexWrap:'wrap',backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderWidth:1,borderRadius:9,padding:7},
 browseTitle:{fontSize:12,fontWeight:'800',color:semantic.plan.ink},sortRow:{flexDirection:'row',flex:1,gap:5,minWidth:160},
 sortChoice:{flex:1,minHeight:44,alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:semantic.plan.border,borderRadius:7,backgroundColor:theme.colors.surface,paddingHorizontal:4},sortSelected:{backgroundColor:semantic.plan.ink,borderColor:semantic.plan.ink},
 sortText:{color:semantic.plan.ink,fontSize:12,fontWeight:'700',textAlign:'center'},sortSelectedText:{color:semantic.plan.surface,fontSize:12,fontWeight:'800',textAlign:'center'},
 pageSummary:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:7},pageCaption:{flex:1,minWidth:0,alignItems:'center',gap:2},pageCount:{color:theme.colors.textPrimary,fontSize:13,fontWeight:'800',textAlign:'center'},pageArrow:{...buttonArt.tile,minWidth:44,minHeight:44,alignItems:'center',justifyContent:'center',paddingHorizontal:8},arrowLabel:{...buttonArt.label,fontSize:23,lineHeight:26},
 pager:{flexDirection:'row',alignItems:'center',gap:8,justifyContent:'space-between',paddingVertical:4},pageButton:{...buttonArt.tile,flex:1,minHeight:44,alignItems:'center',justifyContent:'center',paddingHorizontal:5},pageButtonText:{...buttonArt.label,fontSize:12,textAlign:'center'},disabled:{opacity:.48},

 followUpHint:{backgroundColor:semantic.care.surface,borderColor:semantic.care.border},followUpInk:{color:semantic.care.ink},followUpGroup:{fontSize:14,fontWeight:'800',color:theme.colors.textPrimary,paddingTop:6},reviewHint:{backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border,borderWidth:1,borderRadius:8,padding:10,gap:4},reviewTitle:{fontWeight:'800',color:semantic.pending.ink,fontSize:14},reviewCopy:{color:semantic.pending.ink,fontSize:13,lineHeight:19},library:{gap:10},header:{flexDirection:'row',alignItems:'center',gap:9},headerCopy:{flex:1,minWidth:0,gap:2},heading:{fontSize:20,fontWeight:'800',color:theme.colors.textPrimary},summary:{fontSize:13,color:theme.colors.textSecondary},
 denseBrowseBar:{flexDirection:'row',gap:6,alignItems:'stretch'},denseReview:{flex:1,minWidth:0,minHeight:44,borderWidth:1,borderColor:semantic.care.border,backgroundColor:semantic.care.surface,borderRadius:8,justifyContent:'center',paddingHorizontal:8,paddingVertical:4,gap:1},denseReviewOpen:{borderColor:semantic.plan.ink,borderWidth:2},denseReviewTitle:{fontSize:12,fontWeight:'800',color:semantic.plan.ink},denseReviewCount:{fontSize:11,lineHeight:15,color:semantic.care.ink},denseSort:{minHeight:44,minWidth:88,borderWidth:1,borderColor:semantic.plan.border,backgroundColor:semantic.plan.surface,borderRadius:8,paddingHorizontal:7,justifyContent:'center',alignItems:'center'},visibleReviewSelection:{flexBasis:'100%'},
 filters:{flexDirection:'row',flexWrap:'wrap',gap:6},filter:{...buttonArt.tile,backgroundColor:theme.colors.surface,borderColor:theme.colors.border,borderBottomColor:theme.colors.border,flexBasis:'30%',flexGrow:1,minHeight:44,justifyContent:'center',alignItems:'center',paddingHorizontal:5},filterText:{...buttonArt.label,color:theme.colors.textPrimary,fontSize:12,textAlign:'center'},selectedFilter:{borderBottomWidth:3},
 searchField:{flexDirection:'row',alignItems:'center',borderWidth:1,borderColor:theme.colors.border,borderRadius:10,backgroundColor:theme.colors.surface},
 search:{flex:1,minWidth:0,minHeight:46,paddingHorizontal:10,color:theme.colors.textPrimary},clear:{minHeight:44,minWidth:52,justifyContent:'center',alignItems:'center',paddingHorizontal:6},clearLabel:{color:semantic.plan.ink,fontSize:12,fontWeight:'800'},
 matchCount:{fontSize:12,fontWeight:'700',color:theme.colors.textSecondary},match:{borderTopWidth:1,borderColor:theme.colors.border,paddingTop:5,gap:2},matchKind:{fontSize:10,fontWeight:'800',letterSpacing:.4},matchLabel:{fontSize:13,fontWeight:'700',lineHeight:18},
 row:{flexDirection:'row',alignItems:'center',minHeight:76,borderWidth:1,borderLeftWidth:4,borderColor:theme.colors.border,borderRadius:12,backgroundColor:theme.colors.surfaceMuted,padding:12,gap:10},
 rowBody:{flex:1,minWidth:0,gap:4},labels:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:8},kicker:{fontSize:12,fontWeight:'700',color:theme.colors.textSecondary},focus:{fontSize:12,fontWeight:'700',color:semantic.pending.ink,backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border,borderWidth:1,borderRadius:5,paddingHorizontal:5,paddingVertical:3},title:{fontSize:17,fontWeight:'800',color:theme.colors.textPrimary},meta:{fontSize:13,color:theme.colors.textSecondary},next:{fontSize:14,lineHeight:19,color:theme.colors.textPrimary},chevron:{fontSize:28,color:theme.colors.textSecondary},empty:{fontSize:14,lineHeight:20,color:theme.colors.textSecondary,paddingVertical:8},
});
