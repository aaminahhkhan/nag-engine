import {parseFocusRewardArchive,parseFocusRewardHistory} from '../game/focusRewardSession';
import {parseMemorySyncView} from './memorySyncPolicy';
/** An explicit, lossless export of selected, account-owned app records.
 * Never enumerate arbitrary installation keys or infer ownership by suffix.
 * The scope is a portable snapshot, not an import or account deletion. */
export const archiveGroups = [
  {id:'device-plans',label:'Plans and notes on this device',detail:'Project cards, daily reviews and any exact originals preserved during recovery, saved planning windows, plan advice acknowledgement dates, memory, written achievement notes and card prompt dismissal date, first-plan, task, syllabus and promise review drafts, protected personal time, focus progress, device alert categories and local AI connection preferences.',source:'device'},
  {id:'device-chat',label:'Saved X chat on this device',detail:'Only your explicitly enabled local chat text and saved draft. No live action reviews or memory-note copies.',source:'device'},
  {id:'device-room',label:'X Room memories on this device',detail:'Room settings, notes, activities, paper stars, future letters, photos and drawings.',source:'device'},
  {id:'device-health',label:'Health and daily care records',detail:'Medication instructions, corrections, water, sleep and meal history. Only include if you want them in the file.',source:'device'},
  {id:'device-photos',label:'Achievement proof photos and notes',detail:'Includes your saved images and descriptions. These can be large or sensitive.',source:'device'},
  {id:'cloud-plans',label:'Cloud profile, tasks and commitments',detail:'Profile settings, Agenda occurrence and carry-forward history, prayers, promises and results.',source:'cloud'},
  {id:'cloud-progress',label:'Cloud progression and wallet history',detail:'XP, Coins, trust, streaks, titles, room purchases, wardrobe, gifts and daily closures.',source:'cloud'},
  {id:'cloud-focus',label:'Cloud focus earning history',detail:'Actual saved earning sessions, times, check-ins, outcomes and XP/Coins. Not proof of work.',source:'cloud'},
  {id:'cloud-memory',label:'Cloud synced memory notes',detail:'Only currently shared, unexpired notes. Includes notes not yet imported onto this device; no transcripts.',source:'cloud'},
  {id:'cloud-proofs',label:'Private cloud achievement backups',detail:'Only memories explicitly backed up to your account; includes private photos and notes.',source:'cloud'},
  {id:'cloud-activity',label:'Cloud X interaction history',detail:'Activity events and delivered nag history; may contain personal task titles.',source:'cloud'},
] as const;
export type ArchiveGroup=(typeof archiveGroups)[number]['id'];
type DeviceGroup=Extract<ArchiveGroup,`device-${string}`>;
type CloudGroup=Extract<ArchiveGroup,`cloud-${string}`>;

const devicePrefixes:Record<Exclude<DeviceGroup,'device-photos'>,readonly string[]>={
 'device-plans':['offline-agenda-draft','offline-move-intent','mixed-planning-windows','plan-advice-pacing','project-cards','project-card-recovery','planner-memory','achievement-notes','day-reviews','day-review-recovery','daily-card-cue-dismissal','starter-plan','chat-task-review','chat-syllabus-review','promise-creation-review','task-creation-review','one-off-edit-review','desk-focus','onboarding-draft','protected-time','local-ai','device-alert-categories','tomorrow-prayer-alerts','in-app-quiet-pause'],
 'device-chat':['device-chat-history'],
 'device-room':['room-living','room-notebook','room-activities','room-surprise','room-photos','future-letters','tea-with-x','rain-drawing','falling-stars','paper-star-jar'],
 'device-health':['medications','daily-care'],
};
const root='@lifequest/';
export function archiveDeviceKeys(owner:string,group:DeviceGroup,available:readonly string[]):string[]{
 if(!owner||owner.includes('/'))throw Error('Invalid account identity.');
 if(group==='device-photos'){
  const prefix=root+'achievement-proof/v1/'+encodeURIComponent(owner)+'/';
  return [...new Set(available.filter(key=>key.startsWith(prefix)&&/^[a-zA-Z0-9-]+$/.test(key.slice(prefix.length))))].sort();
 }
 const permitted=new Set(devicePrefixes[group].map(part=>root+part+'/v1/'+(part==='paper-star-jar'?encodeURIComponent(owner):owner)));
 const originals=root+'onboarding-recovery/v1/'+owner+'/';
 return [...new Set(available.filter(key=>permitted.has(key)||group==='device-plans'&&key.startsWith(originals)&&/^[a-f0-9]{64}$/.test(key.slice(originals.length))))].sort();
}

