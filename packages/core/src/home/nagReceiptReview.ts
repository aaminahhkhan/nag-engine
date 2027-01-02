import {profileDayKey} from '../clock/profileDay';
import {validLifeQuestTimezone} from '../planner/onboarding';

export const NAG_RECEIPT_QUERY_LIMIT=61;
export type NagReceiptScope={owner:string;day:string;zone:string;asOf:string};
export type NagReceiptRow={
 id:string;user_id:string;client_event_id:string|null;type:string;screen:string|null;occurred_at:string;
 rule_id:string|null;sequence_id:string|null;sequence_started_at:string|null;beat_index:string|null;deferred:string|null;
};
export type NagReceiptItem={id:string;time:string;surface:string;label:string;reason:string;beats:number;legacy:boolean;deferred:boolean};
export type NagReceiptReview={scope:NagReceiptScope;items:NagReceiptItem[];limited:boolean};

/** Distinguish a request about a recorded in-app nudge from a normal chat
 * follow-up or a question about an existing phone reminder's schedule. */
export function chatNagReceiptIntent(message:string):'review'|'clarify'|null{
 const text=message.trim().replace(/[’‘]/g,"'").replace(/[.!?]+$/,'').replace(/^(?:x,? |please )/i,'').replace(/ please$/i,'').toLowerCase();
 if(/^(?:why (?:did|do) (?:you|x) (?:nag|nudge) me(?: (?:today|just now))?|(?:show|explain|review)(?: me)? (?:my |the )?(?:recent|last|latest|today's) (?:x(?:'s)? |in-app |x(?:'s)? in-app )?(?:nudge(?:s)?|nag(?:s)?|in-app message(?:s)?)|why did (?:you|x) (?:send|show) (?:that|the last) (?:in-app )?(?:nudge|nag))$/.test(text))return 'review';
 if(/^why did x say that$/.test(text)||/^why (?:did|do) (?:you|x) (?:nag|nudge) me about\s+.+$/.test(text))return 'clarify';
 return null;
}
const id=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const stamp=(v:unknown):number=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(v)?Date.parse(v):NaN;
export function makeNagReceiptScope(owner:string,day:string,zone:string,now:Date):NagReceiptScope|null{
 if(!owner||!validLifeQuestTimezone(zone)||profileDayKey(now,zone)!==day||!Number.isFinite(+now))return null;
 return {owner,day,zone,asOf:now.toISOString()};
}
export function nagReceiptLowerBound(scope:NagReceiptScope):string{
 // Safe lower UTC bound includes the whole profile day even across a clock
 // change; the exact profile-day filter is applied again to returned rows.
 return new Date(Date.parse(scope.day+'T00:00:00Z')-86400000).toISOString();
}
type Explanation={label:string;reason:string};
const explanations:Record<string,Explanation>=Object.create(null);
function group(keys:string[],label:string,reason:string){for(const k of keys)explanations[k]={label,reason};}
group(['A1_poke_flat','A1_poke_irritated','A1_poke_annoyed','A1_poke_angry'],'Poke response','X’s poke-response rule was recorded. It reacts to taps in the app, not to an inferred feeling.');
group(['B1_task_due_at_time'],'Task start reminder','The scheduled-start rule was recorded. It checks a saved task clock; it does not establish whether you started working.');
group(['B1_task_due_unmarked'],'After-task check-in','The planned-block check-in rule was recorded. It checks for an unmarked task after its grace window, not whether you were actually working.');
group(['B2_tasks_piling_up'],'Overdue task check','The overdue-task rule was recorded. It checks saved timed task entries, not your effort or intent.');
group(['B5_repeated_move'],'Planning check-in','The repeated-move rule was recorded. It reacts to confirmed moves to later times, not a guess about procrastination.');
group(['B6_morning_review'],'Morning review','The chosen morning review rule was recorded. It is an invitation to review the day, not another required task.');
group(['B3_evening_review'],'Evening review','The chosen evening review rule was recorded. It is an invitation to review the day, not a second day-close or penalty.');
group(['C5_plan_checkin'],'Planning check-in','The saved planning-rhythm rule was recorded. It offers a plan review based on recorded activity, not a demand to work.');
group(['H1_rhythm_checkin'],'Rhythm check-in','The optional rhythm check-in rule was recorded. It offers a review, not a claim about your mood.');
group(['B4_task_marked_early'],'Early task check','The early-checkmark rule was recorded. It compares a recorded checkmark with a saved clock, not how much work you did.');
group(['B6_task_marked_on_time'],'On-time task check','The on-time checkmark rule was recorded. It compares a recorded checkmark with a saved clock, not your effort.');
group(['D6_late_completion','D6_late_pattern'],'Late task check','The late-checkmark rule was recorded. It compares recorded task checks with saved times, not why you were late.');
group(['D5_quick_checkmarks'],'Quick task checks','The quick-checkmark rule was recorded. It responds to closely timed task checks, not proof of cheating or work quality.');
group(['F4_back_and_calm'],'Welcome back','The return-after-break rule was recorded. It responds to recorded checkmarks after a break, not a claim about your mood.');
group(['F1_tease_shutdown','A3_idle_teasing_close','A3_idle_teasing_warn','A3_idle_no_poking','Fatigue_recovery'],'Play or pause cue','An app-interaction or pause rule was recorded. It is a response to saved app activity, not an assessment of your emotions.');
group(['D1_toggle_loop_lock','D1_toggle_loop_tier1','D1_toggle_loop_tier2','D3_mark_then_undo','D4_undo_after_praise','C4_add_delete_loop','D2_bulk_mark','D2_late_catch_up'],'Task interaction cue','A task-interaction rule was recorded. It reacts to recorded changes or checks; it does not establish effort or intention.');
group(['H2_return_after_absence'],'Welcome back','The app-return rule was recorded. It responds to saved activity dates, not what happened while you were away.');
group(['H3_streak_milestone','H4_streak_broken','I2_rare_praise'],'Progress cue','A saved progress or streak rule was recorded. It describes recorded app progress, not an assessment of you.');
group(['E2_prayer_day_locked','E2_prayer_repeat_early','E1_prayer_early_mark','E5_all_five_at_once','E3_prayer_window_passed','G1_promise_too_many','G5_promise_broken','G2_promise_several','G3_promise_after_drop','G4_promise_single'],'Private check-in','A private routine or promise rule was recorded. Its personal details are not repeated here; review the corresponding private area if you want details.');
const unknown:Explanation={label:'Saved X message',reason:'The receipt has no supported reason I can verify. I won’t guess why X said it.'};
const surfaces:Record<string,string>={home:'Home',agenda:'Agenda',chat:'Chat',room:'X’s Room',cards:'Cards','study-focus':'Study focus',promises:'Promises',rewards:'Rewards'};
const surfaceName=(v:string|null)=>v&&Object.prototype.hasOwnProperty.call(surfaces,v)?surfaces[v]:'App';
const timeLabel=(at:number,zone:string)=>new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).format(new Date(at));

/** Validate owner and exact receipt identity, group only actual saved beats,
 * and expose factual rule descriptions without quotes, IDs or personal
 * target metadata. This is a bounded read, not a history or delivery claim. */
export function buildNagReceiptReview(rows:readonly NagReceiptRow[],scope:NagReceiptScope):NagReceiptReview|null{
 const end=stamp(scope.asOf);
 if(!makeNagReceiptScope(scope.owner,scope.day,scope.zone,new Date(end))||!Array.isArray(rows)||rows.length>NAG_RECEIPT_QUERY_LIMIT)return null;
 const cutoff=Date.parse(nagReceiptLowerBound(scope));
 const seenIds=new Set<string>(),seenClients=new Set<string>();
 const groups=new Map<string,{rule:string|null;screen:string|null;start:string|null;at:number;indices:Set<number>;deferred:boolean;legacy:boolean}>();
 let prev=Infinity;
 for(const r of rows){
  if(!r||r.user_id!==scope.owner||r.type!=='nag_shown'||typeof r.id!=='string'||!id.test(r.id)||seenIds.has(r.id))return null;
  const at=stamp(r.occurred_at);if(!Number.isFinite(at)||at<cutoff||at>end||at>prev)return null;prev=at;seenIds.add(r.id);
  if(r.client_event_id!==null){if(typeof r.client_event_id!=='string'||!id.test(r.client_event_id)||seenClients.has(r.client_event_id))return null;seenClients.add(r.client_event_id);}
  if(profileDayKey(new Date(at),scope.zone)!==scope.day)continue;
  if(r.rule_id!==null&&(typeof r.rule_id!=='string'||r.rule_id.length>120)||r.screen!==null&&(typeof r.screen!=='string'||r.screen.length>80)||r.deferred!==null&&r.deferred!=='true'&&r.deferred!=='false')return null;
  const legacy=r.sequence_id===null&&r.sequence_started_at===null&&r.beat_index===null;
  const index=legacy?0:typeof r.beat_index==='string'&&/^(0|[1-9]\d{0,2})$/.test(r.beat_index)?Number(r.beat_index):-1;
  if(!legacy&&(!r.client_event_id||typeof r.sequence_id!=='string'||!id.test(r.sequence_id)||!Number.isFinite(stamp(r.sequence_started_at))||stamp(r.sequence_started_at)>at||index<0))return null;
  const key=legacy?'legacy:'+r.id:r.sequence_id!;
  const old=groups.get(key);
  if(old){if(old.rule!==r.rule_id||old.screen!==r.screen||old.start!==r.sequence_started_at||old.indices.has(index)||old.deferred!==(r.deferred==='true'))return null;old.indices.add(index);}
  else groups.set(key,{rule:r.rule_id,screen:r.screen,start:r.sequence_started_at,at,indices:new Set([index]),legacy,deferred:r.deferred==='true'});
 }
 const list=[...groups.values()];
 const items=list.slice(0,6).map((g,i)=>{
  const description=g.legacy?{label:'Older saved X message',reason:'This older receipt has no verified message sequence. I won’t reconstruct its reason.'}:explanations[g.rule??'']??unknown;
  return {id:String(i+1),time:timeLabel(g.at,scope.zone),surface:surfaceName(g.screen),label:description.label,reason:description.reason,beats:g.indices.size,legacy:g.legacy,deferred:g.deferred&&(g.rule==='B1_task_due_at_time'||g.rule==='B1_task_due_unmarked')};
 });
 return {scope,items,limited:rows.length===NAG_RECEIPT_QUERY_LIMIT||list.length>6};
}
