export const DESK_SESSION_MINUTES = [10,25,45] as const;
const MAX = 45*60_000;
export type DeskFocus =
  | {kind:'idle'}
  | {kind:'running'; durationMs:number; until:number}
  | {kind:'paused'; durationMs:number; left:number}
  | {kind:'bookmark'; completed:boolean};
export type DeskAction = {kind:'start'; minutes:number} | {kind:'pause'|'resume'|'stop'|'acknowledge'|'clear'};

export function deskRemaining(state: DeskFocus, now: number) {
  return state.kind==='running' ? Math.max(0,Math.min(state.durationMs,state.until-now)) : state.kind==='paused' ? state.left : 0;
}

export function changeDeskFocus(state: DeskFocus, command: DeskAction, now: number): DeskFocus {
  if (!Number.isFinite(now)) return state;
  const left = deskRemaining(state,now);
  if(command.kind==='start' && (state.kind==='idle'||state.kind==='bookmark')
      && DESK_SESSION_MINUTES.some(minutes=>minutes===command.minutes)) {
    const durationMs=command.minutes*60_000;
    return {kind:'running', durationMs, until:now+durationMs};
  }
  if(command.kind==='pause' && state.kind==='running' && left>0) return {kind:'paused',durationMs:state.durationMs,left};
  if(command.kind==='resume' && state.kind==='paused') return {kind:'running',durationMs:state.durationMs,until:now+left};
  if(command.kind==='stop' && (state.kind==='paused'||state.kind==='running')) {
    return {kind:'bookmark',completed:state.kind==='running'&&left===0};
  }
  if(command.kind==='acknowledge' && state.kind==='running' && left===0) return {kind:'bookmark',completed:true};
  if(command.kind==='clear' && state.kind==='bookmark') return {kind:'idle'};
  return state;
}

export function readDeskFocus(raw: string | null): DeskFocus {
  try {
    const item = JSON.parse(raw??'null');
    if (item?.kind==='bookmark' && typeof item.completed==='boolean') return {kind:'bookmark',completed:item.completed};
    if (item && Number.isFinite(item.durationMs) && item.durationMs>0 && item.durationMs<=MAX) {
      if(item.kind==='running'&&Number.isFinite(item.until)) return {kind:'running',durationMs:item.durationMs,until:item.until};
      if(item.kind==='paused'&&Number.isFinite(item.left)&&item.left>0&&item.left<=item.durationMs) return {kind:'paused',durationMs:item.durationMs,left:item.left};
    }
  } catch { /* An invalid saved timer must not block the room. */ }
  return {kind:'idle'};
}