/** All cloud tables have explicit RLS own-account SELECT and user_id columns.
 * Keyset pagination is scoped by the unique key within that owner. */
export const archiveCloudTables={
 'cloud-plans':[
  {table:'profiles',key:'user_id'},{table:'tasks',key:'id'},{table:'task_occurrences',key:'id'},{table:'task_carry_forward_receipts',key:'source_occurrence_id'},{table:'task_history_corrections',key:'id'},
  {table:'prayer_occurrences',key:'id'},{table:'promises',key:'id'},{table:'promise_results',key:'id'},{table:'vow_result_corrections',key:'id'},{table:'prayer_promise_corrections',key:'id'},{table:'proof_promise_links',key:'id'},
 ],
 'cloud-progress':[
  {table:'user_state',key:'user_id'},{table:'x_rewards',key:'user_id'},{table:'xp_ledger',key:'id'},{table:'coin_ledger',key:'id'},
  {table:'trust_ledger',key:'id'},{table:'streak_grace_tokens',key:'id'},{table:'user_unlocks',key:'unlock_id'},{table:'day_closures',key:'date'},
 ],
 'cloud-focus':[], // owner-checked read-only history snapshot, no technical receipts
 'cloud-memory':[], // owner-checked read-only RPC, not a public table
 'cloud-proofs':[], // separately selected, owner-checked private RPC
 'cloud-activity':[{table:'events',key:'id'},{table:'nag_log',key:'id'}],
} as const satisfies Record<CloudGroup,readonly {table:string;key:string}[]>;
export type ArchiveCloudTable=(typeof archiveCloudTables)[CloudGroup][number];
export type ArchiveRow=Readonly<Record<string,unknown>>;
export type ArchiveDeviceEntry={key:string;encoding:'raw-utf8';value:string};
export type ArchiveSection={id:ArchiveGroup;device?:ArchiveDeviceEntry[];cloud?:Record<string,ArchiveRow[]>};
export type AccountArchive={format:'lifequest-account-snapshot';version:1;createdAt:string;sections:ArchiveSection[];limitations:string[]};

export const ARCHIVE_LIMITATIONS=[
 'Only selected categories and records on this device or readable from the signed-in cloud account are included.',
 'This is a portable personal record, not a restorable app backup or a transactionally consistent database dump.',
 'Sign-in credentials, tokens, guest plans, technical recovery queues, and server-only receipts are excluded. Expired or revoked cloud memory is not included.',
 'The file is not encrypted. Keep it private, especially if you include health records, photos, personal notes or activity.',
];
/** 24 MiB conservative UTF-8 upper bound. Avoid unbounded allocation on a phone.
 * Never silently truncate a chosen section. Narrow the selection instead. */
const MAX_ARCHIVE_BYTES=24*1024*1024;
export function checkArchiveSize(serialized:string){
 if(serialized.length*3>MAX_ARCHIVE_BYTES)throw Error('The selected export is too large for one file. Choose fewer categories and try again.');
}
export function validateArchivePage(rows:unknown,owner:string,key:string,previous:string|null):ArchiveRow[]{
 if(!Array.isArray(rows))throw Error('Cloud returned unreadable account records.');
 let cursor=previous;
 for(const row of rows){
  if(!row||typeof row!=='object'||row.user_id!==owner||typeof row[key]!=='string'||!row[key]||
   cursor!==null&&row[key]<=cursor)throw Error('Cloud account or record order changed. Nothing was prepared.');
  cursor=row[key];
 }
 return rows as ArchiveRow[];
}
/** A successful HTTP response is not evidence of a complete page. Verify
 * the exact remaining count on every keyset query, including the empty table.
 * A concurrent insertion/deletion or short response must not become a
 * plausible-looking partial export. Counts do not make separate reads atomic. */
export function validateCountedArchivePage(rows:unknown,owner:string,key:string,previous:string|null,count:unknown,expectedRemaining:number|null,pageSize:number,maxRows:number){
 const validated=validateArchivePage(rows,owner,key,previous);
 if(typeof count!=='number'||!Number.isSafeInteger(count)||count<0||count>maxRows||
    expectedRemaining!==null&&count!==expectedRemaining||
    validated.length!==Math.min(count,pageSize))throw Error('Cloud record counts changed or could not be verified. No partial file was prepared. Try again.');
 return {rows:validated,remaining:count-validated.length};
}

