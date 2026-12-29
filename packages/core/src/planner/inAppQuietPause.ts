/** An explicitly chosen, device-local pause of unsolicited in-app X speech.
 * It is not an account switch, calendar block, phone alarm or reward rule. */
export const quietPauseMinutes=[15,30,60] as const;
export type QuietPauseMinutes=typeof quietPauseMinutes[number];
export type QuietPauseRecord={version:1;owner:string;startedAt:number;until:number};
export type QuietPausePhase='idle'|'active'|'expired'|'clock-changed';
const ownerPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const minuteMs=60_000;
export function validQuietPauseMinutes(value:unknown):value is QuietPauseMinutes{return quietPauseMinutes.includes(value as QuietPauseMinutes);}
function validTimestamp(value:unknown):value is number{return typeof value==='number'&&Number.isSafeInteger(value)&&value>=0;}
export function makeQuietPause(owner:string,minutes:QuietPauseMinutes,now:number):QuietPauseRecord|null{
 if(!ownerPattern.test(owner)||!validQuietPauseMinutes(minutes)||!validTimestamp(now)||!Number.isSafeInteger(now+minutes*minuteMs))return null;
 return {version:1,owner,startedAt:now,until:now+minutes*minuteMs};
}
export function readQuietPause(raw:string|null,owner:string):QuietPauseRecord|null{
 if(!ownerPattern.test(owner))throw Error('Invalid account.');
 if(raw===null)return null;
 const value=JSON.parse(raw);
 if(!value||typeof value!=='object'||Object.keys(value).sort().join(',')!=='owner,startedAt,until,version'||value.version!==1||value.owner!==owner)throw Error('Saved quiet break could not be verified.');
 if(value.startedAt===null&&value.until===null)return null;
 if(!validTimestamp(value.startedAt)||!validTimestamp(value.until)||!validQuietPauseMinutes((value.until-value.startedAt)/minuteMs))throw Error('Invalid quiet break.');
 return value;
}
export function encodeQuietPause(owner:string,record:QuietPauseRecord|null):string{
 if(!ownerPattern.test(owner))throw Error('Invalid account.');
 const bytes=JSON.stringify(record??{version:1,owner,startedAt:null,until:null});
 readQuietPause(bytes,owner);return bytes;
}
export function quietPausePhase(record:QuietPauseRecord|null,now:number):QuietPausePhase{
 if(!record)return 'idle';
 if(!validTimestamp(now)||now<record.startedAt)return 'clock-changed';
 return now>=record.until?'expired':'active';
}
export function quietPauseRemaining(record:QuietPauseRecord|null,now:number):number{
 return record&&quietPausePhase(record,now)==='active'?Math.min(60,Math.ceil((record.until-now)/minuteMs)):0;
}
/** Intentional room/poke speech and direct lock safety feedback are distinct
 * from unsolicited rule prompts. Neither phone reminders nor rule enforcement
 * reads this presentation-only permission. */
export function quietPauseAllowsRule(rule?:string):boolean{return !!rule&&(rule.startsWith('A1_poke_')||rule.startsWith('D1_toggle_loop'));}
export type ChatQuietPauseIntent={kind:'open';minutes?:QuietPauseMinutes}|{kind:'clarify'};
export function chatQuietPauseIntent(message:string):ChatQuietPauseIntent|null{
 if(/[;\r\n]/.test(message))return null;
 const text=message.trim().toLowerCase().replace(/[’‘]/g,"'").replace(/\s+/g,' ').replace(/[.!?]+$/,'').trim();
 if(/^(?:please )?(?:resume x(?:'s nudges)?|end (?:my )?quiet break|take a quiet break(?: from x)?|quiet break from x|pause x(?:'s nudges)?|mute x)$/.test(text))return {kind:'open'};
 const m=/^(?:please )?(?:pause x(?:'s nudges)?|mute x|take a quiet break from x) for (.+)$/.exec(text);
 if(!m)return null;
 if(/^(?:an? |one |1 )hour$/.test(m[1]))return {kind:'open',minutes:60};
 const duration=/^(\d+)\s*(?:minutes?|mins?)$/.exec(m[1]);
 const value=Number(duration?.[1]);
 return validQuietPauseMinutes(value)?{kind:'open',minutes:value}:{kind:'clarify'};
}
