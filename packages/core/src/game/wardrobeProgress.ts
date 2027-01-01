import type {RewardsState} from './rewards';

export type CardiganProgress={
 kind:'owned'|'progress'|'eligible'|'unknown';
 mode:'focus'|'legacy_capped'|null;
 completed:number|null;
 label:string;
 detail:string;
};
const target=3;
const unknown:CardiganProgress={kind:'unknown',mode:null,completed:null,label:'Progress not confirmed',detail:'Refresh the wardrobe to check the saved earning rule.'};
const eligible=(mode:CardiganProgress['mode']):CardiganProgress=>({kind:'eligible',mode,completed:null,label:'Eligibility recorded',detail:'Your saved progress qualifies. Refresh to confirm wardrobe ownership; no purchase is required.'});
/** Present the server-owned milestone, never calculate ownership or change
 * rewards. Durable ownership wins even when current counts are smaller. */
export function describeCardiganProgress(state:Pick<RewardsState,'outfit_owned'|'earning_model'|'focus_sessions'|'first_steps_ready'|'tasks'>):CardiganProgress{
 if(state.outfit_owned.includes('blue_hour_cardigan'))return {kind:'owned',mode:state.earning_model??null,completed:null,label:'Owned',detail:'Already in your wardrobe.'};
 if(state.earning_model==='focus'){
  const count=state.focus_sessions;
  if(typeof count!=='number'||!Number.isSafeInteger(count)||count<0||typeof state.first_steps_ready!=='boolean'||count>=target&&!state.first_steps_ready)return unknown;
  if(state.first_steps_ready)return eligible('focus');
  return {kind:'progress',mode:'focus',completed:count,label:count+' of 3 claimed focus sessions',detail:'Only claimed Focus & earn sessions count. Ordinary task checkmarks do not unlock this outfit.'};
 }
 if(state.earning_model==='legacy_capped'){
  const count=state.tasks;
  if(!Number.isSafeInteger(count)||count<0)return unknown;
  if(count>=target)return eligible('legacy_capped');
  return {kind:'progress',mode:'legacy_capped',completed:count,label:count+' of 3 completed tasks',detail:'This account uses the earlier task-based earning rule.'};
 }
 return unknown;
}