/** Human-facing labels only; never surface raw IDs or record values in the
 * scope receipt. The exact data remains in the deliberately downloaded file. */
const archiveTableLabels:Readonly<Record<string,string>>={
 profiles:'Profile settings',tasks:'Task definitions',task_occurrences:'Agenda entries',task_carry_forward_receipts:'Carry-forward history',
 task_history_corrections:'Task history corrections',prayer_occurrences:'Prayer records',promises:'Promises',promise_results:'Promise results',
 vow_result_corrections:'Vow corrections',prayer_promise_corrections:'Prayer promise corrections',proof_promise_links:'Promise proof links',
 user_state:'Player progress',x_rewards:'Room and gift ownership',xp_ledger:'XP receipts',coin_ledger:'Coin receipts',trust_ledger:'Trust receipts',
 streak_grace_tokens:'Streak grace records',user_unlocks:'Earned unlocks',day_closures:'Daily closures',focus_reward_sessions:'Focus earning sessions',
 memory_notes:'Shared memory notes',achievement_backups:'Private achievement backups',events:'X activity events',nag_log:'Nag history',
};
export function archiveRecordBreakdown(section:ArchiveSection):{key:string;label:string;count:number}[]{
 return Object.entries(section.cloud??{}).map(([key,rows])=>({key,label:archiveTableLabels[key]??'Other selected records',count:rows.length}));
}

/** A dedicated snapshot has an explicit owner and authoritative profile day.
 * Never use the regular sync read (which may purge expired notes). Export only
 * approved note fields, not the internal revision or the bank's metadata. */
export function validateArchiveMemory(value:unknown,owner:string):ArchiveRow[]{
 if(!value||typeof value!=='object')throw Error('Cloud memory returned unreadable account records.');
 const v=value as Record<string,unknown>;
 if(!owner||v.owner_id!==owner)throw Error('Cloud account changed. Nothing was prepared.');
 if(typeof v.profile_day!=='string')throw Error('Cloud memory returned an unreadable profile day.');
 const view=parseMemorySyncView(v,v.profile_day);
 if(!view)throw Error('Cloud memory returned unreadable notes. No partial file was prepared.');
 return view.notes.map(note=>({user_id:owner,...note}));
}
/** Validate the complete bounded snapshot without copying unknown response
 * fields or leaking the technical retry journal. Reuse the strict history
 * contract and additionally check identity/order across page-sized chunks. */
export function validateArchiveFocus(value:unknown,owner:string):ArchiveRow[]{
 if(!value||typeof value!=='object')throw Error('Cloud focus history returned unreadable account records.');
 const envelope=value as Record<string,unknown>;
 if(envelope.owner_id!==owner||!parseFocusRewardHistory({owner_id:owner,rows:[],has_more:false},owner))throw Error('Cloud account changed. Nothing was prepared.');
 if(!Array.isArray(envelope.rows)||envelope.rows.length>5000)throw Error('Cloud focus history returned an unreadable or oversized snapshot. No partial file was prepared.');
 const parsed=parseFocusRewardArchive(value,owner);
 if(!parsed)throw Error('Cloud focus history returned unreadable sessions. No partial file was prepared.');
 const raw=(value as {rows:Record<string,unknown>[]}).rows;
 return parsed.rows.map((row,i)=>({user_id:owner,id:row.id,duration_minutes:row.minutes,starts_at:raw[i].starts_at,confirmed_at:raw[i].confirmed_at,closed_at:raw[i].closed_at,status:row.status,xp_awarded:row.xp,coins_awarded:row.coins}));
}
export function makeAccountArchive(sections:ArchiveSection[],createdAt:Date):{archive:AccountArchive;serialized:string}{
 if(!sections.length||!Number.isFinite(createdAt.getTime())||new Set(sections.map(s=>s.id)).size!==sections.length)
  throw Error('Select at least one export category.');
 const archive:AccountArchive={format:'lifequest-account-snapshot',version:1,createdAt:createdAt.toISOString(),sections,limitations:[...ARCHIVE_LIMITATIONS]};
 const serialized=JSON.stringify(archive,null,2);
 checkArchiveSize(serialized);
 return {archive,serialized};
}
