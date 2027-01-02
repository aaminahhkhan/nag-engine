import {profileDayKey} from '../clock/profileDay';
import {validLifeQuestTimezone} from '../planner/onboarding';
import {compareTimestampIdCursor,parseTimestampIdCursor} from '../shared/timestampIdCursor';
import {parseAppliedReceiptHistory,type WalletBoundary,type WalletHistory} from './walletHistory';

export type TrustHistoryScope={owner:string;day:string;zone:string;from:string;asOf:string};
const thirtyDays=30*86400000;
const lowId='00000000-0000-0000-0000-000000000000',highId='ffffffff-ffff-ffff-ffff-ffffffffffff';
/** Fixed rolling thirty-day window, not a reconstructed lifetime history.
 * Calendar identity is the profile's date/zone. Refresh explicitly reanchors. */
export function makeTrustHistoryScope(owner:string,day:string,zone:string,now:Date):TrustHistoryScope|null{
 if(!owner||!Number.isFinite(+now)||!validLifeQuestTimezone(zone)||profileDayKey(now,zone)!==day)return null;
 return {owner,day,zone,from:new Date(+now-thirtyDays).toISOString(),asOf:now.toISOString()};
}
const reasonLabels:Record<string,string>={
 initial_trust:'Starting game meter',vow_checkin:'Personal check-in recorded',vow_correction:'Personal check-in correction',
 promise_kept_auto:'Promise outcome recorded',promise_broken_auto:'Promise outcome recorded',promise_broken_collateral:'Related promise adjustment',
 prayer_promise_correction:'Saved promise correction',good_day:'Daily review adjustment',missed_important_task:'Daily review adjustment',
};
/** Trust is a game mechanic. Only exact applied deltas and neutral recorded
 * reason categories, never a score explanation inferred from private evidence. */
export function parseTrustHistory(value:unknown,scope:TrustHistoryScope,boundary:WalletBoundary|null=null):WalletHistory|null{
 const verified=makeTrustHistoryScope(scope.owner,scope.day,scope.zone,new Date(scope.asOf));
 if(!verified||verified.from!==scope.from||verified.asOf!==scope.asOf)return null;
 const first=parseTimestampIdCursor(lowId,scope.from),last=parseTimestampIdCursor(highId,scope.asOf);
 if(!first||!last||boundary&&(compareTimestampIdCursor(boundary.cursor,first)<0||compareTimestampIdCursor(boundary.cursor,last)>0))return null;
 return parseAppliedReceiptHistory(value,scope.owner,boundary,reason=>Object.hasOwn(reasonLabels,reason)?reasonLabels[reason]:'Other recorded Trust change',cursor=>compareTimestampIdCursor(cursor,first)>=0&&compareTimestampIdCursor(cursor,last)<=0);
}
/** Explicit game-meter question only; relationship talk and attempts to
 * alter the meter are ordinary chat, not private history access. */
export function chatTrustHistoryIntent(text:string):boolean{
 if(/[;\r\n]/.test(text))return false;
 const s=text.trim().toLowerCase().replace(/[’‘]/g,"'").replace(/\s+/g,' ').replace(/[.!?]+$/,'').replace(/^x,? /,'').replace(/^please /,'').replace(/ please$/,'');
 return /^(?:(?:show|open|view|review|explain) (?:me )?(?:my |the )?trust (?:history|changes|receipts)|(?:why|how) did (?:my |the )?trust (?:change|go up|go down|increase|decrease|drop)|why did i (?:gain|lose) trust(?: points)?)$/.test(s);
}
